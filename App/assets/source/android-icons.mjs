// Puts the Momento icon into the Android project, from the files in App/assets (made by make-icon.mjs, then
// export-png.mjs). Run from App/ after `npm run icons` (which makes the splash screens):  node assets/source/android-icons.mjs
//  - adaptive icon layers (background, foreground, monochrome for themed icons) on Android's full 108dp canvas:
//    the glyph already sits inside the 66dp safe zone, so no inset
//  - legacy icons for Android 7 and older: a rounded square, and a circle for launchers that ask for round icons
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
const sharp = createRequire(path.resolve('package.json'))('sharp');
const R = 'android/app/src/main/res', A = 'assets';
const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENSITY)) {
  const layer = Math.round(108 * k), legacy = Math.round(48 * k), dir = `${R}/mipmap-${d}`;
  for (const [src, name] of [['icon-foreground', 'ic_launcher_foreground'], ['icon-background', 'ic_launcher_background'], ['icon-monochrome', 'ic_launcher_monochrome']]) {
    await sharp(`${A}/${src}.png`).resize(layer, layer, { kernel: 'lanczos3' }).png().toFile(`${dir}/${name}.png`);
  }
  const base = await sharp(`${A}/icon-only.png`).resize(legacy, legacy, { kernel: 'lanczos3' }).png().toBuffer();
  const mask = (shape) => Buffer.from(`<svg width="${legacy}" height="${legacy}">${shape}</svg>`);
  await sharp(base).composite([{ input: mask(`<rect width="${legacy}" height="${legacy}" rx="${Math.round(legacy * 0.18)}"/>`), blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher.png`);
  await sharp(base).composite([{ input: mask(`<circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}"/>`), blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher_round.png`);
}
const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Layers on the full 108dp canvas, the glyph inside the 66dp safe zone (assets/source/android-icons.mjs): no inset -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`;
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) fs.writeFileSync(`${R}/mipmap-anydpi-v26/${f}`, xml);
console.log('Android icons written');
