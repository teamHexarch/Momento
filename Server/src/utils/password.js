import { checkNewPassword } from './passwords.js';
// The rules for a new password (audit BE-05, BE-06): signing up, changing it, resetting it. Logging in doesn't use them, so
// nobody with an older password is locked out.
import { HttpError } from './httpError.js';

const MIN = 8;
// bcrypt only looks at the first 72 bytes: anything after them would count for nothing
const MAX_BYTES = 72;

// The words behind the most common passwords. Each is refused with capitals, look-alikes (p@ssw0rd) and any digits or
// signs around it (Sunshine99!), so one word here stands for thousands of passwords.
const WORDS = new Set(`password passwort passwd passw passpass pass motdepasse contrasena senha parola wachtwoord secret secrets topsecret
letmein letmeinnow welcome welcomehome welcometo iloveyou iloveu iloveyouso iloveme ilove loveyou loveme lovely lover lovers love loveu
admin administrator root superuser user username guest test tester testing testtest testpass demo default changeme changeit login logon access
master master123 qwerty qwertz azerty qwer qwerasdf qwertyu asdf asdfasdf asdfqwer zxcv qazwsx qazwsxedc qweasd qweasdzxc wasd zaqwsx zaqxsw
monkey dragon football baseball basketball soccer hockey tennis golf golfer volleyball softball rugby cricket swimming skateboard
sunshine princess princesa superman batman spiderman ironman wolverine starwars startrek pokemon pikachu naruto minecraft fortnite roblox
shadow michael michelle jennifer jessica ashley nicole daniel danielle joshua matthew andrew anthony william christopher christian
robert thomas jordan charlie george jonathan alexander alexandra alexis samantha amanda elizabeth stephanie melissa heather rebecca
victoria patrick benjamin nicholas brandon justin austin taylor tyler hannah natalie jasmine sophie sophia olivia emma maria mariana carlos
antonio alejandro gabriel gabriela fernando ricardo eduardo francisco sebastian isabella valentina martin marina monica veronica
computer internet samsung iphone android google facebook instagram twitter youtube whatsapp telegram microsoft windows apple nokia
chocolate cookie cookies cupcake butterfly flower flowers sunflower rainbow angel angels angelo babygirl babyboy baby babylove sweetheart
sweetie sweety honey precious beautiful pretty cutie cutiepie friend friends friendship bestfriend bestfriends forever together family
mother father mommy daddy sister brother mylove mybaby myself whatever nothing something anything everything
liverpool chelsea arsenal manchester barcelona realmadrid juventus everton tottenham lakers yankees cowboys steelers eagles redsox dodgers
london newyork paris berlin tokyo hongkong australia melbourne sydney canada america england ireland scotland germany mexico brazil
summer winter autumn spring january february march april june july august september october november december
monday tuesday wednesday thursday friday saturday sunday birthday happybirthday christmas halloween
ferrari porsche mercedes corvette mustang camaro harley yamaha honda toyota nissan diamond golden silver purple orange yellow
trustno trustnoone nopassword mypassword newpassword yourpassword thisisapassword passwordpassword adminadmin rootroot
hello helloworld hellohello hellokitty goodluck goodbye jesus jesuschrist jesusislord godisgood blessed blessing heaven faith
killer hunter ranger warrior ninja samurai gangster gangsta matrix phoenix falcon tiger tigers lions panther wolf wolves buster ginger
pepper cooper bailey maggie sadie buddy rocky lucky snoopy tigger garfield mickey minnie scooby
freedom peace liberty creative business company office manager student school college university teacher
metallica nirvana slipknot eminem blink beatles guitar music musica dancer dancing player gamer gaming
fuckyou fuckyouall fuckoff fuckme asshole bitch bullshit sexy sexygirl pussy
abc abcabc aaa xxx zzz momento momentoapp hexarch photo photos picture pictures album party wedding`.split(/\s+/));
// Along the keyboard or the alphabet, forwards or backwards
const RUNS = ['abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm', 'qwertzuiopasdfghjklyxcvbnm', 'azertyuiopqsdfghjklmwxcvbn', '01234567890123456789',
  'qazwsxedcrfvtgbyhnujmikolp', '1q2w3e4r5t6y7u8i9o0p', '1qaz2wsx3edc4rfv5tgb6yhn7ujm', '1a2b3c4d5e6f7g8h', 'a1b2c3d4e5f6g7h8', 'q1w2e3r4t5y6u7i8o9p0']
  .flatMap((r) => [r, [...r].reverse().join('')]);
const LOOKALIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'l' };
const spelled = (s) => s.replace(/[01345789@$!|]/g, (c) => LOOKALIKE[c] ?? c);
const core = (s) => s.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');

export function isCommonPassword(password) {
  const p = String(password).normalize('NFKC').toLowerCase();
  if (/^\d{1,8}$/.test(p)) return true;                        // dates and short numbers
  if (/^(.{1,4})\1+$/u.test(p) || new Set(p).size <= 2) return true;   // abcabcabc, 11111111
  if (RUNS.some((r) => r.includes(p))) return true;
  const inside = core(p);
  // (l33t: "1" can stand for i or l)
  return [inside, spelled(inside), spelled(inside.replaceAll('1', 'l')), core(spelled(p))].some((w) => {
    const word = w.replace(/[\s._-]+/g, '');
    return WORDS.has(word) || (word.length >= 3 && RUNS.some((r) => r.includes(word)));
  });
}

// The new password as typed, or a 400 that says what's wrong with it
export function readNewPassword(raw, what = 'your password') {
  const password = String(raw ?? '');
  if (password.length < MIN) throw new HttpError(400, `Use at least ${MIN} characters for ${what}.`);
  if (Buffer.byteLength(password) > MAX_BYTES) throw new HttpError(400, `Keep ${what} to ${MAX_BYTES} letters or fewer (fewer still with accents, emoji or Chinese).`, 'password-too-long');
  if (isCommonPassword(password)) throw new HttpError(400, 'That password is too easy to guess. Try a few unrelated words together.', 'common-password');
  checkNewPassword(password);
  return password;
}
