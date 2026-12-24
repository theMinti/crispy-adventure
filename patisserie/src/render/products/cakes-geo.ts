// Kek gövdeleri için geometri araçları: gürültü, açık/kapalı kutupsal gövde, maskeli ızgara gövde, CPU morph.
import * as THREE from 'three';

/** Gövde biçimini süren pişme değişkenleri */
export interface P { rise: number; sink: number; crack: number }
export type RGB = [number, number, number];
export const TAU = Math.PI * 2;
export const gauss = (x: number, s: number) => Math.exp(-(x * x) / (s * s));

// ── gürültü (değer gürültüsü + hücresel) ──
const h3 = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** -1..1 */
export function noise(x: number, y: number, z = 0): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h3(X, Y, Z), h3(X + 1, Y, Z), u), l(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v), l(l(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), l(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
}
export const fbm = (x: number, y: number, z = 0) => noise(x, y, z) * 0.57 + noise(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.15;
/** Hücresel gürültü: [F1, F2, hücre rastgelesi] */
export function cell(x: number, y: number, seed: number): [number, number, number] {
  const X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const px = X + i, py = Y + j, d = Math.hypot(px + h3(px, py, seed) - x, py + h3(px, py, seed + 7) - y); if (d < a) { b = a; a = d; id = h3(px, py, seed + 3); } else if (d < b) b = d; }
  return [a, b, id];
}
/** d: kenara uzaklık, b: yuvarlatma yarıçapı → yükseklikten düşülecek pay */
export const bevelDrop = (d: number, b: number) => (d >= b ? 0 : b - Math.sqrt(Math.max(0, b * b - (b - d) * (b - d))));

// ── dizinli geometri kurucu ──
export class GB {
  pos: number[] = []; col: number[] = []; idx: number[] = [];
  v(x: number, y: number, z: number, c?: RGB | number): number { this.pos.push(x, y, z); if (c === undefined) this.col.push(1, 1, 1); else if (typeof c === 'number') this.col.push(c, c, c); else this.col.push(c[0], c[1], c[2]); return this.pos.length / 3 - 1; }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  /** a b c d saat yönünün tersine */
  quad(a: number, b: number, c: number, d: number, flip = false) { if (flip) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3)); g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
  /** Keskin kırıklı (kâğıt); mix: yumuşak normalden pay */
  buildFlat(mix = 0): THREE.BufferGeometry {
    const s = this.build(), g = s.toNonIndexed(), n0 = g.attributes.normal.array.slice(); s.dispose(); g.computeVertexNormals(); const n = g.attributes.normal.array; if (mix > 0) for (let i = 0; i < n.length; i++) n[i] = n[i] * (1 - mix) + n0[i] * mix; return g;
  }
}

/** Aynı topolojiyi farklı pişme değerleriyle kuran işlevden, hedefler arası ucuz CPU morph. Hedefler ancak ilk değişimde kurulur. */
export class MorphGeo {
  geo: THREE.BufferGeometry; private t: { base: Float32Array; d: Float32Array[] }[] | null = null; private cur: P;
  constructor(private make: (p: P) => THREE.BufferGeometry, p: P) { this.cur = { ...p }; this.geo = make(p); }
  set(p: P) {
    const c = this.cur, names = ['position', 'normal', 'color']; if (Math.abs(p.rise - c.rise) + Math.abs(p.sink - c.sink) + Math.abs(p.crack - c.crack) < 0.002) return; c.rise = p.rise; c.sink = p.sink; c.crack = p.crack;
    if (!this.t) {
      const G = [{ rise: 0, sink: 0, crack: 0 }, { rise: 1, sink: 0, crack: 0 }, { rise: 1, sink: 1, crack: 0 }, { rise: 1, sink: 0, crack: 1 }].map(this.make);
      this.t = names.map(n => { const a = G.map(g => g.attributes[n].array as Float32Array), sub = (x: Float32Array, y: Float32Array) => x.map((v, i) => v - y[i]); return { base: a[0], d: [sub(a[1], a[0]), sub(a[2], a[1]), sub(a[3], a[1])] }; });
      for (const n of names) (this.geo.attributes[n] as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); G.forEach(g => g.dispose());
    }
    for (let ti = 0; ti < 3; ti++) { const a = this.geo.attributes[names[ti]] as THREE.BufferAttribute, o = a.array as Float32Array, { base, d } = this.t[ti], x = d[0], y = d[1], z = d[2], r = p.rise, s = p.sink, k = p.crack; for (let i = 0; i < o.length; i++) o[i] = base[i] + x[i] * r + y[i] * s + z[i] * k; a.needsUpdate = true; }
    this.geo.computeBoundingSphere(); this.geo.boundingBox = null;
  }
  dispose() { this.geo.dispose(); }
}

// ── kutupsal gövde ── açı θ: x=r cosθ, z=r sinθ
export interface Round {
  /** gövdenin bulunduğu yay; null: tam */ arc: [number, number] | null; /** tam çemberdeki bölüm sayısı */ nT: number;
  /** üst halka oranları, 1'den 0'a (son 0 merkez) */ rings: number[]; /** yan sıra sayısı */ side: number;
  R(a: number, t: number): number; /** üst yüzey (f: 0 merkez, 1 kenar) */ H(f: number, a: number): number; /** alt yüzey */ B?(f: number, a: number): number;
  col?(f: number, a: number, t: number, top: boolean): RGB | number; faceCol?(f: number, t: number): RGB | number; /** yüzey kabartısı (m) */ faceBump?(f: number, t: number): number;
}
export const ringsFor = (R: number, b: number, n: number): number[] => { const o = [0, 0.06, 0.22, 0.52, 1].map(k => 1 - (k * b) / R), last = o[o.length - 1]; for (let i = 1; i <= n; i++) o.push(i === n ? 0 : last * (1 - i / n)); return o; };
const angles = (o: { arc: [number, number] | null; nT: number }) => { const [a0, a1] = o.arc ?? [0, TAU], n = Math.max(4, Math.round((o.nT * (a1 - a0)) / TAU)); return { n, closed: !o.arc, A: Array.from({ length: n + (o.arc ? 1 : 0) }, (_, i) => a0 + ((a1 - a0) * i) / n) }; };
/** Üst + yan kabuk (top=false: yalnız yan) */
export function roundSkin(g: GB, o: Round, top = true) {
  const { n, closed, A } = angles(o), C = o.col ?? (() => 1), B = o.B ?? (() => 0), m = A.length, nx = (i: number) => (closed ? (i + 1) % n : i + 1);
  let prev = A.map(a => { const r = o.R(a, 1); return g.v(r * Math.cos(a), o.H(1, a), r * Math.sin(a), C(1, a, 1, true)); }); const edge = prev;
  if (top) for (let k = 1; k < o.rings.length; k++) {
    const f = o.rings[k];
    if (f <= 1e-6) { let y = 0; for (const a of A) y += o.H(0, a); const c = g.v(0, y / m, 0, C(0, 0, 1, true)); for (let i = 0; i < n; i++) g.tri(c, prev[nx(i)], prev[i]); break; }
    const row = A.map(a => { const r = o.R(a, 1) * f; return g.v(r * Math.cos(a), o.H(f, a), r * Math.sin(a), C(f, a, 1, true)); }); for (let i = 0; i < n; i++) g.quad(row[i], row[nx(i)], prev[nx(i)], prev[i]); prev = row;
  }
  let up = edge; for (let k = 1; k <= o.side; k++) { const t = 1 - k / o.side, row = A.map(a => { const r = o.R(a, t), b = B(1, a); return g.v(r * Math.cos(a), b + (o.H(1, a) - b) * t, r * Math.sin(a), C(1, a, t, false)); }); for (let i = 0; i < n; i++) g.quad(up[i], up[nx(i)], row[nx(i)], row[i]); up = row; }
}
/** Yayın iki ucundaki kesit yüzleri */
export function roundFaces(g: GB, o: Round, nr = 22, ny = 10) {
  if (!o.arc) return; const B = o.B ?? (() => 0), C = o.faceCol ?? (() => 1);
  const F = [...Array.from({ length: nr }, (_, i) => (i / nr) * 0.955), 0.955, 0.975, 0.99, 1];
  o.arc.forEach((a, e) => {
    const s = e ? 1 : -1, tx = -Math.sin(a) * s, tz = Math.cos(a) * s, id: number[][] = [];
    for (const f of F) { const col: number[] = []; for (let j = 0; j <= ny; j++) { const t = j / ny, b = B(f, a), y = b + (o.H(f, a) - b) * t, r = f * o.R(a, t), k = o.faceBump && j && j < ny && f > 0.02 && f < 0.98 ? o.faceBump(f + e * 7, t) : 0; col.push(g.v(r * Math.cos(a) + tx * k, y, r * Math.sin(a) + tz * k, C(f, t))); } id.push(col); }
    for (let i = 0; i < F.length - 1; i++) for (let j = 0; j < ny; j++) g.quad(id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1], !e);
  });
}
/** Kapalı/açık yayda profil süpürme: pt(θ, k) → [r, y]; profil dışarıdan bakınca alttan üste gider */
export function sweep(g: GB, arc: [number, number] | null, nT: number, nk: number, pt: (a: number, k: number) => [number, number], col: (a: number, k: number) => RGB | number = () => 1) {
  const { n, closed, A } = angles({ arc, nT }); let prev: number[] | null = null;
  for (let k = 0; k < nk; k++) { const row = A.map(a => { const [r, y] = pt(a, k); return g.v(r * Math.cos(a), y, r * Math.sin(a), col(a, k)); }); if (prev) for (let i = 0; i < n; i++) { const q = closed ? (i + 1) % n : i + 1; g.quad(row[i], row[q], prev[q], prev[i]); } prev = row; }
}

// ── maskeli ızgara gövde (tepsi kekleri) ──
export interface Rect {
  w: number; d: number; /** plan köşe yarıçapı */ c: number; xs: number[]; zs: number[]; /** hücre var mı (hücre merkezi) */ on(x: number, z: number): boolean; H(x: number, z: number): number;
  /** t yüksekliğinde plan ölçeği */ taper(t: number): number; rows: number; col?(x: number, z: number, t: number, wall: boolean): RGB | number; faceCol?(u: number, t: number): RGB | number; faceBump?(u: number, t: number, k: number): number;
}
/** Köşeleri yuvarlatılmış dikdörtgende kenara uzaklık */
export const rectEdge = (x: number, z: number, w: number, d: number, c: number) => { const qx = Math.abs(x) - (w / 2 - c), qz = Math.abs(z) - (d / 2 - c); return c - (qx > 0 && qz > 0 ? Math.hypot(qx, qz) : Math.max(qx, qz)); };
/** Koniklik yalnız uçlarda uygulanır; ortadaki kesik düzlemler dik kalır */
const nar = (v: number, h: number, s: number) => { const k = Math.min(1, Math.max(0, (Math.abs(v) / h - 0.72) / 0.28)); return v * (1 - (1 - s) * k * k * (3 - 2 * k)); };
const squash = (x: number, z: number, o: Rect): [number, number] => { const ax = o.w / 2 - o.c, az = o.d / 2 - o.c, dx = Math.abs(x) - ax, dz = Math.abs(z) - az; if (dx <= 0 || dz <= 0) return [x, z]; const k = Math.max(dx, dz) / Math.hypot(dx, dz); return [Math.sign(x) * (ax + dx * k), Math.sign(z) * (az + dz * k)]; };
/** [-w/2, w/2] ızgarası: kenarlarda bevel, verilen çizgilerin iki yanında dar aralık */
export function axis(w: number, n: number, b: number, cuts: { x: number; g: number[] }[] = []): number[] {
  const h = w / 2, s = new Set<number>(), add = (x: number) => s.add(Math.round(x * 1e6) / 1e6); for (const k of [0, 0.06, 0.22, 0.52, 1]) { add(-h + k * b); add(h - k * b); }
  const near = (x: number) => cuts.some(c => Math.abs(x - c.x) < Math.max(0, ...c.g) + (w / n) * 0.35); for (let i = 1; i < n; i++) { const x = -h + (w * i) / n; if (Math.abs(x) < h - b * 1.3 && !near(x)) add(x); } for (const c of cuts) { add(c.x); for (const k of c.g) { add(c.x - k); add(c.x + k); } } return [...s].sort((a, z) => a - z);
}
/** skin: üst + dış yanlar; face: maske içindeki kesik yüzler */
export function rectBody(skin: GB, face: GB, o: Rect) {
  const { xs, zs } = o, I = xs.length, J = zs.length, top = new Map<number, number>(), wall = new Map<string, number>(), C = o.col ?? (() => 1), FC = o.faceCol ?? (() => 1), on = (i: number, j: number) => i >= 0 && j >= 0 && i < I - 1 && j < J - 1 && o.on((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
  const T = (i: number, j: number) => { const k = i * J + j; let v = top.get(k); if (v === undefined) { const [x, z] = squash(xs[i], zs[j], o); v = skin.v(x, o.H(x, z), z, C(x, z, 1, false)); top.set(k, v); } return v; };
  const W = (i: number, j: number, r: number) => { if (!r) return T(i, j); const k = `${i},${j},${r}`; let v = wall.get(k); if (v === undefined) { const [x, z] = squash(xs[i], zs[j], o), t = 1 - r / o.rows, s = o.taper(t); v = skin.v(nar(x, o.w / 2, s), o.H(x, z) * t, nar(z, o.d / 2, s), C(x, z, t, true)); wall.set(k, v); } return v; };
  for (let i = 0; i < I - 1; i++) for (let j = 0; j < J - 1; j++) if (on(i, j)) skin.quad(T(i, j), T(i, j + 1), T(i + 1, j + 1), T(i + 1, j));
  // kesik yüz: her düzlem kendi köşelerini kullanır (keskin kenar)
  const cut = new Map<string, number>(), F = (i: number, j: number, r: number, ax: number, sg: number) => { const k = `${ax}${sg},${i},${j},${r}`; let v = cut.get(k); if (v === undefined) { const [x, z] = squash(xs[i], zs[j], o), t = 1 - r / o.rows, s = o.taper(t), u = ax ? x : z, b = o.faceBump && r && r < o.rows && +on(i, j) + +on(i - 1, j) + +on(i, j - 1) + +on(i - 1, j - 1) === 2 ? o.faceBump(u, t, (ax ? z : x) + sg) * sg : 0; v = ax ? face.v(nar(x, o.w / 2, s), o.H(x, z) * t, z + b, FC(u, t)) : face.v(x + b, o.H(x, z) * t, nar(z, o.d / 2, s), FC(u, t)); cut.set(k, v); } return v; };
  const seg = (i0: number, j0: number, i1: number, j1: number, outer: boolean, ax: number, sg: number) => { for (let r = 0; r < o.rows; r++) if (outer) skin.quad(W(i0, j0, r), W(i0, j0, r + 1), W(i1, j1, r + 1), W(i1, j1, r)); else face.quad(F(i0, j0, r, ax, sg), F(i0, j0, r + 1, ax, sg), F(i1, j1, r + 1, ax, sg), F(i1, j1, r, ax, sg)); };
  for (let i = 0; i < I - 1; i++) for (let j = 0; j < J - 1; j++) if (on(i, j)) { if (!on(i + 1, j)) seg(i + 1, j + 1, i + 1, j, i === I - 2, 0, 1); if (!on(i - 1, j)) seg(i, j, i, j + 1, i === 0, 0, -1); if (!on(i, j + 1)) seg(i, j + 1, i + 1, j + 1, j === J - 2, 1, 1); if (!on(i, j - 1)) seg(i + 1, j, i, j, j === 0, 1, -1); }
}

/** Ceviz/çilek gibi yumrulu parça: merkez, yarıçaplar, dönüş */
export function lump(g: GB, x: number, y: number, z: number, r: [number, number, number], rot: number, seed: number, bump = 0.22, nu = 10, nv = 6, c: (n: number) => RGB | number = n => 0.95 + n * 0.25) {
  const id: number[][] = [], co = Math.cos(rot), si = Math.sin(rot);
  for (let j = 0; j <= nv; j++) { const ph = (j / nv) * Math.PI, row: number[] = []; for (let i = 0; i < nu; i++) { const a = (i / nu) * TAU, sx = Math.sin(ph) * Math.cos(a), sy = Math.cos(ph), sz = Math.sin(ph) * Math.sin(a), n = noise(sx * 1.9 + seed, sy * 1.9, sz * 1.9 + seed * 0.7), k = 1 + n * bump, px = sx * r[0] * k, pz = sz * r[2] * k; row.push(g.v(x + px * co + pz * si, y + sy * r[1] * k, z - px * si + pz * co, c(n))); } id.push(row); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = (i + 1) % nu; g.quad(id[j][i], id[j][q], id[j + 1][q], id[j + 1][i]); }
}
