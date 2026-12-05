#!/usr/bin/env node
/* Tarih Savaslari - yayin oncesi guvenlik denetimi (dist/, Capacitor, Android ve iOS ayarlari).
   Kullanim: npm run build && npm run verify
   Her kontrol GECTI/KALDI yazar; biri bile kalirsa cikis kodu 1 olur (CI derlemeyi durdurur). */
import { readFile, readdir, access } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => readFile(join(ROOT, p), 'utf8');
const exists = async p => { try { await access(join(ROOT, p)); return true; } catch (e) { return false; } };
const results = [];
const check = (name, ok, info = '') => results.push({ name, ok: !!ok, info });

// ---------- web paketi ----------
if (!(await exists('dist/index.html'))) { console.error('dist/ yok: once "npm run build" calistir'); process.exit(1); }
const html = await rd('dist/index.html');
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
const dir = k => (csp.split(';').map(s => s.trim()).find(s => s.startsWith(k + ' ')) || '');
check('CSP var', !!csp);
check("CSP script-src yalnizca 'self'", dir('script-src') === "script-src 'self'", dir('script-src'));
check("CSP default-src 'self'", dir('default-src') === "default-src 'self'");
check("CSP object-src 'none' ve base-uri 'none'", dir('object-src') === "object-src 'none'" && dir('base-uri') === "base-uri 'none'");
check('CSP uzak kaynak yok', !/https?:|wss?:|\*/.test(csp), csp.match(/https?:[^\s;]*/g));
check('satir ici script yok', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html));
check('satir ici olay isleyici yok (onclick= vb.)', !/\son[a-z]+\s*=/i.test(html));
check('index.html dis baglanti yok', !/(src|href)\s*=\s*"(https?:)?\/\//i.test(html));
const config = await rd('dist/config.js');
check('testUnlockAll = 0 (premium kilitli)', /testUnlockAll:\{value:0/.test(config));
const files = [];
async function walk(d){ for (const e of await readdir(join(ROOT, d), { withFileTypes: true })){ const p = join(d, e.name); if (e.isDirectory()) await walk(p); else files.push(p); } }
await walk('dist');
check('kaynak haritasi (.map) yok', !files.some(f => f.endsWith('.map')));
check('yalnizca beklenen dosya turleri', files.every(f => ['.html', '.js', '.css', '.woff2', '.txt'].includes(extname(f))), files.filter(f => !['.html', '.js', '.css', '.woff2', '.txt'].includes(extname(f))));
for (const f of files.filter(f => f.endsWith('.js') && !f.endsWith('three.min.js'))){
  const js = await rd(f);
  check(`${f}: eval / new Function yok`, !/\beval\(|new Function\(/.test(js));
}
const nat = await rd('dist/native.js');
check('RevenueCat gizli anahtari (sk_) yok', !/["']sk_[A-Za-z0-9]{10,}/.test(nat));
check('kopru yayin modunda (hata ayiklama kayitlari yok)', !nat.includes('[native]'));

// ---------- Capacitor ----------
const cap = JSON.parse(await rd('capacitor.config.json'));
check('server.url yok (canli yenileme adresi yayina girmez)', !cap.server || !cap.server.url);
check('server.cleartext kapali', cap.server && cap.server.cleartext === false);
check('allowNavigation bos', !cap.server || !(cap.server.allowNavigation || []).length);
check('Android allowMixedContent kapali', cap.android && cap.android.allowMixedContent === false);
check('webContentsDebuggingEnabled yayinda acik degil', !(cap.android && cap.android.webContentsDebuggingEnabled) && !(cap.ios && cap.ios.webContentsDebuggingEnabled));
check('androidScheme https', cap.server && cap.server.androidScheme === 'https');
check('CapacitorHttp kapali', cap.plugins && cap.plugins.CapacitorHttp && cap.plugins.CapacitorHttp.enabled === false);

// ---------- Android ----------
const man = await rd('android/app/src/main/AndroidManifest.xml');
check('Android: usesCleartextTraffic=false', /android:usesCleartextTraffic="false"/.test(man));
check('Android: networkSecurityConfig', /android:networkSecurityConfig="@xml\/network_security_config"/.test(man));
check('Android: debuggable elle acilmamis', !/android:debuggable="true"/.test(man));
check('Android: yedekleme kurallari', /fullBackupContent="@xml\/backup_rules"/.test(man) && /dataExtractionRules="@xml\/data_extraction_rules"/.test(man));
check('Android: AD_ID izni kaldiriliyor', /gms\.permission\.AD_ID" tools:node="remove"/.test(man));
check('Android: FileProvider yok', !/<provider[\s\S]*?FileProvider/.test(man));
check('Android: tek disa acik bilesen', (man.match(/android:exported="true"/g) || []).length === 1);
const perms = (man.match(/<uses-permission android:name="([^"]+)"(?! tools:node="remove")/g) || []);
check('Android: izinler yalnizca INTERNET', perms.length === 1 && /INTERNET/.test(perms[0]), perms);
const nsc = await rd('android/app/src/main/res/xml/network_security_config.xml');
check('Android: http kapali, yalnizca sistem sertifikalari', /cleartextTrafficPermitted="false"/.test(nsc) && !/src="user"/.test(nsc));
const gradle = await rd('android/app/build.gradle');
const types = (gradle.match(/buildTypes \{[\s\S]*?\n {4}\}/) || [''])[0];
const rel = (types.match(/release \{[\s\S]*?\n {8}\}/) || [''])[0];
check('Android: yayinda R8 kucultme acik', /minifyEnabled true/.test(rel) && /shrinkResources true/.test(rel));
check('Android: yayinda debuggable false', /debuggable false/.test(rel));
check('Android: imza bilgisi kodda degil', !/storePassword\s+["']/.test(gradle) && !/keyPassword\s+["']/.test(gradle));

// ---------- iOS ----------
const plist = await rd('ios/App/App/Info.plist');
check('iOS: NSAllowsArbitraryLoads yok (ATS acik)', !/NSAllowsArbitraryLoads<\/key>\s*<true\/>/.test(plist));
check('iOS: sifreleme beyani (ITSAppUsesNonExemptEncryption)', /ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist));
check('iOS: dosya paylasimi kapali', /UIFileSharingEnabled<\/key>\s*<false\/>/.test(plist));
check('iOS: PrivacyInfo.xcprivacy projede', (await exists('ios/App/App/PrivacyInfo.xcprivacy')) && /PrivacyInfo\.xcprivacy in Resources/.test(await rd('ios/App/App.xcodeproj/project.pbxproj')));
check('iOS: izleme yok (NSPrivacyTracking=false)', /NSPrivacyTracking<\/key>\s*<false\/>/.test(await rd('ios/App/App/PrivacyInfo.xcprivacy')));

// ---------- gizlilik sayfasi oyundaki metinle ayni mi ----------
{
  const vm = await import('node:vm'); const ctx = { window: {} };
  vm.runInNewContext(await rd('web/strings.js'), ctx);
  const page = (await exists('docs/privacy.html')) ? await rd('docs/privacy.html') : '';
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const paras = ['tr', 'en'].flatMap(l => ctx.window.STRINGS[l]['privacy.body'].split('\n\n'));
  check('docs/privacy.html oyundaki gizlilik metniyle ayni (npm run privacy:page)', paras.every(x => page.includes('<p>' + esc(x) + '</p>')));
}

// ---------- depo ----------
let tracked = [];
try { tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n'); } catch (e) {}
const secrets = tracked.filter(f => /\.(jks|keystore|p12|p8|mobileprovision)$|keystore\.properties$|(^|\/)\.env/.test(f));
check('repoda imza anahtari / sifre dosyasi yok', secrets.length === 0, secrets);

// ---------- rapor ----------
let bad = 0;
for (const r of results){ if (!r.ok) bad++; console.log(`${r.ok ? 'GECTI' : 'KALDI'}  ${r.name}${!r.ok && r.info ? '  -> ' + JSON.stringify(r.info) : ''}`); }
console.log(`\n${results.length} kontrol, ${bad} sorun`);
process.exit(bad ? 1 : 0);
