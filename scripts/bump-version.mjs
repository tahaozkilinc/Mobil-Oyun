#!/usr/bin/env node
/* Tarih Savaslari - surum artirma (Android ve iOS birlikte).
   Kullanim: npm run version:bump -- 1.0.1     (yeni surum adi; derleme numarasi her zaman 1 artar)
             npm run version:bump              (yalnizca derleme numarasini artirir)
   Magazalar ayni derleme numarasini iki kez kabul etmez: her yuklemeden once calistir. */
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const name = process.argv[2];
if (name && !/^\d+\.\d+\.\d+$/.test(name)) { console.error('Surum adi 1.2.3 biciminde olmali'); process.exit(1); }

const pkgPath = join(ROOT, 'package.json');
const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
if (name) pkg.version = name;
pkg.tsApp.versionCode = (pkg.tsApp.versionCode || 0) + 1;
await writeFile(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

// iOS: MARKETING_VERSION ve CURRENT_PROJECT_VERSION (Android build.gradle bunlari package.json'dan okur)
const pbx = join(ROOT, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
let s = await readFile(pbx, 'utf8');
s = s.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${pkg.version};`)
     .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${pkg.tsApp.versionCode};`);
await writeFile(pbx, s);
console.log(`surum ${pkg.version}, derleme ${pkg.tsApp.versionCode} (Android versionCode / iOS build)`);
