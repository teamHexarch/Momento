import { useState } from 'react';
import { api, type Notify } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useFeedback } from '@/ui/Feedback';
import { Section, SwitchRow } from '@/ui/Layout';
import { message } from './account';
import { type Permissions } from './Permissions';

/** Saves one of the account's switches, and says so as the website does */
function useAccountSwitch() {
  const { t } = useI18n();
  const { setUser } = useAccount();
  const { toast } = useFeedback();
  return async (key: keyof Notify, label: string, v: boolean) => {
    toast(label, v ? t('On') : t('Off'));
    try {
      const { user } = await api.auth.update({ notify: { [key]: v } });
      setUser(user);
      // if the server kept the old value, say so instead of pretending
      if (user.notify?.[key] !== v) toast(t('Couldn’t save that'), t('Your account didn’t keep this change. Try again later.'), { danger: true });
    } catch (e) { toast(t('Couldn’t save that'), message(e), { danger: true }); }
  };
}

export function Notifications({ perms }: { perms: Permissions }) {
  const { t } = useI18n();
  const { user } = useAccount();
  const { toast } = useFeedback();
  const save = useAccountSwitch();
  const [nearby, setNearby] = useState(store.get('nearby') === '1');
  const [alerts, setAlerts] = useState(store.get('alerts') !== '0');
  // signed out, the choice is kept on this phone, as the website keeps it in the browser
  const [localActivity, setLocalActivity] = useState(store.get('activity') !== '0');
  const allowed = perms.state.notifications?.granted ?? true;

  /** A switch kept on this phone, for something Android has to allow first */
  const onDevice = async (key: 'nearby' | 'alerts', set: (v: boolean) => void, label: string, v: boolean, kind: 'location' | 'notifications', refused: string) => {
    const ok = !v || (await perms.ask(kind));
    store.set(key, v && ok ? '1' : '0');
    set(v && ok);
    toast(label, ok ? (v ? t('On') : t('Off')) : refused);
  };

  return (
    <Section title={t('Notifications')} note={t('Event alerts are saved on this device. Activity follows your account.')}>
      <SwitchRow title={t('Public Events Near Me')} detail={t('Tells me when I’m inside a public event’s zone. Needs location')} value={nearby}
        onChange={(v) => onDevice('nearby', setNearby, t('Public Events Near Me'), v, 'location', t('Off: location isn’t allowed'))} />
      <SwitchRow title={t('Activity on My Public Albums')} detail={t('A small dot when someone joins or adds photos. Never a pop-up')}
        value={user ? user.notify?.activity ?? true : localActivity}
        onChange={(v) => {
          if (user) return save('activity', t('Activity on My Public Albums'), v);
          store.set('activity', v ? '1' : '0');
          setLocalActivity(v);
          toast(t('Activity on My Public Albums'), v ? t('On') : t('Off'));
        }} />
      <SwitchRow title={t('Phone Notifications')} detail={t('New photos, join requests and more, checked about every 15 minutes')} value={alerts && allowed}
        onChange={(v) => onDevice('alerts', setAlerts, t('Phone Notifications'), v, 'notifications', t('Off: notifications aren’t allowed'))} />
    </Section>
  );
}

/** The four account emails (the website's account window) */
export function Emails() {
  const { t } = useI18n();
  const { user } = useAccount();
  const save = useAccountSwitch();
  if (!user) return null;
  const rows: [keyof Notify, string, string, string, boolean][] = [
    ['photos', t('Someone Adds Photos'), t('to an album I’m in'), t('Someone adds photos to an album I’m in'), true],
    ['closing', t('An Album Is About to Close'), t('so I can download my photos in time'), t('An Album Is About to Close'), true],
    ['recap', t('Weekly Recap'), t('the best new photos from my albums'), t('Weekly Recap'), false],
    ['feedback', t('How Did Your Event Go?'), t('one email the day after an event I host'), t('How Did Your Event Go?'), true],
  ];
  return (
    <Section title={t('Email Me When')}>
      {rows.map(([key, title, detail, label, unset]) => (
        <SwitchRow key={key} title={title} detail={detail} value={user.notify?.[key] ?? unset} onChange={(v) => save(key, label, v)} />
      ))}
    </Section>
  );
}
