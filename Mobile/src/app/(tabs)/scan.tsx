import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Reanimated, { useAnimatedRef } from 'react-native-reanimated';
import { useBackdropScroll } from '@/ui/Backdrop';
import { useBarSpace } from '@/ui/bars';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { useFeedback } from '@/ui/Feedback';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { needsScroll } from '@/ui/scroll';
import { CODE_LENGTH, normaliseCode, parseScan } from '@/join/code';
import { go } from '@/ui/bubble';

/**
 * Scan and Join, behind the dock's middle button: a big camera frame with corner brackets for the album's QR code,
 * then "OR", then boxes to type the code from the host's card. It all fits on most phones, so the page only scrolls
 * when it doesn't (a small phone, or the keyboard up) (Audit #2, Issue 15).
 */
export default function ScanAndJoin() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { toast } = useFeedback();
  const backdrop = useBackdropScroll();
  const bars = useBarSpace();
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(false);
  const [code, setCode] = useState('');
  const handled = useRef(false);
  const scroller = useAnimatedRef<Reanimated.ScrollView>();
  const [box, setBox] = useState({ view: 0, content: 0 });
  // the room under the Join button may be cut off: a page that only overflows by that stays still
  const scrolls = needsScroll(box.content, box.view, space[8]);
  useEffect(() => { if (!scrolls) scroller.current?.scrollTo({ y: 0, animated: false }); }, [scrolls, scroller]);

  // The camera only runs while this tab is on screen
  useFocusEffect(useCallback(() => {
    handled.current = false;
    setActive(true);
    return () => setActive(false);
  }, []));

  const open = useCallback((kind: 'album' | 'group' | 'share', value: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    go({ pathname: '/join/[code]', params: { code: value, kind } });
  }, []);

  const onScanned = useCallback(({ data }: { data: string }) => {
    if (handled.current) return;
    const hit = parseScan(data);
    if (!hit) {
      handled.current = true;
      toast(t('That isn’t a Momento code'), t('Scan the QR code on the host’s card or screen.'));
      setTimeout(() => { handled.current = false; }, 2500);
      return;
    }
    handled.current = true;
    open(hit.kind, hit.code);
  }, [open, toast, t]);

  const submit = (value = code) => {
    const v = normaliseCode(value);
    if (v.length !== CODE_LENGTH) { toast(t('Codes are 7 letters and numbers, like K7Q-48DM.')); return; }
    setCode('');
    open('album', v);
  };

  const granted = permission?.granted;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Reanimated.ScrollView
        {...backdrop} ref={scroller} scrollEnabled={scrolls}
        onLayout={(e) => { const view = e.nativeEvent.layout.height; setBox((b) => (b.view === view ? b : { ...b, view })); }}
        onContentSizeChange={(_, content) => setBox((b) => (b.content === content ? b : { ...b, content }))}
        contentContainerStyle={[styles.page, { paddingTop: bars.top + space[3], paddingBottom: bars.bottom + space[8] }]} keyboardShouldPersistTaps="handled">
        <View style={styles.frameWrap}>
          <View style={[styles.frame, { backgroundColor: c.scheme === 'dark' ? '#000' : c.ink }]}>
            {granted ? active && (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={onScanned}
              />
            ) : (
              <View style={styles.ask}>
                <Text variant="bodyStrong" style={{ color: '#EEF3F2', textAlign: 'center' }}>
                  {permission && !permission.canAskAgain
                    ? t('Camera access is off for Momento. Turn it on in your phone’s settings to scan codes.')
                    : t('Allow the camera to scan the album’s QR code.')}
                </Text>
                {permission?.canAskAgain !== false && <Button title={t('Allow camera')} icon="camera" onPress={requestPermission} />}
              </View>
            )}
            <Corners color={c.scheme === 'dark' ? c.sun : '#FBFAF3'} />
          </View>
          <Text tone="ink3" variant="small" style={{ textAlign: 'center' }}>{t('Point your camera at the QR code on the host’s card or screen.')}</Text>
        </View>

        <View style={styles.or}>
          <View style={[styles.rule, { backgroundColor: c.rule }]} />
          <Text variant="label" tone="ink3">{t('OR')}</Text>
          <View style={[styles.rule, { backgroundColor: c.rule }]} />
        </View>

        <View style={{ gap: space[3], alignItems: 'center' }}>
          <Text variant="heading">{t('Type the code')}</Text>
          <CodeBoxes value={code} onChange={setCode} onDone={submit} />
          <Button title={t('Join')} big disabled={code.length !== CODE_LENGTH} onPress={() => submit()} style={{ alignSelf: 'stretch' }} />
        </View>
      </Reanimated.ScrollView>
    </KeyboardAvoidingView>
  );
}

/** The frame's four corner brackets (the sketch's bracket marks) */
function Corners({ color }: { color: string }) {
  const s = { borderColor: color, position: 'absolute' as const, width: 46, height: 46 };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[s, { top: 14, start: 14, borderTopWidth: 4, borderStartWidth: 4, borderTopStartRadius: 18 }]} />
      <View style={[s, { top: 14, end: 14, borderTopWidth: 4, borderEndWidth: 4, borderTopEndRadius: 18 }]} />
      <View style={[s, { bottom: 14, start: 14, borderBottomWidth: 4, borderStartWidth: 4, borderBottomStartRadius: 18 }]} />
      <View style={[s, { bottom: 14, end: 14, borderBottomWidth: 4, borderEndWidth: 4, borderBottomEndRadius: 18 }]} />
    </View>
  );
}

/** Seven boxes for the code (3 – 4, like K7Q-48DM), over one hidden text field */
function CodeBoxes({ value, onChange, onDone }: { value: string; onChange: (v: string) => void; onDone: (v: string) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const chars = value.split('');
  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityLabel={t('Album code')} accessibilityHint={t('Codes are 7 letters and numbers, like K7Q-48DM.')}>
      <View style={styles.boxes}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const cur = focused && (i === chars.length || (i === CODE_LENGTH - 1 && chars.length === CODE_LENGTH));
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
              {i === 3 && <Text variant="title" tone="ink3" style={{ marginHorizontal: 2 }}>–</Text>}
              <View style={[styles.box, { borderColor: cur ? c.focus : chars[i] ? c.ink : c.rule, backgroundColor: c.print }]}>
                <Text style={[styles.boxChar, { color: c.ink }]}>{chars[i] ?? ''}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => {
          // A pasted link works too
          const hit = parseScan(v);
          const next = hit ? hit.code.slice(0, CODE_LENGTH) : normaliseCode(v).slice(0, CODE_LENGTH);
          onChange(next);
          if (next.length === CODE_LENGTH && normaliseCode(v).length >= CODE_LENGTH) input.current?.blur();
        }}
        onSubmitEditing={() => onDone(value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        maxLength={64}
        style={styles.hidden}
        accessibilityLabel={t('Album code')}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: space[5], gap: space[6] },
  frameWrap: { gap: space[3] },
  frame: { aspectRatio: 1, width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: radius.card, overflow: 'hidden' },
  ask: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4], padding: space[8] },
  or: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  boxes: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  box: { width: 40, height: 52, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  boxChar: { fontFamily: fonts.bodySemibold, fontSize: 22 },
  // Laid over the boxes, nearly invisible: Android only gives focus to a field you can touch
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent' },
});
