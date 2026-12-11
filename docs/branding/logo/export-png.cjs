// Exports PNGs from the SVGs in this folder. Needs Playwright:  node docs/branding/logo/export-png.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const D = __dirname + '/', O = D + 'png/'; fs.mkdirSync(O, { recursive: true });
const jobs = [ // [svg, png, width, transparent]
  ['klin-app-icon-light.svg', 'klin-app-icon-light-1024.png', 1024, false],
  ['klin-app-icon-dark.svg', 'klin-app-icon-dark-1024.png', 1024, false],
  ['klin-app-icon-forest.svg', 'klin-app-icon-forest-1024.png', 1024, false],
  ['android-adaptive-foreground.svg', 'android-adaptive-foreground-1024.png', 1024, true],
  ['android-adaptive-background.svg', 'android-adaptive-background-1024.png', 1024, false],
  ['android-adaptive-monochrome.svg', 'android-adaptive-monochrome-1024.png', 1024, true],
  ['klin-social-avatar.svg', 'klin-social-avatar-800.png', 800, false],
  ['klin-app-icon-light.svg', 'apple-touch-icon-180.png', 180, false],
  ['klin-app-icon-light.svg', 'splash-icon-1024.png', 1024, false],
  ['favicon.svg', 'favicon-64.png', 64, true],
  ['klin-lockup-forest.svg', 'klin-lockup-forest-2400.png', 2400, false],
  ['klin-wordmark-light.svg', 'klin-wordmark-light-1200.png', 1200, true],
];
(async () => {
  const b = await chromium.launch();
  for (const [src, out, w, transparent] of jobs) {
    const svg = fs.readFileSync(D + src, 'utf8');
    const [, vw, vh] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const h = Math.round((w * vh) / vw);
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(`<body style="margin:0;background:transparent"><div style="width:${w}px;height:${h}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
    await p.screenshot({ path: O + out, omitBackground: transparent });
    await p.close();
  }
  await b.close();
  console.log(fs.readdirSync(O).join('\n'));
})();
