import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, type Device } from '@/api';
import { useI18n } from '@/i18n';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Row, Section } from '@/ui/Layout';
import { timeAgo } from '@/ui/format';
import { message } from './account';

/** Where this account is logged in. `round` changes when something has logged devices out */
export function Devices({ round }: { round: number }) {
  const { t } = useI18n();
  const { toast, fail, confirm } = useFeedback();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.auth.devices().then((r) => { setDevices(r.devices); setError(''); }).catch((e) => setError(message(e)));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load, round]));

  const signOut = async (d: Device) => {
    if (!(await confirm({ title: t('Sign out $1?', d.name), ok: t('Sign out'), danger: true }))) return;
    try { await api.auth.signOutDevice(d.id); } catch (e) { fail(e); }
    load();
  };
  const signOutOthers = async () => {
    if (!(await confirm({ title: t('Sign out of your other devices?'), ok: t('Sign out'), danger: true }))) return;
    try { await api.auth.signOutOthers(); toast(t('Signed out of your other devices')); load(); } catch (e) { fail(e); }
  };

  return (
    <Section title={t('Logged in on')}>
      {!devices && <Row icon="phone" title={error || t('Checking…')} onPress={error ? load : undefined} />}
      {devices?.map((d) => (
        <Row key={d.id} icon="phone" title={d.name + (d.current ? ` · ${t('This phone')}` : '')}
          detail={t('Last active $1', timeAgo(d.lastActiveAt || d.loggedInAt))}
          right={d.current ? undefined : <Button small kind="glass" title={t('Sign out')} accessibilityLabel={`${t('Sign out')}: ${d.name}`} onPress={() => signOut(d)} />} />
      ))}
      {!!devices && devices.length > 1 && <Row icon="logout" danger title={t('Sign out everywhere else')} onPress={signOutOthers} />}
    </Section>
  );
}
