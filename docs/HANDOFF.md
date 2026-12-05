# Tarih Savaslari - Claude Code devir notu

Bu dosya, oyunun claude.ai sohbetinde yapilan gelistirmesini Claude Code'a devretmek icin yazildi.
Claude Code: once bu dosyayi, sonra `brief.md` ve `design/live-ops/ethics-policy.md` dosyalarini oku.

## 1. Oyun nedir

Telefon icin (once dikey ekran) 3D tarihi ve mitolojik savas simulasyonu. Oyuncu ordusunu dizer,
savasi baslatir; istedigi askeri ya da komutani joystick ile kendisi yonetebilir (POV).
TR/EN iki dil. Her milletin bayragi, kiyafeti, ten rengi, muzigi ve komutani var.

- 9 cag + serbest mod, toplam 45 savas (`*` = premium, cag paketiyle acilir).
  Mitolojik caglar kulture gore ayrilir (Yunan, Turk, Kuzey); sonra tarih caglari:
  - efsane (Yunan Efsaneleri): kentaur truva thebai gigant*
  - turk (Turk Destanlari): oguz tepegoz manas*
  - kuzey (Kuzey Efsaneleri): vanir beowulf ragnarok*
  - antik: kades termopylai gavgamela kanna* zama*
  - orta: stamford hastings malazgirt miryokefalon hittin* azincourt* bosworth*
  - osmanli: kosova nigbolu ankara istanbul* caldiran* mohac*
  - tufek: naseby viyana austerlitz waterloo*
  - asya: talas hydaspes aynicalut kizilkaya* panipat* sekigahara* myeongnyang*
  - deniz: salamis preveze inebahti* armada* trafalgar*
  - serbest (sandbox)
- Her cagin ilk savaslari ucretsiz; buyuk ve son savaslar cag paketinde. Paketler parayla
  ya da oynayarak kazanilan Seref puaniyla acilir. Kozmetikler guc vermez.
  Ganimet kutusu yok, enerji zamanlayicisi yok, FOMO yok (bkz. ethics-policy.md).

## 2. Calistirma

Oyun kaynagi `web/` klasorunde. Derleme `dist/` klasorunu uretir (Capacitor bunu telefona koyar).

    npm ci                      # bagimliliklar (package-lock.json'a gore)
    npm run dev                 # gelistirme paketi + http://127.0.0.1:8000
    npm test                    # denge + yayin paketi + guvenlik denetimi + duman + kopru testleri

Three.js r128 `web/vendor/three.min.js` icinde yerel; yazi tipleri `web/fonts/` icinde yerel. Internet gerekmez.
Test modu: `web/config.js` icinde `testUnlockAll: 1` butun premium savaslari acar. `npm run build`
(yayin paketi) bu degeri otomatik 0 yapar ve `npm run verify` 0 oldugunu denetler.

## 3. Dosyalar

| Yer | Icerik |
|---|---|
| web/index.html | Butun arayuz ve CSS. Content-Security-Policy burada: satir ici script YASAK |
| web/boot.js | Acilis yukleyicisi: kopruyu bekler, sonra store.js ve game.js'i yukler |
| web/config.js | Ayar degerleri `{value,min,max,step}` |
| web/data.js | `window.DATA = {UNITS, FACTIONS, ERAS, BATTLES}`. Metin yok, sadece veri |
| web/strings.js | `window.STRINGS = {tr, en}`. Iki dil anahtar sayisi esit tutulmali (gizlilik metni dahil) |
| web/models.js | Blender'da uretilen birlik govdeleri `window.MODELS` (uc kalite: H/M/L). Elle duzenlenmez, `npm run models` uretir |
| web/store.js | Kayit (localStorage + mobilde Preferences kopyasi), Seref, urunler, satin alma katmani |
| web/game.js | Oyunun tamami (asagida). Mobil kancalar: `window.TSGame = {back, pause, resume, refresh}` |
| web/fonts/ | Cinzel ve Inter (SIL OFL), Turkce harfler dahil |
| bridge/native.js | Capacitor koprusu: kalici kayit, titresim, geri tusu, arka plan, RevenueCat magaza |
| scripts/ | build-web.mjs, verify-release.mjs, serve.mjs, make-icons.mjs, make-privacy-page.mjs, bump-version.mjs |
| tools/ | balance.js, smoke.mjs, native-sim.mjs, store-shots.mjs, armies.json |
| tools/blender/models.py | Insan, at, fil govdelerini Blender metaball + Decimate ile kurar, web/models.js yazar |
| android/, ios/ | Capacitor 8 yerel projeleri (guvenlik ayarlari elle sertlestirildi, bkz. rehber PDF) |
| assets/ | Simge ve acilis ekrani kaynaklari (kodla cizilir: npm run assets) |
| .github/workflows/mobil.yml | Her push'ta test + Android APK/AAB + iOS derlemesi |
| docs/Tarih_Savaslari_Mobil_Yayin_Rehberi.pdf | Kurulum, guvenlik, magaza yayini rehberi |

## 4. game.js mimarisi

- **SIM bolumu** (`/*SIM*/` ... `/*END*/`, dosyanin basi): saf 2D simulasyon, DOM ve three.js'e bagli degil.
  `setup, spawn, step, hit, die, attack, playerAttack`, moral/bozgun, arkadan saldiri, kalkan,
  kazik ve tabur arabasi, surlar, gemiler (batma, carpma, ates gemisi), takviye dalgalari,
  emirler (bekle/hucum/bana gel), oyuncu kontrolu (`u.ctl`, `S.input`), sancaktarlar (`s.bearer`,
  komutani bagimsiz izler). Gorsel efektler `call('hit'|'die'|...)` ile `S.fx` uzerinden tetiklenir.
  `tools/balance.js` bu bolumu dogrudan Node'da calistirir; bu yuzden SIM icine DOM kodu koyma.
- **Arazi**: `H(x,z)` yukseklik fonksiyonu; savas `env.terrain` ozelliklerinden olusur
  (hill, island, ridge, riverX, riverZ, sea, seaX). Su duzlemi y=-0.35.
- **Modeller**: `rig()` her birlik turunu primitiflerden kurar. `human()` (donem kiyafeti `dress`,
  milli ten `SKINS/SKG`, organik govde `ORG` lathe geometrileri, eklemli uzuvlar `armParts/legParts`,
  gercek bacak orani `LEGX/LEGK`), `horse()`, `elephant()`, `shipRig()` (dumen carki/yeke pivotu),
  `hat()` (milli baslik), `stdPole()` (tug/kartal).
- **Anatomi (Kasim 2026 guncellemesi)**: `ORG.torso` (genis omuz, ince bel, egimli trapez), `uarm/farm`
  (deltoid, pazi, on kol), `thigh/calf` (baldir kasi arkada), `foot` (duz taban), `hand`, `hair` (kafatasini
  saran sac), `helm` (konik/kubbe migfer), `wrap` (sarik katlari, kemer, kusak). Yuz: golgeli goz cukuru,
  kemerli burun, cene, kulak; sakal/biyik yumusak kitle. Kalkanlar `shield()`: kite, heater, scutum, yuvarlak
  (kubbeli, kenarli, umbolu), kolda one-sola donuk. At: tek parca govde `hbarrel`, kasli bacak `hleg`, tirnak
  `hoof`, uzun yuz, ince yele, dokulen kuyruk. Orta kalitede ayni bicimlerin seyrek kopyalari (`MED`, `SEGK=.6`),
  dusuk kalitede kutu + kucuk yuz ayrintilari cizilmez.
- **Blender govdeleri (Aralik 2026, telefon icin)**: `tools/blender/models.py` bas (goz cukuru, elmacik, burun,
  kulak, dudak, boyun tek parca), gozler, kaslar, sac, sakal, biyik, govde, harmani, kol, el, but, baldir, cizme;
  at govdesi (bas, boyun, kulak tek parca), kentaur govdesi, yele, kuyruk, yular, on/arka bacak, toynak; fil govdesi,
  bacagi ve sirt ortusunu metaball'la kurar. Her parca uc kaliteye inilir (H/M/L, Decimate ayrintiya ucgen
  birakir), ortam golgesi isin izleyerek kose rengine yazilir, golgeleme yogun agdan aktarilan normallerle
  yumusak kalir. Kose rengi parca rengiyle carpilir (`geo.userData.tint`), bu yuzden tek model butun milletlere
  uyar. game.js'te cozucu `MD`, parcalar `GB` (statik) ve `GE.torso/uarm/farm/thigh/calf` (eski olcekle ayni
  normalize edilmis). Orta kalite `MED`, dusuk kalite `LOWM` ile ayni parcanin seyrek kopyasina gecer. Yeni
  govde eskisinden az ucgenlidir; cizim cagrisi sayisi degismez. models.js yoksa eski kod modelleri calisir.
  Kalkan, silah, baslik, kiyafet katlari ve gemiler hala game.js'teki kod modelleridir.
- **Isik**: ACES ton esleme (`toneMappingExposure` 1.08); yuksek kalitede gercek gunes golgesi (`applyShadows`,
  golge kutusu kameranin baktigi alani izler: `followSun`). Ayak altinda yumusak temas golgesi + ince takim halkasi.
  Ucgen olcumu (Istanbul, 229 birlik, Blender govdeleriyle): yuksek ~790 bin, orta ~510 bin, dusuk ~280 bin
  (eski kod modelleriyle 840 / 582 / 337 bin; cizim cagrisi her ikisinde 116).
- **Cizim**: `template()` her tur+takim+varyant icin parcalari hareketli pivotlara gore birlestirir
  (`bake`, vertex rengi + ortam golgesi) ve her parca icin bir `InstancedMesh` olusturur.
  `drawUnits()` her karede matrisleri CPU'da hesaplar (yurume, kol sallama, beden egilmesi,
  dortnal, dumen donusu, gemi yalpasi). Az cizim cagrisi bu tasarimin temelidir: yeni parca
  eklemek istersen pivot (yeni InstancedMesh) yerine statik parcaya ekle.
- **Malzemeler**: `UMAT` (birlikler, Phong + kenar isigi + doku shaderi), `DMAT` (cevre, sadece
  yuksek kalite), `VMAT` (Lambert, dusuk kalite), `GRASSMAT` (ruzgarli cim), bayrak dalga shaderi `flagMat`.
- **Cevre**: `buildDecor()` agaclar, daglar, simge yapilar (`marks`: kaleler, sehirler, kayaliklar),
  mazgalli `castle()`, `house()`, karargahlar, ruzgarli cim ve cicekler (InstancedMesh).
- **Kalite**: `QL` 1-3; ortalama 33 fps altinda otomatik dusurur. Dusuk kalitede yuvarlak parcalar
  kutuya doner (`LOWG`). iPhone'da (`IOS`) orta kaliteyle ve en fazla 1.5 piksel yogunluguyla baslar;
  WebGL baglami kaybolursa en dusuk kaliteyle kendini yeniden yukler.
- **Ses**: WebAudio ile sentez (dosya yok). `spot(x,z)` her sesi kameraya gore sag/sol ve uzakliga gore
  kisar/bogar; uretilmis acik alan yankisi (`impulse`) ve kompresor. Silahlar `snd.clash` (metal: uyumsuz
  kismi sesler; `wood` kalkan), `hit`, `bow`, `arrowHit`, `gun`, `fire`, `boom`, `splash`, `hoof`, `neigh`.
  Insan sesi `voice()`: girtlak dalgasi (`glottal`, harmonikler 1/n^p; testere/bozucu YOK, yoksa robot gibi
  vizildar) + nefes, art arda 4 formant tepe filtresi (unluler `VOW`), gurultuden perde (jitter) ve genlik
  (shimmer) titremesi, askere gore ses yolu uzunlugu. `snd.grunt/pain/death/yell`, `snd.cry(takim, n)` koro.
  `ambient()`: surekli gurultu dongusu YOK (hisirti yapiyordu); uzaktaki dovuslerden ara sira bogulmus
  bagiris/kilic, dortnal, denizde aralikli dalga. Butce: `sb` (efekt), `vb` (ses, saniyede ~4.5).
  Milli bandolar `MUS`: her 36 saniyenin 13 saniyesinde calar (bandonun yanindaysan hep), yankili, yumusak.
- **POV**: `placeCam` omuz ustu kamera (piyade, atli, fil, gemide yuksek takip), kare hizindan bagimsiz
  yumusatma, araziye girmez. Yonetirken (`body.ctl`) alt panel tek satira iner. Komutan yonetilirken
  sancaktarlar kanatlara acilir (SIM, yalnizca `c.ctl` iken).
- **Deniz**: `hullGeo()` kesitlerden orulmus govde (sivri pruva, kic aynasi, sheer, tumblehome), kose
  renkleriyle boya (`hullFor`: su alti, hat gemisinde sari top bantlari, tahta siralari; `bake` geometrinin
  kendi `color` ozelligini kullanir). `sailGeo()` sismis kare ve latin yelken. Su: `water` malzemesinde
  dalga egimi + gunes parlamasi + gokyuzu yansimasi (`WSKY`, `FLAGT`). Borda dumani, isabette kiymik,
  hasarli gemide duman ve alev, batarken kopuk.
- **Oynanis**: POV kamerasi (gemide dumen basindan bakis), can/moral gostergesi, darbe sarsintisi,
  vurus aninda kisa donma, cift/uclu oldurme anonsu, savas narasi (F), yedek kuvvet ve ganimet altini,
  dusman yedekleri, rutbe, 14 nisan, gunun savasi, yere vurus izleri (devler, kahramanlar, filler).
- **Efsanevi devler (Kasim 2026)**: `devbey` birligi (Tepegoz, Grendel, Surtr) dusmanin komutani sayilir
  (`cmd`, olunce moral duser) ama geride beklemez, saldirir. Savas verisinde `cmdTypes:['komutan', null]`
  dusman komutanini kaldirir. Millet guclendirmesi `arrowproof` (Tepegoz: ok islemez) SIM'de `hit()` icinde.
  Dev teni `GSK`, Surtr kor kirmizisi ve alevli kilic (`BEY`), Tepegoz alninda tek goz. Simge yapilar:
  `kurgan` (balbal + tug + otag), `heorot` (bal salonu), `yggdrasil` (dunya agaci), `thebes` (sur, tahta at yok).
  Kazanilmis (premium olmayan) savas hep acik kalir: araya yeni savas eklenince ilerleme kaybolmaz.
- Test ve hata ayiklama icin `window.__ts` disari acik (load, form, fight, step, setCam, S, BATTLES ...).

## 5. Kurallar

- Cikti dosyalarinda yabanci karakter yok (emoji, kutu cizim karakteri, Kiril, Cince vb.).
  Turkce harfler serbest. Kod yorumlari ASCII Turkce.
- Her yeni metin iki dile de eklenir (`strings.js` tr ve en).
- Her yeni savas: `data.js` girisi + `battle.<id>.name/lead/sum/tip/note/geo/cmd0/cmd1` metinleri
  + gerekiyorsa bayrak (`flagCanvas`), simge yapi (`marks`), muzik ailesi.
- Dengeyi `tools/balance.js` ile dogrula: dogru taktikle kazanilabilir, yanlis taktikle kaybedilir olmali.
- Telefon performansi oncelikli. Degisiklikten sonra `npm test` calistir (CI de calistirir).
- Guvenlik: satir ici script/olay isleyici ekleme (CSP engeller), dis adres (http/https) ekleme,
  `eval` kullanma. Gizli anahtar (imza, sk_ RevenueCat) asla repoya girmez.

## 6. Test araclari (tools/)

Gerekli: Node 20+ (Playwright devDependency olarak gelir; ilk kez `npx playwright install chromium`).

    node tools/balance.js [savas]  # basliksiz denge benzetimi (12 deneme), ordular tools/armies.json
    node tools/smoke.mjs [--shots KLASOR] [--only id1,id2]
                                   # dist/ uzerinde 45 savas + CSP ihlali + dis istek + arayuz kontrolu
    node tools/native-sim.mjs      # sahte Android tarafiyla kopru testi (kayit, geri tusu, magaza)
    npm run shots / shots:en       # magaza ekran goruntuleri (Play, iPhone 6.9", iPad 13") -> store-shots/
    npm run verify                 # yayin guvenlik denetimi (46 kontrol)

## 7. Bilinen durumlar

- Gercek telefonda performans olculmedi. CI'dan inen test APK'si ile Android'de denenmeli;
  iPhone icin Mac + Xcode ya da TestFlight gerekir.
- iPhone'daki Claude uygulamasinda gorulen "An iOS update may fix this" mesaji uygulamanin kendi
  sinirlarindandi; yerel iOS uygulamasinda bellek siniri daha genis. Hafif iPhone modu korunuyor.
- Insan, at ve fil govdeleri Blender'da uretilir (web/models.js); kalkan, silah, baslik ve gemiler hala kod
  primitifleri. Govde degisikligi icin game.js degil `tools/blender/models.py` duzenlenir, sonra `npm run models`.
- `design/Tarih_Savaslari_Satin_Alma_Plani.pdf` 27 savasa gore yazildi; Asya, Turk, Kuzey paketleri ve 45 savas icin guncellenmeli.

## 8. Siradaki adimlar

1. CI'dan "tarih-savaslari-TEST-apk" indirip Android telefonda dene (rehber PDF bolum 3).
2. Yukleme anahtarini (upload keystore) olustur, GitHub Secrets'a ekle (rehber bolum 5).
3. Google Play Console: uygulama, urunler (pack_efsane, pack_turk, pack_kuzey ... cos_gold; `web/store.js` PRODUCTS ile ayni kimlikler), kapali test.
4. RevenueCat projesi: Play ve App Store uygulamalari, genel SDK anahtarlari -> GitHub Variables.
5. iOS: Apple Developer hesabi, Xcode ile imzalama, TestFlight.
