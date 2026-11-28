import * as THREE from 'three';
import { CarType, makeCarGeos } from './cars';

const dummy = new THREE.Object3D();
dummy.rotation.order = 'YXZ';
export function mat4(x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(rx, ry, rz);
  dummy.scale.set(sx, sy, sz);
  dummy.updateMatrix();
  return dummy.matrix.clone();
}
export function makeInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], colors?: number[], shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  mats.forEach((mm, i) => m.setMatrixAt(i, mm));
  if (colors) {
    const c = new THREE.Color();
    colors.forEach((cc, i) => { c.setHex(cc); m.setColorAt(i, c); });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  m.count = mats.length;
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

export const carBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.45, side: THREE.DoubleSide });
export const carLightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const geoCache = new Map<CarType, { body: THREE.BufferGeometry; lights: THREE.BufferGeometry }>();
export function carGeos(t: CarType) {
  if (!geoCache.has(t)) geoCache.set(t, makeCarGeos(t));
  return geoCache.get(t)!;
}
export interface CarInst { body: THREE.InstancedMesh; lights: THREE.InstancedMesh }
export function makeCarInstancer(type: CarType, capacity: number): CarInst {
  const g = carGeos(type);
  const body = new THREE.InstancedMesh(g.body, carBodyMat, capacity);
  const lights = new THREE.InstancedMesh(g.lights, carLightMat, capacity);
  for (const m of [body, lights]) {
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  body.castShadow = true;
  body.receiveShadow = true;
  const c = new THREE.Color(0xffffff);
  for (let i = 0; i < capacity; i++) body.setColorAt(i, c);
  return { body, lights };
}
export const CAR_COLORS = [0xe9e9e6, 0xd9dadb, 0xa9adb2, 0x4a4d52, 0x1d1f22, 0x7b1d22, 0x23405f, 0xb8a98a, 0xd9d4c3, 0x3b5a46, 0x8f2a1c];
