// Dai disegni della maglia alle immagini dell'app: node scripts/club/render.mjs
// Foglie e stemma sono ricalcati dalle maglie vere di Ognissanti FC.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = (f) => new URL(f, import.meta.url);
const font = readFileSync(here('../../node_modules/@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf')).toString('base64');
const browser = await chromium.launch();
for (const [name, width, height] of [['foglie', 1020, 620], ['stemma', 440, 600]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>@font-face{font-family:Figtree;font-weight:600;src:url(data:font/ttf;base64,${font})}*{margin:0}svg{display:block;width:100vw}</style>${readFileSync(here(`${name}.svg`), 'utf8')}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: here(`../../assets/${name}.png`).pathname, omitBackground: true });
}
await browser.close();
