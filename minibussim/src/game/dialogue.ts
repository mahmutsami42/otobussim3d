import { FigSpec } from './people';
import { VoiceProfile } from './audio';

export type Personality = 'sakin' | 'sabırsız' | 'konuşkan' | 'çekingen' | 'şakacı' | 'kibar';
export type PayKind = 'kart' | 'nakit' | 'tam' | 'buyuk';
export type FareKind = 'tam' | 'ogrenci' | 'yasli';

export interface Persona {
  id: string;
  name: string;
  named: boolean;
  title: string; // arayüzde gösterilen tür
  gender: 'f' | 'm';
  age: 'genç' | 'orta' | 'yaşlı';
  personality: Personality;
  voice: VoiceProfile;
  fare: FareKind;
  pay: PayKind;
  walk: number;
  seat: 'cam' | 'on' | 'arka' | 'any';
  patience: number;
  quiet?: boolean;
  bag?: boolean;
  lines?: string[]; // kişiye özel sohbet
  stops: number[]; // sık indiği duraklar
  boardLine?: string; // şablon, {D}
}

export const PERSONAS: Persona[] = [
  { id: 'ogrenci', name: 'Elif', named: false, title: 'Öğrenci', gender: 'f', age: 'genç', personality: 'konuşkan', voice: { pitch: 1.25, rate: 1.12, gender: 'f', idx: 0 }, fare: 'ogrenci', pay: 'kart', walk: 1.6, seat: 'cam', patience: 70, stops: [4, 5, 6],
    lines: ['Vizeye az kaldı, hiç çalışmadım.', 'Kaptan, yurtların oradan geçiyoruz, değil mi?', 'Sabah dersine yine geç kalacağım galiba.'] },
  { id: 'isci', name: 'Hasan', named: false, title: 'Sanayi çalışanı', gender: 'm', age: 'orta', personality: 'sakin', voice: { pitch: 0.8, rate: 0.95, gender: 'm', idx: 0 }, fare: 'tam', pay: 'nakit', walk: 1.4, seat: 'any', patience: 90, stops: [3, 6, 7],
    lines: ['Mesai çıkışı hep böyle kalabalık oluyor.', 'Bugün iş çok yoğundu, yoruldum.'] },
  { id: 'poset', name: 'Ayşe', named: false, title: 'Alışverişten dönen yolcu', gender: 'f', age: 'orta', personality: 'konuşkan', voice: { pitch: 1.05, rate: 1.0, gender: 'f', idx: 1 }, fare: 'tam', pay: 'buyuk', walk: 1.0, seat: 'on', patience: 80, bag: true, stops: [1, 3, 7],
    lines: ['Pazarda her şey ne kadar pahalı olmuş, görmeyin.', 'Poşetler çok ağır, iyi ki oturacak yer var.'] },
  { id: 'tanidik', name: 'Mehmet Abi', named: true, title: 'Tanıdık yolcu', gender: 'm', age: 'orta', personality: 'şakacı', voice: { pitch: 0.9, rate: 1.05, gender: 'm', idx: 1 }, fare: 'tam', pay: 'tam', walk: 1.3, seat: 'on', patience: 100, stops: [2, 4, 5],
    boardLine: 'Selam kaptan, nasıl gidiyor bugün? {D} gideceğim.',
    lines: ['Kaptan, yıllardır bu hatta biniyorum, senin gibi sakin şoför az.', 'Bugün de bakalım kimler binecek, değil mi?'] },
  { id: 'kararsiz', name: 'Burak', named: false, title: 'Nerede ineceğinden emin olmayan yolcu', gender: 'm', age: 'genç', personality: 'çekingen', voice: { pitch: 1.0, rate: 0.95, gender: 'm', idx: 2 }, fare: 'tam', pay: 'nakit', walk: 1.3, seat: 'any', patience: 70, stops: [2, 4, 6],
    lines: ['Şey... yanlış yere gitmiyoruz, değil mi?', 'Ben nerede ineceğimi şaşırdım şimdi.'] },
  { id: 'sessiz', name: 'Zeynep', named: false, title: 'Sessiz yolcu', gender: 'f', age: 'genç', personality: 'çekingen', voice: { pitch: 1.15, rate: 0.9, gender: 'f', idx: 2 }, fare: 'tam', pay: 'kart', walk: 1.4, seat: 'arka', patience: 120, quiet: true, stops: [1, 2, 6], lines: [] },
  { id: 'cam', name: 'Kemal', named: false, title: 'Cam kenarı isteyen yolcu', gender: 'm', age: 'orta', personality: 'kibar', voice: { pitch: 0.95, rate: 1.0, gender: 'm', idx: 3 }, fare: 'tam', pay: 'nakit', walk: 1.3, seat: 'cam', patience: 90, stops: [1, 3, 5],
    lines: ['Cam kenarı oturmayı severim, şehri izlerim.', 'Şu sokak ne zaman bu kadar güzelleşmiş, farkında bile değildim.'] },
  { id: 'acele', name: 'Murat', named: false, title: 'Acelesi olan yolcu', gender: 'm', age: 'genç', personality: 'sabırsız', voice: { pitch: 1.05, rate: 1.2, gender: 'm', idx: 4 }, fare: 'tam', pay: 'tam', walk: 1.9, seat: 'on', patience: 40, stops: [3, 4, 7],
    lines: ['Kaptan, saat kaç oldu acaba?', 'Toplantıya yetişmem lazım, biraz hızlanabilir miyiz?', 'Bu kırmızı ışıklar da hiç bitmiyor.'] },
  { id: 'yasli', name: 'Nuri', named: false, title: 'Yaşlı yolcu', gender: 'm', age: 'yaşlı', personality: 'sakin', voice: { pitch: 0.7, rate: 0.82, gender: 'm', idx: 5 }, fare: 'yasli', pay: 'tam', walk: 0.75, seat: 'on', patience: 140, stops: [3, 2, 1],
    boardLine: 'Yavaş yavaş binmeye çalışayım evladım. {D} gideceğim.',
    lines: ['Eskiden bu yollar toprakmış, bak şimdi ne hale gelmiş.', 'Sağ ol evladım, sen acele etme.'] },
  { id: 'bozuk', name: 'Sevgi', named: false, title: 'Tam parası olan yolcu', gender: 'f', age: 'orta', personality: 'kibar', voice: { pitch: 1.1, rate: 1.0, gender: 'f', idx: 3 }, fare: 'tam', pay: 'tam', walk: 1.3, seat: 'any', patience: 90, stops: [2, 3, 5], lines: ['Bozuk param tam, sizi uğraştırmayayım.'] },
  { id: 'buyuk', name: 'Cengiz', named: false, title: 'Büyük banknot veren yolcu', gender: 'm', age: 'orta', personality: 'sabırsız', voice: { pitch: 0.85, rate: 1.1, gender: 'm', idx: 6 }, fare: 'tam', pay: 'buyuk', walk: 1.5, seat: 'any', patience: 50, stops: [4, 6, 7], lines: ['Bozuğum yok kaptan, bu kadar var.'] },
  { id: 'ziyaretci', name: 'Selin', named: true, title: 'Şehre yeni gelen ziyaretçi', gender: 'f', age: 'genç', personality: 'konuşkan', voice: { pitch: 1.2, rate: 1.05, gender: 'f', idx: 4 }, fare: 'tam', pay: 'nakit', walk: 1.4, seat: 'cam', patience: 90, stops: [7, 4, 2],
    boardLine: 'Merhaba, ben bu şehre yeni geldim. {D} bu minibüs gidiyor, değil mi?',
    lines: ['Pardon, otogar durağına daha çok var mı?', 'Burası çok güzel bir şehirmiş, sahil de var diyorlar.'] },
  { id: 'esnaf', name: 'Rıza', named: false, title: 'Yol tarif eden yolcu', gender: 'm', age: 'yaşlı', personality: 'konuşkan', voice: { pitch: 0.75, rate: 0.9, gender: 'm', idx: 7 }, fare: 'tam', pay: 'nakit', walk: 1.0, seat: 'any', patience: 100, stops: [1, 2, 3],
    lines: ['Evladım, pazardan çıkınca hastane tarafı sıkışır, dikkatli git.', 'Sahil yolu bu saatte boş olur, bir ara oradan da geç.', 'Yağmur yağınca üniversite caddesi göl olur, ona göre.'] },
];

export const STOP_DAT = ['garaja', "Çarşı'ya", "Pazar Meydanı'na", "Şehir Hastanesi'ne", "Üniversite Yerleşkesi'ne", "Yurtlar'a", "Fen Fakültesi'ne", "Otogar'a"];

export const ALIGHT_GENERIC = [
  'Müsait bir yerde iner miyim?',
  'Şu köşeyi geçince indirebilir misiniz?',
  'Biraz ileride, sağda uygun bir yerde.',
  'Müsait bir yerde inecek var kaptan.',
  'Uygun bir yerde bırakır mısınız?',
];
export const ALIGHT_STOP: Record<number, string[]> = {
  1: ['Fırının oralarda ineyim kaptan.', 'Çarşının girişinde müsait bir yerde ineceğim.'],
  2: ['Pazar yerinin girişinde ineyim.', 'Pazarın oralarda müsait bir yerde inecek var.'],
  3: ['Hastanenin önünde inecek var, müsait bir yerde.', 'Eczanenin oralarda ineyim.'],
  4: ['Üniversitenin kapısına yakın bir yerde iner miyim?', 'Kampüsün orada ineceğim kaptan.'],
  5: ['Yurtların oradan ineyim kaptan.', 'Yurdun önünde ineyim, müsaitse.'],
  6: ["Fen Fakültesi'nin orada, müsait bir yerde inecek var."],
  7: ['Otogarın önünde ineceğim kaptan.', 'Otogara kadar gidiyorum, orada ineyim.'],
};

type Sev = 'abrupt' | 'emergency';
export const HARD_BRAKE: Record<Sev, Record<Personality, string[]>> = {
  abrupt: {
    sakin: ['Kaptan, frene biraz yumuşak bassak.', 'Yavaş olalım kaptan, acelemiz yok.', 'Şoförüm, frene dikkat!'],
    sabırsız: ['Aman abi, ne yaptın öyle?', 'Ya kaptan, bir uyarı verseydin!', 'Şoförüm, frene dikkat!'],
    konuşkan: ['Kaptan, frene biraz yumuşak bassak!', 'Biraz sakin kullanalım, daha durağa var.', 'Ayy, az kalsın düşüyordum!'],
    çekingen: ['Şey... biraz yavaş olsak olur mu?', 'Ay, korktum.', 'Dikkat edelim lütfen.'],
    şakacı: ['Kaptan, bu minibüs mü yoksa lunapark treni mi?', 'Ooo, sabah sabah spor yaptırıyorsun!', 'Aman abi, ne yaptın öyle?'],
    kibar: ['Kaptan, rica etsem biraz yumuşak frenleyelim.', 'Şoförüm, dikkat buyurun lütfen.', 'Biraz daha yavaş olabilir miyiz?'],
  },
  emergency: {
    sakin: ['Az daha öne düşüyordum, dikkat!', 'Kaptan, hepimizi öne savuracaktın!'],
    sabırsız: ['Kaptan, hepimizi öne savuracaktın!', 'Yahu ne yapıyorsun, dikkat et!'],
    konuşkan: ['Allah Allah, az kalsın uçuyorduk!', 'Az daha öne düşüyordum, dikkat!'],
    çekingen: ['Aman Allahım!', 'Ay, düşecektim!'],
    şakacı: ['Kaptan, bu gidişle emniyet kemeri takmamız gerekecek!', 'Kaptan, hepimizi öne savuracaktın!'],
    kibar: ['Aman kaptan, lütfen dikkat edin!', 'Az daha öne düşüyordum, dikkat!'],
  },
};
export const CORNER_LINES = ['Biraz sakin dönelim kaptan.', 'Virajı yavaş alalım şoförüm.', 'Yavaş abi, savruluyoruz!', 'Dönüşte biraz yavaşlasak olmaz mı?'];
export const COLLISION_LINES = ['Aman Allahım, ne oldu?', 'Kaptan, bir şey çarptı!', 'Dikkat et abi, bir yerimiz yok ya?', 'Şoförüm, iyi misin?'];
export const BUMP_LINES = ['Ay, kasise hızlı girdik!', 'Kaptan, kasise yavaş girelim.', 'Çukura dikkat, belim gitti!'];
export const MISSED_LINES = ['Kaptan, durağı geçtik!', 'Ay, inecektim ben, geçtik bile!', 'Şoförüm, benim durağı geçtik galiba.'];
export const MISSED_ACCEPT = ['Neyse, buradan ineyim.', 'Peki, buradan yürürüm artık.'];
export const UNSAFE_LINES = ['Burada olmaz kaptan, kavşak var. Biraz ileride müsait bir yerde.', 'Şurada durmayalım, biraz ileride uygun bir yerde olur.', 'Yaya geçidinde inmeyelim kaptan, biraz ileride.'];
export const TOOFAR_LINES = ['Burası biraz uzak kaptan, durağa daha yakın bir yerde olur mu?', 'Daha yakına bırakabilir misiniz? Çok yürümem gerekecek.'];
export const THANKS_LINES: Record<Personality, string[]> = {
  sakin: ['Sağ olun kaptan, kolay gelsin.', 'Teşekkürler şoförüm, iyi çalışmalar.'],
  sabırsız: ['Tamam, sağ ol kaptan.', 'Teşekkürler, iyi günler.'],
  konuşkan: ['Eline sağlık abi, yarın görüşürüz!', 'Sağ ol kaptan, bu minibüsü hiç kaçırmam.'],
  çekingen: ['Teşekkür ederim.', 'İyi günler, sağ olun.'],
  şakacı: ['Sağ ol kaptan, bahşişim bu tebessüm!', 'Hayırlı işler, kolay gelsin!'],
  kibar: ['Çok teşekkürler kaptan, iyi günler dilerim.', 'Sağ olun, kolay gelsin.'],
};
export const GOODSTOP_LINES = ['Tam kapının önünde durdun, sağ ol kaptan!', 'Ne güzel durdun, teşekkürler.', 'İşte tam istediğim yerde. Eline sağlık!'];
export const WRONGCHANGE_LINES = ['Kaptan, para üstü eksik geldi galiba.', 'Benim para üstüm eksik, bir daha sayar mısınız?', 'Şoförüm, para üstünü yanlış saymışsın.'];
export const NOCHANGE_LINES = ['Benim para üstüm gelmedi galiba.', 'Kaptan, para üstü ne oldu?', 'Şoförüm, para üstümü unuttunuz galiba.'];
export const CHANGEOK_LINES = ['Tamam, sağ olun.', 'Para üstü tam, teşekkürler.', 'Peki, sağ olun kaptan.'];
export const FORWARD_LINES = ['Şoförüm, arkadan para uzatıyorum!', 'Kaptan, arkadan para geliyor, alır mısınız?', 'Şoförüm, para uzatıyoruz, bir alın lütfen!'];
export const CHAIN_LINES = ['Bu kimin parasıydı?', 'Para üstü arkaya gidecek, uzatın lütfen.', 'Önden bir para geliyor, arkaya uzatayım.'];
export const OFFER_LINES = ['Buyurun kaptan, benden alabilirsiniz.', 'Parayı ben uzatayım, buyurun.'];
export const FORWARD_BACK = ['Para üstü geldi, elden ele. Teşekkürler.', 'Tamam, para üstüm geldi, sağ olun.'];
export const WAITDOOR_LINES = ['Kaptan, kapıyı açar mısınız?', 'Şoförüm, biniyoruz da, kapıyı açın lütfen.'];
export const DOOROPEN_LINES = ['Kaptan, kapıyı kapatsak, üşüyoruz.', 'Kapı açık kaldı galiba şoförüm.'];
export const WEATHER_LINES: Record<string, string[]> = {
  rain: ['Yağmur bastırdı, dikkatli gidelim kaptan.', 'Yollar kaymasın şimdi, yavaş kullan abi.'],
  fog: ['Sis çok yoğun, dikkatli olalım kaptan.', 'Sis bastırdı, farları açsak iyi olur.'],
  wipers: ['Silecekleri çalıştırır mısınız kaptan, hiçbir şey görünmüyor.', 'Cam çok ıslandı şoförüm, silecek lazım.'],
  lights: ['Kaptan, farları açsak daha iyi olmaz mı?', 'Hava karardı, farları yakar mısınız?'],
  hot: ['Kaptan, biraz klima açabilir miyiz?', 'İçerisi çok sıcak, klimayı açar mısınız?'],
  cold: ['Üşüdük kaptan, ısıtıcıyı açabilir misiniz?', 'İçerisi buz gibi, ısıtıcıyı açsak?'],
  thanksAC: ['Çok iyi oldu, teşekkürler kaptan.', 'İşte şimdi rahatladık, sağ ol.'],
  radioLoud: ['Müziği biraz kısar mısınız kaptan?', 'Ses biraz yüksek, kısabilir miyiz?'],
  clean: ['Minibüs ne kadar temiz, eline sağlık.', 'Temiz bir araca binmek ne güzel.'],
  dirty: ['Camlar çok kirli kaptan, dışarısı görünmüyor.', 'Minibüsü bir yıkatmak lazım galiba.'],
};
export const IDLE_GENERAL = [
  'Yenikent’te trafik bir türlü rahat vermiyor.',
  'Bu hat hiç değişmedi, hep aynı güzergâh.',
  'Şu kavşağın ışıkları hep uzun sürüyor.',
  'Bugün hava ne güzel, değil mi?',
  'Pazar günleri meydanda yürümek bile zor oluyor.',
  'Kaptan, radyoda güzel bir şarkı çalıyor.',
  'Akşam trafiği hiç bitmiyor.',
  'Bu mahallede her yıl bir yol çalışması oluyor.',
];
export const GREET_GENERIC: Record<Personality, string[]> = {
  sakin: ['Kolay gelsin kaptan.', 'İyi günler.'],
  sabırsız: ['Çabuk olalım kaptan.', 'Selam, yetişmem lazım.'],
  konuşkan: ['Merhaba kaptan! Nasılsın?', 'Selam şoförüm, hava da ne güzel!'],
  çekingen: ['Şey... merhaba.', 'İyi günler.'],
  şakacı: ['Selametle kaptan, yer var mı?', 'Selametle abi, biletimiz hazır!'],
  kibar: ['İyi günler kaptan.', 'Merhaba, kolay gelsin.'],
};
export const DEST_TEMPLATE: Record<Personality, string> = {
  sakin: '{D} gidecektim.',
  sabırsız: '{D} gidiyor musunuz? Biraz acelem var.',
  konuşkan: 'Ben {D} gideceğim, yol açık mı bugün?',
  çekingen: 'Şey... {D} gidecektim, uygun mu?',
  şakacı: '{D} kadar bir tur atalım mı kaptan?',
  kibar: '{D} gidiyorsunuz değil mi?',
};
export const CARD_LINES = ['Kartla ödeyeceğim.', 'Kartımı okutuyorum kaptan.', 'Kartlı ödeme olur, değil mi?'];

// ---- Görünüm ----
const SKIN = [0xf0c8a0, 0xd9a77c, 0xc58c63, 0xa8734f, 0xe3b48a];
const HAIR_M = [0x1b130d, 0x2a1c14, 0x40281a, 0x6a6a6a, 0x111111];
const HAIR_F = [0x1b130d, 0x3a2216, 0x5a3320, 0x8a5a2b, 0x111111];
const SHIRT_M = [0x3b5a7a, 0x7a3b3b, 0x4a5a3a, 0xc7c2b0, 0x2f2f3a, 0x8a6a2f, 0x556a80];
const SHIRT_F = [0xb04a6a, 0x5a7ab0, 0x7a5a9a, 0xd8c8a0, 0x3a7a6a, 0xc0705a];
const PANTS = [0x232a38, 0x2b2b2b, 0x3a3226, 0x4a4f5a, 0x1d2430];
const r = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function lookFor(p: Persona): FigSpec {
  const female = p.gender === 'f';
  const base = female ? 1.58 : 1.74;
  const sc = (base + (Math.random() - 0.5) * 0.12 - (p.age === 'yaşlı' ? 0.04 : 0)) / 1.74 * 1.0;
  return {
    skin: r(SKIN),
    shirt: r(female ? SHIRT_F : SHIRT_M),
    pants: r(PANTS),
    hair: p.age === 'yaşlı' ? 0xbdbdbd : r(female ? HAIR_F : HAIR_M),
    scale: sc,
    female,
    bag: !!p.bag || p.id === 'ogrenci',
    scarf: female && p.age !== 'genç' && Math.random() < 0.35,
    elder: p.age === 'yaşlı',
  };
}

export const FARES = { tam: 1750, ogrenci: 1200, yasli: 850 } as const;
export const CARD_DISCOUNT = 250;
export const FARE_NAMES: Record<FareKind, string> = { tam: 'Tam', ogrenci: 'Öğrenci', yasli: 'Yaşlı (65+)' };

export class Recent {
  list: string[] = [];
  pick(arr: string[]): string {
    const c = arr.filter((x) => !this.list.includes(x));
    const pool = c.length ? c : arr;
    const v = pool[Math.floor(Math.random() * pool.length)];
    this.list.push(v);
    if (this.list.length > 14) this.list.shift();
    return v;
  }
}
