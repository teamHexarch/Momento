const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto('file://' + __dirname + '/design-language.html');
  await p.waitForTimeout(800);
  await p.pdf({ path: __dirname + '/Momento-Design-Language.pdf', width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
  const pages = await p.$$('section.page');
  for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: __dirname + '/pg-' + String(i + 1).padStart(2, '0') + '.png' });
  await b.close();
})();
