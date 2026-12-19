import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import { SITE } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { LiftModal } from '@/ui/LiftModal';
import { PopupPanel } from '@/ui/PopupPanel';
import { Text } from '@/ui/Text';
import { captchaPage, readCaptchaMessage, staysInCaptcha } from './captchaPage';

/** "One quick check": the robot box over the sign-up screen. Ticking it hands back the token and finishes sign-up. */
export function RobotCheck({ siteKey, onToken, onCancel }: { siteKey: string; onToken: (token: string) => void; onCancel: () => void }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const done = useRef(false);
  const html = captchaPage(siteKey, { dark: c.scheme === 'dark', lang, background: 'transparent' });
  const retry = () => { setFailed(false); setLoading(true); setAttempt((n) => n + 1); };

  return (
    <LiftModal onClose={onCancel}>
      {(close) => (
      <PopupPanel style={[styles.window, { marginTop: insets.top, marginBottom: insets.bottom }]}>
        <Text variant="title" style={{ textAlign: 'center' }}>{t('One quick check, then you’re in.')}</Text>
        {failed ? (
          <View style={{ flex: 1, gap: space[3], justifyContent: 'center' }}>
            <Text tone="ink2" style={{ textAlign: 'center' }}>{t('Security check could not load. Check your connection and try again.')}</Text>
            <Button title={t('Try again')} onPress={retry} />
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <WebView
              key={attempt}
              source={{ html, baseUrl: SITE }}
              style={{ flex: 1, backgroundColor: 'transparent' }}
              onLoadEnd={() => setLoading(false)}
              onError={() => setFailed(true)}
              setSupportMultipleWindows={false}
              thirdPartyCookiesEnabled
              onShouldStartLoadWithRequest={(req) => {
                if (staysInCaptcha(req.url, SITE)) return true;
                WebBrowser.openBrowserAsync(req.url).catch(() => {});
                return false;
              }}
              onMessage={(e) => {
                const m = readCaptchaMessage(e.nativeEvent.data);
                if (m?.type === 'error') setFailed(true);
                // an expired tick unticks itself; the person just ticks again
                if (m?.type === 'token' && !done.current) { done.current = true; onToken(m.token); }
              }}
            />
            {loading ? <ActivityIndicator color={c.tide} size="large" style={{ position: 'absolute', top: space[10], left: 0, right: 0 }} /> : null}
          </View>
        )}
        <Button kind="plain" title={t('Cancel')} onPress={close} />
      </PopupPanel>
      )}
    </LiftModal>
  );
}

const styles = StyleSheet.create({ window: { flex: 1, padding: space[4], gap: space[3] } });
