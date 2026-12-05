# Tarih Savaslari - mobil oyun (Capacitor 8: Android + iOS)

Ise baslamadan once oku: @docs/HANDOFF.md

## Kisa ozet
- Oyun: `web/` (JavaScript + three.js r128, derleme adimi yok). Mobil kopru: `bridge/native.js`.
- Birlik govdeleri (insan, at, fil): `tools/blender/models.py` -> `web/models.js` (`npm run models`, bpy gerekir). models.js elle duzenlenmez.
- Paket: `npm run build` -> `dist/` (yayin: testUnlockAll=0, kucultulmus). `npx cap sync` dist'i android/ ve ios/'a kopyalar.
- Test: `npm test` (denge, guvenlik denetimi, 45 savas duman testi, kopru testi). CI: `.github/workflows/mobil.yml`.

## Kurallar
- Cikti dosyalarinda yabanci karakter yok (emoji, kutu cizim, Kiril vb.). Turkce harfler serbest; kod yorumlari ASCII Turkce.
- Her yeni metin `web/strings.js` icinde tr ve en olarak eklenir.
- Guvenlik: index.html'de satir ici script ve onclick= yok (CSP), dis adres yok, eval yok.
  Imza anahtari / sifre / RevenueCat gizli anahtari (sk_) repoya girmez; yalnizca GitHub Secrets.
- android/ ve ios/ icindeki guvenlik ayarlarini degistirince `npm run verify` calistir.
- Gizlilik metni degisirse `npm run privacy:page` (docs/privacy.html magaza adresi icin).
- Magaza etigi: design/ethics-policy.md (ganimet kutusu, enerji zamanlayicisi, FOMO yok).
