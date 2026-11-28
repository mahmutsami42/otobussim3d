import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CarType = 'sedan' | 'hatch' | 'taxi' | 'van' | 'bus' | 'minibus' | 'moto';
export const CAR_DIMS: Record<CarType, { L: number; W: number }> = {
  sedan: { L: 4.5, W: 1.8 },
  hatch: { L: 3.9, W: 1.7 },
  taxi: { L: 4.5, W: 1.8 },
  van: { L: 5.2, W: 2.0 },
  bus: { L: 10.5, W: 2.5 },
  minibus: { L: 6.0, W: 2.0 },
  moto: { L: 2.0, W: 0.7 },
};

function paint(g: THREE.BufferGeometry, c: number) {
  const col = new THREE.Color(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function finish(gs: THREE.BufferGeometry[]) {
  const arr = gs.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    return n;
  });
  return mergeGeometries(arr, false)!;
}
function box(w: number, h: number, d: number, x: number, y: number, z: number, c: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, c);
}
function extrude(pts: [number, number][], width: number, c: number) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
  g.rotateY(-Math.PI / 2);
  g.translate(width / 2, 0, 0);
  return paint(g, c);
}
function quad(a: number[], b: number[], c: number[], d: number[], col: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
  g.computeVertexNormals();
  return paint(g, col);
}
function wheel(r: number, w: number, x: number, z: number) {
  const g = new THREE.CylinderGeometry(r, r, w, 14);
  g.rotateZ(Math.PI / 2);
  g.translate(x, r, z);
  return paint(g, 0x151515);
}

export function makeCarGeos(type: CarType): { body: THREE.BufferGeometry; lights: THREE.BufferGeometry } {
  const { L, W } = CAR_DIMS[type];
  const parts: THREE.BufferGeometry[] = [];
  const lp: THREE.BufferGeometry[] = [];
  const GLASS = 0x0b1118;
  if (type === 'moto') {
    parts.push(wheel(0.3, 0.12, 0, -0.7), wheel(0.3, 0.12, 0, 0.7));
    parts.push(box(0.3, 0.35, 1.0, 0, 0.6, 0.0, 0xffffff));
    parts.push(box(0.2, 0.1, 0.6, 0, 0.82, 0.3, 0x222222));
    parts.push(box(0.4, 0.55, 0.28, 0, 1.15, 0.15, 0x2a3a55));
    const h = new THREE.SphereGeometry(0.15, 10, 8);
    h.translate(0, 1.6, 0.1);
    parts.push(paint(h, 0x181818));
    lp.push(box(0.14, 0.1, 0.05, 0, 0.9, -0.95, 0xfff2c8), box(0.12, 0.07, 0.05, 0, 0.8, 1.0, 0x8a1010));
    return { body: finish(parts), lights: finish(lp) };
  }
  const f0 = -L / 2;
  let hoodH = 0.85, roofH = 1.45, trunkH = 0.95, wsBase = f0 + L * 0.36, wsTop = f0 + L * 0.5, rwTop = f0 + L * 0.72, rwBase = f0 + L * 0.85, wr = 0.31;
  if (type === 'hatch') { hoodH = 0.8; roofH = 1.5; trunkH = 1.15; wsBase = f0 + L * 0.3; wsTop = f0 + L * 0.46; rwTop = f0 + L * 0.9; rwBase = L / 2 - 0.1; }
  if (type === 'van') { hoodH = 0.95; roofH = 2.15; trunkH = 2.1; wsBase = f0 + L * 0.2; wsTop = f0 + L * 0.3; rwTop = L / 2 - 0.05; rwBase = L / 2 - 0.02; wr = 0.36; }
  if (type === 'minibus') { hoodH = 1.0; roofH = 2.55; trunkH = 2.5; wsBase = f0 + L * 0.12; wsTop = f0 + L * 0.2; rwTop = L / 2 - 0.05; rwBase = L / 2 - 0.02; wr = 0.38; }
  if (type === 'bus') { hoodH = 1.2; roofH = 3.1; trunkH = 3.05; wsBase = f0 + 0.25; wsTop = f0 + 0.45; rwTop = L / 2 - 0.05; rwBase = L / 2 - 0.02; wr = 0.5; }
  const prof: [number, number][] = [
    [f0, 0.28], [f0, hoodH - 0.12], [f0 + 0.2, hoodH], [wsBase, hoodH + 0.02], [wsTop, roofH], [rwTop, roofH],
    [rwBase, trunkH], [L / 2 - 0.15, trunkH], [L / 2, trunkH - 0.12], [L / 2, 0.28],
  ];
  parts.push(extrude(prof, W, 0xffffff));
  const belt = type === 'bus' ? 1.2 : hoodH + 0.14;
  const gl: [number, number][] = [
    [wsBase + (type === 'bus' ? 0.3 : 0.25), belt], [wsTop + 0.06, roofH - 0.1], [rwTop - 0.06, roofH - 0.1], [Math.min(rwBase - 0.1, L / 2 - 0.2), belt],
  ];
  parts.push(extrude(gl, W + 0.04, GLASS));
  const off = 0.015;
  const wn = [0, wsTop - wsBase, -(roofH - hoodH)];
  const nl = Math.hypot(wn[1], wn[2]);
  const ny = (wn[1] / nl) * off, nz = (wn[2] / nl) * off;
  const hw = W / 2 - 0.12;
  parts.push(quad([-hw, hoodH + 0.06 + ny, wsBase + nz], [hw, hoodH + 0.06 + ny, wsBase + nz], [hw, roofH - 0.07 + ny, wsTop + nz], [-hw, roofH - 0.07 + ny, wsTop + nz], GLASS));
  // arka cam
  parts.push(quad([hw, trunkH - 0.15, L / 2 + 0.01], [-hw, trunkH - 0.15, L / 2 + 0.01], [-hw, roofH - 0.12, rwTop + 0.01], [hw, roofH - 0.12, rwTop + 0.01], type === 'sedan' || type === 'taxi' ? GLASS : 0x141b22));
  const wz = L * (type === 'bus' ? 0.34 : 0.3);
  const wx = W / 2 - 0.1;
  parts.push(wheel(wr, 0.24, -wx, -wz), wheel(wr, 0.24, wx, -wz), wheel(wr, 0.24, -wx, wz), wheel(wr, 0.24, wx, wz));
  parts.push(box(W * 0.98, 0.14, 0.12, 0, 0.36, f0 - 0.02, 0x222222), box(W * 0.98, 0.14, 0.12, 0, 0.36, L / 2 + 0.02, 0x222222));
  if (type === 'taxi') parts.push(box(0.55, 0.16, 0.26, 0, roofH + 0.1, 0, 0xfff1a0));
  if (type === 'bus') parts.push(box(W - 0.2, 0.05, L - 0.5, 0, roofH + 0.03, 0, 0xcccccc));
  const lw = W * 0.34;
  lp.push(box(0.32, 0.13, 0.06, -lw, hoodH - 0.2, f0 - 0.01, 0xfff4d0), box(0.32, 0.13, 0.06, lw, hoodH - 0.2, f0 - 0.01, 0xfff4d0));
  lp.push(box(0.34, 0.13, 0.06, -lw, trunkH - 0.22, L / 2 + 0.01, 0x9a1212), box(0.34, 0.13, 0.06, lw, trunkH - 0.22, L / 2 + 0.01, 0x9a1212));
  return { body: finish(parts), lights: finish(lp) };
}
