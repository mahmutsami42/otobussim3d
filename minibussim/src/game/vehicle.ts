import { clamp } from './constants';

export interface VehInput { throttle: number; brake: number; steer: number; handbrake: boolean; clutch: boolean }
export interface VehEnv {
  grip: number; // 0..1 (kuru ≈ 0.85)
  steerAssist: boolean;
  brakeAssist: boolean;
  manual: boolean;
  sim: boolean;
  doorBlock: boolean;
  passengers: number;
  offroad: boolean;
  tire: number; // 0..1
  brakes: number; // 0..1
  engine: number; // 0..1
  brakeUp: number;
  tireUp: number;
  flat: boolean;
  steerSens: number;
}

const RATIOS = [0, 4.35, 2.5, 1.62, 1.0, 0.78];
const FINAL = 4.1;
const WR = 0.38;
const WB = 3.9;
export const IDLE = 850;

export class Vehicle {
  x = 0; z = 0; yaw = 0; v = 0; steer = 0;
  rpm = 0; gear = 0; // elle: -1..5
  sel = 0; // otomatik seçici: -1 R, 0 N, 1 D
  autoGear = 1;
  engineOn = false; stalled = false;
  starting = 0;
  fuel = 45; tank = 60; temp = 40; odo = 12840;
  shiftT = 0;
  pitch = 0; pitchV = 0; roll = 0; rollV = 0; heave = 0; heaveV = 0;
  ax = 0; ay = 0; aLat = 0; yawRate = 0;
  axRaw = 0;
  brakeInput = 0;
  slip = 0;
  handbrakeOn = true;
  wheelAngle = 0;
  stallMsg = false;
  mass = 3000;

  gearLabel(manual: boolean) {
    if (manual) return this.gear === -1 ? 'R' : this.gear === 0 ? 'N' : String(this.gear);
    return this.sel === -1 ? 'R' : this.sel === 0 ? 'N' : `D${this.autoGear}`;
  }
  currentGear(manual: boolean) { return manual ? this.gear : this.sel === 1 ? this.autoGear : this.sel; }
  gearShift(dir: number, manual: boolean) {
    if (manual) this.gear = clamp(this.gear + dir, -1, 5);
    else this.sel = clamp(this.sel + dir, -1, 1);
    this.shiftT = 0.25;
  }
  startEngine() {
    if (this.engineOn || this.fuel <= 0) return false;
    this.starting = 1.05;
    return true;
  }
  stopEngine() { this.engineOn = false; this.starting = 0; }

  update(dt: number, inp: VehInput, env: VehEnv) {
    const manual = env.manual;
    this.mass = 2900 + env.passengers * 72 + 90;
    if (this.starting > 0) {
      this.starting -= dt;
      this.rpm = 250 + Math.random() * 40;
      if (this.starting <= 0) { this.engineOn = true; this.stalled = false; this.rpm = 700; }
    }
    if (this.fuel <= 0 && this.engineOn) { this.engineOn = false; }
    const g = this.currentGear(manual);
    const ratio = g > 0 ? RATIOS[g] : g < 0 ? -3.8 : 0;
    const speed = Math.abs(this.v);
    const wheelRpm = (speed / WR) * 9.549 * Math.abs(ratio) * FINAL;
    const disengaged = (manual && inp.clutch) || ratio === 0 || this.shiftT > 0;
    this.shiftT = Math.max(0, this.shiftT - dt);
    // Devir
    if (this.engineOn) {
      let target: number;
      if (disengaged) target = IDLE + inp.throttle * (4000 - IDLE);
      else {
        target = Math.max(IDLE, wheelRpm);
        if (inp.throttle > 0.02 && wheelRpm < 1500) target = Math.max(target, IDLE + 200 + inp.throttle * 1200);
      }
      this.rpm += (target - this.rpm) * Math.min(1, dt * 7);
      this.rpm = clamp(this.rpm, 0, 4400);
    } else if (this.starting <= 0) {
      this.rpm += (0 - this.rpm) * Math.min(1, dt * 3);
    }
    // Rölanti sönmesi (simülasyon / manuel)
    if (this.engineOn && manual && env.sim && !inp.clutch && g >= 2 && wheelRpm < 560 && speed < 7) {
      this.engineOn = false;
      this.stalled = true;
      this.stallMsg = true;
    }
    // Tork
    const f = clamp((this.rpm - 700) / 3700, 0, 1);
    let tq = 340 * (0.55 + 0.45 * Math.sin(Math.PI * f)) * (0.82 + 0.18 * env.engine);
    if (this.rpm < 700) tq *= this.rpm / 700;
    let thr = inp.throttle;
    if (!env.sim) thr = Math.pow(thr, 1.15);
    let drive = 0;
    if (this.engineOn && !disengaged && !env.doorBlock && this.rpm < 4350) drive = (tq * thr * ratio * FINAL * 0.88) / WR / this.mass;
    // otomatik sürünme
    if (!manual && this.sel !== 0 && this.engineOn && !env.doorBlock && thr < 0.02 && speed < 1.9 && inp.brake < 0.05 && !inp.handbrake) drive = (this.sel > 0 ? 0.55 : -0.55) * (1 - speed / 2.2);
    // Dirençler
    const mu = clamp(env.grip * (0.82 + 0.18 * env.tire) * (1 + env.tireUp * 0.06) * (env.flat ? 0.75 : 1), 0.15, 1);
    this.brakeInput = inp.brake;
    const brakeMax = Math.min(mu * 9.81 * 0.93, 8.3 * (0.8 + 0.2 * env.brakes) * (1 + env.brakeUp * 0.07) * Math.sqrt(3300 / this.mass));
    let b = inp.brake;
    if (env.brakeAssist && speed < 2.2) b *= clamp(speed / 2.2, 0.45, 1);
    let res = 0.15 + (0.5 * 1.2 * 1.35 * this.v * this.v) / this.mass + b * brakeMax;
    if (env.offroad) res += 1.4 + speed * 0.12;
    if (inp.handbrake) res += 3.6;
    if (this.engineOn && !disengaged && thr < 0.05) res += Math.min(1.5, (0.25 + this.rpm * 0.00018) * Math.min(2.2, Math.abs(ratio) / 1.8));
    if (!this.engineOn && ratio !== 0 && !disengaged) res += 0.6;
    const vOld = this.v;
    const sgn = this.v === 0 ? Math.sign(drive) : Math.sign(this.v);
    if (Math.abs(this.v) < 0.04 && Math.abs(drive) <= res) this.v = 0;
    else {
      this.v += (drive - sgn * res) * dt;
      if (Math.sign(this.v) !== Math.sign(vOld) && vOld !== 0 && Math.abs(drive) < res) this.v = 0;
    }
    this.v = clamp(this.v, -7, 40);
    // Direksiyon
    const sensitivity = env.steerSens;
    const vs = env.steerAssist ? 8 : 11;
    let maxSteer = 0.58 / (1 + Math.pow(speed / vs, 2));
    const ayMax = mu * 9.81 * 0.72;
    if (env.steerAssist) {
      const lim = Math.atan((ayMax * 0.88 * WB) / Math.max(speed * speed, 1));
      maxSteer = Math.min(maxSteer, lim);
    }
    const targetSteer = clamp(inp.steer * sensitivity, -1.2, 1.2) * maxSteer;
    const rate = env.steerAssist ? 5 : 6.5;
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * rate);
    let yawRate = (this.v * Math.tan(this.steer)) / WB;
    const ay = this.v * yawRate;
    this.slip = 0;
    if (Math.abs(ay) > ayMax) {
      yawRate = (Math.sign(yawRate) * ayMax) / Math.max(Math.abs(this.v), 0.1);
      this.slip = Math.min(1, Math.abs(ay) / ayMax - 1);
    }
    if (env.flat) yawRate += this.v * 0.012;
    this.yawRate = -yawRate;
    this.yaw += this.yawRate * dt;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    this.x += fx * this.v * dt;
    this.z += fz * this.v * dt;
    this.odo += Math.abs(this.v) * dt;
    this.wheelAngle += (this.v / WR) * dt;
    // Hızlanma ölçümü
    const axNow = (this.v - vOld) / Math.max(dt, 1e-4);
    this.axRaw = axNow;
    this.ax += (axNow - this.ax) * Math.min(1, dt * 12);
    this.aLat = this.v * yawRate;
    this.ay += (this.aLat - this.ay) * Math.min(1, dt * 8);
    // Süspansiyon
    const pT = clamp(this.ax * 0.011, -0.07, 0.05);
    const rT = clamp(this.ay * 0.012, -0.09, 0.09);
    this.pitchV += ((pT - this.pitch) * 60 - this.pitchV * 7) * dt;
    this.pitch += this.pitchV * dt;
    this.rollV += ((rT - this.roll) * 60 - this.rollV * 7) * dt;
    this.roll += this.rollV * dt;
    this.heaveV += (-this.heave * 90 - this.heaveV * 9) * dt;
    this.heave += this.heaveV * dt;
    // Yakıt, ısı
    if (this.engineOn) {
      this.fuel = Math.max(0, this.fuel - (0.0006 + thr * (this.rpm / 4000) * 0.0016) * 6 * dt);
      const tTarget = 84 + 14 * (thr * 0.7 + this.rpm / 9000) - speed * 0.12 + (1 - env.engine) * 14;
      this.temp += (tTarget - this.temp) * dt * 0.03;
    } else this.temp += (30 - this.temp) * dt * 0.004;
    // otomatik vites
    if (!manual && this.sel === 1 && this.engineOn && this.shiftT <= 0) {
      const upAt = 2200 + thr * 1000;
      if (this.rpm > upAt && this.autoGear < 5 && wheelRpm > upAt * 0.9) { this.autoGear++; this.shiftT = 0.3; }
      else if (this.autoGear > 1 && (wheelRpm < 1150 || (thr > 0.85 && wheelRpm < 1500))) { this.autoGear--; this.shiftT = 0.25; }
    }
    if (!manual && this.sel !== 1) this.autoGear = 1;
  }
  bump(k: number) {
    this.heaveV += 0.9 * k;
    this.pitchV += (Math.random() - 0.3) * 0.5 * k;
    this.rollV += (Math.random() - 0.5) * 0.6 * k;
  }
}
