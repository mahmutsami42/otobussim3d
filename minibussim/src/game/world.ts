import { B, NX, NZ, HALF_ASPH, HALF_ROAD, MAX_X, MAX_Z, LANE_OFF } from './constants';

export type V2 = { x: number; z: number };
// 0=Kuzey(-z) 1=Doğu(+x) 2=Güney(+z) 3=Batı(-x)
export const DIRV: V2[] = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
];
export const DIR_NAMES = ['kuzey', 'doğu', 'güney', 'batı'];
export const nodeId = (i: number, j: number) => j * NX + i;
export const nodeI = (n: number) => n % NX;
export const nodeJ = (n: number) => Math.floor(n / NX);
export const nodePos = (n: number): V2 => ({ x: nodeI(n) * B, z: nodeJ(n) * B });
export const rightOf = (dir: number): V2 => {
  const d = DIRV[dir];
  return { x: -d.z, z: d.x };
};
export const yawFromDir = (dx: number, dz: number) => Math.atan2(-dx, -dz);

export const V_NAMES = ['Çınar Sokak', 'Cumhuriyet Caddesi', 'Pazar Caddesi', 'Üniversite Caddesi', 'Hastane Caddesi', 'Otogar Yolu'];
export const H_NAMES = ['İnönü Bulvarı', 'Gazi Caddesi', 'Çarşı Caddesi', 'Lale Sokak', 'Sahil Yolu'];

export const DISTRICT_NAMES: Record<string, string> = {
  EM: 'Eski Merkez',
  YM: 'Yeni Mahalle',
  UN: 'Üniversite Bölgesi',
  SN: 'Sanayi Sitesi',
  PZ: 'Pazar Meydanı',
  HS: 'Otogar ve Hastane Bölgesi',
  OT: 'Otogar ve Hastane Bölgesi',
  PK: 'Sahil Parkı',
};
// [blok satırı bj][blok sütunu bi]
export const DISTRICTS: string[][] = [
  ['YM', 'YM', 'EM', 'UN', 'UN'],
  ['YM', 'EM', 'PZ', 'HS', 'UN'],
  ['SN', 'EM', 'PZ', 'SN', 'OT'],
  ['PK', 'PK', 'PK', 'PK', 'PK'],
];

export interface Edge {
  a: number;
  b: number;
  dir: number;
  len: number;
  key: string;
}
export const edgeKey = (a: number, b: number) => `${a}>${b}`;
export const undirKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// Tek yönlü sokaklar (yalnızca izin verilen yön)
const ONEWAY_ALLOWED = new Set<string>([
  edgeKey(nodeId(1, 0), nodeId(1, 1)),
  edgeKey(nodeId(1, 1), nodeId(2, 1)),
  edgeKey(nodeId(3, 3), nodeId(2, 3)),
]);
const ONEWAY_UNDIR = new Set<string>([
  undirKey(nodeId(1, 0), nodeId(1, 1)),
  undirKey(nodeId(1, 1), nodeId(2, 1)),
  undirKey(nodeId(3, 3), nodeId(2, 3)),
]);
export const isOneWayEdge = (a: number, b: number) => ONEWAY_UNDIR.has(undirKey(a, b));
export const edgeAllowed = (a: number, b: number) => !ONEWAY_UNDIR.has(undirKey(a, b)) || ONEWAY_ALLOWED.has(edgeKey(a, b));

export function outgoing(n: number, all = false): Edge[] {
  const i = nodeI(n);
  const j = nodeJ(n);
  const res: Edge[] = [];
  for (let d = 0; d < 4; d++) {
    const ni = i + DIRV[d].x;
    const nj = j + DIRV[d].z;
    if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
    const m = nodeId(ni, nj);
    if (!all && !edgeAllowed(n, m)) continue;
    res.push({ a: n, b: m, dir: d, len: B, key: edgeKey(n, m) });
  }
  return res;
}
export function edgeBetween(a: number, b: number): Edge | null {
  return outgoing(a, true).find((e) => e.b === b) || null;
}
export const streetName = (e: Edge) => (e.dir % 2 === 0 ? V_NAMES[nodeI(e.a)] : H_NAMES[nodeJ(e.a)]);

export function edgePoint(e: Edge, s: number, lat = 0): V2 {
  const p = nodePos(e.a);
  const d = DIRV[e.dir];
  const r = rightOf(e.dir);
  return { x: p.x + d.x * s + r.x * lat, z: p.z + d.z * s + r.z * lat };
}

// Dijkstra: dönüş cezası, U dönüşü yok, tek yön ve kapalı yol desteği
export function shortestPath(
  from: number,
  to: number,
  closed: Set<string>,
  bias: Set<string> | null,
  startDir: number,
  traffic?: (e: Edge) => number
): { edges: Edge[]; dist: number } | null {
  if (from === to) return { edges: [], dist: 0 };
  const N = NX * NZ;
  const dist = new Array(N * 5).fill(Infinity);
  const prev = new Array<number>(N * 5).fill(-1);
  const prevEdge = new Array<Edge | null>(N * 5).fill(null);
  const visited = new Array<boolean>(N * 5).fill(false);
  const s0 = from * 5 + (startDir >= 0 ? startDir : 4);
  dist[s0] = 0;
  for (;;) {
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < N * 5; i++) if (!visited[i] && dist[i] < bd) { bd = dist[i]; best = i; }
    if (best < 0) return null;
    visited[best] = true;
    const n = Math.floor(best / 5);
    const din = best % 5;
    if (n === to) {
      const edges: Edge[] = [];
      let c = best;
      while (prevEdge[c]) { edges.unshift(prevEdge[c]!); c = prev[c]; }
      return { edges, dist: bd };
    }
    for (const e of outgoing(n)) {
      if (closed.has(undirKey(e.a, e.b))) continue;
      if (din < 4 && e.dir === (din + 2) % 4) continue;
      const turn = din < 4 ? (e.dir - din + 4) % 4 : 0;
      const cost = e.len * (bias && bias.has(e.key) ? 0.85 : 1) * (traffic ? traffic(e) : 1) + (turn !== 0 ? 10 : 0);
      const ns = e.b * 5 + e.dir;
      if (dist[best] + cost < dist[ns]) {
        dist[ns] = dist[best] + cost;
        prev[ns] = best;
        prevEdge[ns] = e;
      }
    }
  }
}

// ---------------- Güzergâh: Hat 12 ----------------
export const ROUTE_NODES = [
  nodeId(0, 2), nodeId(1, 2), nodeId(2, 2), nodeId(3, 2), nodeId(3, 1), nodeId(3, 0),
  nodeId(4, 0), nodeId(5, 0), nodeId(5, 1), nodeId(5, 2), nodeId(5, 3),
];
export const ROUTE_EDGES: Edge[] = [];
for (let k = 0; k < ROUTE_NODES.length - 1; k++) ROUTE_EDGES.push(edgeBetween(ROUTE_NODES[k], ROUTE_NODES[k + 1])!);
export const ROUTE_EDGE_KEYS = new Set(ROUTE_EDGES.map((e) => e.key));
export const ROUTE_LEN = ROUTE_EDGES.length * B;

export interface Stop {
  id: number;
  name: string;
  hint: string; // yolcu cümlesinde kullanılan yer tarifi
  edge: Edge;
  s: number; // kenar boyunca mesafe
  routeS: number; // güzergâh boyunca mesafe
  pos: V2; // kaldırım üzerindeki bekleme noktası
  lanePos: V2; // araç durma noktası
  timeOffset: number; // oyun dakikası
  kind: 'start' | 'stop' | 'end';
}
function mkStop(id: number, name: string, hint: string, idx: number, f: number, t: number, kind: Stop['kind'] = 'stop'): Stop {
  const e = ROUTE_EDGES[idx];
  const s = f * B;
  return {
    id, name, hint, edge: e, s, routeS: idx * B + s,
    pos: edgePoint(e, s, 6.9), lanePos: edgePoint(e, s, 3.0), timeOffset: t, kind,
  };
}
export const STOPS: Stop[] = [
  mkStop(0, 'Usta Oto Servis (Garaj)', 'garajın', 0, 0.3, 0, 'start'),
  mkStop(1, 'Eski Merkez Çarşı', 'fırının', 1, 0.5, 9),
  mkStop(2, 'Pazar Meydanı', 'pazar yerinin', 2, 0.5, 19),
  mkStop(3, 'Şehir Hastanesi', 'hastanenin', 3, 0.5, 29),
  mkStop(4, 'Üniversite Yerleşkesi', 'üniversitenin', 4, 0.5, 38),
  mkStop(5, 'Yurtlar', 'yurtların', 5, 0.5, 47),
  mkStop(6, 'Fen Fakültesi', 'fen fakültesinin', 6, 0.5, 55),
  mkStop(7, 'Yenikent Otogarı', 'otogarın', 9, 0.5, 68, 'end'),
];
export const HAIL_SPOTS: { name: string; idx: number; f: number }[] = [
  { name: 'Eczane önü', idx: 2, f: 0.2 },
  { name: 'Park girişi', idx: 4, f: 0.8 },
];
export const hailPos = (h: { idx: number; f: number }) => edgePoint(ROUTE_EDGES[h.idx], h.f * B, 6.9);
export const hailRouteS = (h: { idx: number; f: number }) => h.idx * B + h.f * B;

// Yol çalışması olan kenar (5,1)-(5,2)
export const CLOSURE_A = nodeId(5, 1);
export const CLOSURE_B = nodeId(5, 2);
export const CLOSURE_KEY = undirKey(CLOSURE_A, CLOSURE_B);

export const SERVICE_POS: V2 = { x: 0.34 * B, z: 2 * B + 14.4 };
export const START_POS = edgePoint(ROUTE_EDGES[0], 0.12 * B, LANE_OFF + 0.8);

// Kasis ve çukurlar
export const BUMPS: { x: number; z: number; type: 'kasis' | 'cukur'; axis: 'x' | 'z' }[] = [
  { ...edgePoint(ROUTE_EDGES[4], 0.72 * B, 0), type: 'kasis', axis: 'z' },
  { ...edgePoint(ROUTE_EDGES[5], 0.25 * B, 0), type: 'kasis', axis: 'x' },
  { ...edgePoint(ROUTE_EDGES[1], 0.2 * B, LANE_OFF), type: 'cukur', axis: 'x' },
  { ...edgePoint(ROUTE_EDGES[7], 0.42 * B, LANE_OFF), type: 'cukur', axis: 'z' },
  { ...edgePoint(ROUTE_EDGES[2], 0.78 * B, LANE_OFF), type: 'cukur', axis: 'x' },
];

// Güzergâh üzerindeki ilerleme (en yakın nokta)
export function routeProgress(x: number, z: number, hint: number): { s: number; seg: number; lat: number; dist: number } {
  let best = { s: 0, seg: 0, lat: 0, dist: 1e9 };
  const lo = Math.max(0, hint - 1);
  const hi = Math.min(ROUTE_EDGES.length - 1, hint + 2);
  for (let k = lo; k <= hi; k++) {
    const e = ROUTE_EDGES[k];
    const p = nodePos(e.a);
    const d = DIRV[e.dir];
    const r = rightOf(e.dir);
    const dx = x - p.x;
    const dz = z - p.z;
    const along = Math.max(0, Math.min(B, dx * d.x + dz * d.z));
    const lat = dx * r.x + dz * r.z;
    const along2 = dx * d.x + dz * d.z;
    const dd = Math.hypot(lat, along2 - along);
    if (dd < best.dist) best = { s: k * B + along, seg: k, lat, dist: dd };
  }
  return best;
}

export interface Loc {
  edge: Edge | null;
  s: number;
  lat: number;
  atNode: number; // -1 değilse kavşak içinde
  street: string;
  district: string;
}
export function districtAt(x: number, z: number): string {
  const bi = Math.floor(x / B);
  const bj = Math.floor(z / B);
  if (bj >= NZ - 1) return DISTRICT_NAMES.PK;
  const row = DISTRICTS[Math.max(0, Math.min(DISTRICTS.length - 1, bj))];
  const code = row[Math.max(0, Math.min(row.length - 1, bi))];
  return DISTRICT_NAMES[code];
}
export function locate(x: number, z: number, fx: number, fz: number): Loc {
  const j = Math.round(z / B);
  const i = Math.round(x / B);
  const onH = Math.abs(z - j * B) < HALF_ASPH + 0.6 && x > -HALF_ROAD && x < MAX_X + HALF_ROAD && j >= 0 && j < NZ;
  const onV = Math.abs(x - i * B) < HALF_ASPH + 0.6 && z > -HALF_ROAD && z < MAX_Z + HALF_ROAD && i >= 0 && i < NX;
  const district = districtAt(x, z);
  if (onH && onV) return { edge: null, s: 0, lat: 0, atNode: nodeId(i, j), street: `${V_NAMES[i]} / ${H_NAMES[j]}`, district };
  if (onH) {
    const i0 = Math.max(0, Math.min(NX - 2, Math.floor(x / B)));
    const east = fx >= 0;
    const a = east ? nodeId(i0, j) : nodeId(i0 + 1, j);
    const b = east ? nodeId(i0 + 1, j) : nodeId(i0, j);
    const e = edgeBetween(a, b)!;
    const p = nodePos(a);
    const d = DIRV[e.dir];
    const r = rightOf(e.dir);
    return { edge: e, s: (x - p.x) * d.x + (z - p.z) * d.z, lat: (x - p.x) * r.x + (z - p.z) * r.z, atNode: -1, street: H_NAMES[j], district };
  }
  if (onV) {
    const j0 = Math.max(0, Math.min(NZ - 2, Math.floor(z / B)));
    const south = fz >= 0;
    const a = south ? nodeId(i, j0) : nodeId(i, j0 + 1);
    const b = south ? nodeId(i, j0 + 1) : nodeId(i, j0);
    const e = edgeBetween(a, b)!;
    const p = nodePos(a);
    const d = DIRV[e.dir];
    const r = rightOf(e.dir);
    return { edge: e, s: (x - p.x) * d.x + (z - p.z) * d.z, lat: (x - p.x) * r.x + (z - p.z) * r.z, atNode: -1, street: V_NAMES[i], district };
  }
  return { edge: null, s: 0, lat: 0, atNode: -1, street: 'Yol dışı', district };
}
export function onAsphalt(x: number, z: number): boolean {
  const j = Math.round(z / B);
  const i = Math.round(x / B);
  const onH = Math.abs(z - j * B) < HALF_ASPH && x > -HALF_ASPH && x < MAX_X + HALF_ASPH && j >= 0 && j < NZ;
  const onV = Math.abs(x - i * B) < HALF_ASPH && z > -HALF_ASPH && z < MAX_Z + HALF_ASPH && i >= 0 && i < NX;
  return onH || onV;
}
export function onSidewalkOrRoad(x: number, z: number): boolean {
  const j = Math.round(z / B);
  const i = Math.round(x / B);
  const onH = Math.abs(z - j * B) < HALF_ROAD && x > -HALF_ROAD && x < MAX_X + HALF_ROAD && j >= 0 && j < NZ;
  const onV = Math.abs(x - i * B) < HALF_ROAD && z > -HALF_ROAD && z < MAX_Z + HALF_ROAD && i >= 0 && i < NX;
  return onH || onV;
}
// Güvenli durma yeri: kavşak/yaya geçidinden uzak, sağ şeritte
export function safeStopCheck(loc: Loc): { ok: boolean; reason: string } {
  if (loc.atNode >= 0) return { ok: false, reason: 'Kavşakta durulmaz' };
  if (!loc.edge) return { ok: false, reason: 'Yol dışı' };
  if (loc.s < 14 || loc.s > B - 14) return { ok: false, reason: 'Yaya geçidi/kavşak yakını' };
  if (loc.lat < 0.6) return { ok: false, reason: 'Sol şerit' };
  if (undirKey(loc.edge.a, loc.edge.b) === CLOSURE_KEY) return { ok: false, reason: 'Kapalı yol' };
  return { ok: true, reason: '' };
}

// Işık döngüsü: axis 0 = kuzey-güney, axis 1 = doğu-batı. 0=yeşil 1=sarı 2=kırmızı
export const CYCLE = 44;
export const lightOffset = (n: number) => (nodeI(n) * 13 + nodeJ(n) * 7) % CYCLE;
export function lightState(n: number, axis: number, t: number): number {
  const p = (t + lightOffset(n)) % CYCLE;
  if (axis === 0) return p < 18 ? 0 : p < 21 ? 1 : 2;
  return p >= 22 && p < 40 ? 0 : p >= 40 && p < 43 ? 1 : 2;
}
// Kırmızıya kalan süre (yaya geçişi için)
export function redRemaining(n: number, axis: number, t: number): number {
  const p = (t + lightOffset(n)) % CYCLE;
  if (axis === 0) return p >= 21 ? CYCLE - p : 0;
  return p < 22 ? 22 - p : p >= 43 ? CYCLE - p + 22 : 0;
}
