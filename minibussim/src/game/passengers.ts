import * as THREE from 'three';
import { clamp, fmtTL, rand } from './constants';
import { B } from './constants';
import { STOPS, hailPos, HAIL_SPOTS, hailRouteS, edgePoint, ROUTE_EDGES, safeStopCheck, Loc, DIRV, rightOf, yawFromDir } from './world';
import { SEATS, SEAT_TOP, BusModel, SeatDef, DOOR_OUT } from './bus';
import { Figure, buildFigure, setPose, disposeFigure } from './people';
import {
  Persona, PERSONAS, lookFor, ALIGHT_GENERIC, ALIGHT_STOP, HARD_BRAKE, CORNER_LINES, COLLISION_LINES, BUMP_LINES, MISSED_LINES, MISSED_ACCEPT, UNSAFE_LINES,
  TOOFAR_LINES, THANKS_LINES, GOODSTOP_LINES, WRONGCHANGE_LINES, NOCHANGE_LINES, CHANGEOK_LINES, FORWARD_LINES, CHAIN_LINES, OFFER_LINES, FORWARD_BACK,
  WAITDOOR_LINES, DOOROPEN_LINES, WEATHER_LINES, IDLE_GENERAL, GREET_GENERIC, DEST_TEMPLATE, STOP_DAT, CARD_LINES, FARES, CARD_DISCOUNT, FARE_NAMES, Recent,
} from './dialogue';
import { Box, startBox, boxTotal, compose, addToBox, removeFromBox, sumParts, makeOptions, payment } from './cash';
import { ui, Settings, CashItem } from './store';
import type { VoiceProfile } from './audio';
import type { AudioEngine } from './audio';
import type { Vehicle } from './vehicle';

export interface Stats {
  hardBrakes: number; emergency: number; corners: number; collisions: number; offRoute: number; goodStops: number; missedStops: number; missedPickups: number;
  fines: { text: string; amount: number }[]; moods: number[]; fares: number; cashFares: number; cardFares: number; tips: number; changeErrors: number; correctChange: number;
  paxServed: number; cardPax: number; cashPax: number; speedingSec: number; redLights: number; lates: number[]; boarded: number;
}
export const newStats = (): Stats => ({
  hardBrakes: 0, emergency: 0, corners: 0, collisions: 0, offRoute: 0, goodStops: 0, missedStops: 0, missedPickups: 0, fines: [], moods: [], fares: 0, cashFares: 0, cardFares: 0,
  tips: 0, changeErrors: 0, correctChange: 0, paxServed: 0, cardPax: 0, cashPax: 0, speedingSec: 0, redLights: 0, lates: [], boarded: 0,
});

export interface Ctx {
  scene: THREE.Scene; bus: BusModel; veh: Vehicle; audio: AudioEngine;
  settings(): Settings;
  toast(t: string, kind?: 'info' | 'warn' | 'good'): void;
  say(speaker: string, text: string, prio: number, profile: VoiceProfile): void;
  hour(): number; time: number; routeS: number; loc: Loc; doorOpen: number; stats: Stats; addRep(d: number): void;
  weather: { rain: number; fog: number; cloud: number }; cabinTemp: number; ac: number; wipers: number; lightsOn: boolean; radioOn: boolean; radioVol: number; dirt: number; night: number;
  speaking(): boolean; seatBonus: number;
}

type PState = 'waiting' | 'toDoor' | 'atDoor' | 'toSeat' | 'seated' | 'toExit' | 'leaving' | 'gone';
export interface Pax {
  id: number; persona: Persona; fig: Figure; state: PState; originRouteS: number; originKey: string; dest: number; seat: SeatDef | null; mood: number;
  requested: boolean; missed: boolean; wx: number; wz: number; yaw: number; path: THREE.Vector3[]; pi: number; walkLerp: number;
  lastSpoke: number; brace: number; payId: number; atDoorT: number; reqT: number; refuseT: number; fareType: 'tam' | 'ogrenci' | 'yasli'; paid: boolean; forwardDone: boolean;
  fade: number; leaveTarget: THREE.Vector3 | null; hail: boolean; passed: boolean; waitT: number; seatedAt: number; goodStop: boolean;
}
interface Pay { id: number; pax: Pax; fare: number; given: { d: number; c: number }[]; givenTotal: number; due: number; forward: boolean; created: number; resolved: boolean; nagT: number; opts: number[] }

export class CashSystem {
  box: Box = startBox();
  float = boxTotal(startBox());
  items: Pay[] = [];
  open = false;
  hand: Record<number, number> = {};
  nextId = 1;
  expectedAdd = 0;
  msg = '';
  reset() { this.box = startBox(); this.float = boxTotal(this.box); this.items = []; this.open = false; this.hand = {}; this.expectedAdd = 0; this.msg = ''; this.sync(); }
  sync() {
    const s = ui.state.settings;
    const items: CashItem[] = this.items.map((p) => ({
      id: p.id, label: p.pax.persona.named ? p.pax.persona.name : `Yolcu (${p.pax.seat ? p.pax.seat.row : 'kapı'})`, fareType: FARE_NAMES[p.pax.fareType], fare: p.fare, given: p.given,
      givenTotal: p.givenTotal, due: p.due, forward: p.forward, options: p.opts, card: false,
    }));
    ui.set({ cash: { open: this.open, items, box: { ...this.box }, total: boxTotal(this.box), hand: { ...this.hand }, mode: s.cashMode, msg: this.msg } });
  }
}

export class PaxSystem {
  g: Ctx;
  list: Pax[] = [];
  cash = new CashSystem();
  nextId = 1;
  boardGap = 0;
  recent = new Recent();
  globalCool = 0;
  chatT = 20;
  ctxCool: Record<string, number> = {};
  acReq: { kind: 'hot' | 'cold'; t: number } | null = null;
  second: { t: number; sev: 'abrupt' | 'emergency'; skip: number } | null = null;
  lastBrakeSev = 0;
  cornerCool = 0;
  waitDoorT = 0;
  group = new THREE.Group();
  figCache = new Map<number, Figure>();
  constructor(g: Ctx) { this.g = g; g.scene.add(this.group); }

  // ---- Kurulum ----
  reset() {
    this.list.forEach((p) => { p.fig.group.removeFromParent(); disposeFigure(p.fig); });
    this.list = [];
    this.cash.reset();
    this.boardGap = 0; this.globalCool = 0; this.chatT = 15; this.ctxCool = {}; this.acReq = null; this.second = null;
  }
  private personaFor(stop: number): Persona {
    const w = PERSONAS.map((p) => (p.stops.includes(stop) ? 3 : 1) * (p.quiet ? 0.7 : 1));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < PERSONAS.length; i++) { r -= w[i]; if (r <= 0) return PERSONAS[i]; }
    return PERSONAS[0];
  }
  private destFor(p: Persona, originS: number): number {
    const c = STOPS.filter((s) => s.id > 0 && s.routeS > originS + 130);
    if (!c.length) return STOPS.length - 1;
    const w = c.map((s) => (p.stops.includes(s.id) ? 3 : 1));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < c.length; i++) { r -= w[i]; if (r <= 0) return c[i].id; }
    return c[c.length - 1].id;
  }
  private makePax(persona: Persona, wx: number, wz: number, yaw: number, originS: number, key: string, hail: boolean): Pax {
    const fig = buildFigure(lookFor(persona));
    fig.group.position.set(wx, 0.16, wz);
    fig.group.rotation.y = yaw;
    this.group.add(fig.group);
    const fareType = persona.fare;
    const pax: Pax = {
      id: this.nextId++, persona, fig, state: 'waiting', originRouteS: originS, originKey: key, dest: this.destFor(persona, originS), seat: null,
      mood: clamp(74 + rand(-8, 10), 40, 95), requested: false, missed: false, wx, wz, yaw, path: [], pi: 0, walkLerp: 0, lastSpoke: -99, brace: 0, payId: 0, atDoorT: 0,
      reqT: 0, refuseT: -99, fareType, paid: false, forwardDone: false, fade: 1, leaveTarget: null, hail, passed: false, waitT: 0, seatedAt: 0, goodStop: false,
    };
    this.list.push(pax);
    return pax;
  }
  spawnForShift(hour: number) {
    const rush = (hour >= 7 && hour < 10) || (hour >= 16.5 && hour < 19.5);
    STOPS.forEach((st) => {
      if (st.kind !== 'stop') return;
      let n = 1 + (Math.random() < 0.65 ? 1 : 0) + (rush && Math.random() < 0.6 ? 1 : 0);
      if (hour >= 22 || hour < 6) n = Math.random() < 0.6 ? 1 : 0;
      const used = new Set<string>();
      const d = DIRV[st.edge.dir];
      const r = rightOf(st.edge.dir);
      for (let k = 0; k < n; k++) {
        let p = this.personaFor(st.id);
        for (let t = 0; t < 5 && used.has(p.id); t++) p = this.personaFor(st.id);
        used.add(p.id);
        const along = (k - (n - 1) / 2) * 1.5 - 0.4;
        const pt = edgePoint(st.edge, st.s + along, 6.1);
        void d;
        this.makePax(p, pt.x, pt.z, yawFromDir(-r.x, -r.z), st.routeS, `s${st.id}`, false);
      }
    });
    HAIL_SPOTS.forEach((h, i) => {
      if (hour >= 22 && Math.random() < 0.5) return;
      const e = ROUTE_EDGES[h.idx];
      const pt = edgePoint(e, h.f * B, 6.1);
      const r = rightOf(e.dir);
      this.makePax(this.personaFor(2 + i * 2), pt.x, pt.z, yawFromDir(-r.x, -r.z), hailRouteS(h), `h${i}`, true);
    });
    void hailPos;
  }
  waitingAt(key: string) { return this.list.filter((p) => p.state === 'waiting' && p.originKey === key).length; }
  waitingMap(): Record<number, number> {
    const m: Record<number, number> = {};
    STOPS.forEach((s) => (m[s.id] = this.waitingAt(`s${s.id}`)));
    return m;
  }
  onboard() { return this.list.filter((p) => ['toDoor', 'atDoor', 'toSeat', 'seated', 'toExit'].includes(p.state)); }
  onboardCount() { return this.onboard().length; }
  seatedCount() { return this.list.filter((p) => p.state === 'seated').length; }
  waitingTotal() { return this.list.filter((p) => p.state === 'waiting').length; }
  doorBusy() {
    return this.list.some((p) => {
      if (p.state === 'toDoor' || p.state === 'atDoor') return true;
      if (p.state === 'toSeat' && p.pi < 1) return true;
      if (p.state === 'toExit' && p.pi >= 1) return true;
      return false;
    });
  }
  label(p: Pax) { return p.persona.named ? p.persona.name : `Yolcu${p.seat && p.state !== 'atDoor' ? ` (${p.seat.row})` : ''}`; }
  say(p: Pax, text: string, prio = 1) {
    p.lastSpoke = this.g.time;
    this.g.say(this.label(p), text, prio, p.persona.voice);
  }
  // ---- Koltuk seçimi ----
  private chooseSeat(p: Pax): SeatDef | null {
    const taken = new Set(this.list.filter((q) => q.seat && q.state !== 'gone' && q.state !== 'leaving').map((q) => q.seat!.id));
    const free = SEATS.filter((s) => {
      if (taken.has(s.id)) return false;
      if (s.x === -0.72) { const a = SEATS.find((q) => q.z === s.z && q.x === -0.28)!; if (taken.has(a.id)) return false; }
      return true;
    });
    if (!free.length) return null;
    const pref = p.persona.seat;
    let pool = free;
    if (pref === 'cam') pool = free.filter((s) => s.window && s.z > -1) || free;
    if (pref === 'on') pool = [...free].sort((a, b) => a.z - b.z).slice(0, 4);
    if (pref === 'arka') pool = [...free].filter((s) => s.z > 0.9);
    if (!pool.length) pool = free;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  private seatPath(seat: SeatDef): THREE.Vector3[] {
    const aisle = 0.17, fl = 0.59;
    const pts: THREE.Vector3[] = [];
    pts.push(new THREE.Vector3(aisle, fl, -0.65));
    if (seat.z < -1) pts.push(new THREE.Vector3(aisle, fl, -1.5));
    else pts.push(new THREE.Vector3(aisle, fl, seat.z + 0.05));
    pts.push(new THREE.Vector3(seat.x, fl, seat.z + 0.05));
    return pts;
  }

  // ---- Para ----
  private farePrice(p: Pax, card: boolean) { return FARES[p.fareType] - (card ? CARD_DISCOUNT : 0); }
  private createPayment(p: Pax, forward: boolean) {
    const mode = this.g.settings().cashMode;
    const card = p.persona.pay === 'kart' && !forward;
        if (card) {
      const fare = this.farePrice(p, true);
      this.g.stats.fares += fare;
      this.g.stats.cardFares += fare;
      this.g.stats.cardPax++;
      this.g.audio.card();
      this.g.toast(`YeniKart okutuldu · ${FARE_NAMES[p.fareType]} · ${fmtTL(fare)}`, 'good');
      p.paid = true;
      return;
    }
    const fare = this.farePrice(p, false);
    let kind = (p.persona.pay === 'kart' ? 'nakit' : p.persona.pay) as 'nakit' | 'tam' | 'buyuk';
    const bt = boxTotal(this.cash.box);
    let given = payment(kind, fare, bt);
    if (sumParts(given) - fare > bt * 0.8) { kind = 'tam'; given = payment('tam', fare, bt); }
    const gt = sumParts(given);
    const pay: Pay = { id: this.cash.nextId++, pax: p, fare, given, givenTotal: gt, due: gt - fare, forward, created: this.g.time, resolved: false, nagT: 0, opts: makeOptions(gt - fare) };
    p.payId = pay.id;
    this.g.stats.cashPax++;
    if (mode === 'simple') { this.resolvePay(pay, pay.due, true); return; }
    this.cash.items.push(pay);
    this.g.audio.note();
    if (this.g.veh.v < 2 && !forward) this.cash.open = true;
    this.cash.sync();
  }
  resolveById(id: number, amount: number, parts?: { d: number; c: number }[]) {
    const pay = this.cash.items.find((x) => x.id === id);
    if (!pay) return;
    if (parts) removeFromBox(this.cash.box, parts);
    this.resolvePay(pay, amount, false, !!parts);
  }
  private resolvePay(pay: Pay, amount: number, auto: boolean, removed = false) {
    pay.resolved = true;
    this.cash.items = this.cash.items.filter((x) => x !== pay);
    addToBox(this.cash.box, pay.given);
    if (!removed) {
      const parts = compose(amount, this.cash.box) || compose(amount);
      if (parts) removeFromBox(this.cash.box, parts);
    }
    this.cash.expectedAdd += pay.fare;
    this.g.stats.fares += pay.fare;
    this.g.stats.cashFares += pay.fare;
    const diff = amount - pay.due;
    const p = pay.pax;
    this.cash.hand = {};
    this.g.audio.coin();
    if (auto) this.g.toast(`Tahsilat ${fmtTL(pay.fare)} · para üstü ${fmtTL(amount)} (otomatik)`, 'good');
    if (diff < 0) {
      this.g.stats.changeErrors++;
      p.mood -= 24;
      this.g.addRep(-1.2);
      this.g.toast(`Eksik para üstü verdiniz (${fmtTL(-diff)} eksik)`, 'warn');
      this.say(p, this.recent.pick(WRONGCHANGE_LINES), 2);
    } else if (diff > 0) {
      this.g.stats.changeErrors++;
      this.g.toast(`Fazla para üstü verdiniz (${fmtTL(diff)} fazla) – kasa açığı oluşacak`, 'warn');
    } else {
      this.g.stats.correctChange++;
      p.mood += 3;
      if (!auto) this.g.toast(`Doğru para üstü: ${fmtTL(amount)}`, 'good');
      if (pay.forward && Math.random() < 0.7) this.say(p, this.recent.pick(FORWARD_BACK));
      else if (Math.random() < 0.35 && !auto) this.say(p, this.recent.pick(CHANGEOK_LINES));
    }
    p.paid = true;
    this.cash.msg = this.cash.items.length ? '' : 'Bekleyen ödeme kalmadı.';
    this.cash.sync();
  }

  // ---- Sert fren / viraj / çarpma tepkileri ----
  reactBrake(sev: 'abrupt' | 'emergency') {
    const g = this.g;
    const seated = this.list.filter((p) => p.state === 'seated' || p.state === 'toSeat' || p.state === 'atDoor');
    if (!seated.length) return;
    if (sev === 'abrupt') g.stats.hardBrakes++;
    else g.stats.emergency++;
    seated.forEach((p) => { p.mood -= sev === 'emergency' ? 9 : 4; p.brace = 1.1; });
    const cool = sev === 'emergency' ? 3.5 : 7;
    if (g.time - this.globalCool < cool) return;
    const cand = seated.filter((p) => g.time - p.lastSpoke > 14 && (!p.persona.quiet || sev === 'emergency'));
    if (!cand.length) return;
    const w = cand.map((p) => (p.persona.personality === 'sabırsız' || p.persona.personality === 'konuşkan' ? 2 : 1) + (p.seat && p.seat.z > 1.2 ? 0.3 : 0));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    let pick = cand[0];
    for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r <= 0) { pick = cand[i]; break; } }
    this.globalCool = g.time;
    this.say(pick, this.recent.pick(HARD_BRAKE[sev][pick.persona.personality]), sev === 'emergency' ? 3 : 2);
    if (sev === 'emergency' && cand.length > 1 && Math.random() < 0.6) this.second = { t: 2.6, sev, skip: pick.id };
  }
  reactCorner() {
    if (this.g.time - this.cornerCool < 22) return;
    const c = this.list.filter((p) => p.state === 'seated' && this.g.time - p.lastSpoke > 14 && !p.persona.quiet);
    if (!c.length) return;
    this.cornerCool = this.g.time;
    this.g.stats.corners++;
    this.list.filter((p) => p.state === 'seated').forEach((p) => (p.mood -= 2.5));
    this.say(c[Math.floor(Math.random() * c.length)], this.recent.pick(CORNER_LINES));
  }
  reactCollision() {
    const c = this.list.filter((p) => ['seated', 'atDoor', 'toSeat'].includes(p.state));
    c.forEach((p) => { p.mood -= 14; p.brace = 1.3; });
    const q = c.filter((p) => this.g.time - p.lastSpoke > 3);
    if (q.length) this.say(q[Math.floor(Math.random() * q.length)], this.recent.pick(COLLISION_LINES), 3);
  }
  reactBump() {
    const c = this.list.filter((p) => p.state === 'seated' && this.g.time - p.lastSpoke > 10 && !p.persona.quiet);
    if (c.length && this.g.time - this.globalCool > 8 && Math.random() < 0.55) {
      this.globalCool = this.g.time;
      this.list.filter((p) => p.state === 'seated').forEach((p) => (p.mood -= 1.5));
      this.say(c[Math.floor(Math.random() * c.length)], this.recent.pick(BUMP_LINES));
    }
  }
  rivalTake(stopKey: string) {
    const p = this.list.find((q) => q.state === 'waiting' && q.originKey === stopKey);
    if (!p) return false;
    p.state = 'gone';
    p.fade = 0.99;
    this.g.toast('Rakip minibüs durakta bekleyen bir yolcuyu aldı!', 'warn');
    return true;
  }

  // ---- Ana güncelleme ----
  update(dt: number) {
    const g = this.g;
    const bus = g.bus;
    const t = g.time;
    const stopped = Math.abs(g.veh.v) < 0.3;
    const doorOpen = g.doorOpen > 0.95;
    this.boardGap -= dt;
    // bekleyenler
    const doorW = bus.body.localToWorld(DOOR_OUT.clone());
    const fwd = new THREE.Vector3(-Math.sin(g.veh.yaw), 0, -Math.cos(g.veh.yaw));
    const busPos = new THREE.Vector3(g.veh.x, 0, g.veh.z);
    for (const p of this.list) {
      if (p.state === 'waiting') {
        const dx = p.wx - g.veh.x, dz = p.wz - g.veh.z;
        const d = Math.hypot(dx, dz);
        p.fig.group.visible = d < 170;
        p.waitT += dt;
        // el sallama
        const approaching = p.hail && !p.passed && d < 70 && (g.routeS < p.originRouteS);
        const pose = approaching ? 'wave' : 'stand';
        setPose(p.fig, pose, t, 0, 0);
        // yolcuyu kaçırma
        if (!p.passed && g.routeS > p.originRouteS + 24 && g.veh.v > 2.5 && d < 40) {
          p.passed = true;
          g.stats.missedPickups++;
          g.addRep(-0.8);
          p.mood -= 20;
          g.toast('Bekleyen yolcuyu kaçırdınız', 'warn');
          if (!p.persona.quiet && Math.random() < 0.8) this.say(p, this.recent.pick(['Durmadı ya, nasıl şoförmüş bu!', 'Kaptan, durak burada, bizi görmediniz mi?', 'Yahu bizi bırakıp gitti!']), 1);
        }
        if (p.passed && g.veh.v > 0.5 && d > 60) { p.fade -= dt * 0.2; if (p.fade <= 0) { p.state = 'gone'; } else p.fig.group.scale.setScalar(p.fig.spec.scale * Math.max(0.01, p.fade)); }
      }
    }
    // kapıda bekleme uyarısı
    const nearWait = this.list.filter((p) => p.state === 'waiting' && !p.passed && Math.hypot(p.wx - doorW.x, p.wz - doorW.z) < 12);
    if (nearWait.length && stopped && !doorOpen && g.doorOpen < 0.05) {
      this.waitDoorT += dt;
      if (this.waitDoorT > 7) { this.waitDoorT = 0; const p = nearWait[0]; if (t - p.lastSpoke > 20 && !p.persona.quiet) this.say(p, this.recent.pick(WAITDOOR_LINES)); }
    } else this.waitDoorT = 0;

    // biniş / iniş başlatma
    const boarding = this.list.some((p) => p.state === 'toDoor' || p.state === 'atDoor' || (p.state === 'toSeat' && p.pi < 1));
    const exiting = this.list.some((p) => p.state === 'toExit');
    if (stopped && doorOpen && this.boardGap <= 0 && !boarding && !exiting) {
      // inme
      const ex = this.list.filter((p) => p.state === 'seated' && p.requested);
      let started = false;
      for (const p of ex) {
        const dest = STOPS[p.dest];
        const dist = Math.abs(g.routeS - dest.routeS);
        const sc = safeStopCheck(g.loc);
        if (!sc.ok) {
          if (t - p.refuseT > 12) { p.refuseT = t; p.mood -= 3; this.say(p, this.recent.pick(UNSAFE_LINES), 2); }
          continue;
        }
        const endZone = g.routeS > STOPS[STOPS.length - 1].routeS - 60;
        const limit = endZone ? 1e9 : p.missed ? 200 : 78;
        if (dist > limit) {
          if (t - p.refuseT > 12) { p.refuseT = t; this.say(p, this.recent.pick(TOOFAR_LINES), 2); }
          continue;
        }
        p.goodStop = dist < 34 && !p.missed;
        this.startExit(p);
        started = true;
        break;
      }
      if (!started && this.board(nearWait)) { /* başladı */ }
    }
    // duruş uzaklaşırsa bekleme sıfırla
    // hareket
    for (const p of this.list) this.step(p, dt, busPos, fwd);
    // talepler
    for (const p of this.list) {
      if (p.state !== 'seated') continue;
      const dest = STOPS[p.dest];
      const rem = dest.routeS - g.routeS;
      if (!p.requested && rem < 150 && rem > -40) {
        p.requested = true;
        p.reqT = t;
        g.audio.ding();
        const lines = [...(ALIGHT_STOP[p.dest] || []), ...ALIGHT_GENERIC];
        this.say(p, this.recent.pick(lines), 2);
      }
      if (p.requested && !p.missed && g.routeS > dest.routeS + 30) {
        p.missed = true;
        g.stats.missedStops++;
        p.mood -= 15;
        g.addRep(-1);
        this.say(p, this.recent.pick(MISSED_LINES), 2);
      }
      if (p.missed && g.veh.v < 0.3 && doorOpen && t - p.refuseT > 5 && !p.persona.quiet && Math.random() < 0.003) this.say(p, this.recent.pick(MISSED_ACCEPT));
    }
    // arkadan para uzatma
    if (g.settings().passMoney) {
      for (const p of this.list) {
        if (p.state === 'seated' && !p.paid && p.persona.pay !== 'kart' && !p.forwardDone && p.seat && p.seat.z > 1.3 && t - p.seatedAt > 3) {
          p.forwardDone = true;
          this.say(p, this.recent.pick(FORWARD_LINES), 1);
          const mid = this.list.find((q) => q !== p && q.state === 'seated' && q.seat && q.seat.z < p.seat!.z && q.seat.z > 0);
          const self = this;
          setTimeout(() => {
            if (mid && mid.state === 'seated') self.say(mid, self.recent.pick(Math.random() < 0.5 ? CHAIN_LINES : OFFER_LINES), 1);
          }, 3200);
          this.createPayment(p, true);
        }
      }
    }
    // ödeme bekleyenler için sızlanma
    for (const pay of this.cash.items) {
      pay.nagT += dt;
      if (pay.nagT > 32) { pay.nagT = 0; pay.pax.mood -= 3; if (pay.pax.state !== 'gone') this.say(pay.pax, this.recent.pick(NOCHANGE_LINES), 1); }
    }
    // ikinci tepki
    if (this.second) {
      this.second.t -= dt;
      if (this.second.t <= 0) {
        const s = this.second;
        this.second = null;
        const c = this.list.filter((p) => p.state === 'seated' && p.id !== s.skip && t - p.lastSpoke > 3);
        if (c.length) { const q = c[Math.floor(Math.random() * c.length)]; q.brace = 1.1; this.say(q, this.recent.pick(HARD_BRAKE.emergency[q.persona.personality]), 3); }
      }
    }
    this.context(dt);
    this.animate(dt);
    // temizlik
    this.list = this.list.filter((p) => {
      if (p.state === 'gone') { p.fig.group.removeFromParent(); disposeFigure(p.fig); return false; }
      return true;
    });
  }

  private board(near: Pax[]): boolean {
    const g = this.g;
    if (!near.length) return false;
    if (this.onboardCount() >= SEATS.length) {
      const q = near[0];
      if (g.time - q.refuseT > 20) { q.refuseT = g.time; this.say(q, 'Yer kalmamış galiba kaptan, bir sonrakini bekleriz.', 1); }
      return false;
    }
    const doorW = g.bus.body.localToWorld(DOOR_OUT.clone());
    near.sort((a, b) => Math.hypot(a.wx - doorW.x, a.wz - doorW.z) - Math.hypot(b.wx - doorW.x, b.wz - doorW.z));
    const p = near[0];
    const seat = this.chooseSeat(p);
    if (!seat) return false;
    p.seat = seat;
    p.state = 'toDoor';
    g.bus.body.attach(p.fig.group);
    p.fig.group.scale.setScalar(p.fig.spec.scale);
    const lp = p.fig.group.position.clone();
    p.path = [new THREE.Vector3(lp.x, 0.12, lp.z), new THREE.Vector3(2.5, 0.0, -0.65), new THREE.Vector3(1.35, 0.42, -0.65), new THREE.Vector3(0.62, 0.59, -0.65)];
    p.pi = 1;
    p.fig.group.visible = true;
    return true;
  }
  private startExit(p: Pax) {
    const seat = p.seat!;
    p.state = 'toExit';
    const fl = 0.59;
    p.path = [new THREE.Vector3(seat.x, fl, seat.z + 0.05), new THREE.Vector3(0.17, fl, seat.z + 0.05), new THREE.Vector3(0.17, fl, -0.65), new THREE.Vector3(0.62, fl, -0.65), new THREE.Vector3(1.35, 0.42, -0.65), new THREE.Vector3(2.5, 0.0, -0.65), new THREE.Vector3(3.6, 0.1, -0.65)];
    if (seat.z < -1) p.path.splice(1, 1, new THREE.Vector3(0.17, fl, -1.5));
    p.pi = 1;
    p.seat = seat;
    p.fig.group.rotation.y = 0;
  }

  private step(p: Pax, dt: number, busPos: THREE.Vector3, fwd: THREE.Vector3) {
    const g = this.g;
    const spd = p.persona.walk * (p.fig.spec.bag ? 0.92 : 1);
    const walkPath = (final: () => void) => {
      const target = p.path[p.pi];
      const pos = p.fig.group.position;
      const d = target.clone().sub(pos);
      const dist = d.length();
      const stepLen = spd * dt;
      if (dist <= stepLen) {
        pos.copy(target);
        p.pi++;
        if (p.pi >= p.path.length) final();
      } else {
        d.multiplyScalar(stepLen / dist);
        pos.add(d);
        const h = Math.hypot(d.x, d.z);
        if (h > 1e-5) {
          const want = Math.atan2(-d.x, -d.z);
          let dy = want - p.fig.group.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          p.fig.group.rotation.y += dy * Math.min(1, dt * 9);
        }
      }
    };
    if (p.state === 'toDoor') {
      walkPath(() => {
        p.state = 'atDoor';
        p.atDoorT = 0;
        // kapıda konuşma + ödeme
        const D = STOP_DAT[p.dest];
        const dest = (p.persona.boardLine || DEST_TEMPLATE[p.persona.personality]).replace('{D}', D);
        let line = dest;
        if (!p.persona.boardLine && Math.random() < 0.4 && !p.persona.quiet) { const gr = this.recent.pick(GREET_GENERIC[p.persona.personality]); if ((gr + ' ' + dest).length < 92) line = `${gr} ${dest}`; }
        if (p.persona.quiet) line = `${D} gidecektim.`;
        if (p.persona.pay === 'kart' && Math.random() < 0.5) line = `${line} ${this.recent.pick(CARD_LINES)}`.slice(0, 120);
        this.say(p, line, 1);
        this.createPayment(p, false);
      });
    } else if (p.state === 'atDoor') {
      p.atDoorT += dt;
      setPose(p.fig, 'stand', g.time, 0, 0);
      const pay = this.cash.items.find((x) => x.id === p.payId);
      const mode = g.settings().cashMode;
      const wait = mode === 'simple' || p.paid ? 0.9 : 15;
      if (p.atDoorT > wait || (p.paid && p.atDoorT > 0.9)) {
        void pay;
        p.state = 'toSeat';
        p.seat = p.seat!;
        p.path = [...this.seatPath(p.seat)];
        p.pi = 0;
        this.boardGap = 0.5;
        g.stats.boarded++;
      }
    } else if (p.state === 'toSeat') {
      walkPath(() => {
        p.state = 'seated';
        p.seatedAt = g.time;
        const s = p.seat!;
        p.fig.group.position.set(s.x, SEAT_TOP - 0.9 * p.fig.spec.scale, s.z + 0.04);
        p.fig.group.rotation.y = 0;
      });
    } else if (p.state === 'toExit') {
      walkPath(() => {
        // kaldırıma bırak
        g.scene.attach(p.fig.group);
        p.state = 'leaving';
        p.seat = null;
        const wpos = p.fig.group.position.clone();
        const r = new THREE.Vector3(Math.cos(g.veh.yaw), 0, -Math.sin(g.veh.yaw));
        const sign = Math.random() < 0.5 ? 1 : -1;
        p.leaveTarget = wpos.clone().addScaledVector(r, 2.4).addScaledVector(fwd, sign * 6);
        this.finishPax(p);
      });
    } else if (p.state === 'leaving') {
      if (p.leaveTarget) {
        const d = p.leaveTarget.clone().sub(p.fig.group.position);
        d.y = 0;
        const dist = d.length();
        if (dist < 0.3) { p.fade -= dt * 1.2; p.fig.group.scale.setScalar(p.fig.spec.scale * Math.max(0.01, p.fade)); if (p.fade <= 0) p.state = 'gone'; }
        else {
          d.multiplyScalar(Math.min(dist, spd * dt) / dist);
          p.fig.group.position.add(d);
          p.fig.group.position.y += (0.16 - p.fig.group.position.y) * Math.min(1, dt * 6);
          p.fig.group.rotation.y = Math.atan2(-d.x, -d.z);
        }
      } else p.state = 'gone';
    }
    void busPos;
  }
  private finishPax(p: Pax) {
    const g = this.g;
    g.stats.paxServed++;
    const bonus = g.seatBonus;
    const mood = clamp(p.mood + bonus, 0, 100);
    g.stats.moods.push(mood);
    if (p.goodStop) { g.stats.goodStops++; g.addRep(0.6); p.mood += 6; if (Math.random() < 0.6) this.say(p, this.recent.pick(GOODSTOP_LINES), 1); else this.say(p, this.recent.pick(THANKS_LINES[p.persona.personality]), 1); }
    else if (mood > 55 && Math.random() < 0.8) this.say(p, this.recent.pick(THANKS_LINES[p.persona.personality]), 1);
    else if (mood <= 55) this.say(p, this.recent.pick(['Neyse, iyi günler.', 'Bir dahaki sefere biraz daha dikkat edin kaptan.', 'İyi günler.']), 1);
    if (mood >= 85) {
      const tip = Math.random() < 0.5 ? 250 : 500;
      g.stats.tips += tip;
      g.toast(`Bahşiş aldınız: ${fmtTL(tip)}`, 'good');
    }
    g.addRep((mood - 60) / 80);
  }

  // ---- Bağlamsal konuşmalar ----
  private context(dt: number) {
    const g = this.g;
    const t = g.time;
    const seated = this.list.filter((p) => p.state === 'seated');
    if (!seated.length) return;
    for (const k of Object.keys(this.ctxCool)) this.ctxCool[k] -= dt;
    const can = (k: string, cd: number) => (this.ctxCool[k] ?? 0) <= 0 && ((this.ctxCool[k] = cd), true);
    const speaker = () => {
      const c = seated.filter((p) => t - p.lastSpoke > 8 && !p.persona.quiet);
      return c.length ? c[Math.floor(Math.random() * c.length)] : null;
    };
    const busy = g.speaking();
    if (!busy && Math.random() < dt * 0.4) {
      const w = g.weather;
      if (w.rain > 0.5 && g.wipers === 0 && (this.ctxCool['wip'] ?? 0) <= 0) { const p = speaker(); if (p && can('wip', 50)) this.say(p, this.recent.pick(WEATHER_LINES.wipers), 2); }
      else if (g.night > 0.55 && !g.lightsOn && (this.ctxCool['lig'] ?? 0) <= 0) { const p = speaker(); if (p && can('lig', 70)) this.say(p, this.recent.pick(WEATHER_LINES.lights), 2); }
      else if (g.cabinTemp > 27 && g.ac !== 1 && !this.acReq && (this.ctxCool['hot'] ?? 0) <= 0) { const p = speaker(); if (p && can('hot', 90)) { this.say(p, this.recent.pick(WEATHER_LINES.hot), 2); this.acReq = { kind: 'hot', t: t }; } }
      else if (g.cabinTemp < 11 && g.ac !== 2 && !this.acReq && (this.ctxCool['cold'] ?? 0) <= 0) { const p = speaker(); if (p && can('cold', 90)) { this.say(p, this.recent.pick(WEATHER_LINES.cold), 2); this.acReq = { kind: 'cold', t: t }; } }
      else if (g.radioOn && g.radioVol > 0.82 && (this.ctxCool['rad'] ?? 0) <= 0) { const p = speaker(); if (p && can('rad', 60)) this.say(p, this.recent.pick(WEATHER_LINES.radioLoud), 1); }
      else if (g.weather.fog > 0.5 && !g.lightsOn && (this.ctxCool['fog'] ?? 0) <= 0) { const p = speaker(); if (p && can('fog', 80)) this.say(p, this.recent.pick(WEATHER_LINES.fog), 1); }
      else if (g.dirt > 0.65 && (this.ctxCool['dirt'] ?? 0) <= 0) { const p = speaker(); if (p && can('dirt', 120)) this.say(p, this.recent.pick(WEATHER_LINES.dirty), 1); }
    }
    // klima isteğine cevap
    if (this.acReq) {
      const ok = (this.acReq.kind === 'hot' && g.ac === 1) || (this.acReq.kind === 'cold' && g.ac === 2);
      if (ok) { const p = speaker() || seated[0]; this.say(p, this.recent.pick(WEATHER_LINES.thanksAC), 1); seated.forEach((q) => (q.mood += 6)); this.acReq = null; }
      else if (t - this.acReq.t > 40) { seated.forEach((q) => (q.mood -= 3)); this.acReq = null; }
    }
    // sohbet
    const freq = g.settings().chatter;
    this.chatT -= dt * (freq > 0 ? freq : 0);
    if (this.chatT <= 0 && freq > 0) {
      this.chatT = rand(26, 52);
      if (!busy && g.veh.v > 2) {
        const p = speaker();
        if (p) {
          let line: string;
          if (p.persona.lines && p.persona.lines.length && Math.random() < 0.65) line = this.recent.pick(p.persona.lines);
          else if (g.dirt < 0.15 && Math.random() < 0.2) line = this.recent.pick(WEATHER_LINES.clean);
          else if (g.weather.rain > 0.3 && Math.random() < 0.4) line = this.recent.pick(WEATHER_LINES.rain);
          else line = this.recent.pick(IDLE_GENERAL);
          this.say(p, line);
        }
      }
    }
    void DOOROPEN_LINES;
  }

  private animate(dt: number) {
    const g = this.g;
    const lean = clamp(-g.veh.ax * 0.05, -0.12, 0.5);
    const side = clamp(-g.veh.ay * 0.025, -0.25, 0.25);
    for (const p of this.list) {
      p.brace = Math.max(0, p.brace - dt);
      const f = p.fig;
      if (p.state === 'toDoor' || p.state === 'toSeat' || p.state === 'toExit' || p.state === 'leaving') {
        setPose(f, 'walk', g.time, p.state === 'toExit' || p.state === 'toSeat' ? Math.max(0, lean * 0.5) : 0, 0);
      } else if (p.state === 'seated') {
        if (p.brace > 0) setPose(f, 'brace', g.time, lean, side);
        else setPose(f, 'sit', g.time, lean, side);
      }
    }
  }
}
