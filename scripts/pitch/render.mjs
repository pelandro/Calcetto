// Pallone sul sintetico granata: immagine originale, disegnata da uno shader (scene.html), senza foto di terzi.
// Uso: PLAYWRIGHT=$(npm root -g)/playwright node scripts/pitch/render.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.goto(new URL('./scene.html?w=1200&h=1500', import.meta.url).href);
const data = await page.evaluate(() => window.render(20));
// la stessa immagine sta nel benvenuto dell'app e nel sito degli inviti
for (const to of ['../../assets/pitch.jpg', '../../invite-site/pitch.jpg']) writeFileSync(new URL(to, import.meta.url), Buffer.from(data.split(',')[1], 'base64'));
await browser.close();
