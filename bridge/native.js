/* Tarih Savaslari - Capacitor koprusu (mobil uygulama katmani).
   scripts/build-web.mjs bu dosyayi esbuild ile tek parca dist/native.js olarak paketler.
   Gorevleri:
   - Kalici kayit: oyun kaydi cihazin yerel deposunda (Android SharedPreferences, iOS UserDefaults) tutulur.
     Tarayici deposu (localStorage) iOS'ta yer darliginda silinebildigi icin acilista buradan geri yuklenir.
   - Titresim: Haptics eklentisi (iOS'ta navigator.vibrate yok).
   - Android geri tusu, arka plana gecince sesin durmasi, acilis ekraninin kapanmasi.
   - Magaza: RevenueCat (sunucu tarafinda makbuz dogrulamasi + imzali yanit kontrolu).
     Anahtar verilmezse odeme kapali kalir; paketler yine Seref ile acilir.
   Kurallar: ag istegi yok, eval yok, kisisel veri yok. */
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import {
  Purchases, PRODUCT_CATEGORY, PURCHASES_ERROR_CODE, ENTITLEMENT_VERIFICATION_MODE, LOG_LEVEL
} from '@revenuecat/purchases-capacitor';

/* global __TS_RC_IOS__, __TS_RC_ANDROID__, __TS_RELEASE__, __TS_VERSION__ */
const SAVE_KEY = 'ts_save_v1';
const RC_KEYS = { ios: __TS_RC_IOS__, android: __TS_RC_ANDROID__ };
const native = Capacitor.isNativePlatform();
const platform = Capacitor.getPlatform();

// yayin paketinde kayit yazilmaz (esbuild bu govdeyi tamamen siler)
function log(...a){ if (!__TS_RELEASE__) try { console.log('[native]', ...a); } catch (e) {} }

/* ---------- kayit ---------- */
function parseSave(raw){
  if (!raw || raw.length > 1000000) return null;
  try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) && o.v === 1 ? o : null; }
  catch (e) { return null; }
}
async function restoreSave(){
  let local = null;
  try { local = localStorage.getItem(SAVE_KEY); } catch (e) {}
  const { value } = await Preferences.get({ key: SAVE_KEY });
  const a = parseSave(value), b = parseSave(local);
  // ikisi de varsa en son yazilani (t alani) sec
  if (a && (!b || (a.t || 0) >= (b.t || 0))){
    if (value !== local) try { localStorage.setItem(SAVE_KEY, value); } catch (e) {}
  } else if (b){
    await Preferences.set({ key: SAVE_KEY, value: local });
  }
}
function persist(key, raw){
  if (key !== SAVE_KEY || typeof raw !== 'string') return;
  Preferences.set({ key, value: raw }).catch(e => log('kayit yazilamadi', e));
}

/* ---------- titresim ---------- */
let lastBuzz = 0;
function buzz(ms){
  const now = Date.now(); if (now - lastBuzz < 45) return; lastBuzz = now;
  const total = Array.isArray(ms) ? ms.filter((x, i) => i % 2 === 0).reduce((s, x) => s + (+x || 0), 0) : (+ms || 0);
  if (total <= 0) return;
  const p = platform === 'ios'
    ? Haptics.impact({ style: total >= 100 ? ImpactStyle.Heavy : total >= 40 ? ImpactStyle.Medium : ImpactStyle.Light })
    : Haptics.vibrate({ duration: Math.max(10, Math.min(400, total)) });
  p.catch(() => {});
}

/* ---------- acilis ekrani ---------- */
let splashDone = false;
function hideSplash(){
  if (splashDone || !native) return; splashDone = true;
  SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});
}

/* ---------- magaza (RevenueCat) ---------- */
const ownedIds = ci => {
  if (!ci) return [];
  // imzali yanit dogrulanamadiysa (ornegin araya giren sahte sunucu) hicbir seyi acma
  if (ci.entitlements && ci.entitlements.verification === 'FAILED') return [];
  return Array.isArray(ci.allPurchasedProductIdentifiers) ? ci.allPurchasedProductIdentifiers : [];
};
async function setupBilling(){
  const apiKey = RC_KEYS[platform];
  const ST = window.STORE;
  if (!native || !apiKey || !ST) { log('odeme kapali (anahtar yok)'); return; }
  await Purchases.setLogLevel({ level: __TS_RELEASE__ ? LOG_LEVEL.ERROR : LOG_LEVEL.DEBUG });
  await Purchases.configure({ apiKey, entitlementVerificationMode: ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL });
  const ids = ST.PRODUCTS.filter(p => p.sample).map(p => p.id);
  const known = id => ids.includes(id);
  const byId = {}, prices = {};
  const { products } = await Purchases.getProducts({ productIdentifiers: ids, type: PRODUCT_CATEGORY.NON_SUBSCRIPTION });
  for (const p of products || []) if (known(p.identifier)){ byId[p.identifier] = p; prices[p.identifier] = p.priceString; }
  let busy = false;
  window.TSBilling = {
    price: id => prices[id] || null,
    async purchase(id){
      const product = byId[id];
      if (!product || busy) return false;
      busy = true;
      try {
        const r = await Purchases.purchaseStoreProduct({ product });
        return ownedIds(r.customerInfo).includes(id);
      } catch (e) {
        const code = e && e.code;
        if (code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR || (e && e.userCancelled)) return false;
        if (code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return false; // ebeveyn onayi bekleniyor
        if (code === PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR){
          const { customerInfo } = await Purchases.restorePurchases();
          return ownedIds(customerInfo).includes(id);
        }
        throw e;
      } finally { busy = false; }
    },
    async restore(){
      const { customerInfo } = await Purchases.restorePurchases();
      return ownedIds(customerInfo).filter(known);
    }
  };
  // daha once alinmis urunleri sessizce ac (yeni cihaz, yeniden kurulum)
  const { customerInfo } = await Purchases.getCustomerInfo();
  ownedIds(customerInfo).filter(known).forEach(id => { if (!ST.owns(id)) ST.grant(id); });
  Purchases.addCustomerInfoUpdateListener(ci => {
    ownedIds(ci).filter(known).forEach(id => { if (!ST.owns(id)) ST.grant(id); });
    if (window.TSGame) window.TSGame.refresh();
  }).catch(() => {});
  if (window.TSGame) window.TSGame.refresh();
}

/* ---------- uygulama yasam dongusu ---------- */
function setupApp(){
  App.addListener('backButton', () => {
    const g = window.TSGame;
    if (!(g && g.back())) App.minimizeApp().catch(() => {});
  });
  App.addListener('pause', () => { if (window.TSGame) window.TSGame.pause(); });
  App.addListener('resume', () => { if (window.TSGame) window.TSGame.resume(); });
}

// game.js yuklenip ilk kare cizildikten sonra boot.js cagirir
function started(){
  requestAnimationFrame(() => requestAnimationFrame(hideSplash));
  setTimeout(hideSplash, 4000);
  setupBilling().catch(e => log('odeme kurulamadi', e && e.message));
}

window.TSNative = Object.freeze({ platform, native, version: __TS_VERSION__, buzz, hideSplash, started });
if (native){
  window.TSPersist = persist;
  window.TSNativeReady = restoreSave().catch(e => log('kayit geri yuklenemedi', e));
  setupApp();
}
