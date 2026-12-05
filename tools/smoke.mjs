#!/usr/bin/env node
/* Tarih Savaslari - duman testi (dist/ uzerinde, dikey telefon boyutunda, basliksiz Chromium).
   Once paket: npm run build (ya da build:debug).  Sonra: node tools/smoke.mjs [--shots KLASOR] [--only id1,id2]
   Kontroller:
   - Butun savaslar yuklenip 200 saniye benzetim calisir, sayfa hatasi yok
   - Content-Security-Policy ihlali yok, disari (internete) hicbir istek yok
   - Menu, magaza, gizlilik penceresi, geri tusu mantigi calisir
   - Yayin paketinde premium paketler kilitli (testUnlockAll=0)
   Hata varsa cikis kodu 1. */
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../scripts/serve.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const SHOTS = arg('--shots'), ONLY = arg('--only');
const PORT = 8765;
const release = /testUnlockAll:\{value:0/.test(await readFile(join(ROOT, 'dist', 'config.js'), 'utf8'));

const server = await serve(PORT);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errs = [], external = [], csp = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e =>
  (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI)));
await page.route('**/*', r => {
  const u = new URL(r.request().url());
  if (u.hostname === '127.0.0.1' || u.protocol === 'data:' || u.protocol === 'blob:') return r.continue();
  external.push(r.request().url()); return r.abort();
});

await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => window.__ts && window.TSGame, null, { timeout: 30000 });
await page.waitForTimeout(800);
if (SHOTS){ await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, 'menu.png') }); }

// arayuz kontrolleri
const ui = await page.evaluate(() => {
  const out = {};
  const $ = id => document.getElementById(id);
  out.menuVisible = !$('menu').classList.contains('hide');
  out.battleButtons = document.querySelectorAll('#list .bt, #list .erab').length;
  $('bPriv').click(); out.privacyOpen = !$('privm').classList.contains('hide'); out.privacyParas = $('pText').querySelectorAll('p').length;
  out.backClosesModal = window.TSGame.back() === true && $('privm').classList.contains('hide');
  out.backInMenu = window.TSGame.back();
  $('bStore').click(); out.shopItems = $('sList').querySelectorAll('.pr').length;
  out.buyButtons = $('sList').querySelectorAll('[data-buy]').length;
  window.TSGame.back();
  out.premiumLocked = !window.STORE.packOpen('efsane');
  out.fontsLocal = [...document.styleSheets].every(s => !s.href || s.href.startsWith(location.origin));
  out.csp = !!document.querySelector('meta[http-equiv="Content-Security-Policy"]');
  return out;
});
console.log('arayuz', JSON.stringify(ui));
const uiProblems = [];
if (!ui.menuVisible) uiProblems.push('menu gorunmuyor');
if (!ui.privacyOpen || ui.privacyParas < 4) uiProblems.push('gizlilik penceresi');
if (!ui.backClosesModal) uiProblems.push('geri tusu pencereyi kapatmiyor');
if (ui.backInMenu !== false) uiProblems.push('menude geri tusu false donmeli');
if (ui.shopItems < 5) uiProblems.push('magaza listesi');
if (!ui.fontsLocal || !ui.csp) uiProblems.push('yerel yazi tipi / CSP');
if (release && !ui.premiumLocked) uiProblems.push('YAYIN paketinde premium acik (testUnlockAll)');

// savaslar
const ids = ONLY ? ONLY.split(',') : await page.evaluate(() => window.__ts.BATTLES.map(b => b.id));
const RUN = (id) => { const T = window.__ts, b = T.BID(id); T.load(b); T.setPhase('deploy');
  const u = b.units.filter(k => !T.UD[k].fixed && !T.UD[k].support);
  for (let i = 0; i < u.length; i++){ const k = u[i], s = T.UD[k]; const n = Math.max(2, Math.floor((b.gold === Infinity ? 300 : b.gold)*.9/u.length/s.cost)); T.form(0, k, n, Math.min(n, 10), 0, 6 + i*3.2); }
  if (b.free) T.form(1, 'piyade', 20, 10, 0, -8);
  const errs = []; T.fight(); let t = 0;
  try { while (t < 200 && T.fighting(0) && T.fighting(1)){ T.step(1/30); t += 1/30; } } catch(e){ errs.push(String(e) + ' ' + (e.stack || '').split('\n')[1]); }
  return {id, t:Math.round(t), a:T.fighting(0), b:T.fighting(1), n:T.S.units.length, errs}; };
let bad = 0;
for (const id of ids){
  const r = await page.evaluate(RUN, id);
  await page.waitForTimeout(120);
  if (r.errs.length) bad++;
  console.log(JSON.stringify(r));
  if (SHOTS && ['malazgirt', 'istanbul', 'trafalgar'].includes(id)) await page.screenshot({ path: join(SHOTS, id + '.png') });
}
const cspHits = await page.evaluate(() => window.__csp || []);
await browser.close(); server.close();

console.log(`savas: ${ids.length}, hatali: ${bad}`);
console.log('sayfa hatalari', JSON.stringify(errs.slice(0, 10)));
console.log('CSP ihlalleri', JSON.stringify(cspHits.slice(0, 10)));
console.log('dis istekler', JSON.stringify(external.slice(0, 10)));
console.log('arayuz sorunlari', JSON.stringify(uiProblems));
console.log('paket', release ? 'YAYIN' : 'gelistirme');
const ok = !bad && !errs.length && !cspHits.length && !external.length && !uiProblems.length;
console.log(ok ? 'SONUC: GECTI' : 'SONUC: KALDI');
process.exit(ok ? 0 : 1);
