import { useEffect, useRef } from 'react';
import { bridge } from '../game/store';

interface Drop { x: number; y: number; r: number; v: number }

// Ön cam yağmur damlaları ve silecek temizleme etkisi
export function Windshield() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    let drops: Drop[] = [];
    let raf = 0;
    let last = performance.now();
    let prevAng = 0;
    let prevPhi = Math.PI;
    const resize = () => { c.width = window.innerWidth; c.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = bridge.game;
      const W = c.width, H = c.height;
      ctx.clearRect(0, 0, W, H);
      if (!g) return;
      const ws = g.ws;
      if (ws.rain > 0.05) {
        const n = ws.rain * dt * (40 + ws.speed * 3);
        for (let i = 0; i < n + Math.random(); i++) if (drops.length < 260 && Math.random() < 0.7) drops.push({ x: Math.random() * W, y: Math.random() * H * 0.9, r: 1.5 + Math.random() * 5.5, v: 0 });
      }
      // silecek süpürmesi
      const phi = Math.PI - ws.ang * Math.PI * 0.78;
      if (ws.ang > 0 || prevAng > 0) {
        const lo = Math.min(phi, prevPhi) - 0.05, hi = Math.max(phi, prevPhi) + 0.05;
        const px = W * 0.5, py = H * 1.08;
        drops = drops.filter((d) => {
          const a = Math.atan2(py - d.y, d.x - px);
          return !(a >= lo && a <= hi && Math.hypot(d.x - px, d.y - py) < H * 1.0);
        });
      }
      prevAng = ws.ang;
      prevPhi = phi;
      for (const d of drops) {
        if (d.r > 4.5) { d.v += dt * 8; d.y += d.v * dt * (0.4 + ws.speed * 0.04); if (d.y > H) d.r = 0; }
        d.x += ws.speed * dt * 0.8 * (d.x < W / 2 ? -1 : 1) * 0.3;
      }
      drops = drops.filter((d) => d.r > 0 && d.x > -10 && d.x < W + 10);
      for (const d of drops) {
        const gr = ctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.3, 0, d.x, d.y, d.r);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)');
        gr.addColorStop(0.5, 'rgba(180,200,215,0.16)');
        gr.addColorStop(1, 'rgba(80,100,120,0.28)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 1.25, 0, 0, 7);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" />;
}
