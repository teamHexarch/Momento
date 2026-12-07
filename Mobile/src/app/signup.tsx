import { useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { SITE } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { afterLogin } from '@/auth/afterLogin';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { TopBar } from '@/ui/Layout';

/**
 * Sign up happens on the website's own form, shown here. Its robot check (reCAPTCHA) only works on the website's
 * address, and the server can't be changed for now. The WebView shares Android's cookie store with the rest of
 * the app, so the login the site gets is the app's login too. When the site moves on to the albums page, the
 * app takes over again.
 */
export default function Signup() {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const { refresh } = useAccount();
  const [loading, setLoading] = useState(true);
  const done = useRef(false);

  let pending: { code?: string; kind?: string } = {};
  try { pending = JSON.parse(store.get('pending-join') || '{}'); } catch { pending = {}; }
  const next = pending.code && pending.kind !== 'group' ? `&next=${encodeURIComponent(`events?join=${pending.code}`)}` : '';
  const url = `${SITE}/?login&signup${next}&lang=${lang}`;

  const onNav = async (nav: WebViewNavigation) => {
    if (done.current) return;
    let path = '';
    try { path = new URL(nav.url).pathname; } catch { return; }
    if (/^\/(albums|events)/.test(path)) {
      done.current = true;
      const user = await refresh();
      if (user) afterLogin();
      else router.replace('/login');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <TopBar title={t('Create an account')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <WebView
        source={{ uri: url }}
        onNavigationStateChange={onNav}
        onLoadEnd={() => setLoading(false)}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        setSupportMultipleWindows={false}
        // Terms, Privacy and other pages open over the app, so the form isn't lost
        onShouldStartLoadWithRequest={(req) => {
          try {
            const u = new URL(req.url);
            const ours = u.hostname === new URL(SITE).hostname || u.hostname.endsWith('google.com') || u.hostname.endsWith('gstatic.com') || u.hostname === 'api.hexarch.org';
            if (!ours || /^\/(terms|privacy)/.test(u.pathname)) {
              WebBrowser.openBrowserAsync(req.url).catch(() => {});
              return false;
            }
          } catch { return false; }
          return true;
        }}
        style={{ flex: 1, backgroundColor: c.paper }}
      />
      {loading && (
        <View style={{ position: 'absolute', top: 120, left: 0, right: 0, alignItems: 'center' }}>
          <ActivityIndicator color={c.tide} size="large" />
        </View>
      )}
    </View>
  );
}
