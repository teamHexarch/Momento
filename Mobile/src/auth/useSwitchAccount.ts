import { useCallback } from 'react';
import { router } from 'expo-router';
import { useI18n } from '@/i18n';
import { useFeedback } from '@/ui/Feedback';
import { useUploads } from '@/upload/UploadProvider';
import { useAccount } from './AccountProvider';
import { others, type SavedAccount } from './accountList';

/**
 * Switch account and Add another account, as Settings, the menu and the login screen offer them (Audit #2, FE#19).
 * Not while photos are still uploading: the rest of the queue would go out as the other account.
 */
export function useSwitchAccount() {
  const { t } = useI18n();
  const { toast, choose } = useFeedback();
  const { user, accounts, switchAccount, addAccount } = useAccount();
  const { items } = useUploads();
  const uploading = items.some((i) => i.state === 'waiting' || i.state === 'sending');

  const blocked = useCallback(() => {
    if (!uploading) return false;
    toast(t('Your photos are still uploading'), t('Switch accounts once they’re in.'));
    return true;
  }, [uploading, toast, t]);

  const switchTo = useCallback(async (a: SavedAccount) => {
    if (blocked()) return;
    const done = await switchAccount(a.id);
    if (router.canDismiss()) router.dismissAll();
    if (done === 'ok') {
      router.replace('/albums');
      toast(t('Now using %1', a.name), a.email);
    } else {
      // its login ended: log in to it again, with the email filled in
      router.push({ pathname: '/login', params: { email: a.email } });
      toast(t('Log in to %1 again', a.name), t('That account was logged out on this phone.'));
    }
  }, [blocked, switchAccount, toast, t]);

  const add = useCallback(() => {
    if (blocked()) return;
    addAccount();
    if (router.canDismiss()) router.dismissAll();
    router.push('/login');
  }, [blocked, addAccount]);

  /** The menu's Switch account: the other accounts, and Add another account */
  const pick = useCallback(async () => {
    const rest = others(accounts, user?.id);
    const value = await choose({
      title: t('Switch account'),
      body: user ? t('You’re using %1.', user.email) : undefined,
      choices: [
        ...rest.map((a) => ({ value: a.id, label: a.token ? `${a.name} · ${a.email}` : `${a.name} · ${t('Logged out')}` })),
        { value: '+', label: t('Add another account'), primary: rest.length === 0 },
      ],
    });
    if (value === '+') add();
    else if (value) { const a = rest.find((x) => x.id === value); if (a) await switchTo(a); }
  }, [accounts, user, choose, t, add, switchTo]);

  return { accounts, others: others(accounts, user?.id), switchTo, add, pick };
}
