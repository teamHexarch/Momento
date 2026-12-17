import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { api } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { tick } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { Field, Row, Section } from '@/ui/Layout';
import { Menu } from '@/ui/Menu';
import { Text } from '@/ui/Text';
import { message, uploadAvatar, usePasswordCall } from './account';
import { PasswordForm } from './Password';
import { FormActions, NoteLine, styles, type Note } from './parts';

type Panel = 'name' | 'email' | 'password';

/** Your details: each line shows what it's set to; Change opens the form under it, one at a time */
export function Details({ onPasswordChanged }: { onPasswordChanged: () => void }) {
  const { t } = useI18n();
  const { user } = useAccount();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [changed, setChanged] = useState(false);
  const open = user ? panel : null;
  const close = () => setPanel(null);
  const toggle = (p: Panel) => {
    if (!user) { router.push('/login'); return; }
    setChanged(false);
    setPanel(open === p ? null : p);
  };
  const line = (p: Panel, title: string, detail: string, form: ReactNode, after?: ReactNode) => (
    <View>
      <Row title={title} detail={detail} right={
        <Button kind={open === p ? 'primary' : 'glass'} title={open === p ? t('Close') : t('Change')} accessibilityLabel={`${open === p ? t('Close') : t('Change')}: ${title}`}
          disabled={user === undefined} onPress={() => toggle(p)} />
      } />
      {open === p && <View style={styles.body}>{form}</View>}
      {after}
    </View>
  );
  const google = user?.providers?.includes('google') ? ` ${t('(with Google)')}` : '';

  return (
    <Section title={t('Your Details')}>
      <Photo />
      {line('name', t('Name'), user === undefined ? '…' : user?.name || t('Not set'), <NameForm close={close} />)}
      {line('email', t('Email'), user === undefined ? '…' : user ? user.email + google : t('not logged in'), <EmailForm close={close} />)}
      {!!user?.hasPassword && line('password', t('Password'), '••••••••',
        <PasswordForm close={close} onChanged={() => { close(); setChanged(true); onPasswordChanged(); }} />,
        changed && <View style={styles.body}><NoteLine note={{ kind: 'ok', text: t('Password changed. Other devices have been logged out.') }} /></View>)}
      <YourData />
    </Section>
  );
}

/**
 * Uploaded to the account, shown everywhere your name is. The photo is a button: it opens a small menu to change or
 * remove it (with no photo yet, it goes straight to choosing one), so those choices aren't always out (Audit #2 Issue 21).
 */
function Photo() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { user, setUser } = useAccount();
  const { toast, fail, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    if (!user) { router.push('/login'); return; }
    try {
      // the phone's own crop screen stands in for the website's round crop window
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], shape: 'oval', quality: 0.9 });
      if (res.canceled) return;
      const photo = res.assets[0];
      if ((photo.fileSize ?? 0) > 10 * 1024 * 1024) { toast(t('That photo is too big'), t('Choose one under 10 MB.'), { danger: true }); return; }
      setBusy(true);
      setUser(await uploadAvatar(photo.uri, photo.mimeType || 'image/jpeg'));
      toast(t('Profile photo updated'), t('Your friends will see it in groups and albums.'));
    } catch (e) { fail(e, t('Couldn’t update your photo')); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!(await confirm({ title: t('Remove your profile photo?'), body: t('Your initials show instead.'), ok: t('Remove photo'), danger: true }))) return;
    setBusy(true);
    try { setUser((await api.auth.removeAvatar()).user); toast(t('Profile photo removed')); } catch (e) { fail(e, t('Couldn’t remove your photo')); } finally { setBusy(false); }
  };

  const has = !!user?.avatarUrl;
  const press = (open: () => void) => {
    tick();
    if (!user) { router.push('/login'); return; }
    if (has) open(); else pick();
  };

  return (
    <Menu label={t('Profile Photo')} align="start" items={[
      { label: t('Change Photo'), icon: 'image', onPress: pick },
      { label: t('Remove Photo'), icon: 'trash', danger: true, onPress: remove },
    ]} trigger={(open) => (
      <Pressable
        accessibilityRole="button" accessibilityLabel={t('Profile Photo')}
        accessibilityHint={has ? t('Change or remove your profile photo') : t('Add Photo')}
        accessibilityState={{ busy, disabled: busy || user === undefined }} disabled={busy || user === undefined}
        onPress={() => press(open)} unstable_pressDelay={60}
        style={({ pressed }) => [styles.body, tile.row, pressed && { backgroundColor: c.track }]}
      >
        <View>
          <Avatar name={user?.name || user?.email || t('You')} uri={user?.avatarUrl} size={48} />
          {/* says the photo can be pressed; a spinner while it uploads */}
          <View style={[tile.badge, { backgroundColor: c.print, borderColor: c.rule }]}>
            {busy ? <ActivityIndicator size={12} color={c.ink2} /> : <Icon name="camera" size={12} color={c.ink} strokeWidth={2.2} />}
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{t('Profile Photo')}</Text>
          <Text tone="ink2" style={styles.detail}>{t('Shown beside your name in groups and albums')}</Text>
        </View>
      </Pressable>
    )} />
  );
}

const tile = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.menu },
  badge: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

function NameForm({ close }: { close: () => void }) {
  const { t } = useI18n();
  const { user, setUser } = useAccount();
  const { toast } = useFeedback();
  const [name, setName] = useState(user?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const v = name.trim();
    if (!v) { setError(t('Enter your name so guests know who added each photo.')); return; }
    setBusy(true);
    try { setUser((await api.auth.update({ name: v })).user); toast(t('Name saved'), v); close(); } catch (e) { setError(message(e)); setBusy(false); }
  };

  return (
    <>
      <Field label={t('Your name')} value={name} onChangeText={(v) => { setName(v); setError(null); }} error={error} autoFocus maxLength={40}
        autoComplete="name" placeholder={t('For example Priya Shah')} returnKeyType="done" onSubmitEditing={save} />
      <FormActions submit={t('Save name')} busy={busy} onSubmit={save} onCancel={close} />
    </>
  );
}

/** The current inbox approves the move first, then the new one confirms it, which logs every device out */
function EmailForm({ close }: { close: () => void }) {
  const { t } = useI18n();
  const { user } = useAccount();
  const { toast } = useFeedback();
  const call = usePasswordCall();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const bad = (text: string) => setNote({ kind: 'error', text });

  const save = async () => {
    const next = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) { bad(t('Enter an email address like name@example.com.')); return; }
    if (next === user.email) { bad(t('That’s already your email.')); return; }
    if (user.hasPassword && !password) { bad(t('Enter your password to change your email.')); return; }
    setBusy(true);
    try {
      const { approveFrom } = await call<{ approveFrom?: string }>('POST', '/api/auth/email', { email: next, password: password || undefined });
      const from = approveFrom || user.email;
      setEmail('');
      setPassword('');
      setNote({ kind: 'ok', text: t('Approval link sent to $1. Open it there to approve moving your account to $2. Nothing changes until you do.', from, next) });
      toast(t('Check your current inbox'), from);
    } catch (e) { bad(message(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <Field label={t('New email')} value={email} onChangeText={setEmail} autoFocus placeholder="name@example.com"
        keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      {user.hasPassword && <Field label={t('Your password')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" />}
      <Text variant="small" tone="ink2">{t('We’ll email your current address first so you can approve the change, then you confirm it from the new one.')}</Text>
      <NoteLine note={note} />
      <FormActions submit={t('Change email')} busy={busy} onSubmit={save} onCancel={close} />
    </>
  );
}

/** A copy of everything the account holds, as one file (GET /api/auth/me/export), kept through the share sheet */
function YourData() {
  const { t } = useI18n();
  const { user } = useAccount();
  const { fail } = useFeedback();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    if (!user) { router.push('/login'); return; }
    setBusy(true);
    try {
      const data = await api.auth.exportData();
      const file = new File(Paths.cache, `momento-data-${new Date().toISOString().slice(0, 10)}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('Download my data') });
    } catch (e) { fail(e, t('Couldn’t download your data')); } finally { setBusy(false); }
  };

  return (
    <Row title={t('Your Data')} detail={t('A file with your profile, albums, photo list and choices')}>
      <Button kind="glass" title={t('Download my data')} busy={busy} disabled={user === undefined} onPress={download} style={{ alignSelf: 'flex-end', marginTop: space[2] }} />
    </Row>
  );
}
