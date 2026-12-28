// Rigenera icona, splash e icona notifiche dal disegno vettoriale.
// Uso: NODE_PATH=$(npm root -g) node scripts/make-assets.mjs   (serve Playwright)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');

const ttf = readFileSync('node_modules/@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf').toString('base64');
// Il segno: un 3 grande sul cerchio di centrocampo, tagliato dalla linea di meta' campo.
// Il vuoto attorno al 3 e' ritagliato, non colorato: cosi' non lascia bordi su nessuno sfondo.
const mark = ({ ink, line }) => `
  <mask id="cut" maskUnits="userSpaceOnUse" x="-600" y="-600" width="2224" height="2224"><rect x="-600" y="-600" width="2224" height="2224" fill="#fff"/><text x="512" y="762" text-anchor="middle" font-family="BS" font-size="700" fill="#000" stroke="#000" stroke-width="104" stroke-linejoin="round">3</text></mask>
  <g mask="url(#cut)">
    <circle cx="512" cy="512" r="330" fill="none" stroke="${line}" stroke-width="30"/>
    <path d="M0 512H1024" stroke="${line}" stroke-width="30"/>
  </g>
  <text x="512" y="762" text-anchor="middle" font-family="BS" font-size="700" fill="${ink}">3</text>`;
const svg = (inner, { bg = 'none', scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <rect width="1024" height="1024" fill="${bg}"/>
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${inner}</g></svg>`;

const files = {
  'icon.png': svg(mark({ ink: '#D3F545', line: '#FFFFFF' }), { bg: '#2453DC' }),
  'adaptive-foreground.png': svg(mark({ ink: '#D3F545', line: '#FFFFFF' }), { scale: 0.66 }),
  'adaptive-mono.png': svg(`<circle cx="512" cy="512" r="330" fill="none" stroke="#fff" stroke-width="30"/><text x="512" y="762" text-anchor="middle" font-family="BS" font-size="700" fill="#fff">3</text>`, { scale: 0.66 }),
  'splash.png': svg(mark({ ink: '#D3F545', line: '#FFFFFF' }).replace('M0 512H1024', 'M60 512H964')),
  'notification.png': svg(`<circle cx="512" cy="512" r="440" fill="none" stroke="#fff" stroke-width="60"/><text x="512" y="790" text-anchor="middle" font-family="BS" font-size="780" fill="#fff">3</text>`),
};
const sizes = { 'notification.png': 96 };
const browser = await chromium.launch();
for (const [name, content] of Object.entries(files)) {
  const size = sizes[name] ?? 1024;
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>@font-face{font-family:BS;src:url(data:font/ttf;base64,${ttf})}body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${content}`);
  await page.evaluate(() => document.fonts.load('700px BS'));
  await page.screenshot({ path: `assets/${name}`, omitBackground: true });
  await page.close();
}
await browser.close();
