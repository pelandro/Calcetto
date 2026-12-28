// Rigenera icona, splash e icona notifiche dal disegno vettoriale.
// Uso: NODE_PATH=$(npm root -g) node scripts/make-assets.mjs   (serve Playwright)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');

// Il segno: il cerchio di centrocampo e' la O di Ognissanti, con la linea di meta' campo e un'aureola sopra.
// Il vuoto attorno all'aureola e' ritagliato, non colorato: cosi' non lascia bordi su nessuno sfondo.
const HALO = '<ellipse cx="512" cy="262" rx="222" ry="66" transform="rotate(-9 512 262)" fill="none"';
const mark = ({ ink, line, from = 0, to = 1024, w = 46 }) => `
  <mask id="cut" maskUnits="userSpaceOnUse" x="-600" y="-600" width="2224" height="2224"><rect x="-600" y="-600" width="2224" height="2224" fill="#fff"/>${HALO} stroke="#000" stroke-width="${w * 2.7}"/></mask>
  <g mask="url(#cut)" fill="none" stroke="${line}" stroke-width="${w}">
    <circle cx="512" cy="590" r="276"/>
    <path d="M${from} 590H${to}"/>
  </g>
  <circle cx="512" cy="590" r="${w * 1.35}" fill="${line}"/>
  ${HALO} stroke="${ink}" stroke-width="${w * 1.12}"/>`;
const svg = (inner, { bg = 'none', scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <rect width="1024" height="1024" fill="${bg}"/>
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${inner}</g></svg>`;

const BRAND = { ink: '#E9B666', line: '#FBFAF6' };
const WHITE = { ink: '#FFFFFF', line: '#FFFFFF' };
const files = {
  'icon.png': svg(mark(BRAND), { bg: '#7E1518' }),
  'adaptive-foreground.png': svg(mark(BRAND), { scale: 0.66 }),
  'adaptive-mono.png': svg(mark(WHITE), { scale: 0.66 }),
  'splash.png': svg(mark({ ...BRAND, from: 84, to: 940 })),
  'notification.png': svg(mark({ ...WHITE, from: 120, to: 904, w: 62 }), { scale: 1.16 }),
};
const sizes = { 'notification.png': 96 };
const browser = await chromium.launch();
for (const [name, content] of Object.entries(files)) {
  const size = sizes[name] ?? 1024;
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${content}`);
  await page.screenshot({ path: `assets/${name}`, omitBackground: true });
  await page.close();
}
await browser.close();
