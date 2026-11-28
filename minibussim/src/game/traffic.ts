import * as THREE from 'three';
import { B, HALF_ASPH, LANE_OFF, CORNER, NX, NZ, rand, clamp } from './constants';
import { Edge, DIRV, outgoing, edgePoint, lightState, redRemaining, nodePos, nodeId, nodeI, nodeJ, undirKey, yawFromDir, V2, ROUTE_EDGES, STOPS } from './world';
import { CarType, CAR_DIMS } from './cars';
import { makeCarInstancer, CarInst, CAR_COLORS } from './instancing';

interface Seg { kind: 'line' | 'curve'; p0: V2; p1: V2; c?: V2; len: number; edge?: Edge }
export interface Car {
  type: CarType; color: number; x: number; z: number; yaw: number; v: number; vT: number;
  seg: Seg; t: number; L: number; W: number; next: Edge | null; active: boolean; rival?: boolean;
  dwell: number; served: Set<number>; idx: number; edge: Edge; despawn: boolean;
}

const LE = HALF_ASPH;
function laneLine(e: Edge): Seg {
  return { kind: 'line', p0: edgePoint(e, LE, LANE_OFF), p1: edgePoint(e, B - LE, LANE_OFF), len: B - 2 * LE, edge: e };
}
function turnSeg(e1: Edge, e2: Edge): Seg {
  const d1 = DIRV[e1.dir];
  const P0 = edgePoint(e1, B - LE, LANE_OFF);
  const P2 = edgePoint(e2, LE, LANE_OFF);
  if (e1.dir === e2.dir) return { kind: 'line', p0: P0, p1: P2, len: Math.hypot(P2.x - P0.x, P2.z - P0.z) };
  const k = (P2.x - P0.x) * d1.x + (P2.z - P0.z) * d1.z;
  const c = { x: P0.x + d1.x * k, z: P0.z + d1.z * k };
  let len = 0;
  let px = P0.x, pz = P0.z;
  for (let i = 1; i <= 8; i++) {
    const u = i / 8;
    const x = (1 - u) * (1 - u) * P0.x + 2 * (1 - u) * u * c.x + u * u * P2.x;
    const z = (1 - u) * (1 - u) * P0.z + 2 * (1 - u) * u * c.z + u * u * P2.z;
    len += Math.hypot(x - px, z - pz);
    px = x; pz = z;
  }
  return { kind: 'curve', p0: P0, p1: P2, c, len };
}
function segPos(s: Seg, t: number) {
  const u = clamp(t / s.len, 0, 1);
  if (s.kind === 'line') {
    const dx = s.p1.x - s.p0.x, dz = s.p1.z - s.p0.z;
    const l = Math.hypot(dx, dz) || 1;
    return { x: s.p0.x + dx * u, z: s.p0.z + dz * u, dx: dx / l, dz: dz / l };
  }
  const c = s.c!;
  const x = (1 - u) * (1 - u) * s.p0.x + 2 * (1 - u) * u * c.x + u * u * s.p1.x;
  const z = (1 - u) * (1 - u) * s.p0.z + 2 * (1 - u) * u * c.z + u * u * s.p1.z;
  const dx = 2 * (1 - u) * (c.x - s.p0.x) + 2 * u * (s.p1.x - c.x);
  const dz = 2 * (1 - u) * (c.z - s.p0.z) + 2 * u * (s.p1.z - c.z);
  const l = Math.hypot(dx, dz) || 1;
  return { x, z, dx: dx / l, dz: dz / l };
}

interface Ped {
  x: number; z: number; yaw: number; state: 'walk' | 'wait' | 'cross'; tx: number; tz: number;
  node: number; sx: number; sz: number; // hedef köşe
  axis: number; speed: number; phase: number; shirt: number; pants: number; skin: number; scale: number; waitT: number;
}

const TYPES: CarType[] = ['sedan', 'hatch', 'taxi', 'van', 'bus', 'moto', 'minibus'];
const CAP = 40;

export class Traffic {
  cars: Car[] = [];
  peds: Ped[] = [];
  insts = new Map<CarType, CarInst>();
  closed: Set<string>;
  maxCars: number;
  targetCars: number;
  rival: Car | null = null;
  onRivalPick: (stopId: number) => void = () => {};
  rivalWants: (stopId: number) => boolean = () => false;
  private pedParts: THREE.InstancedMesh[] = [];
  private maxPeds: number;
  private spawnT = 0;
  group = new THREE.Group();

  constructor(scene: THREE.Scene, closed: Set<string>, quality: number) {
    this.closed = closed;
    this.maxCars = [10, 18, 26][quality] ?? 18;
    this.targetCars = this.maxCars;
    this.maxPeds = [14, 24, 34][quality] ?? 24;
    scene.add(this.group);
    for (const t of TYPES) {
      const inst = makeCarInstancer(t, CAP);
      this.insts.set(t, inst);
      this.group.add(inst.body, inst.lights);
    }
    // yaya parçaları
    const mk = (geo: THREE.BufferGeometry) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), this.maxPeds);
      m.frustumCulled = false;
      m.castShadow = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const c = new THREE.Color(0xffffff);
      for (let i = 0; i < this.maxPeds; i++) m.setColorAt(i, c);
      this.group.add(m);
      return m;
    };
    this.pedParts = [mk(new THREE.BoxGeometry(1, 1, 1)), mk(new THREE.SphereGeometry(0.5, 10, 8)), mk(new THREE.BoxGeometry(1, 1, 1)), mk(new THREE.BoxGeometry(1, 1, 1)), mk(new THREE.BoxGeometry(1, 1, 1)), mk(new THREE.BoxGeometry(1, 1, 1))];
    for (let i = 0; i < this.maxPeds; i++) this.spawnPed();
    for (let i = 0; i < this.maxCars; i++) this.spawnCar(null);
  }
  setDensity(f: number) { this.targetCars = Math.max(3, Math.round(this.maxCars * f)); }

  private freeIdx(type: CarType) {
    const used = new Set(this.cars.filter((c) => c.type === type && c.active).map((c) => c.idx));
    for (let i = 0; i < CAP; i++) if (!used.has(i)) return i;
    return -1;
  }
  spawnCar(avoid: V2 | null, rival = false): Car | null {
    for (let tries = 0; tries < 40; tries++) {
      const n = Math.floor(Math.random() * NX * NZ);
      const outs = outgoing(n).filter((e) => !this.closed.has(undirKey(e.a, e.b)));
      if (!outs.length) continue;
      const e = outs[Math.floor(Math.random() * outs.length)];
      const s = rand(24, B - 24);
      const p = edgePoint(e, s, LANE_OFF);
      if (avoid && Math.hypot(p.x - avoid.x, p.z - avoid.z) < 60) continue;
      if (this.cars.some((c) => c.active && Math.hypot(c.x - p.x, c.z - p.z) < 14)) continue;
      const r = Math.random();
      const type: CarType = rival ? 'minibus' : r < 0.36 ? 'sedan' : r < 0.58 ? 'hatch' : r < 0.7 ? 'taxi' : r < 0.82 ? 'van' : r < 0.9 ? 'bus' : 'moto';
      const idx = this.freeIdx(type);
      if (idx < 0) continue;
      const d = CAR_DIMS[type];
      const seg = laneLine(e);
      const car: Car = {
        type, color: rival ? 0xf4f4f0 : type === 'taxi' ? 0xf2c200 : type === 'bus' ? 0x2b5d9b : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
        x: p.x, z: p.z, yaw: 0, v: 0, vT: type === 'bus' ? 7.5 : type === 'moto' ? rand(10, 13) : rand(7.5, 11), seg, t: s - LE, L: d.L, W: d.W,
        next: null, active: true, rival, dwell: 0, served: new Set(), idx, edge: e, despawn: false,
      };
      this.pickNext(car);
      const sp = segPos(seg, car.t);
      car.yaw = yawFromDir(sp.dx, sp.dz);
      car.v = car.vT * 0.7;
      const existing = this.cars.findIndex((c) => !c.active && c.type === type);
      if (existing >= 0) this.cars.splice(existing, 1);
      this.cars.push(car);
      return car;
    }
    return null;
  }
  private pickNext(car: Car) {
    const e = car.seg.edge || car.edge;
    car.edge = e;
    let opts = outgoing(e.b).filter((o) => o.dir !== (e.dir + 2) % 4 && !this.closed.has(undirKey(o.a, o.b)));
    if (!opts.length) { car.next = null; return; }
    if (car.rival) {
      const ri = ROUTE_EDGES.findIndex((r) => r.key === e.key);
      if (ri >= 0 && ri + 1 < ROUTE_EDGES.length) {
        const nx = ROUTE_EDGES[ri + 1];
        if (opts.some((o) => o.key === nx.key)) { car.next = nx; return; }
      }
    }
    const w = opts.map((o) => { const t = (o.dir - e.dir + 4) % 4; return t === 0 ? 3 : t === 1 ? 1.6 : 0.9; });
    let sum = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { car.next = opts[i]; return; } }
    car.next = opts[0];
  }

  // ---- Yayalar ----
  private spawnPed() {
    const n = Math.floor(Math.random() * NX * NZ);
    const sx = Math.random() < 0.5 ? -1 : 1, sz = Math.random() < 0.5 ? -1 : 1;
    const np = nodePos(n);
    const p: Ped = {
      x: np.x + sx * CORNER, z: np.z + sz * CORNER, yaw: 0, state: 'wait', tx: 0, tz: 0, node: n, sx, sz, axis: 0,
      speed: rand(1.0, 1.5), phase: Math.random() * 6, shirt: [0x4a6fa5, 0xa54a4a, 0x6aa84f, 0xd9c36a, 0x7a5aa5, 0x2f2f2f, 0xd98a4a, 0xe8e8e8][Math.floor(Math.random() * 8)],
      pants: [0x23283a, 0x2b2b2b, 0x4a4030, 0x1d2430][Math.floor(Math.random() * 4)], skin: [0xf0c8a0, 0xd9a77c, 0xc58c63, 0xa8734f][Math.floor(Math.random() * 4)], scale: rand(0.9, 1.05), waitT: Math.random() * 3,
    };
    this.peds.push(p);
    this.pedChoose(p);
  }
  private pedChoose(p: Ped) {
    const i = nodeI(p.node), j = nodeJ(p.node);
    const nbX = i + p.sx >= 0 && i + p.sx < NX;
    const nbZ = j + p.sz >= 0 && j + p.sz < NZ;
    const opts: string[] = [];
    if (nbX) { opts.push('walkx', 'walkx', 'walkx'); opts.push('crossz'); }
    if (nbZ) { opts.push('walkz', 'walkz', 'walkz'); opts.push('crossx'); }
    if (!opts.length) { p.state = 'wait'; return; }
    const o = opts[Math.floor(Math.random() * opts.length)];
    const np = nodePos(p.node);
    if (o === 'walkx') {
      const n2 = nodeId(i + p.sx, j);
      const q = nodePos(n2);
      p.tx = q.x - p.sx * CORNER; p.tz = np.z + p.sz * CORNER; p.node = n2; p.sx = -p.sx; p.state = 'walk';
    } else if (o === 'walkz') {
      const n2 = nodeId(i, j + p.sz);
      const q = nodePos(n2);
      p.tx = np.x + p.sx * CORNER; p.tz = q.z - p.sz * CORNER; p.node = n2; p.sz = -p.sz; p.state = 'walk';
    } else if (o === 'crossx') {
      // (sx,sz)->(-sx,sz): sokak z ekseni boyunca (axis 0) geçilir
      p.axis = 0; p.tx = np.x - p.sx * CORNER; p.tz = np.z + p.sz * CORNER; p.sx = -p.sx; p.state = 'wait'; p.waitT = 0;
    } else {
      p.axis = 1; p.tx = np.x + p.sx * CORNER; p.tz = np.z - p.sz * CORNER; p.sz = -p.sz; p.state = 'wait'; p.waitT = 0;
    }
  }

  update(dt: number, simT: number, player: { x: number; z: number; yaw: number; v: number }, wet: number, night: number) {
    // yayalar
    const pf = new THREE.Matrix4(), tmp = new THREE.Matrix4(), tmp2 = new THREE.Matrix4();
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const col = new THREE.Color();
    this.peds.forEach((p, i) => {
      const dx = p.tx - p.x, dz = p.tz - p.z;
      const dist = Math.hypot(dx, dz);
      let moving = false;
      if (p.state === 'wait') {
        p.waitT += dt;
        const ok = redRemaining(p.node, p.axis, simT) > 10 || p.waitT > 45;
        if (ok && p.waitT > 0.5) p.state = 'cross';
      }
      if (p.state === 'cross' || p.state === 'walk') {
        if (dist < 0.3) { this.pedChoose(p); }
        else {
          const sp = p.state === 'cross' ? 1.5 : p.speed;
          const step = Math.min(dist, sp * dt);
          p.x += (dx / dist) * step; p.z += (dz / dist) * step;
          p.yaw = yawFromDir(dx / dist, dz / dist);
          moving = true;
        }
      }
      const sw = moving ? Math.sin(simT * 6.5 + p.phase) * 0.6 : 0;
      this.setPedMatrices(i, p, sw, pf, tmp, tmp2, q, e, col);
    });
    for (const m of this.pedParts) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    // araçlar
    this.spawnT -= dt;
    const act = this.cars.filter((c) => c.active && !c.rival).length;
    if (this.spawnT <= 0) {
      this.spawnT = 1.5;
      if (act < this.targetCars) this.spawnCar({ x: player.x, z: player.z });
      else if (act > this.targetCars) {
        const far = this.cars.find((c) => c.active && !c.rival && Math.hypot(c.x - player.x, c.z - player.z) > 90);
        if (far) far.active = false;
      }
    }
    const vWet = 1 - wet * 0.15;
    for (const c of this.cars) {
      if (!c.active) continue;
      this.updateCar(c, dt, simT, player, vWet);
    }
    // örnekleri yaz
    const counters = new Map<CarType, number>();
    const m4 = new THREE.Matrix4();
    const eul = new THREE.Euler();
    const quat = new THREE.Quaternion();
    for (const c of this.cars) {
      if (!c.active) continue;
      const inst = this.insts.get(c.type)!;
      const k = counters.get(c.type) || 0;
      counters.set(c.type, k + 1);
      eul.set(0, c.yaw, 0, 'YXZ');
      quat.setFromEuler(eul);
      m4.compose(new THREE.Vector3(c.x, 0, c.z), quat, new THREE.Vector3(1, 1, 1));
      inst.body.setMatrixAt(k, m4);
      inst.lights.setMatrixAt(k, m4);
      col.setHex(c.color);
      inst.body.setColorAt(k, col);
    }
    this.insts.forEach((inst, t) => {
      const n = counters.get(t) || 0;
      inst.body.count = inst.lights.count = n;
      inst.body.instanceMatrix.needsUpdate = true;
      inst.lights.instanceMatrix.needsUpdate = true;
      if (inst.body.instanceColor) inst.body.instanceColor.needsUpdate = true;
    });
    void night;
  }
  private setPedMatrices(i: number, p: Ped, sw: number, base: THREE.Matrix4, tmp: THREE.Matrix4, tmp2: THREE.Matrix4, q: THREE.Quaternion, e: THREE.Euler, col: THREE.Color) {
    e.set(0, p.yaw, 0, 'YXZ');
    q.setFromEuler(e);
    base.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(p.scale, p.scale, p.scale));
    const put = (part: number, px: number, py: number, pz: number, rx: number, ox: number, oy: number, sx: number, sy: number, sz: number, c: number) => {
      tmp.makeTranslation(px, py, pz);
      tmp2.makeRotationX(rx);
      tmp.multiply(tmp2);
      tmp2.makeTranslation(ox, oy, 0);
      tmp.multiply(tmp2);
      tmp2.makeScale(sx, sy, sz);
      tmp.multiply(tmp2);
      tmp.premultiply(base);
      this.pedParts[part].setMatrixAt(i, tmp);
      col.setHex(c);
      this.pedParts[part].setColorAt(i, col);
    };
    put(0, 0, 1.2, 0, 0, 0, 0, 0.4, 0.6, 0.22, p.shirt);
    put(1, 0, 1.64, 0, 0, 0, 0, 0.22, 0.26, 0.24, p.skin);
    put(2, -0.1, 0.9, 0, sw, 0, -0.45, 0.14, 0.9, 0.15, p.pants);
    put(3, 0.1, 0.9, 0, -sw, 0, -0.45, 0.14, 0.9, 0.15, p.pants);
    put(4, -0.26, 1.46, 0, -sw * 0.8, 0, -0.3, 0.09, 0.6, 0.09, p.shirt);
    put(5, 0.26, 1.46, 0, sw * 0.8, 0, -0.3, 0.09, 0.6, 0.09, p.shirt);
  }

  private updateCar(c: Car, dt: number, simT: number, player: { x: number; z: number; yaw: number; v: number }, vWet: number) {
    let vDes = c.vT * vWet;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    // trafik ışığı
    if (c.seg.kind === 'line' && c.seg.edge) {
      const e = c.seg.edge;
      const stopDist = c.seg.len - c.t - 3.2 - c.L / 2;
      if (stopDist > -1 && stopDist < 60) {
        const axis = e.dir % 2 === 0 ? 0 : 1;
        const st = lightState(e.b, axis, simT);
        const brakeD = (c.v * c.v) / (2 * 3.2) + 1.5;
        if (st === 2 || (st === 1 && stopDist > brakeD)) {
          if (stopDist > -0.5) vDes = Math.min(vDes, Math.sqrt(2 * 2.6 * Math.max(0, stopDist - 0.4)));
        }
      }
    }
    // engeller
    const check = (ox: number, oz: number, ol: number, ow: number) => {
      const rx = ox - c.x, rz = oz - c.z;
      const f = rx * fx + rz * fz;
      if (f <= 0 || f > c.L / 2 + ol / 2 + 9 + c.v * 1.4) return;
      const lat = Math.abs(rx * -fz + rz * fx);
      if (lat > c.W / 2 + ow / 2 + 0.55) return;
      const gap = f - c.L / 2 - ol / 2;
      vDes = Math.min(vDes, Math.sqrt(2 * 3.0 * Math.max(0, gap - 2.2)));
    };
    for (const o of this.cars) if (o !== c && o.active) check(o.x, o.z, o.L, o.W);
    check(player.x, player.z, 6.4, 2.1);
    for (const p of this.peds) if (p.state === 'cross') check(p.x, p.z, 0.6, 0.6);
    // rakip minibüs durak davranışı
    if (c.rival) {
      if (c.dwell > 0) {
        c.dwell -= dt;
        vDes = 0;
        if (c.dwell <= 0) { /* devam */ }
      } else if (c.seg.kind === 'line' && c.seg.edge) {
        for (const s of STOPS) {
          if (s.kind !== 'stop' || c.served.has(s.id) || s.edge.key !== c.seg.edge.key) continue;
          const along = c.t + LE;
          if (Math.abs(along - s.s) < 4 && this.rivalWants(s.id)) {
            c.dwell = 5;
            c.served.add(s.id);
            this.onRivalPick(s.id);
          }
        }
      }
    }
    const dv = vDes - c.v;
    c.v += clamp(dv, -5.5 * dt, 1.8 * dt);
    if (c.v < 0.01 && vDes <= 0.01) c.v = 0;
    c.t += c.v * dt;
    while (c.t >= c.seg.len) {
      c.t -= c.seg.len;
      if (c.seg.kind === 'line' && c.seg.edge) {
        if (!c.next) { c.active = false; return; }
        c.seg = turnSeg(c.seg.edge, c.next);
      } else {
        const nx = c.next!;
        c.seg = laneLine(nx);
        c.edge = nx;
        this.pickNext(c);
      }
      if (c.seg.kind === 'line' && !c.seg.edge) { /* düz geçiş */ }
    }
    // düz kavşak geçişinde (kind line, edge yok) devam
    const sp = segPos(c.seg, c.t);
    c.x = sp.x; c.z = sp.z;
    const ty = yawFromDir(sp.dx, sp.dz);
    let dy = ty - c.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    c.yaw += dy * Math.min(1, dt * 10);
  }
}
