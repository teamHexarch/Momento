import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { SITE } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { TopBar } from './Layout';

/**
 * The website page is shown inside the app's own page, so it loses what the app already has:
 * - its header (the Momento logo and "Back to Momento"), whose links leave the app for the website; the app's top bar
 *   has the title and the back arrow
 * - its solid background (html and body are painted the paper colour), so the app's moving water shows through
 * The selectors are this specific because the site's dark theme paints html with a :root:root… rule.
 */
const IN_APP_CSS = [
  'header.top{display:none!important}',
  'html,html:root:root:root:root:root:root,body{background:transparent!important;background-color:transparent!important}',
].join('');
const INJECT = `(function(){var s=document.createElement('style');s.setAttribute('data-momento-app','');s.textContent=${JSON.stringify(IN_APP_CSS)};(document.head||document.documentElement).appendChild(s);})();true;`;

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
    <View style={{ flex: 1 }}>
      {/* A light veil of the page colour over the water, so the long text stays easy to read */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `${c.ground}99` }]} />
      <TopBar title={title} onBack={() => router.back()} />
      <WebView
        source={{ uri: url }}
        onLoadEnd={() => setLoading(false)}
        injectedJavaScriptBeforeContentLoaded={INJECT}
        injectedJavaScript={INJECT}
        style={{ flex: 1, backgroundColor: 'transparent' }}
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
