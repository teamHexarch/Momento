import { useState } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { api } from '@/api';
import { t } from '@/i18n';
import { store } from '@/store';
import { moonlight, shore } from '@/theme/tokens';
import { clearCookies } from '../../modules/momento-cookies';

/**
 * What shows when a screen fails while drawing, instead of the app closing (Audit #1, Issue 6: one album cover the app
 * didn't expect closed it on every launch, until its data was cleared). Exported as the root layout's ErrorBoundary,
 * so it catches every screen. It stands on its own: plain views and the saved theme, because the error may have come
 * from the theme, language or account providers themselves.
 * "Sign out and start again" is the way out when the account's data is what breaks a screen: it does what clearing
 * the app's data did, without losing the other settings.
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const system = useColorScheme();
  const saved = store.get('theme');
  const c = saved === 'dark' || (saved !== 'light' && system === 'dark') ? moonlight : shore;
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    try { await api.auth.logout(); } catch { /* offline: the cookie is cleared below anyway */ }
    clearCookies();
    store.remove('pending-join');
    store.remove('pending-create');
    setBusy(false);
    retry();
  };

  return (
    <View style={[styles.page, { backgroundColor: c.ground }]} accessibilityRole="alert">
      <Text style={[styles.title, { color: c.ink }]}>{t('Something went wrong')}</Text>
      <Text style={[styles.body, { color: c.ink2 }]}>{t('This screen couldn’t open. Try again, or sign out and start again.')}</Text>
      {__DEV__ ? <Text style={[styles.detail, { color: c.ink3 }]} numberOfLines={6}>{String(error?.message ?? error)}</Text> : null}
      <Pressable accessibilityRole="button" onPress={retry} disabled={busy}
        style={({ pressed }) => [styles.button, { backgroundColor: c.tide, opacity: pressed ? 0.7 : 1 }]}>
        <Text style={[styles.label, { color: c.ground }]}>{t('Try again')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={signOut} disabled={busy}
        style={({ pressed }) => [styles.button, styles.outline, { borderColor: c.ink3, opacity: busy ? 0.5 : pressed ? 0.7 : 1 }]}>
        <Text style={[styles.label, { color: c.ink }]}>{t('Sign out and start again')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 28, gap: 14 },
  title: { fontSize: 24, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 22 },
  detail: { fontSize: 12, fontFamily: 'monospace' },
  button: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  outline: { borderWidth: 1 },
  label: { fontSize: 16, fontWeight: '600' },
});
