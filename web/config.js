/* PROTOTYPE - NOT FOR PRODUCTION
   Tarih Savaslari - tuning values. The game reads every value from here (CONFIG.x.value).
   Each value: value, min, max, step. */
window.CONFIG = {
  seed:            {value: 1071, min: 1,   max: 99999, step: 1},
  gravity:         {value: 18,   min: 8,   max: 30,    step: 1},
  // moral (0-100)
  moraleStart:     {value: 100,  min: 40,  max: 120,   step: 5},
  moraleRout:      {value: 15,   min: 0,   max: 40,    step: 1},   // bunun altinda birlik bozguna ugrar
  moraleRally:     {value: 45,   min: 20,  max: 80,    step: 1},   // bozgundan donus esigi
  moraleRegen:     {value: 2,    min: 0,   max: 10,    step: .5},  // saniyede toparlanma
  moraleAllyDeath: {value: 7,    min: 0,   max: 30,    step: 1},   // yakinda dusen her dost icin kayip
  moraleDeathR:    {value: 6,    min: 2,   max: 15,    step: .5},
  moraleCharge:    {value: 20,   min: 0,   max: 60,    step: 1},   // suvari hucumu yiyen birlige
  moraleBlast:     {value: 25,   min: 0,   max: 60,    step: 1},   // top patlamasi yakinina
  moraleRear:      {value: 6,    min: 0,   max: 30,    step: 1},   // arkadan yenen her darbede
  eliteResist:     {value: .5,   min: 0,   max: 1,     step: .05}, // seckin birlikler moral kaybinin bu kadarini yer
  // savas kurallari
  flankRear:       {value: 1.6,  min: 1,   max: 3,     step: .1},  // arkadan vurus hasar carpani
  shieldArrow:     {value: .5,   min: .1,  max: 1,     step: .05}, // kalkanli piyadeye onden gelen ok
  stakeDmg:        {value: 50,   min: 0,   max: 100,   step: 5},   // kaziga carpan atliya hasar
  // mehter ve sancak
  mehterRadius:    {value: 11,   min: 4,   max: 25,    step: 1},
  mehterMorale:    {value: 7,    min: 0,   max: 20,    step: .5},  // saniyede moral
  mehterDmg:       {value: 1.12, min: 1,   max: 1.5,   step: .01},
  flagRadius:      {value: 8,    min: 3,   max: 20,    step: 1},
  flagMorale:      {value: 2,    min: 0,   max: 10,    step: .5},
  flagEvery:       {value: 12,   min: 4,   max: 40,    step: 1},   // her N piyadeden biri sancak tasir
  cmdRadius:       {value: 10,   min: 3,   max: 25,    step: 1},   // komutanin moral alani
  cmdMorale:       {value: 3,    min: 0,   max: 15,    step: .5},
  cmdFall:         {value: 30,   min: 0,   max: 80,    step: 5},   // komutan duserse ordunun moral kaybi
  elephantFear:    {value: 4,    min: 0,   max: 15,    step: .5},  // filin cevresindeki dusmana saniyede moral kaybi
  // ekonomi (Seref puani yalnizca oynayarak kazanilir)
  honorWin:        {value: 20,   min: 0,   max: 100,   step: 5},
  honorStar:       {value: 10,   min: 0,   max: 50,    step: 5},
  honorFirst:      {value: 30,   min: 0,   max: 200,   step: 5},
  star2Survive:    {value: .5,   min: .1,  max: 1,     step: .05}, // 2 yildiz: ordunun bu kadari ayakta
  star3Survive:    {value: .75,  min: .1,  max: 1,     step: .05},
  // akis
  // grafik: 0 otomatik, 1 dusuk, 2 orta, 3 yuksek
  quality:         {value: 0,    min: 0,   max: 3,     step: 1},
  hpScale:         {value: 1.3,  min: .5,  max: 3,     step: .05}, // butun birliklerin cani: savas suresini uzatir, dengeyi bozmaz
  enemyReserve:    {value: .18,  min: 0,   max: .6,    step: .02}, // savas ortasinda dusmana gelen yedek orani
  maxUnits:        {value: 160,  min: 40,  max: 300,   step: 10},
  endSlowmo:       {value: .25,  min: .05, max: 1,     step: .05},
  endSlowTime:     {value: 1.8,  min: 0,   max: 5,     step: .1},
  // test: magaza paketleri acik mi (gercek odeme baglanana kadar true kalabilir)
  honorUnlock:     {value: 1,    min: 0,   max: 1,     step: 1},   // paketler Seref ile de acilabilir mi
  testUnlockAll:   {value: 1,    min: 0,   max: 1,     step: 1}
};
