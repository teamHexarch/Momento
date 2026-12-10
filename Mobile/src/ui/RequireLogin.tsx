import { type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useAccount } from '@/auth/AccountProvider';
import { api } from '@/api';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from './Button';
import { Empty, Loading } from './Layout';
import { useFeedback } from './Feedback';

/**
 * Screens that need an account: signed out, they ask to log in; with an email not confirmed yet, they explain
 * (the server answers 403 "unverified" to album calls until then, Server/src/middleware/authMiddleware.js).
 */
export function RequireLogin({ children, title, detail }: { children: ReactNode; title?: string; detail?: string }) {
  const { user, refresh } = useAccount();
  const { t } = useI18n();
  const { c } = useTheme();
  const { toast, fail } = useFeedback();
  if (user === undefined) return <Loading />;
  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: c.paper }}>
        <Empty icon="lock" title={title ?? t('Log in to see your albums.')} detail={detail}>
          <View style={{ gap: space[3], alignSelf: 'stretch', paddingHorizontal: space[6] }}>
            <Button big title={t('Log in')} onPress={() => router.push('/login')} />
            <Button kind="glass" title={t('Create an account')} onPress={() => router.push('/signup')} />
          </View>
        </Empty>
      </View>
    );
  }
  if (user.emailVerified === false) {
    return (
      <View style={{ flex: 1, backgroundColor: c.paper }}>
        <Empty icon="mail" title={t('Confirm your email')} detail={t('We sent a link to $1. Open it on this phone, then come back.', user.email)}>
          <View style={{ gap: space[3], alignSelf: 'stretch', paddingHorizontal: space[6] }}>
            <Button big title={t('I’ve confirmed it')} onPress={async () => { const u = await refresh(); if (u?.emailVerified === false) toast(t('Not confirmed yet'), t('Open the link in the email first.')); }} />
            <Button kind="glass" title={t('Send the email again')} onPress={async () => {
              try { await api.auth.resendVerification(); toast(t('Sent'), t('Check your inbox and spam folder.')); } catch (e) { fail(e); }
            }} />
          </View>
        </Empty>
      </View>
    );
  }
  return <>{children}</>;
}
