import * as THREE from 'three';
import { clamp, lerp, smooth } from './constants';

const C = (h: number) => new THREE.Color(h);

export class Atmosphere {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  moon: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  skyMat: THREE.ShaderMaterial;
  skyMesh: THREE.Mesh;
  stars: THREE.Points;
  hills: THREE.Mesh;
  hillMat: THREE.MeshBasicMaterial;
  rain: THREE.LineSegments;
  rainPos: Float32Array;
  rainN: number;
  rainVel = new THREE.Vector3(0, -14, 0);
  fog: THREE.FogExp2;
  night = 0;
  daylight = 1;
  sunDir = new THREE.Vector3(0.3, 0.8, 0.4);
  horizon = new THREE.Color();
  renderer: THREE.WebGLRenderer;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, quality: number) {
    this.scene = scene;
    this.renderer = renderer;
    this.fog = new THREE.FogExp2(0xb8cfe0, 0.0012);
    scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0xcfe3f5, 0x4a4234, 0.9);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d8, 3);
    this.sun.castShadow = true;
    const ss = [1024, 2048, 2048][quality] ?? 2048;
    this.sun.shadow.mapSize.set(ss, ss);
    const sc = this.sun.shadow.camera;
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.06;
    scene.add(this.sun, this.sun.target);
    this.moon = new THREE.DirectionalLight(0x8fa8e8, 0);
    scene.add(this.moon);
    // gökyüzü
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: C(0x4a86c5) }, hor: { value: C(0xbcd3e6) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: C(0xfff0c0) }, sunAmt: { value: 1 },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP;
uniform vec3 top;
uniform vec3 hor;
uniform vec3 sunDir;
uniform vec3 sunCol;
uniform float sunAmt;
void main(){
  float h = clamp(vP.y,0.0,1.0);
  vec3 c = mix(hor, top, pow(h,0.55));
  float s = max(dot(normalize(vP), normalize(sunDir)),0.0);
  c += sunCol * (pow(s,900.0)*3.0 + pow(s,12.0)*0.35) * sunAmt;
  if (vP.y < 0.0) c = hor*0.9;
  gl_FragColor = vec4(c,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 16), this.skyMat);
    this.skyMesh.renderOrder = -10;
    scene.add(this.skyMesh);
    // yıldızlar
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * 6.283;
      const y = Math.abs(u) * 0.9 + 0.08;
      const r = Math.sqrt(1 - y * y);
      sp.set([Math.cos(a) * r * 1400, y * 1400, Math.sin(a) * r * 1400], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    scene.add(this.stars);
    // uzak tepeler
    const hg = new THREE.CylinderGeometry(1100, 1100, 1, 72, 1, true);
    const pos = hg.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        const a = Math.atan2(pos.getZ(i), pos.getX(i));
        const south = Math.max(0, Math.sin(a));
        const hgt = (70 + 60 * Math.sin(a * 5 + 1) + 45 * Math.sin(a * 11) + 30 * Math.sin(a * 23 + 2)) * (1 - south * 0.85);
        pos.setY(i, Math.max(8, hgt));
      } else pos.setY(i, -5);
    }
    hg.computeVertexNormals();
    this.hillMat = new THREE.MeshBasicMaterial({ color: 0x7d8f98, side: THREE.BackSide });
    this.hills = new THREE.Mesh(hg, this.hillMat);
    scene.add(this.hills);
    // yağmur
    this.rainN = [900, 1800, 2800][quality] ?? 1800;
    this.rainPos = new Float32Array(this.rainN * 6);
    for (let i = 0; i < this.rainN; i++) {
      const x = Math.random() * 44 - 22, y = Math.random() * 24, z = Math.random() * 44 - 22;
      this.rainPos.set([x, y, z, x, y + 0.5, z], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc4d0dc, transparent: true, opacity: 0.35, fog: false, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);
    // çevre haritası (yansımalar)
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} ',
      fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y*0.5+0.5; vec3 c = mix(vec3(0.55,0.52,0.48), vec3(0.62,0.74,0.9), smoothstep(0.35,0.8,h)); c += vec3(1.0,0.95,0.85)*pow(max(dot(vP,normalize(vec3(0.4,0.7,0.3))),0.0),30.0)*2.0; gl_FragColor = vec4(c,1.0);} ',
    })));
    scene.environment = pm.fromScene(es, 0.03).texture;
    pm.dispose();
  }

  // saat: 0..24; hava: yağmur/sis/bulut 0..1
  update(dt: number, hour: number, rain: number, fog: number, cloud: number, focus: THREE.Vector3, camPos: THREE.Vector3, camVel: THREE.Vector3, rainOn: boolean) {
    const ang = ((hour - 6) / 12) * Math.PI;
    const el = Math.sin(ang);
    this.sunDir.set(Math.cos(ang) * 0.75, Math.max(el, -0.3), 0.45).normalize();
    const day = smooth(-0.1, 0.22, el);
    const dusk = 1 - smooth(0.05, 0.45, el);
    this.daylight = day;
    this.night = 1 - day;
    const gray = clamp(cloud * 0.8 + rain * 0.4, 0, 1);
    // gökyüzü renkleri
    const top = C(0x050914).lerp(C(0x4a86c5), day);
    const hor = C(0x1b2638).lerp(C(0xbcd3e6), day);
    if (day > 0.02) hor.lerp(C(0xf3a36d), dusk * day * 0.65);
    if (day > 0.02) top.lerp(C(0x3a4a7a), dusk * day * 0.4);
    const gtop = C(0x7d8791).multiplyScalar(0.25 + 0.75 * day);
    const ghor = C(0xa6adb3).multiplyScalar(0.18 + 0.82 * day);
    top.lerp(gtop, gray);
    hor.lerp(ghor, gray);
    this.horizon.copy(hor);
    const u = this.skyMat.uniforms;
    u.top.value.copy(top);
    u.hor.value.copy(hor);
    u.sunDir.value.copy(this.sunDir);
    u.sunAmt.value = (1 - gray) * (el > -0.05 ? 1 : 0);
    u.sunCol.value.copy(C(0xfff0c0).lerp(C(0xff9a50), dusk));
    this.skyMesh.position.copy(camPos);
    this.hills.position.set(camPos.x, 0, camPos.z);
    this.hillMat.color.copy(C(0x070b12).lerp(C(0x7d8f98), day)).lerp(hor, 0.45);
    this.stars.position.copy(camPos);
    (this.stars.material as THREE.PointsMaterial).opacity = clamp(this.night * 1.2 - gray, 0, 1);
    // ışıklar
    this.sun.color.copy(C(0xfff1d8).lerp(C(0xff9a55), dusk));
    this.sun.intensity = 3.4 * smooth(-0.02, 0.3, el) * (1 - gray * 0.72);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 160);
    this.sun.target.position.copy(focus);
    this.moon.position.copy(focus).add(new THREE.Vector3(-60, 120, -40));
    this.moon.intensity = 0.55 * this.night * (1 - gray * 0.6);
    this.hemi.color.copy(hor).lerp(C(0xcfe3f5), 0.4);
    this.hemi.intensity = lerp(0.22, 1.0, day) * (1 - gray * 0.28);
    this.scene.environmentIntensity = lerp(0.1, 0.9, day) * (1 - gray * 0.45);
    this.fog.color.copy(hor);
    this.fog.density = 0.0011 + fog * 0.016 + rain * 0.0035 + gray * 0.0006;
    this.renderer.toneMappingExposure = lerp(1.35, 0.95, day);
    // yağmur
    this.rain.visible = rain > 0.02 || rainOn;
    if (this.rain.visible) {
      const intensity = clamp(rain, 0, 1);
      const n = Math.floor(this.rainN * (0.25 + 0.75 * intensity));
      this.rain.geometry.setDrawRange(0, n * 2);
      const rel = new THREE.Vector3(-camVel.x, -14 - camVel.y, -camVel.z);
      const p = this.rainPos;
      for (let i = 0; i < n; i++) {
        let x = p[i * 6] + rel.x * dt, y = p[i * 6 + 1] + rel.y * dt, z = p[i * 6 + 2] + rel.z * dt;
        if (y < camPos.y - 10) y += 24;
        if (y > camPos.y + 14) y -= 24;
        if (x < camPos.x - 22) x += 44;
        if (x > camPos.x + 22) x -= 44;
        if (z < camPos.z - 22) z += 44;
        if (z > camPos.z + 22) z -= 44;
        p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
        p[i * 6 + 3] = x - rel.x * 0.03; p[i * 6 + 4] = y - rel.y * 0.03; p[i * 6 + 5] = z - rel.z * 0.03;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      (this.rain.material as THREE.LineBasicMaterial).opacity = 0.18 + 0.25 * intensity;
    }
  }
}
