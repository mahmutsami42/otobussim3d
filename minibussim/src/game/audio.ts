// Prosedürel ses motoru + Türkçe konuşma (tarayıcı konuşma sentezi)
export interface VoiceProfile { pitch: number; rate: number; gender: 'f' | 'm'; idx: number }

export class Speech {
  voices: SpeechSynthesisVoice[] = [];
  available = false;
  busy: 'nav' | 'pax' | null = null;
  pending: { text: string; profile: VoiceProfile; t: number; vol: number } | null = null;
  constructor() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      this.voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('tr'));
      this.available = this.voices.length > 0;
    };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
  }
  private pick(p: VoiceProfile) {
    if (!this.voices.length) return null;
    const re = p.gender === 'f' ? /female|kad[ıi]n|emel|yelda|filiz|seda|zeynep|ayşe/i : /male|erkek|tolga|cem|ahmet|mehmet/i;
    const m = this.voices.filter((v) => re.test(v.name) && (p.gender === 'f' || !/female/i.test(v.name)));
    const list = m.length ? m : this.voices;
    return list[p.idx % list.length];
  }
  private say(text: string, p: VoiceProfile, kind: 'nav' | 'pax', vol: number) {
    const s = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'tr-TR';
    const v = this.pick(p);
    if (v) u.voice = v;
    u.pitch = p.pitch;
    u.rate = p.rate;
    u.volume = Math.max(0, Math.min(1, vol));
    this.busy = kind;
    const done = () => {
      if (this.busy === kind) this.busy = null;
      if (!this.busy && this.pending && performance.now() - this.pending.t < 6000) {
        const pd = this.pending;
        this.pending = null;
        this.say(pd.text, pd.profile, 'nav', pd.vol);
      }
    };
    u.onend = done;
    u.onerror = done;
    window.setTimeout(() => s.speak(u), 30);
  }
  speak(text: string, profile: VoiceProfile, kind: 'nav' | 'pax', vol: number) {
    if (!this.available || vol <= 0.001) return;
    const s = window.speechSynthesis;
    if (kind === 'nav') {
      if (this.busy === 'pax') { this.pending = { text, profile, t: performance.now(), vol }; return; }
      if (this.busy === 'nav') s.cancel();
      this.say(text, profile, 'nav', vol);
    } else {
      if (this.busy) s.cancel();
      this.pending = null;
      this.say(text, profile, 'pax', vol);
    }
  }
  cancel() {
    if (this.available) window.speechSynthesis.cancel();
    this.busy = null;
    this.pending = null;
  }
}

export interface AudioParams { engine: number; ambient: number; music: number }

export class AudioEngine {
  ctx: AudioContext | null = null;
  vol: AudioParams = { engine: 0.8, ambient: 0.8, music: 0.5 };
  private master!: GainNode;
  private engineBus!: GainNode;
  private ambBus!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private muffle!: BiquadFilterNode;
  private osc: OscillatorNode[] = [];
  private engGain!: GainNode;
  private engFilter!: BiquadFilterNode;
  private rattle!: GainNode;
  private rattleOsc!: OscillatorNode;
  private tireGain!: GainNode;
  private tireFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private rainGain!: GainNode;
  private squealGain!: GainNode;
  private cityGain!: GainNode;
  private hornOsc: OscillatorNode[] = [];
  private hornGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private duckV = 1;
  musicOn = true;
  radioVol = 0.6;
  private nextNote = 0;
  private step = 0;
  private seqTimer: number | null = null;
  private ambT = 3;

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    this.master.gain.value = 0.8;
    this.muffle = c.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 1400;
    this.muffle.connect(this.master);
    this.master.connect(c.destination);
    this.engineBus = c.createGain();
    this.ambBus = c.createGain();
    this.musicBus = c.createGain();
    this.sfxBus = c.createGain();
    this.engineBus.connect(this.muffle);
    this.ambBus.connect(this.muffle);
    this.musicBus.connect(this.muffle);
    this.sfxBus.connect(this.master);
    // gürültü
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // motor
    this.engGain = c.createGain();
    this.engGain.gain.value = 0;
    this.engFilter = c.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 600;
    this.rattle = c.createGain();
    this.rattle.gain.value = 0.6;
    this.rattleOsc = c.createOscillator();
    this.rattleOsc.type = 'square';
    const rg = c.createGain();
    rg.gain.value = 0.35;
    this.rattleOsc.connect(rg);
    rg.connect(this.rattle.gain);
    this.rattleOsc.start();
    const types: OscillatorType[] = ['sawtooth', 'square', 'sawtooth'];
    types.forEach((t, i) => {
      const o = c.createOscillator();
      o.type = t;
      const g = c.createGain();
      g.gain.value = [0.5, 0.18, 0.22][i];
      o.connect(g);
      g.connect(this.rattle);
      o.start();
      this.osc.push(o);
    });
    this.rattle.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.engineBus);
    // yol/lastik
    const mkNoise = (type: BiquadFilterType, f: number, q = 0.7) => {
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      const fl = c.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(fl);
      fl.connect(g);
      s.start();
      return { g, fl };
    };
    const t = mkNoise('bandpass', 400, 0.5);
    this.tireGain = t.g; this.tireFilter = t.fl;
    t.g.connect(this.engineBus);
    const w = mkNoise('highpass', 900);
    this.windGain = w.g;
    w.g.connect(this.engineBus);
    const r = mkNoise('highpass', 1800);
    this.rainGain = r.g;
    r.g.connect(this.ambBus);
    const sq = mkNoise('bandpass', 2400, 6);
    this.squealGain = sq.g;
    sq.g.connect(this.engineBus);
    const ci = mkNoise('lowpass', 220);
    this.cityGain = ci.g;
    ci.g.connect(this.ambBus);
    // korna
    this.hornGain = c.createGain();
    this.hornGain.gain.value = 0;
    [410, 520].forEach((f) => {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      o.connect(lp);
      lp.connect(this.hornGain);
      o.start();
      this.hornOsc.push(o);
    });
    this.hornGain.connect(this.engineBus);
    this.nextNote = c.currentTime + 0.2;
    this.seqTimer = window.setInterval(() => this.sequencer(), 120);
  }
  dispose() {
    if (this.seqTimer) clearInterval(this.seqTimer);
    this.ctx?.close();
    this.ctx = null;
  }
  setVolumes(v: AudioParams) {
    this.vol = v;
    if (!this.ctx) return;
    this.engineBus.gain.value = v.engine;
    this.ambBus.gain.value = v.ambient;
    this.sfxBus.gain.value = Math.max(v.engine, 0.3);
  }
  setDuck(d: boolean) { this.duckV = d ? 0.3 : 1; }
  update(dt: number, s: { rpm: number; throttle: number; engineOn: boolean; speed: number; rain: number; interior: boolean; wet: number; brakeSqueal: number; daylight: number; surfaceRough: number; paxChat: number }) {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    const fire = Math.max(10, (s.rpm / 60) * 2);
    this.osc[0].frequency.setTargetAtTime(fire, now, 0.05);
    this.osc[1].frequency.setTargetAtTime(fire * 0.5, now, 0.05);
    this.osc[2].frequency.setTargetAtTime(fire * 2.02, now, 0.05);
    this.rattleOsc.frequency.setTargetAtTime(fire, now, 0.05);
    this.engFilter.frequency.setTargetAtTime(350 + s.rpm * 0.35 + s.throttle * 700, now, 0.1);
    this.engGain.gain.setTargetAtTime(s.engineOn ? 0.1 + s.throttle * 0.14 + Math.min(0.06, s.rpm / 60000) : 0, now, s.engineOn ? 0.1 : 0.4);
    const sp = Math.abs(s.speed);
    this.tireGain.gain.setTargetAtTime(Math.min(0.28, sp / 40) * (0.5 + s.wet * 0.6) + s.surfaceRough * 0.08, now, 0.1);
    this.tireFilter.frequency.setTargetAtTime(260 + sp * 22 + s.wet * 500, now, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.2, (sp * sp) / 2400), now, 0.15);
    this.rainGain.gain.setTargetAtTime(s.rain * 0.22, now, 0.5);
    this.squealGain.gain.setTargetAtTime(s.brakeSqueal * 0.05, now, 0.05);
    this.cityGain.gain.setTargetAtTime(0.1 + s.daylight * 0.05, now, 0.5);
    this.muffle.frequency.setTargetAtTime(s.interior ? 1500 + sp * 30 : 9000, now, 0.15);
    this.musicBus.gain.setTargetAtTime(this.vol.music * this.radioVol * this.duckV * (this.musicOn ? 1 : 0), now, 0.15);
    // çevre sesleri
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 4 + Math.random() * 9;
      if (s.daylight > 0.4 && s.rain < 0.3 && Math.random() < 0.7) this.bird();
      else if (Math.random() < 0.35) this.dog();
      else if (Math.random() < 0.3) this.distantHorn();
    }
  }
  // ---- Müzik: özgün, üretilmiş "Yenikent FM" döngüsü ----
  private sequencer() {
    const c = this.ctx;
    if (!c) return;
    const spb = 60 / 96 / 2; // sekizlik nota
    while (this.nextNote < c.currentTime + 0.3) {
      const t = this.nextNote;
      const st = this.step % 32;
      const chord = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]][Math.floor(st / 8)];
      const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
      if (st % 8 === 0) this.tone(hz(chord[0] - 24), t, spb * 7, 'sine', 0.22);
      if (st % 2 === 0) this.tone(hz(chord[(st / 2) % 3] + 12), t, spb * 1.6, 'triangle', 0.1);
      const mel = [0, 3, 5, 7, 10, 7, 5, 3];
      if (st % 4 === 2) this.tone(hz(69 + mel[(st >> 1) % 8]), t, spb * 2.5, 'triangle', 0.08);
      if (st % 4 === 0) this.kick(t);
      if (st % 2 === 1) this.hat(t);
      this.nextNote += spb;
      this.step++;
    }
  }
  private tone(f: number, t: number, d: number, type: OscillatorType, v: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o.stop(t + d + 0.05);
  }
  private kick(t: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.2);
  }
  private hat(t: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    s.start(t, Math.random());
    s.stop(t + 0.06);
  }
  // ---- Efektler ----
  private env(osc: OscillatorNode, v: number, d: number, bus: AudioNode, delay = 0) {
    const c = this.ctx!;
    const g = c.createGain();
    const t = c.currentTime + delay;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + d + 0.02);
  }
  private blip(f: number, d: number, v: number, type: OscillatorType = 'sine', delay = 0, bus?: AudioNode) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    this.env(o, v, d, bus || this.sfxBus, delay);
  }
  private noiseBurst(d: number, f: number, v: number, q = 1, type: BiquadFilterType = 'bandpass', f2?: number, bus?: AudioNode, delay = 0) {
    const c = this.ctx;
    if (!c) return;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    const t = c.currentTime + delay;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.linearRampToValueAtTime(f2, t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(fl);
    fl.connect(g);
    g.connect(bus || this.sfxBus);
    s.start(t, Math.random());
    s.stop(t + d + 0.02);
  }
  tick(hi = true) { this.blip(hi ? 1900 : 1300, 0.018, 0.12, 'square'); this.blip(hi ? 700 : 520, 0.03, 0.08, 'sine', 0.012); }
  door() { this.noiseBurst(0.9, 300, 0.22, 0.8, 'bandpass', 1100); this.blip(80, 0.18, 0.35, 'sine', 0.85); this.noiseBurst(0.1, 1800, 0.12, 2, 'bandpass', undefined, undefined, 0.85); }
  beep() { this.blip(1100, 0.16, 0.12, 'square'); }
  ding() { this.blip(880, 0.35, 0.22); this.blip(1320, 0.45, 0.22, 'sine', 0.18); }
  card() { this.blip(1500, 0.09, 0.16); this.blip(2000, 0.12, 0.16, 'sine', 0.09); }
  coin() { this.blip(2800, 0.25, 0.1, 'sine'); this.blip(3700, 0.2, 0.08, 'sine', 0.02); this.blip(2300, 0.3, 0.07, 'sine', 0.06); }
  note() { this.noiseBurst(0.18, 3200, 0.1, 0.8); }
  click() { this.blip(2400, 0.03, 0.1, 'square'); }
  thud(k: number) { this.blip(70, 0.35, 0.5 * k, 'sine'); this.noiseBurst(0.3, 400, 0.45 * k, 0.7, 'lowpass'); }
  bump(k: number) { this.blip(60, 0.2, 0.3 * k, 'sine'); this.noiseBurst(0.15, 250, 0.25 * k, 0.7, 'lowpass', undefined, this.engineBus); }
  wiper() { this.noiseBurst(0.35, 1400, 0.05, 1.2, 'bandpass', 700, this.engineBus); }
  crank() {
    const c = this.ctx;
    if (!c) return;
    for (let i = 0; i < 6; i++) {
      this.noiseBurst(0.09, 180, 0.35, 1, 'lowpass', undefined, this.engineBus, i * 0.17);
      this.blip(55 + i * 4, 0.12, 0.25, 'sawtooth', i * 0.17, this.engineBus);
    }
  }
  horn(on: boolean) {
    if (!this.ctx) return;
    this.hornGain.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.02);
  }
  private bird() {
    const c = this.ctx!;
    const n = 2 + Math.floor(Math.random() * 3);
    const base = 2200 + Math.random() * 1500;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator();
      const t = c.currentTime + i * 0.13;
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * 1.4, t + 0.07);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g);
      g.connect(this.ambBus);
      o.start(t);
      o.stop(t + 0.1);
    }
  }
  private dog() {
    const c = this.ctx!;
    for (let i = 0; i < 2; i++) {
      const t = c.currentTime + i * 0.35;
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(260, t + 0.16);
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 800;
      f.Q.value = 2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(f);
      f.connect(g);
      g.connect(this.ambBus);
      o.start(t);
      o.stop(t + 0.22);
    }
  }
  private distantHorn() {
    this.blip(430, 0.4, 0.03, 'square', 0, this.ambBus);
  }
}
