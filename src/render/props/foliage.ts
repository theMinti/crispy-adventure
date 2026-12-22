import * as THREE from 'three';
import type { Biome } from '../../core/types';
import { clamp, Rng } from '../../core/rng';

export type V3 = [number, number, number];
type RGB = [number, number, number];
const C = (h: string): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mixv = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const TAU = Math.PI * 2;

/** detay: 1 tam, 0.5 düşük kalite. */
export interface FolOpts { detail: number; biome: Biome }

/** Yapraklı/dallı modellerin kurucusu. aMat.w = yaprak bayrağı (0 kabuk), aSway bkz. materials.ts. */
export class Fol {
  p: number[] = []; n: number[] = []; c: number[] = []; m: number[] = []; s: number[] = []; u: number[] = [];
  constructor(public r: Rng, public H: number, public bend: number) { }
  w(y: number): number { return this.bend * Math.pow(clamp(y / this.H, 0, 1.15), 1.7); }
  vert(p: V3, n: V3, c: RGB, leaf: number, flut: number, ph: number, edge: number, u: number, v: number, rough = 0.9): void {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.m.push(rough, 0, 0, leaf);
    this.s.push(this.w(p[1]), flut, ph, edge); this.u.push(u, v);
  }
  /** düz yüzlü kabuk üçgeni; normal `out` yönüne çevrilir */
  face(a: V3, b: V3, c: V3, out: V3, col: RGB): void {
    let n = norm(cross(add(b, a, -1), add(c, a, -1))); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
    for (const v of [a, b, c]) this.vert(v, n, col, 0, 0, 0, 0, 0, 0);
  }
  tube(pts: V3[], rad: number[], seg: number, col: (t: number, j: number) => RGB): void {
    const rings: V3[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const d = norm(add(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)], -1)); const a = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), b = cross(d, a);
      const ring: V3[] = []; for (let j = 0; j < seg; j++) { const t = j / seg * TAU + i * 0.35; ring.push(add(add(pts[i], a, Math.cos(t) * rad[i]), b, Math.sin(t) * rad[i])); } rings.push(ring);
    }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) {
      const k = (j + 1) % seg, a = rings[i][j], b = rings[i][k], c = rings[i + 1][j], d = rings[i + 1][k], mid = mixv(pts[i], pts[i + 1], 0.5), o = add(mixv(a, d, 0.5), mid, -1), cl = col(i / (pts.length - 1), j);
      this.face(a, b, d, o, cl); this.face(a, d, c, o, cl);
    }
  }
  /** Yaprak kümesi: hafif çanaklı düzensiz yelpaze. nrm = aydınlatma normali. */
  cluster(o: { p: V3; f: V3; nrm: V3; size: number; col: RGB; k?: number; cup?: number; ax?: V3; ratio?: number; us?: number; vs?: number; flut?: number; leaf?: number }): void {
    const r = this.r, k = o.k ?? 5, f = norm(o.f); let U = o.ax ? norm(o.ax) : norm([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const d = U[0] * f[0] + U[1] * f[1] + U[2] * f[2]; U = norm(add(U, f, -d)); const W = cross(f, U), a0 = r.range(0, TAU), ph = r.range(0, TAU), ou = r.next(), ov = r.next();
    const us = o.us ?? 0.55, vs = o.vs ?? 0.55, lf = o.leaf ?? 1, fl = o.flut ?? 0.05, cup = o.cup ?? 0.25; const rim: { p: V3; u: number; v: number; k: number }[] = [];
    for (let j = 0; j < k; j++) { const t = a0 + (j + r.range(-0.25, 0.25)) / k * TAU, q = o.size * r.range(0.72, 1.12), x = Math.cos(t) * q * (o.ratio ?? 1), y = Math.sin(t) * q; rim.push({ p: add(add(add(o.p, U, x), W, y), f, -cup * q), u: ou + x * us, v: ov + y * vs, k: r.range(0.92, 1.22) }); }
    const c0 = add(o.p, f, o.size * 0.08), cc = mul(o.col, 0.82);
    for (let j = 0; j < k; j++) { const a = rim[j], b = rim[(j + 1) % k]; this.vert(c0, o.nrm, cc, lf, fl * 0.4, ph, 0, ou, ov); this.vert(a.p, o.nrm, mul(o.col, a.k), lf, fl, ph, 1, a.u, a.v); this.vert(b.p, o.nrm, mul(o.col, b.k), lf, fl, ph, 1, b.u, b.v); }
  }
  /** Taç içini dolduran koyu, kırıklı çekirdek */
  core(p: V3, rx: number, ry: number, rz: number, col: RGB, det = 1): void {
    const g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position; const cache = new Map<string, V3>(), r = this.r;
    const get = (i: number): V3 => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`; let v = cache.get(k); if (!v) { const j = r.range(0.82, 1.14); cache.set(k, v = [p[0] + x * rx * j, p[1] + y * ry * j, p[2] + z * rz * j]); } return v; };
    for (let i = 0; i < P.count; i += 3) {
      const a = get(i), b = get(i + 1), c = get(i + 2); let n = norm(cross(add(b, a, -1), add(c, a, -1))); const mid = mixv(mixv(a, b, 0.5), c, 0.33); if ((mid[0] - p[0]) * n[0] + (mid[1] - p[1]) * n[1] + (mid[2] - p[2]) * n[2] < 0) n = [-n[0], -n[1], -n[2]];
      const cl = mul(col, 0.75 + 0.4 * Math.max(0, n[1])); for (const v of [a, b, c]) this.vert(v, n, cl, 0.6, 0.015, 1, 0.12, (v[0] + v[2]) * 0.5, v[1] * 0.5 + v[0] * 0.2);
    }
  }
  /** Koyu koni çekirdek (iğne yapraklılar): halkalar arası düzensiz etek */
  cone(ax: (y: number) => V3, y0: number, y1: number, r0: number, col: RGB, n = 7, seg = 7): void {
    const r = this.r, ring = (t: number, k: number): V3[] => { const y = y0 + (y1 - y0) * t, c = ax(y), q = r0 * (1 - t) * k + 0.02; return Array.from({ length: seg }, (_, j) => { const a = j / seg * TAU + t * 9, w = q * r.range(0.8, 1.2); return [c[0] + Math.cos(a) * w, y - w * 0.25, c[2] + Math.sin(a) * w] as V3; }); };
    for (let i = 0; i < n; i++) { const A = ring(i / n, 1), B = ring((i + 1) / n, 0.72); for (let j = 0; j < seg; j++) { const k = (j + 1) % seg, a = (j + 0.5) / seg * TAU + i / n * 9, nn: V3 = norm([Math.cos(a), 0.55, Math.sin(a)]), cl = mul(col, (0.75 + 0.5 * i / n) * r.range(0.85, 1.15)); for (const v of [A[j], A[k], B[k], A[j], B[k], B[j]]) this.vert(v, nn, cl, 0.5, 0.01, 1, 0.3, (v[0] + v[2]) * 0.6, v[1] * 0.35); } }
  }
  /** İnce dal/saz bıçağı: iki üçgen, kıvrımlı */
  blade(a: V3, b: V3, w: number, col: RGB, tip: RGB, leaf: number, flut: number, bow = 0.12): void {
    const d = add(b, a, -1), s = norm(cross(d, [this.r.range(-1, 1), 0.2, this.r.range(-1, 1)])), mid = add(mixv(a, b, 0.55), [this.r.range(-1, 1) * bow, 0, this.r.range(-1, 1) * bow]), ph = this.r.range(0, TAU), n = norm(add([s[2], 0.5, -s[0]], [0, 0.5, 0]));
    const l = add(a, s, w), rr = add(a, s, -w), ml = add(mid, s, w * 0.75), mr = add(mid, s, -w * 0.75), mc = mixc(col, tip, 0.55);
    this.vert(l, n, col, leaf, 0, ph, 0.1, 0, 0); this.vert(rr, n, col, leaf, 0, ph, 0.1, 0, 0); this.vert(mr, n, mc, leaf, flut * 0.5, ph, 0.1, 0, 0);
    this.vert(l, n, col, leaf, 0, ph, 0.1, 0, 0); this.vert(mr, n, mc, leaf, flut * 0.5, ph, 0.1, 0, 0); this.vert(ml, n, mc, leaf, flut * 0.5, ph, 0.1, 0, 0);
    this.vert(ml, n, mc, leaf, flut * 0.5, ph, 0.1, 0, 0); this.vert(mr, n, mc, leaf, flut * 0.5, ph, 0.1, 0, 0); this.vert(b, n, tip, leaf, flut, ph, 0.1, 0, 0);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aMat', f(this.m, 4)); g.setAttribute('aSway', f(this.s, 4)); g.setAttribute('aLeafUv', f(this.u, 2));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

const jit = (r: Rng, c: RGB, a: number): RGB => mul(c, 1 + r.range(-a, a));
/** Yaprak rengi örnek rengiyle (aTint) çarpılır; burada yalnız açıklık/sıcaklık farkı. */
const leafShade = (r: Rng, k: number): RGB => { const h = r.range(-0.07, 0.07); return [k * (1 + h), k, k * (1 - h * 1.4)]; };

/** Gövdeden çatallanan çıplak dallar; uç noktalarını döndürür. */
function limbs(f: Fol, start: V3, dir: V3, len: number, rad: number, depth: number, col: (y: number) => RGB, ends: V3[], o: { split?: number; up?: number; wob?: number; seg?: number; keep?: number } = {}): void {
  const r = f.r, n = 3, pts: V3[] = [start], rs = [rad]; let d = norm(dir), p = start;
  for (let i = 1; i <= n; i++) { d = norm([d[0] + r.range(-1, 1) * (o.wob ?? 0.22), d[1] + (o.up ?? 0.08) + r.range(-1, 1) * (o.wob ?? 0.22) * 0.5, d[2] + r.range(-1, 1) * (o.wob ?? 0.22)]); p = add(p, d, len / n); pts.push(p); rs.push(rad * (1 - i / n * 0.62)); }
  f.tube(pts, rs, Math.max(3, (o.seg ?? 5) - (depth < 2 ? 1 : 0)), (t) => jit(r, col(start[1] + (p[1] - start[1]) * t), 0.12));
  if (depth <= 0) { ends.push(p); return; }
  const k = o.split ?? 2; for (let i = 0; i < k + (r.chance(0.35) ? 1 : 0); i++) {
    if (r.next() > (o.keep ?? 1)) continue; const base = i === 0 ? p : pts[1 + (i % 2)], a = r.range(0, TAU), sp = r.range(0.45, 0.95);
    limbs(f, base, [d[0] + Math.cos(a) * sp, d[1] + 0.15, d[2] + Math.sin(a) * sp], len * r.range(0.5, 0.74), (i === 0 ? rs[n] : rs[2]) * 0.8, depth - 1, col, ends, o);
  }
}

interface Lobe { p: V3; r: V3 }
/** Loblardan oluşan yaprak tacı */
function crown(f: Fol, lobes: Lobe[], o: { n: number; size: number; core: number; lo?: number; hi?: number; k?: number; flut?: number; under?: number; droop?: number; coreK?: number; det?: number }): void {
  const r = f.r; let y0 = 1e9, y1 = -1e9; const cc: V3 = [0, 0, 0]; for (const l of lobes) { y0 = Math.min(y0, l.p[1] - l.r[1]); y1 = Math.max(y1, l.p[1] + l.r[1]); cc[0] += l.p[0] / lobes.length; cc[1] += l.p[1] / lobes.length; cc[2] += l.p[2] / lobes.length; }
  const lo = o.lo ?? 0.42, hi = o.hi ?? 1.12, shade = (y: number, up: number) => lo + (hi - lo) * clamp((y - y0) / (y1 - y0) * 0.72 + Math.max(0, up) * 0.32 - Math.max(0, -up) * 0.2, 0, 1.05);
  for (const l of lobes) {
    if (o.core > 0) f.core(l.p, l.r[0] * o.core, l.r[1] * o.core, l.r[2] * o.core, leafShade(r, (o.coreK ?? 0.62) * shade(l.p[1], 0)), o.det ?? 0);
    const area = l.r[0] * l.r[1] + l.r[1] * l.r[2] + l.r[0] * l.r[2], n = Math.max(6, Math.round(o.n * area / 3)); const off = r.range(0, TAU);
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - y * y), t = i * 2.39996 + off; const d: V3 = norm([Math.cos(t) * q + r.range(-0.15, 0.15), y + r.range(-0.12, 0.12), Math.sin(t) * q + r.range(-0.15, 0.15)]);
      if (d[1] < -0.35 && r.next() > (o.under ?? 0.35)) continue;
      const s = r.range(0.84, 1.1), p: V3 = [l.p[0] + d[0] * l.r[0] * s, l.p[1] + d[1] * l.r[1] * s, l.p[2] + d[2] * l.r[2] * s];
      if (lobes.some(m => m !== l && Math.hypot((p[0] - m.p[0]) / m.r[0], (p[1] - m.p[1]) / m.r[1], (p[2] - m.p[2]) / m.r[2]) < 0.8)) continue;
      const face = norm([d[0] + r.range(-0.4, 0.4), d[1] + 0.35 + r.range(-0.3, 0.3), d[2] + r.range(-0.4, 0.4)]), soft = norm([p[0] - cc[0], (p[1] - cc[1]) * 1.1 + 0.4, p[2] - cc[2]]);
      const nrm = norm([soft[0] * 0.5 + face[0] * 0.6, soft[1] * 0.5 + face[1] * 0.6, soft[2] * 0.5 + face[2] * 0.6]);
      f.cluster({ p, f: face, nrm, size: o.size * r.range(0.75, 1.25), col: leafShade(r, shade(p[1], d[1]) * r.range(0.86, 1.14)), k: o.k ?? 5, cup: 0.3, flut: o.flut ?? 0.05, ...(o.droop ? { ax: [d[0] * 0.3, -1, d[2] * 0.3] as V3, ratio: 1 + o.droop, us: 0.4 } : {}) });
    }
  }
}

export interface Tree { geo: THREE.BufferGeometry; /** taç yarıçapı (devrilince yerden yükseklik) */ lift: number; bark: string }

function pine(r: Rng, o: FolOpts, v: number): Tree {
  const H = [9.6, 8.1, 7.2][v % 3], f = new Fol(r, H, 0.34), R = [2.4, 2.5, 1.9][v % 3], bark = C('#4c3a2c'), lean = r.range(-0.15, 0.15);
  const ax = (y: number): V3 => [Math.sin(y / H * 2) * lean, y, Math.cos(y / H * 2.6) * lean * 0.7];
  f.tube([0, 0.5, 2, H * 0.55, H * 0.97].map((y, i) => i === 0 ? [0, -0.35, 0] as V3 : ax(y)), [0.27, 0.19, 0.155, 0.1, 0.02], 6, t => jit(r, mul(bark, 0.8 + 0.4 * t), 0.15));
  const y0 = [1.5, 1.0, 1.9][v % 3], L = o.detail < 1 ? 9 : [14, 13, 12][v % 3];
  f.cone(ax, y0 + 0.15, H - 0.5, R * 0.5, [0.4, 0.4, 0.4], o.detail < 1 ? 4 : 7, 6);
  for (let i = 0; i < L; i++) {
    const t = i / (L - 1), y = y0 + (H - 0.55 - y0) * Math.pow(t, 0.8), rad = R * (1 - Math.pow(t, 0.9) * 0.88) * (i === 0 ? 0.82 : 1) * r.range(0.84, 1.12), n = Math.max(4, Math.round((o.detail < 1 ? 5.5 : 8.5) * (1 - t * 0.38))), a0 = r.range(0, TAU), c = ax(y);
    for (let j = 0; j < n; j++) {
      if (r.chance(0.07)) continue;
      const a = a0 + (j + r.range(-0.22, 0.22)) / n * TAU, l = rad * r.range(0.74, 1.16), dr = l * (0.3 + 0.24 * (1 - t)) * r.range(0.8, 1.25), dx = Math.cos(a), dz = Math.sin(a), ph = r.range(0, TAU), w = l * 0.36 + 0.12, k = (0.46 + 0.5 * t) * r.range(0.84, 1.18);
      const at = (s: number, side: number, dy = 0): V3 => [c[0] + dx * l * s - dz * side, c[1] + 0.16 - dr * Math.pow(s, 1.35) + dy, c[2] + dz * l * s + dx * side];
      const root = at(0.04, 0, 0.05), mid = at(0.5, 0, 0.06), tip = at(1, 0, 0.09), l1 = at(0.3, w * 0.8, -0.09), l2 = at(0.7, w * 0.78, -0.13), r1 = at(0.3, -w * 0.8, -0.09), r2 = at(0.7, -w * 0.78, -0.13), ou = r.next();
      const cr = leafShade(r, k * 0.42), cm = leafShade(r, k * 0.92), ce = leafShade(r, k * 1.3);
      const put = (p: V3, nn: V3, cl: RGB, e: number, s: number, side: number) => f.vert(p, nn, cl, 0.85, 0.045 * s, ph, e, ou + s * l * 0.95, side * 0.3);
      for (const sg of [1, -1]) {
        const nn = norm([dx * 0.5 - dz * 0.42 * sg, 0.8, dz * 0.5 + dx * 0.42 * sg]), a1 = sg > 0 ? l1 : r1, a2 = sg > 0 ? l2 : r2, W = w * sg;
        put(root, nn, cr, 0.25, 0, 0); put(a1, nn, cm, 0.95, 0.3, W); put(mid, nn, cm, 0.1, 0.5, 0);
        put(mid, nn, cm, 0.1, 0.5, 0); put(a1, nn, cm, 0.95, 0.3, W); put(a2, nn, ce, 1, 0.7, W);
        put(mid, nn, cm, 0.1, 0.5, 0); put(a2, nn, ce, 1, 0.7, W); put(tip, nn, ce, 0.75, 1, 0);
      }
    }
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4, y = H - 0.75, c = ax(y); f.blade([c[0], y, c[2]], [c[0] + Math.cos(a) * 0.22, H + (i ? -0.12 : 0.25), c[2] + Math.sin(a) * 0.22], 0.1, leafShade(r, 0.7), leafShade(r, 1.2), 0.85, 0.03, 0.02); }
  for (let i = 0; i < 5; i++) { const a = r.range(0, TAU), y = r.range(0.7, y0 + 0.3); f.tube([ax(y), [Math.cos(a) * 0.55, y + 0.05, Math.sin(a) * 0.55]], [0.035, 0.012], 3, () => mul(bark, 0.8)); }
  return { geo: f.build(), lift: R * 0.42, bark: '#4c3a2c' };
}

function birch(r: Rng, o: FolOpts, v: number): Tree {
  const H = [9, 8, 8.6][v % 3], f = new Fol(r, H, 0.5), bare = o.biome === 'winter', wh = C('#d6d2c6'), dk = C('#2b2826'), lx = r.range(-0.5, 0.5), lz = r.range(-0.5, 0.5);
  const ax = (y: number): V3 => { const t = y / H; return [lx * t * t + Math.sin(t * 5) * 0.09, y, lz * t * t + Math.cos(t * 4) * 0.09]; };
  const trunk = (N: number, off: V3, rad: number, h: number) => { const pts: V3[] = [], rs: number[] = []; for (let i = 0; i <= N; i++) { const y = -0.3 + (h + 0.3) * i / N; pts.push(add(ax(y), off, clamp(y / 2, 0, 1) + 0.4)); rs.push(rad * (i === 0 ? 1.35 : 1 - i / N * 0.78)); } f.tube(pts, rs, 6, t => { const low = t < 0.08 ? 0.5 : 0.16; return r.chance(low + t * 0.12) ? jit(r, dk, 0.3) : jit(r, wh, 0.1); }); };
  trunk(16, [0, 0, 0], 0.17, H * 0.93); if (v % 3 === 1) trunk(13, [0.55, 0, 0.3], 0.12, H * 0.78);
  const ends: V3[] = [], bk = (y: number): RGB => y > H * 0.55 ? C('#7d7468') : C('#a39b8d');
  for (let i = 0; i < (bare ? 13 : 9); i++) { const y = H * (0.34 + 0.55 * i / (bare ? 13 : 9)), a = i * 2.4 + r.range(-0.4, 0.4); limbs(f, ax(y), [Math.cos(a), 0.95, Math.sin(a)], bare ? (H - y) * 0.36 + 0.55 : (H - y) * 0.16 + 0.35, 0.05, bare ? 1 : 0, bk, ends, { up: bare ? 0.02 : -0.1, seg: 4 }); }
  if (bare) { for (const e of ends) for (let i = 0; i < 3; i++) f.blade(e, add(e, [r.range(-0.4, 0.4), r.range(-0.75, 0.05), r.range(-0.4, 0.4)]), 0.022, C('#5b4a42'), C('#6d5548'), 0, 0.03); }
  else {
    const L: Lobe[] = []; const n = 8; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = H * (0.4 + 0.54 * t), a = i * 2.4 + 0.7, q = (0.95 - 0.75 * Math.abs(t - 0.35)) * 0.95, c = ax(y); L.push({ p: [c[0] + Math.cos(a) * q, y, c[2] + Math.sin(a) * q], r: [r.range(0.75, 1) * (1.15 - t * 0.42), r.range(0.85, 1.15) * (1.05 - t * 0.3), r.range(0.75, 1) * (1.15 - t * 0.42)] }); }
    crown(f, L, { n: 19 * o.detail, size: 0.4 / Math.sqrt(o.detail), core: 0.36, lo: 0.5, hi: 1.2, droop: 0.65, flut: 0.075, under: 0.75, coreK: 0.85 });
  }
  return { geo: f.build(), lift: bare ? 0.5 : 0.85, bark: '#cfcabd' };
}

function oak(r: Rng, o: FolOpts, v: number): Tree {
  const H = [8.4, 7.4, 7.9][v % 3], f = new Fol(r, H, 0.24), bare = o.biome === 'winter', bark = C('#51443a'), ends: V3[] = [], col = (y: number): RGB => mul(bark, 0.78 + 0.05 * y);
  const th = H * 0.27; f.tube([[0, -0.4, 0], [0.02, 0.35, 0], [0.08, th * 0.6, 0.05], [0.12, th, 0.02]], [0.62, 0.4, 0.33, 0.36], 7, t => jit(r, mul(bark, 0.72 + 0.35 * t), 0.14));
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r.range(-0.3, 0.3); f.tube([[Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2], [Math.cos(a) * 0.78, -0.12, Math.sin(a) * 0.78]], [0.17, 0.05], 4, () => jit(r, mul(bark, 0.75), 0.1)); }
  const nl = 4 + v % 2, W = [3, 2.75, 3.25][v % 3], L: Lobe[] = [];
  for (let i = 0; i < nl; i++) { const a = i / nl * TAU + r.range(-0.35, 0.35); limbs(f, [0.12, th - 0.12, 0.02], [Math.cos(a), r.range(0.75, 1.15), Math.sin(a)], bare ? H * 0.36 : H * 0.34, 0.2, bare ? 2 : 1, col, ends, { split: bare ? 3 : 2, seg: 5, wob: 0.28 }); }
  if (bare) { limbs(f, [0.12, th, 0.02], [0.1, 1, 0], H * 0.4, 0.2, 2, col, ends, { split: 3, seg: 5 }); for (const e of ends) for (let i = 0; i < 5; i++) f.blade(e, add(e, [r.range(-0.75, 0.75), r.range(-0.15, 0.65), r.range(-0.75, 0.75)]), 0.03, C('#4a3e36'), C('#5e5046'), 0, 0.02); }
  else {
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r.range(-0.3, 0.3), q = W * r.range(0.56, 0.7), s = r.range(0.92, 1.18); L.push({ p: [Math.cos(a) * q, H * r.range(0.5, 0.62), Math.sin(a) * q], r: [1.42 * s, 1.12 * s, 1.42 * s] }); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + r.range(0, 1), q = W * 0.3; L.push({ p: [Math.cos(a) * q, H * r.range(0.72, 0.8), Math.sin(a) * q], r: [1.5, 1.2, 1.5] }); }
    L.push({ p: [r.range(-0.4, 0.4), H * 0.87, r.range(-0.4, 0.4)], r: [1.25, 0.95, 1.25] });
    crown(f, L, { n: 17 * o.detail, size: 0.6 / Math.sqrt(o.detail), core: 0.7, lo: 0.4, hi: 1.18, k: 5, flut: 0.05, under: 0.6, coreK: 0.7, det: 0 });
  }
  return { geo: f.build(), lift: bare ? 1.2 : 1.9, bark: '#51443a' };
}

function deadtree(r: Rng, _o: FolOpts, v: number): Tree {
  const H = [7, 5.8][v % 2], f = new Fol(r, H, 0.09), a = C('#7b7164'), b = C('#554b41'), col = (y: number): RGB => mixc(b, a, clamp(y / 3.5, 0, 1)), ends: V3[] = [];
  f.tube([[0, -0.35, 0], [0.03, 0.5, 0], [0.12, H * 0.28, 0.08], [0.05, H * 0.46, 0.16]], [0.42, 0.26, 0.22, 0.17], 6, t => jit(r, mixc(b, a, t), 0.16));
  for (let i = 0; i < 4; i++) { const t = i / 4 * TAU + 0.3; f.tube([[Math.cos(t) * 0.12, 0.35, Math.sin(t) * 0.12], [Math.cos(t) * 0.6, -0.12, Math.sin(t) * 0.6]], [0.12, 0.03], 4, () => mul(b, 0.9)); }
  for (let i = 0; i < 3 + v % 2; i++) { const t = i / 3 * TAU + r.range(-0.4, 0.4); limbs(f, [0.05, H * (0.36 + 0.05 * i), 0.14], [Math.cos(t), 1.2, Math.sin(t)], H * 0.34, 0.12, 2, col, ends, { split: 2, wob: 0.38, seg: 5 }); }
  limbs(f, [0.1, H * 0.22, 0.05], [0.9, 0.35, -0.6], 1.1, 0.07, 0, col, ends);
  return { geo: f.build(), lift: 0.7, bark: '#6d6357' };
}
function burnttree(r: Rng, _o: FolOpts, v: number): Tree {
  const H = [6.2, 4.6][v % 2], f = new Fol(r, H, 0.05), a = C('#1d1a18'), b = C('#3a342f'), ash = C('#6f6a64'), ends: V3[] = [];
  f.tube([[0, -0.35, 0], [0, 0.4, 0], [0.1, H * 0.4, 0.06], [0.02, H * 0.72, 0.16], [0.1, H * 0.9, 0.2]], [0.36, 0.24, 0.19, 0.14, 0.09], 6, () => r.chance(0.12) ? jit(r, ash, 0.2) : r.chance(0.35) ? b : jit(r, a, 0.3));
  for (let i = 0; i < 4; i++) { const t = i / 4 * TAU; f.face([0.1 + Math.cos(t) * 0.1, H * 0.89, 0.2 + Math.sin(t) * 0.1], [0.1 + Math.cos(t + 1.5) * 0.1, H * 0.89, 0.2 + Math.sin(t + 1.5) * 0.1], [0.1 + Math.cos(t + 0.7) * 0.08, H * (0.95 + 0.07 * (i % 3)), 0.2 + Math.sin(t + 0.7) * 0.08], [Math.cos(t + 0.7), 0, Math.sin(t + 0.7)], C('#5a4636')); }
  for (let i = 0; i < 6; i++) { const y = H * (0.3 + 0.1 * i), t = i * 2.4 + r.range(-0.4, 0.4); limbs(f, [0.07, y, 0.08 + 0.02 * i], [Math.cos(t), r.range(0.2, 0.9), Math.sin(t)], r.range(0.6, 1.5) * (1.2 - i * 0.12), 0.06, i % 2, () => r.chance(0.2) ? b : a, ends, { split: 1, wob: 0.3, seg: 4 }); }
  for (let i = 0; i < 9; i++) { const t = r.range(0, TAU), q = r.range(0.3, 1); f.face([Math.cos(t) * q, 0.03, Math.sin(t) * q], [Math.cos(t + 0.5) * q * 1.2, 0.03, Math.sin(t + 0.5) * q], [Math.cos(t + 0.2) * q, 0.12, Math.sin(t + 0.2) * q * 0.9], [0, 1, 0], a); }
  return { geo: f.build(), lift: 0.35, bark: '#1f1c1a' };
}

function palm(r: Rng, o: FolOpts, v: number): Tree {
  const H = [8, 6.6][v % 2], f = new Fol(r, H, 0.42), bark = C('#7a6249'), lx = r.range(0.5, 1.2), pts: V3[] = [], rs: number[] = [], N = 11;
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push([lx * t * t, -0.3 + (H - 1.1) * t, Math.sin(t * 2) * 0.18]); rs.push((i === 0 ? 0.34 : 0.215 - 0.06 * t) * (i % 2 ? 1.13 : 0.95)); }
  f.tube(pts, rs, 7, t => jit(r, mul(bark, 0.72 + 0.34 * t), 0.16)); const top = pts[N];
  f.core(top, 0.32, 0.36, 0.32, [0.5, 0.42, 0.3], 0);
  const frond = (a: number, el: number, L: number, k: number, brown: boolean) => {
    const S = o.detail < 1 ? 4 : 6, dx = Math.cos(a), dz = Math.sin(a), ph = r.range(0, TAU), ou = r.next(); let p: V3 = [...top], e = el; const sp: V3[] = [p]; for (let i = 0; i < S; i++) { p = add(p, [dx * Math.cos(e), Math.sin(e), dz * Math.cos(e)], L / S); sp.push(p); e -= (brown ? 0.42 : 0.36) * (6 / S); }
    const wd = (s: number) => 0.52 * Math.pow(Math.sin(Math.PI * clamp(s * 0.92 + 0.07, 0, 1)), 0.7), c = (q: number): RGB => brown ? mul([1.2, 0.85, 0.5], k * q) : leafShade(r, k * q);
    for (let i = 0; i < S; i++) for (const sg of [1, -1]) {
      const s0 = i / S, s1 = (i + 1) / S, w0 = wd(s0), w1 = wd(s1), a0 = sp[i], a1 = sp[i + 1], fold = -0.42, b0: V3 = [a0[0] - dz * w0 * sg + dx * 0.16, a0[1] + w0 * fold, a0[2] + dx * w0 * sg + dz * 0.16], b1: V3 = [a1[0] - dz * w1 * sg + dx * 0.16, a1[1] + w1 * fold, a1[2] + dx * w1 * sg + dz * 0.16], nn = norm([-dz * 0.42 * sg + dx * (s0 * 0.5), 0.85, dx * 0.42 * sg + dz * (s0 * 0.5)]);
      const put = (q: V3, e1: number, s: number, side: number) => f.vert(q, nn, c(e1 ? 1.15 : 0.8), 0.9, 0.1 * s, ph, e1 ? 0.92 : 0.05, ou + s * L * 0.62, side * 0.09);
      put(a0, 0, s0, 0); put(b0, 1, s0, w0 * sg); put(b1, 1, s1, w1 * sg); put(a0, 0, s0, 0); put(b1, 1, s1, w1 * sg); put(a1, 0, s1, 0);
    }
  };
  const n = 13; for (let i = 0; i < n; i++) frond(i * 2.4 + r.range(-0.2, 0.2), 0.95 - 0.95 * (i / n) + r.range(-0.1, 0.1), r.range(2.5, 3.2), 0.72 + 0.4 * (1 - i / n), false);
  for (let i = 0; i < 5; i++) frond(i * 1.3 + 0.4, -0.75 + r.range(-0.2, 0.2), r.range(1.3, 1.8), 0.75, true);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; f.face(add(top, [Math.cos(a) * 0.3, -0.15, Math.sin(a) * 0.3]), add(top, [Math.cos(a + 0.6) * 0.34, -0.2, Math.sin(a + 0.6) * 0.34]), add(top, [Math.cos(a + 0.3) * 0.42, -0.62, Math.sin(a + 0.3) * 0.42]), [Math.cos(a), 0, Math.sin(a)], C('#a8682c')); }
  return { geo: f.build(), lift: 0.55, bark: '#7a6249' };
}

function bush(r: Rng, o: FolOpts, v: number): Tree {
  const f = new Fol(r, 1.6, 0.1), L: Lobe[] = [], n = 5 + v % 2, sparse = o.biome === 'winter';
  for (let i = 0; i < n; i++) { const a = i / n * TAU + r.range(-0.4, 0.4), q = i === 0 ? 0.1 : r.range(0.42, 0.72), s = r.range(0.42, 0.6) * (i === 0 ? 1.25 : 1); L.push({ p: [Math.cos(a) * q, s * 0.72 + (i === 0 ? 0.3 : 0), Math.sin(a) * q], r: [s, s * 0.88, s] }); }
  for (let i = 0; i < 7; i++) { const a = r.range(0, TAU), q = r.range(0.35, 0.8); f.blade([0, -0.05, 0], [Math.cos(a) * q, r.range(0.8, 1.4), Math.sin(a) * q], 0.03, C('#4b3d30'), C('#5f4e3c'), 0, 0.02); }
  crown(f, L, { n: (sparse ? 22 : 62) * o.detail, size: 0.27 / Math.sqrt(o.detail), core: sparse ? 0.4 : 0.66, lo: 0.42, hi: 1.22, flut: 0.035, under: 0.3, coreK: 0.75 });
  return { geo: f.build(), lift: 0.3, bark: '#4b3d30' };
}
function drybush(r: Rng, o: FolOpts, v: number): Tree {
  const f = new Fol(r, 1.1, 0.09), n = Math.round(46 * o.detail) + v * 6;
  for (let i = 0; i < n; i++) { const a = r.range(0, TAU), q = Math.pow(r.next(), 0.7) * 0.8, h = r.range(0.45, 1.02) * (1.15 - q * 0.5), b: V3 = [Math.cos(a) * q * 0.2, -0.04, Math.sin(a) * q * 0.2], e: V3 = [Math.cos(a) * q, h, Math.sin(a) * q]; f.blade(b, e, 0.032, leafShade(r, 0.42), leafShade(r, r.range(0.85, 1.3)), 0.35, 0.03, 0.16); if (r.chance(0.55)) { const m = mixv(b, e, r.range(0.45, 0.7)); f.blade(m, add(m, [r.range(-0.32, 0.32), r.range(0.08, 0.36), r.range(-0.32, 0.32)]), 0.02, leafShade(r, 0.62), leafShade(r, 1.15), 0.35, 0.03); } }
  for (let i = 0; i < 16 * o.detail; i++) { const a = r.range(0, TAU), q = r.range(0.25, 0.72); f.cluster({ p: [Math.cos(a) * q, r.range(0.3, 0.88), Math.sin(a) * q], f: [Math.cos(a), 0.9, Math.sin(a)], nrm: norm([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6]), size: r.range(0.13, 0.22), col: leafShade(r, r.range(0.75, 1.2)), k: 4, us: 0.9, vs: 0.9 }); }
  return { geo: f.build(), lift: 0.2, bark: '#8a7450' };
}
function reeds(r: Rng, o: FolOpts, _v: number): Tree {
  const f = new Fol(r, 2, 0.3), n = Math.round(58 * o.detail);
  for (let i = 0; i < n; i++) { const a = r.range(0, TAU), q = Math.sqrt(r.next()) * 0.95, x = Math.cos(a) * q, z = Math.sin(a) * q * 0.8, h = r.range(1, 2) * (1.1 - q * 0.25); f.blade([x, -0.1, z], [x + r.range(-0.36, 0.36), h, z + r.range(-0.36, 0.36)], 0.038, leafShade(r, 0.42), leafShade(r, r.range(0.9, 1.3)), 0.6, 0.05, 0.08); }
  for (let i = 0; i < 9; i++) { const a = r.range(0, TAU), q = r.range(0.1, 0.8), x = Math.cos(a) * q, z = Math.sin(a) * q * 0.8, h = r.range(1.6, 2.15), t: V3 = [x + r.range(-0.12, 0.12), h, z + r.range(-0.12, 0.12)]; f.blade([x, 0, z], t, 0.02, leafShade(r, 0.6), leafShade(r, 0.9), 0.5, 0.02, 0.02); f.tube([add(t, [0, -0.34, 0]), add(t, [0, -0.17, 0]), t], [0.035, 0.055, 0.03], 4, () => C('#4e3420')); }
  return { geo: f.build(), lift: 0.2, bark: '#8a7c50' };
}

export const TREES: Record<string, { fn: (r: Rng, o: FolOpts, v: number) => Tree; variants: number }> = {
  pine: { fn: pine, variants: 3 }, birch: { fn: birch, variants: 3 }, oak: { fn: oak, variants: 3 }, deadtree: { fn: deadtree, variants: 2 }, burnttree: { fn: burnttree, variants: 2 },
  palm: { fn: palm, variants: 2 }, bush: { fn: bush, variants: 2 }, drybush: { fn: drybush, variants: 2 }, reeds: { fn: reeds, variants: 1 },
};

const D = 'steppe';
/** Tür × biyom yaprak renkleri (örnek başına seçilir). */
const LEAF: Record<string, Partial<Record<Biome, string[]>>> = {
  pine: { [D]: ['#5a7048', '#64784c', '#52683f'], forest: ['#4c6640', '#587046', '#465e3e', '#606f42'], winter: ['#4d6350', '#566b56'], desert: ['#7c8055', '#737a52'] },
  birch: { [D]: ['#a9a653', '#b4ac58', '#979a4c'], forest: ['#cfa94e', '#d3b159', '#bd9546', '#aca352', '#c8984a'], urban: ['#a3a552', '#b8a94e'], desert: ['#a89c62'] },
  oak: { [D]: ['#76834a', '#838a4e', '#6c7c44'], forest: ['#a8703f', '#9b7841', '#8a7d46', '#b28345', '#7c7d48', '#96603c'], urban: ['#768349', '#85854c', '#93824a'], desert: ['#8e8c5c', '#858554'] },
  palm: { [D]: ['#8a9850', '#97a058'], desert: ['#93995a', '#a09c60', '#87924f'] },
  bush: { [D]: ['#7d874c', '#8c8a50', '#6f7f48'], forest: ['#7f7f48', '#9a7a45', '#6b7a4a', '#8a6844'], desert: ['#9a9364', '#a59a6c'], winter: ['#8a7f64', '#7c7660'] },
  drybush: { [D]: ['#bda66e', '#ae9760', '#a38a5a'], winter: ['#a8987c'], desert: ['#c4ab78', '#b59a68'] },
  reeds: { [D]: ['#b9ad72', '#a9a566', '#989c5a'], winter: ['#b8aa84'], forest: ['#c0a868', '#a79f60'] },
};
export function leafTint(type: string, biome: Biome, seed: number): string { const t = LEAF[type]; if (!t) return '#ffffff'; const a = t[biome] ?? t[D]!; return a[Math.floor(seed * 997) % a.length]; }
