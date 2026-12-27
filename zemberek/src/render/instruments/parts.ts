// Ortak parçalar: malzemeler, dişli, kurma kolu, kalak, perde takımı, nota sehpası (özgün).
import * as THREE from 'three';
import type { V3 } from '../../core/instruments';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { PAL } from '../shared/stage';
import { Tris, frame, gear, lathe, tube } from './curves';

export const M = {
  brass: { c: 0xe0a13a, metal: 0.92, rough: 0.24, paint: 0 }, brassIn: { c: 0xb87420, metal: 0.85, rough: 0.34, paint: 0 }, brassDk: { c: 0x8a5a1e, metal: 0.8, rough: 0.45, paint: 0 },
  silver: { c: 0xd3d8de, metal: 0.92, rough: 0.22, paint: 0 }, gilt: { c: 0xe6b14c, metal: 0.78, rough: 0.34, paint: 0 }, copper: { c: 0xc8683a, metal: 0.92, rough: 0.27, paint: 0 },
  ebony: { c: 0x17120f, metal: 0, rough: 0.34, paint: 0 }, grenadilla: { c: 0x1d1512, metal: 0.05, rough: 0.28, paint: 0 }, maroon: { c: 0x7a2413, metal: 0, rough: 0.25, paint: 0.3 },
  ivory: { c: PAL.ivory, metal: 0, rough: 0.45, paint: 0 }, walnut: { c: PAL.walnut, metal: 0, rough: 0.4, paint: 0.7 }, dark: { c: 0x120a05, metal: 0, rough: 0.9, paint: 0 },
  paper: { c: 0xf4ead2, metal: 0, rough: 0.9, paint: 0 }, felt: { c: 0xefe3cc, metal: 0, rough: 0.95, paint: 2 }, petrol: { c: PAL.petrolLight, metal: 0, rough: 0.35, paint: 0.2 },
} satisfies Record<string, PrimOpts>;

export const put = (g: GeoBuilder, geo: THREE.BufferGeometry, o: PrimOpts): GeoBuilder => g.add(geo, 0, 0, 0, o);
/** geometriyi (Y ekseni boyunca modellenmiş) o noktasına, y yönüne koy */
export const putAt = (g: GeoBuilder, geo: THREE.BufferGeometry, o: V3, y: V3, m: PrimOpts, z: V3 = Math.abs(y[2]) > 0.9 * Math.hypot(...y) ? [0, 1, 0] : [0, 0, 1]): GeoBuilder => put(g, geo.applyMatrix4(frame(o, y, z)), m);
export const inv = (m: THREE.Matrix4, p: V3): V3 => { const v = new THREE.Vector3(...p).applyMatrix4(m.clone().invert()); return [v.x, v.y, v.z]; };

/** Kesitler arası düz yüzlü gövde (kapaklı). Kesitler +ilerleme yönünden bakınca saat yönünün tersine. */
export function loft(S: V3[][]): THREE.BufferGeometry {
  const t = new Tris(), P = S.map(s => s.map(p => new THREE.Vector3(...p))), n = P[0].length;
  for (let k = 0; k < P.length - 1; k++) for (let j = 0; j < n; j++) { const i = (j + 1) % n; t.quad(P[k][j], P[k][i], P[k + 1][i], P[k + 1][j]); }
  const e = P.length - 1; for (let j = 1; j < n - 1; j++) { t.tri(P[0][0], P[0][j + 1], P[0][j]); t.tri(P[e][0], P[e][j], P[e][j + 1]); }
  return t.geo();
}
/** Y boyunca dikdörtgen kesit: [y, genişlik, z alt, z üst] */
export const planks = (s: [number, number, number, number][]): THREE.BufferGeometry => loft(s.map(([y, w, z0, z1]): V3[] => [[-w / 2, y, z0], [-w / 2, y, z1], [w / 2, y, z1], [w / 2, y, z0]]));

/** Minik pirinç dişli: ekseni dir */
export const cog = (g: GeoBuilder, o: V3, dir: V3, r: number, n = 8, d = r * 0.3, m: PrimOpts = M.brass): GeoBuilder => put(g, gear(r, n, d).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).applyMatrix4(frame(o, dir, Math.abs(dir[2]) > 0.9 * Math.hypot(...dir) ? [0, 1, 0] : [0, 0, 1])), m);
/** Kelebek kurma kolu: o'dan dir boyunca mil, ucunda iki halka */
export function windKey(g: GeoBuilder, o: V3, dir: V3, s: number, m: PrimOpts = M.brass, z?: V3): GeoBuilder {
  const w = s * 0.42; putAt(g, tube([[0, 0, 0], [0, s * 0.75, 0]], s * 0.09, { seg: 5, poly: true }), o, dir, m, z);
  for (const k of [-1, 1]) putAt(g, tube([[0, s * 0.7, 0], [k * w, s * 0.62, 0], [k * w * 1.75, s * 0.95, 0], [k * w * 0.9, s * 1.25, 0]], s * 0.085, { seg: 4, sub: 1, closed: true }), o, dir, m, z);
  return g;
}

/** Pirinç kalak: köken boğaz, Y ağza doğru. Dış + kıvrık kenar + iç yüz + karanlık dip. */
export function bell(g: GeoBuilder, o: V3, y: V3, rT: number, rB: number, len: number, seg = 18, steps = 6, pow = 3, m: PrimOpts = M.brass, z?: V3): GeoBuilder {
  const f = (u: number) => rT + (rB - rT) * (0.18 * u + 0.82 * Math.pow(u, pow)), us = Array.from({ length: steps + 1 }, (_, i) => 1 - Math.pow(1 - i / steps, 1.6)), th = Math.min(0.004, rT * 0.2);
  const out = us.map((u): [number, number] => [f(u), u * len]), bead = rB * 0.03, din = 0.3;
  putAt(g, lathe([...out, [rB + bead, len + bead * 0.4], [rB, len + bead * 1.6], [rB - bead, len + bead]], seg), o, y, m, z);
  const inn = us.filter(u => u >= din).reverse().map((u): [number, number] => [f(u) - th, u * len + bead * (u === 1 ? 1 : 0)]);
  putAt(g, lathe([...inn, [f(din) - th, din * len]], seg), o, y, { ...M.brassIn, ...(m === M.silver ? M.silver : {}) }, z);
  return putAt(g, lathe([[f(din), din * len + 0.001], [0, din * len + 0.001]], seg), o, y, M.dark, z);
}

/** Perde kapakları + miller: Y boyunca; a = açı (0 = +Z, + = +X tarafı) */
export function keywork(g: GeoBuilder, rBody: number, cups: [y: number, r: number, a: number][], rods: [y0: number, y1: number, a: number][], m: PrimOpts = M.silver, seg = 7): GeoBuilder {
  const at = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  for (const [y, r, a] of cups) { const h = r * 0.45, n: V3 = [Math.sin(a), 0, Math.cos(a)]; putAt(g, lathe([[r * 0.82, 0], [r, h * 0.7], [0, h]], seg), at(a, rBody, y), n, m, [0, 1, 0]); }
  for (const [y0, y1, a] of rods) {
    const R = rBody + 0.0055; put(g, tube([at(a, R, y0), at(a, R, y1)], 0.0022, { seg: 4, poly: true, caps: true }), m);
    for (const y of [y0, (y0 + y1) / 2, y1]) put(g, tube([at(a, rBody * 0.8, y), at(a, R + 0.003, y)], 0.003, { seg: 4, poly: true, caps: true }), m);
    for (const [cy, cr, ca] of cups) if (cy > y0 && cy < y1) put(g, tube([at(a, R, cy), at((a + ca) / 2, R + 0.003, cy), at(ca, rBody + cr * 0.4, cy)], 0.0018, { seg: 3, poly: true }), m);
  }
  return g;
}

/** Nota sehpası: ince pirinç, lir sırtlı. (x,z) ayak yeri; yaw masanın dönüşü (0 = kâğıt müzisyene, -Z'ye bakar); h = masa ortası yüksekliği */
export function musicStand(g: GeoBuilder, x: number, z: number, yaw = 0, h = 0.8, w = 0.38): GeoBuilder {
  const B = M.brass, T = (p: V3[], r: number, o = {}) => put(g, tube(p, r, { seg: 4, sub: 2, ...o }), B);
  g.push(x, 0, z, yaw);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI, s = Math.sin(a), c = Math.cos(a); T([[0, 0.12, 0], [s * 0.06, 0.09, c * 0.06], [s * 0.13, 0.006, c * 0.13]], 0.006, { sub: 1, seg: 3 }); }
  putAt(g, lathe([[0.006, 0.05], [0.014, 0.1], [0.0065, 0.14], [0.0065, h * 0.52], [0.013, h * 0.55], [0.005, h * 0.6], [0.005, h - 0.02]], 5), [0, 0, 0], [0, 1, 0], B);
  g.box(0.03, 0.016, 0.004, 0.022, h * 0.55, 0, { ...B, taper: [1.3, 1] });
  g.push(0, h, 0, 0, 0.42);                         // üst kenar ileri (şefe) yatar
  const H = 0.125, y0 = -H, W = w / 2;
  put(g, tube([[-W, y0, -0.018], [W, y0, -0.018]], 0.004, { seg: 4, poly: true, caps: true }), B); g.box(w * 0.94, 0.003, 0.022, 0, y0 - 0.002, -0.008, B);
  for (const k of [-1, 1]) T([[0, y0, 0.004], [k * W * 0.5, y0 + 0.035, 0.004], [k * W * 0.42, 0.02, 0.004], [k * W * 0.62, H * 0.85, 0.004], [k * W * 0.86, H * 0.72, 0.004]], 0.0045, { seg: 3 });
  for (const k of [-0.16, 0.16]) put(g, tube([[k * W, y0, 0.004], [k * W, H * 0.7, 0.004]], 0.002, { seg: 3, poly: true }), B);
  T([[-W * 0.44, H * 0.4, 0.004], [W * 0.44, H * 0.4, 0.004]], 0.004, { poly: true });
  // açık nota: hafif V iki yaprak
  for (const k of [-1, 1]) {
    g.push(k * W * 0.44, 0.006, -0.008, k * 0.1); g.box(W * 0.88, H * 1.8, 0.0025, 0, 0, 0, M.paper);
    const t = new Tris(); for (let l = 0; l < 5; l++) { const y = H * (0.66 - l * 0.32), a = W * 0.36, q = (u: number, v: number) => new THREE.Vector3(u, v, -0.0022); t.quad(q(-a, y), q(-a, y + 0.009), q(a, y + 0.009), q(a, y)); } put(g, t.geo(), { c: 0x5b5348, rough: 1, metal: 0, paint: 0 }); g.pop();
  }
  return g.pop().pop();
}
