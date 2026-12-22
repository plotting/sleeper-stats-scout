// Renders public/favicon.svg to the PNG icons the installed app needs. Run: node scripts/make-icons.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // dev tool, not a project dependency
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg', 'utf8').replace(/<rect[^>]*\/>/, '');
const BG = '#020617';
const jobs = [
  ['icon-192.png', 192, 0.8],
  ['icon-512.png', 512, 0.8],
  ['icon-maskable-512.png', 512, 0.6], // keep the mark inside the maskable safe zone
  ['apple-touch-icon.png', 180, 0.8],
];
const browser = await chromium.launch();
for (const [name, size, scale] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const inner = Math.round(size * scale);
  await page.setContent(`<body style="margin:0;background:${BG};display:grid;place-items:center;width:${size}px;height:${size}px"><div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
  await page.screenshot({ path: `public/icons/${name}` });
  await page.close();
}
await browser.close();
