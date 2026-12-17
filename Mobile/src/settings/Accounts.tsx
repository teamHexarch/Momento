import { useAccount } from '@/auth/AccountProvider';
import { useSwitchAccount } from '@/auth/useSwitchAccount';
import { useI18n } from '@/i18n';
import { Row, Section } from '@/ui/Layout';

/**
 * Accounts on this phone (Audit #2, FE#19): the one in use, the others to switch to, and Add another account.
 * Each keeps its own login; Log out (at the bottom) leaves only the one in use.
 */
export function Accounts() {
  const { t } = useI18n();
  const { user } = useAccount();
  const { others, switchTo, add } = useSwitchAccount();
  if (!user) return null;
  return (
    <Section title={t('Accounts on This Phone')} note={t('Switch between them without logging out. Each one stays logged in on its own.')}>
      <Row icon="profile" title={user.name} detail={`${user.email} · ${t('In use')}`} selected />
      {others.map((a) => (
        <Row key={a.id} icon="profile" title={a.name} detail={a.token ? a.email : `${a.email} · ${t('Logged out')}`}
          onPress={() => switchTo(a)} />
      ))}
      <Row icon="userPlus" title={t('Add Another Account')} onPress={add} />
    </Section>
  );
}
