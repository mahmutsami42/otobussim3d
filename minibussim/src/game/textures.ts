import * as THREE from 'three';
import { mulberry32 } from './constants';

export const mkCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function toTex(c: HTMLCanvasElement, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, light = 255, dark = 0, a = 0.08, size = 1.6) {
  for (let i = 0; i < n; i++) {
    const v = r() > 0.5 ? light : dark;
    ctx.fillStyle = `rgba(${v},${v},${v},${a * r()})`;
    ctx.fillRect(r() * w, r() * h, size * (0.5 + r()), size * (0.5 + r()));
  }
}

export function asphaltTexture() {
  const c = mkCanvas(512, 512);
  const x = c.getContext('2d')!;
  const r = mulberry32(11);
  x.fillStyle = '#3b3d40';
  x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 9000, r, 200, 0, 0.35, 2);
  for (let i = 0; i < 14; i++) {
    x.strokeStyle = `rgba(15,15,15,${0.25 + r() * 0.3})`;
    x.lineWidth = 0.6 + r();
    x.beginPath();
    let px = r() * 512, py = r() * 512;
    x.moveTo(px, py);
    for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 50; py += (r() - 0.5) * 50; x.lineTo(px, py); }
    x.stroke();
  }
  // lastik izleri
  x.fillStyle = 'rgba(20,20,22,0.18)';
  x.fillRect(120, 0, 36, 512);
  x.fillRect(340, 0, 36, 512);
  return c;
}
export function pavingTexture() {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  const r = mulberry32(5);
  x.fillStyle = '#6c6a66';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const v = 128 + Math.floor(r() * 36);
      x.fillStyle = `rgb(${v + 6},${v + 2},${v - 6})`;
      x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
  speckle(x, 256, 256, 2500, r, 220, 20, 0.3);
  return c;
}
export function groundTexture() {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  const r = mulberry32(21);
  x.fillStyle = '#6e6a58';
  x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, 4000, r, 200, 40, 0.4, 2);
  return c;
}
export function grassTexture() {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  const r = mulberry32(33);
  x.fillStyle = '#4d6b33';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const g = 80 + r() * 70;
    x.fillStyle = `rgba(${g * 0.55},${g},${g * 0.35},0.5)`;
    x.fillRect(r() * 256, r() * 256, 1.5, 3 + r() * 3);
  }
  return c;
}
export function waterTexture() {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  const r = mulberry32(8);
  x.fillStyle = '#2b6580';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    x.strokeStyle = `rgba(220,240,250,${0.05 + r() * 0.12})`;
    x.lineWidth = 1 + r() * 1.5;
    const px = r() * 256, py = r() * 256;
    x.beginPath();
    x.moveTo(px, py);
    x.quadraticCurveTo(px + 15, py - 4, px + 30, py);
    x.stroke();
  }
  return c;
}
export function glowTexture() {
  const c = mkCanvas(128, 128);
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,230,170,1)');
  g.addColorStop(0.35, 'rgba(255,210,140,0.45)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

export type FacadeStyle = 'plaster' | 'brick' | 'concrete' | 'glass' | 'metal' | 'hospital';
export interface FacadeCfg { style: FacadeStyle; wall: string; frame: string; seed: number }
// 4 pencere x 2 kat: 512x256. Her hücre 128x128
export function facadeTextures(cfg: FacadeCfg) {
  const c = mkCanvas(512, 256);
  const e = mkCanvas(512, 256);
  const x = c.getContext('2d')!;
  const y = e.getContext('2d')!;
  const r = mulberry32(cfg.seed);
  x.fillStyle = cfg.wall;
  x.fillRect(0, 0, 512, 256);
  y.fillStyle = '#000';
  y.fillRect(0, 0, 512, 256);
  if (cfg.style === 'brick') {
    for (let row = 0; row < 32; row++)
      for (let col = 0; col < 17; col++) {
        const off = row % 2 ? 0 : 15;
        const v = 20 + r() * 28;
        x.fillStyle = `rgb(${150 + v},${70 + v * 0.5},${55 + v * 0.4})`;
        x.fillRect(col * 30 - off, row * 8, 28, 6);
      }
  } else if (cfg.style === 'metal') {
    for (let i = 0; i < 64; i++) {
      x.fillStyle = `rgba(0,0,0,${0.06 + (i % 2) * 0.1})`;
      x.fillRect(i * 8, 0, 4, 256);
    }
  } else {
    speckle(x, 512, 256, 5000, r, 255, 60, 0.18, 2);
    // yağmur/kir izleri
    for (let i = 0; i < 18; i++) {
      const gx = r() * 512;
      const g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, 'rgba(60,50,40,0.0)');
      g.addColorStop(0.2, `rgba(60,50,40,${0.05 + r() * 0.08})`);
      g.addColorStop(1, 'rgba(60,50,40,0)');
      x.fillStyle = g;
      x.fillRect(gx, 0, 3 + r() * 6, 256);
    }
  }
  for (let fl = 0; fl < 2; fl++) {
    // kat çizgisi
    x.fillStyle = 'rgba(0,0,0,0.18)';
    x.fillRect(0, fl * 128 + 124, 512, 3);
    if (cfg.style === 'glass') {
      // şerit pencere
      const gy = fl * 128 + 34;
      const gr = x.createLinearGradient(0, gy, 0, gy + 70);
      gr.addColorStop(0, '#6e8fa6');
      gr.addColorStop(1, '#2c4256');
      x.fillStyle = gr;
      x.fillRect(0, gy, 512, 70);
      x.fillStyle = cfg.frame;
      for (let k = 0; k <= 8; k++) x.fillRect(k * 64 - 2, gy - 2, 4, 74);
      x.fillRect(0, gy - 3, 512, 4);
      x.fillRect(0, gy + 69, 512, 4);
      for (let k = 0; k < 8; k++)
        if (r() < 0.4) { y.fillStyle = `rgba(255,${210 + r() * 30},${140 + r() * 40},0.9)`; y.fillRect(k * 64 + 2, gy + 2, 60, 66); }
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const ox = k * 128;
      const oy = fl * 128;
      let wx = ox + 28, wy = oy + 26, ww = 72, wh = 80;
      if (cfg.style === 'metal') { wx = ox + 20; wy = oy + 14; ww = 88; wh = 26; }
      if (cfg.style === 'hospital') { wx = ox + 14; wy = oy + 30; ww = 100; wh = 62; }
      // pervaz ve çerçeve
      x.fillStyle = 'rgba(0,0,0,0.25)';
      x.fillRect(wx - 3, wy - 3, ww + 6, wh + 8);
      x.fillStyle = cfg.frame;
      x.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      const gr = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      gr.addColorStop(0, '#4d6475');
      gr.addColorStop(0.5, '#1e2a35');
      gr.addColorStop(1, '#33475a');
      x.fillStyle = gr;
      x.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      // perde / panjur
      const t = r();
      if (t < 0.35) {
        x.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 30},${170 + r() * 30},0.8)`;
        x.fillRect(wx + 2, wy + 2, ww - 4, (wh - 4) * (0.3 + r() * 0.6));
      } else if (t < 0.5) {
        x.fillStyle = 'rgba(70,40,30,0.7)';
        for (let s = 0; s < 8; s++) x.fillRect(wx + 2, wy + 2 + s * ((wh - 4) / 8), ww - 4, 3);
      }
      // orta kayıt
      x.fillStyle = cfg.frame;
      x.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      if (cfg.style !== 'metal') x.fillRect(wx, wy + wh * 0.62, ww, 2.5);
      // yansıma
      x.fillStyle = 'rgba(255,255,255,0.09)';
      x.beginPath();
      x.moveTo(wx + 6, wy + wh - 4);
      x.lineTo(wx + 30, wy + 4);
      x.lineTo(wx + 44, wy + 4);
      x.lineTo(wx + 20, wy + wh - 4);
      x.fill();
      // yanık pencere
      if (r() < 0.42) {
        y.fillStyle = `rgba(255,${200 + r() * 40},${120 + r() * 60},${0.55 + r() * 0.35})`;
        y.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }
  return { map: toTex(c), emissive: toTex(e) };
}

export interface ShopCfg { name: string; sign: string; fg: string; glass?: string; shutter?: boolean; icon?: 'cross' | 'none'; wide?: boolean }
// 6 m x 3.2 m'lik dükkân cephesi (512x273)
export function shopTexture(cfg: ShopCfg) {
  const W = 512, H = 273;
  const c = mkCanvas(W, H);
  const e = mkCanvas(W, H);
  const x = c.getContext('2d')!;
  const y = e.getContext('2d')!;
  const r = mulberry32(cfg.name.length * 31 + cfg.name.charCodeAt(0));
  x.fillStyle = '#7d756b';
  x.fillRect(0, 0, W, H);
  y.fillStyle = '#000';
  y.fillRect(0, 0, W, H);
  // tabela
  x.fillStyle = cfg.sign;
  x.fillRect(10, 8, W - 20, 62);
  x.fillStyle = 'rgba(0,0,0,0.35)';
  x.fillRect(10, 66, W - 20, 5);
  x.fillStyle = cfg.fg;
  let fs = 42;
  x.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`;
  while (x.measureText(cfg.name).width > W - 90 && fs > 18) { fs -= 2; x.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`; }
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(cfg.name, W / 2 + (cfg.icon === 'cross' ? 20 : 0), 40);
  y.fillStyle = cfg.sign;
  y.fillRect(10, 8, W - 20, 62);
  y.fillStyle = cfg.fg;
  y.font = x.font;
  y.textAlign = 'center';
  y.textBaseline = 'middle';
  y.fillText(cfg.name, W / 2 + (cfg.icon === 'cross' ? 20 : 0), 40);
  if (cfg.icon === 'cross') {
    for (const ctx of [x, y]) {
      ctx.fillStyle = '#d9242b';
      ctx.fillRect(34, 22, 12, 36);
      ctx.fillRect(22, 34, 36, 12);
    }
  }
  if (cfg.shutter) {
    // kapalı kepenk
    x.fillStyle = '#8c8f93';
    x.fillRect(14, 80, W - 28, H - 90);
    for (let i = 0; i < 24; i++) { x.fillStyle = `rgba(0,0,0,${0.1 + (i % 2) * 0.12})`; x.fillRect(14, 80 + i * 8, W - 28, 3); }
    x.fillStyle = 'rgba(255,255,255,0.1)';
    for (let i = 0; i < 40; i++) x.fillRect(14 + r() * (W - 28), 80 + r() * (H - 90), 20, 2);
    return { map: toTex(c), emissive: toTex(e) };
  }
  // vitrin
  const gy = 84, gh = H - 98;
  const glass = cfg.glass || '#e8c98a';
  const gr = x.createLinearGradient(0, gy, 0, gy + gh);
  gr.addColorStop(0, '#2c3a45');
  gr.addColorStop(1, '#1b232b');
  x.fillStyle = gr;
  x.fillRect(16, gy, 350, gh);
  x.fillRect(390, gy, 106, gh);
  // iç mekan ışığı & raflar
  const er = y.createLinearGradient(0, gy, 0, gy + gh);
  er.addColorStop(0, glass);
  er.addColorStop(1, '#8a6a3a');
  y.fillStyle = er;
  y.globalAlpha = 0.75;
  y.fillRect(20, gy + 4, 342, gh - 8);
  y.fillRect(394, gy + 4, 98, gh - 8);
  y.globalAlpha = 1;
  for (let s = 0; s < 3; s++) {
    const sy = gy + 24 + s * 34;
    x.fillStyle = 'rgba(200,170,120,0.35)';
    x.fillRect(24, sy, 334, 4);
    for (let k = 0; k < 18; k++) {
      x.fillStyle = `hsla(${Math.floor(r() * 360)},45%,55%,0.55)`;
      x.fillRect(28 + k * 18 + r() * 4, sy - 12 - r() * 10, 10 + r() * 5, 12 + r() * 10);
    }
  }
  // çerçeve & kapı kolu
  x.fillStyle = '#d4d2cc';
  x.fillRect(12, gy - 4, 358, 4);
  x.fillRect(12, gy + gh, 358, 4);
  x.fillRect(366, gy - 4, 28, gh + 8);
  x.fillRect(492, gy - 4, 8, gh + 8);
  x.fillRect(12, gy - 4, 4, gh + 8);
  x.fillStyle = '#bbb';
  x.fillRect(396, gy + gh * 0.4, 4, 26);
  x.fillStyle = 'rgba(255,255,255,0.08)';
  x.beginPath();
  x.moveTo(40, gy + gh);
  x.lineTo(120, gy);
  x.lineTo(160, gy);
  x.lineTo(80, gy + gh);
  x.fill();
  // alt kaplama
  x.fillStyle = '#5b554d';
  x.fillRect(0, H - 10, W, 10);
  return { map: toTex(c), emissive: toTex(e) };
}

export interface SignCfg { lines: string[]; bg: string; fg: string; w?: number; h?: number; border?: string; sizes?: number[]; shape?: 'rect' | 'round' | 'speed' }
export function signTexture(cfg: SignCfg) {
  const W = cfg.w || 512, H = cfg.h || 128;
  const c = mkCanvas(W, H);
  const x = c.getContext('2d')!;
  x.fillStyle = cfg.bg;
  x.fillRect(0, 0, W, H);
  if (cfg.border) {
    x.strokeStyle = cfg.border;
    x.lineWidth = Math.max(4, H * 0.04);
    x.strokeRect(x.lineWidth, x.lineWidth, W - 2 * x.lineWidth, H - 2 * x.lineWidth);
  }
  x.fillStyle = cfg.fg;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const n = cfg.lines.length;
  cfg.lines.forEach((ln, i) => {
    let fs = (cfg.sizes && cfg.sizes[i]) || Math.floor((H / n) * 0.62);
    x.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`;
    while (x.measureText(ln).width > W - 24 && fs > 10) { fs -= 2; x.font = `bold ${fs}px "Segoe UI", Arial, sans-serif`; }
    x.fillText(ln, W / 2, (H / n) * (i + 0.5));
  });
  return toTex(c, 1, 1);
}
export function roundSignTexture(kind: 'hiz' | 'dur' | 'parkyok' | 'yaya' | 'durak') {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  x.fillStyle = '#9aa0a5';
  x.fillRect(0, 0, 256, 256);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (kind === 'hiz') {
    x.fillStyle = '#d3222a'; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(128, 128, 90, 0, 7); x.fill();
    x.fillStyle = '#111'; x.font = 'bold 96px Arial'; x.fillText('50', 128, 134);
  } else if (kind === 'dur') {
    x.fillStyle = '#d3222a';
    x.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; x.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124); }
    x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 76px Arial'; x.fillText('DUR', 128, 132);
  } else if (kind === 'parkyok') {
    x.fillStyle = '#1b5fb5'; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill();
    x.strokeStyle = '#d3222a'; x.lineWidth = 16; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(60, 196); x.lineTo(196, 60); x.stroke();
  } else if (kind === 'yaya') {
    x.fillStyle = '#1b5fb5'; x.fillRect(10, 10, 236, 236);
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(128, 40); x.lineTo(228, 200); x.lineTo(28, 200); x.fill();
    x.fillStyle = '#1b5fb5'; x.font = 'bold 90px Arial'; x.fillText('🚶', 128, 150);
  } else {
    x.fillStyle = '#1b5fb5'; x.fillRect(10, 10, 236, 236);
    x.fillStyle = '#fff'; x.font = 'bold 54px "Segoe UI", Arial'; x.fillText('DURAK', 128, 92);
    x.font = 'bold 100px Arial'; x.fillText('🚌', 128, 175);
  }
  return toTex(c);
}
export function fabricTexture(seed = 3) {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  const r = mulberry32(seed);
  x.fillStyle = '#34445d';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++)
    for (let j = 0; j < 64; j++) {
      x.fillStyle = (i + j) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      x.fillRect(i * 4, j * 4, 4, 4);
    }
  for (let i = 0; i < 6; i++) {
    const g = x.createRadialGradient(r() * 256, r() * 256, 2, r() * 256, r() * 256, 40 + r() * 40);
    g.addColorStop(0, 'rgba(160,160,170,0.16)');
    g.addColorStop(1, 'rgba(160,160,170,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
  }
  speckle(x, 256, 256, 1600, r, 255, 0, 0.2);
  return c;
}
export function floorTexture() {
  const c = mkCanvas(256, 256);
  const x = c.getContext('2d')!;
  const r = mulberry32(17);
  x.fillStyle = '#2a2b2d';
  x.fillRect(0, 0, 256, 256);
  x.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 32; i++) x.fillRect(0, i * 8, 256, 3);
  speckle(x, 256, 256, 2400, r, 200, 0, 0.25);
  return c;
}
// Minibüs boyası: çizikler, onarım yamaları, kir
export function paintTexture(canvas: HTMLCanvasElement, damage: number, dirt: number) {
  const x = canvas.getContext('2d')!;
  const W = canvas.width, H = canvas.height;
  const r = mulberry32(77);
  x.fillStyle = '#e6e3d9';
  x.fillRect(0, 0, W, H);
  speckle(x, W, H, 3000, r, 255, 120, 0.12, 2);
  // solmuş boya & onarım yaması
  x.fillStyle = 'rgba(240,238,228,0.5)';
  x.fillRect(W * 0.55, H * 0.35, W * 0.14, H * 0.28);
  // sızıntı
  for (let i = 0; i < 10; i++) {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(70,55,40,0)');
    g.addColorStop(1, `rgba(70,55,40,${0.05 + r() * 0.07 + dirt * 0.25})`);
    x.fillStyle = g;
    x.fillRect(r() * W, 0, 3 + r() * 8, H);
  }
  // alt kısımda toz
  const g = x.createLinearGradient(0, H * 0.6, 0, H);
  g.addColorStop(0, 'rgba(110,90,60,0)');
  g.addColorStop(1, `rgba(110,90,60,${0.1 + dirt * 0.6})`);
  x.fillStyle = g;
  x.fillRect(0, H * 0.6, W, H * 0.4);
  const n = 8 + Math.floor(damage * 0.9);
  for (let i = 0; i < n; i++) {
    x.strokeStyle = `rgba(${90 + r() * 80},${90 + r() * 70},${90 + r() * 70},${0.4 + r() * 0.4})`;
    x.lineWidth = 0.6 + r() * 1.4;
    const px = r() * W, py = r() * H;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + (r() - 0.5) * 60, py + (r() - 0.5) * 20);
    x.stroke();
  }
  for (let i = 0; i < damage / 8; i++) {
    x.fillStyle = `rgba(60,50,45,${0.2 + r() * 0.3})`;
    x.beginPath();
    x.ellipse(r() * W, r() * H, 6 + r() * 18, 4 + r() * 10, r() * 3, 0, 7);
    x.fill();
  }
}
export function plateTexture(text: string) {
  const c = mkCanvas(256, 64);
  const x = c.getContext('2d')!;
  x.fillStyle = '#f2f2ee';
  x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#1946a8';
  x.fillRect(0, 0, 28, 64);
  x.fillStyle = '#fff';
  x.font = 'bold 14px Arial';
  x.textAlign = 'center';
  x.fillText('TR', 14, 54);
  x.fillStyle = '#111';
  x.font = 'bold 44px Arial';
  x.textBaseline = 'middle';
  x.fillText(text, 146, 34);
  x.strokeStyle = '#222';
  x.lineWidth = 3;
  x.strokeRect(1.5, 1.5, 253, 61);
  return toTex(c, 1, 1);
}
