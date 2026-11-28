/* Tarih Savaslari - acilis yukleyicisi.
   Mobil uygulamada native.js (Capacitor koprusu) once kalici kaydi geri yukler (window.TSNativeReady),
   sonra store.js ve game.js sirayla yuklenir. Tarayicida native.js yoksa dogrudan yukler.
   Satir ici script yok: Content-Security-Policy 'script-src self' ile uyumlu. */
(function(){
  'use strict';
  function load(src){
    return new Promise(function(ok, fail){
      var s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = function(){ ok(); };
      s.onerror = function(){ fail(new Error('yuklenemedi: ' + src)); };
      document.body.appendChild(s);
    });
  }
  function fatal(e){
    try { console.error(e); } catch (x) {}
    var d = document.createElement('div'); d.id = 'err';
    var p = document.createElement('p');
    p.textContent = 'Oyun baslatilamadi. Uygulamayi kapatip yeniden acin. / The game could not start. Please restart the app.';
    d.appendChild(p); document.body.appendChild(d);
    if (window.TSNative && window.TSNative.hideSplash) window.TSNative.hideSplash();
  }
  var ready = window.TSNativeReady || Promise.resolve();
  // Kopru 3 saniyede hazir olmazsa oyunu yine de ac (kayit tarayici deposundan okunur)
  var timeout = new Promise(function(ok){ setTimeout(ok, 3000); });
  Promise.race([ready.catch(function(){}), timeout])
    .then(function(){ return load('store.js'); })
    .then(function(){ return load('game.js'); })
    .then(function(){ if (window.TSNative && window.TSNative.started) window.TSNative.started(); })
    .catch(fatal);
})();
