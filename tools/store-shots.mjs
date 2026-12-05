#!/usr/bin/env node
/* Tarih Savaslari - magaza ekran goruntuleri (Google Play telefon, iPhone 6.9", iPad 13").
   Once paket: npm run build:debug  (butun savaslar acik olsun diye)
   Kullanim: node tools/store-shots.mjs [--lang tr|en] [--out KLASOR] [--only play,iphone,ipad]
   Cikti varsayilan: store-shots/<dil>/<cihaz>-<sahne>.png  (repoya girmez)
   Not: yazilimsal grafikle cizilir; gercek telefondaki goruntuyle ayni sahnedir. */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const LANG = arg('--lang') === 'en' ? 'en' : 'tr';
const OUT = resolve(arg('--out') || join(ROOT, 'store-shots', LANG));
const DEVICES = {
  play:   { width: 360, height: 640, scale: 3 },    // 1080 x 1920
  iphone: { width: 440, height: 956, scale: 3 },    // 1320 x 2868 (6.9")
  ipad:   { width: 1032, height: 1376, scale: 2 }   // 2064 x 2752 (13")
};
const only = (arg('--only') || 'play,iphone,ipad').split(',').filter(k => DEVICES[k]);

// her sahne: hazirlik (sayfada calisir) + beklenecek sure
const SCENES = [
  ['1-menu', () => {}, 600],
  ['2-dagitim', () => { const T = window.__ts; T.load(T.BID('malazgirt')); T.setPhase('deploy'); T.setCam('free');
    T.form(0, 'atliokcu', 30, 10, -6, 9); T.form(0, 'atli', 20, 10, 6, 9); }, 1500],
  ['3-kusatma', () => { const T = window.__ts; T.load(T.BID('istanbul')); T.setPhase('deploy');
    const b = T.BID('istanbul'), u = b.units.filter(k => !T.UD[k].fixed && !T.UD[k].support);
    u.slice(0, 4).forEach((k, i) => T.form(0, k, 16, 8, -12 + i * 8, 10)); T.fight(); }, 5000],
  ['4-deniz', () => { const T = window.__ts; T.load(T.BID('trafalgar')); T.setPhase('deploy');
    const b = T.BID('trafalgar'), u = b.units.filter(k => !T.UD[k].fixed && !T.UD[k].support);
    u.slice(0, 2).forEach((k, i) => T.form(0, k, 6, 6, -8 + i * 16, 10)); T.fight(); }, 5000]
];

const server = await serve(8767);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await mkdir(OUT, { recursive: true });
for (const name of only){
  const d = DEVICES[name];
  const page = await browser.newPage({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: d.scale, hasTouch: true, isMobile: true });
  await page.goto('http://127.0.0.1:8767/index.html');
  await page.waitForFunction(() => window.__ts && window.TSGame, null, { timeout: 60000 });
  await page.click(`[data-lang=${LANG}]`);
  for (const [id, fn, wait] of SCENES){
    await page.evaluate(fn);
    await page.waitForTimeout(wait);
    const file = join(OUT, `${name}-${id}.png`);
    await page.screenshot({ path: file });
    console.log('  ' + file);
  }
  await page.close();
}
await browser.close(); server.close();
