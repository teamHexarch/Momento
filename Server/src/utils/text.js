import { HttpError } from './httpError.js';

// Character limits for what people type (checked here and shown as counters on the pages), so user text can't waste
// database space. Text is trimmed and runs of spaces collapsed first; anything still over the limit is refused with
// 400 TEXT_TOO_LONG.
export const LIMITS = {
  comment: 50,           // photo comments
  reviewBody: 300,       // the review page's comment
  featureOther: 100,     // a review's "Other" feature request
  displayName: 40,       // a person's name or guest nickname
  title: 60,             // album, event and group names, mini-game competition names
  description: 160,      // event and group descriptions, trivia questions, scavenger prompts
};

// Trims, turns tabs and runs of spaces into one space, and allows at most one empty line in a row
// (multiline) or none (single line). Characters are counted as people see them (an emoji is one).
export function tidy(value, { multiline = false } = {}) {
  let s = String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\t\f\v  ]+/g, ' ');
  s = multiline ? s.replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s*\n\s*/g, ' ');
  return s.trim();
}
export const lengthOf = (s) => [...String(s)].length;

// A person's name (sign-up, Settings): letters in any script, with single spaces, hyphens or apostrophes between the
// parts. No digits, symbols or markup ("TestBot@1", "<b>x</b>"), so a name can't pass for an email, a handle or HTML.
export const NAME_RULE = 'Names can only use letters, spaces, hyphens and apostrophes.';
const NAME_RE = /^[\p{L}\p{M}]+(?:[ '’-][\p{L}\p{M}]+)*$/u;
export function cleanName(value, { what = 'Your name', required = true } = {}) {
  if (value != null && typeof value !== 'string') throw new HttpError(400, `${what} must be text.`, 'TEXT_INVALID');
  const s = tidy(value).normalize('NFC');
  if (!s) {
    if (required) throw new HttpError(400, `${what} can’t be empty.`, 'TEXT_EMPTY');
    return '';
  }
  if (lengthOf(s) > LIMITS.displayName) throw new HttpError(400, `Keep your name to ${LIMITS.displayName} characters.`, 'TEXT_TOO_LONG', { max: LIMITS.displayName });
  if (!NAME_RE.test(s)) throw new HttpError(400, NAME_RULE, 'NAME_INVALID');
  return s;
}
// A group's name: letters, numbers, spaces, emoji and a few marks (. , ’ - & ! ? ( ) :). Digits are fine ("Class of 2026"); markup and
// handle-like characters (< > @ # $ % * = + / \ [ ] { } | ~) are not.
export const GROUP_NAME_RULE = 'Group names can only use letters, numbers, spaces, emoji and the marks . , ’ - & ! ? ( ) :';
export const GROUP_NAME_RE = /^[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d\ufe0f '’.,&!?():-]+$/u;
// A name that comes from Google: never refused, only cleaned to the same rule (odd characters become spaces, stray
// hyphens and apostrophes at the edges of a part go), then cut to the limit. Empty if nothing usable is left.
export function cleanProviderName(value) {
  const parts = tidy(value).normalize('NFC').replace(/[^\p{L}\p{M}'’ -]+/gu, ' ').split(/\s+/)
    .map((p) => p.replace(/^['’-]+|['’-]+$/g, '').replace(/(['’-])['’-]+/g, '$1')).filter((p) => /\p{L}/u.test(p));
  let out = '';
  for (const p of parts) { const next = out ? `${out} ${p}` : p; if (lengthOf(next) > LIMITS.displayName) break; out = next; }
  return out || [...parts.join(' ')].slice(0, LIMITS.displayName).join('').trim();
}

/**
 * The tidied text, or a 400: cleanText(req.body.text, { max: LIMITS.comment, what: 'Your comment', required: true })
 */
export function cleanText(value, { max, what = 'That text', required = false, multiline = false } = {}) {
  if (value != null && typeof value !== 'string') throw new HttpError(400, `${what} must be text.`, 'TEXT_INVALID');
  const s = tidy(value, { multiline });
  if (required && !s) throw new HttpError(400, `${what} can’t be empty.`, 'TEXT_EMPTY');
  if (max && lengthOf(s) > max) throw new HttpError(400, `${what} can be up to ${max} characters.`, 'TEXT_TOO_LONG', { max });
  return s;
}
