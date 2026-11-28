import * as THREE from 'three';

export interface FigSpec {
  skin: number;
  shirt: number;
  pants: number;
  hair: number;
  scale: number;
  female: boolean;
  bag: boolean;
  scarf?: boolean;
  elder?: boolean;
}
export interface Figure {
  group: THREE.Group;
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  head: THREE.Group;
  spec: FigSpec;
  phase: number;
}
const bx = new THREE.BoxGeometry(1, 1, 1);
const sph = new THREE.SphereGeometry(1, 14, 10);
const cap = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
const eyeM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
const mat = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });

function part(geo: THREE.BufferGeometry, m: THREE.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

export function buildFigure(spec: FigSpec): Figure {
  const g = new THREE.Group();
  const skin = mat(spec.skin, 0.7);
  const shirt = mat(spec.shirt);
  const pants = mat(spec.pants);
  const hair = mat(spec.hair, 0.6);
  const shoe = mat(0x1a1a1a, 0.5);
  const wid = spec.female ? 0.36 : 0.42;
  const mkLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.1, 0.9, 0);
    hip.add(part(bx, pants, 0.15, 0.45, 0.16, 0, -0.225, 0));
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    knee.add(part(bx, pants, 0.125, 0.45, 0.14, 0, -0.225, 0));
    knee.add(part(bx, shoe, 0.13, 0.07, 0.28, 0, -0.46, -0.05));
    hip.add(knee);
    g.add(hip);
    return { hip, knee };
  };
  const L = mkLeg(-1);
  const R = mkLeg(1);
  const torso = new THREE.Group();
  torso.position.y = 0.9;
  torso.add(part(bx, shirt, wid, 0.6, 0.22, 0, 0.3, 0));
  const head = new THREE.Group();
  head.position.set(0, 0.74, 0);
  head.add(part(sph, skin, 0.105, 0.125, 0.11, 0, 0, 0));
  head.add(part(bx, skin, 0.05, 0.08, 0.05, 0, -0.1, 0));
  head.add(part(bx, eyeM, 0.018, 0.018, 0.01, -0.04, 0.02, -0.105));
  head.add(part(bx, eyeM, 0.018, 0.018, 0.01, 0.04, 0.02, -0.105));
  const hc = part(cap, hair, 0.115, 0.135, 0.12, 0, 0.015, 0.012);
  head.add(hc);
  if (spec.female && !spec.scarf) head.add(part(bx, hair, 0.2, 0.22, 0.07, 0, -0.04, 0.09));
  if (spec.scarf) {
    head.add(part(sph, mat(0x7a4a6a, 0.9), 0.125, 0.14, 0.125, 0, 0.0, 0.015));
    head.add(part(bx, skin, 0.13, 0.12, 0.02, 0, 0.0, -0.11));
    head.add(part(bx, eyeM, 0.018, 0.018, 0.01, -0.04, 0.02, -0.12));
    head.add(part(bx, eyeM, 0.018, 0.018, 0.01, 0.04, 0.02, -0.12));
  }
  torso.add(head);
  const mkArm = (sx: number) => {
    const a = new THREE.Group();
    a.position.set(sx * (wid / 2 + 0.05), 0.54, 0);
    a.add(part(bx, shirt, 0.09, 0.3, 0.1, 0, -0.15, 0));
    const fore = part(bx, skin, 0.08, 0.28, 0.09, 0, -0.44, 0);
    a.add(fore);
    torso.add(a);
    return a;
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);
  if (spec.bag) {
    const bag = part(bx, mat(0x8a3b2a, 0.9), 0.22, 0.28, 0.12, 0, -0.62, -0.02);
    armR.add(bag);
    armR.add(part(bx, mat(0x222222), 0.02, 0.2, 0.02, 0, -0.5, -0.02));
  }
  g.add(torso);
  g.scale.setScalar(spec.scale);
  return { group: g, torso, armL, armR, hipL: L.hip, hipR: R.hip, kneeL: L.knee, kneeR: R.knee, head, spec, phase: Math.random() * 6 };
}

export type Pose = 'stand' | 'walk' | 'sit' | 'wave' | 'brace' | 'drive';
export function setPose(f: Figure, pose: Pose, t: number, lean = 0, side = 0) {
  const ph = t * 6.2 + f.phase;
  f.torso.rotation.set(-lean, 0, side);
  f.head.rotation.set(0, 0, 0);
  f.armL.rotation.set(0, 0, 0.05);
  f.armR.rotation.set(0, 0, -0.05);
  f.hipL.rotation.set(0, 0, 0);
  f.hipR.rotation.set(0, 0, 0);
  f.kneeL.rotation.set(0, 0, 0);
  f.kneeR.rotation.set(0, 0, 0);
  switch (pose) {
    case 'stand': {
      const b = Math.sin(t * 1.5 + f.phase) * 0.015;
      f.torso.rotation.x += b;
      f.head.rotation.y = Math.sin(t * 0.5 + f.phase) * 0.3;
      break;
    }
    case 'walk': {
      const s = Math.sin(ph);
      f.hipL.rotation.x = s * 0.6;
      f.hipR.rotation.x = -s * 0.6;
      f.kneeL.rotation.x = -Math.max(0, Math.sin(ph + 1.3)) * 0.9;
      f.kneeR.rotation.x = -Math.max(0, Math.sin(ph + 1.3 + Math.PI)) * 0.9;
      f.armL.rotation.x = -s * 0.5;
      f.armR.rotation.x = f.spec.bag ? 0.1 : s * 0.5;
      f.torso.rotation.y = s * 0.08;
      break;
    }
    case 'sit': {
      f.hipL.rotation.x = 1.5;
      f.hipR.rotation.x = 1.5;
      f.kneeL.rotation.x = -1.5;
      f.kneeR.rotation.x = -1.5;
      f.armL.rotation.x = 0.7;
      f.armR.rotation.x = f.spec.bag ? 0.2 : 0.7;
      f.head.rotation.y = Math.sin(t * 0.4 + f.phase) * 0.35;
      break;
    }
    case 'drive': {
      f.hipL.rotation.x = 1.4;
      f.hipR.rotation.x = 1.4;
      f.kneeL.rotation.x = -1.2;
      f.kneeR.rotation.x = -1.2;
      f.armL.rotation.set(1.25, 0, 0.25);
      f.armR.rotation.set(1.25, 0, -0.25);
      break;
    }
    case 'wave': {
      f.armR.rotation.set(Math.PI * 0.92, 0, -0.35 + Math.sin(t * 7 + f.phase) * 0.3);
      break;
    }
    case 'brace': {
      f.hipL.rotation.x = 1.5;
      f.hipR.rotation.x = 1.5;
      f.kneeL.rotation.x = -1.5;
      f.kneeR.rotation.x = -1.5;
      f.armL.rotation.x = 1.45;
      f.armR.rotation.x = 1.45;
      f.torso.rotation.x = -0.18 - lean;
      break;
    }
  }
}
export function disposeFigure(f: Figure) {
  f.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material && m.material !== eyeM) (m.material as THREE.Material).dispose();
  });
}
