// Nakit işlemleri (tüm tutarlar kuruş cinsinden tam sayı)
export const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 100, 50, 25];
export const DENOM_LABEL: Record<number, string> = {
  20000: '200 ₺', 10000: '100 ₺', 5000: '50 ₺', 2000: '20 ₺', 1000: '10 ₺', 500: '5 ₺', 100: '1 ₺', 50: '50 kr', 25: '25 kr',
};
export const isNote = (d: number) => d >= 500;
export type Box = Record<number, number>;
export const startBox = (): Box => ({ 20000: 0, 10000: 0, 5000: 0, 2000: 2, 1000: 6, 500: 8, 100: 20, 50: 12, 25: 8 });
export const boxTotal = (b: Box) => Object.entries(b).reduce((s, [d, c]) => s + Number(d) * c, 0);

// Tutarı kasadaki mevcut paralarla (varsa) oluştur
export function compose(amount: number, box?: Box): { d: number; c: number }[] | null {
  let rest = Math.round(amount);
  const out: { d: number; c: number }[] = [];
  const left: Box = box ? { ...box } : {};
  for (const d of DENOMS) {
    if (rest < d) continue;
    let n = Math.floor(rest / d);
    if (box) n = Math.min(n, left[d] || 0);
    if (n > 0) { out.push({ d, c: n }); rest -= n * d; }
  }
  return rest === 0 ? out : null;
}
export function sumParts(p: { d: number; c: number }[]) { return p.reduce((s, x) => s + x.d * x.c, 0); }
export function addToBox(box: Box, parts: { d: number; c: number }[]) { parts.forEach((p) => (box[p.d] = (box[p.d] || 0) + p.c)); }
export function removeFromBox(box: Box, parts: { d: number; c: number }[]) { parts.forEach((p) => (box[p.d] = Math.max(0, (box[p.d] || 0) - p.c))); }

// Standart mod: üç seçenek (biri doğru)
export function makeOptions(correct: number): number[] {
  const opts = new Set<number>([correct]);
  const deltas = [50, 100, 250, 500, 750];
  let guard = 0;
  while (opts.size < 3 && guard++ < 30) {
    const d = deltas[Math.floor(Math.random() * deltas.length)];
    const v = Math.random() < 0.5 ? correct - d : correct + d;
    if (v >= 0 && v !== correct) opts.add(v);
  }
  return [...opts].sort(() => Math.random() - 0.5);
}

// Yolcunun vereceği para
export function payment(kind: 'nakit' | 'tam' | 'buyuk', fare: number, boxT: number): { d: number; c: number }[] {
  if (kind === 'tam') return compose(fare) || [{ d: 2000, c: 1 }];
  if (kind === 'buyuk') {
    const want = Math.random() < 0.25 ? 20000 : 10000;
    const note = want - fare <= boxT * 0.7 ? want : 5000;
    return [{ d: Math.max(note, Math.ceil(fare / 500) * 500 > note ? note : note), c: 1 }];
  }
  const notes = [500, 1000, 2000, 5000];
  const note = notes.find((n) => n >= fare + (Math.random() < 0.3 ? 1000 : 0)) || 5000;
  return [{ d: note, c: 1 }];
}
