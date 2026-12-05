# Tarih Savaşları

Tarihin ve efsanelerin büyük savaşlarını telefonda yeniden kur: ordunu yerleştir, savaşı başlat,
istersen bir askeri ya da komutanı kendin yönet. 45 savaş, 9 çağ, Türkçe ve İngilizce.

- Oyun: `web/` (JavaScript + three.js), mobil paket: Capacitor 8 (Android + iOS)
- Asker, at ve fil modelleri Blender'da üretilir: `npm run models` (`tools/blender/models.py`, Python bpy gerekir)
- Ayrıntılı rehber (kurulum, güvenlik, mağaza yayını): `docs/Tarih_Savaslari_Mobil_Yayin_Rehberi.pdf`

## Hızlı başlangıç

    npm ci
    npm run dev        # tarayıcıda dene: http://127.0.0.1:8000
    npm test           # bütün testler ve güvenlik denetimi
    npm run android    # Android Studio ile aç (Android SDK gerekir)
    npm run ios        # Xcode ile aç (Mac gerekir)

Her push'ta GitHub Actions Android test APK'sı ve Google Play paketi (AAB) üretir:
Actions > "Mobil derleme" > Artifacts.

Tüm hakları saklıdır.
