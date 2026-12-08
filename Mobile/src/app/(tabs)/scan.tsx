import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Reanimated from 'react-native-reanimated';
import { useBackdropScroll } from '@/ui/Backdrop';
import { useBarSpace } from '@/ui/bars';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { useI18n } from '@/i18n';
import { useFeedback } from '@/ui/Feedback';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { CODE_LENGTH, normaliseCode, parseScan } from '@/join/code';

/**
 * Scan and Join, behind the dock's middle button: a big camera frame with a moving SCAN line for the
 * album's QR code, then "OR", then boxes to type the code from the host's card.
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

  // The camera only runs while this tab is on screen
  useFocusEffect(useCallback(() => {
    handled.current = false;
    setActive(true);
    return () => setActive(false);
  }, []));

  const open = useCallback((kind: 'album' | 'group' | 'share', value: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.push({ pathname: '/join/[code]', params: { code: value, kind } });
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
      <Reanimated.ScrollView {...backdrop} contentContainerStyle={[styles.page, { paddingTop: bars.top + space[3], paddingBottom: bars.bottom + space[8] }]} keyboardShouldPersistTaps="handled">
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
            {granted && <ScanLine label={t('SCAN')} />}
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
      <View style={[s, { top: 14, left: 14, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 }]} />
      <View style={[s, { top: 14, right: 14, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 }]} />
      <View style={[s, { bottom: 14, left: 14, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 }]} />
      <View style={[s, { bottom: 14, right: 14, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 }]} />
    </View>
  );
}

/** The band with SCAN on it, gliding up and down the frame (still when the phone asks for less motion) */
function ScanLine({ label }: { label: string }) {
  const { c, still } = useTheme();
  const y = useRef(new Animated.Value(0.5)).current;
  const [h, setH] = useState(0);
  useEffect(() => {
    if (still) { y.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(y, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, y]);
  const band = 44;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      <Animated.View style={[styles.band, { transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [28, Math.max(28, h - band - 28)] }) }] }]}>
        <View style={[styles.bandLine, { backgroundColor: c.sun }]} />
        <Text style={[styles.scanWord, { color: '#FBFAF3' }]}>{label}</Text>
        <View style={[styles.bandLine, { backgroundColor: c.sun }]} />
      </Animated.View>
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
  band: { position: 'absolute', left: 22, right: 22, height: 44, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  bandLine: { flex: 1, height: 3, borderRadius: 2 },
  scanWord: { fontFamily: fonts.display, fontSize: 30, lineHeight: 38, letterSpacing: 6 },
  or: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  boxes: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  box: { width: 40, height: 52, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  boxChar: { fontFamily: fonts.bodySemibold, fontSize: 22 },
  // Laid over the boxes, nearly invisible: Android only gives focus to a field you can touch
  hidden: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent' },
});
