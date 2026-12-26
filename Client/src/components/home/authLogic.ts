import { onLegacyReady } from '@/lib/legacy';
import { api, type ApiError, type PendingSignup, type User } from '@/lib/api';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Err = ApiError;
const W = () => window as any;
const M = () => W().Momento;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;

/**
 * Sign up / log in on the home page (window.openAuth), the new-device step, Google sign-in, and the links from emails
 * (password reset, approving an email change, and how a link went). Moved from the old home page script unchanged,
 * attached to the AuthDialog markup. Returns a function that removes what it added.
 */
export function setUpAuth(): () => void {
  const cleanup: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(el: EventTarget, type: K | string, fn: (e: any) => void) => { el.addEventListener(type, fn); cleanup.push(() => el.removeEventListener(type, fn)); };
  const useCursor = matchMedia('(pointer: fine)').matches && !reduced();

  const dialog = $<HTMLDialogElement>('authDialog');
  const form = $<HTMLFormElement>('authForm');
  const body = form.querySelector<HTMLElement>('.auth-body')!;
  const scroller = form.querySelector<HTMLElement>('.auth-scroll')!;
  // On a short screen the form scrolls under the heading: its top fades by as much as has gone under, up to 36px
  on(scroller, 'scroll', () => scroller.style.setProperty('--fade', `${Math.min(36, Math.max(0, scroller.scrollTop))}px`));
  const done = $('authDone');
  const title = $('authTitle');
  const sub = $('authSub');
  const scanNote = $('authScan');
  const skip = $<HTMLButtonElement>('authSkip');
  const error = $('authError');
  const submit = $<HTMLButtonElement>('authSubmit');
  let captchaWidget: any = null, captchaToken = '', captchaReady: Promise<string> | null = null;
  // Set when Create account is pressed before the box is ticked: ticking it then sends the form
  let pendingSubmit = false;
  const captchaStep = $('captchaStep');
  const captchaStatus = $('captchaStatus');
  // Google reCAPTCHA's "I'm not a robot" box. Nothing is loaded from Google until Create account is pressed (audit 21):
  // then the script loads and the box appears right above the button. The public site key comes from the server.
  function loadCaptcha(): Promise<string> {
    return (captchaReady ||= (async () => {
      const { captcha } = await api.config();
      if (!captcha?.siteKey) throw new Error('Sign-up is temporarily unavailable. Please try again later.');
      if (!W().grecaptcha?.render) await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        const fail = () => { clearTimeout(timer); script.remove(); reject(new Error('Security check could not load. Reopen sign-up to retry.')); };
        const timer = setTimeout(fail, 15000);
        W().__momentoRecaptchaReady = () => { clearTimeout(timer); resolve(); };
        script.src = 'https://www.google.com/recaptcha/api.js?render=explicit&onload=__momentoRecaptchaReady';
        script.async = true;
        script.onerror = fail;
        document.head.append(script);
      });
      return captcha.siteKey as string;
    })().catch((err) => { captchaReady = null; throw err; })); // pressing Create account again retries
  }
  const reveal = (el: Element) => el.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  async function showCaptcha() {
    captchaStep.hidden = false;
    // Scrolled to the button under it, so the box and Create account are both on screen
    reveal(submit);
    if (captchaWidget !== null) return;
    captchaStatus.textContent = 'Loading security check…';
    try {
      const siteKey = await loadCaptcha();
      if (captchaWidget !== null || captchaStep.hidden) return;
      // Its picture puzzle opens at the end of the page, which this (modal) window would cover: move it into the
      // window as soon as it appears
      const adopt = new MutationObserver(() => {
        const frame = document.querySelector('body > div iframe[src*="/recaptcha/"][src*="bframe"]');
        if (!frame) return;
        let box: Element = frame;
        while (box.parentElement && box.parentElement !== document.body) box = box.parentElement;
        if (box.parentElement === document.body) { box.classList.add('rc-puzzle'); dialog.append(box); adopt.disconnect(); }
      });
      adopt.observe(document.body, { childList: true, subtree: true });
      cleanup.push(() => adopt.disconnect());
      captchaWidget = W().grecaptcha.render('signupCaptcha', {
        sitekey: siteKey,
        theme: M().theme?.resolved === 'dark' ? 'dark' : 'light',
        callback: (token: string) => {
          captchaToken = token; captchaStatus.textContent = '';
          // Ticking the box finishes what Create account started
          if (pendingSubmit) { pendingSubmit = false; form.requestSubmit(); }
        },
        'expired-callback': () => { captchaToken = ''; captchaStatus.textContent = 'Security check expired. Please tick the box again.'; },
        'error-callback': () => { captchaToken = ''; captchaStatus.textContent = 'Security check failed. Please retry or reload the page.'; },
      });
      captchaStatus.textContent = '';
    } catch (err) { captchaStatus.textContent = (err as Error).message; }
    reveal(submit); // it just grew
  }
  function hideCaptcha() { captchaStep.hidden = true; pendingSubmit = false; }
  const tabs = [...form.querySelectorAll<HTMLElement>('[role="tab"]')];
  let onDone: (() => void) | null = null, fromScan = false;

  const field = (n: string) => form.querySelector(`[name="${n}"]`) as HTMLInputElement;
  // Sent with sign-up and Google so the server keeps a consent record: what was agreed to, and which version. Pressing
  // Create account or Continue with Google is the agreement (the line next to each button says so).
  // The server's current version (/api/config termsVersion, audit 9); public/assets/api.js is the fallback until it answers
  let termsVersion: string = (window as unknown as { MOMENTO_TERMS_VERSION?: string }).MOMENTO_TERMS_VERSION || '2026-11-20';
  const consent = () => ({ acceptTerms: true, termsVersion });
  // ---- The age check: date of birth on Sign up (and before a new Google account). Under 16 can't join; 16 and 17
  // tick the parent/guardian box. The server checks the same and keeps only the result, never the date ----
  const guardianRow = $('guardianRow');
  const ageOf = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    const now = new Date();
    let age = now.getFullYear() - +m[1];
    if (now.getMonth() + 1 < +m[2] || (now.getMonth() + 1 === +m[2] && now.getDate() < +m[3])) age--;
    return age;
  };
  // Said as soon as a whole date is in, not only on Create account: under 16 (or a date that can't be a birthday) is
  // said under the field and Create account can't be used; 16 and 17 get the parent/guardian box at once
  const ageNote = $('ageNote');
  const dobState = (): 'empty' | 'invalid' | 'young' | 'minor' | 'adult' => {
    const v = field('birthDate').value;
    if (!v) return 'empty';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    const born = m && new Date(+m[1], +m[2] - 1, +m[3]);
    const a = ageOf(v);
    if (!m || !born || born.getMonth() !== +m[2] - 1 || born > new Date() || +m[1] < 1900 || a == null || a < 0 || a > 120) return 'invalid';
    return a < 16 ? 'young' : a < 18 ? 'minor' : 'adult';
  };
  // Create account is held (aria-disabled) on Sign up while the date can't go through; Log in never is
  const syncBlocked = () => {
    if (form.dataset.mode === 'signup' && submit.hasAttribute('data-age-blocked')) submit.setAttribute('aria-disabled', 'true');
    else submit.removeAttribute('aria-disabled');
  };
  const showGuardian = () => {
    const state = dobState();
    guardianRow.hidden = state !== 'minor';
    const msg = state === 'invalid' ? 'Enter a real date of birth.' : state === 'young' ? 'You need to be at least 16 to use Momento.' : '';
    ageNote.textContent = msg; ageNote.hidden = !msg;
    const blocked = state === 'invalid' || state === 'young';
    field('birthDate').setAttribute('aria-invalid', String(blocked));
    submit.toggleAttribute('data-age-blocked', blocked);
    syncBlocked();
  };
  on(field('birthDate'), 'change', showGuardian);
  on(field('birthDate'), 'input', showGuardian);
  on(field('birthDate'), 'blur', showGuardian);
  // The age fields for the request, or an error shown on the form (null) when something is missing
  function ageFields(): { birthDate: string; guardianOk: boolean } | null {
    const birthDate = field('birthDate').value, age = ageOf(birthDate);
    if (!birthDate) { showError('Enter your date of birth.'); field('birthDate').focus(); return null; }
    if (dobState() === 'invalid' || age == null) { showError('Enter a real date of birth.'); field('birthDate').focus(); return null; }
    if (age < 16) { showError('You need to be at least 16 to use Momento.'); field('birthDate').focus(); return null; }
    const guardianOk = field('guardianOk').checked;
    if (age < 18 && !guardianOk) { showError('You’re under 18: ask a parent or guardian, then tick the box to say they agree.'); field('guardianOk').focus(); return null; }
    return { birthDate, guardianOk };
  }
  // An error the person can see: the dialog scrolls to it (on a phone it can sit below the fold)
  const showError = (msg: string) => { error.textContent = msg; if (msg) reveal(error); };
  const setLabel = (btn: Element, text: string) => btn.querySelectorAll('.roll > span').forEach((s) => { s.textContent = text; });
  // Busy: a turning ring and what's happening ("Logging in…"); null puts the normal label back
  function setBusy(text: string | null, idleText?: string) {
    submit.classList.toggle('is-busy', !!text);
    submit.setAttribute('aria-busy', String(!!text));
    if (!text) { setLabel(submit, idleText!); return; }
    submit.querySelectorAll('.roll > span').forEach((s) => { s.innerHTML = '<i class="btn-spin" aria-hidden="true"></i>'; s.append(text); });
  }
  // After logging in, go back to the album link that sent you here (albums.html only), or to your albums
  const nextPage = () => {
    const next = new URLSearchParams(location.search).get('next') || '';
    return /^(?:albums|events|reviews|review)(?:\.html)?([?#]|$)/.test(next) ? next : 'albums';
  };
  // Where signing in leads. After a "confirm your email" link opened while signed out, it is that link again (held in
  // this tab until now), so the address is confirmed by the person who knows the password
  const destination = () => {
    let token = '';
    try { token = sessionStorage.getItem('momento-verify') || ''; sessionStorage.removeItem('momento-verify'); } catch {}
    return token ? `${(window as unknown as { MOMENTO_API: string }).MOMENTO_API}/api/auth/verify-email?token=${encodeURIComponent(token)}` : nextPage();
  };
  // Sent here by an invite link (events.html?join=…): the dialog says so
  const fromInvite = /[?&]join=/.test(nextPage());
  // The album code in that invite link: sent with sign-up, so confirming the email joins the album
  const inviteCode = () => new URLSearchParams(nextPage().split('?')[1] || '').get('join') || undefined;
  // Coming back to this page (Back button) shouldn't leave the button stuck on "Opening your albums…"
  on(window, 'pageshow', (e: PageTransitionEvent) => { if (e.persisted && submit.classList.contains('is-busy')) { submit.disabled = false; setBusy(null, form.dataset.mode === 'signup' ? 'Create account' : 'Log in'); } });
  function setMode(mode: string) {
    form.dataset.mode = mode;
    syncBlocked();
    // (messages from the other tab's fields don't stay behind)
    form.querySelectorAll<HTMLElement>('.auth-field-error').forEach((p) => { p.hidden = true; p.textContent = ''; });
    form.querySelectorAll('[aria-invalid="true"]').forEach((f) => f.setAttribute('aria-invalid', 'false'));
    if (mode !== 'signup') hideCaptcha();
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.mode === mode)));
    field('password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    error.textContent = '';
    if (fromScan) {
      title.textContent = mode === 'signup' ? 'Join to add your photos' : 'Log in to add your photos';
      sub.textContent = 'Everyone at the wedding can see the album. Sign up to add yours, or log in if you’ve used Momento before.';
    } else if (fromInvite) {
      title.textContent = mode === 'signup' ? 'Sign up to join the album' : 'Log in to join the album';
      sub.textContent = 'You’ve been invited to a Momento album. Log in, or create an account if you’re new, and you’ll be taken straight to it.';
    } else {
      title.textContent = mode === 'signup' ? 'Create your account' : 'Welcome back';
      sub.textContent = mode === 'signup' ? 'Keep every album you join, and add your photos in one tap.' : 'Log in to see your albums.';
    }
    setLabel(submit, mode === 'signup' ? 'Create account' : 'Log in');
  }

  const openAuth = async (opts: { mode?: string; fromScan?: boolean; onDone?: () => void } = {}) => {
    wantGsi = true;
    if (googleId) loadGsi().catch(() => {});
    try { await M().sessionReady; } catch {}
    onDone = opts.onDone || null;
    fromScan = !!opts.fromScan;
    if (M().account.get()) {
      // Already signed in: scanning the code just opens the photobook; anything else carries straight on
      if (opts.fromScan) { onDone = null; opts.onDone?.(); return; }
      location.href = destination(); return;
    }
    scanNote.hidden = !fromScan;
    skip.hidden = !fromScan;
    showStep('form'); done.hidden = true;
    setMode(opts.mode || 'signup');
    // The custom cursor can't draw above a modal, so the normal cursor comes back
    document.documentElement.classList.remove('has-cursor');
    dialog.showModal();
  };
  W().openAuth = openAuth;
  cleanup.push(() => { if (W().openAuth === openAuth) delete W().openAuth; });
  function finish() {
    const cb = onDone; onDone = null;
    if (cb) cb();
  }
  on(dialog, 'close', () => {
    if (useCursor) document.documentElement.classList.add('has-cursor');
    finish();
  });
  // Closing by hand fades the card out first (success and redirects still close straight away)
  let closingAuth = false, downOutside = false;
  async function dismissAuth() {
    if (closingAuth || !dialog.open) return;
    closingAuth = true;
    let anim: Animation | null = null;
    if (!reduced()) {
      anim = form.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px) scale(.96)' }],
        { duration: 200, easing: 'cubic-bezier(.5, 0, .75, 0)', fill: 'forwards' });
      try { await anim.finished; } catch {}
    }
    dialog.close();
    if (anim) anim.cancel();
    closingAuth = false;
  }
  on(dialog, 'cancel', (e: Event) => { e.preventDefault(); dismissAuth(); });
  on(form.querySelector('[data-close]')!, 'click', dismissAuth);
  on(skip, 'click', dismissAuth);
  on(dialog, 'pointerdown', (e: PointerEvent) => { downOutside = e.target === dialog; });
  on(dialog, 'click', (e: MouseEvent) => { if (e.target === dialog && downOutside) dismissAuth(); }); // click outside the card
  tabs.forEach((t) => on(t, 'click', () => setMode(t.dataset.mode!)));
  on(form.querySelector('.auth-forgot')!, 'click', async (e: Event) => {
    e.preventDefault();
    const email = field('email').value.trim();
    // A real address first, then one question: a link is never sent off by a stray press (QA MOM-005)
    const wrong = PROBLEM.email(false);
    mark('email', wrong);
    if (wrong) { error.textContent = ''; field('email').focus(); return; }
    const ok = await M().confirm?.({ from: e.currentTarget as HTMLElement, title: 'Send a reset link?', body: `We’ll email a link to ${email}.`, ok: 'Send link' });
    if (ok === false) return;
    try { await api.auth.forgotPassword(email); error.textContent = 'If this account exists, a password reset link has been sent.'; }
    catch (err) { error.textContent = (err as Error).message; }
  });

  // Google, on both Sign up and Log in. Google's popup hands back a one-time code, which the server swaps for the
  // account (POST /api/auth/google): a new account, or the existing one with that email.
  const googleBtn = form.querySelector<HTMLButtonElement>('.auth-alt[data-provider="Google"]')!;
  const deviceStep = $('deviceStep');
  const deviceTitle = $('deviceTitle');
  // The form, or the code and devices step: each has its own heading in the window's top row, which doesn't scroll
  function showStep(step: 'form' | 'device') {
    title.hidden = body.hidden = step === 'device';
    deviceTitle.hidden = deviceStep.hidden = step === 'form';
    dialog.setAttribute('aria-labelledby', step === 'form' ? 'authTitle' : 'deviceTitle');
  }
  const deviceHelp = $('deviceHelp');
  const deviceAction = $<HTMLButtonElement>('deviceAction');
  const deviceCode = $<HTMLInputElement>('deviceCode');
  const codeField = $('deviceCodeField');
  // The six boxes: typing moves on, backspace moves back, a pasted code (or the one the browser offers from the email) fills them all;
  // #deviceCode holds the joined digits, which is what deviceRequest sends
  const otp = $('deviceOtp'), tiles = [...otp.querySelectorAll<HTMLInputElement>('input')];
  const syncTiles = () => { deviceCode.value = tiles.map((t) => t.value).join(''); tiles.forEach((t) => t.classList.toggle('is-filled', !!t.value)); otp.classList.remove('is-error'); };
  const setCode = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 6); tiles.forEach((t, i) => { t.value = d[i] || ''; }); syncTiles(); };
  const focusTile = () => (tiles.find((t) => !t.value) || tiles[tiles.length - 1]).focus();
  const fillFrom = (i: number, text: string) => {
    const d = (tiles.slice(0, i).map((t) => t.value).join('') + text.replace(/\D/g, '')).slice(0, 6);
    tiles.forEach((t, k) => { t.value = d[k] || ''; }); syncTiles();
    tiles[Math.min(d.length, tiles.length - 1)].focus();
  };
  tiles.forEach((tile, i) => {
    on(tile, 'input', () => fillFrom(i, tile.value));
    on(tile, 'focus', () => tile.select());
    on(tile, 'paste', (e: ClipboardEvent) => { const text = e.clipboardData?.getData('text'); if (!text) return; e.preventDefault(); fillFrom(text.replace(/\D/g, '').length >= tiles.length ? 0 : i, text); });   // (a whole code replaces what is there, wherever it is pasted)
    on(tile, 'keydown', (e: KeyboardEvent) => {
      if (e.key === 'Backspace' && !tile.value && i > 0) { e.preventDefault(); tiles[i - 1].value = ''; tiles[i - 1].focus(); syncTiles(); }
      else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); tiles[i - 1].focus(); }
      else if (e.key === 'ArrowRight' && i < tiles.length - 1) { e.preventDefault(); tiles[i + 1].focus(); }
      else if (e.key === 'Enter') { e.preventDefault(); deviceAction.click(); }
    });
  });
  const resend = $<HTMLButtonElement>('deviceResend');
  const choices = $('deviceChoices');
  const deviceError = $('deviceError');
  let challenge: string | null = null, ticket: string | null = null;
  function loginError(err: Err) {
    if (err.signup && dialog.open) { showSignupCode(err.signup); return; }
    if (!err.challenge || !dialog.open) { showError(err.message); return; }
    deviceTitle.textContent = 'Three devices are logged in';
    challenge = err.challenge;
    ticket = null;
    field('password').value = '';
    setCode('');
    choices.replaceChildren();
    codeField.hidden = resend.hidden = true;
    showStep('device');
    deviceHelp.textContent = 'Verify your email to choose which device to log out.';
    deviceError.textContent = '';
    deviceAction.textContent = 'Email me a code';
    deviceAction.disabled = false;
    deviceAction.focus();
  }
  // ---- The last step of signing up: the 6-digit code from the email. The server answers the same whether or not the
  // address already has an account (that person gets a "you already have one" email), so this says nothing either way ----
  let waiting: PendingSignup | null = null;
  const back = $<HTMLButtonElement>('deviceBack');
  function showSignupCode(signup: PendingSignup) {
    waiting = signup;
    challenge = ticket = null;
    field('password').value = '';
    hideCaptcha();
    choices.replaceChildren();
    showStep('device');
    codeField.hidden = resend.hidden = back.hidden = false;
    deviceTitle.textContent = 'Check your email';
    deviceHelp.textContent = `We sent an email to ${signup.email}. Type the 6-digit code from it here. If it isn’t there, look in spam.`;
    deviceError.textContent = '';
    deviceAction.textContent = 'Finish signing up';
    deviceAction.disabled = resend.disabled = false;
    setCode('');
    focusTile();
  }
  // Back to the form, with the message (if any) under it
  function leaveSignupCode(message = '') {
    waiting = null;
    back.hidden = true;
    showStep('form');
    setMode('signup');
    if (message) showError(message);
    field('email').focus();
  }
  const wrongCode = () => { otp.classList.remove('is-shake'); otp.classList.add('is-error'); void otp.offsetWidth; otp.classList.add('is-shake'); focusTile(); };
  async function finishSignup() {
    const signup = waiting;
    if (!signup) return;
    if (deviceCode.value.length < 6) { deviceError.textContent = 'Enter the 6-digit code from the email.'; focusTile(); return; }
    deviceAction.disabled = resend.disabled = back.disabled = true;
    deviceError.textContent = '';
    let leaving = false;
    try {
      const { user, joinCode } = await api.auth.confirmSignup(signup.signupToken, deviceCode.value);
      leaving = true;
      M().account.set(user as User);
      deviceAction.textContent = 'Opening your albums…';
      // A new account picks its language before going in
      await M().chooseLanguage?.();
      // The album whose invite they signed up from, also when they finish in another tab or later
      const next = destination();
      location.href = joinCode && next === 'albums' ? 'events?join=' + encodeURIComponent(joinCode) : next;
    } catch (err) {
      if (waiting !== signup) return;
      if ((err as Err).code === 'signup-expired') { leaveSignupCode((err as Error).message); return; }
      deviceError.textContent = (err as Error).message;
      if ((err as Err).code === 'code-expired') { setCode(''); resend.focus(); } else wrongCode();
    } finally { if (!leaving) deviceAction.disabled = resend.disabled = back.disabled = false; }
  }
  async function resendSignup() {
    const signup = waiting;
    if (!signup) return;
    resend.disabled = true;
    deviceError.textContent = '';
    try {
      await api.auth.resendSignup(signup.signupToken);
      if (waiting !== signup) return;
      setCode('');
      deviceHelp.textContent = 'A new email is on its way. Only the code in the newest one works.';
      focusTile();
    } catch (err) {
      if (waiting !== signup) return;
      if ((err as Err).code === 'signup-expired') leaveSignupCode((err as Error).message); else deviceError.textContent = (err as Error).message;
    } finally { resend.disabled = false; }
  }
  on(back, 'click', () => leaveSignupCode());
  on(dialog, 'close', () => {
    hideCaptcha();
    challenge = ticket = null;
    waiting = null;
    back.hidden = true;
    showStep('form');
  });
  async function deviceRequest(step: 'code' | 'verify' | 'replace') {
    const current = challenge;
    const selected = choices.querySelector<HTMLInputElement>('input:checked');
    if (step === 'replace' && !selected) { deviceError.textContent = 'Choose a device first.'; return; }
    deviceAction.disabled = resend.disabled = true;
    deviceError.textContent = '';
    try {
      const result = await api.auth.devices(step, { challenge, code: deviceCode.value.trim(), ticket, deviceId: selected?.value });
      if (current !== challenge) return;
      if (step === 'code') {
        deviceHelp.textContent = 'Enter the six-digit code sent to your account email.';
        deviceAction.textContent = 'Verify code';
        codeField.hidden = resend.hidden = false;
        setCode('');
        focusTile();
      } else if (step === 'verify') {
        ticket = result.ticket ?? null;
        codeField.hidden = resend.hidden = true;
        const devices = result.devices || [];
        deviceHelp.textContent = devices.length ? 'Choose a device to log out so you can sign in here.' : 'A slot has opened. Close this window and log in again.';
        deviceAction.textContent = 'Log out selected device and sign in';
        for (const device of devices) {
          const label = document.createElement('label');
          label.className = 'device-choice'; // a glass choice card (assets/glass.css)
          const radio = document.createElement('input');
          radio.type = 'radio'; radio.name = 'replaceDevice'; radio.value = device.id;
          const when = device.loggedInAt ? 'Last login: ' + new Date(device.loggedInAt).toLocaleString()
            : 'Login time unavailable · Expires ' + new Date(device.expiresAt).toLocaleString();
          label.append(radio, ' ' + device.name + ' · ' + when);
          choices.append(label);
        }
        choices.querySelector<HTMLElement>('input')?.focus();
      } else {
        M().account.set(result.user);
        location.href = destination();
      }
    } catch (err) { if (current === challenge) { deviceError.textContent = (err as Error).message; if (step === 'verify') wrongCode(); } }
    finally { if (current === challenge) { deviceAction.disabled = !!ticket && !choices.childElementCount; resend.disabled = false; } }
  }
  on(deviceAction, 'click', () => (waiting ? finishSignup() : deviceRequest(ticket ? 'replace' : codeField.hidden ? 'code' : 'verify')));
  on(resend, 'click', () => (waiting ? resendSignup() : deviceRequest('code')));
  let googleId: string | null = null, gsiP: Promise<void> | null = null, wantGsi = false;
  const loadGsi = () => (gsiP ||= new Promise<void>((resolve, reject) => {
    if (W().google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gsiP = null; reject(new Error('Google sign-in couldn’t load. Check your connection and try again.')); };
    document.head.append(s);
  }));
  // Google's script is loaded when the sign-in window opens (openAuth), not for every visitor (audit 21): early enough
  // that the popup still opens straight from the click (browsers block late popups). The config call is our own server
  api.config().then((c) => {
    googleId = c.googleClientId || null;
    if (c.termsVersion) termsVersion = String(c.termsVersion);
    if (googleId && wantGsi) loadGsi().catch(() => {});
  }).catch(() => {});
  on(googleBtn, 'click', async () => {
    error.textContent = '';
    if (!googleId) { showError('Google sign-in isn’t switched on yet. Use your email for now.'); return; }
    // Google never asks for the date of birth up front, on Sign up or Log in: someone who already has an account just
    // gets in. Only a brand-new Google account needs it, and the server says so (age-required, handled below), so the
    // date is sent only when it was already typed in
    const age = field('birthDate').value ? ageFields() : {};
    if (!age) return;
    try { await loadGsi(); } catch (err) { showError((err as Error).message); return; }
    const idle = () => (form.dataset.mode === 'signup' ? 'Create account' : 'Log in');
    W().google.accounts.oauth2.initCodeClient({
      client_id: googleId,
      scope: 'openid email profile',
      ux_mode: 'popup',
      callback: async (resp: { error?: string; code?: string }) => {
        if (resp.error || !resp.code) { showError('Google sign-in was cancelled.'); return; }
        googleBtn.disabled = submit.disabled = true;
        setBusy('Signing in with Google…');
        try {
          const newAccount = form.dataset.mode === 'signup';
          // Always sent: a new Google account can start from Log in too (the server ignores it for existing ones)
          const { user } = await api.auth.google({ code: resp.code!, ...consent(), ...age });
          M().account.set(user);
          // A new account picks its language before going in
          if (newAccount) await M().chooseLanguage?.();
          setBusy('Opening your albums…');
          location.href = destination();
        } catch (err) {
          googleBtn.disabled = submit.disabled = false;
          setBusy(null, idle());
          // A new Google account (from Log in or Sign up): ask for the date of birth now
          if ((err as Err).code === 'age-required') {
            setMode('signup');
            showError('New to Momento? Enter your date of birth, then press Continue with Google again.');
            field('birthDate').focus();
            return;
          }
          loginError(err as Err);
        }
      },
      error_callback: (e: { type?: string }) => { if (e?.type !== 'popup_closed') showError('Google’s window didn’t open. Allow pop-ups for this site and try again.'); },
    }).requestCode();
  });
  // ---- Every field says what is wrong with it, under it (QA MOM-015) ----
  // On Create account / Log in, all fields are checked at once: each wrong one gets its message under it, is marked
  // aria-invalid and points at the message (aria-describedby), and the first is focused. A message goes as soon as its
  // field is right. The note under the form (#authError) is left for what the server says
  const PROBLEM: Record<string, (signup: boolean) => string> = {
    name: (signup) => (signup ? W().momentoNameProblem(field('name').value) : ''),
    birthDate: (signup) => {
      if (!signup) return '';
      const state = dobState();
      return state === 'empty' ? 'Enter your date of birth.' : state === 'invalid' ? 'Enter a real date of birth.' : state === 'young' ? 'You need to be at least 16 to use Momento.' : '';
    },
    guardianOk: (signup) => (signup && dobState() === 'minor' && !field('guardianOk').checked ? 'You’re under 18: ask a parent or guardian, then tick the box to say they agree.' : ''),
    email: () => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field('email').value.trim()) ? '' : 'Enter an email address like name@example.com.'),
    password: () => (field('password').value.length < 8 ? 'Use at least 8 characters for your password.' : ''),
  };
  const noteFor = (name: string) => {
    if (name === 'birthDate') return ageNote;
    let p = document.getElementById('fe-' + name);
    if (!p) {
      const label = field(name).closest('label')!;
      p = document.createElement('p');
      p.id = 'fe-' + name; p.className = 'auth-error auth-age auth-field-error'; p.hidden = true;
      if (label.dataset.only) p.dataset.only = label.dataset.only;
      label.after(p);
    }
    return p;
  };
  const mark = (name: string, msg: string) => {
    const f = field(name), note = noteFor(name);
    note.textContent = msg; note.hidden = !msg;
    f.setAttribute('aria-invalid', String(!!msg));
    const ids = new Set((f.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
    if (msg) ids.add(note.id); else if (name !== 'birthDate') ids.delete(note.id);
    if (ids.size) f.setAttribute('aria-describedby', [...ids].join(' ')); else f.removeAttribute('aria-describedby');
  };
  const checkAll = (signup: boolean) => Object.keys(PROBLEM).filter((name) => { const msg = PROBLEM[name](signup); mark(name, msg); return !!msg; });
  // A message goes (or changes) as that field is corrected, once it has been shown
  for (const name of Object.keys(PROBLEM)) {
    const recheck = () => { if (field(name).getAttribute('aria-invalid') === 'true') mark(name, PROBLEM[name](form.dataset.mode === 'signup')); };
    on(field(name), 'input', recheck); on(field(name), 'change', recheck);
  }
  on(form, 'submit', async (e: Event) => {
    e.preventDefault();
    if (challenge || waiting) { deviceAction.click(); return; }
    if (submit.disabled) return;
    const signup = form.dataset.mode === 'signup';
    const name = field('name').value.trim(), email = field('email').value.trim(), pass = field('password').value;
    const wrong = checkAll(signup);
    if (wrong.length) { error.textContent = ''; field(wrong[0]).focus(); return; }
    const age = signup ? ageFields() : null;
    if (signup && !age) return;
    // Fields are fine: the robot box appears above the button, and ticking it sends the form
    if (signup && !captchaToken) { error.textContent = ''; pendingSubmit = true; void showCaptcha(); return; }
    submit.disabled = true;
    error.textContent = '';
    const idle = signup ? 'Create account' : 'Log in';
    setBusy(signup ? 'Creating your account…' : 'Logging in…');
    let leaving = false;
    try {
      const made: { user?: User } & Partial<PendingSignup> = await (signup
        ? api.auth.signup({ name, email, password: pass, captchaToken, joinCode: inviteCode(), ...consent(), ...age! })
        : api.auth.login({ email, password: pass }));
      if (made.signupToken) { showSignupCode(made as PendingSignup); return; }
      const user = made.user!;
      field('password').value = '';
      M().account.set(user);
      // A new account picks its language before going in
      if (signup) await M().chooseLanguage?.();
      // Stays busy until the next page has loaded, so it never looks like nothing happened
      leaving = true;
      setBusy('Opening your albums…');
      location.href = destination();
    } catch (err) { loginError(err as Err); }
    finally {
      if (!leaving) { submit.disabled = false; setBusy(null, idle); }
      // A token works once: the box is cleared, and ticking it again sends the corrected form
      if (signup && captchaWidget !== null) { captchaToken = ''; W().grecaptcha.reset(captchaWidget); pendingSubmit = !leaving && !waiting; }
    }
  });
  document.querySelectorAll<HTMLElement>('[data-auth]').forEach((b) => on(b, 'click', () => openAuth({ mode: b.dataset.auth })));

  // ---- Links from emails: password reset, approving an email change, and how a link went ----
  // Tokens are taken out of the address bar straight away (the referrer meta also keeps them from ever reaching
  // another site)
  const linkParams = new URLSearchParams(location.search);
  const resetToken = linkParams.get('reset'), approveToken = linkParams.get('email-approve');
  const emailResult = linkParams.get('email'), verified = linkParams.get('verified');
  const verifyToken = linkParams.get('verify');
  if (verifyToken) { try { sessionStorage.setItem('momento-verify', verifyToken); } catch {} }
  if (resetToken || approveToken || emailResult || verified || verifyToken) {
    ['reset', 'email-approve', 'email', 'verified', 'verify'].forEach((k) => linkParams.delete(k));
    history.replaceState(null, '', location.pathname + (linkParams.size ? '?' + linkParams : '') + location.hash);
  }
  const ICON_X = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  // A small slab of the popup glass, the same as the QR code's
  function emailSlab(titleId: string) {
    const d = document.createElement('dialog');
    d.className = 'acct-dialog mq-pop';
    d.setAttribute('aria-labelledby', titleId);
    d.innerHTML = `<div class="acct-card mq-slab email-slab"><button class="acct-x" type="button" aria-label="Close" data-close>${ICON_X}</button><div class="email-slab-in"></div></div>`;
    document.body.append(d);
    const card = d.querySelector<HTMLElement>('.email-slab')!, inner = d.querySelector<HTMLElement>('.email-slab-in')!;
    const close = () => { if (d.open) d.close(); };
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target === d || (e.target as Element).closest('[data-close]')) close(); });
    // Each step swaps the slab's contents; the card settles in again so the change is seen
    const view = (html: string) => {
      inner.innerHTML = html;
      if (!reduced()) inner.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' });
      inner.querySelector<HTMLElement>('[autofocus]')?.focus();
    };
    const open = () => {
      d.showModal();
      if (!reduced()) {
        card.animate([{ opacity: 0, transform: 'translateY(14px) scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.34, 1.25, .64, 1)' });
        try { d.animate({ opacity: [0, 1] }, { duration: 300, pseudoElement: '::backdrop' }); } catch {}
      }
    };
    return { d, inner, view, open, close };
  }
  const text = (el: Element, s: string) => { el.textContent = s; return el; };

  // The reset link from "Forgot your password?" (also how a Google-only account adds a password)
  function openReset(token: string) {
    const s = emailSlab('rsTitle');
    const showForm = () => {
      s.view(`
        <h2 id="rsTitle">Choose a new password</h2>
        <p class="email-slab-lede">Use at least 8 characters. Every other device will be logged out.</p>
        <form novalidate>
          <label class="acct-field"><span>New password</span><input name="pw" type="password" autocomplete="new-password" minlength="8" autofocus></label>
          <label class="acct-field"><span>Type it again</span><input name="again" type="password" autocomplete="new-password"></label>
          <p class="acct-status" role="status"></p>
          <div class="acct-actions"><button class="acct-ghost" type="button" data-close>Cancel</button><button class="acct-primary" type="submit">Set password</button></div>
        </form>`);
      const f = s.inner.querySelector('form')! as HTMLFormElement & { pw: HTMLInputElement; again: HTMLInputElement };
      const say = (msg: string) => { const st = f.querySelector('.acct-status')!; st.textContent = msg; st.classList.toggle('is-error', !!msg); };
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pw = f.pw.value, again = f.again.value;
        if (pw.length < 8) { say('Use at least 8 characters for your password.'); f.pw.focus(); return; }
        if (pw !== again) { say('The two passwords don’t match.'); f.again.focus(); return; }
        const go = f.querySelector<HTMLButtonElement>('[type="submit"]')!; go.disabled = true; go.textContent = 'Setting password…'; say('');
        try {
          const { user } = await api.auth.resetPassword(token, pw);
          M().account.set(user);
          M().flash?.('Password set', 'You’re logged in.');
          location.href = 'albums';
        } catch (err) {
          go.disabled = false; go.textContent = 'Set password';
          if ((err as Err).status === 400 && /expired|used/i.test((err as Err).message)) showExpired(); else say((err as Err).message);
        }
      });
    };
    const showExpired = () => {
      s.view(`
        <h2 id="rsTitle">This link has expired</h2>
        <p class="email-slab-lede">Reset links work for an hour and only once. Ask for a new one and use the newest email.</p>
        <div class="acct-actions"><button class="acct-ghost" type="button" data-close>Close</button><button class="acct-primary" type="button" data-again autofocus>Send a new link</button></div>`);
      s.inner.querySelector('[data-again]')!.addEventListener('click', async () => {
        s.close();
        await openAuth({ mode: 'login' });
        error.textContent = 'Enter your email, then choose “Forgot your password?” for a new link.';
        field('email').focus();
      });
    };
    showForm();
    s.open();
  }

  // The approval link sent to the CURRENT address when someone asks to move the account
  async function openApprove(token: string) {
    const s = emailSlab('eaTitle');
    const expired = () => s.view(`
      <h2 id="eaTitle">This link has expired</h2>
      <p class="email-slab-lede">It may already have been used. Nothing about your account has changed.</p>
      <div class="acct-actions"><button class="acct-primary" type="button" data-close autofocus>Close</button></div>`);
    s.view('<h2 id="eaTitle">Checking the link…</h2>');
    s.open();
    let info: { email: string; newEmail: string };
    try { info = await api.auth.approveInfo(token); }
    catch { expired(); return; }
    s.view(`
      <h2 id="eaTitle">Approve your new email?</h2>
      <p class="email-slab-lede">Someone signed in to your account asked to move it from <b data-from></b> to <b data-to></b>.</p>
      <p class="email-slab-note">Not you? Choose Not me: the change stops and every device is logged out.</p>
      <p class="acct-status" role="status"></p>
      <div class="acct-actions"><button class="acct-primary is-danger" type="button" data-no>Not me</button><button class="acct-primary" type="button" data-yes autofocus>Approve</button></div>`);
    text(s.inner.querySelector('[data-from]')!, info.email);
    text(s.inner.querySelector('[data-to]')!, info.newEmail);
    const say = (msg: string) => { const st = s.inner.querySelector('.acct-status')!; st.textContent = msg; st.classList.toggle('is-error', !!msg); };
    const decide = async (path: 'approve' | 'cancel', b: HTMLButtonElement) => {
      s.inner.querySelectorAll<HTMLButtonElement>('.acct-actions button').forEach((x) => { x.disabled = true; });
      b.textContent = path === 'approve' ? 'Approving…' : 'Stopping…';
      try {
        const { result } = await (path === 'approve' ? api.auth.approveEmail(token) : api.auth.cancelEmail(token));
        if (result === 'approved') {
          s.view(`
            <h2 id="eaTitle">One last step</h2>
            <p class="email-slab-lede">We sent a confirm link to <b data-to></b>. Open it there to finish moving your account. Every device will then log in again with the new address.</p>
            <div class="acct-actions"><button class="acct-primary" type="button" data-close autofocus>Done</button></div>`);
          text(s.inner.querySelector('[data-to]')!, info.newEmail);
        } else if (result === 'cancelled') {
          M().account.clear();
          s.view(`
            <h2 id="eaTitle">Change stopped</h2>
            <p class="email-slab-lede">Your email stays the same and every device has been logged out. Log in again, and change your password if you think someone else had access.</p>
            <div class="acct-actions"><button class="acct-ghost" type="button" data-close>Close</button><button class="acct-primary" type="button" data-login autofocus>Log in</button></div>`);
          s.inner.querySelector('[data-login]')!.addEventListener('click', () => { s.close(); openAuth({ mode: 'login' }); });
        } else if (result === 'taken') {
          s.view(`
            <h2 id="eaTitle">That email is taken</h2>
            <p class="email-slab-lede">Another account started using that address, so nothing was changed.</p>
            <div class="acct-actions"><button class="acct-primary" type="button" data-close autofocus>Close</button></div>`);
        } else expired();
      } catch (err) {
        s.inner.querySelectorAll<HTMLButtonElement>('.acct-actions button').forEach((x) => { x.disabled = false; });
        b.textContent = path === 'approve' ? 'Approve' : 'Not me';
        say((err as Error).message);
      }
    };
    s.inner.querySelector('[data-yes]')!.addEventListener('click', (e) => decide('approve', e.currentTarget as HTMLButtonElement));
    s.inner.querySelector('[data-no]')!.addEventListener('click', (e) => decide('cancel', e.currentTarget as HTMLButtonElement));
  }

  // The "Copy code" button in the device email (?copycode=123456): a small window with the code and a Copy button. An email can't copy
  // anything itself, so its button opens this. The code is taken out of the address at once
  function openCopyCode(code: string) {
    const dlg = document.createElement('dialog');
    dlg.className = 'acct-dialog';
    dlg.innerHTML = `<div class="acct-card cc-card"><h2>Your Momento code</h2><p class="acct-sub">Copy it, go back to where Momento asked for it, and paste it there.</p>
      <div class="cc-code" aria-label="Your code">${code.split('').map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="acct-actions"><button class="acct-ghost" type="button" data-close>Close</button><button class="acct-primary" type="button" data-copy>Copy code</button></div></div>`;
    document.body.append(dlg);
    const copy = dlg.querySelector<HTMLButtonElement>('[data-copy]')!;
    const done = () => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy code'; }, 2200); };
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(code); done(); return; } catch {}
      const t = document.createElement('textarea'); t.value = code; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.append(t); t.select();
      try { document.execCommand('copy'); done(); } catch {} t.remove();
    });
    dlg.querySelector('[data-close]')!.addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => dlg.remove());
    dlg.showModal();
  }
  const copyCode = (() => { const c = new URLSearchParams(location.search).get('copycode'); return c && /^\d{6}$/.test(c) ? c : ''; })();
  if (copyCode) { const u = new URL(location.href); u.searchParams.delete('copycode'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }

  // Once the page has started (it used to be DOMContentLoaded, which the old scripts now get once they have all run)
  cleanup.push(onLegacyReady(() => {
    // From an invite link most people are new, so it opens on Sign up (Log in is one tap away)
    if (verifyToken) {
      openAuth({ mode: 'login' });
      M().toast('Log in to confirm your email', 'Use the password you chose when you signed up.');
    } else if (new URLSearchParams(location.search).has('login')) { const q = new URLSearchParams(location.search); openAuth({ mode: q.has('signup') ? 'signup' : q.get('mode') === 'login' ? 'login' : fromInvite ? 'signup' : 'login' }); }
    if (resetToken) openReset(resetToken);
    else if (approveToken) openApprove(approveToken);
    else if (copyCode) openCopyCode(copyCode);
    // The confirm link from the new address lands here (the move logged every device out, so ?login opens Log in)
    if (emailResult === 'changed') M().toast('Email changed', 'Log in with your new address.');
    if (emailResult === 'taken') M().toast('Email not changed', 'Another account already uses that address.');
    if (emailResult === 'invalid') M().toast('That link has expired', 'Start the change again from Settings.');
    if (verified === 'session_limit') M().toast('Your email is verified', 'Log in to choose a device to log out.');
    if (verified === 'other') M().toast('That link is for another account', 'Log out, then open the link in your email again.');
    if (verified === 'invalid') M().toast('This verification link has expired', 'It may already have been used. Sign in to check your account or request a new link.');
  }));

  return () => cleanup.forEach((fn) => fn());
}
