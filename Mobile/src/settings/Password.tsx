import { useEffect, useState } from 'react';
import { api, ApiError, type User } from '@/api';
import { useAccount } from '@/auth/AccountProvider';
import { useI18n } from '@/i18n';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { Field } from '@/ui/Layout';
import { Text } from '@/ui/Text';
import { message, usePasswordCall } from './account';
import { FormActions, NoteLine, type Note } from './parts';

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : undefined);

/** Changing the password: 1 the current password, 2 the emailed code, 3 the new one. Other devices are logged out */
export function PasswordForm({ close, onChanged }: { close: () => void; onChanged: () => void }) {
  const { t } = useI18n();
  const { user, setUser, refresh } = useAccount();
  const { toast } = useFeedback();
  const call = usePasswordCall();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [current, setCurrent] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [ticket, setTicket] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  // the email may have been confirmed since the app last looked
  useEffect(() => { if (user && !user.emailVerified) refresh(); }, []);
  if (!user) return null;

  const bad = (text: string) => setNote({ kind: 'error', text });
  const go = (n: 1 | 2 | 3, say: Note = null) => {
    setStep(n);
    setNote(say);
    if (n === 1) { setTicket(''); setCode(''); setNext(''); setAgain(''); }
  };
  const run = async (fn: () => Promise<void>, failed: (e: unknown) => void) => {
    setBusy(true);
    try { await fn(); } catch (e) { failed(e); } finally { setBusy(false); }
  };

  if (!user.emailVerified) {
    return (
      <>
        <Text variant="small" tone="ink2">{t('Confirm your email before changing your password. Open the link we sent to {0}.').replace('{0}', user.email)}</Text>
        <NoteLine note={note} />
        <FormActions submit={t('Send the link again')} busy={busy} onCancel={close} onSubmit={() => run(async () => {
          await api.auth.resendVerification();
          setNote({ kind: 'ok', text: t('Sent. Check $1, including spam.', user.email) });
        }, (e) => bad(message(e)))} />
      </>
    );
  }

  const send = () => {
    if (!current) { bad(t('Enter your current password.')); return; }
    run(async () => {
      const r = await call<{ sentTo?: string }>('POST', '/api/auth/password/code', { currentPassword: current });
      setCurrent('');
      setSentTo(r.sentTo || user.email);
      go(2);
    }, (e) => { bad(message(e)); if (codeOf(e) === 'unverified') refresh(); });
  };
  const verify = () => {
    if (code.length !== 6) { bad(t('Enter the 6-digit code from the email.')); return; }
    run(async () => {
      setTicket((await api.auth.verifyPasswordCode(code)).ticket);
      go(3);
    }, (e) => bad(message(e) + (codeOf(e) === 'code-expired' ? ` ${t('Use “Send a new code”.')}` : '')));
  };
  const change = () => {
    if (next.length < 8) { bad(t('Use at least 8 characters for your new password.')); return; }
    if (next !== again) { bad(t('The two new passwords don’t match.')); return; }
    run(async () => {
      const r = (await api.auth.setPassword(ticket, next, again)) as { user: User };
      setUser(r.user);
      toast(t('Password changed'), t('Other devices have been logged out.'));
      onChanged();
    }, (e) => {
      // the code step timed out: start again from the current password
      if (codeOf(e) === 'code-needed') go(1, { kind: 'error', text: message(e) });
      else bad(message(e));
    });
  };

  if (step === 1) {
    return (
      <>
        <Text variant="small" tone="ink2">{t('First enter your current password. We’ll email you a 6-digit code to make sure it’s you.')}</Text>
        <Field label={t('Current password')} value={current} onChangeText={setCurrent} secureTextEntry autoFocus autoCapitalize="none"
          autoComplete="current-password" returnKeyType="send" onSubmitEditing={send} />
        <NoteLine note={note} />
        <FormActions submit={t('Send code')} busy={busy} onSubmit={send} onCancel={close} />
      </>
    );
  }
  if (step === 2) {
    return (
      <>
        <Text variant="small" tone="ink2">{t('We sent a 6-digit code to {0}. Enter it below; it works for 10 minutes.').replace('{0}', sentTo)}</Text>
        <Field label={t('6-digit code')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} autoFocus placeholder="••••••"
          keyboardType="number-pad" autoComplete="one-time-code" onSubmitEditing={verify} />
        <NoteLine note={note} />
        <FormActions submit={t('Continue')} busy={busy} onSubmit={verify} onCancel={close}>
          {/* a new code needs the current password again */}
          <Button kind="plain" title={t('Send a new code')} onPress={() => go(1, { text: t('Enter your current password again and we’ll send a new code.') })} />
        </FormActions>
      </>
    );
  }
  return (
    <>
      <Text variant="title2" accessibilityRole="header">{t('Choose a new password')}</Text>
      <Text variant="small" tone="ink2">{t('At least 8 characters, and different from your current password.')}</Text>
      <Field label={t('New password')} value={next} onChangeText={setNext} secureTextEntry autoFocus autoCapitalize="none" autoComplete="new-password" />
      <Field label={t('New password again')} value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" autoComplete="new-password"
        returnKeyType="done" onSubmitEditing={change} />
      <NoteLine note={note} />
      <FormActions submit={t('Change password')} busy={busy} onSubmit={change} onCancel={() => go(1, { text: t('Password not changed.') })} />
    </>
  );
}
