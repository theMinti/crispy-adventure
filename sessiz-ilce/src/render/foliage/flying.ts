// Düşen/savrulan yapraklar ve kesimde sıçrayan yonga-yaprak havuzu. Hareket tümüyle köşe gölgelendiricisinde; bu proje için yazıldı.
import * as THREE from 'three';
import { env } from '../shared/env';
import { plantMaterial } from './material';
import { leafQuad } from './plants';

const ROT = /* glsl */`mat3 siRot(vec3 a, float t){ a = normalize(a); float s = sin(t), c = cos(t), k = 1. - c; return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }`;
const wrap = (mat: THREE.Material, g: THREE.InstancedBufferGeometry) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; return m; };
const inst = (n: number, names: string[]) => { const q = leafQuad(), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setDrawRange(0, 6); for (const k in q.attributes) g.setAttribute(k, q.attributes[k]); for (const k of names) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g; };

/** aOrg: x, z, yükseklik (<0: yerde sürüklenen, odak çevresinde sarılı), taç yarıçapı. aRnd: 4 rastgele. aInst: tohum, renk, boy, palet */
export class DriftLeaves {
  readonly mesh: THREE.Mesh; readonly org: THREE.InstancedBufferAttribute; readonly rnd: THREE.InstancedBufferAttribute; readonly ins: THREE.InstancedBufferAttribute; private g: THREE.InstancedBufferGeometry; readonly uFocus = { value: new THREE.Vector4(0, 0, 60, 0) };
  constructor(public max: number) {
    this.g = inst(max, ['aOrg', 'aRnd', 'aInst']); this.org = this.g.attributes.aOrg as any; this.rnd = this.g.attributes.aRnd as any; this.ins = this.g.attributes.aInst as any; for (let i = 0; i < max * 4; i++) (this.rnd.array as Float32Array)[i] = Math.random();
    const mat = plantMaterial('free', { vertPars: `attribute vec4 aOrg, aRnd; uniform vec4 uFocus;\n${ROT}`, vertMain: /* glsl */`
vLeaf.x = aInst.w; vLeaf.z = .92; vI.z = 0.;
{ vec2 wd = normalize(uWind.xy + 1e-4); float st = uWind.z; vec3 P; float k = 1., tum;
  if (aOrg.z < 0.) { // yerde savrulan
    float W = uFocus.z, g = smoothstep(.42, .72, textureLod(uNoise, (aRnd.xy * W - wd * uTime * 3.) * .011, 0.).r) * st;
    vec2 q = aRnd.xy * W + wd * uTime * (.25 + 2.6 * st) * (.4 + aRnd.z) + vec2(-wd.y, wd.x) * sin(uTime * .8 + aRnd.w * 6.28) * .9;
    q = uFocus.xy + mod(q - uFocus.xy + W * .5, W) - W * .5; float hop = abs(sin(uTime * (1.5 + aRnd.w * 2.) + aRnd.z * 6.28));
    P = vec3(q.x, .035 + hop * hop * (.12 + 1.1 * g * aRnd.w), q.y); vec2 e = abs(q - uFocus.xy) / (W * .5); k = 1. - smoothstep(.85, 1., max(e.x, e.y)); tum = uTime * (2. + 5. * g) * (aRnd.w - .3) + aRnd.x * 6.28;
  } else { // taçtan kopan
    float v = .75 + .7 * aRnd.w, H = aOrg.z * (.55 + .45 * aRnd.y), tf = H / v, T = tf + 5. + 6. * aRnd.z, tt = uTime + aRnd.x * T * 7., t = mod(tt, T), cy = floor(tt / T), a = 6.2832 * fract(aRnd.y * 7.13 + cy * .618), r = aOrg.w * sqrt(fract(aRnd.z * 5.7 + cy * .381));
    float fl = min(t, tf), sw = 1. - smoothstep(tf - .4, tf + .3, t); P.xz = aOrg.xy + vec2(cos(a), sin(a)) * r + wd * st * 1.9 * fl + vec2(sin(t * 2.1 + a), cos(t * 1.7 + a * 2.)) * .38 * sw + wd * st * .35 * max(t - tf, 0.);
    P.y = max(.035, H - v * fl + sin(t * 3.3 + a) * .12 * sw); k = smoothstep(0., .5, t) * (1. - smoothstep(T - 1.2, T, t)); tum = fl * (2.2 + 2.5 * aRnd.w) + a; }
  float lie = 1. - smoothstep(.05, .35, P.y); mat3 R = siRot(mix(vec3(aRnd.x - .5, .2, aRnd.y - .5), vec3(.02, 1., .02), lie), tum);
  transformed = P + R * position * (.105 + .07 * aRnd.z) * aInst.z * k; }` });
    const base = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.uniforms.uFocus = this.uFocus; }; this.mesh = wrap(mat, this.g);
  }
  commit(n: number): void { this.g.instanceCount = n; this.org.needsUpdate = this.ins.needsUpdate = true; }
  dispose(): void { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** Yonga (0) ve kopan yaprak (1) patlaması; halka tampon. */
export class Burst {
  readonly mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private head = 0; private until = -1; private A: THREE.InstancedBufferAttribute[]; private readonly N = 192;
  constructor() {
    this.g = inst(this.N, ['aOrg', 'aVel', 'aInst']); this.A = ['aOrg', 'aVel', 'aInst'].map(k => this.g.attributes[k] as THREE.InstancedBufferAttribute); for (let i = 0; i < this.N; i++) (this.A[0].array as Float32Array)[i * 4 + 3] = -99; this.g.instanceCount = this.N;
    this.mesh = wrap(plantMaterial('free', { vertPars: `attribute vec4 aOrg, aVel;\n${ROT}`, vertMain: /* glsl */`
vLeaf.x = aInst.w; vLeaf.z = 1.; vI.z = 0.; if (aVel.w < .5) vColor.rgb *= vec3(.8, .58, .34); // yonga: taze odun
{ float t = uTime - aOrg.w, leaf = step(.5, aVel.w), life = mix(3.5, 7., leaf); vec3 P; float g = mix(9.8, 1.1, leaf), dr = mix(.4, 2.2, leaf); float e = (1. - exp(-dr * t)) / dr;
  P = aOrg.xyz + aVel.xyz * e; P.y -= mix(.5 * g * t * t, g * (t - e), leaf); if (leaf > .5) { P.xz += uWind.xy * uWind.z * 1.4 * t + vec2(sin(t * 3. + aInst.x * 9.), cos(t * 2.4 + aInst.x * 7.)) * .2; }
  float land = step(P.y, .03); P.y = max(P.y, .03 + aInst.x * .02); float k = (t < 0. || t > life) ? 0. : 1. - smoothstep(life - .8, life, t);
  mat3 R = siRot(mix(vec3(aInst.x - .5, .3, .4), vec3(.03, 1., .02), land), mix(t * mix(17., 4., leaf), aInst.x * 6.28, land)); transformed = P + R * (position * mix(vec3(1., 1., .5), vec3(1.), leaf)) * aInst.z * k; }` }), this.g); this.mesh.visible = false;
  }
  emit(n: number, kind: 0 | 1, x: number, y: number, z: number, spread: number, dir: number, cone: number, sp: number, up: number, size: number, id: number, hue: number): void {
    const t = env.uTime.value, [o, v, q] = this.A.map(a => a.array as Float32Array); for (let i = 0; i < n; i++) { const k = this.head * 4, a = dir + (Math.random() - .5) * cone, s = sp * (.4 + Math.random()), sx = Math.random() * 6.28, sr = Math.sqrt(Math.random()) * spread; this.head = (this.head + 1) % this.N; o[k] = x + Math.cos(sx) * sr; o[k + 1] = y + (Math.random() - .5) * spread * .8; o[k + 2] = z + Math.sin(sx) * sr; o[k + 3] = t; v[k] = Math.cos(a) * s; v[k + 1] = up * (.4 + Math.random()); v[k + 2] = Math.sin(a) * s; v[k + 3] = kind; q[k] = Math.random(); q[k + 1] = hue + Math.random() * .3 - .15; q[k + 2] = size * (.6 + Math.random() * .8); q[k + 3] = id; }
    for (const a of this.A) a.needsUpdate = true; this.until = t + 7; this.mesh.visible = true;
  }
  update(): void { if (this.mesh.visible && env.uTime.value > this.until) this.mesh.visible = false; }
  dispose(): void { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
