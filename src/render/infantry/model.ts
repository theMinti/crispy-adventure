// 24 görünümün prosedürel modeli. Geometri bağlama pozunda kurulur; her köşe en çok iki kemiğe bağlı (dirsek/diz/bel yumuşak, donanım katı).
import * as THREE from 'three';
import type { FactionId, Role } from '../../core/types';
import { FACTION } from '../../core/defs';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { B, HIP_Z, SHO_Z } from './rig';
import { MORTAR, Tool, WSPEC } from './pose';

// aSkin = (kemik0, kemik1, ağırlık1, maske). maske = grup*16 + k; shader eşleşmeyen parçayı yok eder.
export const M = { head: (k: number) => 16 + k, tool: (k: number) => 32 + k, body: (k: number) => 48 + k, vet: (k: number) => 64 + k, hideBit: (i: number) => 80 + i, showBit: (i: number) => 96 + i };
const BIT = { mag: 0, mortar: 1, shovel: 2, rocket: 3, goggles: 4, bipod: 5 };
// aMat.w boya sınıfı: .2 ten, .4 üst giysi, .5 üst+kamuflaj, .6 pantolon, .7 pantolon+kamuflaj
const SKIN = 0.2, TOP = 0.4, TOPC = 0.5, PANT = 0.6, PANTC = 0.7;
type Ring = [y: number, x: number, z: number, rx: number, rz: number, b0: number, b1?: number, w?: number];

let hs = 7; const rnd = () => { hs = (Math.imul(hs, 1664525) + 1013904223) >>> 0; return hs / 4294967296; };

class Sb {
  g = new GeoBuilder(); skin: number[] = []; b = 0; m = 0;
  on(b: number, m = 0): this { this.b = b; this.m = m; return this; }
  private tag(): this { for (let i = this.skin.length / 4; i < this.g.vertexCount; i++) this.skin.push(this.b, 0, 0, this.m); return this; }
  box(w: number, h: number, d: number, x: number, y: number, z: number, o?: PrimOpts): this { this.g.box(w, h, d, x, y, z, o); return this.tag(); }
  cyl(rt: number, rb: number, h: number, s: number, x: number, y: number, z: number, o?: PrimOpts & { open?: boolean }): this { this.g.cyl(rt, rb, h, s, x, y, z, o); return this.tag(); }
  /** X boyunca silindir: x0→x1 */
  xcyl(r0: number, r1: number, x0: number, x1: number, y: number, z: number, s = 6, o: PrimOpts = {}): this { this.g.cyl(r1, r0, x1 - x0, s, (x0 + x1) / 2, y, z, { ...o, rz: -Math.PI / 2 }); return this.tag(); }
  ball(r: number, x: number, y: number, z: number, o?: PrimOpts, det = 1): this { this.g.ball(r, det, x, y, z, o); return this.tag(); }
  beam(a: [number, number, number], b: [number, number, number], r: number, s = 4, o?: PrimOpts): this { this.g.beam(a, b, r, s, o); return this.tag(); }
  extrude(p: [number, number][], d: number, x: number, y: number, z: number, o?: PrimOpts): this { this.g.extrude(p, d, x, y, z, o); return this.tag(); }
  /** Halka halka gövde: süper-elips kesit, iki kemik ağırlıklı, düz gölgeli. sq>2 → köşeli kesit. */
  loft(R: Ring[], seg: number, o: PrimOpts & { sq?: number; capA?: boolean; capB?: boolean; jit?: number; tw?: number }): this {
    const n = R.length, pts: number[][][] = [], e = 2 / (o.sq ?? 2.3), j = o.jit ?? 0.03;
    for (let i = 0; i < n; i++) { const r = R[i], row: number[][] = []; for (let k = 0; k < seg; k++) { const a = (k + 0.5 + (o.tw ?? 0) * i) / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = 1 + (rnd() - 0.5) * 2 * j; row.push([r[1] + Math.sign(c) * Math.pow(Math.abs(c), e) * r[3] * f, r[0] + (i > 0 && i < n - 1 ? (rnd() - 0.5) * j * 0.12 : 0), r[2] + Math.sign(s) * Math.pow(Math.abs(s), e) * r[4] * f]); } pts.push(row); }
    const pos: number[] = [], sk: number[] = []; const v = (i: number, p: number[]) => { pos.push(p[0], p[1], p[2]); const r = R[i]; sk.push(r[5], r[6] ?? 0, r[7] ?? 0, this.m); };
    const up = R[n - 1][0] > R[0][0];
    const tri = (i: number, a: number[], k: number, b: number[], l: number, c: number[]) => { if (up) { v(i, a); v(l, c); v(k, b); } else { v(i, a); v(k, b); v(l, c); } };
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg, a = pts[i][k], b = pts[i][k1], c = pts[i + 1][k1], d = pts[i + 1][k]; tri(i, a, i, b, i + 1, c); tri(i, a, i + 1, c, i + 1, d); }
    const cap = (i: number, flip: boolean) => { for (let k = 1; k < seg - 1; k++) flip ? tri(i, pts[i][0], i, pts[i][k + 1], i, pts[i][k]) : tri(i, pts[i][0], i, pts[i][k], i, pts[i][k + 1]); };
    if (o.capA) cap(0, true); if (o.capB) cap(n - 1, false);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); this.g.add(g, 0, 0, 0, o); this.skin.push(...sk); return this;
  }
  /** Aynı köşeleri birleştirip indeksle (düz normaller korunur). */
  build(): THREE.BufferGeometry {
    const src = this.g.build(), A = src.attributes, n = A.position.count, p = A.position.array, nr = A.normal.array, c = A.color.array, mt = A.aMat.array, sk = this.skin; const map = new Map<string, number>(), idx: number[] = [], keep: number[] = [];
    for (let i = 0; i < n; i++) { const k = `${Math.round(p[i * 3] * 4096)},${Math.round(p[i * 3 + 1] * 4096)},${Math.round(p[i * 3 + 2] * 4096)},${Math.round(nr[i * 3] * 64)},${Math.round(nr[i * 3 + 1] * 64)},${Math.round(nr[i * 3 + 2] * 64)},${Math.round(c[i * 3] * 255 + c[i * 3 + 1] * 65025)},${mt[i * 4 + 3]},${sk[i * 4]},${sk[i * 4 + 3]}`; let j = map.get(k); if (j === undefined) { map.set(k, j = keep.length); keep.push(i); } idx.push(j); }
    const g = new THREE.BufferGeometry(), pick = (a: ArrayLike<number>, s: number) => { const o = new Float32Array(keep.length * s); keep.forEach((i, j) => { for (let q = 0; q < s; q++) o[j * s + q] = a[i * s + q]; }); return o; };
    g.setAttribute('position', new THREE.BufferAttribute(pick(p, 3), 3));
    const nn = pick(nr, 3), n8 = new Int8Array(keep.length * 4); for (let i = 0; i < keep.length; i++) for (let q = 0; q < 3; q++) n8[i * 4 + q] = Math.round(nn[i * 3 + q] * 127); g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true));
    const cc = pick(c, 3), c16 = new Uint16Array(keep.length * 4); for (let i = 0; i < keep.length; i++) for (let q = 0; q < 3; q++) c16[i * 4 + q] = Math.round(Math.min(1, cc[i * 3 + q]) * 65535); g.setAttribute('color', new THREE.BufferAttribute(c16, 3 + 1, true)); for (let i = 0; i < keep.length; i++) c16[i * 4 + 3] = 65535;
    const m8 = new Uint8Array(keep.length * 4), mm = pick(mt, 4); for (let i = 0; i < m8.length; i++) m8[i] = Math.round(mm[i] * 255); g.setAttribute('aMat', new THREE.BufferAttribute(m8, 4, true));
    g.setAttribute('aSkin', new THREE.BufferAttribute(pick(sk, 4), 4)); g.setIndex(idx); return g;
  }
}

const DARK = 0x24262a, STEEL = 0x3b3d40, WOOD = 0x7a4c28, WEB = 0x8b7a52;
interface Pal { top: number; pant: number; boot: number; sole: number; vest: number; vest2: number; glove: number; pack: number; helm: number; gun: number; gun2: number; tint: boolean; tp: number; pp: number }
const PAL: Record<FactionId, Pal> = {
  west: { top: 0x9d9670, pant: 0x938b66, boot: 0x7a6344, sole: 0x3a3228, vest: 0x77694a, vest2: 0x5f553d, glove: 0x4b4538, pack: 0x7d7252, helm: 0x8f8862, gun: 0x2b2c2d, gun2: 0x8a7a56, tint: false, tp: TOPC, pp: PANTC },
  east: { top: 0x566149, pant: 0x4f5a43, boot: 0x26231f, sole: 0x15130f, vest: 0x39402c, vest2: 0x2c3224, glove: 0x23231f, pack: 0x434a33, helm: 0x47523a, gun: 0x222426, gun2: 0x54351f, tint: false, tp: TOPC, pp: PANTC },
  rebel: { top: 0xf2f2f2, pant: 0xf2f2f2, boot: 0x4a4038, sole: 0xb9b2a2, vest: 0x5a4630, vest2: 0x403327, glove: 0xffffff, pack: 0x5c5238, helm: 0x6b5a41, gun: 0x303234, gun2: WOOD, tint: true, tp: TOP, pp: PANT },
};
const both = (f: (s: number) => void) => { f(1); f(-1); };

function body(b: Sb, f: FactionId, role: Role): void {
  const p = PAL[f], bag = f === 'east' ? 1.14 : f === 'rebel' ? 1.06 : 1; const accent = FACTION[f].color, T = { c: p.top, paint: p.tp, rough: 0.92 }, L = { c: p.pant, paint: p.pp, rough: 0.92 };
  // bacaklar
  both(s => {
    const z = HIP_Z * s, th = s > 0 ? B.rThigh : B.lThigh, sh = s > 0 ? B.rShin : B.lShin, ft = s > 0 ? B.rFoot : B.lFoot, g = bag;
    b.on(th).loft([[0.99, -0.005, z * 0.8, 0.118, 0.092, B.pelvis], [0.9, -0.005, z * 0.98, 0.118 * g, 0.1, B.pelvis, th, 0.55], [0.79, 0.004, z, 0.108 * g, 0.095 * g, th], [0.6, 0.006, z, 0.086 * g, 0.08 * g, th], [0.52, 0.01, z, 0.082 * g, 0.075 * g, th, sh, 0.35], [0.45, 0.002, z, 0.078 * g, 0.073 * g, th, sh, 0.8], [0.34, -0.014, z, 0.083 * g, 0.075 * g, sh], [0.235, -0.008, z, 0.075 * g, 0.068 * g, sh], [0.185, -0.004, z, 0.056, 0.052, sh]], 7, { ...L, shade: 0.12 });
    const sneak = f === 'rebel' && (role === 'rifle' || role === 'at' || role === 'droneop' || role === 'marksman');
    b.on(sh).loft(sneak ? [[0.2, -0.004, z, 0.045, 0.042, sh], [0.1, -0.004, z, 0.044, 0.042, sh]] : [[0.25, -0.004, z, 0.066, 0.06, sh], [0.16, -0.004, z, 0.06, 0.055, sh], [0.09, 0, z, 0.062, 0.055, sh]], 6, sneak ? { c: 0xc79a76, paint: SKIN } : { c: p.boot });
    b.on(ft).box(0.285, 0.085, 0.108, 0.05, 0.062, z, { c: sneak ? 0x3b3f46 : p.boot, taper: [0.62, 0.8] }).box(0.3, 0.032, 0.116, 0.052, 0.016, z, { c: sneak ? 0xd5cfbf : p.sole }).box(0.1, 0.05, 0.1, 0.135, 0.05, z, { c: sneak ? 0x3b3f46 : p.boot, taper: [0.7, 0.8] });
    if (f === 'west') b.on(sh).box(0.045, 0.13, 0.125, 0.085, 0.475, z, { c: 0x3a382f, taper: [0.7, 0.85], rz: 0.05 });
    if (f === 'east') b.on(th).box(0.12, 0.13, 0.04, 0.0, 0.72, z + s * 0.108, { c: 0x434d37, paint: PANTC });
    if (f === 'west' && s > 0) b.on(th).box(0.12, 0.17, 0.05, -0.02, 0.76, z + 0.115, { c: p.vest2 }); // bacak kılıfı
  });
  // gövde
  b.on(B.pelvis).loft([[0.85, -0.005, 0, 0.085, 0.115, B.pelvis], [0.93, -0.008, 0, 0.122, 0.178, B.pelvis], [1.02, -0.005, 0, 0.118, 0.168, B.pelvis]], 9, { ...L, capA: true, sq: 2.6 });
  b.on(B.pelvis).loft([[1.0, -0.004, 0, 0.128, 0.176, B.pelvis], [1.05, -0.004, 0, 0.126, 0.172, B.pelvis]], 9, { c: f === 'rebel' ? 0x33291f : p.vest2, sq: 2.6, capB: true });
  const wide = f === 'east' ? 1.07 : 1;
  b.on(B.chest).loft([[f === 'west' ? 1.0 : 0.9, -0.005, 0, 0.13 * wide, 0.186 * wide, B.pelvis], [1.05, -0.004, 0, 0.122 * wide, 0.17 * wide, B.pelvis, B.spine, 0.5], [1.15, 0, 0, 0.125 * wide, 0.172 * wide, B.spine, B.chest, 0.4], [1.28, 0.002, 0, 0.138 * wide, 0.198 * wide, B.chest], [1.39, -0.004, 0, 0.132 * wide, 0.208 * wide, B.chest], [1.465, -0.012, 0, 0.1, 0.165, B.chest], [1.52, -0.01, 0, 0.074, 0.085, B.chest]], 10, { ...T, sq: 2.7, capB: true, shade: 0.12 });
  // kollar
  const slim = f === 'west' ? 0.97 : 1.06;
  both(s => {
    const z = SHO_Z * s, up = s > 0 ? B.rArm : B.lArm, fo = s > 0 ? B.rFore : B.lFore;
    b.on(up).loft([[1.5, -0.005, z * 0.82, 0.045, 0.035, B.chest, up, 0.4], [1.465, -0.002, z * 0.97, 0.078, 0.066, B.chest, up, 0.7], [1.4, 0, z * 1.03, 0.078 * slim, 0.066 * slim, up], [1.27, 0, z * 1.02, 0.066 * slim, 0.06 * slim, up], [1.165, 0, z, 0.06 * slim, 0.056 * slim, up, fo, 0.35]], 6, { ...T, capA: true });
    if (f === 'rebel') { // kol sıvalı / uzun kol çeşidi
      b.on(fo, M.body(2)).loft([[1.165, 0, z, 0.066, 0.062, up, fo, 0.35], [1.1, 0, z, 0.062, 0.058, up, fo, 0.8]], 6, { ...T, capB: true }).loft([[1.13, 0, z, 0.05, 0.047, up, fo, 0.6], [1.03, 0, z, 0.052, 0.046, fo], [0.87, 0, z, 0.036, 0.034, fo]], 6, { c: 0xc79a76, paint: SKIN });
      for (const v of [1, 3]) b.on(fo, M.body(v)).loft([[1.165, 0, z, 0.06, 0.056, up, fo, 0.35], [1.1, 0, z, 0.058, 0.053, up, fo, 0.8], [1.0, 0, z, 0.056, 0.05, fo], [0.87, 0, z, 0.047, 0.044, fo]], 6, { ...T, capB: true });
    } else b.on(fo).loft([[1.165, 0, z, 0.06 * slim, 0.056 * slim, up, fo, 0.35], [1.1, 0, z, 0.058 * slim, 0.053 * slim, up, fo, 0.8], [1.0, 0, z, 0.056 * slim, 0.05 * slim, fo], [0.87, 0, z, 0.047, 0.044, fo]], 6, { ...T, capB: true });
    const hc = f === 'rebel' ? { c: 0xc79a76, paint: SKIN } : { c: p.glove };
    b.on(fo).box(0.085, 0.115, 0.05, 0.005, 0.8, z, { ...hc, taper: [0.8, 0.9] }).box(0.035, 0.06, 0.035, 0.05, 0.82, z - s * 0.012, { ...hc, rz: 0.5 });
    // grup kol bandı (iki kolda, her açıdan görünsün)
    b.on(up).loft([[1.37, 0, z * 1.035, 0.086 * slim, 0.076 * slim, up], [1.252, 0, z * 1.03, 0.08 * slim, 0.071 * slim, up]], 6, { c: accent, emis: 0.13, rough: 0.8, jit: 0, capA: true, capB: true });
    for (let k = 1; k <= 3; k++) b.on(B.chest, M.vet(k)).box(0.022, 0.014, 0.075, 0.035 - k * 0.032, 1.512, z * 0.72, { c: 0xe8d9a8, emis: 0.1, rx: s * 0.42 });
  });
}

function vest(b: Sb, f: FactionId, role: Role): void {
  const p = PAL[f]; b.on(B.chest);
  if (f === 'west') { // plaka taşıyıcı: köşeli ön/arka blok, yan bant, şarjörlük
    b.box(0.075, 0.33, 0.29, 0.142, 1.285, 0, { c: p.vest, taper: [0.8, 0.82] }).box(0.065, 0.34, 0.3, -0.145, 1.29, 0, { c: p.vest, taper: [0.8, 0.84] }).box(0.25, 0.13, 0.4, 0, 1.19, 0, { c: p.vest2 });
    both(s => b.box(0.24, 0.035, 0.06, 0, 1.485, 0.1 * s, { c: p.vest, rx: s * 0.35 }));
    b.on(B.spine); for (let i = -1; i <= 1; i++) b.box(0.05, 0.135, 0.08, 0.182, 1.15, i * 0.092, { c: p.vest2, taper: [0.85, 0.95] });
    b.on(B.chest).box(0.045, 0.12, 0.06, -0.08, 1.4, -0.2, { c: DARK }).beam([-0.09, 1.44, -0.2], [-0.13, 1.76, -0.215], 0.008, 4, { c: DARK });
  } else if (f === 'east') { // göğüs rigi: karın hizasında sıra sıra şarjörlük
    b.on(B.spine); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.095, x = 0.16 - Math.abs(i - 2) * 0.018; b.box(0.07, 0.16, 0.086, x, 1.16 + (i % 2) * 0.006, a, { c: i % 2 ? p.vest2 : p.vest, taper: [0.8, 0.92], ry: -(i - 2) * 0.18 }); }
    b.on(B.chest); both(s => b.box(0.03, 0.27, 0.05, 0.13, 1.33, 0.09 * s, { c: p.vest2, rz: 0.12, rx: -s * 0.14 }).box(0.03, 0.3, 0.05, -0.14, 1.33, 0.09 * s, { c: p.vest2, rx: -s * 0.14 }).box(0.24, 0.022, 0.055, 0, 1.487, 0.1 * s, { c: p.vest2, rx: s * 0.4 }));
    b.on(B.spine).box(0.07, 0.12, 0.3, -0.165, 1.13, 0, { c: p.vest2 });
  } else {
    for (const v of [1, 3]) { b.on(B.spine, M.body(v)); for (let i = 0; i < 3; i++) b.box(0.055, 0.18, 0.085, 0.158, 1.17, (i - 1) * 0.098, { c: v === 1 ? 0x6b4c2c : 0x4a4a34, taper: [0.8, 0.95], rz: 0.05 }); b.on(B.chest, M.body(v)); both(s => b.box(0.022, 0.26, 0.032, 0.138, 1.34, 0.075 * s, { c: 0x4a3824, rx: -s * 0.2 }).box(0.22, 0.02, 0.034, 0, 1.485, 0.09 * s, { c: 0x4a3824, rx: s * 0.4 }).box(0.022, 0.28, 0.032, -0.14, 1.34, 0.07 * s, { c: 0x4a3824, rx: s * 0.2 })); }
    // çeşit 2: açık yelek + fişeklik
    b.on(B.chest, M.body(2)).box(0.05, 0.36, 0.13, 0.122, 1.27, 0.115, { c: 0x4d4431, taper: [0.8, 0.8] }).box(0.05, 0.36, 0.13, 0.122, 1.27, -0.115, { c: 0x4d4431, taper: [0.8, 0.8] }).box(0.05, 0.38, 0.33, -0.135, 1.28, 0, { c: 0x4d4431, taper: [0.8, 0.85] }).box(0.03, 0.42, 0.06, 0.158, 1.27, 0, { c: 0x8a6a3c, rx: 0.75 });
    // çeşit 3: uzun ceket eteği
    b.on(B.pelvis, M.body(3)).loft([[1.06, -0.005, 0, 0.135, 0.185, B.pelvis], [0.93, -0.01, 0, 0.15, 0.2, B.pelvis], [0.78, -0.03, 0, 0.165, 0.215, B.pelvis]], 9, { c: 0xdcdcdc, paint: TOP, sq: 2.6 });
  }
  if (role === 'medic') b.on(B.pelvis).box(0.12, 0.15, 0.07, -0.02, 0.96, 0.2, { c: 0xd9d8cc }).box(0.07, 0.07, 0.012, -0.02, 0.965, 0.238, { c: 0x2f7d4a });
}

const face = (b: Sb, eyes = true): Sb => { b.loft([[1.45, -0.012, 0, 0.062, 0.062, B.chest, B.head, 0.3], [1.545, -0.004, 0, 0.058, 0.058, B.head], [1.57, 0.022, 0, 0.082, 0.062, B.head], [1.625, 0.014, 0, 0.105, 0.085, B.head], [1.7, 0.008, 0, 0.112, 0.092, B.head], [1.765, 0.0, 0, 0.095, 0.08, B.head], [1.8, -0.005, 0, 0.05, 0.045, B.head]], 7, { c: 0xc79a76, paint: SKIN, capB: true, jit: 0.015 }); if (eyes) b.box(0.03, 0.014, 0.1, 0.099, 1.696, 0, { c: 0x5a4030 }).box(0.016, 0.018, 0.026, 0.108, 1.677, 0.034, { c: 0x1e1712 }).box(0.016, 0.018, 0.026, 0.108, 1.677, -0.034, { c: 0x1e1712 }).box(0.04, 0.045, 0.028, 0.118, 1.645, 0, { c: 0xb98a66, paint: SKIN }); return b; };
const dome = (b: Sb, y0: number, r: number, h: number, o: PrimOpts & { x?: number; wide?: number; flare?: number }) => { const x = o.x ?? -0.005, w = o.wide ?? 0.92, fl = o.flare ?? 1; return b.loft([[y0, x, 0, r * fl, r * w * fl, B.head], [y0 + h * 0.34, x, 0, r * 0.985, r * w * 0.985, B.head], [y0 + h * 0.7, x, 0, r * 0.8, r * w * 0.8, B.head], [y0 + h * 0.93, x, 0, r * 0.45, r * w * 0.45, B.head], [y0 + h, x, 0, r * 0.12, r * w * 0.12, B.head]], 9, { ...o, capA: true, capB: true, jit: 0.012, sq: 2.15 }); };
/** gözlük bandı: up → alında, down → gözde (Operate) */
function goggles(b: Sb, y: number, big: boolean): void { const h = big ? 0.085 : 0.05, x = big ? 0.15 : 0.125; b.box(big ? 0.085 : 0.05, h, big ? 0.17 : 0.15, x, y, 0, { c: DARK, taper: [0.9, 0.92] }).box(0.012, h * 0.55, big ? 0.13 : 0.12, x + (big ? 0.047 : 0.029), y, 0, { c: big ? 0x2f4a57 : 0x4a3d25, rough: 0.2, metal: 0.4 }).box(0.24, 0.028, 0.255, -0.005, y, 0, { c: 0x2c2b27 }); }
function scarfWrap(b: Sb, c1: number, c2: number, faceUp: boolean): void { // puşi: baş sargısı + boyun yığını + sırt ucu
  // alın sargısı + ağız örtüsü ayrı; arada ten bandı ve gözler
  b.loft([[1.7, 0.004, 0, 0.13, 0.116, B.head], [1.735, 0.002, 0, 0.14, 0.125, B.head], [1.785, -0.008, 0, 0.12, 0.106, B.head], [1.822, -0.02, 0, 0.07, 0.066, B.head], [1.835, -0.03, 0, 0.03, 0.03, B.head]], 8, { c: c1, capB: true, capA: true, jit: 0.07 });
  b.box(0.275, 0.034, 0.262, 0.002, 1.742, 0, { c: c2, rx: 0.16, rz: 0.1, taper: [0.94, 0.94] }).box(0.05, 0.11, 0.07, -0.13, 1.68, 0.05, { c: c2, rx: 0.3, taper: [1, 0.7] });
  if (faceUp) b.loft([[1.55, 0.02, 0, 0.1, 0.088, B.head], [1.6, 0.022, 0, 0.114, 0.1, B.head], [1.652, 0.014, 0, 0.12, 0.103, B.head]], 8, { c: c1, capB: true, jit: 0.05 }).box(0.03, 0.05, 0.12, 0.1, 1.678, 0, { c: 0xc79a76, paint: SKIN }).box(0.012, 0.02, 0.026, 0.115, 1.68, 0.034, { c: 0x1e1712 }).box(0.012, 0.02, 0.026, 0.115, 1.68, -0.034, { c: 0x1e1712 }).box(0.17, 0.1, 0.19, -0.02, 1.66, 0, { c: c1 });
  b.loft([[1.44, 0, 0, 0.13, 0.15, B.chest], [1.49, 0.005, 0, 0.135, 0.145, B.chest], [1.555, 0.01, 0, 0.105, 0.1, B.chest, B.head, 0.5]], 8, { c: c2, jit: 0.07, capB: true });
  b.b = B.chest; b.box(0.035, 0.24, 0.17, -0.14, 1.36, 0.02, { c: c1, jitter: 0.012, taper: [1, 0.7] }); b.b = B.head;
}

function headgear(b: Sb, f: FactionId, role: Role): number {
  const p = PAL[f]; let nv = 3;
  const patchG = (y: number, z: number) => both(s => b.box(0.06, 0.055, 0.012, -0.005, y, z * s, { c: 0xe6e6dc }).box(0.036, 0.034, 0.016, -0.005, y, z * s, { c: 0x2f8a4c }));
  if (role === 'engineer') { // baret benzeri: tam kenarlık + orta sırt
    b.on(B.head); face(b); const c = f === 'west' ? 0xb09a58 : f === 'east' ? 0x7d6a35 : 0xb98f33; dome(b, 1.712, 0.143, 0.135, { c, rough: 0.55, wide: 0.9 }); b.cyl(0.165, 0.178, 0.014, 10, 0.012, 1.712, 0, { c, rough: 0.55 }); b.box(0.24, 0.03, 0.04, -0.005, 1.835, 0, { c, rough: 0.55, taper: [0.6, 1] }).box(0.05, 0.045, 0.06, 0.142, 1.762, 0, { c: 0xd8d3bd, emis: 0.12 });
    if (f !== 'west') b.box(0.05, 0.07, 0.13, 0.095, 1.605, 0, { c: f === 'east' ? 0x2f352a : 0x7c6a52 }); b.on(B.head, M.head(2)); goggles(b, 1.76, false); return 2;
  }
  if (role === 'marksman') {
    const cs = f === 'west' ? [0x8d8763, 0x6f7040, 0xa39a70] : f === 'east' ? [0x4f5a34, 0x39402f, 0x67703f] : [0x6b5a41, 0x5b4a35, 0x7c7547];
    b.on(B.head); face(b); b.loft([[1.5, -0.03, 0, 0.14, 0.15, B.chest, B.head, 0.5], [1.6, -0.03, 0, 0.128, 0.135, B.head], [1.72, -0.012, 0, 0.145, 0.137, B.head], [1.8, -0.012, 0, 0.115, 0.105, B.head], [1.845, -0.03, 0, 0.05, 0.045, B.head]], 8, { c: cs[0], jit: 0.05, capB: true }); b.box(0.05, 0.1, 0.17, 0.105, 1.6, 0, { c: cs[1], taper: [0.9, 0.8] }); // yüz örtüsü
    b.box(0.02, 0.05, 0.13, 0.128, 1.683, 0, { c: 0x2e2620 });
    // ghillie: başlık, omuz ve sırtta püskül
    for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r = 0.1 + rnd() * 0.045, y = 1.68 + rnd() * 0.15; b.cyl(0.0001, 0.03, 0.13, 3, Math.cos(a) * r - 0.02, y, Math.sin(a) * r, { c: cs[i % 3], rx: Math.sin(a) * 2.3, rz: -Math.cos(a) * 2.3, open: true }); }
    b.on(B.chest); for (let i = 0; i < 46; i++) { const sd = rnd() < 0.5 ? -1 : 1, back = rnd() < 0.62, x = back ? -0.14 - rnd() * 0.03 : -0.1 + rnd() * 0.2, y = back ? 1.12 + rnd() * 0.36 : 1.44 + rnd() * 0.05, z = back ? (rnd() - 0.5) * 0.36 : sd * (0.1 + rnd() * 0.14); b.cyl(0.0001, 0.038, 0.2, 3, x, y, z, { c: cs[i % 3], rx: back ? (rnd() - 0.5) * 0.8 + Math.PI : sd * 2.2, rz: back ? -0.35 - rnd() * 0.35 : (rnd() - 0.5), open: true }); }
    for (const [bn, y0] of [[B.rArm, 1.2], [B.lArm, 1.2]] as const) { b.on(bn); const z = bn === B.rArm ? SHO_Z : -SHO_Z; for (let i = 0; i < 9; i++) { const a = rnd() * 6.28; b.cyl(0.0001, 0.032, 0.16, 3, Math.cos(a) * 0.06, y0 + rnd() * 0.22, z + Math.sin(a) * 0.055, { c: cs[i % 3], rx: Math.PI + Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5, open: true }); } }
    return 1;
  }
  if (f === 'west') { // yüksek kesim kask, kulaklık, ray, gece görüş yuvası
    b.on(B.head); face(b); dome(b, 1.708, 0.143, 0.14, { c: p.helm, paint: TOPC, wide: 0.9 }); b.box(0.09, 0.1, 0.2, -0.098, 1.675, 0, { c: p.helm, paint: TOPC, taper: [1.1, 1.1] }).box(0.05, 0.055, 0.052, 0.138, 1.785, 0, { c: DARK }); both(s => b.box(0.15, 0.028, 0.018, -0.005, 1.735, 0.133 * s, { c: 0x3c3a30 }).cyl(0.047, 0.047, 0.042, 7, -0.012, 1.655, 0.106 * s, { c: 0x4a4636, rx: Math.PI / 2 })); b.box(0.055, 0.045, 0.06, -0.15, 1.755, 0, { c: 0x3c3a30 }); b.beam([0.03, 1.63, -0.115], [0.12, 1.6, -0.05], 0.008, 4, { c: DARK });
    b.on(B.head, M.head(2)); goggles(b, 1.765, false); b.on(B.head, M.head(3)).box(0.055, 0.085, 0.145, 0.088, 1.6, 0, { c: 0x6a6146, taper: [0.9, 0.85] });
  } else if (f === 'east') { // yuvarlak, kulakları örten kask
    b.on(B.head); face(b); dome(b, 1.652, 0.155, 0.185, { c: p.helm, paint: TOPC, wide: 0.95, flare: 1.05 }); b.box(0.05, 0.02, 0.2, 0.155, 1.692, 0, { c: p.helm, paint: TOPC, rz: -0.35 }); both(s => b.box(0.028, 0.1, 0.012, 0.03, 1.605, 0.093 * s, { c: 0x23251e }));
    b.on(B.head, M.head(2)); goggles(b, 1.735, false); b.on(B.head, M.head(3)).box(0.06, 0.095, 0.15, 0.085, 1.6, 0, { c: 0x23261f, taper: [0.9, 0.85] });
  } else {
    nv = 4; const h = (k: number) => b.on(B.head, M.head(k));
    if (role === 'droneop') { b.on(B.head); face(b); dome(b, 1.71, 0.128, 0.11, { c: 0x3b3a38, wide: 0.9 }); b.box(0.12, 0.014, 0.16, -0.15, 1.712, 0, { c: 0x3b3a38, rz: 0.15 }); h(2).box(0.05, 0.08, 0.14, 0.088, 1.6, 0, { c: 0x7c3f33, taper: [0.9, 0.8] }); return 2; }
    // 1: puşi, 2: bere + sakal, 3: kapüşon + yüz atkısı, 4: çıplak baş
    const sc: [number, number][] = role === 'mg' ? [[0x6e6552, 0x57503f]] : role === 'at' ? [[0x8a6a3c, 0x6d5230]] : role === 'medic' ? [[0xc9c2ae, 0xaaa38f]] : [[0xa8987a, 0x7d5f38]];
    h(1); face(b, false); scarfWrap(b, sc[0][0], sc[0][1], true);
    h(2); face(b); dome(b, 1.712, 0.127, 0.115, { c: role === 'mortar' ? 0x4a3a2c : 0x35343a, wide: 0.92 }); b.loft([[1.7, 0, 0, 0.127, 0.112, B.head], [1.735, 0, 0, 0.133, 0.117, B.head]], 8, { c: 0x2b2a2f, capA: true, capB: true }); b.box(0.06, 0.08, 0.13, 0.082, 1.592, 0, { c: 0x2e221a, taper: [0.9, 0.95] });
    h(3); face(b); b.loft([[1.46, -0.03, 0, 0.12, 0.14, B.chest], [1.55, -0.035, 0, 0.11, 0.125, B.chest, B.head, 0.6], [1.64, -0.025, 0, 0.125, 0.122, B.head], [1.74, -0.018, 0, 0.13, 0.118, B.head], [1.81, -0.03, 0, 0.09, 0.08, B.head], [1.838, -0.045, 0, 0.035, 0.03, B.head]], 8, { c: 0xe0e0e0, paint: TOP, capB: true, jit: 0.04 }); b.box(0.07, 0.1, 0.14, 0.084, 1.597, 0, { c: 0x54483a, taper: [0.9, 0.85] });
    h(4); face(b); b.loft([[1.665, -0.03, 0, 0.1, 0.103, B.head], [1.735, -0.012, 0, 0.118, 0.105, B.head], [1.795, -0.005, 0, 0.105, 0.09, B.head], [1.825, -0.01, 0, 0.055, 0.05, B.head]], 7, { c: 0x2a201a, capA: true, capB: true, jit: 0.06 }); b.b = B.chest; b.loft([[1.44, 0, 0, 0.125, 0.145, B.chest], [1.5, 0.005, 0, 0.125, 0.135, B.chest], [1.55, 0.005, 0, 0.095, 0.092, B.chest]], 8, { c: sc[0][1], jit: 0.07, capB: true });
  }
  if (role === 'medic') { b.on(B.head, 0); if (f !== 'rebel') patchG(f === 'west' ? 1.785 : 1.765, f === 'west' ? 0.121 : 0.14); }
  return nv;
}

function backGear(b: Sb, f: FactionId, role: Role): void {
  const p = PAL[f]; b.on(B.chest); const bx = f === 'west' ? -0.24 : -0.23;
  if (role === 'rifle') {
    if (f === 'west') b.box(0.1, 0.27, 0.22, bx + 0.01, 1.3, 0, { c: p.pack, taper: [0.8, 0.88] }).box(0.04, 0.1, 0.16, bx - 0.05, 1.24, 0, { c: p.vest2 });
    else if (f === 'east') { b.box(0.11, 0.24, 0.26, bx + 0.02, 1.27, 0, { c: p.pack, taper: [0.75, 0.9] }); b.cyl(0.055, 0.055, 0.36, 7, bx + 0.03, 1.44, 0, { c: 0x5b5a3e, rx: Math.PI / 2 }); }
    else { b.on(B.pelvis, M.body(2)).box(0.14, 0.18, 0.09, -0.06, 0.95, -0.22, { c: 0x6a5a3a, taper: [0.8, 0.9] }); b.on(B.chest, M.body(3)).box(0.12, 0.28, 0.24, -0.22, 1.28, 0, { c: 0x4b5058, taper: [0.7, 0.8] }); }
  } else if (role === 'mg') { // fişek şeridi + yan kutu
    b.on(B.pelvis).box(0.15, 0.16, 0.1, -0.03, 0.96, -0.225, { c: p.vest2 }).box(0.13, 0.15, 0.09, -0.06, 0.95, 0.22, { c: p.vest2 }); b.on(B.chest).box(0.15, 0.3, 0.27, bx - 0.005, 1.27, 0, { c: p.pack, taper: [0.8, 0.9] });
    b.box(0.03, 0.5, 0.055, 0.175, 1.28, 0, { c: 0xa9863c, rx: 0.78, metal: 0.4, rough: 0.5 }).box(0.3, 0.025, 0.055, 0.03, 1.5, -0.13, { c: 0xa9863c, rx: -0.4, metal: 0.4, rough: 0.5 });
  } else if (role === 'medic') { // büyük sırt çantası, yeşil-beyaz ilk yardım işareti
    const c = f === 'rebel' ? 0x7d7358 : p.pack; b.box(0.2, 0.42, 0.34, bx - 0.04, 1.29, 0, { c, taper: [0.8, 0.88] }).box(0.08, 0.16, 0.26, bx - 0.15, 1.16, 0, { c: p.vest2 }).cyl(0.06, 0.06, 0.34, 7, bx - 0.03, 1.53, 0, { c: 0xb8b49e, rx: Math.PI / 2 });
    b.box(0.02, 0.17, 0.17, bx - 0.135, 1.37, 0, { c: 0xe9e9df, rz: -0.09 }).box(0.022, 0.13, 0.13, bx - 0.142, 1.37, 0, { c: 0x2f8a4c, rz: -0.09 }).box(0.024, 0.09, 0.03, bx - 0.146, 1.37, 0, { c: 0xf2f2ea, rz: -0.09 }).box(0.024, 0.03, 0.09, bx - 0.146, 1.37, 0, { c: 0xf2f2ea, rz: -0.09 });
    both(s => b.box(0.11, 0.14, 0.012, bx - 0.04, 1.31, 0.165 * s, { c: 0xe9e9df }).box(0.075, 0.1, 0.018, bx - 0.04, 1.31, 0.165 * s, { c: 0x2f8a4c }));
    both(s => b.on(s > 0 ? B.rArm : B.lArm).loft([[1.25, 0, SHO_Z * s * 1.02, 0.07, 0.065, s > 0 ? B.rArm : B.lArm], [1.2, 0, SHO_Z * s * 1.01, 0.068, 0.063, s > 0 ? B.rArm : B.lArm]], 6, { c: 0xe9e9df, jit: 0, capA: true, capB: true }));
  } else if (role === 'engineer') { // sırtta kürek (Dig'de gizli), alet çantası, kazma sapı
    b.box(0.13, 0.3, 0.28, bx - 0.01, 1.24, 0, { c: p.pack, taper: [0.85, 0.9] }); b.cyl(0.045, 0.045, 0.32, 6, bx, 1.42, 0, { c: 0x9a9079, rx: Math.PI / 2 });
    b.m = M.hideBit(BIT.shovel); b.beam([bx - 0.1, 0.98, -0.16], [bx - 0.08, 1.66, 0.1], 0.016, 5, { c: WOOD }); b.box(0.025, 0.25, 0.19, bx - 0.078, 1.76, 0.138, { c: 0x55585a, metal: 0.5, rough: 0.5, rx: 0.365, taper: [1, 0.75] }).box(0.03, 0.03, 0.11, bx - 0.1, 0.975, -0.162, { c: WOOD, rx: 0.365 }); b.m = 0;
    b.beam([bx - 0.09, 1.02, 0.14], [bx - 0.08, 1.5, -0.12], 0.014, 5, { c: 0x6b4a2a }).box(0.03, 0.045, 0.24, bx - 0.08, 1.51, -0.125, { c: STEEL, metal: 0.5, rough: 0.5, rx: -0.4 });
    b.on(B.pelvis).box(0.13, 0.14, 0.08, 0, 0.95, 0.215, { c: 0x7a5a33 }).box(0.04, 0.12, 0.05, 0.03, 1.02, 0.215, { c: STEEL });
  } else if (role === 'droneop') { // anten çantası + sırtta katlı dron
    b.box(0.15, 0.36, 0.28, bx - 0.02, 1.27, 0, { c: f === 'rebel' ? 0x3f4247 : p.pack, taper: [0.85, 0.9] }).box(0.03, 0.12, 0.18, bx - 0.1, 1.33, 0, { c: DARK });
    b.beam([bx, 1.42, 0.1], [bx - 0.07, 2.06, 0.15], 0.011, 4, { c: DARK }).beam([bx, 1.42, -0.1], [bx - 0.05, 1.88, -0.17], 0.011, 4, { c: DARK }).box(0.03, 0.11, 0.09, bx - 0.07, 2.09, 0.152, { c: 0xc9c6b8 }).cyl(0.045, 0.045, 0.02, 7, bx - 0.052, 1.9, -0.172, { c: 0xc9c6b8 });
    b.beam([bx - 0.125, 1.12, -0.16], [bx - 0.12, 1.42, 0.16], 0.014, 4, { c: 0x1d1e20 }).beam([bx - 0.125, 1.12, 0.16], [bx - 0.12, 1.42, -0.16], 0.014, 4, { c: 0x1d1e20 }); for (const [y, z] of [[1.12, -0.16], [1.42, 0.16], [1.12, 0.16], [1.42, -0.16]]) b.cyl(0.062, 0.062, 0.016, 7, bx - 0.14, y, z, { c: 0x3a3c40, rz: Math.PI / 2 });
    b.on(B.head, M.hideBit(BIT.goggles)); goggles(b, 1.79, true); b.on(B.head, M.showBit(BIT.goggles)); goggles(b, 1.68, true);
  } else if (role === 'mortar') { // çapraz namlu + taban plakası (ateş ederken yerde)
    b.box(0.09, 0.26, 0.24, bx + 0.015, 1.27, 0, { c: p.pack, taper: [0.85, 0.9] }); b.m = M.hideBit(BIT.mortar);
    b.beam([bx - 0.1, 0.92, -0.22], [bx - 0.06, 1.86, 0.2], 0.05, 7, { c: f === 'west' ? 0x5c5a48 : 0x3c4236, metal: 0.4, rough: 0.55 }).beam([bx - 0.066, 1.74, 0.146], [bx - 0.058, 1.88, 0.21], 0.06, 7, { c: DARK });
    b.cyl(0.18, 0.2, 0.035, 9, bx - 0.13, 1.22, 0.02, { c: 0x4d4f45, metal: 0.4, rough: 0.6, rz: Math.PI / 2 }).cyl(0.06, 0.06, 0.06, 6, bx - 0.155, 1.22, 0.02, { c: DARK, rz: Math.PI / 2 }); b.m = 0;
    b.on(B.pelvis); both(s => b.cyl(0.036, 0.036, 0.2, 6, -0.03, 0.95, 0.215 * s, { c: 0x5d6038 }).cyl(0.005, 0.036, 0.06, 6, -0.03, 1.08, 0.215 * s, { c: 0x9a7f36 }));
  } else if (role === 'at') { // yedek roketler
    b.box(0.11, 0.3, 0.26, bx + 0.01, 1.2, 0, { c: p.pack, taper: [0.9, 0.92] });
    if (f === 'rebel') for (const z of [-0.09, 0.0, 0.09]) b.cyl(0.026, 0.026, 0.3, 6, bx - 0.02, 1.38, z, { c: 0x4c5134 }).cyl(0.004, 0.047, 0.13, 6, bx - 0.02, 1.56, z, { c: 0x5a6038 }).cyl(0.047, 0.026, 0.05, 6, bx - 0.02, 1.47, z, { c: 0x5a6038 });
    else b.cyl(0.06, 0.06, 0.62, 7, bx - 0.03, 1.27, -0.13, { c: f === 'west' ? 0x857a58 : 0x3e4632 }).cyl(0.07, 0.07, 0.05, 7, bx - 0.03, 1.57, -0.13, { c: DARK });
  }
}

function weapon(b: Sb, f: FactionId, role: Role): void {
  const p = PAL[f], w = WSPEC[role], y = w.my, G = { c: p.gun, metal: 0.35, rough: 0.5 }, F = { c: p.gun2, rough: 0.7 }; b.on(B.weapon); const magM = M.hideBit(BIT.mag);
  const grip = () => b.box(0.045, 0.11, 0.036, -0.018, -0.028, 0, { ...G, rz: 0.28 }).box(0.055, 0.012, 0.012, 0.035, 0.0, 0, G);
  if (role === 'mg') {
    grip(); b.box(0.36, 0.1, 0.066, 0.06, y - 0.015, 0, G).box(0.2, 0.03, 0.075, 0.06, y + 0.045, 0, { c: 0x303236 }).box(0.24, 0.07, 0.07, 0.36, y - 0.005, 0, f === 'rebel' ? F : { c: p.gun }).xcyl(0.026, 0.024, 0.46, 0.66, y + 0.012, 0, 6, G).xcyl(0.015, 0.015, 0.6, 0.86, y, 0, 6, G).xcyl(0.024, 0.024, 0.82, 0.9, y, 0, 6, { c: DARK });
    b.box(0.16, 0.022, 0.022, 0.3, y + 0.095, 0, { c: DARK }).box(0.018, 0.05, 0.018, 0.75, y + 0.035, 0, G); if (f === 'west') b.box(0.12, 0.055, 0.05, 0.04, y + 0.09, 0, { c: DARK });
    b.extrude([[-0.11, 0.09], [-0.34, 0.1], [-0.34, -0.03], [-0.29, -0.03], [-0.13, 0.035]], 0.045, 0, 0, 0, f === 'rebel' ? F : f === 'west' ? { c: 0x4c4636 } : G);
    b.m = magM; b.box(0.14, 0.14, 0.12, 0.12, -0.035, 0, { c: f === 'west' ? 0x6f6446 : f === 'east' ? 0x3c4530 : 0x5a5136 }); b.m = 0;
    b.m = M.hideBit(BIT.bipod); both(s => b.beam([0.66, y - 0.02, 0.016 * s], [0.42, y - 0.055, 0.035 * s], 0.009, 4, G)); b.m = M.showBit(BIT.bipod); both(s => b.beam([0.66, y - 0.01, 0.012 * s], [0.71, y - 0.27, 0.13 * s], 0.01, 4, G)); b.m = 0; return;
  }
  if (role === 'marksman') {
    grip(); const st = f === 'rebel' ? F : f === 'west' ? { c: 0x7c7150 } : { c: 0x3a4230 }; b.box(0.3, 0.075, 0.05, 0.05, y - 0.012, 0, G).box(0.28, 0.055, 0.05, 0.31, y - 0.012, 0, st).xcyl(0.013, 0.012, 0.42, 0.9, y, 0, 6, G).xcyl(0.024, 0.024, 0.88, 1.04, y, 0, 6, { c: DARK });
    b.extrude([[-0.08, 0.08], [-0.34, 0.1], [-0.34, -0.035], [-0.28, -0.03], [-0.12, 0.03]], 0.045, 0, 0, 0, st);
    b.xcyl(0.024, 0.024, -0.08, 0.16, y + 0.085, 0, 7, { c: DARK }).xcyl(0.024, 0.038, 0.14, 0.24, y + 0.085, 0, 7, { c: DARK }).xcyl(0.032, 0.026, -0.13, -0.06, y + 0.085, 0, 7, { c: DARK }).xcyl(0.03, 0.03, 0.24, 0.244, y + 0.085, 0, 7, { c: 0x4a6a80, metal: 0.5, rough: 0.15 }).box(0.03, 0.05, 0.03, 0.05, y + 0.05, 0, { c: DARK });
    b.m = magM; b.box(0.07, 0.09, 0.034, 0.1, 0.0, 0, G); b.m = 0; for (let i = 0; i < 3; i++) b.box(0.05, 0.065, 0.062, 0.24 + i * 0.13, y - 0.006, 0, { c: [0x6f7040, 0x5b4a35, 0x8a7d52][i], jitter: 0.008 }); // bez sargı
    b.m = M.hideBit(BIT.bipod); both(s => b.beam([0.46, y - 0.03, 0.014 * s], [0.24, y - 0.055, 0.03 * s], 0.008, 4, G)); b.m = M.showBit(BIT.bipod); both(s => b.beam([0.46, y - 0.02, 0.01 * s], [0.5, y - 0.27, 0.11 * s], 0.009, 4, G)); b.m = 0; return;
  }
  if (role === 'droneop' || role === 'mortar') { // makineli tabanca
    grip(); b.box(0.28, 0.07, 0.046, 0.08, y - 0.012, 0, G).xcyl(0.016, 0.016, 0.2, w.mx, y, 0, 6, { c: DARK }).box(0.1, 0.04, 0.05, 0.2, y - 0.02, 0, f === 'rebel' ? F : G).box(0.05, 0.03, 0.03, 0.06, y + 0.045, 0, { c: DARK }); b.beam([-0.05, y, 0.0], [-0.24, y - 0.01, 0], 0.011, 4, G).box(0.02, 0.1, 0.035, -0.245, y - 0.03, 0, G); b.m = magM; b.box(0.04, 0.17, 0.028, 0.1, -0.05, 0, { ...G, rz: 0.12 }); b.m = 0; return;
  }
  // tüfekler
  grip();
  if (f === 'west') {
    b.box(0.27, 0.085, 0.052, 0.03, y - 0.018, 0, G).box(0.27, 0.062, 0.058, 0.3, y - 0.004, 0, F).xcyl(0.013, 0.013, 0.43, 0.57, y, 0, 6, G).xcyl(0.023, 0.023, 0.55, w.mx, y, 0, 6, { c: 0x3a382f }).box(0.21, 0.09, 0.04, -0.205, y - 0.03, 0, { ...F, taper: [1, 0.9] }).box(0.12, 0.06, 0.048, 0.05, y + 0.06, 0, { c: DARK }).box(0.012, 0.035, 0.035, 0.112, y + 0.062, 0, { c: 0x5a3a44, metal: 0.5, rough: 0.2 }).box(0.07, 0.03, 0.04, 0.36, y + 0.04, 0, { c: DARK });
    b.m = magM; b.box(0.058, 0.17, 0.03, 0.1, -0.055, 0, { c: 0x3a3833, rz: 0.12 }); b.m = 0;
  } else {
    const st = f === 'rebel' ? F : { c: 0x2a2c2d, rough: 0.7 }; b.box(0.28, 0.07, 0.05, 0.03, y - 0.015, 0, G).box(0.22, 0.065, 0.055, 0.28, y - 0.008, 0, st).xcyl(0.016, 0.016, 0.2, 0.42, y + 0.042, 0, 5, G).xcyl(0.013, 0.013, 0.38, 0.62, y, 0, 6, G).xcyl(0.019, 0.021, 0.61, w.mx, y, 0, 6, { c: DARK }).box(0.018, 0.06, 0.016, 0.54, y + 0.03, 0, G);
    b.extrude([[-0.1, y + 0.02], [-0.31, y - 0.005], [-0.31, y - 0.13], [-0.27, y - 0.13], [-0.11, y - 0.05]], 0.042, 0, 0, 0, st);
    if (f === 'east') b.box(0.1, 0.05, 0.045, 0.02, y + 0.055, 0, { c: DARK });
    b.m = magM; const mc = f === 'east' ? { c: 0x6b3f26, rough: 0.55 } : G; b.box(0.06, 0.1, 0.032, 0.115, -0.015, 0, { ...mc, rz: 0.18 }).box(0.058, 0.11, 0.031, 0.142, -0.105, 0, { ...mc, rz: 0.46 }); b.m = 0;
  }
}

function launcher(b: Sb, f: FactionId): void {
  b.on(B.launcher); const c = f === 'west' ? 0x857a56 : f === 'east' ? 0x424b35 : 0x4a4c48;
  if (f === 'rebel') { // sivri uçlu omuz roketi
    b.xcyl(0.036, 0.036, -0.42, 0.5, 0, 0, 7, { c, metal: 0.3, rough: 0.6 }).xcyl(0.05, 0.05, -0.12, 0.14, 0, 0, 7, { c: WOOD }).xcyl(0.075, 0.038, -0.55, -0.4, 0, 0, 8, { c: 0x3a3b38 }).box(0.04, 0.11, 0.034, 0.13, -0.075, 0, { c: WOOD, rz: 0.15 }).box(0.035, 0.1, 0.03, 0.31, -0.07, 0, { c: WOOD }).box(0.07, 0.07, 0.03, 0.16, 0.06, -0.05, { c: DARK }).xcyl(0.05, 0.05, 0.36, 0.41, 0, 0, 7, { c: 0xe6b13c, rough: 0.8 });
    b.m = M.hideBit(BIT.rocket); b.xcyl(0.03, 0.062, 0.48, 0.6, 0, 0, 8, { c: 0x5a6038 }).xcyl(0.062, 0.024, 0.6, 0.8, 0, 0, 8, { c: 0x5a6038 }).xcyl(0.024, 0.008, 0.8, 0.88, 0, 0, 6, { c: 0x8c7a40, metal: 0.4 }); b.m = 0; return;
  }
  b.xcyl(0.082, 0.082, -0.5, 0.8, 0, 0, 9, { c, rough: 0.7 }).box(0.04, 0.11, 0.036, 0.13, -0.12, 0, { c: DARK, rz: 0.15 }).box(0.04, 0.1, 0.036, 0.31, -0.115, 0, { c: DARK });
  if (f === 'west') b.box(0.09, 0.22, 0.22, 0.8, 0, 0, { c: 0x6a6146 }).box(0.09, 0.22, 0.22, -0.5, 0, 0, { c: 0x6a6146 }).box(0.24, 0.17, 0.13, 0.2, 0.02, -0.14, { c: 0x4e4a3a }).box(0.02, 0.09, 0.08, 0.32, 0.04, -0.14, { c: 0x35566b, metal: 0.5, rough: 0.2 }).xcyl(0.09, 0.09, 0.48, 0.54, 0, 0, 9, { c: 0x4fa8e0, rough: 0.8 });
  else b.xcyl(0.11, 0.11, 0.7, 0.84, 0, 0, 8, { c: 0x2f3628 }).xcyl(0.12, 0.09, -0.56, -0.4, 0, 0, 8, { c: 0x2f3628 }).box(0.2, 0.1, 0.12, 0.18, -0.06, -0.12, { c: 0x2c3027 }).xcyl(0.035, 0.035, 0.06, 0.34, 0.07, -0.13, 7, { c: DARK }).xcyl(0.09, 0.09, 0.46, 0.52, 0, 0, 9, { c: 0xe0523a, rough: 0.8 });
}

/** Eylem aletleri: tek ayrı geometri, yalnız alet tutan askerler için örneklenir (aSkin.w = alet maskesi). */
export function toolGeometry(): THREE.BufferGeometry {
  const b = new Sb(), t = (k: number, bone: number = B.tool) => b.on(bone, M.tool(k));
  t(Tool.Mag).box(0.058, 0.17, 0.034, 0, 0, 0, { c: 0x3a3833, rz: 0.12 }); t(Tool.BoxMag).box(0.14, 0.14, 0.12, 0, 0, 0, { c: 0x5a5136 });
  t(Tool.Grenade).ball(0.042, 0, 0, 0, { c: 0x4a5230 }).box(0.02, 0.05, 0.02, 0, 0.045, 0, { c: STEEL });
  t(Tool.Shovel).xcyl(0.017, 0.017, -0.52, 0.28, 0, 0, 6, { c: WOOD }).box(0.03, 0.03, 0.14, -0.53, 0, 0, { c: WOOD }).box(0.27, 0.022, 0.21, 0.39, 0.0, 0, { c: 0x6a6c6c, metal: 0.55, rough: 0.45 }).box(0.06, 0.02, 0.14, 0.545, 0, 0, { c: 0x6a6c6c, metal: 0.55, rough: 0.45 });
  t(Tool.Shovel, B.prop).ball(0.095, 0, 0, 0, { c: 0x5b4a35, jitter: 0.03, sy: 0.6 }, 0);
  t(Tool.Hammer).xcyl(0.016, 0.014, -0.06, 0.28, 0, 0, 5, { c: WOOD }).box(0.065, 0.19, 0.065, 0.28, 0, 0, { c: STEEL, metal: 0.5, rough: 0.45 });
  t(Tool.Hammer, B.prop).cyl(0.035, 0.035, 0.5, 5, 0, 0.2, 0, { c: 0x6b543b }).box(0.04, 0.12, 0.62, 0.05, 0.3, 0, { c: 0x7d6446, rx: 0.06 }).box(0.04, 0.12, 0.6, 0.05, 0.12, 0, { c: 0x6b543b, rx: -0.04 });
  t(Tool.Bag).box(0.27, 0.16, 0.44, 0, 0, 0, { c: 0x9d8a62, jitter: 0.018, taper: [0.85, 0.92] });
  t(Tool.Pad).box(0.13, 0.05, 0.13, 0, 0, 0, { c: 0xe9e9df, jitter: 0.01 }); t(Tool.Pad, B.prop).box(0.01, 0.01, 0.01, 0, 0, 0, { c: 0xe9e9df });
  t(Tool.Strap).box(0.46, 0.014, 0.05, 0.2, 0, 0, { c: WEB }).box(0.07, 0.03, 0.13, 0.0, 0, 0, { c: WEB });
  t(Tool.Ctrl).box(0.1, 0.05, 0.25, 0, 0, 0, { c: 0x2b2d30, taper: [0.8, 0.9] }).box(0.012, 0.09, 0.15, 0.06, 0.06, 0, { c: 0x7fb6c9, emis: 0.35, rz: -0.5 }).beam([0.04, 0.02, 0.1], [0.09, 0.2, 0.12], 0.007, 4, { c: DARK }).beam([0.04, 0.02, -0.1], [0.09, 0.2, -0.12], 0.007, 4, { c: DARK }); both(s => b.cyl(0.012, 0.012, 0.04, 5, -0.01, 0.04, 0.07 * s, { c: 0xb0b0a8 }));
  t(Tool.Shell).xcyl(0.02, 0.042, -0.16, 0.0, 0, 0, 7, { c: 0x5d6038 }).xcyl(0.042, 0.04, 0.0, 0.08, 0, 0, 7, { c: 0x5d6038 }).xcyl(0.04, 0.01, 0.08, 0.17, 0, 0, 7, { c: 0x9a7f36 }).box(0.06, 0.09, 0.008, -0.16, 0, 0, { c: DARK }).box(0.06, 0.008, 0.09, -0.16, 0, 0, { c: DARK });
  t(Tool.Ammo).box(0.2, 0.12, 0.1, 0, 0, 0, { c: 0x55603c }).box(0.1, 0.02, 0.03, 0, 0.075, 0, { c: DARK }).box(0.202, 0.03, 0.102, 0, 0.015, 0, { c: 0xc2a24a });
  return b.build();
}

/** Yere kurulu havan (asker yereli: MORTAR). */
export function mortarGeometry(): THREE.BufferGeometry {
  const g = new GeoBuilder(), { x, z, elev, len, base } = MORTAR, dx = Math.cos(elev), dy = Math.sin(elev), S = { c: 0x4a4d42, metal: 0.45, rough: 0.5 };
  const p = (t: number, s = 0): [number, number, number] => [x + dx * len * t, base + dy * len * t, z + s];
  g.cyl(0.2, 0.24, 0.05, 10, x - 0.02, 0.025, z, { c: 0x5a5b4e, metal: 0.4, rough: 0.6 }).cyl(0.06, 0.08, 0.07, 7, x, 0.07, z, S).beam(p(0), p(1), 0.05, 9, S).beam(p(0.93), p(1.0), 0.062, 9, { c: DARK }).beam(p(0.52), p(0.62), 0.064, 9, { c: DARK });
  for (const s of [-1, 1]) g.beam(p(0.57, 0.03 * s), [x + dx * len * 0.57 + 0.34, 0.03, z + 0.26 * s], 0.017, 5, { c: 0x3c3e36, metal: 0.4 }).box(0.09, 0.02, 0.07, x + dx * len * 0.57 + 0.34, 0.012, z + 0.26 * s, { c: 0x3c3e36 });
  g.beam([x + 0.3, 0.33, z - 0.14], [x + 0.3, 0.33, z + 0.14], 0.012, 4, { c: 0x3c3e36 }).box(0.07, 0.1, 0.05, x + dx * len * 0.66 - 0.02, base + dy * len * 0.66 + 0.03, z - 0.09, { c: DARK });
  // yanda mermi yığını
  for (const [a, h] of [[0, 0.045], [0.1, 0.045], [0.05, 0.125]]) { g.cyl(0.042, 0.042, 0.16, 7, 0.4, h, 0.3 + a, { c: 0x5d6038, rz: Math.PI / 2 }).cyl(0.01, 0.042, 0.09, 7, 0.525, h, 0.3 + a, { c: 0x9a7f36, rz: -Math.PI / 2 }).cyl(0.022, 0.022, 0.12, 5, 0.27, h, 0.3 + a, { c: DARK, rz: Math.PI / 2 }); }
  return g.build();
}

export interface Look { geo: THREE.BufferGeometry; heads: number }
export function buildLook(f: FactionId, role: Role): Look {
  hs = 1234 + role.length * 77 + f.length * 13; const b = new Sb(); body(b, f, role); vest(b, f, role); const heads = headgear(b, f, role); backGear(b, f, role); weapon(b, f, role); if (role === 'at') launcher(b, f); return { geo: b.build(), heads };
}
