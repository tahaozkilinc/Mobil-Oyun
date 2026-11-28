#!/usr/bin/env node
/* Tarih Savaslari - Capacitor koprusu testi (sahte Android tarafi ile, basliksiz Chromium).
   Gercek Capacitor native-bridge.js betigi sayfaya enjekte edilir; Java tarafi yerine bu dosyadaki
   sahte eklentiler cevap verir. Boylece bridge/native.js telefonsuz denenir:
   - kalici kaydin geri yuklenmesi ve yazilmasi (Preferences)
   - acilis ekraninin kapanmasi, titresim, Android geri tusu, arka plan / on plan
   - magaza: fiyatlar, satin alma, iptal, geri yukleme, imza dogrulamasi basarisizsa reddetme
   Kullanim: node tools/native-sim.mjs     (kendi gecici paketini uretir, dist/ klasorune dokunmaz) */
import { chromium } from 'playwright';
import { readFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { serve } from '../scripts/serve.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(tmpdir(), 'ts-native-sim-' + process.pid);
execFileSync('node', [join(ROOT, 'scripts', 'build-web.mjs'), '--release', '--out', OUT], {
  stdio: 'inherit', env: { ...process.env, TS_RC_ANDROID_KEY: 'goog_SimTestKey123' } });
const BRIDGE = await readFile(join(ROOT, 'node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');

const HEADERS = [
  { name: 'Preferences', methods: ['get', 'set', 'remove', 'keys', 'clear'].map(n => ({ name: n, rtype: 'promise' })) },
  { name: 'App', methods: [{ name: 'addListener', rtype: 'none' }, { name: 'removeListener', rtype: 'none' }, { name: 'minimizeApp', rtype: 'promise' }, { name: 'exitApp', rtype: 'none' }] },
  { name: 'Haptics', methods: ['vibrate', 'impact', 'notification'].map(n => ({ name: n, rtype: 'promise' })) },
  { name: 'SplashScreen', methods: ['show', 'hide'].map(n => ({ name: n, rtype: 'promise' })) },
  { name: 'Purchases', methods: [...['setLogLevel', 'configure', 'getProducts', 'purchaseStoreProduct', 'restorePurchases', 'getCustomerInfo'].map(n => ({ name: n, rtype: 'promise' })),
    { name: 'addCustomerInfoUpdateListener', rtype: 'callback' }] }
];
// onceden kaydedilmis bir oyun: Preferences'ta var, tarayici deposu bos (iOS'un depoyu sildigi durum)
const SAVED = JSON.stringify({ v: 1, lang: 'tr', honor: 777, stars: {}, won: {}, owned: {}, color: null, gold: false, muted: false, ach: {}, xp: 0, daily: {}, t: 1 });

const INIT = `(() => {
  const S = window.__sim = { prefs: { ts_save_v1: ${JSON.stringify(SAVED)} }, calls: [], listeners: {}, minimized: 0, splash: 0, haptics: 0,
    failVerify: false, cancelNext: false, configure: null };
  const ci = (ids) => ({ allPurchasedProductIdentifiers: ids, entitlements: { all: {}, active: {}, verification: S.failVerify ? 'FAILED' : 'VERIFIED' } });
  const reply = (m, data, err) => setTimeout(() => window.Capacitor.fromNative(Object.assign({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName },
    err ? { success: false, error: err } : { success: true, data })), 3);
  window.androidBridge = { postMessage(json){
    const m = JSON.parse(json), o = m.options || {}; S.calls.push(m.pluginId + '.' + m.methodName);
    switch (m.pluginId + '.' + m.methodName){
      case 'Preferences.get': return reply(m, { value: S.prefs[o.key] == null ? null : S.prefs[o.key] });
      case 'Preferences.set': S.prefs[o.key] = o.value; return reply(m, {});
      case 'App.addListener': S.listeners[o.eventName] = m.callbackId; return;
      case 'App.minimizeApp': S.minimized++; return reply(m, {});
      case 'Haptics.vibrate': case 'Haptics.impact': S.haptics++; return reply(m, {});
      case 'SplashScreen.hide': S.splash++; return reply(m, {});
      case 'Purchases.setLogLevel': return reply(m, {});
      case 'Purchases.configure': S.configure = o; return reply(m, {});
      case 'Purchases.getProducts': return reply(m, { products: o.productIdentifiers.filter(id => id.startsWith('pack_') || id === 'full').map(id => ({ identifier: id, priceString: 'TRY 39.99', price: 39.99 })) });
      case 'Purchases.getCustomerInfo': return reply(m, { customerInfo: ci(['cos_gold']) });
      case 'Purchases.restorePurchases': return reply(m, { customerInfo: ci(['pack_deniz']) });
      case 'Purchases.addCustomerInfoUpdateListener': S.listeners.ci = m.callbackId; return;
      case 'Purchases.purchaseStoreProduct':
        if (S.cancelNext){ S.cancelNext = false; return reply(m, null, { code: '1', message: 'Purchase was cancelled.', userCancelled: true }); }
        return reply(m, { productIdentifier: o.product.identifier, customerInfo: ci([o.product.identifier]) });
      default: return reply(m, {});
    }
  } };
  window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
  ${BRIDGE}
  window.Capacitor.PluginHeaders = ${JSON.stringify(HEADERS)};
  window.__fire = (ev, data) => window.Capacitor.fromNative({ callbackId: S.listeners[ev], pluginId: 'App', methodName: 'addListener', success: true, data: data || {}, save: true });
})();`;

const PORT = 8766;
const server = await serve(PORT, OUT);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.addInitScript(INIT);
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => window.TSGame && window.TSBilling, null, { timeout: 30000 });
await page.waitForTimeout(500);

const results = [];
const check = (name, ok, info) => { results.push(ok); console.log(`${ok ? 'GECTI' : 'KALDI'}  ${name}${ok ? '' : '  -> ' + JSON.stringify(info)}`); };
const ev = f => page.evaluate(f);

let r = await ev(() => ({ native: window.Capacitor.isNativePlatform(), platform: window.TSNative.platform, honor: window.STORE.state.honor, ls: JSON.parse(localStorage.getItem('ts_save_v1') || '{}').honor }));
check('yerel platform algilandi (android)', r.native && r.platform === 'android', r);
check('kayit Preferences deposundan geri yuklendi', r.honor === 777 && r.ls === 777, r);
r = await ev(async () => { window.STORE.addHonor(5); await new Promise(o => setTimeout(o, 50)); return JSON.parse(window.__sim.prefs.ts_save_v1).honor; });
check('yeni kayit Preferences deposuna yazildi', r === 782, r);
check('acilis ekrani kapandi', (await ev(() => window.__sim.splash)) >= 1);
r = await ev(async () => { window.TSNative.buzz(30); await new Promise(o => setTimeout(o, 60)); window.TSNative.buzz([60, 40, 60]); await new Promise(o => setTimeout(o, 30)); return window.__sim.haptics; });
check('titresim yerel eklentiye gidiyor', r === 2, r);

// geri tusu
r = await ev(async () => { const $ = id => document.getElementById(id); $('bStore').click(); window.__fire('backButton', { canGoBack: false });
  await new Promise(o => setTimeout(o, 30)); return { shopClosed: $('shop').classList.contains('hide'), min: window.__sim.minimized }; });
check('geri tusu: acik magaza penceresini kapatir', r.shopClosed && r.min === 0, r);
r = await ev(async () => { window.__fire('backButton', { canGoBack: false }); await new Promise(o => setTimeout(o, 30)); return window.__sim.minimized; });
check('geri tusu: menude uygulamayi arka plana alir', r === 1, r);
r = await ev(async () => { window.__ts.load(window.__ts.BID('malazgirt')); window.__ts.setPhase('deploy'); window.__fire('backButton', {}); await new Promise(o => setTimeout(o, 30));
  return { phase: window.__ts.phase, min: window.__sim.minimized }; });
check('geri tusu: dagitimdan menuye doner', r.phase === 'menu' && r.min === 1, r);
r = await ev(async () => { window.__fire('pause'); await new Promise(o => setTimeout(o, 20)); window.__fire('resume'); await new Promise(o => setTimeout(o, 20)); return true; });
check('arka plan / on plan olaylari hatasiz', r);

// magaza
r = await ev(() => window.__sim.configure);
check('RevenueCat genel anahtar ve imza dogrulamasi ile kuruldu', r && r.apiKey === 'goog_SimTestKey123' && r.entitlementVerificationMode === 'INFORMATIONAL', r);
check('daha once alinan urun sessizce geri geldi (cos_gold)', await ev(() => window.STORE.owns('cos_gold')));
r = await ev(() => { document.getElementById('bStore').click(); const L = document.getElementById('sList');
  return { prices: [...L.querySelectorAll('.tag')].map(x => x.textContent), buy: L.querySelectorAll('[data-buy]').length, sample: L.textContent.includes('rnek fiyat'),
    priced: window.STORE.PRODUCTS.filter(p => p.id.startsWith('pack_') || p.id === 'full').length }; });
check('magazada gercek fiyat, ornek fiyat yok', r.prices.some(p => p.includes('TRY 39.99')) && !r.sample, r);
// sahte magaza yalnizca paketlere ve tam surume fiyat verir: dugme sayisi bunlarla ayni olmali (kozmetiklere dugme cikmaz)
check('yalnizca fiyati gelen urunlerde satin al dugmesi', r.priced === 10 && r.buy === r.priced, r);
r = await ev(async () => { window.__sim.cancelNext = true; const x = await window.STORE.buy('pack_efsane'); return { x, own: window.STORE.owns('pack_efsane') }; });
check('iptal edilen satin alma hicbir sey acmaz', r.x.ok === false && r.x.reason === 'cancel' && !r.own, r);
r = await ev(async () => { const x = await window.STORE.buy('pack_efsane'); return { x, own: window.STORE.owns('pack_efsane'), open: window.STORE.packOpen('efsane') }; });
check('satin alma paketi acar', r.x.ok && r.own && r.open, r);
r = await ev(async () => { window.__sim.failVerify = true; const x = await window.STORE.buy('pack_antik'); window.__sim.failVerify = false; return { x, own: window.STORE.owns('pack_antik') }; });
check('imza dogrulamasi basarisizsa (sahte sunucu) paket acilmaz', !r.own, r);
r = await ev(async () => { const x = await window.STORE.restore(); return { x, own: window.STORE.owns('pack_deniz') }; });
check('satin alimlari geri yukle calisir', r.x.ok && r.own, r);
r = await ev(() => JSON.parse(window.__sim.prefs.ts_save_v1).owned);
check('acilan urunler kalici kayda yazildi', r.pack_efsane && r.pack_deniz && r.cos_gold, r);

await browser.close(); server.close();
await rm(OUT, { recursive: true, force: true });
check('sayfa hatasi yok', errs.length === 0, errs.slice(0, 5));
const bad = results.filter(x => !x).length;
console.log(`\n${results.length} kontrol, ${bad} sorun`);
process.exit(bad ? 1 : 0);
