// Momento app icon: the header's album glyph, its hourglass in the horizon colours, on a brand background.
// Writes SVG layers (Android adaptive icon: background, foreground, monochrome) and a preview sheet.
import fs from 'node:fs';
const PINK_A = '#EBD5D0', PINK_B = '#D7AEBB', TEAL_A = '#7BA5A2', TEAL_B = '#5E8D8A';
const themes = {
  light: { bg: ['#F4F2F9', '#DEDBEE'], ink: '#2E2C3A', glow: 'rgba(255,255,255,.9)', dot: '#2E2C3A' },
  dark:  { bg: ['#3A3752', '#1E1C2A'], ink: '#F4F1FA', glow: 'rgba(160,150,220,.35)', dot: '#F4F1FA' },
};
// The glyph (viewBox 165.5 161.5 700 700), as in components/shared/SvgSprite.tsx, with coloured sand
const glyph = (t, mono) => `
  <defs>
    <linearGradient id="sandTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PINK_A}"/><stop offset="1" stop-color="${PINK_B}"/></linearGradient>
    <linearGradient id="sandLow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TEAL_A}"/><stop offset="1" stop-color="${TEAL_B}"/></linearGradient>
  </defs>
  <g stroke="${mono ? '#000' : t.ink}" stroke-linejoin="round" stroke-linecap="round">
    <g fill="none" stroke-width="22">
      <rect x="197" y="328" width="130" height="40" rx="20"/><rect x="197" y="432" width="130" height="40" rx="20"/>
      <rect x="197" y="536" width="130" height="40" rx="20"/><rect x="197" y="640" width="130" height="40" rx="20"/>
    </g>
    <rect x="262" y="232" width="560" height="559" rx="88" fill="none" stroke-width="44"/>
    <polygon points="428,331 658,331 543,468" stroke-width="20" fill="${mono ? '#000' : 'url(#sandTop)'}"/>
    <circle cx="542" cy="524" r="27" stroke="none" fill="${mono ? '#000' : t.dot}"/>
    <polygon points="361,691 457,557 542,616 627,557 726,691" stroke-width="20" fill="${mono ? '#000' : 'url(#sandLow)'}"/>
  </g>`;
// 108 x 108 canvas (Android's adaptive icon units); the glyph sits in the middle 60, inside the 66 safe zone
// G: the glyph's share of the canvas. The full icon (Play Store, legacy icons) shows the whole canvas: 0.6. Android's
// adaptive layers are cropped to the middle 72 of 108 units and then masked to a circle or squircle, so there the
// glyph must fit the 66-unit safe circle: 0.46
const SIZE = 1024;
const place = (inner, G = 0.6) => { const off = (SIZE * (1 - G)) / 2, scale = (SIZE * G) / 700; return `<g transform="translate(${off - 165.5 * scale + 14 * G / 0.6} ${off - 161.5 * scale}) scale(${scale})">${inner}</g>`; };
const LAYER = 0.46;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">${body}</svg>`;
const background = (t) => `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg[0]}"/><stop offset="1" stop-color="${t.bg[1]}"/></linearGradient>
  <radialGradient id="glow" cx=".32" cy=".26" r=".6"><stop offset="0" stop-color="${t.glow}"/><stop offset="1" stop-color="${t.glow}" stop-opacity="0"/></radialGradient></defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/><rect width="${SIZE}" height="${SIZE}" fill="url(#glow)"/>`;
for (const [name, t] of Object.entries(themes)) {
  fs.writeFileSync(`${name}-background.svg`, svg(background(t)));
  fs.writeFileSync(`${name}-foreground.svg`, svg(place(glyph(t), LAYER)));
  fs.writeFileSync(`${name}-full.svg`, svg(background(t) + place(glyph(t))));
}
fs.writeFileSync('monochrome.svg', svg(place(glyph(themes.light, true), LAYER)));
// Preview: each theme as a full square (Play Store), a circle, a rounded square, and small on a home screen
const cell = (name, clip, px) => `<div style="display:inline-block;margin:10px;text-align:center;font:12px Segoe UI"><img src="${name}-full.svg" width="${px}" height="${px}" style="${clip};display:block;box-shadow:0 4px 14px rgba(0,0,0,.18)"></div>`;
const row = (name) => `<div style="padding:18px 22px;background:${name === 'dark' ? '#cfcde0' : '#fff'}">
  ${cell(name, 'border-radius:0', 200)}${cell(name, 'border-radius:50%', 200)}${cell(name, 'border-radius:22%', 200)}
  ${cell(name, 'border-radius:50%', 64)}${cell(name, 'border-radius:22%', 48)}</div>`;
fs.writeFileSync('preview.html', `<!doctype html><body style="margin:0">${row('light')}${row('dark')}</body>`);
