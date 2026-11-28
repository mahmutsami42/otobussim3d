import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { B, NX, NZ, HALF_ASPH, HALF_ROAD, MAX_X, MAX_Z, mulberry32, LANE_OFF } from './constants';
import {
  DIRV, Edge, outgoing, nodePos, rightOf, edgePoint, DISTRICTS, STOPS, ROUTE_EDGES, HAIL_SPOTS, BUMPS,
  CLOSURE_A, CLOSURE_B, edgeBetween, V_NAMES, H_NAMES, lightState, SERVICE_POS, hailRouteS,
} from './world';
import {
  asphaltTexture, pavingTexture, groundTexture, grassTexture, waterTexture, glowTexture, facadeTextures, FacadeCfg,
  shopTexture, ShopCfg, signTexture, roundSignTexture, toTex, mkCanvas,
} from './textures';
import { mat4, makeInstanced, makeCarInstancer, CAR_COLORS } from './instancing';
import { CAR_DIMS, CarType } from './cars';

export interface AABB { minx: number; maxx: number; minz: number; maxz: number; tag?: string }
export interface City {
  group: THREE.Group;
  colliders: AABB[];
  query(x: number, z: number, r: number): AABB[];
  setNight(n: number, cloud: number): void;
  setWet(w: number): void;
  update(dt: number, simT: number): void;
  waterTex: THREE.Texture;
}

const GRID = 24;
class Grid {
  cells = new Map<number, AABB[]>();
  key(i: number, j: number) { return (i + 500) * 4096 + (j + 500); }
  add(a: AABB) {
    for (let i = Math.floor(a.minx / GRID); i <= Math.floor(a.maxx / GRID); i++)
      for (let j = Math.floor(a.minz / GRID); j <= Math.floor(a.maxz / GRID); j++) {
        const k = this.key(i, j);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k)!.push(a);
      }
  }
  query(x: number, z: number, r: number) {
    const out = new Set<AABB>();
    for (let i = Math.floor((x - r) / GRID); i <= Math.floor((x + r) / GRID); i++)
      for (let j = Math.floor((z - r) / GRID); j <= Math.floor((z + r) / GRID); j++) {
        const c = this.cells.get(this.key(i, j));
        if (c) c.forEach((a) => out.add(a));
      }
    return [...out];
  }
}

interface Style { floors: [number, number]; fh: number; variants: string[]; depth: [number, number]; lotW: [number, number]; shop: string | null; shopP: number; balcony: number; parked: number; tree: number }
const STYLE: Record<string, Style> = {
  EM: { floors: [4, 6], fh: 3.1, variants: ['plasterA', 'plasterB', 'brick', 'plasterD'], depth: [14, 18], lotW: [11, 18], shop: 'EM', shopP: 0.9, balcony: 0.55, parked: 0.5, tree: 0.1 },
  YM: { floors: [5, 8], fh: 2.9, variants: ['plasterC', 'plasterA', 'plasterD'], depth: [16, 20], lotW: [16, 24], shop: 'YM', shopP: 0.3, balcony: 0.6, parked: 0.55, tree: 0.5 },
  UN: { floors: [3, 5], fh: 3.4, variants: ['concrete', 'glass', 'brick', 'plasterC'], depth: [16, 22], lotW: [18, 30], shop: 'UN', shopP: 0.5, balcony: 0.1, parked: 0.4, tree: 0.7 },
  SN: { floors: [1, 2], fh: 4.6, variants: ['metal', 'concrete'], depth: [20, 26], lotW: [16, 24], shop: 'SN', shopP: 0.9, balcony: 0, parked: 0.3, tree: 0 },
  HS: { floors: [4, 6], fh: 3.4, variants: ['hospital', 'plasterC'], depth: [16, 20], lotW: [16, 26], shop: 'HS', shopP: 0.5, balcony: 0.1, parked: 0.4, tree: 0.4 },
  OT: { floors: [2, 3], fh: 3.8, variants: ['concrete', 'plasterB'], depth: [16, 20], lotW: [16, 24], shop: 'OT', shopP: 0.7, balcony: 0, parked: 0.3, tree: 0.2 },
  PK: { floors: [2, 3], fh: 3, variants: ['plasterA'], depth: [10, 12], lotW: [14, 20], shop: null, shopP: 0, balcony: 0, parked: 0.1, tree: 0.9 },
};
const FAC: Record<string, FacadeCfg> = {
  plasterA: { style: 'plaster', wall: '#e6dcc6', frame: '#f2eee6', seed: 1 },
  plasterB: { style: 'plaster', wall: '#d8c29c', frame: '#6d4b30', seed: 2 },
  plasterC: { style: 'plaster', wall: '#e9e4d9', frame: '#c9ced2', seed: 3 },
  plasterD: { style: 'plaster', wall: '#d9c6bd', frame: '#f5f1ea', seed: 4 },
  brick: { style: 'brick', wall: '#9a5a44', frame: '#e8e2d6', seed: 5 },
  concrete: { style: 'concrete', wall: '#bdbab2', frame: '#58626c', seed: 6 },
  glass: { style: 'glass', wall: '#c9cdd1', frame: '#39424d', seed: 7 },
  metal: { style: 'metal', wall: '#93a3af', frame: '#3b4a56', seed: 8 },
  hospital: { style: 'hospital', wall: '#efefeb', frame: '#3d6fa3', seed: 9 },
};
const SHOPS: Record<string, ShopCfg[]> = {
  EM: [
    { name: 'SAĞLIK ECZANESİ', sign: '#f6f6f2', fg: '#1b7a43', icon: 'cross' }, { name: 'ALTIN BAŞAK FIRINI', sign: '#9c5a1e', fg: '#fff0cf' },
    { name: 'GÜNEŞ KIRTASİYE', sign: '#1d5aa6', fg: '#ffffff' }, { name: 'NUR KUAFÖR', sign: '#7a2b5c', fg: '#ffe6f2' },
    { name: 'KARDEŞLER MANAV', sign: '#2f7d32', fg: '#ffffff' }, { name: 'ÇINAR KAFE', sign: '#2b2b2b', fg: '#f2d9a0' },
    { name: 'BEREKET MARKET', sign: '#c4282d', fg: '#ffffff' }, { name: 'SARAY PASTANESİ', sign: '#5b2a18', fg: '#ffe9c4' },
    { name: 'MAVİ TERZİ', sign: '#244b78', fg: '#ffffff' }, { name: 'ESNAF LOKANTASI', sign: '#7a1f1f', fg: '#ffe8c8' },
    { name: 'DEĞİRMEN KURUYEMİŞ', sign: '#6b4a1e', fg: '#fff1c9' }, { name: 'KİTAP KÖŞESİ', sign: '#33406b', fg: '#ffffff' },
    { name: 'HAYAT ECZANESİ', sign: '#f6f6f2', fg: '#1b7a43', icon: 'cross' },
  ],
  YM: [
    { name: 'MAHALLE BAKKALI', sign: '#c98a1b', fg: '#2a1a05' }, { name: 'YILDIZ MARKET', sign: '#c4282d', fg: '#ffffff' },
    { name: 'SEVGİ MANAV', sign: '#2f7d32', fg: '#ffffff' }, { name: 'EKMEK FIRINI', sign: '#9c5a1e', fg: '#fff0cf' }, { name: 'BERBER ALİ', sign: '#1f3550', fg: '#ffffff' },
  ],
  UN: [
    { name: 'KAMPÜS KAFE', sign: '#2b2b2b', fg: '#f2d9a0' }, { name: 'KİTAP KURDU KİTABEVİ', sign: '#33406b', fg: '#ffffff' },
    { name: 'FOTOKOPİ & KIRTASİYE', sign: '#1d5aa6', fg: '#ffffff' }, { name: 'ÇAY OCAĞI', sign: '#7a1f1f', fg: '#ffe8c8' },
    { name: 'ÖĞRENCİ LOKANTASI', sign: '#2f7d32', fg: '#ffffff' }, { name: 'FİLTRE KAHVE EVİ', sign: '#4a3223', fg: '#ffe9c4' },
  ],
  SN: [
    { name: 'USTA OTO ELEKTRİK', sign: '#1d4f91', fg: '#ffffff' }, { name: 'YILDIZ LASTİK', sign: '#222222', fg: '#ffd33a' },
    { name: 'ÇELİK KAYNAK ATÖLYESİ', sign: '#8a2b1c', fg: '#ffffff' }, { name: 'OTO YEDEK PARÇA', sign: '#c4282d', fg: '#ffffff' },
    { name: 'KARDEŞLER KALORİFER', sign: '#2d6a8a', fg: '#ffffff' }, { name: 'MERMER & GRANİT', sign: '#555555', fg: '#ffffff' },
  ],
  HS: [
    { name: 'HASTANE ECZANESİ', sign: '#f6f6f2', fg: '#1b7a43', icon: 'cross' }, { name: 'ŞİFA OPTİK', sign: '#1d5aa6', fg: '#ffffff' },
    { name: 'ÇİÇEKÇİ MELEK', sign: '#a33a6b', fg: '#ffffff' }, { name: 'HASTANE KANTİNİ', sign: '#2f7d32', fg: '#ffffff' },
  ],
  OT: [
    { name: 'YOL BÜFE', sign: '#c98a1b', fg: '#2a1a05' }, { name: 'OTOGAR LOKANTASI', sign: '#7a1f1f', fg: '#ffe8c8' },
    { name: 'SİMİTÇİ DURAĞI', sign: '#9c5a1e', fg: '#fff0cf' }, { name: 'BİLET BÜROSU', sign: '#1d4f91', fg: '#ffffff' },
  ],
};
const AWNING_COLORS = [0xb8322f, 0x2d7a46, 0x2b5d9b, 0xe0d6bd, 0xd08a2a, 0x7a2b5c];
const TREE_GREENS = [0x3f6b2c, 0x4d7a33, 0x2f5a27, 0x587f36, 0x6a8a3a];

export function buildCity(scene: THREE.Scene, quality: number): City {
  const group = new THREE.Group();
  scene.add(group);
  const grid = new Grid();
  const colliders: AABB[] = [];
  const addCol = (a: AABB) => { colliders.push(a); grid.add(a); };
  const nightMats: { mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; base: number; k: number }[] = [];
  const rng = mulberry32(1234);
  const rr = (a: number, b: number) => a + rng() * (b - a);
  const ri = (a: number, b: number) => Math.floor(rr(a, b + 0.999));
  const pickR = <T,>(arr: T[]) => arr[Math.floor(rng() * arr.length) % arr.length];
  const regNight = (mat: any, k: number, base = 0) => { nightMats.push({ mat, base, k }); };

  // ---------- Materials ----------
  const asphaltMat = new THREE.MeshStandardMaterial({ map: toTex(asphaltTexture()), roughness: 0.93, metalness: 0 });
  const pavingMat = new THREE.MeshStandardMaterial({ map: toTex(pavingTexture()), roughness: 0.9 });
  const grassMat = new THREE.MeshStandardMaterial({ map: toTex(grassTexture()), roughness: 1 });
  const markMat = new THREE.MeshStandardMaterial({ color: 0xe8e8df, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe0b520, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const gray = (c: number, r = 0.7, m = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

  const scaleUV = (g: THREE.BufferGeometry, su: number, sv: number) => {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    return g;
  };
  const frame = (e: Edge, s: number) => {
    const g = new THREE.Group();
    const p = nodePos(e.a);
    const d = DIRV[e.dir];
    g.position.set(p.x + d.x * s, 0, p.z + d.z * s);
    g.rotation.y = Math.atan2(-d.z, d.x);
    group.add(g);
    return g;
  };
  const forEachEdge = (cb: (e: Edge) => void) => {
    for (let n = 0; n < NX * NZ; n++) outgoing(n, true).forEach((e) => { if (e.dir === 1 || e.dir === 2) cb(e); });
  };
  const codeAt = (x: number, z: number) => {
    const bi = Math.floor(x / B), bj = Math.floor(z / B);
    return DISTRICTS[bj]?.[bi] ?? 'YM';
  };

  // ---------- Zemin, yollar, kaldırımlar ----------
  const gTex = toTex(groundTexture(), 1, 1);
  const gGeo = new THREE.PlaneGeometry(4000, 3000);
  scaleUV(gGeo, 500, 375);
  const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ map: gTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(MAX_X / 2, -0.06, MAX_Z + 30 - 1500);
  ground.receiveShadow = true;
  group.add(ground);

  for (let j = 0; j < NZ; j++) {
    const w = MAX_X + 2 * HALF_ASPH;
    const g = new THREE.PlaneGeometry(w, HALF_ASPH * 2).rotateX(-Math.PI / 2);
    scaleUV(g, w / 6, (HALF_ASPH * 2) / 6);
    const m = new THREE.Mesh(g, asphaltMat);
    m.position.set(MAX_X / 2, 0.012, j * B);
    m.receiveShadow = true;
    group.add(m);
  }
  for (let i = 0; i < NX; i++) {
    const h = MAX_Z + 2 * HALF_ASPH;
    const g = new THREE.PlaneGeometry(HALF_ASPH * 2, h).rotateX(-Math.PI / 2);
    scaleUV(g, (HALF_ASPH * 2) / 6, h / 6);
    const m = new THREE.Mesh(g, asphaltMat);
    m.position.set(i * B, 0.016, MAX_Z / 2);
    m.receiveShadow = true;
    group.add(m);
  }
  {
    const geos: THREE.BufferGeometry[] = [];
    for (let bi = 0; bi < NX - 1; bi++)
      for (let bj = 0; bj < NZ - 1; bj++) {
        const s = B - 2 * HALF_ASPH;
        const g = new THREE.BoxGeometry(s, 0.16, s);
        scaleUV(g, s / 2, s / 2);
        g.translate((bi + 0.5) * B, 0.08, (bj + 0.5) * B);
        geos.push(g);
      }
    const m = new THREE.Mesh(mergeGeometries(geos)!, pavingMat);
    m.receiveShadow = true;
    group.add(m);
    // park çimleri
    for (let bi = 0; bi < NX - 1; bi++) {
      const s = B - 2 * HALF_ROAD;
      const g = new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2);
      scaleUV(g, s / 5, s / 5);
      const gm = new THREE.Mesh(g, grassMat);
      gm.position.set((bi + 0.5) * B, 0.17, 3.5 * B);
      gm.receiveShadow = true;
      group.add(gm);
    }
  }
  // Sahil şeridi ve deniz
  const prom = new THREE.Mesh(new THREE.BoxGeometry(MAX_X + 80, 0.5, 24), pavingMat);
  scaleUV(prom.geometry, (MAX_X + 80) / 2, 12);
  prom.position.set(MAX_X / 2, 0.0, MAX_Z + HALF_ROAD + 12 - 0.05);
  prom.receiveShadow = true;
  group.add(prom);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(MAX_X + 80, 3, 1), gray(0x8c8a84, 0.9));
  wall.position.set(MAX_X / 2, -1.4, MAX_Z + HALF_ROAD + 24.4);
  group.add(wall);
  const waterTex = toTex(waterTexture(), 80, 80);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 3000), new THREE.MeshStandardMaterial({ map: waterTex, color: 0xb8d8e8, roughness: 0.12, metalness: 0.15, envMapIntensity: 1.2 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(MAX_X / 2, -1.0, MAX_Z + HALF_ROAD + 25 + 1500);
  group.add(water);
  // korkuluk
  {
    const ms: THREE.Matrix4[] = [];
    for (let x = -30; x <= MAX_X + 30; x += 2.5) ms.push(mat4(x, 0.75, MAX_Z + HALF_ROAD + 23.6, 0, 0.06, 1.0, 0.06));
    const rail = makeInstanced(new THREE.BoxGeometry(1, 1, 1), gray(0x555a60, 0.5, 0.6), ms);
    group.add(rail);
    const top = new THREE.Mesh(new THREE.BoxGeometry(MAX_X + 60, 0.06, 0.06), gray(0x555a60, 0.5, 0.6));
    top.position.set(MAX_X / 2, 1.25, MAX_Z + HALF_ROAD + 23.6);
    group.add(top);
  }

  // ---------- Yol çizgileri ----------
  {
    const dashes: THREE.Matrix4[] = [];
    const solids: THREE.Matrix4[] = [];
    const zebra: THREE.Matrix4[] = [];
    const stopL: THREE.Matrix4[] = [];
    forEachEdge((e) => {
      const d = DIRV[e.dir];
      const yaw = Math.atan2(d.x, d.z); // uzun eksen Z
      for (let s = 14; s < B - 12; s += 8) {
        const p = edgePoint(e, s + 1.5, 0);
        dashes.push(mat4(p.x, 0.03, p.z, yaw, 0.15, 0.01, 3));
      }
      for (const lat of [-3.55, 3.55]) {
        const p = edgePoint(e, B / 2, lat);
        solids.push(mat4(p.x, 0.03, p.z, yaw, 0.1, 0.01, B - 22));
      }
    });
    for (let n = 0; n < NX * NZ; n++) {
      const np = nodePos(n);
      outgoing(n, true).forEach((e) => {
        const d = DIRV[e.dir];
        const r = rightOf(e.dir);
        const yaw = Math.atan2(d.x, d.z);
        for (let l = -4.7; l <= 4.8; l += 1.0) {
          zebra.push(mat4(np.x + d.x * 6.9 + r.x * l, 0.032, np.z + d.z * 6.9 + r.z * l, yaw, 0.5, 0.01, 2.6));
        }
        // gelen araçların şeridi: yönü tersi
        const inDir = (e.dir + 2) % 4;
        const ir = rightOf(inDir);
        const sx = np.x + d.x * 9.6 + ir.x * LANE_OFF;
        const sz = np.z + d.z * 9.6 + ir.z * LANE_OFF;
        stopL.push(mat4(sx, 0.033, sz, yaw + Math.PI / 2, 0.35, 0.01, 3.3));
      });
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    group.add(makeInstanced(unit, markMat, dashes, undefined, false));
    group.add(makeInstanced(unit, markMat, solids, undefined, false));
    group.add(makeInstanced(unit, markMat, zebra, undefined, false));
    group.add(makeInstanced(unit, markMat, stopL, undefined, false));
  }

  // ---------- Binalar ----------
  const facadeMats: Record<string, THREE.MeshStandardMaterial> = {};
  const buckets: Record<string, THREE.BufferGeometry[]> = {};
  for (const k of Object.keys(FAC)) {
    const t = facadeTextures(FAC[k]);
    const m = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: 0.88 });
    facadeMats[k] = m;
    regNight(m, 1.25);
    buckets[k] = [];
  }
  const roofGeos: THREE.BufferGeometry[] = [];
  const balconyM: THREE.Matrix4[] = [];
  const balconyC: number[] = [];
  const acM: THREE.Matrix4[] = [];
  const dishM: THREE.Matrix4[] = [];
  const awnM: THREE.Matrix4[] = [];
  const awnC: number[] = [];
  const shopBuckets = new Map<string, { cfg: ShopCfg; geos: THREE.BufferGeometry[] }>();
  const shopCache = new Map<string, THREE.MeshStandardMaterial>();
  const colorize = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const tmpC = new THREE.Color();

  interface Lot { cx: number; cz: number; w: number; d: number; floors: number; face: number; variant: string; shop?: boolean; fh: number; balcony: number; shopSet: string | null; noRoof?: boolean }
  function addBuilding(l: Lot) {
    const h = l.floors * l.fh + (l.floors === 1 ? 0.5 : 0);
    const sx = l.face % 2 === 0 ? l.w : l.d;
    const sz = l.face % 2 === 0 ? l.d : l.w;
    const g = new THREE.BoxGeometry(sx, h, sz);
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        let su = 0.1, sv = 0.1;
        if (f < 2) { su = sz / 14; sv = h / 6; }
        else if (f >= 4) { su = sx / 14; sv = h / 6; }
        uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      }
    g.translate(l.cx, h / 2, l.cz);
    const v = 0.88 + rng() * 0.12;
    tmpC.setRGB(v, v * (0.97 + rng() * 0.05), v * (0.94 + rng() * 0.08));
    colorize(g, tmpC);
    buckets[l.variant].push(g);
    addCol({ minx: l.cx - sx / 2, maxx: l.cx + sx / 2, minz: l.cz - sz / 2, maxz: l.cz + sz / 2, tag: 'bina' });
    // çatı
    if (!l.noRoof) {
      const r = new THREE.BoxGeometry(sx + 0.3, 0.5, sz + 0.3);
      r.translate(l.cx, h + 0.25, l.cz);
      colorize(r, tmpC.setRGB(0.32, 0.31, 0.3));
      roofGeos.push(r);
      if (rng() < 0.5 && l.floors > 1) {
        const t = new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10);
        t.translate(l.cx + (rng() - 0.5) * sx * 0.5, h + 1.3, l.cz + (rng() - 0.5) * sz * 0.5);
        colorize(t, tmpC.setRGB(0.55, 0.55, 0.56));
        roofGeos.push(t);
      }
      if (rng() < 0.35) dishM.push(mat4(l.cx + (rng() - 0.5) * sx * 0.6, h + 0.8, l.cz + (rng() - 0.5) * sz * 0.6, rng() * 6, 1, 1, 1, -0.5));
    }
    // ön cephe detayları
    const n = DIRV[l.face];
    const frontOff = l.d / 2;
    const yaw = Math.atan2(n.x, n.z);
    const t = { x: -n.z, z: n.x };
    const nb = Math.max(1, Math.floor(l.w / 3.5));
    for (let f = 1; f < l.floors; f++)
      for (let b = 0; b < nb; b++) {
        const off = (b - (nb - 1) / 2) * 3.5;
        const px = l.cx + n.x * (frontOff + 0.02) + t.x * off;
        const pz = l.cz + n.z * (frontOff + 0.02) + t.z * off;
        const r = rng();
        if (r < l.balcony * 0.5 && balconyM.length < 2600) {
          balconyM.push(mat4(px, f * l.fh + 0.05, pz, yaw));
          balconyC.push(pickR([0xcfc8b8, 0xb5b0a4, 0xddd6c6, 0x9a948a]));
          if (rng() < 0.35) dishM.push(mat4(px + n.x * 0.9 + t.x * 0.5, f * l.fh + 1.1, pz + n.z * 0.9 + t.z * 0.5, yaw, 1, 1, 1, -0.25));
        } else if (r < l.balcony * 0.5 + 0.1 && acM.length < 900) {
          acM.push(mat4(px + n.x * 0.15 + t.x * 0.9, f * l.fh + 0.6, pz + n.z * 0.15 + t.z * 0.9, yaw));
        }
      }
    // dükkânlar
    if (l.shop && l.shopSet) {
      const nMod = Math.max(1, Math.floor((l.w - 0.8) / 6.3));
      const list = SHOPS[l.shopSet];
      for (let k = 0; k < nMod; k++) {
        const base = pickR(list);
        const shut = rng() < 0.12;
        const cfg: ShopCfg = { ...base, shutter: shut };
        const key = base.name + (shut ? '#k' : '');
        if (!shopBuckets.has(key)) shopBuckets.set(key, { cfg, geos: [] });
        const off = (k - (nMod - 1) / 2) * 6.3;
        const pg = new THREE.PlaneGeometry(6, 3.2);
        pg.rotateY(yaw);
        pg.translate(l.cx + n.x * (frontOff + 0.04) + t.x * off, 1.75, l.cz + n.z * (frontOff + 0.04) + t.z * off);
        shopBuckets.get(key)!.geos.push(pg);
        if (!shut && rng() < 0.7 && l.shopSet !== 'SN') {
          awnM.push(mat4(l.cx + n.x * (frontOff + 0.6) + t.x * off, 3.05, l.cz + n.z * (frontOff + 0.6) + t.z * off, yaw, 1, 1, 1, 0.28));
          awnC.push(pickR(AWNING_COLORS));
        }
      }
    }
  }
  function splitSpan(a0: number, a1: number, wmin: number, wmax: number) {
    const res: [number, number][] = [];
    let p = a0;
    while (a1 - p > 0.01) {
      let w = rr(wmin, wmax);
      if (a1 - p - w < wmin * 0.8) w = a1 - p;
      res.push([p, p + w]);
      p += w;
    }
    return res;
  }
  const treeList: { x: number; z: number }[] = [];
  const faceSigns: { tex: THREE.Texture; w: number; h: number; x: number; y: number; z: number; ry: number }[] = [];
  function ring(bi: number, bj: number, code: string, sides: { n: boolean; e: boolean; s: boolean; w: boolean }, ov: Partial<Record<'n' | 'e' | 's' | 'w', (lots: Lot[]) => Lot[] | void>> = {}) {
    const st = STYLE[code] || STYLE.YM;
    const x0 = bi * B + HALF_ROAD, x1 = (bi + 1) * B - HALF_ROAD, z0 = bj * B + HALF_ROAD, z1 = (bj + 1) * B - HALF_ROAD;
    const dN = rr(...st.depth), dS = rr(...st.depth), dW = rr(...st.depth), dE = rr(...st.depth);
    const mk = (cx: number, cz: number, w: number, d: number, face: number): Lot => ({
      cx, cz, w, d, face, floors: ri(...st.floors), variant: pickR(st.variants), fh: st.fh, balcony: st.balcony,
      shop: !!st.shop && rng() < st.shopP, shopSet: st.shop,
    });
    const side = (key: 'n' | 'e' | 's' | 'w', lots: Lot[]) => {
      const r = ov[key] ? ov[key]!(lots) : undefined;
      (r || lots).forEach(addBuilding);
    };
    if (sides.n) side('n', splitSpan(x0, x1, ...st.lotW).map(([a, b]) => mk((a + b) / 2, z0 + dN / 2, b - a, dN, 0)));
    if (sides.s) side('s', splitSpan(x0, x1, ...st.lotW).map(([a, b]) => mk((a + b) / 2, z1 - dS / 2, b - a, dS, 2)));
    const wz0 = z0 + (sides.n ? dN : 0), wz1 = z1 - (sides.s ? dS : 0);
    if (sides.w) side('w', splitSpan(wz0, wz1, ...st.lotW).map(([a, b]) => mk(x0 + dW / 2, (a + b) / 2, b - a, dW, 3)));
    if (sides.e) side('e', splitSpan(wz0, wz1, ...st.lotW).map(([a, b]) => mk(x1 - dE / 2, (a + b) / 2, b - a, dE, 1)));
    return { x0, x1, z0, z1, dN, dS, dW, dE };
  }
  const bigSign = (lot: Lot, text: string, bg: string, fg: string, w: number, hgt: number, y: number, off = 0, lines?: string[]) => {
    const tex = signTexture({ lines: lines || [text], bg, fg, w: 1024, h: Math.round(1024 * hgt / w), border: '#ffffff' });
    const n = DIRV[lot.face];
    const t = { x: -n.z, z: n.x };
    faceSigns.push({ tex, w, h: hgt, x: lot.cx + n.x * (lot.d / 2 + 0.1) + t.x * off, y, z: lot.cz + n.z * (lot.d / 2 + 0.1) + t.z * off, ry: Math.atan2(n.x, n.z) });
  };

  // blok başına üretim
  const fillers: { x: number; z: number }[] = [];
  for (let bi = 0; bi < NX - 1; bi++)
    for (let bj = 0; bj < NZ - 1; bj++) {
      const code = DISTRICTS[bj][bi];
      const all = { n: true, e: true, s: true, w: true };
      const x0 = bi * B + HALF_ROAD, x1 = (bi + 1) * B - HALF_ROAD, z0 = bj * B + HALF_ROAD, z1 = (bj + 1) * B - HALF_ROAD;
      if (code === 'PK') { park(bi, bj, x0, x1, z0, z1); continue; }
      if (code === 'PZ') { market(bi, bj, x0, x1, z0, z1); continue; }
      if (code === 'HS') {
        ring(bi, bj, 'HS', all, {
          w: (lots) => {
            const a = Math.min(...lots.map((l) => l.cz - l.w / 2));
            const b = Math.max(...lots.map((l) => l.cz + l.w / 2));
            const d = lots[0].d + 3;
            const big: Lot = { cx: x0 + d / 2, cz: (a + b) / 2, w: b - a, d, face: 3, floors: 7, variant: 'hospital', fh: 3.4, balcony: 0, shop: false, shopSet: null };
            bigSign(big, 'ŞEHİR HASTANESİ', '#1d5ea8', '#ffffff', 20, 2.6, 9.6);
            bigSign(big, 'ACİL', '#c8202a', '#ffffff', 5, 1.6, 4.2, -12);
            bigSign(big, 'ACİL', '#c8202a', '#ffffff', 5, 1.6, 4.2, 12);
            return [big];
          },
        });
        continue;
      }
      if (code === 'OT') { otogar(bi, bj, x0, x1, z0, z1); continue; }
      if (code === 'SN' && bi === 0 && bj === 2) { garageBlock(bi, bj, x0, x1, z0, z1); continue; }
      const r = ring(bi, bj, code, all, {
        w: (lots) => {
          if (code === 'UN' && bi === 3 && bj === 0) {
            const mid = lots[Math.floor(lots.length / 2)];
            mid.floors = 4; mid.variant = 'glass'; mid.shop = false;
            bigSign(mid, 'YENİKENT ÜNİVERSİTESİ', '#7a1f2b', '#ffffff', 18, 2.4, 4 * 3.4 - 2);
          }
          if (code === 'UN' && bi === 3 && bj === 0) return lots;
        },
        e: (lots) => {
          if (code === 'UN' && bi === 4 && bj === 0) { const m = lots[0]; bigSign(m, 'FEN FAKÜLTESİ', '#1d4f91', '#ffffff', 14, 2, m.floors * m.fh - 1.8); }
        },
        s: (lots) => {
          if (code === 'UN' && bi === 3 && bj === 0) { const m = lots[1] || lots[0]; bigSign(m, 'KÜTÜPHANE', '#3a3f4a', '#ffffff', 12, 1.8, m.floors * m.fh - 1.6); }
          if (code === 'SN' && bi === 3) { const m = lots[0]; bigSign(m, 'SANAYİ SİTESİ', '#d9a21b', '#222222', 12, 1.6, 4.3); }
        },
      });
      void r;
    }
  // dış çevre blokları (yalnız yola bakan taraf)
  for (let bj = 0; bj < NZ - 1; bj++) {
    ring(-1, bj, 'YM', { n: false, e: true, s: false, w: false });
    ring(NX - 1, bj, bj < 2 ? 'UN' : 'OT', { n: false, e: false, s: false, w: true });
  }
  for (let bi = 0; bi < NX - 1; bi++) ring(bi, -1, 'YM', { n: false, e: false, s: true, w: false });
  void fillers;

  // pazar
  function market(_bi: number, bj: number, x0: number, x1: number, z0: number, z1: number) {
    const counter: THREE.Matrix4[] = [];
    const awn: THREE.Matrix4[] = [];
    const awnCol: number[] = [];
    const crates: THREE.Matrix4[] = [];
    const crateCol: number[] = [];
    for (let x = x0 + 9; x < x1 - 8; x += 13)
      for (let z = z0 + 9; z < z1 - 6; z += 10) {
        if (Math.abs(x - (x0 + x1) / 2) < 5) continue;
        counter.push(mat4(x, 0.5, z, 0, 4.2, 1, 1.6));
        awn.push(mat4(x, 2.55, z, 0, 4.8, 1, 2.6));
        awnCol.push(pickR(AWNING_COLORS));
        addCol({ minx: x - 2.1, maxx: x + 2.1, minz: z - 0.9, maxz: z + 0.9, tag: 'tezgah' });
        for (let c = 0; c < 4; c++) { crates.push(mat4(x - 1.5 + c, 1.15, z, 0, 0.5, 0.3, 0.5)); crateCol.push(pickR([0xc84b2a, 0x7aa83a, 0xe0a82a, 0x8a5a2b, 0xd0452a])); }
      }
    const box = new THREE.BoxGeometry(1, 1, 1);
    group.add(makeInstanced(box, gray(0x8a7a68, 0.9, 0), counter));
    const tent = new THREE.BoxGeometry(1, 0.06, 1);
    const tm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
    group.add(makeInstanced(tent, tm, awn, awnCol));
    group.add(makeInstanced(box, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), crates, crateCol));
    const poleM: THREE.Matrix4[] = [];
    for (let x = x0 + 9; x < x1 - 8; x += 13)
      for (let z = z0 + 9; z < z1 - 6; z += 10) {
        if (Math.abs(x - (x0 + x1) / 2) < 5) continue;
        for (const sx of [-2.2, 2.2]) for (const sz of [-1.2, 1.2]) poleM.push(mat4(x + sx, 1.3, z + sz, 0, 0.06, 2.6, 0.06));
      }
    group.add(makeInstanced(box, gray(0x555555, 0.5, 0.6), poleM));
    if (bj === 2) {
      const tex = signTexture({ lines: ['PAZAR MEYDANI', 'Salı ve Cumartesi günleri kurulur'], bg: '#2f6b3a', fg: '#ffffff', w: 1024, h: 200, border: '#ffffff', sizes: [90, 40] });
      faceSigns.push({ tex, w: 12, h: 2.3, x: (x0 + x1) / 2, y: 4.4, z: z0 + 2, ry: Math.PI });
      for (const sx of [-6, 6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 8), gray(0x444444)); p.position.set((x0 + x1) / 2 + sx, 2.5, z0 + 2); group.add(p); }
    }
  }
  // park
  function park(bi: number, _bj: number, x0: number, x1: number, z0: number, z1: number) {
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    // yürüyüş yolları
    const pathG = new THREE.PlaneGeometry(3, z1 - z0 - 6).rotateX(-Math.PI / 2);
    scaleUV(pathG, 1, 10);
    const p1 = new THREE.Mesh(pathG, pavingMat);
    p1.position.set(cx, 0.19, cz);
    group.add(p1);
    const p2g = new THREE.PlaneGeometry(x1 - x0 - 6, 3).rotateX(-Math.PI / 2);
    scaleUV(p2g, 10, 1);
    const p2 = new THREE.Mesh(p2g, pavingMat);
    p2.position.set(cx, 0.185, cz);
    group.add(p2);
    if (bi === 2) {
      // çay bahçesi
      const lot: Lot = { cx, cz: cz - 14, w: 14, d: 8, face: 2, floors: 1, variant: 'plasterA', fh: 3.4, balcony: 0, shop: true, shopSet: 'EM' };
      addBuilding(lot);
      bigSign(lot, 'SAHİL ÇAY BAHÇESİ', '#2d6a8a', '#ffffff', 10, 1.4, 3.9);
    }
    if (bi === 1) {
      const tex = signTexture({ lines: ['SAHİL PARKI', 'Sabah 06.00 - Gece 23.00'], bg: '#24624a', fg: '#ffffff', w: 1024, h: 200, border: '#fff', sizes: [100, 40] });
      faceSigns.push({ tex, w: 9, h: 1.8, x: cx + 8, y: 2.5, z: z0 + 1, ry: Math.PI });
    }
    // bank
    for (const k of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.5), gray(0x6a4a2a, 0.8, 0));
      b.position.set(cx + 3 + k * 0, 0.45, cz + k * 12);
      b.castShadow = true;
      group.add(b);
    }
    // ağaçlar
    for (let k = 0; k < (quality > 0 ? 16 : 9); k++) {
      const x = rr(x0 + 4, x1 - 4), z = rr(z0 + 4, z1 - 4);
      if (Math.abs(x - cx) < 4 || Math.abs(z - cz) < 4) continue;
      if (bi === 2 && Math.abs(z - (cz - 14)) < 8 && Math.abs(x - cx) < 10) continue;
      treeList.push({ x, z });
    }
  }
  // otogar
  function otogar(bi: number, bj: number, _x0: number, x1: number, z0: number, z1: number) {
    ring(bi, bj, 'OT', { n: true, e: false, s: true, w: true });
    // terminal: doğu tarafta 14 m geride
    const tz = (z0 + z1) / 2;
    const term: Lot = { cx: x1 - 14 - 8, cz: tz, w: 56, d: 16, face: 1, floors: 2, variant: 'concrete', fh: 4, balcony: 0, shop: false, shopSet: null };
    addBuilding(term);
    bigSign(term, 'YENİKENT OTOGARI', '#14507f', '#ffffff', 22, 2.8, 7.2);
    // saçak
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 54), gray(0x8f959a, 0.6, 0.4));
    canopy.position.set(x1 - 14 + 0.5 - 4, 4.6, tz);
    canopy.castShadow = true;
    group.add(canopy);
    const pm: THREE.Matrix4[] = [];
    for (let z = tz - 25; z <= tz + 25; z += 10) pm.push(mat4(x1 - 14 + 0.5 + 3.4 - 8, 2.3, z, 0, 0.3, 4.6, 0.3));
    group.add(makeInstanced(new THREE.BoxGeometry(1, 1, 1), gray(0x6a7076, 0.6, 0.5), pm));
    // şehirlerarası otobüsler
    const inst = makeCarInstancer('bus', 6);
    const cols = [0xf2f2f2, 0xdfe6ee, 0xe9e3d4];
    const mats: THREE.Matrix4[] = [];
    const bz = [tz - 20, tz + 3];
    bz.forEach((z, i) => {
      const x = x1 - 5.5;
      mats.push(mat4(x, 0, z, Math.PI / 2));
      inst.body.setColorAt(i, tmpC.setHex(cols[i % 3]));
      addCol({ minx: x - 1.4, maxx: x + 1.4, minz: z - 5.4, maxz: z + 5.4, tag: 'otobus' });
    });
    mats.forEach((m, i) => { inst.body.setMatrixAt(i, m); inst.lights.setMatrixAt(i, m); });
    inst.body.count = inst.lights.count = mats.length;
    inst.body.instanceMatrix.needsUpdate = inst.lights.instanceMatrix.needsUpdate = true;
    if (inst.body.instanceColor) inst.body.instanceColor.needsUpdate = true;
    group.add(inst.body, inst.lights);
    // taksi durağı
    const tx = makeCarInstancer('taxi', 4);
    [tz + 18, tz + 23].forEach((z, i) => {
      const m = mat4(x1 - 5, 0, z, Math.PI / 2);
      tx.body.setMatrixAt(i, m); tx.lights.setMatrixAt(i, m); tx.body.setColorAt(i, tmpC.setHex(0xf2c200));
      addCol({ minx: x1 - 6, maxx: x1 - 4, minz: z - 2.4, maxz: z + 2.4, tag: 'taksi' });
    });
    tx.body.count = tx.lights.count = 2;
    tx.body.instanceMatrix.needsUpdate = tx.lights.instanceMatrix.needsUpdate = true;
    if (tx.body.instanceColor) tx.body.instanceColor.needsUpdate = true;
    group.add(tx.body, tx.lights);
    const ts = signTexture({ lines: ['TAKSİ'], bg: '#f2c200', fg: '#111', w: 256, h: 100, border: '#111' });
    faceSigns.push({ tex: ts, w: 2.4, h: 0.9, x: x1 - 6.5, y: 3, z: tz + 15, ry: Math.PI / 2 });
    const tp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), gray(0x333333));
    tp.position.set(x1 - 6.5, 1.7, tz + 15);
    group.add(tp);
  }
  // garaj bloğu
  function garageBlock(bi: number, bj: number, x0: number, x1: number, z0: number, z1: number) {
    const st = STYLE.SN;
    const dN = 26;
    ring(bi, bj, 'SN', { n: false, e: true, s: true, w: true });
    // kuzey: normal sanayi dükkânları + garaj
    const mk = (cx: number, w: number, d: number, cz: number): Lot => ({ cx, cz, w, d, face: 0, floors: 2, variant: 'metal', fh: st.fh, balcony: 0, shop: true, shopSet: 'SN' });
    addBuilding(mk(x0 + 7, 14, dN, z0 + dN / 2));
    const gar: Lot = { cx: x0 + 33, cz: z0 + 12 + 7, w: 38, d: 14, face: 0, floors: 1, variant: 'metal', fh: 4.6, balcony: 0, shop: false, shopSet: null };
    addBuilding(gar);
    bigSign(gar, 'USTA OTO SERVİS', '#14507f', '#ffffff', 14, 2, 4.2, -8);
    bigSign(gar, 'AKARYAKIT', '#c8202a', '#ffffff', 8, 1.6, 4.2, 8);
    addBuilding(mk(x0 + 72 - 7 + 0.0, 14, dN, z0 + dN / 2));
    // saçak ve pompalar
    const cx = SERVICE_POS.x;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 7), gray(0xd9dde0, 0.5, 0.3));
    canopy.position.set(cx, 4.8, z0 + 4.2);
    canopy.castShadow = true;
    group.add(canopy);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(18.1, 0.5, 7.1), gray(0xc8202a, 0.5, 0.2));
    strip.position.set(cx, 4.55, z0 + 4.2);
    group.add(strip);
    for (const sx of [-8, 8]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.6, 0.4), gray(0x9aa0a5, 0.5, 0.5));
      p.position.set(cx + sx, 2.3, z0 + 6.5);
      group.add(p);
      addCol({ minx: cx + sx - 0.3, maxx: cx + sx + 0.3, minz: z0 + 6.2, maxz: z0 + 6.8, tag: 'direk' });
    }
    [-3.5, 3.5].forEach((sx, k) => {
      const t = signTexture({ lines: [k ? 'BENZİN' : 'MOTORİN'], bg: k ? '#1b7a43' : '#222', fg: '#fff', w: 256, h: 128, border: '#fff' });
      const pm = new THREE.MeshStandardMaterial({ color: 0xdadde0, roughness: 0.4, metalness: 0.3 });
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.5), pm);
      pump.position.set(cx + sx, 0.9, z0 + 4.2);
      pump.castShadow = true;
      group.add(pump);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshBasicMaterial({ map: t }));
      face.position.set(cx + sx, 1.2, z0 + 4.2 - 0.26);
      face.rotation.y = Math.PI;
      group.add(face);
      addCol({ minx: cx + sx - 0.4, maxx: cx + sx + 0.4, minz: z0 + 3.9, maxz: z0 + 4.5, tag: 'pompa' });
    });
    const pb = signTexture({ lines: ['Motorin 42,90 ₺/L', '(kurgusal fiyat)'], bg: '#101010', fg: '#ffd33a', w: 512, h: 200, border: '#ffd33a', sizes: [64, 30] });
    faceSigns.push({ tex: pb, w: 3.6, h: 1.4, x: cx - 10.5, y: 2.8, z: z0 + 1.2, ry: Math.PI });
    const pp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.5, 8), gray(0x333333));
    pp.position.set(cx - 10.5, 1.75, z0 + 1.2);
    group.add(pp);
    // yıkama alanı etiketi
    const wash = signTexture({ lines: ['OTO YIKAMA', 'Kaput · İç temizlik'], bg: '#1d6fb0', fg: '#fff', w: 512, h: 160, border: '#fff', sizes: [64, 30] });
    faceSigns.push({ tex: wash, w: 4, h: 1.25, x: cx + 11.5, y: 2.6, z: z0 + 1.2, ry: Math.PI });
    const wp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.3, 8), gray(0x333333));
    wp.position.set(cx + 11.5, 1.65, z0 + 1.2);
    group.add(wp);
    void x1; void z1; void bi; void bj;
  }

  // yoğunlaştırılmış bina meshleri
  for (const k of Object.keys(buckets)) {
    if (!buckets[k].length) continue;
    const m = new THREE.Mesh(mergeGeometries(buckets[k])!, facadeMats[k]);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  if (roofGeos.length) {
    const rm = new THREE.Mesh(mergeGeometries(roofGeos)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    rm.castShadow = true;
    rm.receiveShadow = true;
    group.add(rm);
  }
  // dükkân cepheleri
  shopBuckets.forEach(({ cfg, geos }, key) => {
    if (!shopCache.has(key)) {
      const t = shopTexture(cfg);
      const m = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.6 });
      regNight(m, 1.3, 0.12);
      shopCache.set(key, m);
    }
    group.add(new THREE.Mesh(mergeGeometries(geos)!, shopCache.get(key)!));
  });
  // balkon, klima, çanak, tente
  {
    const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(1.9, 0.12, 1.2).translate(0, 0, 0.6), new THREE.BoxGeometry(1.9, 0.05, 0.05).translate(0, 1.0, 1.15)];
    for (let k = -4; k <= 4; k++) parts.push(new THREE.BoxGeometry(0.03, 1.0, 0.03).translate(k * 0.22, 0.5, 1.15));
    parts.push(new THREE.BoxGeometry(0.05, 1.0, 1.15).translate(-0.93, 0.5, 0.6), new THREE.BoxGeometry(0.05, 1.0, 1.15).translate(0.93, 0.5, 0.6));
    const bg = mergeGeometries(parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; return q; }))!;
    group.add(makeInstanced(bg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), balconyM, balconyC));
    group.add(makeInstanced(new THREE.BoxGeometry(0.8, 0.5, 0.35), gray(0xe2e2dd, 0.6, 0.1), acM));
    const dishG = new THREE.SphereGeometry(0.34, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.4).rotateX(Math.PI / 2);
    group.add(makeInstanced(dishG, new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), dishM));
    const awnG = new THREE.BoxGeometry(5.8, 0.06, 1.3);
    group.add(makeInstanced(awnG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), awnM, awnC));
  }
  // büyük tabelalar
  for (const s of faceSigns) {
    const m = new THREE.MeshStandardMaterial({ map: s.tex, emissiveMap: s.tex, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.5, side: THREE.DoubleSide });
    regNight(m, 0.9, 0.05);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), m);
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = s.ry;
    group.add(mesh);
  }

  // ---------- Ağaçlar, sokak mobilyası ----------
  forEachEdge((e) => {
    for (const side of [-1, 1]) {
      for (let s = 16; s < B - 10; s += 15) {
        const p = edgePoint(e, s + rr(-1, 1), side * 6.2);
        const code = codeAt(edgePoint(e, s, side * 12).x, edgePoint(e, s, side * 12).z);
        const st = STYLE[code];
        if (!st || rng() > st.tree * 0.55) continue;
        treeList.push(p);
      }
    }
  });
  {
    const stopNear = (x: number, z: number) => STOPS.some((st) => Math.hypot(st.pos.x - x, st.pos.z - z) < 9);
    const list = treeList.filter((t) => !stopNear(t.x, t.z));
    const trunkM = list.map((t) => mat4(t.x, 1.1, t.z, 0, 1, 1, 1));
    const canM = list.map((t) => { const s = rr(0.8, 1.25); return mat4(t.x, 3.6 * s, t.z, rr(0, 6), 1.4 * s, 1.15 * s, 1.4 * s); });
    group.add(makeInstanced(new THREE.CylinderGeometry(0.1, 0.16, 2.2, 7), gray(0x4b3826, 1, 0), trunkM));
    group.add(makeInstanced(new THREE.IcosahedronGeometry(1.6, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), canM, list.map(() => pickR(TREE_GREENS))));
  }
  // sokak lambaları
  const lampHeads: THREE.Matrix4[] = [];
  const lampPoles: THREE.Matrix4[] = [];
  const pools: THREE.Matrix4[] = [];
  forEachEdge((e) => {
    [20, 45, 70].forEach((s, k) => {
      const side = k % 2 ? 1 : -1;
      const p = edgePoint(e, s, side * 5.9);
      const toward = { x: -rightOf(e.dir).x * side, z: -rightOf(e.dir).z * side };
      const yaw = Math.atan2(-toward.z, toward.x);
      lampPoles.push(mat4(p.x, 0, p.z, yaw));
      lampHeads.push(mat4(p.x + toward.x * 1.3, 6.95, p.z + toward.z * 1.3, yaw));
      pools.push(mat4(p.x + toward.x * 1.3, 0.05, p.z + toward.z * 1.3, 0, 12, 1, 12));
    });
  });
  const poleParts = mergeGeometries([new THREE.CylinderGeometry(0.06, 0.09, 7, 8).translate(0, 3.5, 0), new THREE.BoxGeometry(1.4, 0.08, 0.08).translate(0.7, 7.0, 0)].map((g) => g.toNonIndexed()))!;
  group.add(makeInstanced(poleParts, gray(0x5a5f64, 0.6, 0.5), lampPoles));
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x777777 });
  group.add(makeInstanced(new THREE.BoxGeometry(0.6, 0.1, 0.28), lampMat, lampHeads, undefined, false));
  const poolMat = new THREE.MeshBasicMaterial({ map: toTex(glowTexture()), color: 0xffd7a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  group.add(makeInstanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, pools, undefined, false));

  // trafik ışıkları (kavşak köşeleri)
  const lampCount = NX * NZ * 4 * 2 * 3;
  const lampInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), lampCount);
  lampInst.frustumCulled = false;
  const headMs: THREE.Matrix4[] = [];
  const poleMs: THREE.Matrix4[] = [];
  {
    const dummy = new THREE.Object3D();
    for (let n = 0; n < NX * NZ; n++) {
      const np = nodePos(n);
      for (let c = 0; c < 4; c++) {
        const sx = c % 2 ? 1 : -1, sz = c < 2 ? 1 : -1;
        const px = np.x + sx * 8.0, pz = np.z + sz * 8.0;
        poleMs.push(mat4(px, 2.0, pz, 0, 0.1, 4.0, 0.1));
        for (let a = 0; a < 2; a++) {
          // a=0: kuzey-güney trafiği (z ekseni): baş ±z'ye bakar. a=1: x ekseni
          const fx = a === 1 ? sx : 0, fz = a === 0 ? sz : 0;
          const yaw = Math.atan2(fx, fz);
          const hx = px + (a === 1 ? sx * 0.0 : 0), hz = pz;
          headMs.push(mat4(hx + fx * 0.2, 4.4 + a * 0.0, hz + fz * 0.2 + (a === 0 ? 0 : 0), yaw, 0.34, 1.0, 0.3));
          for (let k = 0; k < 3; k++) {
            dummy.position.set(hx + fx * 0.38, 4.4 + 0.3 - k * 0.3, hz + fz * 0.38);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            lampInst.setMatrixAt(((n * 4 + c) * 2 + a) * 3 + k, dummy.matrix);
          }
        }
      }
    }
    group.add(makeInstanced(new THREE.BoxGeometry(1, 1, 1), gray(0x2a2a2a, 0.6, 0.4), poleMs));
    group.add(makeInstanced(new THREE.BoxGeometry(1, 1, 1), gray(0x111111, 0.6, 0.2), headMs));
    group.add(lampInst);
    lampInst.instanceMatrix.needsUpdate = true;
    const c0 = new THREE.Color(0x222222);
    for (let i = 0; i < lampCount; i++) lampInst.setColorAt(i, c0);
  }
  const lastLight = new Int8Array(NX * NZ * 2).fill(-1);
  const LB = [new THREE.Color(1, 0.12, 0.1), new THREE.Color(1, 0.7, 0.05), new THREE.Color(0.1, 1, 0.35)];
  const LD = LB.map((c) => c.clone().multiplyScalar(0.08));
  // lamba k: 0=kırmızı 1=sarı 2=yeşil (yukarıdan aşağıya)
  const stateToLamp = [2, 1, 0];

  // sokak levhaları
  {
    const tcache = new Map<string, THREE.MeshStandardMaterial>();
    const sm = (name: string) => {
      if (!tcache.has(name)) {
        const t = signTexture({ lines: [name], bg: '#1b4f8f', fg: '#ffffff', w: 512, h: 96, border: '#fff', sizes: [44] });
        tcache.set(name, new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.0 }));
        regNight(tcache.get(name)!, 0.5, 0);
      }
      return tcache.get(name)!;
    };
    for (let n = 0; n < NX * NZ; n++) {
      const np = nodePos(n);
      const i = n % NX, j = Math.floor(n / NX);
      const m1 = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), sm(H_NAMES[j]));
      m1.position.set(np.x + 8.0, 3.4, np.z + 8.0);
      m1.rotation.y = Math.PI / 2;
      group.add(m1);
      const m2 = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), sm(V_NAMES[i]));
      m2.position.set(np.x - 8.0, 3.4, np.z - 8.0);
      group.add(m2);
    }
    // trafik tabelaları
    const kinds: ('hiz' | 'dur' | 'parkyok' | 'yaya')[] = ['hiz', 'parkyok', 'yaya', 'dur'];
    const mats = kinds.map((k) => new THREE.MeshStandardMaterial({ map: roundSignTexture(k), roughness: 0.4, metalness: 0.2 }));
    const mm = new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.5, metalness: 0.6 });
    let cnt = 0;
    forEachEdge((e) => {
      if (cnt > 40) return;
      const k = Math.floor(rng() * kinds.length);
      const s = rr(14, 30);
      const p = edgePoint(e, s, 6.0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), mm);
      pole.position.set(p.x, 1.3, p.z);
      group.add(pole);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), mats[k]);
      const d = DIRV[e.dir];
      sg.position.set(p.x - d.x * 0.06, 2.4, p.z - d.z * 0.06);
      sg.rotation.y = Math.atan2(-d.x, -d.z);
      group.add(sg);
      cnt++;
    });
  }
  // çöp kovaları, korumalar ve pano kutuları
  {
    const bins: THREE.Matrix4[] = [];
    const bol: THREE.Matrix4[] = [];
    const utils: THREE.Matrix4[] = [];
    for (let n = 0; n < NX * NZ; n++) {
      const np = nodePos(n);
      for (let c = 0; c < 4; c++) {
        const sx = c % 2 ? 1 : -1, sz = c < 2 ? 1 : -1;
        if (rng() < 0.5) bins.push(mat4(np.x + sx * 6.6, 0.55, np.z + sz * 7.9, 0, 0.5, 0.9, 0.5));
        bol.push(mat4(np.x + sx * 5.7, 0.4, np.z + sz * 5.9, 0, 0.12, 0.8, 0.12), mat4(np.x + sx * 7.4, 0.4, np.z + sz * 5.7, 0, 0.12, 0.8, 0.12));
        if (rng() < 0.35) utils.push(mat4(np.x + sx * 8.0, 0.75, np.z + sz * 6.0, 0, 0.5, 1.2, 0.9));
      }
    }
    group.add(makeInstanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), gray(0x2f5d3a, 0.7, 0.2), bins));
    group.add(makeInstanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), gray(0xe0b520, 0.6, 0.2), bol));
    group.add(makeInstanced(new THREE.BoxGeometry(1, 1, 1), gray(0x8f9498, 0.7, 0.3), utils));
  }

  // ---------- Duraklar ----------
  STOPS.forEach((st) => {
    const g = frame(st.edge, st.s);
    // sarı durak çizgisi
    const mk = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.6).rotateX(-Math.PI / 2), yellowMat);
    mk.position.set(0, 0.034, 4.7);
    g.add(mk);
    const tex = signTexture({ lines: ['DURAK'], bg: '#e0b520', fg: '#222', w: 256, h: 64 });
    const tg = new THREE.PlaneGeometry(3.4, 0.9).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
    const tm = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    tm.position.set(0, 0.04, 3.9);
    g.add(tm);
    if (st.kind === 'start') return;
    // durak sundurması
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d4, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.3 });
    const metal = gray(0x3d4a56, 0.5, 0.6);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 1.5), metal);
    roof.position.set(0, 2.5, 7.6);
    roof.castShadow = true;
    g.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.05), glass);
    back.position.set(0, 1.4, 8.2);
    g.add(back);
    for (const sx of [-1.7, 1.7]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.08), metal);
      p.position.set(sx, 1.25, 7.0);
      g.add(p);
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 1.2), glass);
      sp.position.set(sx, 1.4, 7.6);
      g.add(sp);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.4), gray(0x6a4a2a, 0.8, 0));
    bench.position.set(0, 0.5, 7.9);
    g.add(bench);
    // levha direği
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), metal);
    pole.position.set(-3.2, 1.6, 6.0);
    g.add(pole);
    const ds = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshStandardMaterial({ map: roundSignTexture('durak'), roughness: 0.4, side: THREE.DoubleSide }));
    ds.position.set(-3.2, 2.85, 6.0);
    ds.rotation.y = Math.PI / 2;
    g.add(ds);
    const nameTex = signTexture({ lines: [st.name], bg: '#1b5fb5', fg: '#fff', w: 512, h: 100, border: '#fff', sizes: [48] });
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: nameTex, emissiveIntensity: 0.2 }));
    nm.position.set(-3.2, 2.35, 6.0);
    nm.rotation.y = Math.PI / 2;
    g.add(nm);
  });
  // çağıran yolcu noktaları (işaret levhası yok, sadece boş kaldırım) — rota üzerinde yeri belli
  void HAIL_SPOTS; void hailRouteS; void ROUTE_EDGES;

  // ---------- Yol çalışması ----------
  const closureEdge = edgeBetween(CLOSURE_A, CLOSURE_B)!;
  const blinkMats: THREE.MeshBasicMaterial[] = [];
  {
    const stripe = mkCanvas(128, 64);
    const x = stripe.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 128, 64);
    x.fillStyle = '#d6361f';
    for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 0); x.lineTo(i * 32 + 48, 64); x.lineTo(i * 32 + 32, 64); x.fill(); }
    const bm = new THREE.MeshStandardMaterial({ map: toTex(stripe), roughness: 0.7 });
    const signT = signTexture({ lines: ['YOL ÇALIŞMASI', 'Geçiş yoktur'], bg: '#f5b800', fg: '#111', w: 512, h: 220, border: '#111', sizes: [64, 40] });
    [14, B - 14].forEach((s, idx) => {
      const g = frame(closureEdge, s);
      for (let l = -5; l <= 5; l += 1.7) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 1.5), bm);
        b.position.set(0, 0.55, l);
        b.castShadow = true;
        g.add(b);
        if (Math.abs(l) < 4.5 && Math.round(l / 1.7) % 2 === 0) {
          const bmat = new THREE.MeshBasicMaterial({ color: 0xffb000 });
          blinkMats.push(bmat);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), bmat);
          lamp.position.set(0, 1.15, l);
          g.add(lamp);
        }
      }
      const sgn = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.0), new THREE.MeshStandardMaterial({ map: signT, roughness: 0.5, side: THREE.DoubleSide }));
      sgn.position.set(idx === 0 ? -0.3 : 0.3, 1.9, 0);
      sgn.rotation.y = Math.PI / 2;
      g.add(sgn);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), gray(0x444444));
      sp.position.set(idx === 0 ? -0.3 : 0.3, 1.2, 0);
      g.add(sp);
      const np = nodePos(CLOSURE_A);
      const d = DIRV[closureEdge.dir];
      const cx = np.x + d.x * s, cz = np.z + d.z * s;
      addCol({ minx: cx - 5.5, maxx: cx + 5.5, minz: cz - 0.6, maxz: cz + 0.6, tag: 'bariyer' });
    });
    // ortada kazı / iş makinesi
    const mid = frame(closureEdge, B / 2);
    const exc = new THREE.Mesh(new THREE.BoxGeometry(5, 1.4, 2.4), gray(0xe0a010, 0.6, 0.3));
    exc.position.set(0, 0.8, -1);
    exc.castShadow = true;
    mid.add(exc);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 0.3), gray(0xe0a010, 0.6, 0.3));
    arm.position.set(3, 2.2, -1);
    arm.rotation.z = 0.5;
    mid.add(arm);
    const pile = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.4, 8), gray(0x6e5a44, 1, 0));
    pile.position.set(0, 0.7, 2.5);
    mid.add(pile);
    const np = nodePos(CLOSURE_A);
    addCol({ minx: np.x - 6, maxx: np.x + 6, minz: np.z + B / 2 - 3, maxz: np.z + B / 2 + 3.5, tag: 'kazi' });
  }

  // ---------- Kasis, çukur, su birikintileri ----------
  const puddles: THREE.Mesh[] = [];
  {
    const sk = mkCanvas(128, 64);
    const x = sk.getContext('2d')!;
    x.fillStyle = '#e8c020';
    x.fillRect(0, 0, 128, 64);
    x.fillStyle = '#111';
    for (let i = 0; i < 8; i++) x.fillRect(i * 16, 0, 8, 64);
    const km = new THREE.MeshStandardMaterial({ map: toTex(sk), roughness: 0.7 });
    BUMPS.forEach((b) => {
      if (b.type === 'kasis') {
        const g = new THREE.Mesh(new THREE.BoxGeometry(b.axis === 'z' ? 10.8 : 3, 0.1, b.axis === 'z' ? 3 : 10.8), km);
        g.position.set(b.x, 0.06, b.z);
        group.add(g);
      } else {
        const g = new THREE.Mesh(new THREE.CircleGeometry(0.9, 12), new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 1 }));
        g.rotation.x = -Math.PI / 2;
        g.scale.set(1.4, 1, 1);
        g.position.set(b.x, 0.04, b.z);
        group.add(g);
      }
    });
    const pm = new THREE.MeshStandardMaterial({ color: 0x151a22, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0, envMapIntensity: 1.5, depthWrite: false });
    forEachEdge((e) => {
      if (rng() < 0.45) {
        const p = edgePoint(e, rr(20, 70), rr(-3, 3));
        const m = new THREE.Mesh(new THREE.CircleGeometry(rr(1.5, 3.2), 14), pm);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(rr(1, 1.8), 1, 1);
        m.position.set(p.x, 0.04, p.z);
        group.add(m);
        puddles.push(m);
      }
    });
    (puddles as any).mat = pm;
  }

  // ---------- Park halindeki araçlar ----------
  {
    const types: CarType[] = ['sedan', 'hatch', 'van', 'sedan', 'hatch'];
    const insts = new Map<CarType, { inst: ReturnType<typeof makeCarInstancer>; n: number }>();
    for (const t of new Set(types)) insts.set(t, { inst: makeCarInstancer(t, 260), n: 0 });
    forEachEdge((e) => {
      for (const side of [-1, 1]) {
        for (let s = 16; s < B - 16; s += 6.2) {
          const mid = edgePoint(e, s, side * 12);
          const st = STYLE[codeAt(mid.x, mid.z)];
          const prob = st ? st.parked : 0.2;
          if (rng() > prob * 0.6) continue;
          const p = edgePoint(e, s, side * 4.5);
          if (STOPS.some((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 14)) continue;
          if (e.a === CLOSURE_A && e.b === CLOSURE_B) continue;
          if (e.a === ROUTE_EDGES[0].a && e.b === ROUTE_EDGES[0].b) continue;
          if (Math.hypot(p.x - SERVICE_POS.x, p.z - SERVICE_POS.z) < 16) continue;
          const t = pickR(types);
          const rec = insts.get(t)!;
          if (rec.n >= 258) continue;
          const d = DIRV[e.dir];
          const hx = d.x * side, hz = d.z * side;
          const yaw = Math.atan2(-hx, -hz);
          const m = mat4(p.x, 0, p.z, yaw);
          rec.inst.body.setMatrixAt(rec.n, m);
          rec.inst.lights.setMatrixAt(rec.n, m);
          rec.inst.body.setColorAt(rec.n, tmpC.setHex(pickR(CAR_COLORS)));
          rec.n++;
          const dm = CAR_DIMS[t];
          const alongX = Math.abs(d.x) > 0.5;
          const hl = dm.L / 2, hw = dm.W / 2;
          addCol({ minx: p.x - (alongX ? hl : hw), maxx: p.x + (alongX ? hl : hw), minz: p.z - (alongX ? hw : hl), maxz: p.z + (alongX ? hw : hl), tag: 'park' });
        }
      }
    });
    insts.forEach(({ inst, n }) => {
      inst.body.count = inst.lights.count = n;
      inst.body.instanceMatrix.needsUpdate = inst.lights.instanceMatrix.needsUpdate = true;
      if (inst.body.instanceColor) inst.body.instanceColor.needsUpdate = true;
      group.add(inst.body, inst.lights);
    });
  }
  // ağaçlar için ek: park ağaçları treeList içinde zaten toplandı (üstteki bloktan önce).

  // ---------- Güncelleme fonksiyonları ----------
  const lampHeadMat = lampMat;
  return {
    group,
    colliders,
    query: (x, z, r) => grid.query(x, z, r),
    waterTex,
    setNight(n, cloud) {
      nightMats.forEach(({ mat, base, k }) => {
        if ('emissiveIntensity' in mat) (mat as THREE.MeshStandardMaterial).emissiveIntensity = base + n * k;
      });
      poolMat.opacity = n * 0.5;
      lampHeadMat.color.setRGB(0.45 + n * 0.55, 0.43 + n * 0.45, 0.4 + n * 0.2);
      void cloud;
    },
    setWet(w) {
      asphaltMat.roughness = 0.93 - w * 0.62;
      asphaltMat.color.setScalar(1 - w * 0.35);
      pavingMat.roughness = 0.9 - w * 0.45;
      pavingMat.color.setScalar(1 - w * 0.25);
      ((puddles as any).mat as THREE.MeshStandardMaterial).opacity = Math.min(0.85, w * 1.0);
    },
    update(dt, simT) {
      water.material.map!.offset.x += dt * 0.004;
      water.material.map!.offset.y += dt * 0.002;
      const blink = Math.floor(simT * 2.2) % 2 === 0;
      blinkMats.forEach((m, i) => m.color.setHex(blink === (i % 2 === 0) ? 0xffc030 : 0x4a3208));
      let ch = false;
      for (let n = 0; n < NX * NZ; n++)
        for (let a = 0; a < 2; a++) {
          const st = lightState(n, a, simT);
          const idx = n * 2 + a;
          if (lastLight[idx] === st) continue;
          lastLight[idx] = st;
          ch = true;
          const on = stateToLamp[st]; // yanan lamba
          for (let c = 0; c < 4; c++)
            for (let k = 0; k < 3; k++) lampInst.setColorAt(((n * 4 + c) * 2 + a) * 3 + k, k === on ? LB[k] : LD[k]);
        }
      if (ch && lampInst.instanceColor) lampInst.instanceColor.needsUpdate = true;
    },
  };
}
