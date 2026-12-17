import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useAccount } from '@/auth/AccountProvider';
import { devMode } from '@/dev/devMode';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Card, Field, Row, Section } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { message, usePasswordCall } from './account';
import { NoteLine, type Note } from './parts';

/**
 * Leaving, at the end of Account Details: Switch Account and Log Out; deleting the account is kept small and asks twice.
 *
 * Switch Account (Audit #2 Issue 19) is honest about what the server allows: one login on this phone at a time (the
 * momento_session cookie). It logs out, then opens Log in saying so. Keeping several accounts logged in, to swap
 * without a password, needs the server's help (see the app's README).
 */
export function Leave() {
  const { t } = useI18n();
  const { user, logout, refresh } = useAccount();
  const { toast, confirm } = useFeedback();
  const call = usePasswordCall();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  // accounts made with Google have no password to give
  const needsPassword = user.hasPassword !== false;

  const gone = async (title: string, sub: string) => {
    await logout().catch(() => {}); // offline, this phone is still logged out
    toast(title, sub);
    router.navigate('/');
  };

  const logOut = async () => {
    if (await confirm({ title: t('Log out?'), ok: t('Log out') })) await gone(t('You’re logged out'), t('Log back in any time'));
  };

  const switchAccount = async () => {
    const was = user.email;
    const sure = await confirm({
      title: t('Switch to another account?'), ok: t('Log out and switch'),
      body: t('Momento keeps one account logged in on this phone at a time. You’re logged out of $1 first, then you log in with the other account.', was),
    });
    if (!sure) return;
    const demo = devMode.on();
    await logout().catch(() => {}); // offline, this phone is still logged out
    router.navigate('/settings');
    // dev mode: logging out of the demo account goes back to the phone's own login, if it has one
    if (demo && (await refresh())) { toast(t('Dev mode'), t('You’re back on your own account. Switch again to log in with another one.')); return; }
    router.push({ pathname: '/login', params: { switching: was } });
  };

  const remove = async () => {
    if (needsPassword && !password) {
      setOpen(true);
      setNote({ text: t('Type your password, then press Delete my account again.') });
      return;
    }
    const sure = await confirm({
      title: t('Delete your account?'), ok: t('Delete account'), danger: true,
      body: t('Your profile, the albums you host (with all their photos) and the photos you added are removed for good. This can’t be undone.'),
    });
    if (!sure) return;
    setBusy(true);
    try {
      await call('DELETE', '/api/auth/me', { password: password || undefined });
    } catch (e) {
      setBusy(false);
      setOpen(true);
      setNote({ kind: 'error', text: message(e) });
      return;
    }
    for (const key of ['pending-join', 'announced-at', 'nearby', 'nearby-seen']) store.remove(key);
    await gone(t('Account deleted'), t('Your albums and photos have been removed'));
  };

  return (
    <View style={{ gap: space[6] }}>
      <Section>
        <Row icon="users" title={t('Switch Account')} detail={t('Log out, then log in with another account')} onPress={switchAccount} />
        <Row icon="logout" title={t('Log Out')} detail={t('Logged in as $1', user.email)} onPress={logOut} />
      </Section>
      <Button small kind="danger" title={t('Delete my account')} busy={busy} onPress={remove} style={{ alignSelf: 'center' }} />
      {open && (
        <Card style={{ gap: space[3] }}>
          <Text variant="small" tone="ink2">{t('This removes your albums and photos for good.')}</Text>
          {needsPassword && (
            <Field label={t('Your password, to confirm')} value={password} onChangeText={setPassword} secureTextEntry autoFocus
              autoCapitalize="none" autoComplete="current-password" />
          )}
          <NoteLine note={note} />
        </Card>
      )}
    </View>
  );
}
