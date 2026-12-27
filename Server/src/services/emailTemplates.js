// Momento's emails share one simple layout: inline styles and tables, because many mail apps
// ignore <style> blocks and modern CSS.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Who is sending: in every email (the Spam Act and CAN-SPAM want the sender and a contact address). Set
// EMAIL_POSTAL_ADDRESS in the server settings to add the street address.
const SENDER = process.env.EMAIL_POSTAL_ADDRESS || 'Studio Hexarch, Melbourne, Victoria, Australia';
const firstName = (user) => (user?.name || '').trim().split(/\s+/)[0];

// Mail apps show the start of an email in the list and on a locked phone. An email with a code starts with this line
// (hidden once it's opened) and enough blanks to keep the code out of that preview
const hideFromPreview = `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Open this email to see your code.${'&#8199;&#65279;&#847; '.repeat(80)}</div>`;

/**
 * heading and paragraphs are plain text (escaped here). With a button, the link is
 * also printed underneath for mail apps that block buttons.
 */
function layout({ heading, paragraphs, button, footer, code, unsubscribe }) {
  const para = (t) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#5C596B">${esc(t)}</p>`;
  return `<!doctype html>
<html><body style="margin:0;padding:32px 16px;background:#F8F7FA;font-family:-apple-system,'Segoe UI',Inter,Arial,sans-serif;color:#2E2C3A">${code ? hideFromPreview : ''}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:24px;padding:36px 32px">
      <tr><td>
        <p style="margin:0 0 24px;font-size:20px;font-weight:700;letter-spacing:-0.02em">Momento</p>
        <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;letter-spacing:-0.03em">${esc(heading)}</h1>
        ${paragraphs.map(para).join('\n        ')}
        ${code ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 8px"><tr><td align="center" style="padding:20px 12px;border-radius:18px;background:#F3F1F7;border:2px solid #E3DFEC"><span style="display:inline-block;font-size:40px;line-height:1.1;font-weight:700;letter-spacing:0.18em;color:#2E2C3A;font-family:'SF Mono',Menlo,Consolas,monospace;-webkit-user-select:all;user-select:all">${esc(code)}</span></td></tr></table><p style="margin:0 0 20px;font-size:13px;line-height:1.6;color:#8A8697;text-align:center">Tap and hold the number (or double-click it) to copy it, then paste it into Momento.</p>` : ''}
        ${button ? `<div style="text-align:${button.plain ? 'center' : 'left'}"><a href="${esc(button.href)}" style="display:inline-block;margin-top:12px;padding:14px 28px;border-radius:100px;background:#2E2C3A;color:#F8F7FA;font-size:15px;font-weight:600;text-decoration:none">${esc(button.label)}</a></div>` : ''}
        ${footer ? `<p style="margin:28px 0 0;font-size:13px;line-height:1.6;color:#8A8697">${esc(footer)}</p>` : ''}
        ${button && !button.plain ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8A8697;word-break:break-all">Button not working? Paste this into your browser:<br>${esc(button.href)}</p>` : ''}
        ${unsubscribe ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8A8697"><a href="${esc(unsubscribe)}" style="color:#8A8697">Unsubscribe from these emails</a></p>` : ''}
        <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8A8697">Momento, run by ${esc(SENDER)} · team@hexarch.org · https://momento.hexarch.org/support</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

export function verificationHtml(user, link, hours = 24) {
  const first = firstName(user);
  return layout({
    heading: `${first ? `${first}, confirm` : 'Confirm'} your email`,
    paragraphs: ['Tap the button to confirm this is your address. It keeps your account safe and lets us help if you forget your password.', 'If this device isn’t signed in, you’ll be asked for your password first.'],
    button: { href: link, label: 'Confirm my email' },
    footer: `The link works for ${hours} hours. If you didn’t create a Momento account, you can ignore this email.`,
  });
}

// Signing up: the code that makes the account (services/signupService.js)
export function signupCodeHtml(person, code, minutes = 30) {
  const first = firstName(person);
  return layout({
    heading: 'Your code to join Momento',
    paragraphs: [`${first ? `Hi ${first}, enter` : 'Enter'} this code in Momento to finish making your account:`],
    code,
    footer: `It works for ${minutes} minutes. If you didn’t sign up, you can ignore this email: no account is made without the code. Never give the code to anyone.`,
  });
}

// Someone (usually the owner, who forgot) used an address that already has an account
export function alreadyRegisteredHtml(user, link) {
  const first = firstName(user);
  return layout({
    heading: 'You already have an account',
    paragraphs: [`${first ? `Hi ${first}, someone` : 'Someone'} tried to use this email for a Momento account, and it already has one. If it was you, log in instead. If you’ve forgotten your password, choose “Forgot your password?” there.`],
    button: { href: link, label: 'Log in' },
    footer: 'If it wasn’t you, you can ignore this email. Nothing about your account has changed, and we didn’t tell them it exists.',
  });
}

export function resetHtml(user, link, minutes = 60) {
  const first = firstName(user);
  return layout({
    heading: 'Choose a new password',
    paragraphs: [`${first ? `Hi ${first}, someone` : 'Someone'} asked to reset the password for your Momento account. If it was you, tap the button to choose a new one.`],
    button: { href: link, label: 'Choose a new password' },
    footer: `The link works once, for ${minutes} minutes. If you didn’t ask for this, ignore this email: your password stays the same.`,
  });
}

// The 6-digit code for changing the password from Settings
export function passwordCodeHtml(user, code, minutes = 10) {
  const first = firstName(user);
  return layout({
    heading: 'Your code to change your password',
    paragraphs: [`${first ? `Hi ${first}, enter` : 'Enter'} this code in Momento to choose a new password:`],
    code,
    footer: `It works for ${minutes} minutes. If you didn’t ask to change your password, someone may know it: change it straight away, or use “Forgot your password?” on the log in screen.`,
  });
}

export function deleteCodeHtml(user, code, minutes = 10) {
  const first = firstName(user);
  return layout({
    heading: 'Your code to delete your account',
    paragraphs: [`${first ? `Hi ${first}, enter` : 'Enter'} this code in Momento to delete your account for good:`],
    code,
    footer: `It works for ${minutes} minutes. If you didn’t ask to delete your account, don’t share this code: someone is logged in as you. Log out of every device from Settings and secure your Google account.`,
  });
}

export function passwordChangedHtml(user) {
  const first = firstName(user);
  return layout({
    heading: 'Your password was changed',
    paragraphs: [
      `${first ? `Hi ${first}, the` : 'The'} password for your Momento account was just changed, and every other device was logged out.`,
      'If this was you, there’s nothing else to do.',
    ],
    footer: 'If it wasn’t you, use “Forgot your password?” on the Momento log in screen straight away to take your account back, and reply to this email so we can help.',
  });
}

export function emailChangeHtml(user, link, newEmail, hours = 24) {
  const first = firstName(user);
  return layout({
    heading: 'Confirm your new email',
    paragraphs: [`${first ? `Hi ${first}, you` : 'You'} asked to change the email on your Momento account to ${newEmail}. Tap the button to confirm it’s yours.`],
    button: { href: link, label: 'Use this email' },
    footer: `The link works for ${hours} hours. Until then, your account keeps its current email. If you didn’t ask for this, ignore this email.`,
  });
}

// Sent to the CURRENT address: nothing changes unless it's approved from here
export function emailApproveHtml(user, link, newEmail, hours = 24) {
  const first = firstName(user);
  return layout({
    heading: 'Approve your new email',
    paragraphs: [
      `${first ? `Hi ${first}, someone` : 'Someone'} signed in to your Momento account asked to move it to ${newEmail}.`,
      'If that was you, open the link and choose Approve. We’ll then send a last confirm link to the new address.',
      'If it wasn’t you, open the link and choose Not me: the change is stopped and every device is logged out.',
    ],
    button: { href: link, label: 'Review the change' },
    footer: `Nothing changes unless you approve. The link works for ${hours} hours.`,
  });
}

// Sent to the OLD address once the move is done
export function emailChangedHtml(user, newEmail) {
  const first = firstName(user);
  return layout({
    heading: 'Your email was changed',
    paragraphs: [
      `${first ? `Hi ${first}, your` : 'Your'} Momento account now uses ${newEmail}, and every device was logged out.`,
      'If this was you, there’s nothing else to do.',
    ],
    footer: 'If it wasn’t you, reply to this email straight away so we can help you get your account back.',
  });
}

export function zipReadyHtml(user, albumName, count, link) {
  const first = firstName(user);
  return layout({
    heading: `Your download of ${albumName} is ready`,
    paragraphs: [`${first ? `Hi ${first}, ` : ''}all ${count} photo${count === 1 ? '' : 's'} from ${albumName} are in one zip file. The link works for 3 days (you may need to log in to Momento first).`],
    button: { href: link, label: 'Download the zip' },
    footer: 'You asked to download this album from Momento.',
  });
}

// Making the zip failed every time (services/zipService.js)
export function zipFailedHtml(user, albumName, link) {
  const first = firstName(user);
  return layout({
    heading: `We couldn’t prepare your download of ${albumName}`,
    paragraphs: [`${first ? `Hi ${first}, ` : ''}we tried a few times, but the zip file couldn’t be made. Your photos are safe in the album. Open it to ask for the download again.`, 'If it keeps happening, reply to this email and we’ll help.'],
    button: { href: link, label: 'Open the album' },
    footer: 'You asked to download this album from Momento.',
  });
}

// The day after an event: two questions to its host; a reply goes straight to the team inbox
export function hostFeedbackHtml(user, album, { guests, uploaders }, unsubscribe) {
  const first = firstName(user);
  const tally = guests ? `${uploaders} of your ${guests} guest${guests === 1 ? '' : 's'} added photos.` : 'Your album is ready to download.';
  return layout({
    heading: `How did ${album.name} go?`,
    paragraphs: [
      `${first ? `Hi ${first}, ` : ''}thanks for using Momento. ${tally} We're a small team testing Momento with real events, and two quick answers would help us a lot. Just reply to this email:`,
      '1. Did your guests use it? What made it easy or hard for them?',
      '2. What was missing, or what would make you use Momento again?',
    ],
    button: { href: album.link, label: 'Open the album' },
    footer: 'Your reply goes to the Momento team, and nobody else.',
    unsubscribe,
  });
}

export function closingHtml(user, album, hoursLeft, link, unsubscribe) {
  const first = firstName(user);
  return layout({
    heading: `Last chance to add your photos to ${album.name}`,
    paragraphs: [`${first ? `Hi ${first}, ` : ''}${album.name} takes new photos for about ${hoursLeft} more hour${hoursLeft === 1 ? '' : 's'}. After that you can still see and download everything, but nobody can add more.`],
    button: { href: link, label: 'Add my photos' },
    footer: 'You can turn these emails off in Momento: Account settings, "An album is about to close".',
    unsubscribe,
  });
}

// The two warnings before something unused is deleted (services/retention.js)
export function retentionHtml(user, { what, when, keep, link }) {
  const first = firstName(user);
  return layout({
    heading: 'Still using Momento?',
    paragraphs: [`${first ? `Hi ${first}, ` : ''}we don\u2019t keep unused data for ever. Nobody has used ${what} for a long time, so it will be deleted on or after ${when}.`, `${keep} To keep a copy, download it before then.`],
    button: { href: link, label: 'Keep it' },
    footer: 'This is a notice about your data, so it is sent even if you have turned other emails off.',
  });
}

export function recapHtml(user, total, albums, link, unsubscribe) {
  const first = firstName(user);
  return layout({
    heading: `${total} new photo${total === 1 ? '' : 's'} this week`,
    paragraphs: [
      `${first ? `Hi ${first}, ` : ''}here’s what people added to your albums in the last 7 days:`,
      ...albums.map((a) => `${a.name}: ${a.n} new photo${a.n === 1 ? '' : 's'}`),
    ],
    button: { href: link, label: 'See my albums' },
    footer: 'You asked for a weekly recap. Turn it off any time in Momento: Account settings, "Weekly recap".',
    unsubscribe,
  });
}

export function reminderHtml(guest, album, hostName, link, unsubscribe) {
  const first = firstName(guest);
  return layout({
    heading: `Add your photos to ${album.name}`,
    paragraphs: [`${first ? `Hi ${first}, ` : ''}${hostName || 'The host'} would love your photos from ${album.name}. Everyone in the album will see what you add.${album.closesLabel ? ` The album takes new photos until ${album.closesLabel}.` : ''}`],
    button: { href: link, label: 'Add my photos' },
    footer: 'You’re getting this because you joined this album and the host sent a reminder.',
    unsubscribe,
  });
}


export function groupInviteHtml(groupName, inviterName, link) {
  return layout({
    heading: `${inviterName || 'Someone'} invited you to ${groupName}`,
    paragraphs: [
      `${inviterName || 'A friend'} wants you in ${groupName}, a friend group on Momento. Everyone in it sees every album the group shares, and can add their photos.`,
      'Log in with this email address and the invite is waiting on your Groups page.',
    ],
    button: { href: link, label: 'See the invite' },
    footer: 'If you don’t know who sent this, you can ignore it.',
  });
}

// After staff review a photo the uploader asked about
export function reviewResultHtml(user, albumName, approved, link) {
  const first = firstName(user);
  return layout({
    heading: approved ? 'Your photo was approved' : 'Your photo was declined',
    paragraphs: approved
      ? [`${first ? `Hi ${first}, ` : ''}our team looked at the photo you asked us to review in ${albumName || 'your album'}, and it’s fine. It’s in the album now, for everyone there to see.`]
      : [`${first ? `Hi ${first}, ` : ''}our team looked at the photo you asked us to review in ${albumName || 'your album'}. It doesn’t meet Momento’s rules, so it stays private (only you can see it) and is deleted after 30 days.`],
    button: { href: link, label: 'Open the album' },
    footer: 'You’re getting this because you asked for a photo to be reviewed.',
  });
}

// A new device signed in by signing another one out (the 4th-device choice, services/deviceLogin.js takeover)
export function deviceReplacedHtml(user, newDevice, signedOut) {
  const first = firstName(user);
  return layout({
    heading: 'A new device signed in to Momento',
    paragraphs: [
      `${first ? `Hi ${first}, your` : 'Your'} account was just signed in on ${newDevice || 'a new device'}, and ${signedOut || 'another device'} was signed out to make room.`,
      'If this was you, there’s nothing else to do.',
    ],
    footer: 'If it wasn’t you, use “Forgot your password?” on the Momento log in screen straight away: a new password signs out every device. Then reply to this email so we can help.',
  });
}

// The admin team: the one-time link to choose your own staff code (services/adminStaffService.js inviteSlot)
export function staffCodeSetupHtml(name, link, hours = 24) {
  const first = (name || '').trim().split(/\s+/)[0];
  return layout({
    heading: 'Choose your Momento staff code',
    paragraphs: [
      `${first ? `Hi ${first}, you` : 'You'}’re on Momento’s staff team. Choose your own 6-character staff code (letters and numbers): you’ll enter it on the review page after signing in to the staff account, and everything you do there is recorded under your name.`,
      `Nobody else sees your code, not even the owners. Keep it to yourself. This link works once, for ${hours} hours.`,
    ],
    button: { href: link, label: 'Choose my code' },
    footer: 'If you weren’t expecting this, ignore it: nothing happens until a code is chosen.',
  });
}

// The 6-digit code that lets someone choose which device to log out (services/deviceLogin.js)
export function deviceCodeHtml(code, minutes = 10, siteUrl = '') {
  return layout({
    heading: 'Verify your new Momento device',
    paragraphs: ['Enter this code in Momento to choose which device to log out, so you can sign in here:'],
    code,
    // an email can't copy anything itself: its button opens a window on the website with the code and a Copy button (home page, ?copycode=)
    ...(siteUrl ? { button: { href: `${siteUrl}/?copycode=${code}`, label: 'Copy code', plain: true } } : {}),
    footer: `The code works for ${minutes} minutes. If you didn’t try to log in, you can ignore this email: nobody can use the code without your password.`,
  });
}
