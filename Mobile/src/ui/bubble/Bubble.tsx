import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { usePreventRemove } from 'expo-router';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { spring } from '@/theme/tokens';
import { GlassBackground, GlassSurface } from '../glass';
import { LiquidPane, snapApp, type Snapshot } from '../glass/Liquid';
import { handOver, measure, opened, takeNext, type Origin } from './go';
import { grownAt, growth, isBubbleRoute, none, pop, seen, shownAt, type Rect } from './rules';

/** The card: this far in from the safe area at the sides, a little more at the top and bottom; at most this wide */
const SIDE = 10;
const END = 14;
const WIDEST = 640;
export const BUBBLE_RADIUS = 32;
/** The app behind, dimmed a little towards black */
const DIM = { light: 'rgba(0,0,0,0.38)', dark: 'rgba(0,0,0,0.5)' };
/** Opening: the menus' spring, the website's. Closing: quickly back into what was tapped, faster as it goes */
const OPEN = spring(18, 0.78);
const CLOSE = { duration: 210, easing: Easing.in(Easing.cubic) };
const FADE = { duration: 200, easing: Easing.out(Easing.ease) };
/** how long the picture of the screen behind is waited for before the card opens on its solid glass */

type Nav = { goBack: () => void; isFocused: () => boolean };
type Action = { type: string; payload?: { name?: string } };

type BubbleApi = {
  /** the TopBar that holds the page while it shrinks away (one at a time: the first) */
  claim: (id: string) => () => void;
  holder: string | null;
  gone: boolean;
  leave: (action: Action, repeat: () => void) => void;
};
const Ctx = createContext<BubbleApi | null>(null);

/** Whether this is on a bubble's card (TopBar shows a close button there, without the status bar's space) */
export const useInBubble = () => !!useContext(Ctx);

/**
 * A page as a bubble (see rules.ts): the root layout wraps the screens that are bubbles in one, in place of the
 * page's water. The screen itself is see-through and has no animation of its own; this grows the card out of what
 * was tapped (go.ts says what), over a picture of the screen behind it, frosted, seen through the app's liquid glass.
 * Every way out (the close button, Android's back, a tap on the dim, a page going back after an action) shrinks it
 * back first: the page's TopBar holds it (BubbleGuard), as only something inside the page can. Less motion: it fades.
 */
export function Bubble({ navigation, children }: { navigation: Nav; children: ReactNode }) {
  const { c, still } = useTheme();
  const { t } = useI18n();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [handed] = useState(takeNext);
  const origin = useRef<Origin | null>(handed?.origin ?? null);
  const [snap, setSnap] = useState<Snapshot | null>(handed?.open ? handed.snap ?? null : null);
  const snapRef = useRef<Snapshot | null>(null);
  useEffect(() => { snapRef.current = snap ?? null; }, [snap]);
  const kept = useRef(true);

  // where the card stands: the root's place in the window (it fills it), and the card's within it
  const root = useRef<ComponentRef<typeof View>>(null);
  const [rootAt, setRootAt] = useState<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Rect | null>(null);
  const place = useMemo(() => (rootAt && box ? { x: rootAt.x + box.x, y: rootAt.y + box.y, w: box.w, h: box.h } : null), [rootAt, box]);

  const p = useSharedValue(0);
  const g = useSharedValue(none());
  const fade = useSharedValue(false);
  const started = useRef(false);
  const closing = useRef(false);
  const [gone, setGone] = useState(false);
  const [holders, setHolders] = useState<string[]>([]);

  // a picture of the screen behind, once, as it opens (the card isn't in it yet: it can't be seen)
  useEffect(() => {
    if (handed?.open) return;
    let live = true;
    // started by go() at the tap; opened another way (a link), taken now, while the card can't be seen yet.
    // The card opens at once on its solid glass; the liquid glass fades in when the picture comes
    (handed?.pending ?? snapApp()).then((s) => {
      if (!live) { s?.image.dispose(); return; }
      setSnap(s);
    });
    return () => { live = false; };
    // once, as it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the picture goes with the page, unless it was handed to the page that replaced this one
  useEffect(() => () => { if (kept.current) snapRef.current?.image.dispose(); opened(); }, []);

  const onRoot = () => root.current?.measureInWindow((x, y) => setRootAt((r) => (r && r.x === x && r.y === y ? r : { x, y })));
  const onBox = (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    setBox((b) => (b && b.x === x && b.y === y && b.w === w && b.h === h ? b : { x, y, w, h }));
  };

  // opens once it knows where it goes and has its picture (or has waited long enough for it)
  const settled = useCallback(() => opened(), []);
  useEffect(() => {
    if (started.current || !place) return;
    started.current = true;
    if (handed?.open) { p.set(1); opened(); return; }
    const from = origin.current?.rect;
    const grows = !still && !!from && seen(from, window.width, window.height);
    g.set(still ? none() : grows ? growth(from, place) : pop());
    fade.set(!grows);
    p.set(still
      ? withTiming(1, FADE, (done) => { 'worklet'; if (done) scheduleOnRN(settled); })
      : withSpring(1, OPEN, (done) => { 'worklet'; if (done) { p.set(1); scheduleOnRN(settled); } }));
  }, [place, still, window.width, window.height, handed, g, fade, p, settled]);

  /** Shrinks back into what was tapped (where it is now, if it can be measured), then `done` */
  const shrink = (done: () => void) => {
    const run = (rect: Rect | null) => {
      const grows = !still && !!rect && !!place && seen(rect, window.width, window.height);
      g.set(still ? none() : grows && place ? growth(rect, place) : pop());
      fade.set(!grows);
      p.set(withTiming(0, still || !grows ? FADE : CLOSE, () => { 'worklet'; scheduleOnRN(done); }));
    };
    const o = origin.current;
    if (o?.node) measure(o.node, (r) => run(r ?? o.rect));
    else run(o?.rect ?? null);
  };

  const leave = (action: Action, repeat: () => void) => {
    if (closing.current) return;
    closing.current = true;
    opened();
    const out = () => { setGone(true); repeat(); };
    // replaced (Join opening its album): the new page stands where this one stood, at once
    if (action.type === 'REPLACE' && isBubbleRoute(action.payload?.name ?? '')) {
      kept.current = false;
      handOver(origin.current, snapRef.current);
      out();
      return;
    }
    // only the page in front, going back, is seen to go; anything else (back to the start, signing in) goes at once
    if ((action.type !== 'GO_BACK' && action.type !== 'POP') || !navigation.isFocused() || !started.current) { out(); return; }
    shrink(out);
  };

  // a tap on the dim closes it, as Back does; a page without a TopBar to hold it shrinks away first
  const dismiss = () => {
    if (holders.length) { navigation.goBack(); return; }
    if (closing.current) return;
    closing.current = true;
    shrink(() => { setGone(true); navigation.goBack(); });
  };

  const claim = useCallback((id: string) => {
    setHolders((h) => [...h, id]);
    return () => setHolders((h) => h.filter((x) => x !== id));
  }, []);
  const leaveRef = useRef(leave);
  useEffect(() => { leaveRef.current = leave; });
  const api = useMemo<BubbleApi>(() => ({
    claim, holder: holders[0] ?? null, gone, leave: (a, r) => leaveRef.current(a, r),
  }), [claim, holders, gone]);

  const dim = useAnimatedStyle(() => ({ opacity: shownAt(p.get(), fade.get()).dim }));
  const grow = useAnimatedStyle(() => {
    const at = grownAt(g.get(), p.get());
    return {
      opacity: shownAt(p.get(), fade.get()).panel,
      transform: [{ translateX: at.translateX }, { translateY: at.translateY }, { scaleX: at.scaleX }, { scaleY: at.scaleY }],
    };
  });
  const inside = useAnimatedStyle(() => ({ opacity: shownAt(p.get(), fade.get()).content }));

  const night = c.scheme === 'dark';
  // heavier than a picker's glass: a whole page of words stands on it
  const tint: [number, number, number, number] = night ? [0.06, 0.13, 0.15, 0.58] : [1, 1, 0.98, 0.52];
  const wide = Math.min(WIDEST, window.width - insets.left - insets.right - SIDE * 2);

  return (
    <Ctx.Provider value={api}>
      <View ref={root} collapsable={false} style={styles.fill} onLayout={onRoot}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: night ? DIM.dark : DIM.light }, dim]}>
          <Pressable style={styles.fill} onPress={dismiss} accessibilityLabel={t('Close')} importantForAccessibility="no" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal onLayout={onBox}
          style={[styles.card, { top: insets.top + END, bottom: insets.bottom + END, start: (window.width - wide) / 2, width: wide }, grow]}
        >
          <GlassSurface variant="card" radius={BUBBLE_RADIUS} surface={c.ground} style={styles.fill}>
            {snap && (
              <Animated.View entering={still ? undefined : FadeIn.duration(220)} style={StyleSheet.absoluteFill} pointerEvents="none">
                <LiquidPane snap={snap} radius={BUBBLE_RADIUS} tint={tint} place={place} />
              </Animated.View>
            )}
            <GlassBackground color={c.lg.card}>
              <Animated.View style={[styles.page, inside]}>{children}</Animated.View>
            </GlassBackground>
          </GlassSurface>
        </Animated.View>
      </View>
    </Ctx.Provider>
  );
}

/**
 * Holds a bubble's page while it shrinks away, then lets it go. Removing a screen can only be held from inside it, so
 * the page's TopBar renders this; with two (one going as the next comes) the first holds.
 */
export function BubbleGuard() {
  const bubble = useContext(Ctx);
  const id = useId();
  const claim = bubble?.claim;
  useEffect(() => claim?.(id), [claim, id]);
  usePreventRemove(!!bubble && bubble.holder === id && !bubble.gone, ({ data, repeat }) => bubble?.leave(data.action, repeat));
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { position: 'absolute' },
  page: { flex: 1, borderRadius: BUBBLE_RADIUS, overflow: 'hidden' },
});
