/**
 * Album and group codes: 7 letters and numbers, shown as K7Q-48DM (the server's normaliseCode keeps A–Z and 0–9).
 * A QR code holds a link, not the bare code: https://api.hexarch.org/s/CODE (the share link), or the website's
 * /events?join=CODE or ?group=CODE, or the app's own momento://join/CODE.
 */
export const CODE_LENGTH = 7;

export function normaliseCode(input: string): string {
  return String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** K7Q48DM → K7Q-48DM */
export function displayCode(code: string): string {
  const c = normaliseCode(code);
  return c.length > 3 ? `${c.slice(0, 3)}-${c.slice(3)}` : c;
}

export type Scanned = { kind: 'album' | 'group'; code: string };

/** What a scanned QR or a pasted link points at, or null when it isn't one of ours */
export function parseScan(raw: string): Scanned | null {
  const text = String(raw || '').trim();
  if (!text) return null;
  let url: URL | null = null;
  try { url = new URL(text); } catch { url = null; }
  if (url) {
    const host = url.hostname.toLowerCase();
    const ours = url.protocol === 'momento:' || host === 'hexarch.org' || host.endsWith('.hexarch.org') || host === 'localhost';
    if (!ours) return null;
    const join = url.searchParams.get('join');
    const group = url.searchParams.get('group');
    if (join && normaliseCode(join).length === CODE_LENGTH) return { kind: 'album', code: normaliseCode(join) };
    if (group && normaliseCode(group)) return { kind: 'group', code: normaliseCode(group) };
    // momento://join/CODE parses with host "join"; https://…/s/CODE has it in the path
    const parts = [url.protocol === 'momento:' ? host : '', ...url.pathname.split('/')].filter(Boolean);
    const at = parts.findIndex((p) => p === 's' || p === 'join' || p === 'group');
    if (at >= 0 && parts[at + 1]) {
      const code = normaliseCode(parts[at + 1]);
      if (!code) return null;
      // A share link's code says which it is (Server/src/controllers/shareController.js): 7 for an album, 8+ for a group
      if (parts[at] === 's') return { kind: code.length === CODE_LENGTH ? 'album' : 'group', code };
      return { kind: parts[at] === 'group' ? 'group' : 'album', code };
    }
    return null;
  }
  const code = normaliseCode(text);
  return code.length === CODE_LENGTH ? { kind: 'album', code } : null;
}

/** The code in a field that held `before` and now holds `text`: its letters, or the code of a link pasted in, also after some letters */
export function typedCode(text: string, before = ''): string {
  const pasted = before && text.startsWith(before) ? text.slice(before.length) : '';
  const hit = parseScan(text) ?? (pasted.length >= CODE_LENGTH ? parseScan(pasted) : null);
  return (hit ? hit.code : normaliseCode(text)).slice(0, CODE_LENGTH);
}
