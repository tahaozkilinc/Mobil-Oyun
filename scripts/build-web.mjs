#!/usr/bin/env node
/* Tarih Savaslari - web paketini dist/ klasorune hazirlar (Capacitor webDir).
   Kullanim:
     node scripts/build-web.mjs            gelistirme paketi (config.js oldugu gibi, test modu acik kalabilir)
     node scripts/build-web.mjs --release  magaza paketi: testUnlockAll=0, kod kucultulur, kontroller sert
   Ortam degiskenleri (istege bagli):
     TS_RC_IOS_KEY, TS_RC_ANDROID_KEY   RevenueCat genel SDK anahtarlari (gizli degildir; bos ise odeme kapali)
   Yalnizca izin listesindeki dosyalar kopyalanir: belgeler, araclar ve kaynak haritalari pakete girmez. */
import { build, transform } from 'esbuild';
import { readFile, writeFile, mkdir, rm, copyFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve, parse } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'web');
// --out KLASOR: testler icin baska bir klasore uretir (varsayilan dist/)
const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? resolve(process.argv[outArg + 1] || 'dist') : join(ROOT, 'dist');
if ([ROOT, SRC, parse(OUT).root].includes(OUT) || ROOT.startsWith(OUT + '/')) { console.error('HATA: gecersiz --out klasoru'); process.exit(1); }
const RELEASE = process.argv.includes('--release');
const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));

// tarayici hedefi: Android WebView 89+ ve iOS 15+ (Capacitor 8 alt siniri)
const TARGET = ['es2020', 'chrome89', 'safari15'];
const SCRIPTS = ['boot.js', 'config.js', 'data.js', 'strings.js', 'models.js', 'store.js', 'game.js'];
const COPY = ['vendor/three.min.js'];

function fail(msg){ console.error('HATA: ' + msg); process.exit(1); }

await rm(OUT, { recursive: true, force: true });
await mkdir(join(OUT, 'vendor'), { recursive: true });
await mkdir(join(OUT, 'fonts'), { recursive: true });

// 1) oyun betikleri
for (const f of SCRIPTS){
  let code = await readFile(join(SRC, f), 'utf8');
  if (f === 'config.js' && RELEASE){
    const before = code;
    code = code.replace(/(testUnlockAll:\s*\{value:\s*)1/, '$10');
    if (!/testUnlockAll:\s*\{value:\s*0/.test(code)) fail('config.js icinde testUnlockAll bulunamadi');
    if (before !== code) console.log('  yayin: testUnlockAll 1 -> 0 (premium savaslar kilitli)');
  }
  if (/\beval\s*\(|new\s+Function\s*\(/.test(code)) fail(f + ' eval/new Function iceriyor');
  const r = await transform(code, {
    loader: 'js', target: TARGET, charset: 'utf8', legalComments: 'none',
    minify: RELEASE, minifyWhitespace: RELEASE, minifySyntax: RELEASE, minifyIdentifiers: RELEASE
  });
  await writeFile(join(OUT, f), r.code);
}

// 2) Capacitor koprusu (tek dosya, IIFE)
await build({
  entryPoints: [join(ROOT, 'bridge', 'native.js')],
  outfile: join(OUT, 'native.js'),
  bundle: true, format: 'iife', platform: 'browser', target: TARGET, charset: 'utf8',
  minify: RELEASE, legalComments: 'none', sourcemap: false, logLevel: 'warning',
  define: {
    __TS_RC_IOS__: JSON.stringify(process.env.TS_RC_IOS_KEY || ''),
    __TS_RC_ANDROID__: JSON.stringify(process.env.TS_RC_ANDROID_KEY || ''),
    __TS_RELEASE__: JSON.stringify(RELEASE),
    __TS_VERSION__: JSON.stringify(pkg.version)
  }
});
for (const [k, v] of [['TS_RC_IOS_KEY', /^appl_[A-Za-z0-9]+$/], ['TS_RC_ANDROID_KEY', /^goog_[A-Za-z0-9]+$/]]){
  const val = process.env[k];
  if (val && !v.test(val)) fail(k + ' bir RevenueCat genel SDK anahtari gibi gorunmuyor (appl_ / goog_ ile baslamali). Gizli anahtar (sk_) uygulamaya KONMAZ.');
}

// 3) kutuphane ve yazi tipleri (oldugu gibi; three.js MIT lisans basligi korunur)
for (const f of COPY) await copyFile(join(SRC, f), join(OUT, f));
for (const f of await readdir(join(SRC, 'fonts'))) await copyFile(join(SRC, 'fonts', f), join(OUT, 'fonts', f));

// 4) index.html: koprunun yuklenmesi boot.js'den once
let html = await readFile(join(SRC, 'index.html'), 'utf8');
if (!html.includes('<script src="boot.js"></script>')) fail('index.html icinde boot.js etiketi yok');
html = html.replace('<script src="boot.js"></script>', '<script src="native.js"></script>\n<script src="boot.js"></script>');
if (RELEASE) html = html.replace(/<!--[\s\S]*?-->\n?/g, '');
await writeFile(join(OUT, 'index.html'), html);

// 5) paket ozeti
async function walk(d){ let n = 0, out = []; for (const e of await readdir(d, { withFileTypes: true })){
  const p = join(d, e.name); if (e.isDirectory()){ const r = await walk(p); out = out.concat(r); } else out.push([relative(OUT, p), (await stat(p)).size]); } return out; }
const files = await walk(OUT);
const total = files.reduce((s, [, n]) => s + n, 0);
console.log(`dist/ hazir (${RELEASE ? 'YAYIN' : 'gelistirme'}), ${files.length} dosya, ${(total / 1024).toFixed(0)} KB, surum ${pkg.version}`);
