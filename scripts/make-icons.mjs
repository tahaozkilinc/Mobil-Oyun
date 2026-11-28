#!/usr/bin/env node
/* Tarih Savaslari - uygulama simgesi ve acilis ekrani kaynaklarini kodla cizer (dis gorsel yok).
   Cikti: assets/icon-only.png, icon-foreground.png, icon-background.png, splash.png, splash-dark.png
   Sonra @capacitor/assets bunlardan Android ve iOS icin butun boyutlari uretir:  npm run assets */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
await mkdir(OUT, { recursive: true });

const DEFS = `<defs>
  <radialGradient id="bg" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#4a3418"/><stop offset=".55" stop-color="#2a1d10"/><stop offset="1" stop-color="#1b1510"/></radialGradient>
  <linearGradient id="blade" x1="0" x2="1"><stop offset="0" stop-color="#fbfbfb"/><stop offset=".5" stop-color="#d6dbe0"/><stop offset=".51" stop-color="#a9b2bb"/><stop offset="1" stop-color="#8a939c"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#e8b84a"/><stop offset="1" stop-color="#a8761e"/></linearGradient>
  <linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e04a33"/><stop offset="1" stop-color="#8a1f14"/></linearGradient>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity=".55"/></filter>
</defs>`;
const SWORD = `<g>
  <polygon points="512,92 542,150 542,700 482,700 482,150" fill="url(#blade)"/>
  <line x1="512" y1="120" x2="512" y2="690" stroke="#7d868f" stroke-width="5"/>
  <rect x="408" y="696" width="208" height="38" rx="14" fill="url(#gold)"/>
  <rect x="492" y="732" width="40" height="132" rx="8" fill="#5a3a1a"/>
  <rect x="488" y="760" width="48" height="12" rx="4" fill="#c89a3a"/><rect x="488" y="800" width="48" height="12" rx="4" fill="#c89a3a"/>
  <circle cx="512" cy="888" r="32" fill="url(#gold)"/>
</g>`;
const EMBLEM = `<g filter="url(#sh)">
  <g transform="rotate(45 512 512)">${SWORD}</g>
  <g transform="rotate(-45 512 512)">${SWORD}</g>
  <path d="M322,296 H702 V520 C702,664 610,752 512,806 C414,752 322,664 322,520 Z" fill="url(#red)" stroke="url(#gold)" stroke-width="26" stroke-linejoin="round"/>
  <g fill="url(#gold)">
    <rect x="430" y="474" width="164" height="176" rx="4"/>
    <rect x="430" y="428" width="40" height="56"/><rect x="492" y="428" width="40" height="56"/><rect x="554" y="428" width="40" height="56"/>
  </g>
  <path d="M484,650 V586 A28,28 0 0 1 540,586 V650 Z" fill="#7a1a10"/>
  <rect x="456" y="506" width="22" height="34" rx="11" fill="#7a1a10"/><rect x="546" y="506" width="22" height="34" rx="11" fill="#7a1a10"/>
</g>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${DEFS}${body}</svg>`;
const ICON = svg(1024, 1024, `<rect width="1024" height="1024" fill="url(#bg)"/><g transform="translate(512 512) scale(.9) translate(-512 -512)">${EMBLEM}</g>`);
const FG = svg(1024, 1024, `<g transform="translate(512 512) scale(.85) translate(-512 -512)">${EMBLEM}</g>`);
const BG = svg(1024, 1024, `<rect width="1024" height="1024" fill="url(#bg)"/>`);
const SPLASH = svg(2732, 2732, `<rect width="2732" height="2732" fill="#1b1510"/><circle cx="1366" cy="1366" r="900" fill="url(#bg)"/><g transform="translate(1366 1366) scale(.62) translate(-512 -512)">${EMBLEM}</g>`);

const browser = await chromium.launch();
async function shot(name, markup, w, h, transparent){
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
  await page.screenshot({ path: join(OUT, name), omitBackground: !!transparent, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
  console.log('  ' + name);
}
await shot('icon-only.png', ICON, 1024, 1024);
await shot('icon-foreground.png', FG, 1024, 1024, true);
await shot('icon-background.png', BG, 1024, 1024);
await shot('splash.png', SPLASH, 2732, 2732);
await shot('splash-dark.png', SPLASH, 2732, 2732);
await browser.close();
console.log('assets/ hazir');
