import { useRef, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useI18n } from '@/i18n';
import { CODE_LENGTH, normaliseCode } from '@/join/code';
import { CodeBoxes } from '@/join/CodeBoxes';
import { fonts, gutter, space } from '@/theme/tokens';
import { go } from '@/ui/bubble';
import { Button, IconButton } from '@/ui/Button';
import { Message } from '@/ui/Layout';
import { LiftModal } from '@/ui/LiftModal';
import { PopupPanel } from '@/ui/PopupPanel';
import { Text } from '@/ui/Text';
import { dropped } from '@/ui/titleDrop';

/** Home's "Join with a code": the code's boxes, ready to type in, or the camera instead. The album opens once this has gone */
export function JoinPopup({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const next = useRef<(() => void) | null>(null);
  const title = t('Got a code from your host?');
  return (
    <LiftModal onClose={() => { onClose(); next.current?.(); }}>
      {(close) => {
        const leaveFor = (run: () => void) => { if (next.current) return; next.current = run; close(); };
        const join = (value = code) => {
          const v = normaliseCode(value);
          if (v.length !== CODE_LENGTH) { setWrong(true); return; }
          leaveFor(() => go({ pathname: '/join/[code]', params: { code: v, kind: 'album' } }));
        };
        return (
          <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={styles.centre}>
            <PopupPanel style={styles.panel} accessibilityViewIsModal>
              <View style={styles.head}>
                <Text accessibilityRole="header" style={[styles.title, dropped(24, title)]}>{title}</Text>
                <IconButton name="close" label={t('Close')} onPress={close} />
              </View>
              <CodeBoxes autoFocus value={code} onChange={(v) => {
                setCode(v);
                setWrong(false);
                // whole: on to the album, once its last letter has been seen in its box
                if (v.length === CODE_LENGTH && code.length < CODE_LENGTH) setTimeout(() => join(v), 260);
              }} onDone={join} />
              {wrong
                ? <Message kind="error" text={t('Codes are 7 letters and numbers, like K7Q-48DM.')} />
                : <Text variant="small" tone="ink2">{t('Look first. You only log in to join.')}</Text>}
              <View style={styles.buttons}>
                <Button big title={t('Join')} onPress={() => join()} />
                <Button big kind="glass" icon="scan" title={t('Scan QR code')} onPress={() => leaveFor(() => router.navigate('/scan'))} />
              </View>
            </PopupPanel>
          </KeyboardAvoidingView>
        );
      }}
    </LiftModal>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, justifyContent: 'center' },
  panel: { width: '100%', maxWidth: 440, alignSelf: 'center', padding: gutter, gap: space[4] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4 },
  buttons: { gap: space[2] },
});
