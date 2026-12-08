import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import { Camera } from 'expo-camera';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { api, type Notify } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { LANGS, useI18n, type Lang } from '@/i18n';
import { useTheme, type ThemeChoice } from '@/theme/ThemeProvider';
import { store } from '@/store';
import { setUpChannel } from '@/notify/announce';
import { Row, Screen, Section, SwitchRow } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { formatBytes } from '@/ui/format';

type Perm = 'granted' | 'denied' | 'undetermined';

/** Settings (the sketch's gear): notifications, permissions, appearance, language, space on this phone, your data */
export default function SettingsTab() {
  const { t, lang, setLang } = useI18n();
  const { choice, setChoice, still, stillByPhone, setStill } = useTheme();
  const { user, setUser, logout } = useAccount();
  const { toast, fail, choose, confirm, ask } = useFeedback();
  const [perms, setPerms] = useState<Record<'camera' | 'location' | 'notifications', Perm>>({ camera: 'undetermined', location: 'undetermined', notifications: 'undetermined' });
  const [cache, setCache] = useState(0);
  const [alerts, setAlerts] = useState(store.get('alerts') !== '0');

  const look = useCallback(async () => {
    const [cam, loc, note] = await Promise.all([Camera.getCameraPermissionsAsync(), Location.getForegroundPermissionsAsync(), Notifications.getPermissionsAsync()]);
    setPerms({ camera: cam.status as Perm, location: loc.status as Perm, notifications: note.status as Perm });
    setCache(new Directory(Paths.cache).size ?? 0);
  }, []);
  useFocusEffect(useCallback(() => { look().catch(() => {}); }, [look]));

  const setNotify = async (k: keyof Notify, v: boolean) => {
    if (!user) return;
    setUser({ ...user, notify: { ...user.notify, [k]: v } });
    try { setUser((await api.auth.update({ notify: { [k]: v } })).user); } catch (e) { fail(e); setUser(user); }
  };

  const allow = async (what: 'camera' | 'location' | 'notifications') => {
    const res = what === 'camera' ? await Camera.requestCameraPermissionsAsync()
      : what === 'location' ? await Location.requestForegroundPermissionsAsync()
        : await Notifications.requestPermissionsAsync();
    if (!res.granted && !res.canAskAgain) Linking.openSettings();
    if (what === 'notifications' && res.granted) setUpChannel();
    look();
  };
  const permLabel = (p: Perm) => (p === 'granted' ? t('Allowed') : p === 'denied' ? t('Off') : t('Not asked yet'));

  const pickLang = async () => {
    const l = await choose<Lang>({ title: t('Language'), choices: LANGS.map((x) => ({ value: x.code, label: x.code === 'en' ? x.name : `${x.name} · ${x.en}` })) });
    if (l) setLang(l);
  };
  const pickTheme = async () => {
    const v = await choose<ThemeChoice>({ title: t('Appearance'), choices: [
      { value: 'system', label: t('Same as my phone') }, { value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') },
    ] });
    if (v) setChoice(v);
  };

  const exportData = async () => {
    try {
      const data = await api.auth.exportData();
      const file = new File(Paths.cache, 'momento-my-data.json');
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('Your Momento data') });
    } catch (e) { fail(e); }
  };

  const deleteAccount = async () => {
    if (!(await confirm({ title: t('Delete your account?'), body: t('Your albums, photos and comments are deleted for good. This can’t be undone.'), ok: t('Delete my account'), danger: true }))) return;
    const password = user?.hasPassword === false ? undefined : await ask({ title: t('Your password'), secure: true, ok: t('Delete my account') });
    if (user?.hasPassword !== false && !password) return;
    try { await api.auth.deleteAccount(password ?? undefined); await logout().catch(() => {}); toast(t('Your account is deleted')); router.replace('/'); } catch (e) { fail(e); }
  };

  const themeName = choice === 'system' ? t('Same as my phone') : choice === 'light' ? t('Light') : t('Dark');
  const langName = LANGS.find((l) => l.code === lang)?.name ?? 'English';

  return (
    <Screen>
      <Text variant="display">{t('Settings')}</Text>

      {user && (
        <Section title={t('Email me about')}>
          <SwitchRow title={t('New photos')} detail={t('A summary when guests add photos')} value={!!user.notify?.photos} onChange={(v) => setNotify('photos', v)} />
          <SwitchRow title={t('Albums closing')} detail={t('Before an album stops taking photos')} value={!!user.notify?.closing} onChange={(v) => setNotify('closing', v)} />
          <SwitchRow title={t('Recaps')} detail={t('The best moments after an event')} value={!!user.notify?.recap} onChange={(v) => setNotify('recap', v)} />
          <SwitchRow title={t('Activity on public events')} value={!!user.notify?.activity} onChange={(v) => setNotify('activity', v)} />
          <SwitchRow title={t('Asking for feedback')} value={!!user.notify?.feedback} onChange={(v) => setNotify('feedback', v)} />
        </Section>
      )}

      <Section title={t('On this phone')}>
        <SwitchRow title={t('Phone notifications')} detail={t('New photos, join requests and more, checked about every 15 minutes')}
          value={alerts} onChange={(v) => { setAlerts(v); store.set('alerts', v ? '1' : '0'); if (v && perms.notifications !== 'granted') allow('notifications'); }} />
        <Row icon="camera" title={t('Camera')} detail={permLabel(perms.camera)} onPress={perms.camera === 'granted' ? undefined : () => allow('camera')} />
        <Row icon="location" title={t('Location')} detail={permLabel(perms.location)} onPress={perms.location === 'granted' ? undefined : () => allow('location')} />
        <Row icon="bell" title={t('Notifications')} detail={permLabel(perms.notifications)} onPress={perms.notifications === 'granted' ? undefined : () => allow('notifications')} />
      </Section>

      <Section title={t('Appearance')}>
        <Row icon="sun" title={t('Theme')} detail={themeName} onPress={pickTheme} />
        <Row icon="globe" title={t('Language')} detail={langName} onPress={pickLang} />
        <SwitchRow title={t('Less motion')} detail={t('Stops the moving scan line and other animations')} value={still} onChange={setStill} disabled={stillByPhone} />
      </Section>

      <Section title={t('Space on this phone')}>
        <Row icon="trash" title={t('Clear downloaded pictures')} detail={formatBytes(cache)} onPress={async () => {
          try { for (const item of new Directory(Paths.cache).list()) item.delete(); } catch { /* some files are in use */ }
          look(); toast(t('Cleared'));
        }} />
      </Section>

      {user && (
        <Section title={t('Your data')}>
          <Row icon="download" title={t('Download my data')} detail={t('Everything Momento keeps about you, as a file')} onPress={exportData} />
          <Row icon="lock" title={t('Privacy Policy')} onPress={() => router.push('/privacy')} />
          <Row icon="info" title={t('Terms')} onPress={() => router.push('/terms')} />
          <Row icon="trash" title={t('Delete my account')} danger onPress={deleteAccount} />
        </Section>
      )}
    </Screen>
  );
}
