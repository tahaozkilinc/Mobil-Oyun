import type { Locale } from './index';
import { getLocale } from './index';

/**
 * Customer stories, one per house, plus the shared reaction lines. Kept apart from the UI
 * dictionaries because they are long, list-shaped copy. Same voice as the UI: warm, local,
 * gently funny, never at the player's expense.
 */

export interface HouseCopy {
  /** Short name of the job site. */
  readonly title: string;
  readonly customer: string;
  /** Shown once, when the first room of the house opens. */
  readonly story: string;
  /** Things the customer says while you work (one per room, cycled). */
  readonly lines: readonly string[];
  /** Said when the last room of the house is done. */
  readonly thanks: string;
}

export interface StoryCopy {
  readonly houses: readonly HouseCopy[];
  /** Reactions on the results card, by star count. */
  readonly reactions: Readonly<Record<1 | 2 | 3, readonly string[]>>;
}

const tr: StoryCopy = {
  houses: [
    {
      title: "Moda'daki apartman",
      customer: 'Ayşe Teyze',
      story: 'Torunlar bayramda gelecek. Banyo pırıl pırıl olmazsa ayıp olur, evladım!',
      lines: [
        'Kolonyamı hazırladım, sen de fayansları hazırla.',
        'Dikkat et evladım, eski fayanslar dedenden yaşlı.',
      ],
      thanks: 'Maşallah! Al şu lokumu da, eli boş gitme.',
    },
    {
      title: "Kadıköy'de dubleks",
      customer: 'Mehmet Bey',
      story: 'Hanım çamaşır odası istiyor, ben huzur istiyorum. İkisini de sen halledeceksin usta.',
      lines: ['Çay demlendi, yorulunca bir köşede iç.', 'Ölçü önemli usta, hanım cetvelle kontrol eder.'],
      thanks: 'Hanım da beğendi. Bu bir mucize!',
    },
    {
      title: "Cihangir'de çatı katı",
      customer: 'Zeynep',
      story: 'Yeni evime taşındım! Terasta kahve içmek istiyorum ama zemin buna izin vermiyor.',
      lines: ['Kedim yok ama olsa bu terası çok severdi.', 'Fotoğrafını paylaşacağım, güzel olsun lütfen!'],
      thanks: 'Paylaştım, herkes ustamın numarasını istiyor!',
    },
    {
      title: "Karaköy'de kafe",
      customer: 'Barista Can',
      story: 'Kafe cuma açılıyor. Kahve hazır, fincan hazır, zemin... o sende usta.',
      lines: ['Ben köpüğe desen çizerim, sen zemine çiz.', 'Müşteriler kahveye değil zemine bakacak.'],
      thanks: 'Bu zeminde kahveler bile daha lezzetli!',
    },
    {
      title: "Bursa'da aile evi",
      customer: 'Hatice Hanım',
      story: 'Kalabalık aileyiz usta. Salonda sütunlar var, aman çocuklar çarpmasın.',
      lines: [
        'Dolma sardım, iş bitince sofraya buyur.',
        'Sütunlara dikkat, rahmetli kayınpederim onlara bayılırdı.',
      ],
      thanks: 'Ellerine sağlık! Sofra hazır, buyur otur.',
    },
    {
      title: 'Çarşıda dükkân',
      customer: 'Rıza Usta',
      story: 'Kırk yıldır bu dükkândayım, zemin de kırk yaşında. İkimiz de yenilenmeyi hak ettik.',
      lines: ['Pazarlık yapmam ama çay ısmarlarım.', 'Köşesi kırık fayansı atma usta, işe yarar.'],
      thanks: 'Kırk yılda böyle zemin görmedim!',
    },
    {
      title: "Bodrum'da villa",
      customer: 'Selin',
      story:
        'Cumartesi havuz başında parti var! Havuzun kenarı kıvrım kıvrım, sen eğri kesmeyi bilirsin değil mi?',
      lines: ['Havuz yuvarlak, fayans kare. Gerisi sende usta.', 'Islak zemin, kaygan iş. Aman dikkat!'],
      thanks: 'Bu parti senin şerefine usta!',
    },
    {
      title: "Ayvalık'ta taş ev",
      customer: 'Kemal Kaptan',
      story: 'Denizde kırk yıl, karada bir banyo. Cam fayans istiyorum, deniz gibi parlasın.',
      lines: ['Cam tek kesim kaldırır, iyi nişan al.', 'Rüzgâr pupa yelken, kesim dümdüz olsun.'],
      thanks: 'Yelkenler fora! Banyo gemi gibi tertemiz.',
    },
    {
      title: 'Mahalle hamamı',
      customer: 'Nurettin Ağa',
      story: 'Hamamın göbek taşı yorgun, kurnalar küskün. Bir usta eli değsin istiyorum.',
      lines: ['Buhar bol, acele yok. Hamam işi sabır işi.', 'Kubbeden su damlar, fayans sağlam olsun.'],
      thanks: 'Kese de köpük de benden, hamam bugün senin!',
    },
    {
      title: "Balat'ta kedili kafe",
      customer: 'Elif',
      story: 'Kafenin asıl patronu kedimiz Pamuk. Nereye oturursa orası onun. Sen etrafından dolaş usta.',
      lines: [
        'Pamuk bir boşluğa kurulursa biraz bekle, kalkar.',
        'Mama kabını ıslatmazsan Pamuk seni sever.',
      ],
      thanks: 'Pamuk bile mırladı. Bu bir onay!',
    },
    {
      title: 'Muayenehane katı',
      customer: 'Doktor Orhan',
      story: 'Borular her yerde, tesisatçı kaçtı. Delikli fayans lazım, tek seferde ve tertemiz.',
      lines: ['Milim milim ölç, ameliyat gibi.', 'Sen lazerle kes, ben neşterle keserim.'],
      thanks: 'Teşhis: kusursuz zemin. Tedavi: gerek yok.',
    },
    {
      title: 'Mahalle camisinin avlusu',
      customer: 'Muhtar Fikret Bey',
      story: 'Bayramdan önce cami avlusunun taşları yenilenmeli. Cemaat bekliyor, mahalle sana güveniyor.',
      lines: ['Şadırvanın etrafına özen göster usta.', 'Avludan herkes geçer, sağlam olsun.'],
      thanks: 'Mahalle adına teşekkürler usta, eline sağlık.',
    },
    {
      title: 'Kaplıca oteli',
      customer: 'Defne Hanım',
      story: 'Kaplıca suyu şifalı ama zemin hasta. Hamam da havuz da senden şifa bekliyor.',
      lines: ['Sıcak su, sıcak çay, sakin usta.', 'Misafirler terlikle yürür, kenarlar düzgün olsun.'],
      thanks: 'Misafirler seni soruyor, kartını bırak!',
    },
    {
      title: 'Köşedeki pastane',
      customer: 'Gül Abla',
      story: 'Vitrinim tatlı, zeminim acı. Şeker gibi bir zemin yap, baklava benden.',
      lines: ['Fırın sıcak, sen de tempoyu düşürme.', 'Pasta kreması gibi pürüzsüz olsun.'],
      thanks: 'Baklavan paketlendi, afiyet olsun usta!',
    },
    {
      title: 'Eski konak avlusu',
      customer: 'Saffet Bey',
      story: 'Bu konak üç kuşaktır bizde. Avlu taşları dedemin dedesinden kalma. Onları mahcup etme usta.',
      lines: ['Havuzun kenarı nazlıdır, yavaş kes.', 'Bahçede güller var, tozu onlara sıçratma.'],
      thanks: 'Dedelerim görse gurur duyardı.',
    },
    {
      title: 'Yeni evlilerin evi',
      customer: 'Ece',
      story: "Deniz'le yeni evlendik. Bütçe az, hayal çok. Fireyi az tut usta, düğün borcu var.",
      lines: [
        'Deniz mutfağı, ben banyoyu seçtim. Kavga yok, desen sende.',
        'Artan parçaları sakla, belki raf yaparız.',
      ],
      thanks: 'Bu evde kavga etmek imkânsız, çok güzel oldu!',
    },
    {
      title: 'Butik otel',
      customer: 'Bora Bey',
      story: 'Otelin yıldızı sensin usta. Havuz, teras, bahçe; misafirler sezon başında geliyor.',
      lines: ['Turistler fotoğraf çekecek, açılar düzgün olsun.', 'Güneş batmadan bitirelim mi?'],
      thanks: 'Sayende otele bir yıldız daha ekledik!',
    },
    {
      title: 'Tarihi hamam restorasyonu',
      customer: 'Mimar Leyla',
      story: 'Beş yüz yıllık hamamı ayağa kaldırıyoruz. Her taş belgeli, her kesim önemli.',
      lines: ['Çizimler bende, ustalık sende.', 'Göbek taşında milim sapma yok.'],
      thanks: 'Müze müdürlüğü bile tebrik etti!',
    },
    {
      title: 'Lokanta ve üst kat',
      customer: 'Aşçı Ali Usta',
      story: 'Aşağıda lokanta, yukarıda ev. Ocağın başından kalkamıyorum, zeminler sende.',
      lines: ['Tencere fokurduyor, sen de tıkır tıkır çalış.', 'Mutfak zemini biraz yağa dayansın.'],
      thanks: 'Bugün yemek benden, en güzel tabak senin!',
    },
    {
      title: 'Kervansaray açılışı',
      customer: 'Rehber Melis',
      story: 'Eski kervansaray yeniden açılıyor! Avlu, hamam, havuz, kafe... Büyük finalin ustası sensin.',
      lines: [
        'Yüzyıllar önce de burada ustalar çalıştı.',
        'Açılışa vali bile gelecek, heyecandan uyuyamadım!',
      ],
      thanks: 'Tarih seni yazacak usta!',
    },
    {
      title: "Alanya'da emekli villası",
      customer: 'Greta Hanım',
      story:
        "Hamburg'da otuz yıl matematik öğrettim, şimdi Alanya'da güneşi seçtim. Havuz kenarındaki çatlakları saydım: tam on yedi!",
      lines: [
        "Almancada 'Feierabend' diye bir kelime var: iş bitince gelen keyif. Sabırsızlıkla bekliyorum!",
        'Şu açıyı ölçtüm, kırk beş derece. Öğretmenlik bitmez usta.',
      ],
      thanks: 'Notum: yüz üzerinden yüz! Bir de elmalı kek, eli boş gitme.',
    },
    {
      title: "İznik'te çini atölyesi",
      customer: 'Kenji Bey',
      story:
        "Kyoto'dan İznik çinisini öğrenmeye geldim. Atölyemin zemini de hocamın çinileri kadar düzgün olmalı.",
      lines: [
        "Kyoto'da 'iki kez ölç' deriz. Buradaki hocam 'üç kez' diyor.",
        'Çay mı, matcha mı? İkisini de demledim, sen seç.',
      ],
      thanks: "Hocam bile 'usta işi' dedi. Teşekkürler, arigato!",
    },
    {
      title: "Nişantaşı'nda butik",
      customer: 'Amara',
      story:
        "Lagos'tan İstanbul'a kumaşlarımla geldim! Butiğim cuma açılıyor, zemin de koleksiyon kadar şık olmalı.",
      lines: [
        'Renk uyumu her şeydir. Bu fayansla bu kumaş harika bir ikili!',
        'Defile gibi: her parça yerine tam oturmalı.',
      ],
      thanks: 'Açılışta herkes önce zemini sordu. Yeni koleksiyonun adı: Usta!',
    },
    {
      title: "Kaş'ta ressam evi",
      customer: 'Lucia',
      story:
        "Meksika'da, Puebla'da büyüdüm; orada evler rengarenk çinilerle süslüdür. Kaş'taki evim de öyle olsun istiyorum!",
      lines: [
        'Mavi, sarı, biraz da turuncu... palet benden, kesim senden.',
        'Bu manzarayı resmettim, şimdi sıra zeminde.',
      ],
      thanks: 'Bu zemini tabloya çevireceğim, köşesine de senin adını yazacağım!',
    },
    {
      title: "Bozcaada'da uzaktan çalışma evi",
      customer: 'Arjun',
      story:
        "Bengaluru'dan geldim. Şirketim çok uzakta ama internet burada. Ev ofisimin ve banyomun biraz hata ayıklamaya ihtiyacı var.",
      lines: [
        'Benim ekranımda on dört sekme açık, senin tezgahında üç plaka. İkimiz de çok işliyiz!',
        'Toplantıdayım ama kamerayı zemine çevirdim, herkes seni izliyor.',
      ],
      thanks: 'Bütün ekip zemine bayıldı. Keşke kodum da senin kesimlerin kadar temiz olsa!',
    },
  ],
  reactions: {
    3: [
      'Kusursuz! Sen ustaların ustasısın.',
      'Bu zeminden yemek yenir, o kadar temiz.',
      'Gözlerime inanamıyorum, harika!',
    ],
    2: ['Çok güzel oldu, ellerine sağlık.', 'Derzler de yakışmış, beğendim.', 'İşini biliyorsun usta.'],
    1: [
      'Olmuş usta, bir dahakine daha da iyi olur.',
      'Fena değil! Bir çay iç, kafan dinlensin.',
      'Biraz fire var ama zemin sapasağlam.',
    ],
  },
};

const en: StoryCopy = {
  houses: [
    {
      title: 'Flat in Moda',
      customer: 'Auntie Ayşe',
      story: 'The grandkids are coming for the holiday. A shabby bathroom? Not on my watch, dear!',
      lines: [
        'I have the cologne ready, you get the tiles ready.',
        'Careful, dear, those old tiles are older than your grandpa.',
      ],
      thanks: 'Wonderful! Take some Turkish delight, never leave empty-handed.',
    },
    {
      title: 'Duplex in Kadıköy',
      customer: 'Mr. Mehmet',
      story: 'My wife wants a laundry room, I want some peace. You are handling both, master.',
      lines: [
        'The tea is brewed, have a glass when you need it.',
        'Measure well, master. My wife checks with a ruler.',
      ],
      thanks: 'Even my wife likes it. That is a miracle!',
    },
    {
      title: 'Attic flat in Cihangir',
      customer: 'Zeynep',
      story: 'I just moved in! I want coffee on the terrace, but the floor will not let me.',
      lines: [
        'No cat yet, but a cat would love this terrace.',
        'I am posting a photo, so make it pretty please!',
      ],
      thanks: 'Posted it, and now everyone wants your number!',
    },
    {
      title: 'Cafe in Karaköy',
      customer: 'Barista Can',
      story: 'The cafe opens on Friday. Coffee ready, cups ready, floor... that one is on you.',
      lines: [
        'I draw on milk foam, you draw on the floor.',
        'Customers will stare at the floor, not the coffee.',
      ],
      thanks: 'With this floor even the coffee tastes better!',
    },
    {
      title: 'Family home in Bursa',
      customer: 'Mrs. Hatice',
      story: 'We are a big family, master. The living room has columns, so mind the kids.',
      lines: [
        'I made stuffed vine leaves, join us when you are done.',
        'Mind the columns, my late father-in-law adored them.',
      ],
      thanks: 'Bless your hands! Dinner is ready, have a seat.',
    },
    {
      title: 'Shop in the bazaar',
      customer: 'Master Rıza',
      story: 'Forty years in this shop, and the floor is forty too. We both deserve a refresh.',
      lines: [
        'I never haggle, but I always offer tea.',
        'Do not toss a chipped tile, master, it still works.',
      ],
      thanks: 'Forty years and never a floor like this!',
    },
    {
      title: 'Villa in Bodrum',
      customer: 'Selin',
      story: 'Pool party on Saturday! The pool edge is all curves. You can cut curves, right?',
      lines: [
        'The pool is round, the tiles are square. The rest is up to you.',
        'Wet floor, slippery job. Careful!',
      ],
      thanks: 'This party is in your honor, master!',
    },
    {
      title: 'Stone house in Ayvalık',
      customer: 'Captain Kemal',
      story: 'Forty years at sea, one bathroom on land. I want glass tiles that shine like the sea.',
      lines: ['Glass takes a single cut, so aim well.', 'Fair wind, straight cut.'],
      thanks: 'Hoist the sails! This bathroom is shipshape.',
    },
    {
      title: 'Neighborhood hamam',
      customer: 'Nurettin Ağa',
      story: "The center stone is tired and the basins are sulking. The hamam needs a master's touch.",
      lines: [
        'Plenty of steam, no hurry. Hamam work is patient work.',
        'Water drips from the dome, so the tiles must hold.',
      ],
      thanks: 'Scrub and foam on the house, the hamam is yours today!',
    },
    {
      title: 'Cat cafe in Balat',
      customer: 'Elif',
      story: 'The real boss here is our cat, Pamuk. Wherever she sits is hers. Just work around her.',
      lines: [
        'If Pamuk curls up in a gap, wait a bit. She moves on.',
        'Keep her bowl dry and Pamuk will adore you.',
      ],
      thanks: 'Even Pamuk purred. That is approval!',
    },
    {
      title: 'Clinic floor',
      customer: 'Doctor Orhan',
      story: 'Pipes everywhere and the plumber ran off. I need tiles with holes, clean and in one go.',
      lines: ['Measure to the millimeter, like surgery.', 'You cut with a laser, I cut with a scalpel.'],
      thanks: 'Diagnosis: flawless floor. Treatment: none needed.',
    },
    {
      title: 'Mosque courtyard',
      customer: 'Headman Fikret',
      story:
        'The mosque courtyard needs new stones before the holiday. The whole neighborhood is counting on you.',
      lines: ['Take extra care around the fountain, master.', 'Everyone walks through here, make it sturdy.'],
      thanks: 'Thank you from the whole neighborhood, master.',
    },
    {
      title: 'Thermal spa hotel',
      customer: 'Mrs. Defne',
      story: 'The spring water heals, but the floor is ailing. The hamam and the pool await your cure.',
      lines: ['Hot water, hot tea, calm master.', 'Guests walk in slippers, keep the edges neat.'],
      thanks: 'Guests keep asking about you. Leave your card!',
    },
    {
      title: 'Corner patisserie',
      customer: 'Sister Gül',
      story: 'My display is sweet, my floor is sour. Make it sweet as sugar and the baklava is on me.',
      lines: ['The oven is hot, keep your pace up.', 'Smooth as frosting, please.'],
      thanks: 'Your baklava is boxed. Enjoy, master!',
    },
    {
      title: 'Old mansion courtyard',
      customer: 'Mr. Saffet',
      story:
        'Three generations in this mansion. The courtyard stones outlived my great-grandfather. Do them proud.',
      lines: ['The pool edge is delicate, cut slowly.', 'Mind the roses, keep the dust off them.'],
      thanks: 'My ancestors would be proud.',
    },
    {
      title: "Newlyweds' home",
      customer: 'Ece',
      story:
        'Deniz and I just got married. Small budget, big dreams. Keep the waste low, the wedding is not paid off yet.',
      lines: [
        'Deniz picked the kitchen, I picked the bathroom. You pick the pattern.',
        'Save the offcuts, maybe we will make a shelf.',
      ],
      thanks: 'Nobody could argue in a home this pretty!',
    },
    {
      title: 'Boutique hotel',
      customer: 'Mr. Bora',
      story:
        'You are the star of this hotel, master. Pool, terrace, garden; guests arrive at the start of the season.',
      lines: ['Tourists will take photos, keep the angles clean.', 'Shall we finish before sunset?'],
      thanks: 'Thanks to you, the hotel just earned another star!',
    },
    {
      title: 'Historic hamam restoration',
      customer: 'Architect Leyla',
      story: 'We are reviving a five-hundred-year-old hamam. Every stone is documented, every cut matters.',
      lines: ['I have the drawings, you have the skill.', 'Not a millimeter off on the center stone.'],
      thanks: 'Even the museum board sent congratulations!',
    },
    {
      title: 'Restaurant and flat',
      customer: 'Chef Ali',
      story: 'Restaurant downstairs, home upstairs. I cannot leave the stove, so the floors are yours.',
      lines: ['The pot is bubbling, keep your rhythm going.', 'The kitchen floor must handle a little oil.'],
      thanks: 'Lunch is on me, and the best plate is yours!',
    },
    {
      title: 'Caravanserai grand opening',
      customer: 'Guide Melis',
      story:
        'The old caravanserai is reopening! Courtyard, hamam, pool, cafe... you are the master of the grand finale.',
      lines: [
        'Master builders worked here centuries ago too.',
        'Even the governor is coming. I could not sleep!',
      ],
      thanks: 'History will remember you, master!',
    },
    {
      title: 'Retirement villa in Alanya',
      customer: 'Greta',
      story:
        'I taught maths in Hamburg for thirty years; now I have chosen the sun. I counted the cracks by the pool: exactly seventeen!',
      lines: [
        "We have a German word, 'Feierabend': the joy after work is done. I can hardly wait!",
        'I measured that angle: forty-five degrees. Once a teacher, always a teacher.',
      ],
      thanks: 'My grade: one hundred out of one hundred! And apple cake for the road.',
    },
    {
      title: 'Tile studio in Iznik',
      customer: 'Kenji',
      story: "I came from Kyoto to learn Iznik tiles. My studio floor must be as neat as my teacher's tiles.",
      lines: [
        'In Kyoto we say measure twice. My teacher here says three times.',
        'Turkish tea or matcha? I brewed both, you choose.',
      ],
      thanks: "Even my teacher called it master's work. Thank you, arigato!",
    },
    {
      title: 'Boutique in Nişantaşı',
      customer: 'Amara',
      story:
        'I came from Lagos to Istanbul with my fabrics! The boutique opens on Friday, and the floor must be as stylish as the collection.',
      lines: [
        'Colour matching is everything. This tile and this fabric are a perfect pair!',
        'Like a runway show: every piece has to land exactly in place.',
      ],
      thanks: "At the opening everyone asked about the floor first. My next collection is called 'Master'!",
    },
    {
      title: 'Painter house in Kaş',
      customer: 'Lucia',
      story:
        'I grew up in Puebla, Mexico, where houses are dressed in colourful tiles. I want my house in Kaş to feel the same!',
      lines: [
        'Blue, yellow, a little orange... I bring the palette, you bring the cuts.',
        "I painted this view already. Now it is the floor's turn.",
      ],
      thanks: 'I will turn this floor into a painting and sign your name in the corner!',
    },
    {
      title: 'Remote-work house on Bozcaada',
      customer: 'Arjun',
      story:
        'I came from Bengaluru. My office is far away, but the internet is right here. My home office and bathroom need some debugging.',
      lines: [
        'I have fourteen tabs open, you have three slabs on the bench. We are both multitasking!',
        'I am in a meeting, but I pointed the camera at the floor. Everyone is watching you.',
      ],
      thanks: 'The whole team loves the floor. If only my code were as clean as your cuts!',
    },
  ],
  reactions: {
    3: [
      'Flawless! A master among masters.',
      'You could eat off this floor.',
      'I cannot believe my eyes, wonderful!',
    ],
    2: ['Really nice, bless your hands.', 'The grout suits it, I like it.', 'You know your craft, master.'],
    1: [
      'It works, master. Next time it will be even better.',
      'Not bad! Have some tea and rest your eyes.',
      'A bit of waste, but the floor is rock solid.',
    ],
  },
};

const STORIES: Readonly<Record<Locale, StoryCopy>> = { tr, en };

export const storyCopy = (locale: Locale = getLocale()): StoryCopy => STORIES[locale];

export function houseCopy(house: number, locale: Locale = getLocale()): HouseCopy {
  const list = STORIES[locale].houses;
  return list[Math.max(0, Math.min(list.length - 1, house))];
}

/** A reaction line for the results card; `pick` chooses among the variants deterministically. */
export function reactionLine(stars: 1 | 2 | 3, pick: number, locale: Locale = getLocale()): string {
  const lines = STORIES[locale].reactions[stars];
  return lines[Math.abs(Math.floor(pick)) % lines.length];
}
