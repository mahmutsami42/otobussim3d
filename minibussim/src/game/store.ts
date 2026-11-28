import { useSyncExternalStore } from 'react';
import { NavHud, emptyNav } from './nav';

export type Screen = 'menu' | 'setup' | 'playing' | 'paused' | 'garage' | 'report' | 'settings' | 'help';
export type CashMode = 'simple' | 'standard' | 'simulation';

export const ACTIONS: { id: string; label: string; keys: string[] }[] = [
  { id: 'throttle', label: 'Gaz', keys: ['KeyW', 'ArrowUp'] },
  { id: 'brake', label: 'Fren / geri', keys: ['KeyS', 'ArrowDown'] },
  { id: 'left', label: 'Sola direksiyon', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', label: 'Sağa direksiyon', keys: ['KeyD', 'ArrowRight'] },
  { id: 'handbrake', label: 'El freni', keys: ['Space'] },
  { id: 'engine', label: 'Motoru çalıştır / durdur', keys: ['KeyM'] },
  { id: 'gearUp', label: 'Vites yükselt (R-N-D)', keys: ['KeyE'] },
  { id: 'gearDown', label: 'Vites düşür', keys: ['KeyQ'] },
  { id: 'clutch', label: 'Debriyaj / koşma', keys: ['ShiftLeft'] },
  { id: 'indL', label: 'Sol sinyal', keys: ['KeyJ'] },
  { id: 'indR', label: 'Sağ sinyal', keys: ['KeyL'] },
  { id: 'hazard', label: 'Dörtlü flaşör', keys: ['KeyK'] },
  { id: 'lights', label: 'Farlar', keys: ['KeyF'] },
  { id: 'wipers', label: 'Silecekler', keys: ['KeyV'] },
  { id: 'horn', label: 'Korna', keys: ['KeyH'] },
  { id: 'door', label: 'Yolcu kapısı aç / kapat', keys: ['KeyO'] },
  { id: 'cash', label: 'Kasa (para üstü)', keys: ['KeyT'] },
  { id: 'camera', label: 'Kamera değiştir', keys: ['KeyC'] },
  { id: 'gps', label: 'Navigasyon haritası', keys: ['KeyN'] },
  { id: 'exit', label: 'Araçtan in / araca bin', keys: ['KeyG'] },
  { id: 'interact', label: 'Etkileşim (kontrol)', keys: ['KeyE'] },
  { id: 'service', label: 'Servis / garaj', keys: ['KeyU'] },
  { id: 'hud', label: 'Ekran bilgisi modu', keys: ['KeyB'] },
  { id: 'ac', label: 'Klima / ısıtıcı', keys: ['KeyX'] },
  { id: 'radio', label: 'Radyo aç / kapat', keys: ['KeyR'] },
  { id: 'volUp', label: 'Radyo sesini aç', keys: ['BracketRight'] },
  { id: 'volDown', label: 'Radyo sesini kıs', keys: ['BracketLeft'] },
  { id: 'pause', label: 'Duraklat', keys: ['Escape', 'KeyP'] },
  { id: 'help', label: 'Yardım', keys: ['F1'] },
];
export const defaultKeys = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]])) as Record<string, string[]>;

export interface Settings {
  subtitleSize: number; subtitleBg: number; subtitleDur: number;
  navVol: number; paxVol: number; engineVol: number; ambientVol: number; musicVol: number;
  camShake: number; headMove: number;
  steerAssist: boolean; brakeAssist: boolean; transmission: 'auto' | 'manual';
  chatter: number; hudSize: number; hudMode: 'full' | 'minimal' | 'dashboard';
  colorBlind: boolean; graphics: 0 | 1 | 2;
  cashMode: CashMode; passMoney: boolean; driveMode: 'accessible' | 'simulation';
  steerSens: number; showNavHud: boolean; northUp: boolean; mapZoom: number;
  keys: Record<string, string[]>;
}
export const defaultSettings = (): Settings => ({
  subtitleSize: 24, subtitleBg: 0.72, subtitleDur: 1,
  navVol: 0.9, paxVol: 1, engineVol: 0.8, ambientVol: 0.8, musicVol: 0.5,
  camShake: 0.6, headMove: 0.5,
  steerAssist: true, brakeAssist: true, transmission: 'auto',
  chatter: 1, hudSize: 1, hudMode: 'full', colorBlind: false, graphics: 1,
  cashMode: 'standard', passMoney: true, driveMode: 'accessible',
  steerSens: 1, showNavHud: true, northUp: false, mapZoom: 1,
  keys: defaultKeys(),
});

export interface Upgrades { tires: number; brakes: number; wipers: number; seats: number; lights: number; engine: number }
export interface Save {
  money: number; day: number; rep: number; fuel: number; dirt: number; body: number; engine: number; tires: number; brakes: number;
  upgrades: Upgrades; totalPax: number; flat: boolean; best: number; odo: number;
}
export const defaultSave = (): Save => ({
  money: 150000, day: 1, rep: 10, fuel: 34, dirt: 0.25, body: 78, engine: 74, tires: 62, brakes: 66,
  upgrades: { tires: 0, brakes: 0, wipers: 0, seats: 0, lights: 0, engine: 0 }, totalPax: 0, flat: false, best: 0, odo: 12840,
});

export interface CashItem {
  id: number; label: string; fareType: string; fare: number; given: { d: number; c: number }[]; givenTotal: number; due: number;
  forward: boolean; options: number[]; card: boolean;
}
export interface CashUI { open: boolean; items: CashItem[]; box: Record<number, number>; total: number; hand: Record<number, number>; mode: CashMode; msg: string }

export interface HudData {
  speed: number; gear: string; rpm: number; fuel: number; temp: number; engineOn: boolean; handbrake: boolean; door: number;
  indL: boolean; indR: boolean; hazard: boolean; lights: boolean; wipers: number; ac: number; radioOn: boolean; radioVol: number;
  clock: string; weather: string; outTemp: number; cabinTemp: number; pax: number; cap: number; money: number; cashTotal: number;
  cam: string; limit: number; warnings: string[]; nav: NavHud; stops: { id: number; name: string; state: 'bitti' | 'sirada' | 'bekliyor'; sched: string; waiting: number }[];
  requests: { id: number; label: string; stop: string }[]; mood: number; onFoot: boolean; delay: number; shiftTime: string; manual: boolean;
  throttle: number; brake: number; clutch: boolean;
}
export const emptyHud = (): HudData => ({
  speed: 0, gear: 'N', rpm: 0, fuel: 100, temp: 40, engineOn: false, handbrake: true, door: 0, indL: false, indR: false, hazard: false, lights: false, wipers: 0, ac: 0,
  radioOn: true, radioVol: 0.6, clock: '07:30', weather: 'Açık', outTemp: 14, cabinTemp: 18, pax: 0, cap: 15, money: 0, cashTotal: 0, cam: 'Sürücü', limit: 50, warnings: [],
  nav: emptyNav(), stops: [], requests: [], mood: 80, onFoot: false, delay: 0, shiftTime: '00:00', manual: false, throttle: 0, brake: 0, clutch: false,
});

export interface Report {
  day: number; pax: number; fares: number; tips: number; cashDiff: number; fines: { text: string; amount: number }[]; satisfaction: number;
  scores: { label: string; value: number }[]; hardBrakes: number; emergency: number; corners: number; collisions: number; offRoute: number;
  goodStops: number; missedStops: number; stars: number; net: number; repChange: number; cardPax: number; cashPax: number; notes: string[]; expected: number; actual: number; start: number;
}
export interface InspectInfo { open: boolean; rows: { label: string; value: number; note: string }[] }

export interface UIState {
  screen: Screen;
  prevScreen: Screen;
  settings: Settings;
  save: Save;
  hud: HudData;
  subtitle: { speaker: string; text: string; id: number } | null;
  toasts: { id: number; text: string; kind: 'info' | 'warn' | 'good' }[];
  prompt: string | null;
  hint: string | null;
  cash: CashUI;
  report: Report | null;
  inspect: InspectInfo;
  gpsOpen: boolean;
  speechOk: boolean;
  serviceNear: boolean;
  wiperPhase: number;
  rainAmt: number;
  loaded: boolean;
  fade: number;
}

type L = () => void;
class Store {
  state: UIState;
  ls = new Set<L>();
  constructor(s: UIState) { this.state = s; }
  set = (p: Partial<UIState>) => { this.state = { ...this.state, ...p }; this.ls.forEach((l) => l()); };
  subscribe = (l: L) => { this.ls.add(l); return () => this.ls.delete(l); };
  get = () => this.state;
}
function load<T>(k: string, d: T): T {
  try {
    const s = localStorage.getItem(k);
    if (s) return { ...d, ...JSON.parse(s) };
  } catch { /* yoksay */ }
  return d;
}
const sets = load('musait.settings.v1', defaultSettings());
sets.keys = { ...defaultKeys(), ...(sets.keys || {}) };
export const ui = new Store({
  screen: 'menu', prevScreen: 'menu', settings: sets, save: load('musait.save.v1', defaultSave()), hud: emptyHud(), subtitle: null, toasts: [], prompt: null, hint: null,
  cash: { open: false, items: [], box: {}, total: 0, hand: {}, mode: 'standard', msg: '' }, report: null, inspect: { open: false, rows: [] }, gpsOpen: false, speechOk: true,
  serviceNear: false, wiperPhase: 0, rainAmt: 0, loaded: false, fade: 0,
});
export function useUI<S>(sel: (s: UIState) => S): S {
  return useSyncExternalStore(ui.subscribe, () => sel(ui.state));
}
export function saveSettings() { try { localStorage.setItem('musait.settings.v1', JSON.stringify(ui.state.settings)); } catch { /* yoksay */ } }
export function saveGame() { try { localStorage.setItem('musait.save.v1', JSON.stringify(ui.state.save)); } catch { /* yoksay */ } }
export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) {
  ui.set({ settings: { ...ui.state.settings, [k]: v } });
  saveSettings();
}
// Oyun nesnesine köprü
export const bridge: { game: any } = { game: null };
