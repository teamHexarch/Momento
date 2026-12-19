import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useAccount } from '@/auth/AccountProvider';
import { useUploads } from '@/upload/UploadProvider';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Card, Field } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { message, usePasswordCall } from './account';
import { NoteLine, type Note } from './parts';

/** Leaving: a plain, big Log out; deleting the account is kept small and asks twice */
export function Leave() {
  const { t } = useI18n();
  const { user, logout, accounts } = useAccount();
  const { items } = useUploads();
  const uploading = items.some((i) => i.state === 'waiting' || i.state === 'sending');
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
    const next = await logout({ takeOver: !uploading }).catch(() => null); // offline, this phone is still logged out
    // another account on this phone took over (Audit #2, Issue 6)
    toast(title, next ? t('Now using %1', next.name) : sub);
    router.navigate(next ? '/albums' : '/');
  };
  const more = accounts.some((a) => a.id !== user.id);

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
    for (const key of ['pending-join', 'pending-create', 'announced-at', 'nearby', 'nearby-seen']) store.remove(key);
    await gone(t('Account deleted'), t('Your albums and photos have been removed'));
  };

  return (
    <View style={{ gap: space[4] }}>
      <Button big kind="glass" title={more ? t('Log out of %1', user.name) : t('Log out')} onPress={() => gone(t('You’re logged out'), t('Log back in any time'))} />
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
