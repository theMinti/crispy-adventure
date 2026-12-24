import * as THREE from 'three';
import { ING } from '../../data/ingredients';
import { clamp, lerp, smooth } from '../../core/rng';
import { env } from '../shared/env';
import { food } from '../food';
import type { FoodMaterial } from '../contracts';
import { lathe, merge, tint } from '../shared/geo';
import { COL, dustMat, foodMat, veilMat } from './mats';
import { piece, type Piece } from './pieces';
import { EGG_COL, eggHome, yolkGeo } from './fresh';
import { S, TAU, pourMat, t, type V2 } from './build';
import type { Prop } from './props';
// Dökme görselleri: akış borusu (sıvı/bal/toz perdesi), tek taneler havuzu, parça fiziği, ince toz, kaşık, kırılan yumurta. Karede tahsis yok.
type Mode = 'powder' | 'stream' | 'spoon' | 'pieces' | 'egg';
/** r: akış yarıçapı; vx: ağızdan yatay hız; g: yerçekimi (bal yavaş); coil: kıvrılma; drip: damlama; veil: perde yoğunluğu; dust: toz; grain: tane çapı; rate: tane/sn; w: ağız genişliği; hh: ağız yüksekliği */
export interface Flow { mode: Mode; r: number; vx: number; vy: number; g: number; coil: number; drip: number; veil: number; dust: number; grain: number; long: number; rate: number; w: number; hh: number; shake: number }
const F0: Flow = { mode: 'powder', r: 0.011, vx: 0.13, vy: 0.22, g: 9.8, coil: 0, drip: 0, veil: 0.95, dust: 0.8, grain: 0.0016, long: 1, rate: 420, w: 0.016, hh: 0.225, shake: 0 };
const SP: Record<string, Partial<Flow>> = {
  flour: { r: 0.017, w: 0.03, dust: 1, shake: 0.35 }, 'flour-bread': { r: 0.017, w: 0.03, dust: 1, shake: 0.35 }, 'flour-cake': { r: 0.016, w: 0.026, dust: 1, shake: 0.35 }, 'almond-flour': { grain: 0.0021, dust: 0.35, veil: 0.7 }, semolina: { grain: 0.0013, dust: 0.25, veil: 0.75, rate: 520 }, cornstarch: { r: 0.013, w: 0.02, dust: 1 }, cocoa: { r: 0.012, dust: 0.8, grain: 0.0019 },
  sugar: { grain: 0.0013, dust: 0.12, veil: 0.75, rate: 560 }, 'sugar-powder': { r: 0.013, w: 0.02, dust: 1 }, 'sugar-brown': { grain: 0.0026, dust: 0.05, veil: 0.6, rate: 380 }, coconut: { grain: 0.0021, long: 2.6, dust: 0.1, veil: 0.25, rate: 380 }, yeast: { r: 0.005, w: 0.006, grain: 0.0014, dust: 0.05, veil: 0.4, hh: 0.17 }, 'baking-powder': { r: 0.005, w: 0.006, dust: 0.45, hh: 0.17 }, 'baking-soda': { r: 0.008, w: 0.01, dust: 0.4, hh: 0.19 },
  salt: { r: 0.007, vx: 0, w: 0.009, grain: 0.0012, veil: 0.42, dust: 0.03, rate: 260, hh: 0.17, shake: 1 }, cinnamon: { r: 0.008, vx: 0, w: 0.011, grain: 0.0012, veil: 0.42, dust: 0.5, rate: 200, hh: 0.17, shake: 1 }, sesame: { r: 0.008, vx: 0, w: 0.013, grain: 0.0021, long: 1.7, veil: 0, dust: 0, rate: 190, hh: 0.17, shake: 1 },
  milk: { r: 0.0062 }, cream: { r: 0.0072, g: 7.5 }, water: { r: 0.0064 }, oil: { r: 0.0034, g: 7, coil: 0.0012 }, coffee: { r: 0.0044 }, 'lemon-juice': { r: 0.0042 }, vanilla: { r: 0.0018, hh: 0.15, vx: 0.05 }, 'food-color': { r: 0.0032, drip: 1, hh: 0.13, vx: 0 }, honey: { r: 0.0058, vx: 0.012, vy: 0.14, g: 1.7, coil: 0.007, hh: 0.2 }, 'egg-white': { r: 0.0085, g: 5, coil: 0.0025 },
};
export function flowOf(id: string): Flow {
  const I = ING[id], p = I?.pour ?? 'powder', mode: Mode = id === 'egg' ? 'egg' : id === 'egg-yolk' ? 'pieces' : p === 'liquid' || id === 'egg-white' || id === 'honey' ? 'stream' : p === 'thick' ? 'spoon' : p === 'block' || p === 'pieces' ? 'pieces' : 'powder';
  const f = { ...F0, mode, ...SP[id] }; if (mode === 'stream') { f.dust = 0; f.rate = 0; } if (mode === 'pieces' && !SP[id]) { f.w = I?.container === 'jar' ? 0.018 : 0.026; f.vx = 0.16; } if (mode === 'spoon') f.hh = 0.175; return f;
}
/** Ağızdan hedefe düşme süresi */
export const fallTime = (f: Flow) => (-f.vy + Math.sqrt(f.vy * f.vy + 2 * f.g * f.hh)) / f.g;
const RN = 40, RS = 12, NG = 640, ND = 44, NP = 56, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color(), Z0 = new THREE.Matrix4().makeScale(0, 0, 0), rnd = Math.random;
/** Damla/topak: altı dolgun, üstü kuyruk */
const blobGeo = () => { const p: V2[] = [[0, -0.0125], [0.006, -0.0116], [0.0108, -0.0078], [0.0128, -0.0015], [0.0112, 0.005], [0.0068, 0.0102], [0.003, 0.0158], [0.0012, 0.023], [0, 0.0255]]; const g = lathe(p, 20); g.deleteAttribute('uv'); return g; };
/** Yarım kabuk: kırık kenarlı, iç yüzü beyaz; simetri ekseni +y, açık yanı -y */
const shellGeo = (flip: number) => { const side = (k: number, inn: boolean) => { const n = 26, p: number[] = [], ix: number[] = []; for (let j = 0; j <= 9; j++) for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, th = lerp(Math.PI / 2, Math.PI, j / 9), y0 = -Math.cos(th) * 0.0285, r = Math.sin(th) * 0.0215 * (1 - 5.6 * y0 * flip) * k, jag = j === 0 ? 0.0032 * Math.sin((i % n) * 2.4 * flip) + 0.0014 * Math.sin((i % n) * 5.1) : 0; p.push(Math.sin(a) * r, y0 * k + jag, Math.cos(a) * r); if (i < n && j < 9) { const A = j * (n + 1) + i, B = A + n + 1; if (inn) ix.push(A, B, A + 1, B, B + 1, A + 1); else ix.push(A, A + 1, B, B, A + 1, B + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return tint(g, inn ? '#fffdf6' : '#ffffff'); }; return merge([side(1, false), side(0.965, true)]); };
export class Pourer {
  group = new THREE.Group(); private id = ''; private f: Flow = F0; private on = false; private clock = 0; private acc = 0; private acc2 = 0; private sp = new THREE.Vector3(); private tg = new THREE.Vector3(); private uDust = { value: new THREE.Color() };
  private geo = new THREE.BufferGeometry(); private stream: THREE.Mesh; private pos = new Float32Array((RN + 1) * (RS + 1) * 3); private nrm = new Float32Array((RN + 1) * (RS + 1) * 3); private uv = new Float32Array((RN + 1) * (RS + 1) * 2); private veil = veilMat(env.uTime); private head = 0; private tail = 0; private live = false;
  private gMat = new THREE.MeshStandardMaterial({ roughness: 0.85 }); private grains: THREE.InstancedMesh; private gP = new Float32Array(NG * 3); private gV = new Float32Array(NG * 3); private gS = new Float32Array(NG); private gL = new Float32Array(NG); private gi = 0; private gLive = 0;
  private dust: THREE.InstancedMesh; private dP = new Float32Array(ND * 3); private dV = new Float32Array(ND * 3); private dA = new Float32Array(ND * 4).fill(9); private dD: THREE.InstancedBufferAttribute; private di = 0; private dLive = false;
  private pcs: THREE.InstancedMesh; private pc: Piece | null = null; private pP = new Float32Array(NP * 3); private pV = new Float32Array(NP * 3); private pR = new Float32Array(NP * 4); private pQ = new Float32Array(NP * 4); private pS = new Float32Array(NP).fill(-1); private pi = 0; private pLive = 0;
  private blob: THREE.Mesh; private white: FoodMaterial; private yolk: THREE.Mesh; private spoon: THREE.Mesh; private half: THREE.Mesh[]; private shell: FoodMaterial; private cyc = -1; private eggN = 0; private prop: Prop | null = null; private from = new THREE.Vector3(); private yolkPiece: Piece;
  constructor() {
    const ix: number[] = []; for (let j = 0; j < RN; j++) for (let i = 0; i < RS; i++) { const a = j * (RS + 1) + i, b = a + RS + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage)); this.geo.setIndex(ix); this.stream = new THREE.Mesh(this.geo, this.veil);
    const gg = new THREE.IcosahedronGeometry(0.5, 0); this.grains = new THREE.InstancedMesh(gg, this.gMat, NG);
    const dg = new THREE.PlaneGeometry(1, 1); this.dD = new THREE.InstancedBufferAttribute(new Float32Array(ND * 3), 3); dg.setAttribute('aD', this.dD); this.dust = new THREE.InstancedMesh(dg, dustMat(env.uTime, this.uDust), ND); this.dust.renderOrder = 5;
    this.pcs = new THREE.InstancedMesh(piece('hazelnut').geo, piece('hazelnut').mat, NP); for (let i = 0; i < NP; i++) { this.pcs.setMatrixAt(i, Z0); this.pcs.setColorAt(i, _c.setRGB(1, 1, 1)); }
    this.yolkPiece = { geo: yolkGeo(), mat: foodMat('egg-yolk', { gloss: 0.9 }), r: 0.012, bounce: 0.06, every: 0.42, vary: 0.03 };
    this.white = foodMat('egg-white', { gloss: 1 }); this.blob = new THREE.Mesh(blobGeo(), this.white); this.yolk = new THREE.Mesh(yolkGeo(), this.yolkPiece.mat); this.shell = food('egg-shell', { color: '#ffffff', vertexColors: true }); this.half = [1, -1].map(s => new THREE.Mesh(shellGeo(s), this.shell));
    // kaşık: ağız merkezde, sap +x/+y'ye
    const bowl = lathe([[0, -0.007], [0.008, -0.0062], [0.0148, -0.002], [0.0165, 0.002], [0.0158, 0.0022], [0.014, -0.001], [0.0076, -0.005], [0, -0.0058]], 24).scale(1.35, 1, 1), stem = new THREE.CapsuleGeometry(0.0026, 0.13, 4, 8).scale(1, 1, 1.7).translate(0, 0.076, 0).rotateZ(-1.02).translate(0.016, 0.0015, 0); this.spoon = S(t(bowl, COL.brass, 0.22, 1), t(stem, COL.brass, 0.22, 1));
    for (const o of [this.stream, this.grains, this.dust, this.pcs, this.blob, this.yolk, this.spoon, ...this.half]) { o.frustumCulled = false; o.visible = false; o.castShadow = o !== this.dust && o !== this.stream; this.group.add(o); }
  }
  start(id: string, f: Flow, prop: Prop, target: THREE.Vector3) {
    if (id !== this.id) { this.live = false; this.gL.fill(0); this.pS.fill(-1); this.dA.fill(9); this.cyc = -1; this.showActors(false); } this.id = id; this.f = f; this.prop = prop; this.on = true; this.tg.copy(target); this.acc = 0; this.acc2 = 9; const col = ING[id]?.color ?? '#ffffff';
    this.gMat.color.set(col); this.gMat.roughness = f.mode === 'stream' ? 0.12 : 0.85; this.uDust.value.set(col).lerp(_c.set('#ffffff'), 0.25); this.veil.color.set(col); this.veil.opacity = f.veil;
    if (f.mode === 'stream') { this.stream.material = pourMat(id); this.stream.renderOrder = 1; this.stream.castShadow = true; } else { this.stream.material = this.veil; this.stream.renderOrder = 4; this.stream.castShadow = false; }
    if (f.mode === 'pieces') { this.pc = id === 'egg-yolk' ? this.yolkPiece : piece(id); this.pcs.geometry = this.pc.geo; this.pcs.material = this.pc.mat; } if (f.mode === 'spoon') this.blob.material = pourMat(id); if (f.mode === 'egg') this.blob.material = this.white;
  }
  /** Yeni başlangıçta akışın başı ağızdan çıkar */
  stop() { this.on = false; }
  clear() { this.on = false; this.live = false; this.gL.fill(0); this.pS.fill(-1); this.dA.fill(9); this.cyc = -1; this.showActors(false); this.restoreEggs(); }
  /** open: kap tam eğildi, akabilir; mouth: ağzın dünya konumu */
  update(dt: number, open: boolean, mouth: THREE.Vector3) {
    const f = this.f, flow = this.on && open; this.clock += dt; if (open) this.sp.copy(mouth);
    const hasStream = f.mode === 'stream' || (f.mode === 'powder' && f.veil > 0), T = fallTime(f);
    if (flow && hasStream && (!this.live || this.tail > 0)) { this.live = true; this.head = 0; this.tail = 0; }
    if (this.live) { this.head += dt; if (!flow) this.tail += dt; if (this.tail >= T) this.live = false; } this.stream.visible = this.live; if (this.live) this.tube(f, Math.min(this.head, T), this.tail, T);
    if (flow && f.mode === 'powder') { this.acc += dt * f.rate; while (this.acc > 1) { this.acc--; this.grain(this.sp.x + (rnd() - 0.5) * 0.008, this.sp.y, this.sp.z + (rnd() + rnd() - 1) * f.w, f.vx * (0.6 + rnd() * 0.8) + (rnd() - 0.5) * 0.05, -f.vy * (0.6 + rnd() * 0.7), (rnd() - 0.5) * 0.07, f.grain * (0.6 + rnd() * rnd() * 1.6), 1); } }
    if (flow && f.dust > 0 && this.head > T) { this.acc2 += dt * (4 + 16 * f.dust); while (this.acc2 > 1) { this.acc2 = Math.min(3, this.acc2 - 1); this.puff(this.tg.x, this.tg.y + 0.006, this.tg.z, 0.03 + f.r, 0.3 * f.dust); } }
    if (this.live && f.mode === 'stream' && this.head > T && this.tail < T * 0.5 && f.g > 4) { this.acc2 += dt * 46; while (this.acc2 > 1) { this.acc2 = Math.min(3, this.acc2 - 1); const a = rnd() * TAU, v = 0.08 + rnd() * 0.16; this.grain(this.tg.x + Math.cos(a) * f.r, this.tg.y + 0.002, this.tg.z + Math.sin(a) * f.r, Math.cos(a) * v, 0.25 + rnd() * 0.42, Math.sin(a) * v, f.r * (0.2 + rnd() * 0.4), 0.9); } }
    this.stepGrains(dt); this.stepDust(dt);
    if (flow && f.mode === 'pieces' && this.pc) { this.acc += dt; const ev = this.pc.every; while (this.acc > 0) { this.acc -= ev * (0.6 + rnd() * 0.8); this.spawn(); } } this.stepPieces(dt);
    if (f.mode === 'egg') this.egg(dt); else if (f.mode === 'spoon') this.spooning(dt, open, mouth);
  }
  private tube(f: Flow, head: number, tail: number, T: number) {
    const P = this.pos, N = this.nrm, U = this.uv, c = this.clock, powder = f.mode === 'powder'; let o = 0, q = 0;
    for (let j = 0; j <= RN; j++) {
      const k = j / RN, tt = lerp(tail, Math.max(head, tail + 1e-4), k), l = tt / T, vy = f.vy + f.g * tt; let rx: number, rz: number; const cx0 = this.sp.x + f.vx * tt, cy = Math.max(this.tg.y, this.sp.y - f.vy * tt - (f.g * tt * tt) / 2);
      if (powder) { rx = f.r * (0.55 + 1.1 * l); rz = f.w * (0.85 + 0.45 * l) + f.r * 0.4 * l; } else { const phase = tt * 62 - c * 34; let r = f.r * Math.pow(f.vy / vy, 0.42) * (1 + 0.07 * Math.sin(phase) + 0.05 * Math.sin(phase * 0.43 + 1)); if (f.drip) r *= 0.12 + 1.05 * Math.pow(Math.max(0, Math.sin(tt * 30 - c * 9)), 3); r *= 1 + 1.1 * Math.pow(Math.max(0, (l - 0.9) / 0.1), 2); if (j === 0 && tail > 0) r *= 0.05; if (head < T && k > 0.94) r *= 1.5 * Math.sqrt(Math.max(0, (1 - k) / 0.06)); const flat = 0.45 * Math.max(0, 1 - l * 3.2); rx = r * (1 - flat * 0.6); rz = r * (1 + flat * 1.8); }
      const wb = f.coil * l * l * l, ca = c * (f.g < 3 ? 11 : 15) - l * 5, cx = cx0 + Math.cos(ca) * wb + (powder ? 0.0016 * Math.sin(tt * 40 - c * 21) * l : 0.0009 * Math.sin(tt * 38 - c * 13) * l), cz = this.sp.z + Math.sin(ca) * wb + (powder ? 0 : 0.0009 * Math.cos(tt * 33 - c * 11) * l);
      for (let i = 0; i <= RS; i++) { const a = (i / RS) * TAU, C = Math.cos(a), s = Math.sin(a); P[o] = cx + C * rx; P[o + 1] = cy; P[o + 2] = cz + s * rz; const nl = 1 / Math.hypot(C / rx, s / rz); N[o] = (C / rx) * nl; N[o + 1] = 0.04; N[o + 2] = (s / rz) * nl; U[q] = i / RS; U[q + 1] = tt; o += 3; q += 2; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = this.geo.attributes.uv.needsUpdate = true;
  }
  private grain(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life: number) { const i = this.gi, j = i * 3; this.gi = (i + 1) % NG; this.gP[j] = x; this.gP[j + 1] = y; this.gP[j + 2] = z; this.gV[j] = vx; this.gV[j + 1] = vy; this.gV[j + 2] = vz; this.gS[i] = s; this.gL[i] = life; }
  private stepGrains(dt: number) {
    const A = this.grains.instanceMatrix.array as Float32Array, P = this.gP, V = this.gV, L = this.gL, g = this.f.g < 3 ? 9.8 : this.f.g, lg = this.f.long; let n = 0;
    for (let i = 0; i < NG; i++) { if (L[i] <= 0) continue; const j = i * 3; L[i] -= dt; V[j + 1] -= g * dt; P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; if (P[j + 1] < this.tg.y && V[j + 1] < 0) { if (this.f.mode === 'powder' && L[i] > 0.3 && rnd() < 0.35) { V[j + 1] = 0.12 + rnd() * 0.3; V[j] = (rnd() - 0.5) * 0.3; V[j + 2] = (rnd() - 0.5) * 0.3; L[i] = 0.2; P[j + 1] = this.tg.y; } else { L[i] = 0; continue; } } const s = this.gS[i], o = n * 16, st = 1 + Math.min(1.6, Math.abs(V[j + 1]) * 0.55), tw = lg > 1 ? Math.sin(i * 7 + this.clock * 14) : 0, w = lg > 1 ? Math.cos(i * 7 + this.clock * 14) : 1; A.fill(0, o, o + 16); if (lg > 1) { A[o] = w * s * lg; A[o + 1] = tw * s * lg; A[o + 4] = -tw * s * 0.6; A[o + 5] = w * s * 0.6; A[o + 10] = s * 0.9; } else { A[o] = s; A[o + 5] = s * st; A[o + 10] = s; } A[o + 12] = P[j]; A[o + 13] = P[j + 1]; A[o + 14] = P[j + 2]; A[o + 15] = 1; n++; }
    this.grains.count = n; this.grains.visible = n > 0; if (n || this.gLive) this.grains.instanceMatrix.needsUpdate = true; this.gLive = n;
  }
  private puff(x: number, y: number, z: number, r: number, al: number) { const i = this.di, j = i * 3, k = i * 4, a = rnd() * TAU, q = Math.sqrt(rnd()) * r; this.di = (i + 1) % ND; this.dP[j] = x + Math.cos(a) * q; this.dP[j + 1] = y + rnd() * 0.01; this.dP[j + 2] = z + Math.sin(a) * q; this.dV[j] = Math.cos(a) * (0.03 + rnd() * 0.04); this.dV[j + 1] = 0.03 + rnd() * 0.05; this.dV[j + 2] = Math.sin(a) * (0.03 + rnd() * 0.04); this.dA[k] = 0; this.dA[k + 1] = 0.9 + rnd() * 0.9; this.dA[k + 2] = rnd(); this.dA[k + 3] = al * (0.6 + rnd() * 0.5); }
  private stepDust(dt: number) {
    const D = this.dD.array as Float32Array; let any = false; for (let i = 0; i < ND; i++) { const k = i * 4, j = i * 3, a = this.dA[k] / this.dA[k + 1]; if (a >= 1) { D[j + 2] = 0; continue; } any = true; this.dA[k] += dt; const dr = Math.exp(-1.6 * dt); this.dV[j] *= dr; this.dV[j + 1] *= dr; this.dV[j + 2] *= dr; for (let q = 0; q < 3; q++) this.dP[j + q] += this.dV[j + q] * dt; const s = 0.035 + 0.085 * Math.sqrt(a); this.dust.setMatrixAt(i, _m.makeScale(s, s, s).setPosition(this.dP[j], this.dP[j + 1] + s * 0.18, this.dP[j + 2])); D[j] = a; D[j + 1] = this.dA[k + 2]; D[j + 2] = this.dA[k + 3] * smooth(0, 0.12, a) * (1 - smooth(0.35, 1, a)); }
    this.dust.visible = any; if (any || this.dLive) { this.dust.instanceMatrix.needsUpdate = true; this.dD.needsUpdate = true; } this.dLive = any;
  }
  private spawn() {
    const i = this.pi, j = i * 3, k = i * 4, p = this.pc!, f = this.f; this.pi = (i + 1) % NP; this.pP[j] = this.sp.x + (rnd() - 0.3) * 0.008; this.pP[j + 1] = this.sp.y + (rnd() - 0.3) * p.r; this.pP[j + 2] = this.sp.z + (rnd() + rnd() - 1) * f.w; this.pV[j] = f.vx * (0.5 + rnd()); this.pV[j + 1] = -0.05 - rnd() * 0.2; this.pV[j + 2] = (rnd() - 0.5) * 0.12;
    _q.setFromEuler(_e.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)); if (this.id === 'egg-yolk') _q.identity(); _q.toArray(this.pQ, k); _v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); this.pR[k] = _v.x; this.pR[k + 1] = _v.y; this.pR[k + 2] = _v.z; this.pR[k + 3] = this.id === 'egg-yolk' ? 0 : 4 + rnd() * 9; this.pS[i] = 0; const c = 1 - p.vary * rnd(); this.pcs.setColorAt(i, _c.setRGB(c, c * (1 - p.vary * 0.15), c * (1 - p.vary * 0.25))); this.pcs.instanceColor!.needsUpdate = true;
  }
  private stepPieces(dt: number) {
    const p = this.pc; if (!p) return; const P = this.pP, V = this.pV, yk = this.id === 'egg-yolk'; let n = 0;
    for (let i = 0; i < NP; i++) {
      if (this.pS[i] < 0) { this.pcs.setMatrixAt(i, Z0); continue; } n++; const j = i * 3, k = i * 4, fl = this.tg.y + p.r * 0.75; V[j + 1] -= 9.8 * dt; for (let q = 0; q < 3; q++) P[j + q] += V[j + q] * dt; let sink = 0;
      if (P[j + 1] < fl) { P[j + 1] = fl; if (V[j + 1] < -0.25) { V[j + 1] *= -p.bounce * (0.7 + rnd() * 0.6); V[j] = V[j] * 0.6 + (rnd() - 0.5) * 0.35 * p.bounce * 3; V[j + 2] = V[j + 2] * 0.6 + (rnd() - 0.5) * 0.35 * p.bounce * 3; this.pR[k + 3] *= 0.6; } else { V[j + 1] = 0; const d = Math.exp(-9 * dt); V[j] *= d; V[j + 2] *= d; this.pR[k + 3] *= d; this.pS[i] += dt; } }
      const dx = P[j] - this.tg.x, dz = P[j + 2] - this.tg.z, R = Math.hypot(dx, dz); if (R > 0.062 && P[j + 1] < this.tg.y + 0.05) { P[j] = this.tg.x + (dx / R) * 0.062; P[j + 2] = this.tg.z + (dz / R) * 0.062; V[j] *= -0.35; V[j + 2] *= -0.35; }
      sink = smooth(0.35, 0.85, this.pS[i]); if (sink >= 1) { this.pS[i] = -1; this.pcs.setMatrixAt(i, Z0); continue; } _q.fromArray(this.pQ, k); if (this.pR[k + 3] > 0.05) { _q2.setFromAxisAngle(_v.set(this.pR[k], this.pR[k + 1], this.pR[k + 2]), this.pR[k + 3] * dt); _q.premultiply(_q2).toArray(this.pQ, k); }
      const s = 1 - 0.6 * sink, sq = yk ? (this.pS[i] > 0 ? 0.62 : 1 + 0.18 * Math.sin(this.clock * 26 + i)) : 1; _m.compose(_v.set(P[j], P[j + 1] - sink * p.r * 1.8, P[j + 2]), _q, _s.set((s * (yk ? 1.6 - 0.6 * sq : 1)), s * sq, s * (yk ? 1.6 - 0.6 * sq : 1))); this.pcs.setMatrixAt(i, _m);
    }
    this.pcs.visible = n > 0; if (n || this.pLive) this.pcs.instanceMatrix.needsUpdate = true; this.pLive = n;
  }
  private showActors(v: boolean) { this.blob.visible = this.yolk.visible = this.spoon.visible = this.half[0].visible = this.half[1].visible = v; }
  private spooning(dt: number, open: boolean, mouth: THREE.Vector3) {
    const D = 1.3; if (this.cyc < 0) { if (!(this.on && open)) { this.spoon.visible = this.blob.visible = false; return; } this.cyc = 0; } this.cyc += dt / D; if (this.cyc >= 1) this.cyc = this.on ? this.cyc - 1 : -1; if (this.cyc < 0) { this.spoon.visible = this.blob.visible = false; return; }
    // 0-.26 kaba dal, .26-.52 hedefe taşı, .52-.78 eğ ve bırak, .78-1 dön
    const c = this.cyc, go = smooth(0.24, 0.52, c) * (1 - smooth(0.78, 1, c)), dip = Math.sin(Math.PI * clamp(c / 0.24)), tip = smooth(0.52, 0.64, c) * (1 - smooth(0.76, 0.9, c)), hy = 0.165; _w.copy(mouth); _w.x -= 0.034; _w.y += 0.034 - dip * 0.036; _v.copy(this.tg); _v.y += hy; _v.x += 0.004; _v.lerpVectors(_w, _v, go); _v.y += Math.sin(Math.PI * go) * 0.012; if (tip > 0.9) _v.y += 0.0015 * Math.sin(this.clock * 60);
    this.spoon.visible = true; this.spoon.position.copy(_v); this.spoon.rotation.set(tip * 1.75, 0.35, 0.06, 'YXZ'); const full = c > 0.15 && c < 0.78, fall = clamp((c - 0.6) / 0.17); this.blob.visible = full; if (!full) return; const gr = smooth(0.15, 0.24, c);
    if (fall <= 0) { this.blob.position.set(_v.x, _v.y + 0.0045, _v.z); this.blob.scale.set(1.25 * gr, 0.62 * gr, 0.95 * gr); } else { const st = fall < 0.45 ? smooth(0, 0.45, fall) : 1, drop = fall < 0.45 ? st * 0.016 : 0.016 + (hy - 0.022) * ((fall - 0.45) / 0.55) ** 2; const hit = smooth(0.93, 1, fall), sy = lerp(0.62 + st * 0.95, 0.42, hit), sx = lerp(1.2 - st * 0.22, 1.5, hit); this.blob.position.set(_v.x, _v.y - drop + 0.002, _v.z + 0.009 * st); this.blob.scale.set(sx, sy, sx); }
  }
  private restoreEggs() { const e = this.prop?.eggs; if (!e) return; for (let i = 0; i < 6; i++) e.setMatrixAt(i, eggHome(i, _m)); e.instanceMatrix.needsUpdate = true; this.eggN = 0; }
  private egg(dt: number) {
    const D = 1.35, pr = this.prop; if (!pr?.eggs) return; if (this.cyc < 0) { if (!this.on) { if (this.eggN) this.restoreEggs(); return; } this.cyc = 0; this.pickEgg(pr); } const was = this.cyc; this.cyc += dt / D; if (!this.on && was < 0.34) { this.cyc = -1; this.showActors(false); this.restoreEggs(); return; }
    if (this.cyc >= 1) { if (!this.on) { this.cyc = -1; this.showActors(false); this.restoreEggs(); return; } this.cyc -= 1; this.pickEgg(pr); }
    // 0-.34 viyolden kâseye, .34-.44 iki tık, .44-.58 kabuk açılır, .5-.72 ak+sarı düşer, .72-1 kabuklar çekilir
    const c = this.cyc, hh = 0.17, k = smooth(0, 0.34, c), hx = this.tg.x, hy = this.tg.y + hh, hz = this.tg.z, op = smooth(0.44, 0.6, c), away = smooth(0.7, 1, c), tap = c > 0.34 && c < 0.44 ? Math.sin(((c - 0.34) / 0.1) * TAU * 2) : 0; _v.set(lerp(this.from.x, hx, k), lerp(this.from.y, hy, smooth(0, 0.24, c)) + 0.03 * Math.sin(Math.PI * k) - 0.006 * Math.abs(tap), lerp(this.from.z, hz, k));
    for (let s = 0; s < 2; s++) { const h = this.half[s], sg = s ? 1 : -1; h.visible = away < 0.98; h.position.set(_v.x + sg * (op * 0.021 + away * 0.07), _v.y + op * 0.008 + away * 0.03, _v.z - away * 0.02); h.rotation.set(0, 0, sg * (-Math.PI / 2 + op * 1.15 + away * 0.3) + 0.12 * tap); h.scale.setScalar((1 - away * 0.75) * lerp(0.98, 1, k)); }
    const f = clamp((c - 0.49) / 0.2), y = _v.y - 0.004 - f * f * (hh - 0.012), vis = c > 0.47 && c < 0.8, hit = smooth(0.94, 1, f), sk = 1 - smooth(0.72, 0.8, c), wob = 0.08 * Math.sin(this.clock * 40); this.yolk.visible = this.blob.visible = vis; if (vis) { this.yolk.position.set(hx, y + 0.002 - (1 - sk) * 0.01, hz); this.yolk.scale.set(1 + hit * 0.12 - wob * 0.4, lerp(0.95 + wob, 0.6, hit) * Math.max(0.2, sk), 1 + hit * 0.12); this.blob.position.set(hx, y + 0.002 - hit * 0.006, hz); this.blob.scale.set(lerp(1.5, 2.9, hit), lerp(1.35 + f * 1.3, 0.5, hit) * Math.max(0.15, sk), lerp(1.5, 2.9, hit)); }
  }
  private pickEgg(pr: Prop) { if (this.eggN >= 6) this.restoreEggs(); const i = [4, 3, 5, 1, 0, 2][this.eggN++]; eggHome(i, _m); this.from.setFromMatrixPosition(_m).applyMatrix4(pr.root.matrixWorld); pr.eggs!.setMatrixAt(i, eggHome(i, _m, 0)); pr.eggs!.instanceMatrix.needsUpdate = true; this.shell.food.set({ color: EGG_COL[i] }); }
}
