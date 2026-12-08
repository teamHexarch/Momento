/**
 * The "I'm not a robot" box on its own: the only piece of sign-up that has to be a web page. Google's reCAPTCHA
 * runs there under the website's address (so the server accepts its token), and sends the token back to the app.
 * No imports here: the tests read this file with plain Node.
 */

export type CaptchaMessage = { type: 'token'; token: string } | { type: 'expired' } | { type: 'error' };

/** reCAPTCHA's own language codes, where they differ from the app's */
const HL: Record<string, string> = { zh: 'zh-CN', yue: 'zh-HK' };

const js = (v: string) => JSON.stringify(v).replace(/</g, '\\u003c');

export function captchaPage(siteKey: string, { dark, lang, background }: { dark: boolean; lang: string; background: string }): string {
  const src = `https://www.google.com/recaptcha/api.js?render=explicit&onload=ready&hl=${encodeURIComponent(HL[lang] ?? lang)}`;
  // min-height leaves room for the picture puzzle, which opens over the page
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;background:${background}}body{display:flex;justify-content:center;align-items:flex-start;padding-top:16px;min-height:600px}</style>
</head><body><div id="box"></div><script>
function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
function ready(){grecaptcha.render('box',{sitekey:${js(siteKey)},theme:${js(dark ? 'dark' : 'light')},
callback:function(t){send({type:'token',token:t})},
'expired-callback':function(){send({type:'expired'})},
'error-callback':function(){send({type:'error'})}})}
</script><script src="${src}" async defer onerror="send({type:'error'})"></script></body></html>`;
}

export function readCaptchaMessage(data: string): CaptchaMessage | null {
  try {
    const m = JSON.parse(data) as { type?: unknown; token?: unknown };
    if (m.type === 'expired' || m.type === 'error') return { type: m.type };
    if (m.type === 'token' && typeof m.token === 'string' && m.token && m.token.length <= 4096) return { type: 'token', token: m.token };
  } catch { /* not ours */ }
  return null;
}

/** Only the box's own pages load inside it; any other link (Google's Privacy and Terms) opens in the browser */
export function staysInCaptcha(url: string, site: string): boolean {
  if (url.startsWith('about:') || url === site || url === `${site}/`) return true;
  return /^https:\/\/(www\.)?(google\.com|recaptcha\.net|gstatic\.com)\/recaptcha\//.test(url);
}
