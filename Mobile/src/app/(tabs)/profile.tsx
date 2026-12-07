import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File, UploadType } from 'expo-file-system';
import { api, API_BASE, ApiError, USER_AGENT, type Device } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Row, Screen, Section } from '@/ui/Layout';
import { RequireLogin } from '@/ui/RequireLogin';
import { Text } from '@/ui/Text';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';
import { cookieHeader, storeSetCookie } from '../../../modules/momento-cookies';

/** Profile (the sketch's first tab): your name and picture, email, password, and the devices you're logged in on */
export default function ProfileTab() {
  return <RequireLogin title={undefined}><Profile /></RequireLogin>;
}

function Profile() {
  const { t } = useI18n();
  const { user, setUser, logout } = useAccount();
  const { toast, fail, ask, confirm, choose } = useFeedback();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [busy, setBusy] = useState(false);

  const loadDevices = useCallback(() => { api.auth.devices().then((r) => setDevices(r.devices)).catch(() => setDevices([])); }, []);
  useFocusEffect(loadDevices);
  if (!user) return null;

  const rename = async () => {
    const name = await ask({ title: t('Your name'), initial: user.name, ok: t('Save'), validate: (v) => (v.length > 60 ? t('Up to 60 characters.') : null) });
    if (!name) return;
    try { const r = await api.auth.update({ name }); setUser(r.user); toast(t('Name saved')); } catch (e) { fail(e); }
  };

  const picture = async () => {
    const act = await choose<'pick' | 'remove'>({ title: t('Profile picture'), choices: [
      { value: 'pick', label: t('Choose a photo') },
      ...(user.hasAvatar ? [{ value: 'remove' as const, label: t('Remove picture'), danger: true }] : []),
    ] });
    if (act === 'remove') { try { setUser((await api.auth.removeAvatar()).user); } catch (e) { fail(e); } return; }
    if (act !== 'pick') return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (res.canceled) return;
    setBusy(true);
    try {
      await api.notifications.unread().catch(() => {}); // let a due login rotation happen on the app's own connection
      const out = await new File(res.assets[0].uri).upload(`${API_BASE}/api/auth/avatar`, {
        httpMethod: 'POST', uploadType: UploadType.MULTIPART, fieldName: 'avatar', mimeType: res.assets[0].mimeType || 'image/jpeg',
        headers: { Cookie: cookieHeader(API_BASE), 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
      storeSetCookie(API_BASE, out.headers['set-cookie'] ?? out.headers['Set-Cookie']);
      const data = JSON.parse(out.body || '{}');
      if (out.status >= 300) throw new ApiError(data.error || t('The picture didn’t upload. Try again.'), out.status);
      setUser(data.user);
      toast(t('Picture saved'));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const changeEmail = async () => {
    const email = await ask({ title: t('Change your email'), body: t('We’ll send a link to the new address to confirm it.'), initial: user.email, ok: t('Next') });
    if (!email || email === user.email) return;
    const password = user.hasPassword === false ? undefined : await ask({ title: t('Your password'), body: t('To keep your account safe.'), secure: true, ok: t('Change email') });
    if (user.hasPassword !== false && !password) return;
    try { await api.auth.changeEmail(email, password ?? undefined); toast(t('Check your email'), t('Open the link we sent to $1.', email)); } catch (e) { fail(e); }
  };

  const changePassword = async () => {
    const current = await ask({ title: t('Change your password'), body: t('Enter your current password. We’ll email you a code.'), secure: true, ok: t('Send code') });
    if (!current) return;
    try {
      await api.auth.passwordCode(current);
      const code = await ask({ title: t('Enter the code'), body: t('We sent a 6-digit code to $1.', user.email), ok: t('Next') });
      if (!code) return;
      const { ticket } = await api.auth.verifyPasswordCode(code);
      const pw = await ask({ title: t('New password'), body: t('At least 8 characters.'), secure: true, ok: t('Next'), validate: (v) => (v.length < 8 ? t('At least 8 characters.') : null) });
      if (!pw) return;
      const again = await ask({ title: t('Type it again'), secure: true, ok: t('Change password'), validate: (v) => (v !== pw ? t('The passwords don’t match.') : null) });
      if (!again) return;
      await api.auth.setPassword(ticket, pw, again);
      toast(t('Password changed'));
    } catch (e) { fail(e); }
  };

  const signOutDevice = async (d: Device) => {
    if (!(await confirm({ title: t('Sign out $1?', d.name), ok: t('Sign out'), danger: true }))) return;
    try { await api.auth.signOutDevice(d.id); loadDevices(); } catch (e) { fail(e); }
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space[3], paddingVertical: space[4] }}>
        <Avatar name={user.name} uri={user.hasAvatar ? user.avatarUrl : null} size={96} />
        <Text variant="title">{user.name}</Text>
        <Text tone="ink3">{user.email}</Text>
        <Button small kind="glass" icon="camera" title={t('Change picture')} busy={busy} onPress={picture} />
      </View>

      <Section title={t('Your details')}>
        <Row icon="profile" title={t('Name')} detail={user.name} onPress={rename} />
        <Row icon="mail" title={t('Email')} detail={user.email} onPress={changeEmail} />
        {user.hasPassword !== false && <Row icon="key" title={t('Password')} detail="••••••••" onPress={changePassword} />}
      </Section>

      <Section title={t('Logged in on')}>
        {(devices ?? []).map((d) => (
          <Row key={d.id} icon="phone" title={d.name + (d.current ? ` · ${t('This phone')}` : '')}
            detail={t('Last active $1', timeAgo(d.lastActiveAt || d.loggedInAt))}
            onPress={d.current ? undefined : () => signOutDevice(d)}
            right={d.current ? <View /> : <Text tone="link" variant="small">{t('Sign out')}</Text>} />
        ))}
        {devices && devices.length > 1 && (
          <Row icon="logout" title={t('Sign out everywhere else')} onPress={async () => {
            if (!(await confirm({ title: t('Sign out of your other devices?'), ok: t('Sign out'), danger: true }))) return;
            try { await api.auth.signOutOthers(); loadDevices(); toast(t('Signed out of your other devices')); } catch (e) { fail(e); }
          }} />
        )}
      </Section>

      <Section>
        <Row icon="star" title={t('Review Momento')} onPress={() => router.push('/reviews')} />
        <Row icon="logout" title={t('Log out')} danger onPress={async () => {
          if (await confirm({ title: t('Log out?'), ok: t('Log out') })) { try { await logout(); } catch (e) { fail(e); } }
        }} />
      </Section>
    </Screen>
  );
}
