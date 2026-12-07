import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { api, ApiError, type Device } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { afterLogin } from '@/auth/afterLogin';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card, Field, Row, Screen, TopBar } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';

/**
 * Log in with email and password (POST /api/auth/login). When the account already has the most devices logged
 * in, the server answers 409 SESSION_LIMIT_REACHED with the list: pick one to sign out, and this phone takes its
 * place (POST /api/auth/devices/takeover).
 * "Continue with Google" isn't here: the server only accepts Google's website sign-in for now.
 */
export default function Login() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { setUser } = useAccount();
  const { toast, fail, ask } = useFeedback();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<{ devices: Device[]; token: string; max: number } | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) { setError(t('Enter your email and password.')); return; }
    setBusy(true); setError(null);
    try {
      const { user } = await api.auth.login({ email: email.trim(), password });
      setUser(user);
      afterLogin();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_LIMIT_REACHED' && typeof e.data.pendingLoginToken === 'string') {
        setLimit({ devices: (e.data.devices as Device[]) ?? [], token: e.data.pendingLoginToken, max: Number(e.data.max) || 3 });
      } else {
        setError(e instanceof Error ? e.message : t('Something went wrong'));
      }
    } finally { setBusy(false); }
  };

  const takeover = async (pick: { deviceId: string } | { oldest: true }) => {
    if (!limit) return;
    setBusy(true);
    try {
      const { user, signedOut } = await api.auth.takeover(limit.token, pick);
      setUser(user);
      toast(t('You’re logged in'), signedOut?.name ? t('Signed out of $1', signedOut.name) : undefined);
      afterLogin();
    } catch (e) {
      fail(e);
      setLimit(null);
    } finally { setBusy(false); }
  };

  const forgot = async () => {
    const value = await ask({ title: t('Reset your password'), body: t('We’ll email you a link to choose a new one.'), placeholder: t('Email'), initial: email, ok: t('Send link') });
    if (!value) return;
    try { await api.auth.forgotPassword(value); toast(t('Check your email'), t('If there’s an account for $1, a reset link is on its way.', value)); }
    catch (e) { fail(e); }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (limit) {
    return (
      <View style={{ flex: 1, backgroundColor: c.paper }}>
        <TopBar title={t('Too many devices')} onBack={() => setLimit(null)} />
        <Screen>
          <Text tone="ink2">{t('%1 devices are logged in. Sign one out to continue here.', limit.max)}</Text>
          <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
            {limit.devices.map((d) => (
              <Row key={d.id} icon="phone" title={d.name} detail={t('Last active $1', timeAgo(d.lastActiveAt || d.loggedInAt))}
                onPress={() => takeover({ deviceId: d.id })} right={<Text tone="link" variant="bodyStrong">{t('Sign out')}</Text>} />
            ))}
          </Card>
          <Button title={t('Sign out the oldest')} kind="glass" busy={busy} onPress={() => takeover({ oldest: true })} />
        </Screen>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={t('Log in')} onBack={close} />
      <Screen>
        <View style={{ gap: space[1] }}>
          <Text variant="display">{t('Welcome back')}</Text>
          <Text tone="ink2">{t('Log in to see your albums.')}</Text>
        </View>
        <Field label={t('Email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Field label={t('Password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submit} returnKeyType="go" error={error} />
        <Button big title={t('Log in')} busy={busy} onPress={submit} />
        <Button kind="plain" title={t('Forgot your password?')} onPress={forgot} />
        <View style={{ height: space[4] }} />
        <Text tone="ink3" style={{ textAlign: 'center' }}>{t('New to Momento?')}</Text>
        <Button kind="glass" title={t('Create an account')} onPress={() => router.replace('/signup')} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
