import { B, HALF_ASPH, TIME_SCALE, MAX_X, MAX_Z, NX, NZ, SPEED_LIMIT } from './constants';
import {
  Edge, DIRV, locate, nodePos, shortestPath, STOPS, Stop, ROUTE_EDGE_KEYS, edgeAllowed, undirKey, CLOSURE_KEY, CLOSURE_A,
  outgoing, edgePoint, V2, DISTRICTS, DISTRICT_NAMES, V_NAMES, H_NAMES, isOneWayEdge,
} from './world';

export type Maneuver = 'straight' | 'left' | 'right' | 'uturn' | 'arrive' | 'none';
export interface NavHud {
  street: string;
  district: string;
  maneuver: Maneuver;
  dist: number;
  text: string;
  remaining: number;
  etaMin: number;
  nextStop: string;
  distStop: number;
  traffic: string;
  off: boolean;
  notice: string | null;
  rerouting: boolean;
}
export const emptyNav = (): NavHud => ({ street: '—', district: '', maneuver: 'none', dist: 0, text: 'Navigasyon hazır', remaining: 0, etaMin: 0, nextStop: '', distStop: 0, traffic: 'Akıcı', off: false, notice: null, rerouting: false });

const turnOf = (a: number, b: number): Maneuver => {
  const d = (b - a + 4) % 4;
  return d === 0 ? 'straight' : d === 1 ? 'right' : d === 3 ? 'left' : 'uturn';
};
const round50 = (d: number) => Math.max(50, Math.round(d / 50) * 50);

export class Nav {
  closedActual: Set<string>;
  known = new Set<string>();
  plan: Edge[] = [];
  cur: Edge | null = null;
  curS = 0;
  target = 1;
  off = false;
  hud: NavHud = emptyNav();
  said = new Set<string>();
  rerouteT = 0;
  noticeT = 0;
  say: (text: string, kind?: 'nav') => void = () => {};
  onOffRoute: () => void = () => {};
  onWrongWay: () => void = () => {};
  wrongWayWarned = false;
  trafficLabel = 'Akıcı';
  lastNode = -1;
  atNode = -1;
  polyline: V2[] = [];
  constructor(closedActual: Set<string>) { this.closedActual = closedActual; }

  reset(target: number) {
    this.known.clear();
    this.plan = [];
    this.cur = null;
    this.target = target;
    this.off = false;
    this.said.clear();
    this.rerouteT = 0;
    this.noticeT = 0;
    this.wrongWayWarned = false;
  }
  setTarget(idx: number) {
    this.target = idx;
    this.said.add(`ns${idx}`);
    this.recompute();
    const st = STOPS[idx];
    if (st) this.say(`Bir sonraki durak, ${st.name}.`);
  }
  recompute() {
    if (!this.cur) return;
    const st = STOPS[this.target];
    if (!st) { this.plan = []; return; }
    const e = st.edge;
    if (this.cur.key === e.key && this.curS <= st.s + 10) { this.plan = []; return; }
    const startNode = this.cur.b;
    const bias = ROUTE_EDGE_KEYS;
    const sp = shortestPath(startNode, e.a, this.known, bias, this.cur.dir, (ed) => (this.known.has(undirKey(ed.a, ed.b)) ? 1 : 1));
    if (!sp) { this.plan = []; return; }
    this.plan = [...sp.edges, e];
  }

  update(dt: number, x: number, z: number, yaw: number, speed: number, hour: number) {
    this.rerouteT = Math.max(0, this.rerouteT - dt);
    this.noticeT = Math.max(0, this.noticeT - dt);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const loc = locate(x, z, fx, fz);
    const hud = this.hud;
    hud.street = loc.street;
    hud.district = loc.district;
    this.atNode = loc.atNode;
    const traffic = (hour >= 7.3 && hour < 9.6) || (hour >= 17 && hour < 19.4) ? 'Yoğun' : hour >= 22 || hour < 6 ? 'Rahat' : 'Orta';
    hud.traffic = traffic;
    if (loc.edge) {
      if (!this.cur || this.cur.key !== loc.edge.key) {
        const prev = this.cur;
        this.cur = loc.edge;
        this.wrongWayWarned = false;
        if (!prev) { this.curS = loc.s; this.recompute(); }
        else if (this.plan.length && this.plan[0].key === loc.edge.key) {
          this.plan.shift();
          this.off = false;
        } else if (this.plan.length === 0 && STOPS[this.target] && STOPS[this.target].edge.key === loc.edge.key) {
          this.off = false;
        } else {
          this.curS = loc.s;
          this.recompute();
          if (!this.off && prev) {
            this.off = true;
            this.say('Güzergâhtan ayrıldınız. Uygun ilk yoldan rotaya geri dönün.');
            this.onOffRoute();
          }
        }
        if (!edgeAllowed(loc.edge.a, loc.edge.b) && !this.wrongWayWarned) {
          this.wrongWayWarned = true;
          this.say('Dikkat, tek yönlü yola ters yönden girdiniz!');
          this.onWrongWay();
        }
        this.said.forEach((k) => { if (k.startsWith('t:')) this.said.delete(k); });
      }
      this.curS = loc.s;
    }
    // yol çalışması keşfi
    if (this.cur && !this.known.has(CLOSURE_KEY)) {
      const nextE = this.plan[0];
      const ahead = this.cur.b === CLOSURE_A || this.cur.a === CLOSURE_A;
      const closureNext = (nextE && undirKey(nextE.a, nextE.b) === CLOSURE_KEY) || undirKey(this.cur.a, this.cur.b) === CLOSURE_KEY;
      if (closureNext && ahead && B - this.curS < 150 && this.closedActual.has(CLOSURE_KEY)) {
        this.known.add(CLOSURE_KEY);
        this.say('İleride yol çalışması var. Alternatif güzergâh hesaplanıyor.');
        hud.notice = 'İleride yol çalışması var. Alternatif güzergâh hesaplanıyor…';
        this.rerouteT = 2.2;
        this.noticeT = 6;
      }
    }
    if (this.rerouteT > 0) hud.rerouting = true;
    else if (hud.rerouting) {
      hud.rerouting = false;
      this.recompute();
      this.say('Alternatif güzergâh hesaplandı.');
      hud.notice = 'Alternatif güzergâh hesaplandı: Yol çalışması nedeniyle yön değişti.';
      this.noticeT = 7;
    }
    if (this.noticeT <= 0) hud.notice = this.off ? 'Güzergâhtan ayrıldınız. Rota yeniden hesaplanıyor.' : null;
    hud.off = this.off;
    // mesafeler
    const st = STOPS[this.target];
    hud.nextStop = st ? st.name : '';
    if (!this.cur || !st) { hud.maneuver = 'none'; return; }
    const toNode = Math.max(0, B - this.curS - 6);
    let remaining: number;
    if (this.plan.length === 0) remaining = Math.max(0, st.s - this.curS);
    else remaining = toNode + 6 + (this.plan.length - 1) * B + st.s;
    hud.remaining = remaining;
    hud.distStop = remaining;
    const avg = 7.5;
    hud.etaMin = ((remaining / avg + 8) * TIME_SCALE) / 60;
    // manevra
    let man: Maneuver = 'straight';
    let dist = remaining;
    let nodeKey = '';
    if (this.plan.length === 0) { man = 'arrive'; dist = remaining; }
    else {
      let d = toNode;
      let prevDir = this.cur.dir;
      let found = false;
      for (let i = 0; i < this.plan.length; i++) {
        const t = turnOf(prevDir, this.plan[i].dir);
        if (t !== 'straight') { man = t; dist = d; nodeKey = `${this.plan[i].a}>${this.plan[i].b}`; found = true; break; }
        d += B;
        prevDir = this.plan[i].dir;
      }
      if (!found) { man = 'arrive'; dist = remaining; }
    }
    hud.maneuver = man;
    hud.dist = dist;
    const phr = (m: Maneuver, near: boolean) => (m === 'right' ? (near ? 'sağa dönün' : 'sağdan devam edin') : m === 'left' ? (near ? 'sola dönün' : 'soldan devam edin') : 'uygun yerde U dönüşü yapın');
    if (man === 'arrive') {
      hud.text = `${Math.round(dist)} m sonra durak`;
      if (dist < 100 && !this.said.has(`ar${this.target}`) && speed > 0.5) {
        this.said.add(`ar${this.target}`);
        this.say(this.target === STOPS.length - 1 ? 'Hedefe yaklaşıyorsunuz. Otogar önünüzde.' : 'Önünüzdeki durakta yolcu almak için durabilirsiniz.');
      }
    } else if (man === 'straight') hud.text = 'Düz devam edin';
    else {
      hud.text = `${Math.round(dist)} m sonra ${phr(man, false)}`;
      const kf = `t:${nodeKey}:f`, kn = `t:${nodeKey}:n`;
      if (dist < 170 && dist > 60 && !this.said.has(kf) && speed > 1) {
        this.said.add(kf);
        this.say(`${round50(dist)} metre sonra ${phr(man, false)}.`);
      } else if (dist <= 50 && !this.said.has(kn) && speed > 1) {
        this.said.add(kn);
        this.said.add(kf);
        this.say(`${man === 'right' ? 'Sağa' : man === 'left' ? 'Sola' : 'U dönüşü'} ${man === 'uturn' ? 'yapın' : 'dönün'}.`);
      }
    }
    // polyline
    const pts: V2[] = [{ x, z }];
    pts.push(nodePos(this.cur.b));
    for (let i = 0; i < this.plan.length; i++) {
      if (i === this.plan.length - 1) pts.push(edgePoint(this.plan[i], st.s, 3));
      else pts.push(nodePos(this.plan[i].b));
    }
    if (this.plan.length === 0) { pts.length = 1; pts.push(edgePoint(st.edge, st.s, 3)); }
    this.polyline = pts;
  }
}

// ---------------- Harita çizimi ----------------
export interface MapOpts {
  x: number; z: number; yaw: number;
  scale: number; // piksel/metre
  north: boolean;
  nav: Nav;
  closedKnown: Set<string>;
  closedActual: Set<string>;
  waiting: Record<number, number>; // durak -> bekleyen yolcu
  requests: number[];
  colorBlind: boolean;
  labels: boolean;
  overlay: boolean;
  clock: string;
  speedKmh: number;
  stopsDone: number;
  hailDots: V2[];
  centerY?: number;
  traffic?: V2[];
}
const DCOL: Record<string, string> = { EM: '#4a4234', YM: '#34402f', UN: '#3a3350', SN: '#3b3d40', PZ: '#4d4a2a', HS: '#4a3434', OT: '#2f4252', PK: '#244a30' };

export function drawNavMap(ctx: CanvasRenderingContext2D, W: number, H: number, o: MapOpts) {
  ctx.save();
  ctx.fillStyle = '#0d1822';
  ctx.fillRect(0, 0, W, H);
  const cy = o.centerY ?? 0.62;
  ctx.translate(W / 2, H * cy);
  ctx.scale(o.scale, o.scale);
  if (!o.north) ctx.rotate(o.yaw);
  ctx.translate(-o.x, -o.z);
  // bloklar
  for (let bj = 0; bj < NZ - 1; bj++)
    for (let bi = 0; bi < NX - 1; bi++) {
      ctx.fillStyle = DCOL[DISTRICTS[bj][bi]] || '#333';
      ctx.fillRect(bi * B + HALF_ASPH, bj * B + HALF_ASPH, B - 2 * HALF_ASPH, B - 2 * HALF_ASPH);
    }
  ctx.fillStyle = '#17394f';
  ctx.fillRect(-200, MAX_Z + 8, MAX_X + 400, 300);
  // yollar
  const edges: Edge[] = [];
  for (let n = 0; n < NX * NZ; n++) outgoing(n, true).forEach((e) => { if (e.dir === 1 || e.dir === 2) edges.push(e); });
  const draw = (w: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    edges.forEach((e) => {
      const a = nodePos(e.a), b = nodePos(e.b);
      ctx.moveTo(a.x, a.z);
      ctx.lineTo(b.x, b.z);
    });
    ctx.stroke();
  };
  draw(12.5, '#0a1218');
  draw(10.5, '#566878');
  // kapalı yollar
  edges.forEach((e) => {
    const k = undirKey(e.a, e.b);
    const a = nodePos(e.a), b = nodePos(e.b);
    if (o.closedKnown.has(k)) {
      ctx.strokeStyle = '#e53935';
      ctx.lineWidth = 6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.z);
      ctx.lineTo(b.x, b.z);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.arc((a.x + b.x) / 2, (a.z + b.z) / 2, 8, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect((a.x + b.x) / 2 - 5, (a.z + b.z) / 2 - 1.5, 10, 3);
    }
    if (isOneWayEdge(e.a, e.b)) {
      const allowedForward = edgeAllowed(e.a, e.b);
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const d = DIRV[e.dir];
      const s = allowedForward ? 1 : -1;
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.moveTo(mx + d.x * 9 * s, mz + d.z * 9 * s);
      ctx.lineTo(mx - d.z * 5 - d.x * 4 * s, mz + d.x * 5 - d.z * 4 * s);
      ctx.lineTo(mx + d.z * 5 - d.x * 4 * s, mz - d.x * 5 - d.z * 4 * s);
      ctx.fill();
    }
  });
  // rota çizgisi
  const pl = o.nav.polyline;
  if (pl.length > 1) {
    const col = o.colorBlind ? '#ffb000' : '#2fa8ff';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#06131c';
    ctx.lineWidth = 9;
    ctx.beginPath();
    pl.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 5.5;
    if (o.colorBlind) ctx.setLineDash([14, 7]);
    ctx.beginPath();
    pl.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // duraklar
  STOPS.forEach((s: Stop) => {
    const isNext = s.id === o.nav.target;
    const done = s.id < o.stopsDone;
    ctx.fillStyle = done ? '#5b6770' : isNext ? '#ffd54f' : '#ffffff';
    ctx.strokeStyle = '#0a1218';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.pos.x, s.pos.z, isNext ? 9 : 6.5, 0, 7);
    ctx.fill();
    ctx.stroke();
    if (o.requests.includes(s.id)) {
      ctx.strokeStyle = '#ff5252';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.pos.x, s.pos.z, 14, 0, 7);
      ctx.stroke();
    }
    if ((o.waiting[s.id] || 0) > 0 && !done) {
      ctx.fillStyle = '#4dd0e1';
      ctx.beginPath();
      ctx.arc(s.pos.x + 9, s.pos.z - 9, 4.5, 0, 7);
      ctx.fill();
    }
    if (o.labels) {
      ctx.save();
      ctx.translate(s.pos.x, s.pos.z);
      if (!o.north) ctx.rotate(-o.yaw);
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${13 / Math.max(o.scale, 0.5) * 0.9}px "Segoe UI", Arial`;
      ctx.textAlign = 'left';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#06131c';
      const t = `${s.id}. ${s.name}`;
      ctx.strokeText(t, 12, 4);
      ctx.fillText(t, 12, 4);
      ctx.restore();
    }
  });
  o.hailDots.forEach((h) => {
    ctx.fillStyle = '#ffab40';
    ctx.beginPath();
    ctx.arc(h.x, h.z, 5, 0, 7);
    ctx.fill();
  });
  if (o.labels) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `bold ${14 / Math.max(o.scale, 0.5) * 0.9}px "Segoe UI", Arial`;
    ctx.textAlign = 'center';
    for (let i = 0; i < NX; i++) { ctx.save(); ctx.translate(i * B + 3, 60); ctx.rotate(-Math.PI / 2); ctx.fillText(V_NAMES[i], 0, 0); ctx.restore(); }
    for (let j = 0; j < NZ; j++) ctx.fillText(H_NAMES[j], 2 * B + 45, j * B - 8);
    const seen = new Set<string>();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    for (let bj = 0; bj < NZ - 1; bj++)
      for (let bi = 0; bi < NX - 1; bi++) {
        const nm = DISTRICT_NAMES[DISTRICTS[bj][bi]];
        const k = `${nm}${bj < 2 && bi}`;
        if (seen.has(DISTRICTS[bj][bi])) continue;
        seen.add(DISTRICTS[bj][bi]);
        ctx.fillText(nm, (bi + 0.5) * B, (bj + 0.5) * B);
        void k;
      }
    ctx.restore();
  }
  ctx.restore();
  // araç imleci
  ctx.save();
  ctx.translate(W / 2, H * cy);
  if (o.north) ctx.rotate(-o.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0a1218';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (o.overlay) drawOverlay(ctx, W, H, o);
}

export function drawArrow(ctx: CanvasRenderingContext2D, m: Maneuver, cx: number, cy: number, s: number, col = '#fff') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = s * 0.16;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (m === 'arrive') {
    ctx.beginPath();
    ctx.arc(0, -s * 0.15, s * 0.28, 0, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, s * 0.13);
    ctx.lineTo(0, s * 0.5);
    ctx.stroke();
  } else if (m === 'none') {
    ctx.restore();
    return;
  } else {
    const turn = m === 'left' ? -1 : m === 'right' ? 1 : 0;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.5);
    if (m === 'uturn') {
      ctx.lineTo(0, -s * 0.15);
      ctx.arc(-s * 0.2, -s * 0.15, s * 0.2, 0, -Math.PI, true);
      ctx.lineTo(-s * 0.4, s * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, s * 0.1);
      ctx.lineTo(-s * 0.4, s * 0.4);
      ctx.lineTo(-s * 0.2, s * 0.1);
      ctx.fill();
    } else {
      ctx.lineTo(0, -s * 0.05);
      ctx.lineTo(turn * s * 0.38, -s * 0.05 - s * 0.02);
      if (turn === 0) { ctx.moveTo(0, -s * 0.05); ctx.lineTo(0, -s * 0.35); }
      ctx.stroke();
      ctx.beginPath();
      if (turn === 0) { ctx.moveTo(-s * 0.2, -s * 0.28); ctx.lineTo(0, -s * 0.55); ctx.lineTo(s * 0.2, -s * 0.28); }
      else { ctx.moveTo(turn * s * 0.32, -s * 0.3); ctx.lineTo(turn * s * 0.6, -s * 0.05); ctx.lineTo(turn * s * 0.32, s * 0.2); }
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawOverlay(ctx: CanvasRenderingContext2D, W: number, H: number, o: MapOpts) {
  const h = o.nav.hud;
  ctx.fillStyle = 'rgba(8,16,24,0.88)';
  ctx.fillRect(0, 0, W, H * 0.2);
  ctx.fillRect(0, H * 0.86, W, H * 0.14);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold ${H * 0.085}px "Segoe UI", Arial`;
  const street = h.street.length > 26 ? h.street.slice(0, 25) + '…' : h.street;
  ctx.fillText(street, W * 0.2, H * 0.065);
  ctx.font = `${H * 0.06}px "Segoe UI", Arial`;
  ctx.fillStyle = '#9fb4c4';
  ctx.fillText(h.rerouting ? 'Alternatif güzergâh hesaplanıyor…' : h.off ? 'Güzergâh dışı' : `Sıradaki: ${h.nextStop}`, W * 0.2, H * 0.145);
  // manevra kutusu
  ctx.fillStyle = h.off ? '#b3261e' : '#1565c0';
  ctx.fillRect(0, 0, W * 0.18, H * 0.2);
  drawArrow(ctx, h.maneuver, W * 0.09, H * 0.1, H * 0.15);
  // alt çubuk
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${H * 0.07}px "Segoe UI", Arial`;
  ctx.textAlign = 'left';
  ctx.fillText(`${(h.remaining / 1000).toFixed(2).replace('.', ',')} km`, W * 0.03, H * 0.925);
  ctx.textAlign = 'center';
  ctx.fillText(`~${Math.max(1, Math.round(h.etaMin))} dk`, W * 0.4, H * 0.925);
  ctx.fillText(o.clock, W * 0.62, H * 0.925);
  ctx.textAlign = 'right';
  ctx.fillStyle = o.speedKmh > SPEED_LIMIT + 3 ? '#ff5252' : '#fff';
  ctx.fillText(`${Math.round(o.speedKmh)} / ${SPEED_LIMIT}`, W * 0.97, H * 0.925);
}
