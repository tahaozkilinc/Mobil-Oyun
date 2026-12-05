#!/usr/bin/env node
/* Tarih Savaslari - gizlilik politikasi web sayfasi (docs/privacy.html).
   Metin oyundaki ile ayni kaynaktan gelir (web/strings.js: privacy.body), boylece ikisi hic ayrismaz.
   Magazalarin istedigi adres icin: GitHub > Settings > Pages > Branch: main, klasor /docs
   -> https://<kullanici>.github.io/<repo>/privacy.html
   Kullanim: npm run privacy:page */
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} };
vm.runInNewContext(await readFile(join(ROOT, 'web', 'strings.js'), 'utf8'), ctx);
const S = ctx.window.STRINGS;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const section = (lang) => `<section lang="${lang}" id="${lang}">
<h2>${esc(S[lang]['privacy.title'])}</h2>
${S[lang]['privacy.body'].split('\n\n').map(p => `<p>${esc(p)}</p>`).join('\n')}
</section>`;
const html = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>Tarih Savaşları - Gizlilik / Privacy</title>
<style>
:root{color-scheme:light dark}
body{margin:0;font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#faf7f0;color:#222}
main{max-width:720px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:26px;margin:0 0 4px;color:#7a4e12}h2{font-size:20px;margin:32px 0 8px;color:#7a4e12}
nav a{color:#7a4e12;margin-right:16px}
@media (prefers-color-scheme:dark){body{background:#1b1510;color:#f4ead6}h1,h2,nav a{color:#e8b84a}}
</style>
</head>
<body>
<main>
<h1>Tarih Savaşları</h1>
<nav><a href="#tr">Türkçe</a><a href="#en">English</a></nav>
${section('tr')}
${section('en')}
</main>
</body>
</html>
`;
await writeFile(join(ROOT, 'docs', 'privacy.html'), html);
console.log('docs/privacy.html yazildi');
