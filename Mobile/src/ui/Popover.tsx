import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, type View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { radius as radii, spring } from '@/theme/tokens';
import { t } from '@/i18n';
import { GlassSurface } from './glass';
import { SCREEN_LEFT } from './rtl';

type Rect = { x: number; y: number; w: number; h: number };
const GAP = 10;
const EDGE = 12;
/** the menu's grow (Menu.tsx): out of the control on a spring, back into it quicker */
const GROW = spring(18, 0.78);
const SHRINK = { duration: 190, easing: Easing.in(Easing.cubic) };

/**
 * A small pane of glass that grows out of the control that opens it and shrinks back into it, as Menu does, for
 * things that aren't a list (the photo's emoji bar). It shows while `open`; a tap beside it or Android's back asks to
 * close (`onClose`), and it shrinks away once `open` goes false. It stands over the control when the control is in the
 * bottom half of the screen, under it in the top half, lined up on its middle as far as the screen's edges allow.
 */
export function Popover({ anchor, open, onClose, label, dim = 0.14, children }: {
  anchor: RefObject<ComponentRef<typeof View> | null>; open: boolean; onClose: () => void;
  /** names it for screen readers */
  label?: string;
  /** how dark the screen goes behind it, 0 to 1 */
  dim?: number;
  children: ReactNode;
}) {
  const { still } = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [from, setFrom] = useState<Rect | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const p = useSharedValue(0);
  const want = useRef(open);

  useEffect(() => {
    want.current = open;
    if (open) {
      anchor.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
        if (!want.current) return;
        // measured again when it was still on its way out: it grows back from where it is
        setFrom({ x, y, w, h });
        if (size) p.set(still ? 1 : withSpring(1, GROW));
      });
      return;
    }
    if (!from) return;
    const gone = () => { if (!want.current) { setFrom(null); setSize(null); } };
    if (still) { gone(); return; }
    p.set(withTiming(0, SHRINK, (done) => { 'worklet'; if (done) scheduleOnRN(gone); }));
    // only on open and close
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const measured = (w: number, h: number) => {
    if (!size && want.current) p.set(still ? 1 : withSpring(1, GROW));
    setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
  };

  let place = { x: 0, top: 0 };
  if (from && size) {
    const up = from.y + from.h / 2 > window.height / 2;
    const middle = from.x + from.w / 2 - size.w / 2;
    place = {
      x: Math.min(Math.max(middle, EDGE), window.width - EDGE - size.w),
      top: up ? Math.max(insets.top + EDGE, from.y - GAP - size.h) : from.y + from.h + GAP,
    };
  }
  // from the control's own outline to the pane's
  const dx = from && size ? from.x + from.w / 2 - (place.x + size.w / 2) : 0;
  const dy = from && size ? from.y + from.h / 2 - (place.top + size.h / 2) : 0;
  const sx = from && size ? Math.min(from.w / size.w, 1) : 1;
  const sy = from && size ? Math.min(from.h / size.h, 1) : 1;
  const grow = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max(p.value * 3, 0), 1),
    transform: [
      { translateX: dx * (1 - p.value) }, { translateY: dy * (1 - p.value) },
      { scaleX: sx + (1 - sx) * p.value }, { scaleY: sy + (1 - sy) * p.value },
    ],
  }), [dx, dy, sx, sy]);
  const shade = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(p.value, 0), 1) * dim }), [dim]);
  const content = useAnimatedStyle(() => ({ opacity: Math.min(Math.max((p.value - 0.3) / 0.5, 0), 1) }));

  if (!from) return null;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade, shade]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
      <Animated.View
        accessibilityViewIsModal accessibilityLabel={label}
        onLayout={(e) => measured(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}
        style={[styles.panel, { top: place.top, [SCREEN_LEFT]: place.x, maxWidth: window.width - EDGE * 2 }, grow]}
      >
        <GlassSurface variant="menu" radius={radii.pill}>
          <Animated.View style={content}>{children}</Animated.View>
        </GlassSurface>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { backgroundColor: '#000' },
  panel: { position: 'absolute' },
});
