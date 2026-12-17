import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, margin, radius, space } from '@/theme/tokens';
import { t } from '@/i18n';
import { Button, IconButton } from './Button';
import { GlassSurface } from './glass';
import { Icon } from './Icon';
import { Card, Field } from './Layout';
import { SCREEN_LEFT, SCREEN_RIGHT } from './rtl';
import { SlideToConfirm } from './SlideToConfirm';
import { Text } from './Text';

/* ---------- Toasts: Momento.toast(title, sub, {danger, action}) on the site ---------- */

type ToastOpts = {
  danger?: boolean; action?: { label: string; onPress: () => void };
  /** once, when the toast goes without its action pressed: it timed out, or another toast took its place (an Undo's commit) */
  onDismiss?: () => void;
};
type ToastItem = { id: number; title: string; sub?: string; settled?: boolean } & ToastOpts;
type Choice<T extends string> = { value: T; label: string; danger?: boolean; primary?: boolean };

type Feedback = {
  toast: (title: string, sub?: string, opts?: ToastOpts) => void;
  /** An error from the server or the network, as a red toast */
  fail: (err: unknown, title?: string) => void;
  /** With `danger` the answer is given by sliding, as on the website's computer version */
  confirm: (o: { title: string; body?: string; ok?: string; cancel?: string; danger?: boolean }) => Promise<boolean>;
  ask: (o: { title: string; body?: string; placeholder?: string; initial?: string; ok?: string; secure?: boolean; validate?: (v: string) => string | null }) => Promise<string | null>;
  choose: <T extends string>(o: { title: string; body?: string; choices: Choice<T>[] }) => Promise<T | null>;
};
const Ctx = createContext<Feedback | null>(null);

type Question =
  | { kind: 'confirm'; title: string; body?: string; ok: string; cancel: string; danger?: boolean; done: (v: boolean) => void }
  | { kind: 'ask'; title: string; body?: string; placeholder?: string; initial?: string; ok: string; secure?: boolean; validate?: (v: string) => string | null; done: (v: string | null) => void }
  | { kind: 'choose'; title: string; body?: string; choices: Choice<string>[]; done: (v: string | null) => void };
type Dialog = Question & { id: number };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const seq = useRef(0);
  const shown = useRef<ToastItem | null>(null);

  // a toast settles once: its action was pressed, or it went without (onDismiss)
  const settle = useCallback((item: ToastItem | null, acted: boolean) => {
    if (!item || item.settled) return;
    item.settled = true;
    if (!acted) item.onDismiss?.();
  }, []);
  const show = useCallback((title: string, sub?: string, opts: ToastOpts = {}) => {
    seq.current += 1;
    settle(shown.current, false);
    const item: ToastItem = { id: seq.current, title, sub, ...opts };
    shown.current = item;
    setToast(item);
  }, [settle]);
  const fail = useCallback((err: unknown, title?: string) => {
    const msg = (err instanceof Error ? err.message : String(err ?? '')) || t('Something went wrong');
    if (title) show(title, msg, { danger: true });
    else show(msg, undefined, { danger: true });
  }, [show]);
  const put = useCallback((q: Question) => { seq.current += 1; setDialog({ ...q, id: seq.current }); }, []);

  const value = useMemo<Feedback>(() => ({
    toast: show,
    fail,
    confirm: (o) => new Promise((done) => put({ ...o, kind: 'confirm', ok: o.ok ?? t('OK'), cancel: o.cancel ?? t('Cancel'), done })),
    ask: (o) => new Promise((done) => put({ ...o, kind: 'ask', ok: o.ok ?? t('OK'), done })),
    choose: (o) => new Promise((done) => put({ ...o, kind: 'choose', done: done as (v: string | null) => void })),
  }), [show, fail, put]);

  // a later question may already have taken this one's place
  const close = useCallback((id: number) => setDialog((d) => (d?.id === id ? null : d)), []);
  const hide = useCallback((id: number) => {
    if (shown.current?.id === id) { settle(shown.current, false); shown.current = null; }
    setToast((x) => (x?.id === id ? null : x));
  }, [settle]);
  const acted = useCallback((item: ToastItem) => settle(item, true), [settle]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {toast && <ToastView key={toast.id} item={toast} onDone={hide} onAction={acted} />}
      {dialog && (
        <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => { close(dialog.id); answerNo(dialog); }}>
          <GestureHandlerRootView style={styles.fill}>
            <DialogView key={dialog.id} dialog={dialog} close={close} />
          </GestureHandlerRootView>
        </Modal>
      )}
    </Ctx.Provider>
  );
}

export function useFeedback(): Feedback {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFeedback outside FeedbackProvider');
  return v;
}

function answerNo(dialog: Dialog) {
  if (dialog.kind === 'confirm') dialog.done(false);
  else dialog.done(null);
}

/** The site's toast: a pill of thick glass that springs up; touching it holds it */
function ToastView({ item, onDone, onAction }: { item: ToastItem; onDone: (id: number) => void; onAction: (item: ToastItem) => void }) {
  const { c, still } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // within the page's margins. A row that is only as wide as its words grows to fit them on one line, past the screen's
  // edges ("Space freed up", Audit #2 Issue 22), unless it is told how wide it may be: then the words wrap
  const side = margin(width);
  const most = { maxWidth: Math.min(460, width - insets.left - insets.right - side * 2) };
  const opacity = useSharedValue(still ? 1 : 0);
  const y = useSharedValue(still ? 0 : 22);
  const scale = useSharedValue(still ? 1 : 0.96);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const leave = () => {
    const gone = () => onDone(item.id);
    if (still) { gone(); return; }
    const out = { duration: 220, easing: Easing.in(Easing.ease) };
    y.value = withTiming(16, out);
    opacity.value = withTiming(0, out, (done) => { 'worklet'; if (done) scheduleOnRN(gone); });
  };
  const arm = (ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(leave, ms); };

  useEffect(() => {
    const into = { duration: 480, easing: Easing.bezier(0.34, 1.4, 0.64, 1) };
    opacity.value = withTiming(1, into);
    y.value = withTiming(0, into);
    scale.value = withTiming(1, into);
    // 3.4 s, or 6 s with an Undo (the site's timings)
    arm(item.action ? 6000 : 3400);
    return () => clearTimeout(timer.current);
  }, []);

  const move = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }, { scale: scale.value }] }));
  const mark = item.danger
    ? c.scheme === 'dark' ? { bg: 'rgba(240,163,163,0.18)', ink: c.msgErr } : { bg: '#B3261E', ink: '#FFFFFF' }
    : { bg: c.ink, ink: c.paper };

  return (
    <Animated.View pointerEvents="box-none" style={[styles.toastWrap, { bottom: insets.bottom + 92, [SCREEN_LEFT]: insets.left + side, [SCREEN_RIGHT]: insets.right + side }, move]}>
      <View
        accessibilityLiveRegion="polite" style={most}
        onTouchStart={() => { clearTimeout(timer.current); opacity.value = 1; y.value = 0; }}
        onTouchEnd={() => arm(1800)} onTouchCancel={() => arm(1800)}
      >
        <GlassSurface variant="menu" radius={item.sub ? 28 : radius.pill} style={[styles.toast, most, !item.action && styles.noAction]}>
          <View style={[styles.toastIcon, { backgroundColor: mark.bg }]}>
            <Icon name={item.danger ? 'trash' : 'check'} size={15} color={mark.ink} strokeWidth={2.2} />
          </View>
          <View style={styles.toastText}>
            <Text style={styles.toastTitle}>{item.title}</Text>
            {!!item.sub && <Text style={[styles.toastSub, { color: c.ink2 }]}>{item.sub}</Text>}
          </View>
          {item.action && <Button small kind="glass" title={item.action.label} onPress={() => { onAction(item); item.action?.onPress(); leave(); }} />}
        </GlassSurface>
      </View>
    </Animated.View>
  );
}

/** The site's three question windows: confirm, ask and choose, on a solid card over a dimmed page */
function DialogView({ dialog, close }: { dialog: Dialog; close: (id: number) => void }) {
  const { c, still } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(dialog.kind === 'ask' ? dialog.initial ?? '' : '');
  const [error, setError] = useState<string | null>(null);
  const answered = useRef(false);
  const show = useSharedValue(still ? 1 : 0);

  useEffect(() => { show.value = withTiming(1, { duration: still ? 0 : 380, easing: Easing.bezier(0.34, 1.25, 0.64, 1) }); }, []);

  // answers at once; the window fades behind it
  const answer = (give: () => void) => {
    if (answered.current) return;
    answered.current = true;
    const gone = () => close(dialog.id);
    if (still) gone();
    else show.value = withTiming(0, { duration: 200 }, () => { 'worklet'; scheduleOnRN(gone); });
    give();
  };
  const cancel = () => answer(() => answerNo(dialog));
  const submit = () => {
    if (dialog.kind === 'confirm') { answer(() => dialog.done(true)); return; }
    if (dialog.kind !== 'ask') return;
    const v = text.trim();
    const problem = dialog.validate?.(v) ?? (v ? null : t('This can’t be empty.'));
    if (problem) { setError(problem); return; }
    answer(() => dialog.done(v));
  };

  const dim = useAnimatedStyle(() => ({ opacity: Math.min(Math.max(show.value, 0), 1) }));
  const card = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max(show.value, 0), 1),
    transform: [{ translateY: 12 * (1 - show.value) }, { scale: 0.96 + 0.04 * show.value }],
  }));
  // its rows rise in one after another once the card has opened
  const row = (i: number) => (still ? undefined : FadeInDown.delay(150 + i * 45).duration(460).easing(Easing.bezier(0.16, 1, 0.3, 1)).withInitialValues({ transform: [{ translateY: 10 }] }));

  const slide = dialog.kind === 'confirm' && !!dialog.danger;
  const closable = dialog.kind !== 'confirm';

  return (
    <View style={styles.fill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }, dim]}>
        <Pressable style={styles.fill} onPress={cancel} accessibilityLabel={t('Cancel')} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <View pointerEvents="box-none" style={[styles.dialogWrap, { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + space[4] }]}>
          <Animated.View accessibilityViewIsModal style={[styles.dialogBox, card]}>
            <Card plain style={styles.dialog}>
              <ScrollView style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" bounces={false}>
                {slide && (
                  <Animated.View entering={row(0)} style={[styles.warn, { backgroundColor: c.scheme === 'dark' ? 'rgba(240,163,163,0.12)' : 'rgba(154,61,61,0.1)' }]}>
                    <Icon name="trash" size={24} color={c.danger} />
                  </Animated.View>
                )}
                <Animated.View entering={row(1)} style={styles.head}>
                  <Text accessibilityRole="header" style={[styles.title, closable && styles.clear]}>{dialog.title}</Text>
                  {!!dialog.body && <Text style={[styles.sub, { color: c.ink2 }]}>{dialog.body}</Text>}
                </Animated.View>
                {dialog.kind === 'ask' && (
                  <Animated.View entering={row(2)}>
                    <Field
                      accessibilityLabel={dialog.title} error={error} autoFocus value={text} secureTextEntry={dialog.secure}
                      placeholder={dialog.placeholder} onChangeText={(v) => { setText(v); setError(null); }}
                      returnKeyType="done" onSubmitEditing={submit}
                    />
                  </Animated.View>
                )}
                <Animated.View entering={row(3)}>
                  {dialog.kind === 'choose' ? (
                    <View style={styles.stack}>
                      {dialog.choices.map((ch) => (
                        <Button
                          key={ch.value} title={ch.label} kind={ch.danger ? 'danger' : ch.primary ? 'primary' : 'glass'} style={styles.action}
                          onPress={() => answer(() => dialog.done(ch.value))}
                        />
                      ))}
                    </View>
                  ) : slide ? (
                    <View style={styles.stack}>
                      <SlideToConfirm label={t('Slide to $1', dialog.ok.toLocaleLowerCase())} onConfirm={submit} />
                      <Button title={dialog.cancel} kind="glass" onPress={cancel} style={styles.action} />
                    </View>
                  ) : (
                    <View style={styles.actions}>
                      <Button title={dialog.kind === 'confirm' ? dialog.cancel : t('Cancel')} kind="glass" onPress={cancel} style={[styles.action, styles.half]} />
                      <Button title={dialog.ok} onPress={submit} style={[styles.action, styles.half]} />
                    </View>
                  )}
                </Animated.View>
              </ScrollView>
              {closable && <IconButton name="close" label={t('Close')} size={18} diameter={36} bare={false} onPress={cancel} style={styles.x} />}
            </Card>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  toastWrap: { position: 'absolute', alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: 9, paddingStart: 10, minHeight: 50 },
  noAction: { paddingEnd: space[5] },
  toastIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  toastText: { flexShrink: 1 },
  toastTitle: { fontFamily: fonts.bodySemibold, fontSize: 15, lineHeight: 20 },
  toastSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  dialogWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: space[4] },
  dialogBox: { width: '100%', maxWidth: 440, maxHeight: '100%', alignSelf: 'center' },
  dialog: { flexShrink: 1, padding: 0 },
  body: { padding: space[6], paddingTop: space[8], gap: space[5] },
  warn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  head: { gap: space[2] },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
  clear: { paddingEnd: space[10] },
  sub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23 },
  stack: { gap: space[2] },
  actions: { flexDirection: 'row', gap: space[2] },
  action: { minHeight: 48 },
  half: { flex: 1, paddingHorizontal: space[3] },
  x: { position: 'absolute', top: space[4], end: space[4] },
});
