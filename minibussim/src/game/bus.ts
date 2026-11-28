import * as THREE from 'three';
import { mkCanvas, toTex, paintTexture, plateTexture, fabricTexture, floorTexture, signTexture } from './textures';
import { buildFigure, Figure } from './people';

export interface SeatDef { id: number; x: number; z: number; row: 'ön sıra' | 'orta sıra' | 'arka sıra'; window: boolean }
export const SEATS: SeatDef[] = [];
const leftZ = [-0.5, 0.25, 1.0, 1.75, 2.5];
leftZ.forEach((z) => {
  SEATS.push({ id: SEATS.length, x: -0.72, z, row: z < 0.5 ? 'ön sıra' : z < 1.4 ? 'orta sıra' : 'arka sıra', window: true });
  SEATS.push({ id: SEATS.length, x: -0.28, z, row: z < 0.5 ? 'ön sıra' : z < 1.4 ? 'orta sıra' : 'arka sıra', window: false });
});
[0.35, 1.1, 1.85, 2.6].forEach((z) => SEATS.push({ id: SEATS.length, x: 0.62, z, row: z < 0.5 ? 'ön sıra' : z < 1.4 ? 'orta sıra' : 'arka sıra', window: true }));
SEATS.push({ id: SEATS.length, x: 0.5, z: -1.55, row: 'ön sıra', window: true });
export const SEAT_TOP = 1.05;
export const DRIVER_EYE = new THREE.Vector3(-0.5, 1.68, -1.45);
export const DOOR_IN = new THREE.Vector3(0.6, 0.6, -0.65);
export const DOOR_OUT = new THREE.Vector3(2.3, 0.0, -0.65);

export interface BusModel {
  root: THREE.Group;
  body: THREE.Group;
  door: THREE.Group;
  wheelSpin: THREE.Group[];
  frontPivots: THREE.Group[];
  steeringSpin: THREE.Group;
  handbrake: THREE.Group;
  wipers: THREE.Group[];
  driver: Figure;
  mirrorRT: THREE.WebGLRenderTarget;
  mirrorMesh: THREE.Mesh;
  mirrorCam: THREE.PerspectiveCamera;
  cluster: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
  gps: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
  radio: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture };
  clickables: THREE.Object3D[];
  setLit(action: string, on: boolean): void;
  setPaint(damage: number, dirt: number): void;
  mats: { head: THREE.MeshStandardMaterial; fog: THREE.MeshStandardMaterial; brake: THREE.MeshStandardMaterial; indL: THREE.MeshStandardMaterial; indR: THREE.MeshStandardMaterial; reverse: THREE.MeshStandardMaterial; cabin: THREE.MeshStandardMaterial; stopLamp: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial };
  spots: THREE.SpotLight[];
  cabinLight: THREE.PointLight;
  setSeatCover(c: number): void;
  hideForMirror(h: boolean): void;
}

export function buildBus(): BusModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const wheelsG = new THREE.Group();
  root.add(wheelsG);

  const paintCanvas = mkCanvas(512, 512);
  paintTexture(paintCanvas, 20, 0.05);
  const paintTex = toTex(paintCanvas);
  const paint = new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.42, metalness: 0.45 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0x1b4e8a, roughness: 0.4, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9cbccb, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false });
  const black = new THREE.MeshStandardMaterial({ color: 0x151618, roughness: 0.7, metalness: 0.2 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x2c2e31, roughness: 0.6, metalness: 0.1 });
  const lightPlastic = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.8 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd3d6, roughness: 0.25, metalness: 0.9 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 });
  const fabricTx = toTex(fabricTexture(), 1, 1);
  const fabric = new THREE.MeshStandardMaterial({ map: fabricTx, roughness: 0.95 });
  const ftx = toTex(floorTexture(), 3, 12);
  const floorMat = new THREE.MeshStandardMaterial({ map: ftx, roughness: 0.9 });
  const ceiling = new THREE.MeshStandardMaterial({ color: 0xcfc8b6, roughness: 0.9 });
  const emissiveMat = (c: number, k = 0.0) => new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: k, roughness: 0.4 });
  const mats = {
    head: emissiveMat(0xfff2cc, 0.3),
    fog: emissiveMat(0xfff2cc, 0.0),
    brake: emissiveMat(0xff1010, 0.15),
    indL: emissiveMat(0xff9a00, 0),
    indR: emissiveMat(0xff9a00, 0),
    reverse: emissiveMat(0xffffff, 0),
    cabin: emissiveMat(0xfff0d0, 0),
    stopLamp: emissiveMat(0xff2020, 0),
    glass,
  };
  const clickables: THREE.Object3D[] = [];
  const litMats = new Map<string, THREE.MeshStandardMaterial>();

  const bx = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent: THREE.Object3D = body, cast = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // --- Gövde ---
  bx(1.9, 0.3, 5.9, 0, 0.42, 0, black);
  bx(1.9, 0.06, 5.8, 0, 0.56, 0.1, floorMat);
  bx(0.06, 0.8, 6.4, -0.97, 0.9, 0, paint);
  bx(0.06, 0.8, 1.9, 0.97, 0.9, -2.25, paint);
  bx(0.06, 0.8, 3.15, 0.97, 0.9, 1.625, paint);
  bx(2.0, 0.8, 0.06, 0, 0.9, 3.17, paint);
  bx(2.0, 0.72, 0.8, 0, 0.84, -2.8, paint); // kaput
  bx(2.0, 0.12, 0.7, 0, 1.23, -2.85, paint);
  bx(1.95, 0.06, 5.4, 0, 2.43, 0.5, paint); // tavan
  bx(1.95, 0.18, 0.3, 0, 2.4, -2.12, paint);
  bx(0.5, 0.1, 0.5, 0, 2.52, 1.0, lightPlastic);
  // mavi şerit
  bx(0.02, 0.16, 6.3, -1.0, 1.12, 0, stripe);
  bx(0.02, 0.16, 1.9, 1.0, 1.12, -2.25, stripe);
  bx(0.02, 0.16, 3.15, 1.0, 1.12, 1.625, stripe);
  // tamponlar
  bx(2.06, 0.22, 0.18, 0, 0.5, -3.3, plastic);
  bx(2.06, 0.22, 0.18, 0, 0.5, 3.26, plastic);
  bx(0.9, 0.28, 0.04, 0, 0.82, -3.22, black);
  // camlar ve direkler
  bx(0.02, 1.0, 4.9, -0.99, 1.83, 0.55, glass, body, false);
  bx(0.02, 1.0, 1.1, 0.99, 1.83, -1.85, glass, body, false);
  bx(0.02, 1.0, 3.0, 0.99, 1.83, 1.5, glass, body, false);
  bx(1.9, 1.0, 0.02, 0, 1.83, 3.19, glass, body, false);
  for (const z of [-1.35, -0.2, 1.4, 2.6]) {
    bx(0.07, 1.05, 0.1, -1.0, 1.83, z, paint);
  }
  for (const z of [-1.3, -0.02, 1.4, 2.6, 3.17]) bx(0.07, 1.05, 0.1, 1.0, 1.83, z, paint);
  bx(1.95, 0.06, 0.1, 0, 1.31, 3.17, paint);
  // ön cam
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.24, 0.02), glass);
  ws.position.set(0, 1.78, -2.33);
  ws.rotation.x = 0.373;
  body.add(ws);
  for (const sx of [-0.96, 0.96]) {
    const p = bx(0.09, 1.28, 0.09, sx, 1.78, -2.33, paint);
    p.rotation.x = 0.373;
  }
  // sürücü kapısı çizgisi ve kolları
  bx(0.01, 0.75, 0.01, -1.005, 0.9, -1.38, black);
  bx(0.03, 0.04, 0.16, -1.02, 1.12, -1.55, chrome);
  bx(0.03, 0.04, 0.16, 1.02, 1.12, 0.2, chrome);
  // ışıklar
  for (const sx of [-0.72, 0.72]) {
    bx(0.32, 0.16, 0.06, sx, 0.88, -3.2, mats.head);
    bx(0.14, 0.1, 0.06, sx * 0.9, 0.62, -3.35, mats.fog);
    bx(0.12, 0.3, 0.06, sx * 1.27, 1.0, 3.2, mats.brake);
    bx(0.12, 0.12, 0.06, sx * 1.27, 0.78, 3.2, sx < 0 ? mats.indL : mats.indR);
    bx(0.16, 0.08, 0.06, sx * 0.62, 0.6, 3.22, mats.reverse);
    bx(0.12, 0.1, 0.06, sx * 1.27, 0.7, -3.2, sx < 0 ? mats.indL : mats.indR);
  }
  bx(0.04, 0.1, 0.2, -1.01, 0.82, -2.4, mats.indL);
  bx(0.04, 0.1, 0.2, 1.01, 0.82, -2.4, mats.indR);
  // plakalar
  const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshStandardMaterial({ map: plateTexture('00 MB 012'), roughness: 0.4 }));
  plateF.position.set(0, 0.5, -3.4);
  plateF.rotation.y = Math.PI;
  body.add(plateF);
  const plateR = plateF.clone();
  plateR.position.set(0, 0.65, 3.275);
  plateR.rotation.y = 0;
  body.add(plateR);
  // hedef tabelası (LED)
  const destCv = mkCanvas(512, 72);
  {
    const x = destCv.getContext('2d')!;
    x.fillStyle = '#0a0805';
    x.fillRect(0, 0, 512, 72);
    x.fillStyle = '#ffb02a';
    x.font = 'bold 40px "Courier New", monospace';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('12 MERKEZ-ÜNİVERSİTE-OTOGAR', 256, 38);
    x.font = 'bold 40px "Segoe UI", Arial';
  }
  const destTex = toTex(destCv);
  const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.21), new THREE.MeshStandardMaterial({ map: destTex, emissive: 0xffffff, emissiveMap: destTex, emissiveIntensity: 0.8, roughness: 0.5 }));
  dest.position.set(0, 2.4, -2.225);
  dest.rotation.y = Math.PI;
  dest.rotation.x = 0.05;
  body.add(dest);
  const sideT = signTexture({ lines: ['HAT 12'], bg: '#1b4e8a', fg: '#ffffff', w: 256, h: 80, border: '#fff' });
  const sideP = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.16), new THREE.MeshStandardMaterial({ map: sideT, roughness: 0.5 }));
  sideP.position.set(1.011, 1.55, 1.0);
  sideP.rotation.y = Math.PI / 2;
  body.add(sideP);
  const sideP2 = sideP.clone();
  sideP2.position.set(-1.011, 1.55, 1.0);
  sideP2.rotation.y = -Math.PI / 2;
  body.add(sideP2);
  // dikiz aynaları (dış)
  for (const sx of [-1, 1]) {
    bx(0.4, 0.02, 0.02, sx * 1.2, 1.55, -2.2, black);
    bx(0.05, 0.28, 0.2, sx * 1.42, 1.55, -2.2, plastic);
    bx(0.01, 0.24, 0.17, sx * 1.39, 1.55, -2.2, chrome);
  }

  // --- Kapı ---
  const door = new THREE.Group();
  door.position.set(1.0, 0, -0.65);
  body.add(door);
  bx(0.06, 0.8, 1.2, 0, 0.9, 0, paint, door);
  bx(0.02, 1.0, 1.1, 0.0, 1.83, 0, glass, door, false);
  bx(0.07, 1.05, 0.06, 0, 1.83, -0.58, paint, door);
  bx(0.07, 1.05, 0.06, 0, 1.83, 0.58, paint, door);
  bx(0.07, 0.06, 1.2, 0, 2.33, 0, paint, door);
  bx(0.07, 0.06, 1.2, 0, 1.31, 0, paint, door);
  bx(0.03, 0.04, 0.16, 0.03, 1.12, 0.38, chrome, door);
  bx(0.02, 0.16, 1.2, 0.01, 1.12, 0, stripe, door);
  bx(0.5, 0.1, 1.2, -0.3, 0.48, 0, black); // basamak
  // --- İç mekân ---
  bx(1.9, 0.03, 5.6, 0, 2.34, 0.4, ceiling, body, false);
  bx(0.04, 0.78, 5.5, -0.93, 0.95, 0.35, lightPlastic, body, false);
  bx(0.04, 0.78, 1.7, 0.93, 0.95, -2.25, lightPlastic, body, false);
  bx(0.04, 0.78, 3.0, 0.93, 0.95, 1.6, lightPlastic, body, false);
  for (const z of [-0.6, 1.2, 2.5]) bx(0.5, 0.025, 0.12, 0, 2.31, z, mats.cabin, body, false);
  // koltuklar
  const seatMeshes: THREE.Mesh[] = [];
  SEATS.forEach((s) => {
    const front = s.z < -1;
    const w = front ? 0.5 : 0.42;
    const cushion = bx(w, 0.1, 0.46, s.x, 1.0, s.z, fabric, body, false);
    const back = bx(w, 0.64, 0.1, s.x, 1.34, s.z + 0.25, fabric, body, false);
    const head = bx(0.3, 0.16, 0.08, s.x, 1.76, s.z + 0.25, fabric, body, false);
    bx(0.1, 0.4, 0.36, s.x, 0.78, s.z + 0.05, black, body, false);
    seatMeshes.push(cushion, back, head);
  });
  // sürücü koltuğu
  bx(0.52, 0.1, 0.5, -0.5, 1.0, -1.55, fabric, body, false);
  bx(0.52, 0.68, 0.1, -0.5, 1.36, -1.28, fabric, body, false);
  bx(0.3, 0.18, 0.08, -0.5, 1.8, -1.28, fabric, body, false);
  bx(0.12, 0.4, 0.4, -0.5, 0.78, -1.55, black, body, false);
  // orta konsol
  bx(0.34, 0.4, 0.9, 0.0, 0.75, -1.85, plastic);
  // kasa
  const cashBox = bx(0.32, 0.1, 0.24, 0.0, 1.0, -2.0, new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.6, metalness: 0.3 }));
  cashBox.userData.action = 'cash';
  clickables.push(cashBox);
  const cashLid = bx(0.3, 0.02, 0.22, 0.0, 1.06, -2.0, chrome);
  cashLid.userData.action = 'cash';
  clickables.push(cashLid);
  const kasaTx = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshBasicMaterial({ map: signTexture({ lines: ['KASA'], bg: '#2d6a3a', fg: '#fff', w: 256, h: 64 }) }));
  kasaTx.rotation.x = -Math.PI / 2;
  kasaTx.position.set(0, 1.073, -1.96);
  body.add(kasaTx);
  // el freni
  const handbrake = new THREE.Group();
  handbrake.position.set(-0.2, 0.9, -1.4);
  const hbMesh = bx(0.04, 0.3, 0.05, 0, 0.15, 0, black, handbrake);
  bx(0.06, 0.05, 0.08, 0, 0.3, 0, plastic, handbrake);
  void hbMesh;
  body.add(handbrake);
  // vites
  const gear = bx(0.035, 0.24, 0.035, -0.18, 1.1, -2.05, black);
  bx(0.06, 0.07, 0.06, -0.18, 1.23, -2.05, plastic);
  void gear;
  // gösterge paneli
  bx(1.9, 0.46, 0.55, 0, 0.97, -2.35, plastic);
  bx(1.9, 0.04, 0.5, 0, 1.2, -2.38, black);
  bx(1.9, 0.5, 0.06, 0, 1.45, -2.6, black, body, false);
  // gösterge kümesi (dinamik tuval)
  const cluster = { canvas: mkCanvas(512, 256), tex: null as unknown as THREE.CanvasTexture };
  cluster.tex = toTex(cluster.canvas);
  const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.19), new THREE.MeshBasicMaterial({ map: cluster.tex, toneMapped: false }));
  cl.position.set(-0.5, 1.27, -2.2);
  cl.rotation.x = -0.5;
  body.add(cl);
  bx(0.42, 0.04, 0.2, -0.5, 1.24, -2.28, black);
  // GPS
  const gps = { canvas: mkCanvas(512, 320), tex: null as unknown as THREE.CanvasTexture };
  gps.tex = toTex(gps.canvas);
  gps.tex.anisotropy = 4;
  const gpsM = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.1875), new THREE.MeshBasicMaterial({ map: gps.tex, toneMapped: false }));
  gpsM.position.set(0.02, 1.3, -2.28);
  gpsM.rotation.x = -0.35;
  gpsM.userData.action = 'gps';
  clickables.push(gpsM);
  body.add(gpsM);
  const gpsB = bx(0.33, 0.22, 0.04, 0.02, 1.295, -2.3, black);
  gpsB.rotation.x = -0.35;
  // radyo
  const radio = { canvas: mkCanvas(256, 64), tex: null as unknown as THREE.CanvasTexture };
  radio.tex = toTex(radio.canvas);
  const radioM = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshBasicMaterial({ map: radio.tex, toneMapped: false }));
  radioM.position.set(0.02, 1.07, -2.075);
  radioM.rotation.x = -0.25;
  radioM.userData.action = 'radio';
  clickables.push(radioM);
  body.add(radioM);
  bx(0.24, 0.09, 0.04, 0.02, 1.07, -2.08, black);
  // düğmeler
  const btnDefs: [string, string][] = [['door', 'KAPI'], ['hazard', 'FLAŞÖR'], ['lights', 'FAR'], ['wipers', 'SİLECEK'], ['engine', 'MOTOR'], ['ac', 'KLİMA'], ['cam', 'KAMERA']];
  btnDefs.forEach(([act, label], i) => {
    const x = -0.19 + i * 0.07;
    const m = new THREE.MeshStandardMaterial({ color: 0x3a3b3d, emissive: 0x30ff60, emissiveIntensity: 0, roughness: 0.5 });
    litMats.set(act, m);
    const b = bx(0.06, 0.03, 0.045, x, 1.215, -2.1, m, body, false);
    b.userData.action = act;
    clickables.push(b);
    const lt = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.02), new THREE.MeshBasicMaterial({ map: signTexture({ lines: [label], bg: '#111', fg: '#ddd', w: 160, h: 50, sizes: [30] }) }));
    lt.rotation.x = -Math.PI / 2 + 0.2;
    lt.position.set(x, 1.226, -2.158);
    body.add(lt);
  });
  // direksiyon
  const wheelTilt = new THREE.Group();
  wheelTilt.position.set(-0.5, 1.08, -1.9);
  wheelTilt.rotation.x = -0.95;
  body.add(wheelTilt);
  const steeringSpin = new THREE.Group();
  wheelTilt.add(steeringSpin);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 8, 28), black);
  steeringSpin.add(rim);
  for (let k = 0; k < 3; k++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.02, 0.02), black);
    sp.position.set(Math.cos(k * 2.1 + Math.PI / 2) * 0.095, Math.sin(k * 2.1 + Math.PI / 2) * 0.095, 0);
    sp.rotation.z = k * 2.1 + Math.PI / 2;
    steeringSpin.add(sp);
  }
  steeringSpin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.04, 12).rotateX(Math.PI / 2), plastic));
  const col = bx(0.07, 0.07, 0.35, -0.5, 1.08, -2.12, black);
  col.rotation.x = 0.1;
  bx(0.02, 0.02, 0.1, -0.69, 1.18, -2.0, black).rotation.z = 0.2;
  // iç dikiz aynası
  const mirrorRT = new THREE.WebGLRenderTarget(512, 160);
  const mt = mirrorRT.texture;
  mt.wrapS = THREE.RepeatWrapping;
  mt.repeat.x = -1;
  mt.offset.x = 1;
  const mirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.125), new THREE.MeshBasicMaterial({ map: mt }));
  mirrorMesh.position.set(-0.1, 1.92, -2.04);
  mirrorMesh.rotation.y = 0;
  body.add(mirrorMesh);
  bx(0.43, 0.15, 0.03, -0.1, 1.92, -2.065, black);
  bx(0.03, 0.46, 0.03, -0.1, 2.17, -2.1, black);
  const mirrorCam = new THREE.PerspectiveCamera(58, 512 / 160, 0.1, 300);
  mirrorCam.position.set(-0.1, 1.85, -1.95);
  mirrorCam.rotation.y = Math.PI;
  body.add(mirrorCam);
  // durak talebi lambası ve ikazlar
  const stopT = signTexture({ lines: ['DURAK İSTENDİ'], bg: '#160404', fg: '#ff4040', w: 512, h: 96, border: '#ff4040' });
  const stopS = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.09), new THREE.MeshStandardMaterial({ map: stopT, emissive: 0xff2020, emissiveMap: stopT, emissiveIntensity: 0, roughness: 0.6 }));
  stopS.position.set(0.5, 2.27, -2.0);
  stopS.rotation.y = 0;
  body.add(stopS);
  mats.stopLamp = stopS.material as THREE.MeshStandardMaterial;
  const notice = (txt: string, x: number, y: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.13), new THREE.MeshStandardMaterial({ map: signTexture({ lines: [txt], bg: '#f2f0e6', fg: '#222', w: 512, h: 150, border: '#c22', sizes: [34] }), roughness: 0.6 }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    body.add(m);
  };
  notice('Ayakta yolcu taşımak yasaktır', 0, 1.9, 3.14, Math.PI);
  notice('Emniyet kemerinizi takınız', 0.9, 1.75, -1.55, -Math.PI / 2);
  notice('Sigara içilmez', -0.9, 1.75, 2.3, Math.PI / 2);
  notice('Kapıya yaslanmayınız', 0.91, 1.0, -0.65, -Math.PI / 2);
  // tutamaklar
  const rod = (x: number, y: number, z: number, l: number, vertical: boolean) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, l, 8), chrome);
    m.position.set(x, y, z);
    if (!vertical) m.rotation.x = Math.PI / 2;
    body.add(m);
    return m;
  };
  rod(0.17, 2.2, 0.8, 3.6, false);
  rod(0.7, 1.45, -1.3, 1.7, true);
  rod(0.7, 2.2, -1.3, 0.2, true);
  for (const z of [0.25, 1.75]) rod(-0.5, 1.5, z - 0.38, 1.7, true);
  const stopBtn = bx(0.07, 0.07, 0.05, 0.7, 1.6, -1.26, new THREE.MeshStandardMaterial({ color: 0xc02020, roughness: 0.5 }));
  void stopBtn;
  // iç ışık
  const cabinLight = new THREE.PointLight(0xffe6bd, 0, 5, 1.6);
  cabinLight.position.set(0, 2.1, 0.6);
  body.add(cabinLight);
  // farlar
  const spots: THREE.SpotLight[] = [];
  for (const sx of [-0.7, 0.7]) {
    const sp = new THREE.SpotLight(0xfff0d0, 0, 70, 0.5, 0.5, 1.2);
    sp.position.set(sx, 0.9, -3.2);
    sp.target.position.set(sx * 0.6, 0.2, -30);
    body.add(sp, sp.target);
    spots.push(sp);
  }
  // sileceklikler
  const wipers: THREE.Group[] = [];
  for (const px of [-0.45, 0.35]) {
    const base = new THREE.Group();
    base.position.set(px + 0.3, 1.28, -2.52);
    base.rotation.x = 0.373;
    body.add(base);
    const pivot = new THREE.Group();
    pivot.position.z = -0.025;
    base.add(pivot);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.015, 0.012), black);
    arm.position.x = -0.3;
    pivot.add(arm);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.014), rubber);
    blade.position.x = -0.38;
    blade.position.y = 0.0;
    pivot.add(blade);
    wipers.push(pivot);
  }
  // --- Tekerlekler ---
  const wheelSpin: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];
  const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 20).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.27, 12).rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.4, metalness: 0.8 });
  [[-1, -2.0], [1, -2.0], [-1, 1.9], [1, 1.9]].forEach(([sx, z], i) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.93, 0.38, z);
    wheelsG.add(pivot);
    const spin = new THREE.Group();
    pivot.add(spin);
    const tire = new THREE.Mesh(tireGeo, rubber);
    tire.castShadow = true;
    spin.add(tire);
    spin.add(new THREE.Mesh(rimGeo, rimMat));
    for (let k = 0; k < 5; k++) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.05), black);
      lug.position.set(sx * 0.14, Math.cos((k / 5) * 6.283) * 0.16, Math.sin((k / 5) * 6.283) * 0.16);
      spin.add(lug);
    }
    wheelSpin.push(spin);
    if (i < 2) frontPivots.push(pivot);
    // çamurluk kemeri
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.95), black);
    arch.position.set(0, 0.5, 0);
    pivot.add(arch);
  });
  // sürücü
  const driver = buildFigure({ skin: 0xc79b78, shirt: 0x40576f, pants: 0x2b2b30, hair: 0x2a1c14, scale: 1.0, female: false, bag: false });
  driver.group.position.set(-0.5, SEAT_TOP - 0.9, -1.45);
  body.add(driver.group);
  driver.torso.rotation.x = 0.0;

  const hideList: THREE.Object3D[] = [driver.group, mirrorMesh];
  const bus: BusModel = {
    root, body, door, wheelSpin, frontPivots, steeringSpin, handbrake, wipers, driver, mirrorRT, mirrorMesh, mirrorCam,
    cluster, gps, radio, clickables, mats, spots, cabinLight,
    setLit(action, on) {
      const m = litMats.get(action);
      if (m) m.emissiveIntensity = on ? 1.4 : 0;
    },
    setPaint(damage, dirt) {
      paintTexture(paintCanvas, damage, dirt);
      paintTex.needsUpdate = true;
      glass.opacity = 0.22 + dirt * 0.25;
      paint.color.setScalar(1 - dirt * 0.3);
    },
    setSeatCover(c) {
      fabric.color.setHex(c);
    },
    hideForMirror(h) {
      hideList.forEach((o) => (o.visible = !h));
    },
  };
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).receiveShadow = true;
  });
  void seatMeshes;
  return bus;
}
