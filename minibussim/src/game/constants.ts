// Yenikent şehir ızgarası ve ortak ölçüler
export const B = 90; // iki kavşak arası mesafe (m)
export const NX = 6; // yatay kavşak sayısı
export const NZ = 5; // dikey kavşak sayısı
export const LANE_OFF = 1.75; // şerit merkezinin yol ekseninden uzaklığı
export const HALF_ASPH = 5.4; // asfalt yarı genişliği
export const SW = 3; // kaldırım genişliği
export const HALF_ROAD = HALF_ASPH + SW; // 8.4
export const CORNER = 6.9; // yaya köşe noktası
export const MAX_X = (NX - 1) * B;
export const MAX_Z = (NZ - 1) * B;
export const CAPACITY = 15; // oturan yolcu kapasitesi
export const SPEED_LIMIT = 50; // km/s
export const TIME_SCALE = 15; // 1 gerçek saniye = 15 oyun saniyesi

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T,>(arr: T[], r: () => number = Math.random): T => arr[Math.floor(r() * arr.length) % arr.length];

// Para biçimi (kuruş -> "17,50 ₺")
export const fmtTL = (kurus: number) => {
  const neg = kurus < 0;
  const k = Math.abs(Math.round(kurus));
  const t = Math.floor(k / 100);
  const r = k % 100;
  const ts = t.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${ts},${r.toString().padStart(2, '0')} ₺`;
};
export const fmtClock = (hours: number) => {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};
