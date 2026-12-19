import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { SITE } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { gutter, softEdge } from '@/theme/tokens';
import { Button } from './Button';
import { useInBubble } from './bubble';
import { TopBar } from './Layout';
import { linkTarget } from './webLinks';
import { Text } from './Text';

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
  // the window's margins, and its soft top and foot: the page scrolls inside the body, which fades at both ends
  `main{padding:${softEdge.start}px ${gutter}px ${softEdge.end}px!important}`,
  'html{height:100%;overflow:hidden!important}',
  `body{height:100%;overflow-y:auto!important;-webkit-mask-image:linear-gradient(to bottom,transparent,#000 ${softEdge.start}px,#000 calc(100% - ${softEdge.end}px),transparent)}`,
].join('');
/** the site goes by its own saved choice of light or dark, else the phone's: here it is the app's */
const inject = (scheme: 'light' | 'dark') => `(function(){try{localStorage.setItem('momento-theme','${scheme}')}catch(e){}document.documentElement.dataset.theme='${scheme}';if(document.querySelector('[data-momento-app]'))return;var s=document.createElement('style');s.setAttribute('data-momento-app','');s.textContent=${JSON.stringify(IN_APP_CSS)};(document.head||document.documentElement).appendChild(s);})();true;`;

/**
 * A page of the website shown in the app (Terms, Privacy Policy): the legal text has one home, so the app never
 * shows an out-of-date copy. A link to Terms or Privacy opens the app's own screen, so the reader stays in the app
 * (Audit #1, appendix: a browser tab showed as a second Momento); email links open the mail app; anything else opens
 * in the browser. Without a connection it says so and offers to try again, instead of a blank page.
 */
export function WebPage({ path, title }: { path: string; title: string }) {
  const { c } = useTheme();
  const bubble = useInBubble();
  const { lang, t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = `${SITE}${path}?lang=${lang}&theme=${c.scheme}`;
  return (
    <View style={{ flex: 1 }}>
      {/* A light veil of the page colour over the water, so the long text stays easy to read */}
      {!bubble && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `${c.ground}99` }]} />}
      <TopBar title={title} onBack={() => router.back()} />
      {failed ? (
        <View style={styles.failed}>
          <Text variant="title" style={{ textAlign: 'center' }}>{t('Couldn’t load this page')}</Text>
          <Text tone="ink2" style={{ textAlign: 'center' }}>{t('Check your connection, then try again.')}</Text>
          <Button kind="glass" title={t('Try again')} onPress={() => { setFailed(false); setLoading(true); setAttempt((n) => n + 1); }} />
        </View>
      ) : (
        <WebView
          key={attempt}
          source={{ uri: url }}
          onLoadEnd={() => setLoading(false)}
          onError={() => { setFailed(true); setLoading(false); }}
          onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500 || e.nativeEvent.statusCode === 404) { setFailed(true); setLoading(false); } }}
          injectedJavaScriptBeforeContentLoaded={inject(c.scheme)}
          injectedJavaScript={inject(c.scheme)}
          style={{ flex: 1, backgroundColor: 'transparent' }}
          onShouldStartLoadWithRequest={(req) => {
            if (req.url === 'about:blank') return true;
            if (/^(mailto|tel):/i.test(req.url)) { Linking.openURL(req.url).catch(() => {}); return false; }
            const to = linkTarget(req.url, path, SITE);
            if (to.kind === 'here') return true;
            if (to.kind === 'app') router.replace(to.href);
            else WebBrowser.openBrowserAsync(req.url).catch(() => {});
            return false;
          }}
        />
      )}
      {loading && !failed && <View style={{ position: 'absolute', top: 140, left: 0, right: 0, alignItems: 'center' }}><ActivityIndicator color={c.tide} size="large" /></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, padding: 28 },
});
