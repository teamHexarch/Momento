import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { t } from '@/i18n';
import { Button } from './Button';
import { Text } from './Text';

/* ---------- Toasts: Momento.toast(title, sub, {danger, action}) on the site ---------- */

type ToastOpts = { danger?: boolean; action?: { label: string; onPress: () => void } };
type ToastItem = { id: number; title: string; sub?: string } & ToastOpts;
type Choice<T extends string> = { value: T; label: string; danger?: boolean };

type Feedback = {
  toast: (title: string, sub?: string, opts?: ToastOpts) => void;
  /** An error from the server or the network, as a red toast */
  fail: (err: unknown, title?: string) => void;
  confirm: (o: { title: string; body?: string; ok?: string; cancel?: string; danger?: boolean }) => Promise<boolean>;
  ask: (o: { title: string; body?: string; placeholder?: string; initial?: string; ok?: string; secure?: boolean; validate?: (v: string) => string | null }) => Promise<string | null>;
  choose: <T extends string>(o: { title: string; body?: string; choices: Choice<T>[] }) => Promise<T | null>;
};
const Ctx = createContext<Feedback | null>(null);

type Dialog =
  | { kind: 'confirm'; title: string; body?: string; ok: string; cancel: string; danger?: boolean; done: (v: boolean) => void }
  | { kind: 'ask'; title: string; body?: string; placeholder?: string; initial?: string; ok: string; secure?: boolean; validate?: (v: string) => string | null; done: (v: string | null) => void }
  | { kind: 'choose'; title: string; body?: string; choices: Choice<string>[]; done: (v: string | null) => void };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const seq = useRef(0);

  const show = useCallback((title: string, sub?: string, opts: ToastOpts = {}) => {
    seq.current += 1;
    setToast({ id: seq.current, title, sub, ...opts });
  }, []);
  const fail = useCallback((err: unknown, title?: string) => {
    const msg = (err instanceof Error ? err.message : String(err ?? '')) || t('Something went wrong');
    if (title) show(title, msg, { danger: true });
    else show(msg, undefined, { danger: true });
  }, [show]);

  const value = useMemo<Feedback>(() => ({
    toast: show,
    fail,
    confirm: (o) => new Promise((done) => setDialog({ kind: 'confirm', ok: o.ok ?? t('OK'), cancel: o.cancel ?? t('Cancel'), ...o, done })),
    ask: (o) => new Promise((done) => setDialog({ kind: 'ask', ok: o.ok ?? t('OK'), ...o, done })),
    choose: (o) => new Promise((done) => setDialog({ kind: 'choose', ...o, done: done as (v: string | null) => void })),
  }), [show, fail]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <ToastView item={toast} onDone={() => setToast(null)} />
      <DialogView dialog={dialog} close={() => setDialog(null)} />
    </Ctx.Provider>
  );
}

export function useFeedback(): Feedback {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFeedback outside FeedbackProvider');
  return v;
}

function ToastView({ item, onDone }: { item: ToastItem | null; onDone: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!item) return;
    y.setValue(0);
    Animated.spring(y, { toValue: 1, useNativeDriver: true, damping: 14, stiffness: 180 }).start();
    // 3.4 s, or 6 s with an Undo (the site's timings)
    const timer = setTimeout(() => {
      Animated.timing(y, { toValue: 0, duration: 180, useNativeDriver: true }).start(onDone);
    }, item.action ? 6000 : 3400);
    return () => clearTimeout(timer);
  }, [item, y, onDone]);
  if (!item) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents="box-none"
      style={[styles.toastWrap, { bottom: insets.bottom + 92, opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}
    >
      <View style={[styles.toast, { backgroundColor: c.scheme === 'dark' ? '#EEF3F2' : '#14332E' }]}>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" style={{ color: item.danger ? (c.scheme === 'dark' ? '#B3261E' : '#FF8A80') : c.scheme === 'dark' ? '#14332E' : '#EEF3F2' }}>{item.title}</Text>
          {!!item.sub && <Text variant="small" style={{ color: c.scheme === 'dark' ? '#2F4F48' : '#C3D2D1' }}>{item.sub}</Text>}
        </View>
        {item.action && (
          <Pressable accessibilityRole="button" onPress={() => { item.action?.onPress(); onDone(); }} hitSlop={8}>
            <Text variant="bodyStrong" style={{ color: c.scheme === 'dark' ? '#94450A' : '#FFB27A' }}>{item.action.label}</Text>
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}

function DialogView({ dialog, close }: { dialog: Dialog | null; close: () => void }) {
  const { c } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setText(dialog?.kind === 'ask' ? dialog.initial ?? '' : ''); setError(null); }, [dialog]);
  if (!dialog) return null;
  const cancel = () => { close(); if (dialog.kind === 'confirm') dialog.done(false); else dialog.done(null); };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={cancel} statusBarTranslucent>
      <BlurView intensity={20} tint={c.scheme} style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={cancel} accessibilityLabel={t('Cancel')} />
        <View style={styles.dialogWrap} pointerEvents="box-none">
          <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: c.print, borderColor: c.rule }]}>
            <Text variant="title2">{dialog.title}</Text>
            {!!dialog.body && <Text tone="ink2">{dialog.body}</Text>}
            {dialog.kind === 'ask' && (
              <View style={{ gap: 6 }}>
                <TextInput
                  autoFocus value={text} onChangeText={(v) => { setText(v); setError(null); }}
                  placeholder={dialog.placeholder} placeholderTextColor={c.ink3} secureTextEntry={dialog.secure}
                  accessibilityLabel={dialog.title}
                  style={[styles.input, { color: c.ink, borderColor: error ? c.danger : c.rule, backgroundColor: c.paper }]}
                />
                {!!error && <Text variant="caption" tone="danger">{error}</Text>}
              </View>
            )}
            {dialog.kind === 'choose' ? (
              <View style={{ gap: space[2] }}>
                {dialog.choices.map((ch) => (
                  <Button key={ch.value} title={ch.label} kind={ch.danger ? 'danger' : 'glass'} onPress={() => { close(); dialog.done(ch.value); }} />
                ))}
                <Button title={t('Cancel')} kind="plain" onPress={cancel} />
              </View>
            ) : (
              <View style={styles.actions}>
                <Button title={dialog.kind === 'confirm' ? dialog.cancel : t('Cancel')} kind="glass" onPress={cancel} style={{ flex: 1 }} />
                <Button
                  title={dialog.ok} kind={dialog.kind === 'confirm' && dialog.danger ? 'danger' : 'primary'} style={{ flex: 1 }}
                  onPress={() => {
                    if (dialog.kind === 'confirm') { close(); dialog.done(true); return; }
                    const v = text.trim();
                    const problem = dialog.validate?.(v) ?? (v ? null : t('This can’t be empty.'));
                    if (problem) { setError(problem); return; }
                    close(); dialog.done(v);
                  }}
                />
              </View>
            )}
          </View>
        </View>
      </BlurView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: space[4], right: space[4], alignItems: 'center' },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: space[3], maxWidth: 520, width: '100%',
    borderRadius: radius.menu, paddingVertical: space[3], paddingHorizontal: space[5],
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  dialogWrap: { flex: 1, justifyContent: 'center', padding: space[5] },
  dialog: { borderRadius: radius.card, padding: space[6], gap: space[4], borderWidth: StyleSheet.hairlineWidth, maxWidth: 480, width: '100%', alignSelf: 'center' },
  actions: { flexDirection: 'row', gap: space[3] },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: space[4], fontFamily: fonts.body, fontSize: 16 },
});
