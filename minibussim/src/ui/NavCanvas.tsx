import { useEffect, useRef } from 'react';
import { bridge } from '../game/store';
import { drawNavMap } from '../game/nav';

export function NavCanvas({ w, h, scale, overlay = false, labels = false, className = '', centerY = 0.62 }: { w: number; h: number; scale: number; overlay?: boolean; labels?: boolean; className?: string; centerY?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const draw = () => {
      const g = bridge.game;
      if (!g) return;
      const o = g.mapOpts(scale, overlay, labels);
      o.centerY = centerY;
      drawNavMap(ctx, w, h, o);
    };
    draw();
    const id = window.setInterval(draw, 160);
    return () => window.clearInterval(id);
  }, [w, h, scale, overlay, labels, centerY]);
  return <canvas ref={ref} width={w} height={h} className={className} />;
}
