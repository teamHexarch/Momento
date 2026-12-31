// The website's Content-Security-Policy: what each page may load, run, connect to and show. GitHub Pages can't send
// headers, so it goes in a <meta> tag at the top of every page in out/ (added by finish-export.mjs after each build).
//
// Scripts: only from this site and the services listed below, plus the inline scripts each page actually has, by
// their SHA-256 hash (worked out from the built files every time, so a script that isn't in the page can't run).
// No 'unsafe-inline', 'unsafe-eval' or blob: for scripts (the globe's worker is a blob:, which worker-src allows).
// Styles: the pages in PLAIN_STYLES may only use this site's style sheets and their own <style> tags, by hash. The others keep
// 'unsafe-inline': their markup has style attributes, and the glass and the page scripts add <style> tags as they run.
//
// When the site starts using something new from another address (a script, an API, images, a frame), add it here,
// or the browser will block it. To check: open the page with DevTools' Console showing; a block says
// "Refused to ... because it violates the following Content Security Policy directive".
import crypto from 'node:crypto';

// Where the API is: the live one, and this computer (the local preview and the smoke test use :4000)
// (localhost: the API while developing; the published site has no use for it, QA MOM-002)
const API = ['https://api.hexarch.org', ...(process.env.CSP_LOCAL_API === 'on' ? ['http://localhost:4000'] : [])];
// Photos and downloads: the API sends signed links to the photo storage. Only Momento's own bucket: "*.amazonaws.com" and
// "*.cloudfront.net" are anyone's, so a page that was tricked could have sent things to somebody else's (W-15).
// If the photos move (another S3_BUCKET or AWS_REGION, or CLOUDFRONT_DOMAIN on the server), build with the new address:
// CSP_PHOTO_ORIGINS="https://dxxxx.cloudfront.net" (several: with commas). On GitHub it's the repository variable of that name
const PHOTO_STORAGE = (process.env.CSP_PHOTO_ORIGINS || 'https://momento-photos-hexarch.s3.ap-southeast-2.amazonaws.com').split(',').map((o) => o.trim()).filter(Boolean);
for (const o of PHOTO_STORAGE) if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(o)) throw new Error(`CSP_PHOTO_ORIGINS: "${o}" isn't one exact address like https://bucket.s3.ap-southeast-2.amazonaws.com`);
// Google: sign-in and reCAPTCHA only (audit 17). The live server has no Maps key, so no Maps domains are allowed;
// if one is ever added, list only the Maps hosts it needs, never whole Google domains in script-src
const GOOGLE_SIGN_IN = ['https://accounts.google.com/gsi/'];
const RECAPTCHA = ['https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/'];
// The Events globe: MapLibre (one pinned version, also checked by its hash in the page), the satellite and place
// tiles (Esri), the town search (Photon) and a rough location from the IP address (GeoJS)
const GLOBE_SCRIPT = ['https://unpkg.com/maplibre-gl@5.24.0/'];
const GLOBE_DATA = ['https://server.arcgisonline.com', 'https://photon.komoot.io', 'https://get.geojs.io'];

// Pages with no style attributes and nothing that adds styles while they run (the staff pages, the legal pages, the not-found
// pages and the old Groups address). A style attribute in one of them stops the build: use a class, or take the page off this list
export const PLAIN_STYLES = new Set(['404.html', '_not-found.html', 'groups.html', 'licences.html', 'privacy.html', 'review.html', 'set-code.html', 'terms.html']);

// styleHashes: null keeps 'unsafe-inline' for styles; a list allows only this site's style sheets and those <style> tags
export function policy(scriptHashes = [], styleHashes = null) {
  const d = {
    'default-src': ["'self'"],
    'script-src': ["'self'", ...scriptHashes.map((h) => `'sha256-${h}'`), ...GLOBE_SCRIPT, ...GOOGLE_SIGN_IN, ...RECAPTCHA],
    'style-src': styleHashes ? ["'self'", ...styleHashes.map((h) => `'sha256-${h}'`)] : ["'self'", "'unsafe-inline'", ...GOOGLE_SIGN_IN],
    'font-src': ["'self'", 'data:'],
    'img-src': ["'self'", 'data:', 'blob:', ...API, ...PHOTO_STORAGE, ...GLOBE_DATA],
    'media-src': ["'self'", 'data:', 'blob:', ...API, ...PHOTO_STORAGE],
    'connect-src': ["'self'", 'data:', 'blob:', ...API, ...PHOTO_STORAGE, ...GLOBE_DATA, ...GOOGLE_SIGN_IN],
    'frame-src': ["'self'", ...GOOGLE_SIGN_IN, ...RECAPTCHA],
    'worker-src': ["'self'", 'blob:'],
    'child-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    // (the album page adds <base target="_top"> when it's shown inside another Momento page; it has no address)
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  return Object.entries(d).map(([k, v]) => `${k} ${[...new Set(v)].join(' ')}`).join('; ');
}

// The SHA-256 of every inline <script> (or, with 'style', every <style>) in a page: the text between the tags, as the browser reads it (the HTML parser
// turns Windows line endings into plain ones first, so a file saved with CRLF must be hashed the same way)
export function inlineHashes(html, tag = 'script') {
  const hashes = [];
  for (const m of html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'gi'))) {
    if (/\bsrc\s*=/i.test(m[1]) || !m[2]) continue;
    const text = m[2].replace(/\r\n?/g, '\n');
    hashes.push(crypto.createHash('sha256').update(text, 'utf8').digest('base64'));
  }
  return [...new Set(hashes)];
}

// The page with its policy: a <meta> right at the start of <head> (after the character set), before any script
export function withPolicy(html, name = '') {
  if (/http-equiv=["']Content-Security-Policy["']/i.test(html)) html = html.replace(/<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*>/i, '');
  const plain = PLAIN_STYLES.has(name);
  if (plain && /<[a-z][^<>]*\sstyle\s*=/i.test(html)) throw new Error('has a style attribute, which its Content-Security-Policy would block (PLAIN_STYLES in scripts/csp.mjs)');
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy(inlineHashes(html), plain ? inlineHashes(html, 'style') : null).replace(/"/g, '&quot;')}">`;
  const charset = html.match(/<meta\s+charset=["']?[\w-]+["']?\s*\/?>/i);
  if (charset) return html.replace(charset[0], charset[0] + meta);
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (h) => h + meta);
  throw new Error('no <head> to put the Content-Security-Policy in');
}
