import { chromium } from '../audit/node_modules/playwright-core/index.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
// Opens the SVG itself (a file page may load file images; a blank page may not), at its own size, scaled by zoom
const render = async (svgFile, out, px, transparent = true) => {
  await p.setViewportSize({ width: px, height: px });
  const html = path.resolve(`_render.html`);
  fs.writeFileSync(html, `<html><body style="margin:0;background:transparent"><img src="${path.basename(svgFile)}" width="${px}" height="${px}" style="display:block"></body></html>`);
  await p.goto(pathToFileURL(html).href); await p.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
  await p.screenshot({ path: out, omitBackground: transparent });
};
fs.mkdirSync('out', { recursive: true });
for (const t of ['dark', 'light']) {
  await render(`${t}-full.svg`, `out/${t}-play-store-512.png`, 512, false);
  await render(`${t}-full.svg`, `out/${t}-icon-1024.png`, 1024, false);
  await render(`${t}-foreground.svg`, `out/${t}-foreground-1024.png`, 1024);
  await render(`${t}-background.svg`, `out/${t}-background-1024.png`, 1024, false);
}
await render('monochrome.svg', 'out/monochrome-1024.png', 1024);
fs.rmSync('_render.html');
await b.close();
