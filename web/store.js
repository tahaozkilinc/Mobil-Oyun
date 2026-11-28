/* PROTOTYPE - NOT FOR PRODUCTION
   Tarih Savaslari - save data, progression and the store layer.

   Model (design/live-ops/ethics-policy.md):
   - Each era starts with free battles; each one opens by winning the one before.
   - The big final battles of an era come in that era's pack. A pack can be bought with money OR
     opened with Honor (Seref) earned by playing (set CONFIG.honorUnlock to 0 to make packs money-only).
   - Cosmetics never change unit stats. Some are Honor-only, some money-only.
   - No premium currency, no loot boxes, no energy timers.

   Payments: the web build has no billing. A native wrapper (Capacitor + RevenueCat, or Google Play
   Billing / StoreKit directly) sets window.TSBilling = {purchase(productId) -> Promise<bool>,
   restore() -> Promise<string[]>}. Store.buy() calls it and grants the product only after the
   store confirms. Prices shown in the game must come from the store at runtime, not from here. */
window.STORE = (() => {
  const KEY = 'ts_save_v1';
  const PRODUCTS = [
    {id:'pack_efsane',  kind:'pack', pack:'efsane',  honor:500, sample:'39,99 TL'},
    {id:'pack_turk',    kind:'pack', pack:'turk',    honor:400, sample:'29,99 TL'},
    {id:'pack_kuzey',   kind:'pack', pack:'kuzey',   honor:500, sample:'34,99 TL'},
    {id:'pack_antik',   kind:'pack', pack:'antik',   honor:300, sample:'24,99 TL'},
    {id:'pack_orta',    kind:'pack', pack:'orta',    honor:400, sample:'29,99 TL'},
    {id:'pack_osmanli', kind:'pack', pack:'osmanli', honor:600, sample:'49,99 TL'},
    {id:'pack_tufek',   kind:'pack', pack:'tufek',   honor:400, sample:'34,99 TL'},
    {id:'pack_deniz',   kind:'pack', pack:'deniz',   honor:500, sample:'39,99 TL'},
    {id:'pack_asya',    kind:'pack', pack:'asya',    honor:500, sample:'39,99 TL'},
    {id:'full',         kind:'bundle', grants:['pack_efsane','pack_turk','pack_kuzey','pack_antik','pack_orta','pack_osmanli','pack_tufek','pack_asya','pack_deniz'], honor:null, sample:'179,99 TL'},
    {id:'cos_gold',     kind:'cosmetic', slot:'gold', honor:null, sample:'19,99 TL'},
    {id:'cos_green',    kind:'cosmetic', slot:'color', color:[0x2f7d3a,0x15401c], honor:100, sample:null},
    {id:'cos_purple',   kind:'cosmetic', slot:'color', color:[0x6b2d8c,0x351347], honor:100, sample:null},
    {id:'cos_black',    kind:'cosmetic', slot:'color', color:[0x2b2b2e,0x101012], honor:150, sample:null}
  ];
  const blank = () => ({v:1, lang:null, honor:0, stars:{}, won:{}, owned:{}, color:null, gold:false, muted:false, ach:{}, xp:0, daily:{}});
  let S = blank();
  try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(blank(), JSON.parse(raw)); } catch (e) {}
  // Mobil uygulamada kayit ayrica cihazin kalici deposuna (Capacitor Preferences) yazilir: iOS tarayici
  // deposunu yer darliginda silebilir. native.js acilista bu kopyayi geri yukler (window.TSPersist).
  const save = () => { S.t = Date.now(); const raw = JSON.stringify(S);
    try { localStorage.setItem(KEY, raw); } catch (e) {}
    try { if (window.TSPersist) window.TSPersist(KEY, raw); } catch (e) {} };
  const test = () => !!(window.CONFIG && CONFIG.testUnlockAll.value);
  const prod = id => PRODUCTS.find(p => p.id === id);
  // Mobil uygulama mi (Capacitor)? Magaza fiyati yalnizca magazadan gelir; ornek fiyat sadece tarayicida gosterilir.
  const native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  function price(id){ try { return window.TSBilling && window.TSBilling.price ? window.TSBilling.price(id) : null; } catch (e) { return null; } }
  function canBuy(id){ const p = prod(id); return !!(p && p.sample) && (!native() || !!price(id)); }

  function owns(id){ return !!S.owned[id]; }
  function packOpen(pack){
    if (!pack || test()) return true;
    return PRODUCTS.some(p => owns(p.id) && (p.pack === pack || (p.grants || []).some(g => prod(g).pack === pack)));
  }
  function grant(id){
    const p = prod(id); if (!p) return;
    S.owned[id] = true; (p.grants || []).forEach(g => S.owned[g] = true); save();
  }
  function spendHonor(id){
    const p = prod(id); if (!p || p.honor == null || owns(id) || S.honor < p.honor) return false;
    if (p.kind === 'pack' && window.CONFIG && !CONFIG.honorUnlock.value) return false;
    S.honor -= p.honor; grant(id); return true;
  }
  async function buy(id){
    if (!window.TSBilling) return {ok:false, reason:'nobilling'};
    try { const ok = await window.TSBilling.purchase(id); if (ok) grant(id); return ok ? {ok:true} : {ok:false, reason:'cancel'}; }
    catch (e) { return {ok:false, reason:'error'}; }
  }
  async function restore(){
    if (!window.TSBilling) return {ok:false, reason:'nobilling'};
    try { (await window.TSBilling.restore()).forEach(grant); return {ok:true}; } catch (e) { return {ok:false, reason:'error'}; }
  }
  // returns {stars, honorGained, first}
  function recordWin(id, survivedRatio){
    const C = window.CONFIG;
    const stars = survivedRatio >= C.star3Survive.value ? 3 : survivedRatio >= C.star2Survive.value ? 2 : 1;
    const first = !S.won[id];
    const gained = C.honorWin.value + C.honorStar.value*stars + (first ? C.honorFirst.value : 0);
    S.won[id] = true; S.stars[id] = Math.max(S.stars[id] || 0, stars); S.honor += gained; save();
    return {stars, honorGained:gained, first};
  }
  function addHonor(n){ S.honor += n; save(); }
  return {PRODUCTS, state:S, save, addHonor, owns, packOpen, grant, spendHonor, buy, restore, recordWin, test, prod, native, price, canBuy};
})();
