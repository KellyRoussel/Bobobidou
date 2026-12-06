// Generates the Google Play listing graphics in store/out/.
//
//   node store/render.js
//
// - icon-512.png: 512 × 512 PNG (32-bit) from assets/icon/logo.jpg
// - feature-graphic-{fr,en}.png: 1024 × 500, no transparency
// - screenshot-{fr,en}-{1..5}.png: 1080 × 1920 frames with a caption.
//   Put the raw phone screenshots in store/screens/{fr,en}/1.png … 5.png
//   (same order as `screens` in texts.json); a missing one is drawn as a
//   placeholder so the layout can be checked.
//
// Colors and fonts come from docs/design-system.md.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const out = path.join(__dirname, 'out');
const texts = JSON.parse(fs.readFileSync(path.join(__dirname, 'texts.json'), 'utf8'));
// Pages are rendered with setContent (about:blank), which cannot load
// file:// URLs: fonts and images are inlined as data URLs.
const MIME = { '.ttf': 'font/ttf', '.jpg': 'image/jpeg', '.png': 'image/png' };
const url = (p) => {
  const file = path.resolve(root, p);
  const b64 = fs.readFileSync(file).toString('base64');
  return `data:${MIME[path.extname(file).toLowerCase()]};base64,${b64}`;
};

const C = {
  corail: '#E07A7A',
  corailProfond: '#A13F47',
  corailTendre: '#F9DAD6',
  peche: '#FFF0E5',
  pecheSplash: '#FBD1B9',
  prune: '#6B4BC4',
  pruneTendre: '#ECE6FA',
  cacao: '#3D2B2B',
  cacaoDoux: '#7A6260',
  creme: '#FFFFFF',
  ligne: '#F0DDD3',
};

const base = `
@font-face { font-family: Fredoka; font-weight: 600; src: url(${url('assets/fonts/Fredoka-SemiBold.ttf')}); }
@font-face { font-family: Nunito; font-weight: 400; src: url(${url('assets/fonts/Nunito-Regular.ttf')}); }
@font-face { font-family: Nunito; font-weight: 800; src: url(${url('assets/fonts/Nunito-ExtraBold.ttf')}); }
* { margin: 0; box-sizing: border-box; }
html, body { width: 100%; height: 100%; overflow: hidden; }
body { color: ${C.cacao}; font-family: Nunito, sans-serif; }
`;

const page = (css, body) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>${base}${css}</style></head><body>${body}</body></html>`;

const icon = () =>
  page(
    'body { background: transparent; } img { width: 512px; height: 512px; display: block; }',
    `<img src="${url('assets/icon/logo.jpg')}">`,
  );

// The logo's own background is a peach close to pecheSplash, with a slightly
// darker bottom: the page uses the same gradient and the logo's edges fade
// into it, so it does not look like a pasted square.
const feature = (t) =>
  page(
    `
body { background: linear-gradient(180deg, #F8D2BA 0%, #F4C4B2 100%); }
.logo { position: absolute; left: 24px; top: -6px; width: 512px; height: 512px;
  -webkit-mask-image: radial-gradient(circle at 50% 50%, #000 52%, transparent 70%); }
.text { position: absolute; left: 500px; right: 64px; top: 0; bottom: 0;
  display: flex; flex-direction: column; justify-content: center; gap: 18px; }
h1 { font-family: Fredoka; font-weight: 600; font-size: 92px; line-height: 1; color: ${C.cacao}; letter-spacing: -1px; }
p { font-size: 32px; line-height: 1.25; font-weight: 800; color: ${C.corailProfond}; }
.chips { display: flex; gap: 12px; margin-top: 6px; }
.chip { font-weight: 800; font-size: 22px; padding: 8px 20px; border-radius: 999px; }
.repas { background: ${C.corail}; color: ${C.creme}; }
.douleur { background: ${C.prune}; color: ${C.creme}; }
.analyse { background: ${C.creme}; color: ${C.cacao}; }
`,
    `<img class="logo" src="${url('assets/icon/logo.jpg')}">
<div class="text">
  <h1>Bobobidou</h1>
  <p>${t.tagline}</p>
  <div class="chips">
    <span class="chip repas">${t.chips[0]}</span>
    <span class="chip douleur">${t.chips[1]}</span>
    <span class="chip analyse">${t.chips[2]}</span>
  </div>
</div>`,
  );

// The screenshot bleeds off the bottom of the frame: only its top part (the
// interesting one) is shown, at a readable size.
const frame = (screen, shot, index) =>
  page(
    `
body { background: ${C[screen.bg]}; }
.caption { position: absolute; left: 80px; right: 80px; top: 120px; height: 300px;
  display: flex; align-items: center; justify-content: center; text-align: center;
  font-family: Fredoka; font-weight: 600; font-size: 76px; line-height: 1.12; letter-spacing: -0.5px; }
.caption em { font-style: normal; color: ${screen.bg === 'pruneTendre' ? C.prune : C.corailProfond}; }
.phone { position: absolute; left: 110px; right: 110px; top: 500px; height: 1600px;
  border-radius: 56px; overflow: hidden; background: ${C.creme};
  border: 14px solid ${C.cacao}; box-shadow: 0 24px 60px rgba(61,43,43,.18); }
.phone img { width: 100%; display: block; }
.placeholder { height: 100%; display: flex; align-items: center; justify-content: center;
  font-size: 48px; font-weight: 800; color: ${C.cacaoDoux}; background: ${C.peche}; }
`,
    `<div class="caption"><div>${screen.caption}</div></div>
<div class="phone">${
      shot
        ? `<img src="${url(path.relative(root, shot))}">`
        : `<div class="placeholder">Capture ${index}</div>`
    }</div>`,
  );

async function shoot(browser, html, file, width, height, transparent = false) {
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(out, file), omitBackground: transparent });
  await p.close();
  console.log('store/out/' + file);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  await shoot(browser, icon(), 'icon-512.png', 512, 512, true);
  for (const [lang, t] of Object.entries(texts)) {
    await shoot(browser, feature(t), `feature-graphic-${lang}.png`, 1024, 500);
    for (const [i, screen] of t.screens.entries()) {
      const n = i + 1;
      const shot = ['png', 'jpg']
        .map((ext) => path.join(__dirname, 'screens', lang, `${n}.${ext}`))
        .find((f) => fs.existsSync(f));
      await shoot(browser, frame(screen, shot, n), `screenshot-${lang}-${n}.png`, 1080, 1920);
    }
  }
  await browser.close();
})();
