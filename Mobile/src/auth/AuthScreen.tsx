import { useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api, ApiError, type Device } from '@/api';
import { useI18n } from '@/i18n';
import { store } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useFeedback } from '@/ui/Feedback';
import { timeAgo } from '@/ui/format';
import { GlassSurface } from '@/ui/glass';
import { GoogleMark } from '@/ui/GoogleMark';
import { tick } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { Card, Field, Row, Screen, TopBar } from '@/ui/Layout';
import { isoDay, pickBirthday } from '@/ui/pickers';
import { Text } from '@/ui/Text';
import { useAccount } from './AccountProvider';
import { afterLogin } from './afterLogin';
import { useSwitchAccount } from './useSwitchAccount';
import { devMode } from '@/dev/devMode';
import { googleTicket, type GoogleTicket } from './googleSignIn';
import { RobotCheck } from './RobotCheck';
import { ageOf, checkSignup, needsGuardian, type SignupProblem } from './signupRules';

export type AuthMode = 'signup' | 'login';

/** The album code they scanned before signing in, if any */
function pendingAlbum(): string | undefined {
  try {
    const p = JSON.parse(store.get('pending-join') || '{}') as { code?: string; kind?: string };
    return p.kind !== 'group' ? p.code : undefined;
  } catch { return undefined; }
}

/**
 * Sign up and log in, native: the website's sign-in window (Sign up | Log in) as one screen, with the same wording,
 * age check and terms. Only the "I'm not a robot" box is a web page (RobotCheck), because the server requires it.
 *
 * Log in is POST /api/auth/login. When the account already has the most devices logged in, the server answers
 * 409 SESSION_LIMIT_REACHED with the list: pick one to sign out, and this phone takes its place.
 * "Continue with Google" (Issue 7) is the small glass button beside the main one: as on the site, it needs no robot box
 * (Google has already checked the person), and only a new account is asked for the date of birth (see googleSignIn.ts).
 */
export function AuthScreen({ initial, email: knownEmail }: { initial: AuthMode; email?: string }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { config, setUser, user } = useAccount();
  const switcher = useSwitchAccount();
  const waiting = user === null ? switcher.others.filter((a) => a.token) : [];
  const { toast, fail, ask } = useFeedback();
  const [mode, setMode] = useState<AuthMode>(initial);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(knownEmail ?? '');
  const [password, setPassword] = useState('');
  const [birthday, setBirthday] = useState<Date | null>(null);
  const [guardianOk, setGuardianOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [robot, setRobot] = useState<string | null>(null);   // the site key while the robot box is up
  const [limit, setLimit] = useState<{ devices: Device[]; token: string; max: number } | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  /** Google's answer for a new account still waiting for its date of birth: sent again without another trip to Google */
  const [google, setGoogle] = useState<GoogleTicket | null>(null);

  const signup = mode === 'signup';
  const birthDate = birthday ? isoDay(birthday) : '';
  const joinCode = pendingAlbum();
  const message = (e: unknown) => (e instanceof Error ? e.message : t('Something went wrong'));

  const switchTo = (m: AuthMode) => { setMode(m); setError(null); };

  const problemText = (p: SignupProblem) => ({
    name: t('Enter your name so guests know who added each photo.'),
    email: t('Enter an email address like name@example.com.'),
    password: t('Use at least 8 characters for your password.'),
    birthDate: t('Enter your date of birth.'),
    tooYoung: t('You need to be at least 16 to use Momento.'),
    guardian: t('You’re under 18: ask a parent or guardian, then tick the box to say they agree.'),
  })[p];

  // Sign up, first half: check the fields, then show the robot box
  const startSignup = async () => {
    const problem = checkSignup({ name, email, password, birthDate, guardianOk });
    if (problem) { setError(problemText(problem)); return; }
    Keyboard.dismiss();
    setBusy(true); setError(null);
    try {
      const siteKey = (config ?? await api.config()).captcha?.siteKey;
      if (siteKey) setRobot(siteKey);
      else setError(t('Sign-up is temporarily unavailable. Please try again later.'));
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  };

  // Second half: the box is ticked, so make the account. A token works once, so a retry ticks it again.
  const finishSignup = async (captchaToken: string) => {
    setRobot(null);
    setBusy(true); setError(null);
    try {
      const { user } = await api.auth.signup({
        name: name.trim(), email: email.trim(), password, birthDate, guardianOk,
        acceptTerms: true, termsVersion: config?.termsVersion, captchaToken, joinCode,
      });
      setUser(user);
      toast(t('You’re logged in'), t('Please verify your email after signing up.'));
      afterLogin();
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  };

  const logIn = async () => {
    if (!email.trim() || !password) { setError(t('Enter your email and password.')); return; }
    setBusy(true); setError(null);
    try {
      const { user } = await api.auth.login({ email: email.trim(), password });
      setUser(user);
      afterLogin();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_LIMIT_REACHED' && typeof e.data.pendingLoginToken === 'string') {
        setLimit({ devices: (e.data.devices as Device[]) ?? [], token: e.data.pendingLoginToken, max: Number(e.data.max) || 3 });
      } else setError(message(e));
    } finally { setBusy(false); }
  };

  // a real login or sign-up always goes to Momento: leave dev mode first, or the demo would answer it
  const real = () => { if (devMode.on()) devMode.leave(); };
  const submit = () => { if (!busy && !googleBusy) { real(); (signup ? startSignup : logIn)(); } };

  // Continue with Google: the browser trip (or the ticket kept from the last one), then sign in. As on the site, the
  // date of birth goes along when it's filled in; a new account without it is asked for it, then presses Google again.
  const withGoogle = async () => {
    if (busy || googleBusy) return;
    real();
    Keyboard.dismiss();
    let age: { birthDate?: string; guardianOk?: boolean } = {};
    if (signup && birthDate) {
      const a = ageOf(birthDate);
      if (a == null || a < 16) { setError(problemText(a == null ? 'birthDate' : 'tooYoung')); return; }
      if (needsGuardian(a) && !guardianOk) { setError(problemText('guardian')); return; }
      age = { birthDate, guardianOk };
    }
    setGoogleBusy(true); setError(null);
    let pass = google && google.until > Date.now() ? google : null;
    try {
      if (!pass) {
        pass = await googleTicket();
        if (!pass) return;   // they closed the browser
      }
      const { user } = await api.auth.google({ ticket: pass.ticket, verifier: pass.verifier, acceptTerms: true, termsVersion: config?.termsVersion, ...age });
      setGoogle(null);
      setUser(user);
      afterLogin();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : (e as Error)?.message;
      if (e instanceof ApiError && code === 'SESSION_LIMIT_REACHED' && typeof e.data.pendingLoginToken === 'string') {
        setGoogle(null);
        setLimit({ devices: (e.data.devices as Device[]) ?? [], token: e.data.pendingLoginToken, max: Number(e.data.max) || 3 });
      } else if (code === 'age-required') {
        setGoogle(pass);
        setMode('signup');
        setError(t('New to Momento? Enter your date of birth, then press Continue with Google again.'));
      } else if (code === 'age-invalid' || code === 'too-young' || code === 'guardian-required') {
        setGoogle(pass);
        setError(message(e));
      } else {
        setGoogle(null);
        setError(code === 'cancelled' ? t('Google sign-in was cancelled.') : code === 'failed' ? t('Google sign-in didn’t go through. Try again.') : message(e));
      }
    } finally { setGoogleBusy(false); }
  };

  const takeover = async (pick: { deviceId: string } | { oldest: true }) => {
    if (!limit) return;
    setBusy(true);
    try {
      const { user, signedOut } = await api.auth.takeover(limit.token, pick);
      setUser(user);
      toast(t('You’re logged in'), signedOut?.name ? t('Signed out of $1', signedOut.name) : undefined);
      afterLogin();
    } catch (e) {
      fail(e);
      setLimit(null);
    } finally { setBusy(false); }
  };

  const forgot = async () => {
    const value = await ask({ title: t('Reset your password'), body: t('We’ll email you a link to choose a new one.'), placeholder: t('Email'), initial: email, ok: t('Send link') });
    if (!value) return;
    try { await api.auth.forgotPassword(value); toast(t('Check your email'), t('If there’s an account for $1, a reset link is on its way.', value)); }
    catch (e) { fail(e); }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (limit) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={t('Too many devices')} onBack={() => setLimit(null)} />
        <Screen>
          <Text tone="ink2">{t('%1 devices are logged in. Sign one out to continue here.', limit.max)}</Text>
          <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
            {limit.devices.map((d) => (
              <Row key={d.id} icon="phone" title={d.name} detail={t('Last active $1', timeAgo(d.lastActiveAt || d.loggedInAt))}
                onPress={() => takeover({ deviceId: d.id })} right={<Text tone="link" variant="bodyStrong">{t('Sign out')}</Text>} />
            ))}
          </Card>
          <Button title={t('Sign out the oldest')} kind="glass" busy={busy} onPress={() => takeover({ oldest: true })} />
        </Screen>
      </View>
    );
  }

  const title = joinCode
    ? (signup ? t('Sign up to join the album') : t('Log in to join the album'))
    : (signup ? t('Create your account') : t('Welcome back'));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar onBack={close} />
      <Screen>
        <View style={{ gap: space[1] }}>
          <Text variant="display">{title}</Text>
          <Text tone="ink2">{signup ? t('Keep every album you join, and add your photos in one tap.') : t('Log in to see your albums.')}</Text>
        </View>
        {/* the other accounts still logged in on this phone: back to one without logging in (Audit #2, Issue 6) */}
        {!signup && waiting.length > 0 && (
          <Card style={{ paddingHorizontal: 0, paddingVertical: space[1] }}>
            {waiting.map((a) => (
              <Row key={a.id} icon="profile" title={t('Continue as %1', a.name)} detail={a.email} onPress={() => switcher.switchTo(a)} />
            ))}
          </Card>
        )}
        {/* Two separate, equal buttons (Audit #1, Issue 1): a sliding toggle read as on/off, as if one were switched off */}
        <View style={styles.choose} accessibilityRole="tablist" accessibilityLabel={t('Sign up or log in')}>
          <Button kind="glass" title={t('Sign up')} selected={signup} onPress={() => switchTo('signup')} style={styles.chooseOne} />
          <Button kind="glass" title={t('Log in')} selected={!signup} onPress={() => switchTo('login')} style={styles.chooseOne} />
        </View>

        {signup ? (
          <>
            <Field label={t('Your name')} value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
            <Pressable accessibilityRole="button" accessibilityLabel={t('Date of birth')}
              onPress={async () => { Keyboard.dismiss(); const d = await pickBirthday(birthday); if (d) setBirthday(d); }}>
              <View pointerEvents="none">
                <Field label={t('Date of birth')} value={birthday ? birthday.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : ''}
                  placeholder={t('Choose a date')} editable={false} />
              </View>
            </Pressable>
            {needsGuardian(ageOf(birthDate)) ? (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: guardianOk }} onPress={() => setGuardianOk(!guardianOk)} style={styles.check}>
                <View style={[styles.box, { borderColor: c.ink3 }, guardianOk && { backgroundColor: c.tide, borderColor: c.tide }]}>
                  {guardianOk ? <Icon name="check" size={16} color={c.paper} strokeWidth={3} /> : null}
                </View>
                <Text variant="small" tone="ink2" style={{ flex: 1 }}>{t('I’m under 18, and a parent or guardian knows I’m using Momento and agrees to the Terms.')}</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}

        <Field label={t('Email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Field label={t('Password')} value={password} onChangeText={setPassword} secureTextEntry
          autoComplete={signup ? 'new-password' : 'current-password'} textContentType={signup ? 'newPassword' : 'password'}
          onSubmitEditing={submit} returnKeyType="go" error={error} />
        {signup ? null : <Button kind="plain" title={t('Forgot your password?')} onPress={forgot} />}

        <View style={styles.actions}>
          <Button big title={signup ? t('Create account') : t('Log in')} busy={busy} disabled={googleBusy} onPress={submit} style={{ flex: 7 }} />
          <GlassSurface variant="clear" onPress={() => { tick(); withGoogle(); }} disabled={busy || googleBusy}
            accessibilityRole="button" accessibilityLabel={t('Continue with Google')} accessibilityState={{ disabled: busy, busy: googleBusy }}
            style={[styles.google, { minHeight: size.btnLg }]}>
            {googleBusy ? <ActivityIndicator color={c.ink} /> : <GoogleMark />}
          </GlassSurface>
        </View>

        {signup ? (
          <Text variant="small" tone="ink3" style={{ textAlign: 'center' }}>
            {t('By creating an account, you confirm you’re 16 or older and agree to Momento’s')}{' '}
            <Text variant="small" tone="link" onPress={() => router.push('/terms')}>{t('Terms')}</Text>{' '}{t('and')}{' '}
            <Text variant="small" tone="link" onPress={() => router.push('/privacy')}>{t('Privacy Policy')}</Text>.
          </Text>
        ) : null}
      </Screen>
      {robot ? <RobotCheck siteKey={robot} onToken={finishSignup} onCancel={() => setRobot(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  choose: { flexDirection: 'row', gap: space[3] },
  chooseOne: { flex: 1 },
  check: { flexDirection: 'row', gap: space[3], alignItems: 'flex-start' },
  // the main button and Google, 70 / 30
  actions: { flexDirection: 'row', gap: space[3], alignItems: 'stretch' },
  google: { flex: 3, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  box: { width: 24, height: 24, borderRadius: radius.chip / 1.5, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
