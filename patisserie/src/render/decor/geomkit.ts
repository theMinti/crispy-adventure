// Süsleme geometrisi çekirdeği: ızgara yüzey, süpürme (sweep), duy profilleri, gürültü. Bütün kod özgün.
import * as THREE from 'three';
import { clamp, lerp } from '../../core/rng';

// ── gürültü ──
const h3 = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** değer gürültüsü 0..1 */
export function noise(x: number, y = 0, z = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let a = x - xi, b = y - yi, c = z - zi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const l = lerp; return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), a), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), a), b), l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), a), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), a), b), c);
}
/** işaretli, iki oktav: yaklaşık -1..1 */
export const wob = (x: number, y = 0, z = 0) => (noise(x, y, z) * 2 - 1) * 0.67 + (noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 2 - 1) * 0.33;

// ── tampon ──
/** Birleşik geometri biriktirici: konum, normal, köşe rengi (cs=4 ise alfa) */
export class Buf {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  constructor(public cs: 3 | 4 = 3) {}
  get n() { return this.pos.length / 3; }
  /** nu×nv ızgara. Normal = du×dv. Çakışık komşu köşeler keskin kıvrım (crease) sayılır. skip[j]: j→j+1 şeridi çizilmez */
  grid(nu: number, nv: number, P: ArrayLike<number>, col: (i: number, j: number, out: number[]) => void, o: { wrapU?: boolean; wrapV?: boolean; skip?: boolean[]; flip?: boolean } = {}) {
    const base = this.n, N = gridNormals(nu, nv, P, !!o.wrapU, !!o.wrapV), c = [1, 1, 1, 1], s = o.flip ? -1 : 1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = (i * nv + j) * 3; this.pos.push(P[k], P[k + 1], P[k + 2]); this.nor.push(N[k] * s, N[k + 1] * s, N[k + 2] * s); c[0] = c[1] = c[2] = c[3] = 1; col(i, j, c); this.col.push(c[0], c[1], c[2]); if (this.cs === 4) this.col.push(c[3]); }
    const iu = o.wrapU ? nu : nu - 1, jv = o.wrapV ? nv : nv - 1, same = (a: number, b: number) => Math.abs(P[a * 3] - P[b * 3]) + Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) + Math.abs(P[a * 3 + 2] - P[b * 3 + 2]) < 1e-7;
    const t = (x: number, y: number, z: number) => { if (same(x, y) || same(y, z) || same(x, z)) return; if (o.flip) this.idx.push(base + x, base + z, base + y); else this.idx.push(base + x, base + y, base + z); };
    for (let i = 0; i < iu; i++) for (let j = 0; j < jv; j++) { if (o.skip?.[j]) continue; const i1 = (i + 1) % nu, j1 = (j + 1) % nv, a = i * nv + j, b = i1 * nv + j, d = i * nv + j1, e = i1 * nv + j1; t(a, b, e); t(a, e, d); }
    return this;
  }
  /** merkezi kesik bölgeye düşen üçgenleri atar */
  drop(isVoid: ((x: number, z: number) => boolean) | null) { if (!isVoid) return this; const p = this.pos, o: number[] = []; for (let i = 0; i < this.idx.length; i += 3) { const a = this.idx[i] * 3, b = this.idx[i + 1] * 3, c = this.idx[i + 2] * 3; if (!isVoid((p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3)) o.push(this.idx[i], this.idx[i + 1], this.idx[i + 2]); } this.idx = o; return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, this.cs)); const uv = new Float32Array(this.n * 2); for (let i = 0; i < this.n; i++) { uv[i * 2] = this.pos[i * 3] * 10 + 0.5; uv[i * 2 + 1] = this.pos[i * 3 + 2] * 10 + 0.5; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
  /** from köşesinden sona kadarını dönüştürür */
  transform(m: THREE.Matrix4, from = 0) { const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = from; i < this.n; i++) { v.fromArray(this.pos, i * 3).applyMatrix4(m).toArray(this.pos, i * 3); v.fromArray(this.nor, i * 3).applyMatrix3(nm).normalize().toArray(this.nor, i * 3); } return this; }
}
function gridNormals(nu: number, nv: number, P: ArrayLike<number>, wu: boolean, wv: boolean) {
  const N = new Float32Array(nu * nv * 3), eps = 1e-14; const d2 = (a: number, b: number) => (P[a] - P[b]) ** 2 + (P[a + 1] - P[b + 1]) ** 2 + (P[a + 2] - P[b + 2]) ** 2;
  const pr = (q: number, n: number, w: boolean) => (q > 0 ? q - 1 : w ? n - 1 : q), nx = (q: number, n: number, w: boolean) => (q < n - 1 ? q + 1 : w ? 0 : q);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const k = (i * nv + j) * 3; let a = (pr(i, nu, wu) * nv + j) * 3, b = (nx(i, nu, wu) * nv + j) * 3, c = (i * nv + pr(j, nv, wv)) * 3, d = (i * nv + nx(j, nv, wv)) * 3;
    if (d2(a, k) < eps) a = k; if (d2(b, k) < eps) b = k; if (d2(c, k) < eps) c = k; if (d2(d, k) < eps) d = k;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l > 1e-13) { N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; }
  }
  const zero = (k: number) => N[k] === 0 && N[k + 1] === 0 && N[k + 2] === 0;
  for (let i = 0; i < nu; i++) { let any = false; for (let j = 0; j < nv && !any; j++) any = zero((i * nv + j) * 3); if (!any) continue; for (const i1 of [i + 1, i - 1]) { if (i1 < 0 || i1 >= nu) continue; let x = 0, y = 0, z = 0; for (let j = 0; j < nv; j++) { const k = (i1 * nv + j) * 3; x += N[k]; y += N[k + 1]; z += N[k + 2]; } const l = Math.hypot(x, y, z); if (l < 1e-6) continue; for (let j = 0; j < nv; j++) { const k = (i * nv + j) * 3; if (zero(k)) { N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; } } break; } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = (i * nv + j) * 3; if (!zero(k)) continue; const q = (i * nv + (j ? j - 1 : Math.min(1, nv - 1))) * 3; if (zero(q)) N[k + 1] = 1; else { N[k] = N[q]; N[k + 1] = N[q + 1]; N[k + 2] = N[q + 2]; } }
  return N;
}

// ── duy profilleri ── (x: yan, y: yukarı; birim yarıçap, saat yönünün tersi)
export interface Profile { x: number[]; y: number[]; /** 0 sırt .. 1 yiv dibi */ ao: number[]; skip: boolean[] }
const close = (x: number[], y: number[], ao: number[]): Profile => ({ x, y, ao, skip: x.map((_, i) => { const j = (i + 1) % x.length; return Math.abs(x[i] - x[j]) + Math.abs(y[i] - y[j]) < 1e-9; }) });
/** Yıldız duy: loplar yuvarlak, yivler keskin (yiv noktası çift köşe) */
export function starProfile(n = 6, depth = 0.36, per = 4, soft = 0.7): Profile {
  const x: number[] = [], y: number[] = [], ao: number[] = []; const put = (a: number, r: number, o: number) => { x.push(Math.cos(a) * r); y.push(Math.sin(a) * r); ao.push(o); };
  for (let k = 0; k < n; k++) { const a0 = (k / n) * Math.PI * 2; put(a0, 1 - depth, 1); for (let i = 1; i < per; i++) { const t = i / per, s = Math.sin(t * Math.PI) ** soft; put(a0 + (t / n) * Math.PI * 2, 1 - depth * (1 - s), (1 - s) * 0.75); } put(((k + 1) % n / n) * Math.PI * 2, 1 - depth, 1); }
  return close(x, y, ao);
}
export function roundTip(n = 12, flat = 1): Profile { const x: number[] = [], y: number[] = [], ao: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; x.push(Math.cos(a)); y.push(Math.sin(a) * flat); ao.push(0); } return close(x, y, ao); }
/** Gül yaprağı duyu: bir ucu kalın, bir ucu ince şerit */
export const petalTip = (): Profile => close([1.25, 0.6, -0.1, -0.8, -1.25, -0.8, -0.1, 0.7], [0.16, 0.22, 0.3, 0.34, 0.1, -0.12, -0.16, -0.08], [0, 0.1, 0.15, 0.1, 0.1, 0.5, 0.6, 0.4]);
/** Yaprak duyu: V kesit, ortada keskin damar */
export const leafTip = (): Profile => close([1.2, 0.7, 0.28, 0, 0, -0.28, -0.7, -1.2, -0.7, 0, 0.7], [0.5, 0.42, 0.3, 0.05, 0.05, 0.3, 0.42, 0.5, 0.05, -0.25, 0.05], [0, 0.05, 0.25, 1, 1, 0.25, 0.05, 0, 0.6, 0.8, 0.6]);

// ── yol ve çerçeve ──
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Catmull-Rom ile yumuşatıp yaklaşık eşit aralıkla örnekler */
export function spline(pts: THREE.Vector3[], step: number): THREE.Vector3[] {
  if (pts.length < 2) return pts.slice(); if (pts.length === 2) { const n = Math.max(1, Math.round(pts[0].distanceTo(pts[1]) / step)); return Array.from({ length: n + 1 }, (_, i) => pts[0].clone().lerp(pts[1], i / n)); }
  const closed = pts[0].distanceTo(pts[pts.length - 1]) < 1e-6 && pts.length > 3, c = new THREE.CatmullRomCurve3(closed ? pts.slice(0, -1) : pts, closed, 'centripetal'); return c.getSpacedPoints(Math.max(2, Math.round(c.getLength() / step)));
}
export interface Ring { p: THREE.Vector3; /** yarıçap */ r: number; twist?: number; up?: THREE.Vector3; /** ek karartma */ ao?: number }
/** y: köşe yüksekliği */
export type Shade = (ao: number, r: Ring, i: number, j: number, out: number[], y: number) => void;
const T = V(), S = V(), U = V(), A = V(), B = V();
/** Halkaları profille süpürür. up verilirse ona, verilmezse taşınan çerçeveye uyar. */
export function sweep(b: Buf, rings: Ring[], prof: Profile, shade: Shade, o: { closed?: boolean; up0?: THREE.Vector3; mod?: (i: number, j: number) => number } = {}) {
  const nu = rings.length, nv = prof.x.length, P = new Float32Array(nu * nv * 3), up = (o.up0 ?? V(0, 1, 0)).clone(); if (nu < 2) return b;
  for (let i = 0; i < nu; i++) {
    const R = rings[i]; A.copy(rings[i > 0 ? i - 1 : o.closed ? nu - 1 : 0].p); B.copy(rings[i < nu - 1 ? i + 1 : o.closed ? 0 : nu - 1].p); T.subVectors(B, A); if (T.lengthSq() < 1e-14) T.set(0, 1, 0.001); T.normalize();
    if (R.up) { U.copy(R.up).addScaledVector(T, -T.dot(R.up)); if (U.lengthSq() > 0.02) up.copy(U.normalize()); } U.copy(up).addScaledVector(T, -T.dot(up)); if (U.lengthSq() < 1e-6) { U.set(1, 0, 0).addScaledVector(T, -T.x); if (U.lengthSq() < 1e-3) U.set(0, 0, 1).addScaledVector(T, -T.z); } U.normalize(); up.copy(U); S.crossVectors(T, U);
    const c = Math.cos(R.twist ?? 0), s = Math.sin(R.twist ?? 0);
    for (let j = 0; j < nv; j++) { const m = R.r * (o.mod ? o.mod(i, j) : 1), x = (prof.x[j] * c - prof.y[j] * s) * m, y = (prof.x[j] * s + prof.y[j] * c) * m, k = (i * nv + j) * 3; P[k] = R.p.x + S.x * x + U.x * y; P[k + 1] = R.p.y + S.y * x + U.y * y; P[k + 2] = R.p.z + S.z * x + U.z * y; }
  }
  return b.grid(nu, nv, P, (i, j, out) => shade(prof.ao[j], rings[i], i, j, out, P[(i * nv + j) * 3 + 1]), { wrapU: o.closed, wrapV: true, skip: prof.skip });
}
// ── renk ──
/** Yiv gölgesi: krema gölgede griye değil kendi rengine doyar (ışık içerden seker). out = tabana çarpan */
export function creamTint(color: THREE.ColorRepresentation) { const c = new THREE.Color(color), g = [c.r, c.g, c.b].map(v => 0.5 + 0.3 * v); return (ao: number, out: number[], k = 1) => { const a = clamp(ao) * k; for (let i = 0; i < 3; i++) out[i] = 1 - a * (1 - g[i]); }; }
/** renk → taban üstüne çarpan (vertexColors taban renkle çarpılır) */
export const ratio = (to: THREE.ColorRepresentation, base: THREE.ColorRepresentation) => { const a = new THREE.Color(to), b = new THREE.Color(base); return [a.r / Math.max(b.r, 0.02), a.g / Math.max(b.g, 0.02), a.b / Math.max(b.b, 0.02)].map(v => Math.min(v, 3)); };
export const mix3 = (o: number[], t: ArrayLike<number>, k: number) => { o[0] += (t[0] - o[0]) * k; o[1] += (t[1] - o[1]) * k; o[2] += (t[2] - o[2]) * k; };
export const lin = (c: THREE.ColorRepresentation) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
