import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { SITE } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { TopBar } from './Layout';

/**
 * A page of the website shown in the app (Terms, Privacy Policy): the legal text has one home, so the app never
 * shows an out-of-date copy. Links to other pages open in the browser.
 */
export function WebPage({ path, title }: { path: string; title: string }) {
  const { c } = useTheme();
  const { lang } = useI18n();
  const [loading, setLoading] = useState(true);
  const url = `${SITE}${path}?lang=${lang}&theme=${c.scheme}`;
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <TopBar title={title} onBack={() => router.back()} />
      <WebView
        source={{ uri: url }}
        onLoadEnd={() => setLoading(false)}
        style={{ flex: 1, backgroundColor: c.paper }}
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.split('?')[0] === url.split('?')[0] || req.url.startsWith(`${SITE}${path}`)) return true;
          WebBrowser.openBrowserAsync(req.url).catch(() => {});
          return false;
        }}
      />
      {loading && <View style={{ position: 'absolute', top: 140, left: 0, right: 0, alignItems: 'center' }}><ActivityIndicator color={c.tide} size="large" /></View>}
    </View>
  );
}
