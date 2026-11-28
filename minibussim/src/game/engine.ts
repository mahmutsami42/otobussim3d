import * as THREE from 'three';
import { clamp, lerp, TIME_SCALE, SPEED_LIMIT, MAX_X, MAX_Z, fmtClock, fmtTL, smooth } from './constants';
import {
  START_POS, SERVICE_POS, STOPS, CLOSURE_KEY, locate, routeProgress, onAsphalt, BUMPS, lightState, Loc, HAIL_SPOTS, hailPos, DISTRICT_NAMES,
} from './world';
import { buildCity, City } from './city';
import { buildBus, BusModel, DRIVER_EYE } from './bus';
import { Vehicle, VehInput, VehEnv, IDLE } from './vehicle';
import { Traffic } from './traffic';
import { Atmosphere } from './atmosphere';
import { AudioEngine, Speech, VoiceProfile } from './audio';
import { Nav, drawNavMap, MapOpts } from './nav';
import { PaxSystem, Stats, newStats, Ctx } from './passengers';
import { ui, bridge, saveGame, saveSettings, Settings, Report, HudData, emptyHud } from './store';
import { boxTotal, DENOMS, sumParts } from './cash';
import { drawCluster, drawRadio } from './dash';

export interface ShiftOpts { hour: number; weather: string; driveMode: 'accessible' | 'simulation'; cashMode: 'simple' | 'standard' | 'simulation'; passMoney: boolean; graphics: 0 | 1 | 2 }
const NAV_VOICE: VoiceProfile = { pitch: 1.0, rate: 1.0, gender: 'f', idx: 0 };
const CAMS = ['Sürücü', 'Takip', 'Yakın dış', 'Kaput', 'Yolcu alanı', 'Serbest'];

export class Game implements Ctx {
  scene = new THREE.Scene();
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  city: City; atmo: Atmosphere; traffic: Traffic; bus: BusModel; veh = new Vehicle(); audio = new AudioEngine(); speech = new Speech();
  nav: Nav; pax: PaxSystem;
  closed = new Set<string>([CLOSURE_KEY]);
  container: HTMLElement;
  raf = 0; last = 0; frame = 0; dtLast = 0.016;
  q: number;
  // oyun durumu
  playing = false;
  time = 0; shiftT = 0; startHour = 7.5; menuHour = 8.4;
  stats: Stats = newStats();
  weatherOpt = 'acik';
  weather = { rain: 0, fog: 0, cloud: 0.1 };
  wTarget = { rain: 0, fog: 0, cloud: 0.1 };
  wet = 0; baseTemp = 14; outTemp = 14; cabinTemp = 18;
  doorOpen = 0; doorTarget = 0;
  handbrake = true; indL = false; indR = false; hazard = false; lightsOn = false; wipers = 0; ac = 0; radioOn = true; radioVol = 0.6;
  throttle = 0; brake = 0; steerIn = 0; clutchKey = false; hornKey = false;
  cam = 0; lookYaw = 0; lookPitch = 0; orbitYaw = 0; orbitPitch = 0.25; orbitDist = 9.5; chaseYaw = 0; freeDist = 12;
  onFoot = false; foot = { x: 0, z: 0, yaw: 0, pitch: 0 };
  loc: Loc = { edge: null, s: 0, lat: 0, atNode: -1, street: '', district: '' };
  routeS = 0; routeSeg = 0; target = 1;
  arrived = new Set<number>(); endTimer = 0;
  rep = 10;
  keys = new Set<string>();
  shake = 0; moveT = 0;
  spoken = { until: 0, prio: 0 };
  subQueue: { speaker: string; text: string; prio: number; profile: VoiceProfile }[] = [];
  subCur: { until: number; prio: number } | null = null; subId = 0;
  toastId = 0;
  brakeLevel = 0; ignoreBrakeUntil = 0; squeal = 0;
  speedingT = 0; speedFineCool = 0; redCool = 0; lastNode = -1; pedCool = 0; wrongCool = 0;
  bumpCool = new Map<number, number>(); collCool = 0; offToastCool = 0; doorWarnCool = 0;
  flatAt = 9999; hudT = 0; dashT = 0; gpsT = 0; paintT = 0; lastPaintDirt = -1; lastPaintBody = -1; radioT = 0;
  wiperT = 0; wiperAng = 0; wiperPrev = 0;
  ws = { rain: 0, ang: 0, mode: 0, speed: 0 };
  tutorialDone = false; movedOnce = false;
  seatBonus = 0;
  drag = { active: false, x: 0, y: 0, moved: 0, btn: 0 };
  gp = { prev: [] as boolean[] };
  raycaster = new THREE.Raycaster();
  weatherVarT = 0;
  shiftActive = false;
  fadeT = 0;
  doorSnd = 0;
  rivalT = 0;
  tmpV = new THREE.Vector3();
  camVel = new THREE.Vector3(); prevCam = new THREE.Vector3();
  get paused() { return ui.state.screen !== 'playing' || !this.playing; }

  constructor(container: HTMLElement) {
    this.container = container;
    const s = ui.state.settings;
    this.q = s.graphics;
    this.renderer = new THREE.WebGLRenderer({ antialias: this.q > 0, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, [1, 1.5, 2][this.q]));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, [450, 800, 1400][this.q]);
    this.city = buildCity(this.scene, this.q);
    this.atmo = new Atmosphere(this.scene, this.renderer, this.q);
    this.traffic = new Traffic(this.scene, this.closed, this.q);
    this.bus = buildBus();
    this.scene.add(this.bus.root);
    this.nav = new Nav(this.closed);
    this.nav.say = (t) => this.navSay(t);
    this.nav.onOffRoute = () => { this.stats.offRoute++; };
    this.nav.onWrongWay = () => this.fine('Tek yönlü yola ters girme', 8000);
    this.pax = new PaxSystem(this);
    this.traffic.rivalWants = (id) => this.pax.waitingAt(`s${id}`) > 0 && Math.hypot(STOPS[id].pos.x - this.veh.x, STOPS[id].pos.z - this.veh.z) > 70;
    this.traffic.onRivalPick = (id) => { this.pax.rivalTake(`s${id}`); };
    this.placeBusAtStart();
    this.applyConditionVisuals(true);
    bridge.game = this;
    ui.set({ speechOk: this.speech.available, loaded: true });
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const el = this.renderer.domElement;
    el.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    el.addEventListener('wheel', this.onWheel, { passive: true });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { this.keys.clear(); this.hornKey = false; this.audio.horn(false); });
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    window.setTimeout(() => ui.set({ speechOk: this.speech.available }), 1200);
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.audio.dispose();
    this.speech.cancel();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
  resize = () => {
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };
  // ------------------------------------------------------------ Ctx
  settings(): Settings { return ui.state.settings; }
  hour() { return this.playing ? this.startHour + (this.shiftT * TIME_SCALE) / 3600 : this.menuHour; }
  get night() { return this.atmo.night; }
  get lightsOnV() { return this.lightsOn; }
  get radioOnV() { return this.radioOn; }
  get dirt() { return ui.state.save.dirt; }
  speaking() { return performance.now() < this.spoken.until; }
  addRep(d: number) { this.rep = clamp(this.rep + d, 0, 100); }
  toast(text: string, kind: 'info' | 'warn' | 'good' = 'info') {
    const id = ++this.toastId;
    const list = [...ui.state.toasts.slice(-3), { id, text, kind }];
    ui.set({ toasts: list });
    window.setTimeout(() => ui.set({ toasts: ui.state.toasts.filter((t) => t.id !== id) }), 4200);
  }
  fine(text: string, amount: number) {
    this.stats.fines.push({ text, amount });
    this.toast(`Ceza: ${text} · ${fmtTL(amount)}`, 'warn');
    this.addRep(-1.5);
  }
  navSay(text: string) {
    const s = ui.state.settings;
    this.speech.speak(text, NAV_VOICE, 'nav', s.navVol);
    this.nav.hud.notice = text;
    this.nav.noticeT = 4.5;
  }
  // altyazı + ses (tek kaynak)
  say(speaker: string, text: string, prio: number, profile: VoiceProfile) {
    const cur = this.subCur;
    if (cur && prio > cur.prio && prio >= 3) { this.subQueue = []; this.showSub({ speaker, text, prio, profile }); return; }
    if (this.subQueue.length >= 2) {
      const i = this.subQueue.findIndex((q) => q.prio < prio);
      if (i >= 0) this.subQueue.splice(i, 1);
      else return;
    }
    this.subQueue.push({ speaker, text, prio, profile });
    this.subQueue.sort((a, b) => b.prio - a.prio);
  }
  private showSub(it: { speaker: string; text: string; prio: number; profile: VoiceProfile }) {
    const s = ui.state.settings;
    const dur = clamp((1.7 + it.text.length * 0.06) * s.subtitleDur, 2.2, 7.5) * 1000;
    const now = performance.now();
    this.subCur = { until: now + dur, prio: it.prio };
    this.spoken.until = now + dur * 0.85;
    ui.set({ subtitle: { speaker: it.speaker, text: it.text, id: ++this.subId } });
    this.speech.speak(it.text, it.profile, 'pax', s.paxVol);
    this.audio.setDuck(true);
  }
  private subTick() {
    const now = performance.now();
    if (this.subCur && now >= this.subCur.until) {
      this.subCur = null;
      ui.set({ subtitle: null });
      this.audio.setDuck(false);
    }
    if (!this.subCur && this.subQueue.length) {
      const it = this.subQueue.shift()!;
      this.showSub(it);
    }
  }
  settingsPatch(p: Partial<Settings>) { ui.set({ settings: { ...ui.state.settings, ...p } }); saveSettings(); }
  // ------------------------------------------------------------ girdi
  isDown(a: string) { const k = ui.state.settings.keys[a] || []; return k.some((c) => this.keys.has(c)); }
  onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (ui.state.screen === 'settings' && (window as any).__rebind) return;
    const code = e.code;
    const gameKey = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'Tab'].includes(code);
    if (gameKey) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(code);
    const keys = ui.state.settings.keys;
    const acts = Object.keys(keys).filter((a) => keys[a].includes(code));
    for (const a of acts) this.doAction(a, true);
  };
  onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    const keys = ui.state.settings.keys;
    if (keys.horn?.includes(e.code)) { this.hornKey = false; this.audio.horn(false); }
  };
  onMouseDown = (e: MouseEvent) => {
    this.drag = { active: true, x: e.clientX, y: e.clientY, moved: 0, btn: e.button };
  };
  onMouseMove = (e: MouseEvent) => {
    if (!this.drag.active) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX; this.drag.y = e.clientY;
    this.drag.moved += Math.abs(dx) + Math.abs(dy);
    if (this.onFoot) { this.foot.yaw -= dx * 0.004; this.foot.pitch = clamp(this.foot.pitch - dy * 0.003, -1.2, 1.2); return; }
    if (this.cam === 0 || this.cam === 3 || this.cam === 4) {
      this.lookYaw = clamp(this.lookYaw - dx * 0.0045, -2.4, 2.4);
      this.lookPitch = clamp(this.lookPitch - dy * 0.0035, -0.8, 0.8);
    } else {
      this.orbitYaw -= dx * 0.005;
      this.orbitPitch = clamp(this.orbitPitch + dy * 0.004, -0.1, 1.2);
    }
  };
  onMouseUp = (e: MouseEvent) => {
    if (!this.drag.active) return;
    const wasClick = this.drag.moved < 5;
    this.drag.active = false;
    if (wasClick && this.playing && ui.state.screen === 'playing' && !this.onFoot && (this.cam === 0 || this.cam === 4)) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const m = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(m, this.camera);
      const hits = this.raycaster.intersectObjects(this.bus.clickables, false);
      if (hits.length) {
        const a = hits[0].object.userData.action as string;
        if (a) {
          this.audio.click();
          if (a === 'engine') this.doAction('engine');
          else if (a === 'cam') this.doAction('camera');
          else this.doAction(a);
        }
      }
    }
  };
  onWheel = (e: WheelEvent) => {
    const d = Math.sign(e.deltaY);
    if (this.cam === 5) this.freeDist = clamp(this.freeDist + d * 1.2, 4, 30);
    else if (this.cam === 1 || this.cam === 2) this.orbitDist = clamp(this.orbitDist + d * 0.8, 5, 18);
  };
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && pads[0];
    if (!p) return null;
    const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);
    const edge = (i: number, act: string) => {
      const d = !!p.buttons[i]?.pressed;
      if (d && !this.gp.prev[i]) this.doAction(act, true);
      this.gp.prev[i] = d;
    };
    edge(0, 'door'); edge(1, 'handbrake'); edge(2, 'engine'); edge(3, 'camera'); edge(4, 'indL'); edge(5, 'indR'); edge(9, 'pause'); edge(8, 'gps');
    edge(12, 'gearUp'); edge(13, 'gearDown'); edge(14, 'lights'); edge(15, 'wipers'); edge(10, 'cash'); edge(11, 'exit');
    return { steer: dz(p.axes[0] || 0), thr: p.buttons[7]?.value || 0, brk: p.buttons[6]?.value || 0 };
  }

  doAction(a: string, fromKey = false) {
    const st = ui.state;
    if (a === 'pause') {
      if (st.screen === 'playing' && this.playing) { ui.set({ screen: 'paused', prevScreen: 'playing', cash: { ...st.cash, open: false } }); this.pax.cash.open = false; }
      else if (st.screen === 'paused') ui.set({ screen: 'playing' });
      else if (st.screen === 'help') ui.set({ screen: st.prevScreen });
      else if (st.screen === 'garage' && this.playing) ui.set({ screen: 'playing' });
      return;
    }
    if (a === 'help') { if (st.screen === 'help') ui.set({ screen: st.prevScreen }); else if (st.screen === 'playing' || st.screen === 'menu') ui.set({ screen: 'help', prevScreen: st.screen }); return; }
    if (!this.playing || st.screen !== 'playing') return;
    if (a === 'horn' && fromKey) { this.hornKey = true; if (!this.onFoot) this.audio.horn(true); return; }
    const veh = this.veh;
    const sd = ui.state.settings;
    const manual = sd.transmission === 'manual';
    if (this.onFoot) {
      if (a === 'exit') { this.tryEnter(); return; }
      if (a === 'interact') { this.interactFoot(); return; }
      if (a === 'gearUp') return;
      if (a === 'service') { this.openService(); return; }
      if (a === 'door') { if (this.nearBus(4)) this.toggleDoor(); return; }
      if (a === 'camera' || a === 'hud') { /* geç */ }
      else if (a === 'indL' || a === 'gearDown') return;
    }
    switch (a) {
      case 'engine':
        if (this.onFoot) return;
        if (veh.engineOn) { veh.stopEngine(); this.toast('Motor durduruldu', 'info'); }
        else if (veh.fuel <= 0) { this.toast('Yakıt bitti! Servis noktasından yakıt alın.', 'warn'); this.audio.beep(); }
        else if (manual && sd.driveMode === 'simulation' && veh.gear !== 0 && !this.clutchKey) { this.toast('Motoru çalıştırmak için vitesi boşa alın ya da debriyaja (Shift) basın.', 'warn'); this.audio.beep(); }
        else if (veh.startEngine()) { this.audio.crank(); if (veh.stalled) veh.stalled = false; this.toast('Motor çalıştırılıyor…', 'info'); }
        break;
      case 'handbrake': if (!this.onFoot) { this.handbrake = !this.handbrake; this.audio.click(); } break;
      case 'gearUp': case 'gearDown': {
        if (this.onFoot) return;
        const dir = a === 'gearUp' ? 1 : -1;
        if (!manual && Math.abs(veh.v) > 1.2 && ((veh.sel === 1 && dir < 0 && veh.v > 0) || (veh.sel === -1 && dir > 0) || (veh.sel === 0 && false))) { this.toast('Vites değiştirmek için aracı durdurun.', 'warn'); return; }
        if (manual && sd.driveMode === 'simulation' && !this.clutchKey && veh.gear !== 0 && Math.abs(veh.v) > 0.5) { ui.state.save.engine = Math.max(0, ui.state.save.engine - 0.4); this.toast('Debriyaja basmadan vites değiştirdiniz, şanzıman zorlandı!', 'warn'); }
        veh.gearShift(dir, manual);
        this.audio.click();
        break;
      }
      case 'indL': this.indL = !this.indL; if (this.indL) { this.indR = false; this.hazard = false; } break;
      case 'indR': this.indR = !this.indR; if (this.indR) { this.indL = false; this.hazard = false; } break;
      case 'hazard': this.hazard = !this.hazard; if (this.hazard) { this.indL = this.indR = false; } break;
      case 'lights': this.lightsOn = !this.lightsOn; this.audio.click(); break;
      case 'wipers': this.wipers = (this.wipers + 1) % 3; this.audio.click(); break;
      case 'door': this.toggleDoor(); break;
      case 'cash': this.toggleCash(); break;
      case 'camera': this.cam = this.nextCam(); this.lookYaw = this.lookPitch = 0; break;
      case 'gps':
        if (Math.abs(veh.v) > 2.2) { this.toast('Rota özeti için aracı durdurun.', 'warn'); break; }
        ui.set({ gpsOpen: !st.gpsOpen });
        break;
      case 'exit': this.tryExit(); break;
      case 'service': this.openService(); break;
      case 'hud': setHudMode(); break;
      case 'ac': this.ac = (this.ac + 1) % 3; this.toast(['Klima/ısıtıcı kapalı', 'Klima açık', 'Isıtıcı açık'][this.ac], 'info'); this.audio.click(); break;
      case 'radio': this.radioOn = !this.radioOn; this.audio.musicOn = this.radioOn; this.audio.click(); break;
      case 'volUp': this.radioVol = clamp(this.radioVol + 0.1, 0, 1); this.audio.radioVol = this.radioVol; break;
      case 'volDown': this.radioVol = clamp(this.radioVol - 0.1, 0, 1); this.audio.radioVol = this.radioVol; break;
    }
    function setHudMode() {
      const order: Settings['hudMode'][] = ['full', 'minimal', 'dashboard'];
      const m = order[(order.indexOf(ui.state.settings.hudMode) + 1) % 3];
      ui.set({ settings: { ...ui.state.settings, hudMode: m } });
    }
  }
  nextCam() {
    let c = this.cam;
    for (let i = 0; i < 6; i++) {
      c = (c + 1) % 6;
      if (c === 5 && !(Math.abs(this.veh.v) < 0.3 && this.handbrake)) continue;
      return c;
    }
    return 0;
  }
  toggleDoor() {
    const veh = this.veh;
    if (this.doorTarget === 0) {
      if (Math.abs(veh.v) > 0.4) { this.toast('Araç hareket halindeyken kapı açılamaz!', 'warn'); this.audio.beep(); return; }
      this.doorTarget = 1;
      this.audio.door();
    } else {
      if (this.pax.doorBusy()) { this.toast('Yolcu biniyor ya da iniyor, kapıyı kapatamazsınız.', 'warn'); this.audio.beep(); return; }
      this.doorTarget = 0;
      this.audio.door();
    }
  }
  toggleCash() {
    if (Math.abs(this.veh.v) > 5.6) { this.toast('Hızlıyken kasa kullanılamaz. Yavaşlayın.', 'warn'); return; }
    this.pax.cash.open = !this.pax.cash.open;
    this.pax.cash.sync();
  }
  cashPick(id: number, amount: number) { this.pax.resolveById(id, amount); }
  cashHand(d: number, delta: number) {
    const c = this.pax.cash;
    const cur = c.hand[d] || 0;
    const nv = clamp(cur + delta, 0, c.box[d] || 0);
    c.hand[d] = nv;
    c.sync();
  }
  cashClear() { this.pax.cash.hand = {}; this.pax.cash.sync(); }
  cashGive(id: number) {
    const c = this.pax.cash;
    const parts = DENOMS.filter((d) => (c.hand[d] || 0) > 0).map((d) => ({ d, c: c.hand[d] }));
    this.pax.resolveById(id, sumParts(parts), parts);
  }
  closeCash() { this.pax.cash.open = false; this.pax.cash.sync(); }
  // ------------------------------------------------------------ yaya modu
  nearBus(r: number) {
    const lp = this.bus.root.worldToLocal(new THREE.Vector3(this.foot.x, 0, this.foot.z));
    const dx = Math.max(Math.abs(lp.x) - 1.1, 0), dz = Math.max(Math.abs(lp.z) - 3.3, 0);
    return Math.hypot(dx, dz) < r;
  }
  tryExit() {
    const veh = this.veh;
    if (Math.abs(veh.v) > 0.3) { this.toast('Hareket halindeyken araçtan inilmez!', 'warn'); this.audio.beep(); return; }
    if (!this.handbrake) { this.toast('Araçtan inmeden önce el frenini çekin (Boşluk).', 'warn'); return; }
    const p = this.bus.root.localToWorld(new THREE.Vector3(-2.0, 0, -1.5));
    this.foot = { x: p.x, z: p.z, yaw: veh.yaw + 1.3, pitch: -0.1 };
    this.onFoot = true;
    this.cam = 0;
    this.audio.horn(false);
    this.toast('Araçtan indiniz. Araca binmek için G, kontrol için E tuşu.', 'info');
  }
  tryEnter() {
    const lp = this.bus.root.worldToLocal(new THREE.Vector3(this.foot.x, 0, this.foot.z));
    if (Math.hypot(lp.x + 1.7, lp.z + 1.5) > 3.4) { this.toast('Sürücü kapısına yaklaşın.', 'warn'); return; }
    this.onFoot = false;
    this.cam = 0;
    ui.set({ inspect: { open: false, rows: [] } });
  }
  interactFoot() {
    if (this.nearService(this.foot.x, this.foot.z, 24)) { this.openService(); return; }
    if (!this.nearBus(5)) return;
    const s = ui.state.save;
    const row = (label: string, value: number, note: string) => ({ label, value: Math.round(value), note });
    const rows = [
      row('Gövde (kaporta)', s.body, s.body > 80 ? 'Hafif çizikler var.' : s.body > 50 ? 'Ezikler ve boya kaybı var.' : 'Ciddi hasar — onarım gerekli.'),
      row('Motor', s.engine, s.engine > 70 ? 'Düzgün çalışıyor.' : 'Bakım zamanı yaklaşıyor.'),
      row('Lastikler', s.tires, s.flat ? 'Bir lastik patlak! Servis gerekli.' : s.tires > 60 ? 'Diş derinliği yeterli.' : 'Lastikler aşınmış.'),
      row('Frenler', s.brakes, s.brakes > 60 ? 'Balatalar iyi.' : 'Balatalar incelmiş.'),
      row('Temizlik', (1 - s.dirt) * 100, s.dirt < 0.3 ? 'Araç temiz.' : 'Yıkama önerilir.'),
      row('Yakıt', (this.veh.fuel / this.veh.tank) * 100, `${this.veh.fuel.toFixed(1).replace('.', ',')} litre`),
    ];
    ui.set({ inspect: { open: !ui.state.inspect.open, rows } });
  }
  nearService(x: number, z: number, r = 22) { return Math.hypot(x - SERVICE_POS.x, z - SERVICE_POS.z) < r; }
  openService() {
    const near = this.onFoot ? this.nearService(this.foot.x, this.foot.z, 26) : this.nearService(this.veh.x, this.veh.z, 22) && Math.abs(this.veh.v) < 1;
    if (!near) { this.toast('Servis noktası: Usta Oto Servis (rotanın başındaki akaryakıt istasyonu).', 'warn'); return; }
    ui.set({ screen: 'garage', prevScreen: 'playing', save: { ...ui.state.save } });
  }
  // ------------------------------------------------------------ vardiya
  placeBusAtStart() {
    const v = this.veh;
    v.x = START_POS.x; v.z = START_POS.z; v.yaw = -Math.PI / 2; v.v = 0; v.steer = 0;
    this.chaseYaw = v.yaw;
  }
  applyConditionVisuals(force = false) {
    const s = ui.state.save;
    if (force || Math.abs(s.dirt - this.lastPaintDirt) > 0.04 || Math.abs(s.body - this.lastPaintBody) > 4) {
      this.bus.setPaint(100 - s.body, s.dirt);
      this.lastPaintDirt = s.dirt; this.lastPaintBody = s.body;
    }
    this.bus.setSeatCover(s.upgrades.seats ? 0x6a7a96 : 0xffffff);
    this.seatBonus = s.upgrades.seats * 5;
  }
  startShift(o: ShiftOpts) {
    this.audio.init();
    const sd = ui.state.settings;
    const settings: Settings = {
      ...sd, driveMode: o.driveMode, cashMode: o.cashMode, passMoney: o.passMoney, graphics: o.graphics,
      transmission: o.driveMode === 'simulation' ? 'manual' : 'auto', steerAssist: o.driveMode !== 'simulation', brakeAssist: o.driveMode !== 'simulation',
    };
    ui.set({ settings });
    saveSettings();
    const save = ui.state.save;
    this.weatherOpt = o.weather;
    this.startHour = o.hour;
    this.shiftT = 0; this.time = 0;
    this.stats = newStats();
    this.rep = save.rep;
    const v = this.veh;
    this.placeBusAtStart();
    v.engineOn = false; v.stalled = false; v.rpm = 0; v.gear = 0; v.sel = 0; v.autoGear = 1; v.fuel = save.fuel; v.odo = save.odo; v.temp = 35;
    this.handbrake = true; this.indL = this.indR = this.hazard = false; this.lightsOn = false; this.wipers = 0; this.ac = 0;
    this.doorOpen = 0; this.doorTarget = 0; this.onFoot = false; this.cam = 0; this.lookYaw = this.lookPitch = 0;
    this.baseTemp = [8, 12, 17, 23, 29][Math.floor(Math.random() * 5)];
    const W: Record<string, [number, number, number]> = { acik: [0, 0, 0.1], bulutlu: [0, 0, 0.7], hafif: [0.45, 0, 0.8], siddetli: [1, 0.1, 1], sisli: [0, 0.85, 0.5], degisken: [0, 0, 0.2] };
    const w = W[o.weather] || W.acik;
    this.wTarget = { rain: w[0], fog: w[1], cloud: w[2] };
    this.weather = { ...this.wTarget };
    this.wet = w[0] > 0.2 ? 0.8 : 0;
    this.weatherVarT = o.weather === 'degisken' ? 80 : 0;
    this.cabinTemp = this.baseTemp + 2;
    this.closed.clear();
    this.closed.add(CLOSURE_KEY);
    this.nav.reset(1);
    this.pax.reset();
    this.pax.spawnForShift(o.hour);
    this.traffic.setDensity(this.trafficFactor(o.hour));
    this.arrived.clear(); this.endTimer = 0; this.target = 1; this.routeSeg = 0; this.routeS = 0;
    this.tutorialDone = false; this.movedOnce = false;
    this.brakeLevel = 0; this.speedingT = 0;
    const tirePenalty = save.tires < 30 ? 0.4 : 0.12;
    this.flatAt = save.flat ? 0 : Math.random() < tirePenalty ? 60 + Math.random() * 90 : 99999;
    this.radioOn = true; this.audio.musicOn = true;
    this.subQueue = []; this.subCur = null;
    ui.set({ screen: 'playing', subtitle: null, toasts: [], report: null, gpsOpen: false, inspect: { open: false, rows: [] } });
    this.audio.setVolumes({ engine: settings.engineVol, ambient: settings.ambientVol, music: settings.musicVol });
    this.audio.radioVol = this.radioVol;
    this.rivalT = 35;
    this.traffic.cars.filter((c) => c.rival || Math.hypot(c.x - START_POS.x, c.z - START_POS.z) < 60).forEach((c) => (c.active = false));
    this.traffic.rival = null;
    this.applyConditionVisuals(true);
    this.playing = true;
    this.fadeT = 1;
    ui.set({ fade: 1 });
    window.setTimeout(() => ui.set({ fade: 0 }), 60);
    window.setTimeout(() => {
      this.navSay('Navigasyon başlatıldı. Hat on iki, Merkez, Üniversite, Otogar güzergâhı. İlk durak, Eski Merkez Çarşı.');
      this.nav.hud.notice = 'Hat 12 · Merkez – Üniversite – Otogar. İlk durak: Eski Merkez Çarşı.';
    }, 1200);
  }
  trafficFactor(h: number) { return (h >= 7 && h < 10) || (h >= 16.5 && h < 19.5) ? 1 : h >= 22 || h < 6 ? 0.3 : 0.75; }
  endShift() {
    if (!this.playing) return;
    const st = this.stats;
    const save = ui.state.save;
    const x = this.pax;
    const avgMood = st.moods.length ? st.moods.reduce((a, b) => a + b, 0) / st.moods.length : 70;
    const cl = (v: number) => Math.round(clamp(v, 0, 100));
    const finesTotal = st.fines.reduce((s, f) => s + f.amount, 0);
    const safe = cl(100 - st.collisions * 14 - st.fines.length * 6 - st.speedingSec * 0.8);
    const smooth = cl(100 - st.hardBrakes * 8 - st.emergency * 16 - st.corners * 4);
    const route = cl(100 - st.offRoute * 15 - st.missedPickups * 6 - st.missedStops * 6);
    const lates = st.lates.length ? st.lates.reduce((a, b) => a + Math.max(0, b), 0) / st.lates.length : 0;
    const timing = cl(100 - lates * 4);
    const expected = x.cash.float + x.cash.expectedAdd;
    const actual = boxTotal(x.cash.box);
    const diff = actual - expected;
    const cashAcc = cl(100 - st.changeErrors * 14 - Math.abs(diff) / 50);
    const clean = cl((1 - save.dirt) * 100);
    const cond = cl((save.body + save.engine + save.tires + save.brakes) / 4);
    const overall = avgMood * 0.25 + safe * 0.17 + smooth * 0.15 + route * 0.1 + timing * 0.08 + cashAcc * 0.12 + clean * 0.05 + cond * 0.08;
    const stars = overall >= 88 ? 5 : overall >= 76 ? 4 : overall >= 60 ? 3 : overall >= 44 ? 2 : 1;
    const net = st.fares + st.tips + Math.min(0, diff) - finesTotal;
    const repChange = Math.round((stars - 3) * 3 + (avgMood - 65) / 12);
    const notes: string[] = [];
    if (st.emergency > 0) notes.push('Ani frenlerde yolcular korktu. Duraklara daha erken yavaşlayın.');
    if (st.changeErrors > 0) notes.push('Para üstü hataları kasa farkına ve yolcu şikâyetine yol açtı.');
    if (st.offRoute > 0) notes.push('Güzergâh dışına çıkmak zaman kaybettirdi.');
    if (st.goodStops > 2) notes.push('Güvenli ve uygun yerlerde durarak hizmet puanı kazandınız.');
    if (st.collisions > 0) notes.push('Çarpışmalar araca hasar verdi, yolcuları korkuttu ve itibarınızı düşürdü.');
    if (!notes.length) notes.push('Temiz ve sakin bir vardiya. Tebrikler!');
    const rep: Report = {
      day: save.day, pax: st.paxServed, fares: st.fares, tips: st.tips, cashDiff: diff, fines: st.fines, satisfaction: cl(avgMood),
      scores: [
        { label: 'Yolcu memnuniyeti', value: cl(avgMood) }, { label: 'Güvenli sürüş', value: safe }, { label: 'Yumuşak frenleme ve viraj', value: smooth },
        { label: 'Güzergâha uyum', value: route }, { label: 'Varış zamanı', value: timing }, { label: 'Nakit doğruluğu', value: cashAcc },
        { label: 'Araç temizliği', value: clean }, { label: 'Araç durumu', value: cond },
      ],
      hardBrakes: st.hardBrakes, emergency: st.emergency, corners: st.corners, collisions: st.collisions, offRoute: st.offRoute, goodStops: st.goodStops, missedStops: st.missedStops,
      stars, net, repChange, cardPax: st.cardPax, cashPax: st.cashPax, notes, expected, actual, start: x.cash.float,
    };
    // kalıcı durum
    save.money = Math.max(0, save.money + net);
    save.rep = clamp(save.rep + repChange, 0, 100);
    save.totalPax += st.paxServed;
    save.fuel = this.veh.fuel;
    save.odo = this.veh.odo;
    save.tires = Math.max(0, save.tires - (3 + st.hardBrakes * 0.6 + st.emergency * 1.2));
    save.brakes = Math.max(0, save.brakes - (3 + st.hardBrakes * 0.5 + st.emergency * 1.5));
    save.engine = Math.max(0, save.engine - (1.5 + (ui.state.settings.driveMode === 'simulation' ? 1 : 0)));
    save.best = Math.max(save.best, stars);
    ui.set({ save: { ...save }, report: rep, screen: 'report', cash: { ...ui.state.cash, open: false } });
    this.pax.cash.open = false;
    saveGame();
    this.audio.horn(false);
    this.playing = false;
    this.speech.cancel();
    this.subQueue = []; this.subCur = null;
    ui.set({ subtitle: null });
  }
  nextDay() {
    const s = ui.state.save;
    s.day += 1;
    ui.set({ save: { ...s }, screen: 'menu', report: null });
    saveGame();
    this.pax.reset();
    this.placeBusAtStart();
    this.applyConditionVisuals(true);
    this.veh.engineOn = false;
    this.handbrake = true;
    this.doorOpen = 0; this.doorTarget = 0;
    this.onFoot = false;
  }
  // garaj işlemleri
  service(kind: string, arg?: number) {
    const s = ui.state.save;
    const c = (cost: number) => { if (s.money < cost) { this.toast('Yetersiz bakiye!', 'warn'); return false; } s.money -= cost; return true; };
    switch (kind) {
      case 'fuel': {
        const curFuel = this.playing ? this.veh.fuel : s.fuel;
        const liters = clamp(arg ?? 10, 0, this.veh.tank - curFuel);
        const cost = Math.round(liters * 4290);
        if (liters <= 0.1) { this.toast('Depo zaten dolu.', 'info'); break; }
        if (c(cost)) { s.fuel = curFuel + liters; this.veh.fuel = s.fuel; this.toast(`${liters.toFixed(1).replace('.', ',')} litre yakıt alındı: ${fmtTL(cost)}`, 'good'); }
        break;
      }
      case 'wash': if (s.dirt > 0.02 && c(5000)) { s.dirt = 0; this.toast('Araç yıkandı.', 'good'); } else if (s.dirt <= 0.02) this.toast('Araç zaten temiz.', 'info'); break;
      case 'body': { const cost = Math.round((100 - s.body) * 4500); if (cost > 0 && c(cost)) { s.body = 100; this.toast(`Kaporta onarıldı: ${fmtTL(cost)}`, 'good'); } break; }
      case 'brakes': { const cost = Math.round((100 - s.brakes) * 4000); if (cost > 0 && c(cost)) { s.brakes = 100; this.toast(`Fren bakımı yapıldı: ${fmtTL(cost)}`, 'good'); } break; }
      case 'tires': { const cost = Math.round((100 - s.tires) * 5500) + (s.flat ? 15000 : 0); if (cost > 0 && c(cost)) { s.tires = 100; s.flat = false; this.toast(`Lastikler yenilendi: ${fmtTL(cost)}`, 'good'); } break; }
      case 'engine': { const cost = Math.round((100 - s.engine) * 5000); if (cost > 0 && c(cost)) { s.engine = 100; this.toast(`Motor bakımı yapıldı: ${fmtTL(cost)}`, 'good'); } break; }
      default: {
        const U: Record<string, [keyof typeof s.upgrades, number, string]> = {
          up_tires: ['tires', 120000, 'Yüksek tutuşlu lastik'], up_brakes: ['brakes', 90000, 'Seramik fren balatası'], up_wipers: ['wipers', 25000, 'Yeni silecek lastikleri'],
          up_seats: ['seats', 60000, 'Koltuk kılıfı'], up_lights: ['lights', 45000, 'Yüksek verimli far ampulleri'], up_engine: ['engine', 150000, 'Motor performans ayarı'],
        };
        const u = U[kind];
        if (u) {
          if (s.upgrades[u[0]] > 0) { this.toast('Bu yükseltme zaten yapıldı.', 'info'); break; }
          if (c(u[1])) { s.upgrades[u[0]] = 1; this.toast(`${u[2]} takıldı: ${fmtTL(u[1])}`, 'good'); }
        }
      }
    }
    ui.set({ save: { ...s } });
    saveGame();
    this.applyConditionVisuals(true);
  }
  // ------------------------------------------------------------ ana döngü
  loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.dtLast = dt;
    this.last = now;
    this.frame++;
    try { this.update(dt, now); } catch (e) { console.error(e); }
    this.render();
  };
  buildInput(dt: number): VehInput & { gp: boolean } {
    const gp = this.pollGamepad();
    const sd = ui.state.settings;
    const active = this.playing && ui.state.screen === 'playing' && !this.onFoot;
    let thr = 0, brk = 0, steer = 0;
    if (active) {
      const tT = this.isDown('throttle') ? 1 : 0, bT = this.isDown('brake') ? 1 : 0;
      const sT = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
      this.throttle += (tT - this.throttle) * Math.min(1, dt * (tT ? 5 : 9));
      this.brake = clamp(this.brake + (bT ? dt * 1.7 : -dt * 5), 0, 1);
      this.steerIn += (sT - this.steerIn) * Math.min(1, dt * (sT === 0 ? 8 : sT * this.steerIn < 0 ? 12 : 4.5));
      thr = this.throttle; brk = this.brake; steer = this.steerIn;
      if (gp) { thr = Math.max(thr, gp.thr); brk = Math.max(brk, gp.brk); steer = Math.abs(gp.steer) > 0 ? gp.steer : steer; }
    } else { this.throttle = this.brake = this.steerIn = 0; }
    void sd;
    this.clutchKey = this.isDown('clutch');
    return { throttle: thr, brake: brk, steer, handbrake: this.handbrake, clutch: this.clutchKey, gp: !!gp };
  }
  update(dt: number, nowMs: number) {
    const sd = ui.state.settings;
    const active = this.playing && ui.state.screen === 'playing';
    const veh = this.veh;
    // hava durumu
    if (active) {
      this.time += dt;
      this.shiftT += dt;
      if (this.weatherOpt === 'degisken' && this.weatherVarT > 0) {
        this.weatherVarT -= dt;
        if (this.weatherVarT <= 0) { this.wTarget = { rain: 0.8, fog: 0, cloud: 0.9 }; this.navSay('Dikkat, yağmur başladı. Yollar kayganlaşabilir.'); }
      }
    }
    const k = Math.min(1, dt * 0.25);
    this.weather.rain += (this.wTarget.rain - this.weather.rain) * k;
    this.weather.fog += (this.wTarget.fog - this.weather.fog) * k;
    this.weather.cloud += (this.wTarget.cloud - this.weather.cloud) * k;
    this.wet = clamp(this.wet + (this.weather.rain > 0.1 ? dt * 0.06 : -dt * 0.01), 0, 1);
    const hour = this.hour();
    this.outTemp = this.baseTemp + smooth(6, 14, hour) * 6 - smooth(17, 22, hour) * 6 - this.weather.rain * 3;
    const cabTarget = this.outTemp + this.pax.onboardCount() * 0.25 + (this.ac === 1 ? -9 : this.ac === 2 ? 10 : 0) + (this.doorOpen > 0.5 ? 0 : 1.5);
    this.cabinTemp += (cabTarget - this.cabinTemp) * dt * 0.04;
    // fizik
    const inp = this.buildInput(dt);
    if (active) {
      this.updateDriving(dt, inp, nowMs);
      if (!this.onFoot) { /* sürücü */ } else this.updateFoot(dt);
    } else if (!this.playing) {
      // menü: araç sabit, trafik canlı
      this.menuHour = 8.4 + Math.sin(nowMs * 0.00002) * 0.2;
    }
    // kapı animasyonu
    const dd = dt / 1.25;
    this.doorOpen = clamp(this.doorOpen + Math.sign(this.doorTarget - this.doorOpen) * dd, 0, 1);
    if (Math.abs(this.doorTarget - this.doorOpen) < dd) this.doorOpen = this.doorTarget;
    // araç görselleri
    this.updateBusVisuals(dt, nowMs);
    this.bus.root.updateMatrixWorld(true);
    if (active) {
      this.pax.update(dt);
      this.updateShiftLogic(dt);
    }
    // trafik
    if (active || !this.playing) this.traffic.update(active ? dt : dt, this.time + (this.playing ? 0 : nowMs * 0.001), { x: veh.x, z: veh.z, yaw: veh.yaw, v: veh.v }, this.wet, this.atmo.night);
    // şehir
    const simT = this.playing ? this.time : nowMs * 0.001;
    this.city.update(dt, simT);
    this.city.setNight(this.atmo.night, this.weather.cloud);
    this.city.setWet(this.wet);
    // altyazı
    this.subTick();
    // ses
    this.updateAudio(dt);
    // HUD
    this.hudT += dt;
    if (this.hudT > 0.1) { this.hudT = 0; this.buildHud(); }
    void sd;
  }

  updateDriving(dt: number, inp: VehInput & { gp: boolean }, nowMs: number) {
    const veh = this.veh;
    const sd = ui.state.settings;
    const save = ui.state.save;
    const manual = sd.transmission === 'manual';
    const fx = -Math.sin(veh.yaw), fz = -Math.cos(veh.yaw);
    // yol / konum
    this.loc = locate(veh.x, veh.z, fx, fz);
    const rp = routeProgress(veh.x, veh.z, this.routeSeg);
    this.routeS = rp.s; this.routeSeg = rp.seg;
    this.nav.update(dt, veh.x, veh.z, veh.yaw, Math.abs(veh.v), this.hour());
    const doorBlock = this.doorOpen > 0.02;
    const offroad = !onAsphalt(veh.x, veh.z) && !this.nearService(veh.x, veh.z, 14);
    const grip = 0.88 - this.wet * 0.3 - this.weather.rain * 0.06;
    const env: VehEnv = {
      grip, steerAssist: sd.steerAssist, brakeAssist: sd.brakeAssist, manual, sim: sd.driveMode === 'simulation', doorBlock, passengers: this.pax.onboardCount(),
      offroad, tire: save.tires / 100, brakes: save.brakes / 100, engine: save.engine / 100 + save.upgrades.engine * 0.15, brakeUp: save.upgrades.brakes, tireUp: save.upgrades.tires,
      flat: save.flat, steerSens: sd.steerSens * (this.onFoot ? 0 : 1),
    };
    const ii: VehInput = this.onFoot ? { throttle: 0, brake: 0.6, steer: 0, handbrake: true, clutch: false } : inp;
    // kapı açıkken gaz uyarısı
    if (doorBlock && inp.throttle > 0.2 && veh.engineOn && !this.onFoot) {
      this.doorWarnCool -= dt;
      if (this.doorWarnCool <= 0) { this.doorWarnCool = 2.2; this.toast('Kapı açık! Araç hareket etmez. Kapıyı kapatın (O).', 'warn'); this.audio.beep(); }
    }
    const pv = veh.v;
    const steps = dt > 1 / 45 ? 2 : 1;
    for (let i = 0; i < steps; i++) veh.update(dt / steps, ii, env);
    if (veh.stallMsg) { veh.stallMsg = false; this.toast('Motor stop etti! Debriyaja basıp vitesi boşa alın, sonra M ile çalıştırın.', 'warn'); }
    if (veh.engineOn === false && pv !== veh.v && veh.fuel <= 0 && !this.ctxFuelWarned) { this.ctxFuelWarned = true; this.toast('Yakıt bitti!', 'warn'); }
    if (veh.fuel > 1) this.ctxFuelWarned = false;
    if (this.hornKey && !this.onFoot) { /* korna */ }
    // dünya sınırları
    veh.x = clamp(veh.x, -6.5, MAX_X + 6.5);
    veh.z = clamp(veh.z, -6.5, MAX_Z + 6.5);
    this.collide(dt);
    // tümsekler
    BUMPS.forEach((b, i) => {
      const d = Math.hypot(veh.x - b.x, veh.z - b.z);
      const r = b.type === 'kasis' ? 2.4 : 1.7;
      if (d < r) {
        const cd = this.bumpCool.get(i) ?? 0;
        if (this.time > cd && Math.abs(veh.v) > 1.5) {
          this.bumpCool.set(i, this.time + 2.5);
          const kk = b.type === 'kasis' ? clamp(Math.abs(veh.v) / 7, 0.2, 1.8) : clamp(Math.abs(veh.v) / 8, 0.2, 1.4);
          veh.bump(kk);
          this.audio.bump(kk);
          this.shake = Math.max(this.shake, kk * 0.5);
          if (kk > 1.05) { this.pax.reactBump(); this.stats.corners += 0; save.body = Math.max(0, save.body - 0.3); }
          if (b.type === 'cukur' && kk > 1.1) save.tires = Math.max(0, save.tires - 1.2);
        }
      }
    });
    if (offroad && Math.abs(veh.v) > 2) {
      if (Math.random() < dt * 8) veh.bump(0.18);
      this.shake = Math.max(this.shake, 0.18);
      this.offToastCool -= dt;
      if (this.offToastCool <= 0) { this.offToastCool = 6; this.toast('Kaldırıma çıktınız! Yola dönün.', 'warn'); this.addRep(-0.5); save.tires = Math.max(0, save.tires - 0.4); }
    }
    // sert fren / viraj algılama
    const decel = -veh.ax;
    const spd = veh.v;
    if (!this.onFoot && this.time > this.ignoreBrakeUntil && spd > 0) {
      if (decel < 2.2 || spd < 1.5) this.brakeLevel = 0;
      else {
        if (this.brakeLevel < 2 && decel > 6.4 && spd > 5.2 && inp.brake > 0.5) { this.brakeLevel = 2; this.pax.reactBrake('emergency'); this.shake = Math.max(this.shake, 0.4); }
        else if (this.brakeLevel < 1 && decel > 4.5 && spd > 4.3 && inp.brake > 0.35) { this.brakeLevel = 1; this.pax.reactBrake('abrupt'); }
      }
      if (Math.abs(veh.ay) > 4.4 && spd > 6) this.pax.reactCorner();
    }
    this.squeal = veh.brakeInput > 0.75 && spd > 4 ? clamp(decel / 7, 0.25, 1) : 0;
    // hız ve ışık ihlalleri
    const kmh = Math.abs(veh.v) * 3.6;
    this.speedFineCool -= dt; this.redCool -= dt; this.pedCool -= dt;
    if (kmh > SPEED_LIMIT + 14) { this.speedingT += dt; this.stats.speedingSec += dt; } else this.speedingT = Math.max(0, this.speedingT - dt);
    if (this.speedingT > 2.5 && this.speedFineCool <= 0) { this.speedFineCool = 60; this.fine('Hız sınırı ihlali', 10000); this.speedingT = 0; }
    if (this.loc.atNode >= 0 && this.lastNode !== this.loc.atNode) {
      const axis = Math.abs(fx) > Math.abs(fz) ? 1 : 0;
      const t = this.time;
      if (veh.v > 3 && lightState(this.loc.atNode, axis, t) === 2 && lightState(this.loc.atNode, axis, t - 1.5) === 2 && this.redCool <= 0) {
        this.redCool = 8; this.stats.redLights++;
        this.fine('Kırmızı ışık ihlali', 15000);
      }
    }
    this.lastNode = this.loc.atNode;
    // yaya geçidi
    for (const p of this.traffic.peds) {
      if (p.state !== 'cross' || this.pedCool > 0 || veh.v < 3) continue;
      const rx = p.x - veh.x, rz = p.z - veh.z;
      const f = rx * fx + rz * fz;
      const lat = Math.abs(rx * -fz + rz * fx);
      if (f > 0 && f < 3.8 && lat < 2.2) { this.pedCool = 20; this.fine('Yayaya yol vermeme', 20000); this.shake = 0.5; }
    }
    // arıza: patlak lastik
    if (!save.flat && this.shiftT > this.flatAt) { save.flat = true; this.flatAt = 99999; this.toast('Lastik patladı! Kenara çekin; servis noktasında onarın.', 'warn'); this.audio.thud(0.7); this.pax.reactCollision(); this.navSay('Dikkat, araçta bir sorun var. Güvenli bir yerde durun.'); ui.set({ save: { ...save } }); }
    // yakıt ve kir
    save.dirt = clamp(save.dirt + (this.weather.rain > 0.2 ? -dt * 0.0005 * this.weather.rain : Math.abs(veh.v) * dt * 0.000035) + (offroad ? dt * 0.0005 : 0), 0, 1);
    if (this.doorOpen > 0.5 && Math.abs(veh.v) > 0.5) { this.doorOpen = 0; this.doorTarget = 0; }
    void nowMs;
  }
  ctxFuelWarned = false;

  collide(dt: number) {
    const veh = this.veh;
    const fx = -Math.sin(veh.yaw), fz = -Math.cos(veh.yaw);
    const offs = [-2.3, 0, 2.3];
    let maxImpact = 0;
    for (let iter = 0; iter < 2; iter++)
      for (const o of offs) {
        const cx = veh.x + fx * o, cz = veh.z + fz * o;
        const R = 1.12;
        const list = this.city.query(cx, cz, R + 1);
        for (const a of list) {
          const px = clamp(cx, a.minx, a.maxx), pz = clamp(cz, a.minz, a.maxz);
          let dx = cx - px, dz = cz - pz;
          let d = Math.hypot(dx, dz);
          if (d >= R) continue;
          if (d < 1e-4) {
            const l = cx - a.minx, r = a.maxx - cx, t = cz - a.minz, b = a.maxz - cz;
            const m = Math.min(l, r, t, b);
            dx = m === l ? -1 : m === r ? 1 : 0; dz = m === t ? -1 : m === b ? 1 : 0; d = 0;
          } else { dx /= d; dz /= d; }
          veh.x += dx * (R - d); veh.z += dz * (R - d);
          const into = -(fx * veh.v * dx + fz * veh.v * dz);
          if (into > 0) { maxImpact = Math.max(maxImpact, into); veh.v *= into > 1.5 ? 0.35 : 0.88; }
        }
      }
    // trafik araçları
    for (const c of this.traffic.cars) {
      if (!c.active) continue;
      const cfx = -Math.sin(c.yaw), cfz = -Math.cos(c.yaw);
      const half = Math.max(0, c.L / 2 - c.W / 2);
      for (const co of [-half, half]) {
        const ox = c.x + cfx * co, oz = c.z + cfz * co;
        for (const o of offs) {
          const cx = veh.x + fx * o, cz = veh.z + fz * o;
          const dx = cx - ox, dz = cz - oz;
          const d = Math.hypot(dx, dz);
          const R = 1.1 + c.W / 2;
          if (d < R && d > 1e-4) {
            veh.x += (dx / d) * (R - d) * 0.6; veh.z += (dz / d) * (R - d) * 0.6;
            const rel = Math.abs(veh.v - (c.v * (cfx * fx + cfz * fz)));
            if (Math.abs(veh.v) > 0.8) maxImpact = Math.max(maxImpact, rel);
            if (rel > 1.2) { veh.v *= Math.abs(veh.v) > 0.8 ? 0.6 : 1; c.v = 0; }
          }
        }
      }
    }
    if (maxImpact > 2.0 && this.time > this.collCool) {
      this.collCool = this.time + 1.4;
      this.ignoreBrakeUntil = this.time + 0.9;
      this.stats.collisions++;
      const dmg = clamp((maxImpact - 1.2) * 2.2, 0.5, 18);
      const s = ui.state.save;
      s.body = Math.max(0, s.body - dmg);
      this.audio.thud(clamp(maxImpact / 6, 0.3, 1));
      this.veh.bump(clamp(maxImpact / 4, 0.4, 2));
      this.shake = Math.max(this.shake, clamp(maxImpact / 7, 0.3, 1));
      this.pax.reactCollision();
      this.addRep(-clamp(maxImpact * 0.4, 0.5, 4));
      this.toast(`Çarpma! Hasar: %${dmg.toFixed(0)}`, 'warn');
      if (dmg > 6 && Math.random() < 0.5) s.engine = Math.max(0, s.engine - 2);
    }
    void dt;
  }
  updateFoot(dt: number) {
    const f = this.foot;
    const run = this.isDown('clutch');
    const sp = (run ? 3.4 : 1.7) * dt;
    let mx = 0, mz = 0;
    if (this.isDown('throttle')) { mx -= Math.sin(f.yaw); mz -= Math.cos(f.yaw); }
    if (this.isDown('brake')) { mx += Math.sin(f.yaw); mz += Math.cos(f.yaw); }
    if (this.isDown('left')) { mx -= Math.cos(f.yaw); mz += Math.sin(f.yaw); }
    if (this.isDown('right')) { mx += Math.cos(f.yaw); mz -= Math.sin(f.yaw); }
    const l = Math.hypot(mx, mz);
    if (l > 0) { f.x += (mx / l) * sp; f.z += (mz / l) * sp; }
    // araç kutusu çarpışması
    const lp = this.bus.root.worldToLocal(new THREE.Vector3(f.x, 0, f.z));
    const hx = 1.25, hz = 3.45;
    if (Math.abs(lp.x) < hx && Math.abs(lp.z) < hz) {
      if (hx - Math.abs(lp.x) < hz - Math.abs(lp.z)) lp.x = Math.sign(lp.x || 1) * hx; else lp.z = Math.sign(lp.z || 1) * hz;
      const w = this.bus.root.localToWorld(lp.clone());
      f.x = w.x; f.z = w.z;
    }
    for (const a of this.city.query(f.x, f.z, 2)) {
      const px = clamp(f.x, a.minx, a.maxx), pz = clamp(f.z, a.minz, a.maxz);
      const dx = f.x - px, dz = f.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < 0.4 && d > 1e-4) { f.x += (dx / d) * (0.4 - d); f.z += (dz / d) * (0.4 - d); }
    }
    f.x = clamp(f.x, -7, MAX_X + 7);
    f.z = clamp(f.z, -7, MAX_Z + 20);
    if (!this.nearBus(7) && ui.state.inspect.open) ui.set({ inspect: { open: false, rows: [] } });
  }
  updateShiftLogic(dt: number) {
    const veh = this.veh;
    // hedef durak ilerlemesi
    const st = STOPS[this.target];
    if (st) {
      const along = this.routeS - st.routeS;
      if (Math.abs(along) < 16 && Math.abs(veh.v) < 0.5 && this.doorOpen > 0.9 && !this.arrived.has(st.id)) {
        this.arrived.add(st.id);
        const late = this.hour() * 60 - (this.startHour * 60 + st.timeOffset);
        this.stats.lates.push(late);
        this.toast(`${st.name} durağında · ${late > 2 ? `${Math.round(late)} dk gecikme` : 'zamanında'}`, late > 4 ? 'warn' : 'good');
      }
      if (along > 22 && (Math.abs(veh.v) > 1 || along > 45) && this.target < STOPS.length - 1) { this.target++; this.nav.setTarget(this.target); }
    }
    // rakip minibüs
    if (!this.traffic.rival || !this.traffic.rival.active) {
      this.rivalT -= dt;
      if (this.rivalT <= 0 && this.routeS < 400) {
        this.rivalT = 999;
        const c = this.traffic.spawnCar({ x: veh.x, z: veh.z }, true);
        if (c) this.traffic.rival = c;
      }
    }
    // son durak
    const last = STOPS.length - 1;
    if (this.arrived.has(last) && this.pax.onboardCount() === 0 && !this.pax.doorBusy() && Math.abs(veh.v) < 0.5) {
      this.endTimer += dt;
      if (this.endTimer > 3) this.endShift();
    } else this.endTimer = 0;
    // aşınma
    const save = ui.state.save;
    if (veh.engineOn) save.engine = Math.max(0, save.engine - (veh.rpm > 3600 ? dt * 0.02 : 0));
    // kasa panelini otomatik kapat
    if (this.pax.cash.open && Math.abs(veh.v) > 6) { this.pax.cash.open = false; this.pax.cash.sync(); }
    if (Math.abs(veh.v) > 2) this.movedOnce = true;
    if (this.stats.boarded >= 2) this.tutorialDone = true;
    // kasa panelini yeniden senkronize et
    void dt;
  }
  // ------------------------------------------------------------ görseller
  updateBusVisuals(dt: number, nowMs: number) {
    const bus = this.bus, veh = this.veh;
    bus.root.position.set(veh.x, 0, veh.z);
    bus.root.rotation.y = veh.yaw;
    bus.body.rotation.set(veh.pitch, 0, veh.roll);
    bus.body.position.y = veh.heave;
    bus.wheelSpin.forEach((w) => (w.rotation.x = -veh.wheelAngle));
    bus.frontPivots.forEach((p) => (p.rotation.y = -veh.steer * 0.9));
    bus.steeringSpin.rotation.z = -veh.steer * 5.5;
    bus.handbrake.rotation.x = this.handbrake ? 0.7 : -0.15;
    bus.door.position.z = -0.65 + this.doorOpen * 1.25;
    bus.door.position.x = 1.0 + this.doorOpen * 0.12;
    const t = nowMs * 0.001;
    // silecek
    let a = 0;
    if (this.wipers === 1) { const c = t % 3.4; a = c < 1.5 ? Math.sin((Math.PI * c) / 1.5) : 0; }
    else if (this.wipers === 2) { const c = t % 1.15; a = Math.sin((Math.PI * c) / 1.15); }
    if (a > 0.02 && this.wiperPrev <= 0.02 && this.playing) this.audio.wiper();
    this.wiperPrev = a;
    this.wiperAng = a;
    bus.wipers.forEach((w) => (w.rotation.z = -a * 1.3));
    this.ws.rain = this.weather.rain; this.ws.ang = a; this.ws.mode = this.wipers; this.ws.speed = Math.abs(veh.v);
    // ışıklar
    const blink = Math.floor(t * 1.5) % 2 === 0;
    const m = bus.mats;
    m.head.emissiveIntensity = this.lightsOn ? 1.8 : 0.25;
    m.fog.emissiveIntensity = this.lightsOn && this.weather.fog > 0.3 ? 1.5 : 0;
    m.brake.emissiveIntensity = this.brake > 0.1 || this.handbrake ? 1.6 : 0.2 + (this.lightsOn ? 0.5 : 0);
    m.reverse.emissiveIntensity = veh.currentGear(ui.state.settings.transmission === 'manual') < 0 ? 1.4 : 0;
    m.indL.emissiveIntensity = (this.indL || this.hazard) && blink ? 2 : 0;
    m.indR.emissiveIntensity = (this.indR || this.hazard) && blink ? 2 : 0;
    const dark = this.atmo.night > 0.35 || this.weather.rain > 0.6;
    m.cabin.emissiveIntensity = dark ? 1.4 : 0.1;
    bus.cabinLight.intensity = dark ? 1.3 : 0;
    bus.spots.forEach((s) => (s.intensity = this.lightsOn ? 55 * (1 + ui.state.save.upgrades.lights * 0.35) : 0));
    const req = this.pax.list.some((p) => p.requested && p.state === 'seated');
    m.stopLamp.emissiveIntensity = req ? 1.5 : 0;
    if (this.frame % 3 === 0) {
      bus.setLit('hazard', this.hazard); bus.setLit('lights', this.lightsOn); bus.setLit('wipers', this.wipers > 0); bus.setLit('engine', veh.engineOn);
      bus.setLit('door', this.doorOpen > 0.1); bus.setLit('ac', this.ac > 0);
    }
    // sürücü figürü
    bus.driver.group.visible = !this.onFoot && this.cam !== 0 && this.cam !== 3;
    if (bus.driver.group.visible) { bus.driver.torso.rotation.set(0, 0, 0); bus.driver.armL.rotation.set(1.25, 0, 0.2); bus.driver.armR.rotation.set(1.25, 0, -0.2); bus.driver.hipL.rotation.x = 1.4; bus.driver.hipR.rotation.x = 1.4; bus.driver.kneeL.rotation.x = -1.3; bus.driver.kneeR.rotation.x = -1.3; }
    // pano ekranları
    this.dashT -= dt;
    const fpv = this.cam === 0 || this.cam === 4 || this.cam === 3;
    if (this.dashT <= 0 && fpv && !this.onFoot) {
      this.dashT = 0.08;
      const c = bus.cluster.canvas.getContext('2d')!;
      drawCluster(c, 512, 256, {
        speed: Math.abs(veh.v) * 3.6, fuel: veh.fuel / veh.tank, temp: veh.temp, gear: veh.gearLabel(ui.state.settings.transmission === 'manual'), odo: veh.odo, door: this.doorOpen > 0.02,
        hb: this.handbrake, engine: veh.engineOn, lights: this.lightsOn, indL: (this.indL || this.hazard) && blink, indR: (this.indR || this.hazard) && blink, limit: SPEED_LIMIT,
        fuelLow: veh.fuel < 8, hot: veh.temp > 108, clock: fmtClock(this.hour()), flat: ui.state.save.flat, rpm: veh.rpm,
      });
      bus.cluster.tex.needsUpdate = true;
    }
    this.gpsT -= dt;
    if (this.gpsT <= 0 && fpv && !this.onFoot) {
      this.gpsT = 0.14;
      const c = bus.gps.canvas.getContext('2d')!;
      drawNavMap(c, 512, 320, this.mapOpts(1.45, true));
      bus.gps.tex.needsUpdate = true;
    }
    this.radioT -= dt;
    if (this.radioT <= 0) {
      this.radioT = 0.5;
      drawRadio(bus.radio.canvas.getContext('2d')!, this.radioOn, this.radioVol);
      bus.radio.tex.needsUpdate = true;
    }
    this.paintT -= dt;
    if (this.paintT <= 0) { this.paintT = 5; this.applyConditionVisuals(false); }
  }
  mapOpts(scale: number, overlay: boolean, labels = false): MapOpts {
    const sd = ui.state.settings;
    const veh = this.veh;
    const north = sd.northUp;
    return {
      x: veh.x, z: veh.z, yaw: veh.yaw, scale: scale * sd.mapZoom, north, nav: this.nav, closedKnown: this.nav.known, closedActual: this.closed, waiting: this.pax.waitingMap(),
      requests: this.pax.list.filter((p) => p.requested && p.state === 'seated').map((p) => p.dest), colorBlind: sd.colorBlind, labels, overlay,
      clock: fmtClock(this.hour()), speedKmh: Math.abs(veh.v) * 3.6, stopsDone: this.target, hailDots: this.pax.list.filter((p) => p.hail && p.state === 'waiting' && !p.passed).map((p) => ({ x: p.wx, z: p.wz })),
    };
  }
  updateAudio(dt: number) {
    const veh = this.veh;
    const sd = ui.state.settings;
    this.audio.setVolumes({ engine: sd.engineVol, ambient: sd.ambientVol, music: sd.musicVol });
    const interior = !this.onFoot && (this.cam === 0 || this.cam === 3 || this.cam === 4) && this.doorOpen < 0.3;
    this.audio.update(dt, {
      rpm: veh.rpm, throttle: this.throttle, engineOn: veh.engineOn || veh.starting > 0, speed: veh.v, rain: this.weather.rain, interior, wet: this.wet, brakeSqueal: this.squeal,
      daylight: this.atmo.daylight, surfaceRough: !onAsphalt(veh.x, veh.z) ? 1 : 0, paxChat: 0,
    });
    // sinyal tıkı
    const blink = Math.floor(performance.now() * 0.0015) % 2;
    if ((this.indL || this.indR || this.hazard) && blink !== this.lastBlink) { this.audio.tick(blink === 1); }
    this.lastBlink = blink;
    if (this.hornKey && !this.onFoot) this.audio.horn(true);
  }
  lastBlink = 0;

  // ------------------------------------------------------------ HUD
  buildHud() {
    const veh = this.veh;
    const sd = ui.state.settings;
    const manual = sd.transmission === 'manual';
    const hour = this.hour();
    const warns: string[] = [];
    if (veh.fuel < 8) warns.push('⛽ Yakıt azalıyor');
    if (veh.temp > 108) warns.push('🌡 Motor ısısı yüksek');
    if (this.doorOpen > 0.02 && this.playing) warns.push('🚪 Kapı açık');
    if (this.handbrake && veh.engineOn) warns.push('🅿 El freni çekili');
    if (ui.state.save.flat) warns.push('⚠ Lastik patlak');
    if (!veh.engineOn && veh.starting <= 0 && this.playing) warns.push('Motor kapalı');
    if (Math.abs(veh.v) * 3.6 > SPEED_LIMIT + 4) warns.push('▲ Hız sınırı aşıldı');
    if (!ui.state.speechOk && this.playing) warns.push('Türkçe ses bulunamadı: konuşmalar altyazıyla gösterilir');
    const stops = STOPS.map((s) => ({
      id: s.id, name: s.name, state: (s.id < this.target ? 'bitti' : s.id === this.target ? 'sirada' : 'bekliyor') as 'bitti' | 'sirada' | 'bekliyor',
      sched: fmtClock(this.startHour + s.timeOffset / 60), waiting: this.pax.waitingAt(`s${s.id}`),
    }));
    const requests = this.pax.list.filter((p) => p.requested && p.state === 'seated').map((p) => ({ id: p.id, label: this.pax.label(p), stop: STOPS[p.dest].name }));
    const moods = this.pax.list.filter((p) => p.state === 'seated').map((p) => p.mood);
    const late = this.arrived.size ? this.stats.lates[this.stats.lates.length - 1] || 0 : 0;
    const weather = this.weather.rain > 0.7 ? 'Şiddetli yağmur' : this.weather.rain > 0.15 ? 'Hafif yağmur' : this.weather.fog > 0.4 ? 'Sisli' : this.weather.cloud > 0.55 ? 'Bulutlu' : this.atmo.night > 0.6 ? 'Açık gece' : 'Açık';
    const nav = { ...this.nav.hud };
    if (this.playing) {
      nav.remaining = this.nav.hud.remaining;
    }
    const hud: HudData = {
      ...emptyHud(),
      speed: Math.abs(veh.v) * 3.6, gear: veh.gearLabel(manual), rpm: veh.rpm, fuel: (veh.fuel / veh.tank) * 100, temp: veh.temp, engineOn: veh.engineOn, handbrake: this.handbrake, door: this.doorOpen,
      indL: this.indL, indR: this.indR, hazard: this.hazard, lights: this.lightsOn, wipers: this.wipers, ac: this.ac, radioOn: this.radioOn, radioVol: this.radioVol,
      clock: fmtClock(hour), weather, outTemp: Math.round(this.outTemp), cabinTemp: Math.round(this.cabinTemp), pax: this.pax.onboardCount(), cap: 15,
      money: ui.state.save.money, cashTotal: boxTotal(this.pax.cash.box), cam: this.onFoot ? 'Yaya' : CAMS[this.cam], limit: SPEED_LIMIT, warnings: warns, nav, stops, requests,
      mood: moods.length ? Math.round(moods.reduce((a, b) => a + b, 0) / moods.length) : 80, onFoot: this.onFoot, delay: Math.round(late), shiftTime: fmtClock(this.shiftT * TIME_SCALE / 3600), manual,
      throttle: this.throttle, brake: this.brake, clutch: this.clutchKey,
    };
    const prompt = this.computePrompt();
    ui.set({ hud, prompt, hint: this.computeHint(), serviceNear: this.nearService(this.onFoot ? this.foot.x : veh.x, this.onFoot ? this.foot.z : veh.z, 22) });
    void DISTRICT_NAMES; void HAIL_SPOTS; void hailPos; void IDLE; void lerp; void DRIVER_EYE;
  }
  computePrompt(): string | null {
    if (!this.playing) return null;
    const veh = this.veh;
    const k = (a: string) => (ui.state.settings.keys[a]?.[0] || '').replace('Key', '').replace('Space', 'Boşluk').replace('Digit', '').replace('Bracket', '');
    if (this.onFoot) {
      const lp = this.bus.root.worldToLocal(new THREE.Vector3(this.foot.x, 0, this.foot.z));
      if (this.nearService(this.foot.x, this.foot.z, 24)) return `[${k('interact')}] Servis (akaryakıt, yıkama, onarım)  ·  [${k('exit')}] Araca bin`;
      if (Math.hypot(lp.x + 1.7, lp.z + 1.5) < 3.4) return `[${k('exit')}] Araca bin  ·  [${k('interact')}] Aracı kontrol et`;
      if (this.nearBus(5)) return `[${k('interact')}] Aracı kontrol et (lastik, gövde, yakıt)`;
      return 'Araca geri dönmek için sürücü kapısına yaklaşın';
    }
    const pax = this.pax;
    const stopped = Math.abs(veh.v) < 0.4;
    if (this.doorOpen > 0.02 && pax.list.some((p) => ['toDoor', 'atDoor', 'toExit'].includes(p.state))) return 'Yolcular biniyor / iniyor…';
    if (stopped && this.doorOpen < 0.05) {
      const near = pax.list.some((p) => p.state === 'waiting' && !p.passed && Math.hypot(p.wx - veh.x, p.wz - veh.z) < 14);
      if (near) return `[${k('door')}] Kapıyı aç — yolcu bekliyor`;
      if (pax.list.some((p) => p.requested && p.state === 'seated')) return `[${k('door')}] Kapıyı aç — inecek yolcu var (güvenli bir yerde durun)`;
    }
    if (pax.cash.items.length && stopped) return `[${k('cash')}] Kasayı aç — ${pax.cash.items.length} ödeme bekliyor`;
    if (stopped && this.doorOpen > 0.95 && !pax.doorBusy()) return `[${k('door')}] Kapıyı kapat`;
    if (stopped && this.nearService(veh.x, veh.z, 20) && this.handbrake) return `[${k('service')}] Servis  ·  [${k('exit')}] Araçtan in`;
    return null;
  }
  computeHint(): string | null {
    if (!this.playing || this.tutorialDone || this.onFoot) return null;
    const veh = this.veh;
    const manual = ui.state.settings.transmission === 'manual';
    const k = (a: string) => (ui.state.settings.keys[a]?.[0] || '').replace('Key', '').replace('Space', 'Boşluk');
    if (!veh.engineOn && veh.starting <= 0) return `Motoru çalıştırmak için ${k('engine')} tuşuna basın.`;
    if (this.handbrake) return `El frenini indirmek için ${k('handbrake')} tuşuna basın.`;
    if ((manual ? veh.gear : veh.sel) === 0) return manual ? `Vites: ${k('gearUp')} ile 1. vitese geçin (debriyaj: ${k('clutch')}).` : `Vitesi D konumuna almak için ${k('gearUp')} tuşuna basın.`;
    if (this.doorOpen > 0.02 && !this.pax.doorBusy()) return `Kapıyı kapatmak için ${k('door')} tuşuna basın.`;
    if (!this.movedOnce) return `Gaz: ${k('throttle')} · Fren: ${k('brake')} · Direksiyon: ${k('left')}/${k('right')}. Navigasyonu izleyerek ilk durağa gidin.`;
    const st = STOPS[this.target];
    if (st && st.routeS - this.routeS < 70 && st.routeS - this.routeS > -10) return `Durağa yaklaşıyorsunuz: yavaşlayın, sağa yanaşıp durun, ${k('door')} ile kapıyı açın.`;
    return null;
  }
  // ------------------------------------------------------------ kamera / çizim
  updateCamera(dt: number, nowMs: number) {
    const cam = this.camera, veh = this.veh, sd = ui.state.settings;
    const menu = !this.playing;
    const body = this.bus.body;
    let fov = 68;
    const t = nowMs * 0.001;
    if (menu) {
      const a = t * 0.12;
      const c = new THREE.Vector3(veh.x, 1.6, veh.z);
      cam.position.set(c.x + Math.cos(a) * 12, 2.8 + Math.sin(a * 0.5) * 0.6, c.z + Math.sin(a) * 12);
      cam.lookAt(c);
      this.camVel.set(0, 0, 0);
      cam.fov = 50; cam.updateProjectionMatrix();
      return;
    }
    if (this.onFoot) {
      cam.position.set(this.foot.x, 1.68, this.foot.z);
      cam.rotation.set(this.foot.pitch, this.foot.yaw, 0, 'YXZ');
      fov = 72;
    } else {
      // takip açısı yumuşatma
      let dy = veh.yaw - this.chaseYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.chaseYaw += dy * Math.min(1, dt * 3);
      if (!this.drag.active) { this.lookYaw *= Math.exp(-dt * 2.2); this.lookPitch *= Math.exp(-dt * 2.2); if (this.cam === 1 || this.cam === 2) this.orbitYaw *= Math.exp(-dt * 0.8); }
      const shk = sd.camShake * (this.shake * 0.05 + (Math.abs(veh.v) > 1 ? 0.0012 * Math.min(Math.abs(veh.v), 20) / 10 : 0));
      this.shake = Math.max(0, this.shake - dt * 1.8);
      body.updateMatrixWorld(true);
      if (this.cam === 0 || this.cam === 3 || this.cam === 4) {
        const hm = sd.headMove;
        let local: THREE.Vector3;
        let look = new THREE.Euler(this.lookPitch - (this.cam === 0 ? 0.14 : 0), this.lookYaw, 0, 'YXZ');
        if (this.cam === 0) {
          local = new THREE.Vector3(-0.5 - veh.ay * 0.004 * hm, 1.68 + Math.sin(veh.odo * 1.7) * 0.003 * hm * Math.min(Math.abs(veh.v) / 8, 1), -1.45 + veh.ax * 0.0035 * hm);
          fov = 74;
        } else if (this.cam === 3) { local = new THREE.Vector3(0, 1.2, -3.55); fov = 70; }
        else { local = new THREE.Vector3(0.65, 2.15, -2.0); look = new THREE.Euler(-0.22 + this.lookPitch, Math.PI - 0.32 + this.lookYaw, 0, 'YXZ'); fov = 78; }
        const wp = body.localToWorld(local);
        wp.x += (Math.random() - 0.5) * shk; wp.y += (Math.random() - 0.5) * shk; wp.z += (Math.random() - 0.5) * shk;
        cam.position.copy(wp);
        const bq = new THREE.Quaternion();
        body.getWorldQuaternion(bq);
        cam.quaternion.copy(bq).multiply(new THREE.Quaternion().setFromEuler(look));
      } else {
        const target = new THREE.Vector3(veh.x, 1.6, veh.z);
        let dist = this.orbitDist, h = 3.4, base = this.chaseYaw, pitch = this.orbitPitch;
        if (this.cam === 2) { dist = Math.min(this.orbitDist, 7.5) * 0.7; base = this.chaseYaw - 0.8; h = 1.6; }
        if (this.cam === 5) { dist = this.freeDist; base = this.orbitYaw + veh.yaw + 0.6; pitch = this.orbitPitch; h = 0; }
        const yaw = this.cam === 5 ? base : base + this.orbitYaw;
        const ph = this.cam === 5 ? Math.sin(pitch) * dist : h + pitch * 3;
        const hd = this.cam === 5 ? Math.cos(pitch) * dist : dist;
        const cp = new THREE.Vector3(target.x + Math.sin(yaw) * hd, Math.max(0.6, target.y + ph), target.z + Math.cos(yaw) * hd);
        cam.position.lerp(cp, Math.min(1, dt * 8));
        if (this.cam === 1) { const ahead = new THREE.Vector3(-Math.sin(this.chaseYaw) * 4, 0, -Math.cos(this.chaseYaw) * 4); cam.lookAt(target.x + ahead.x, 1.4, target.z + ahead.z); }
        else cam.lookAt(target);
        fov = 62;
      }
    }
    fov += Math.min(8, Math.abs(veh.v) * 0.18);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
    this.camVel.copy(cam.position).sub(this.prevCam).divideScalar(Math.max(dt, 1e-3));
    this.prevCam.copy(cam.position);
  }
  render() {
    const now = performance.now();
    const dt = Math.max(0.001, this.dtLast);
    this.updateCamera(dt, now);
    const focus = this.tmpV.set(this.veh.x, 0, this.veh.z);
    const rainOn = this.weather.rain > 0.02;
    this.atmo.update(dt, this.hour(), this.weather.rain, this.weather.fog, this.weather.cloud, focus.clone(), this.camera.position, this.camVel.clone().clampLength(0, 40), rainOn);
    if (this.q > 0 || this.frame % 2 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    // dikiz aynası
    if (this.playing && (this.cam === 0 || this.cam === 4) && !this.onFoot && this.frame % 2 === 0) {
      const b = this.bus;
      const dv = b.driver.group.visible, mv = b.mirrorMesh.visible;
      b.driver.group.visible = false; b.mirrorMesh.visible = false;
      const prevSM = this.renderer.shadowMap.needsUpdate;
      this.renderer.setRenderTarget(b.mirrorRT);
      this.renderer.render(this.scene, b.mirrorCam);
      this.renderer.setRenderTarget(null);
      this.renderer.shadowMap.needsUpdate = prevSM;
      b.driver.group.visible = dv; b.mirrorMesh.visible = mv;
    }
  }
}
