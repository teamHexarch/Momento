import fs from 'node:fs';
import { HttpError } from './httpError.js';

// Rules for a newly chosen password (sign-up, changing it, the reset link), after the 8-character minimum. Logging in
// never uses them, so nobody who already has an account is locked out.

// The words and patterns at the top of every list of leaked passwords. A password that is one of these, with or without
// numbers and symbols around it (Password1!, P@ssw0rd, qwerty123), is among the first a guesser tries.
const COMMON = new Set(`password passwort passwords passw pass passcode mypassword newpassword yourpassword changeme changeit
letmein letmeinnow trustno welcome welcomeback default guest admin administrator root user login master secret test
testing tester temp temporary qwerty qwertyui qwertyuiop qwertz qwertzuiop azerty azertyuiop asdf asdfgh asdfghjk
asdfghjkl zxcvbn zxcvbnm qazwsx qazwsxedc wsxedc qweasd qweasdzxc qweqwe asdasd zxczxc abc abcd abcde abcdef abcdefg
abcdefgh iloveyou iloveu iloveyousomuch loveyou lovely lover love loveme princess princesa sunshine monkey dragon
football baseball basketball softball soccer hockey superman batman spiderman pokemon starwars minecraft fortnite roblox
liverpool chelsea arsenal barcelona juventus realmadrid manchester shadow michael michelle jennifer jessica ashley
daniel charlie jordan thomas andrew joshua matthew anthony nicole samantha elizabeth hunter killer ginger pepper cookie
chocolate butterfly flower summer winter spring autumn freedom whatever computer internet samsung google facebook
instagram iphone android microsoft windows mustang ferrari corvette mercedes harley yankees cowboys eagles steelers
blink blinkoneeighttwo babygirl babyboy angel angels sweetie sweetheart family friends forever hello hellokitty
helloworld goodluck blessed jesus jesuschrist godisgood maggie buster bailey tigger garfield snoopy
momento momentoapp`.split(/\s+/));
// Common ones made of digits or mixed keys, which the rule above can't see
const EXACT = new Set(`1q2w3e4r 1q2w3e4r5t 1q2w3e4r5t6y 1qaz2wsx 1qaz2wsx3edc 1qazxsw2 zaq12wsx zaq1zaq1 q1w2e3r4 q1w2e3r4t5 a1b2c3d4
a1b2c3d4e5 qwer1234 1234qwer 123qwe123 asdf1234 zxcv1234 abcd1234 1234abcd abc12345 12341234 11223344 1122334455
112233445566 12121212 123123123 12344321 1234554321 123454321 147258369 159357159 789456123 741852963 987654321 0987654321
147852369 10203040 01020304 31415926 20202020 19191919 00000001 69696969 13131313 55667788 77778888 88889999`.split(/\s+/));
const RUNS = ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz', 'zyxwvutsrqponmlkjihgfedcba'];
const LOOKALIKES = { '@': 'a', 4: 'a', 0: 'o', 1: 'i', '!': 'i', 3: 'e', $: 's', 5: 's', 7: 't' };

// The 10,000 most used passwords, from a published list that comes with the server (W-06, ASVS 6.2.4): nothing is asked online
const listed = fs.readFileSync(new URL('../data/common-passwords.txt', import.meta.url), 'utf8').replaceAll('\r', '');
const LIST = new Set(listed.slice(listed.indexOf('\n\n') + 2).split('\n').filter(Boolean));

export function isCommonPassword(password) {
  const p = password.normalize('NFKC').toLowerCase();
  if (LIST.has(p)) return true;
  if (EXACT.has(p) || /^(.{1,4})\1+$/.test(p) || RUNS.some((run) => run.includes(p))) return true;
  // What's left without the numbers and symbols at either end: as typed, and with P@ssw0rd's lookalikes read as letters
  const core = (s) => s.replace(/^[^a-z]+|[^a-z]+$/g, '');
  const letters = core(p).replace(/[@$!013457]/g, (c) => LOOKALIKES[c]);
  const whole = core(p.replace(/[\d!?.*#_-]+$/, '').replace(/[@$!013457]/g, (c) => LOOKALIKES[c]));
  return COMMON.has(letters) || COMMON.has(whole);
}

// bcrypt reads 72 bytes and ignores the rest, so a longer password would be weaker than it looks (W-11)
export const MAX_PASSWORD_BYTES = 72;

export const TOO_COMMON = 'That password is one of the most common ones, so it’s easy to guess. Choose another.';
export function checkNewPassword(password) {
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    throw new HttpError(400, 'Keep your password to 72 characters or fewer. Accented letters and emoji count as more than one.', 'password-too-long');
  }
  if (isCommonPassword(password)) {
    throw new HttpError(400, TOO_COMMON, 'common-password');
  }
}
