// Araç modeli kurucu takımı: GeoBuilder üstüne parça (gövde/teker/kule/namlu) etiketleri, loft, palet, kenar mesafesi niteliği.
import * as THREE from 'three';
import { GeoBuilder, type PrimOpts } from '../shared/geo';

/** Köşe başına parça kodu (aPart.x tam kısmı). Hareketi köşe gölgelendiricisi uygular → araç tipi başına TEK çizim çağrısı. */
export const PART = { hull: 0, gear: 1, wheel: 2, steer: 3, turret: 4, barrel: 5 } as const;
export const TAG = { none: 0, lamp: 1, tail: 2, band: 3, glass: 4, led: 5, belt: 6, rubber: 7, crew: 8, cloth: 9, cage: 10, clothBand: 11, hole: 12 } as const;
export type V3 = [number, number, number];
export type V2 = [number, number];

export const gray = (k: number) => new THREE.Color().setScalar(k);
/** kamuflaj boyası; k: ton çarpanı */
export const PA = (k = 1, o: PrimOpts = {}): PrimOpts => ({ c: gray(k), paint: 1, rough: 0.8, ...o });
export const STEEL: PrimOpts = { c: 0x4a4a48, metal: 0.45, rough: 0.5 };
export const DARK: PrimOpts = { c: 0x191917, rough: 0.8 };
export const RUB: PrimOpts = { c: 0x211f1c, rough: 0.95 };
export const GLASS: PrimOpts = { c: 0x0b161b, rough: 0.12, metal: 0.25 };
export const RUST: PrimOpts = { c: 0x7c4429, rough: 0.92, metal: 0.15 };
export const WOOD: PrimOpts = { c: 0x7d6344, rough: 0.95 };

/** Halkalardan (eşit nokta sayılı kapalı çokgen) düz gölgeli kabuk. Dışa bakış, halka merkezine göre otomatik düzeltilir. */
export function loft(g: GeoBuilder, rings: V3[][], o: PrimOpts & { cap0?: boolean; cap1?: boolean } = {}): GeoBuilder {
  const P: number[] = []; const n = rings[0].length;
  const cen = rings.map(r => { const c = [0, 0, 0]; for (const p of r) for (let i = 0; i < 3; i++) c[i] += p[i] / n; return c as V3; });
  const tri = (a: V3, b: V3, c: V3, out: V3) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    if (nx * out[0] + ny * out[1] + nz * out[2] < 0) P.push(...a, ...c, ...b); else P.push(...a, ...b, ...c);
  };
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = rings[r][i], b = rings[r][j], c = rings[r + 1][j], d = rings[r + 1][i];
    const m: V3 = [0, 1, 2].map(k => (a[k] + b[k] + c[k] + d[k]) / 4 - (cen[r][k] + cen[r + 1][k]) / 2) as V3;
    tri(a, b, c, m); tri(a, c, d, m);
  }
  const cap = (r: number, q: number) => { const out: V3 = [0, 1, 2].map(k => cen[r][k] - cen[q][k]) as V3; for (let i = 0; i < n; i++) tri(rings[r][i], rings[r][(i + 1) % n], cen[r], out); };
  if (o.cap0 !== false) cap(0, 1); if (o.cap1 !== false) cap(rings.length - 1, rings.length - 2);
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.computeVertexNormals(); return g.add(G, 0, 0, 0, o);
}
/** plan (x,z) çokgenlerini y katmanlarında loft et */
export const loftY = (g: GeoBuilder, L: { y: number; p: V2[] }[], o: PrimOpts & { cap0?: boolean; cap1?: boolean } = {}) => loft(g, L.map(l => l.p.map(q => [q[0], l.y, q[1]] as V3)), o);
/** x boyunca kesitler: köşeleri kırık dikdörtgen/elips gövde. k: köşe yumuşaklığı (0 kutu .. 1 elmas/oval) */
export function loftX(g: GeoBuilder, S: { x: number; y: number; w: number; h: number; k?: number }[], seg = 12, o: PrimOpts & { cap0?: boolean; cap1?: boolean } = {}): GeoBuilder {
  return loft(g, S.map(s => { const e = 0.35 + 0.65 * (s.k ?? 1); return Array.from({ length: seg }, (_, i) => { const a = (i + 0.5) / seg * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); return [s.x, s.y + Math.sign(q) * Math.abs(q) ** e * s.h / 2, Math.sign(c) * Math.abs(c) ** e * s.w / 2] as V3; }); }), o);
}
export const circle = (r: number, seg: number, sx = 1, sz = 1, cx = 0, cz = 0): V2[] => Array.from({ length: seg }, (_, i) => { const a = (i + 0.5) / seg * Math.PI * 2; return [cx + Math.cos(a) * r * sx, cz + Math.sin(a) * r * sz]; });
/** simetrik plan: yarım noktalar (z>0), +z'den -z'ye aynalanır */
export const sym = (h: V2[]): V2[] => [...h, ...h.slice().reverse().map(p => [p[0], -p[1]] as V2)];
/** plandaki a→b hattı boyunca, merkezden dışa t kalınlıkta levha; lean: üst kenarın içe yatması */
export function plate(g: GeoBuilder, a: V2, b: V2, y0: number, y1: number, t: number, lean = 0, o: PrimOpts = {}, off = 0): GeoBuilder {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; let nx = -dz / L, nz = dx / L; if (nx * (a[0] + b[0]) + nz * (a[1] + b[1]) < 0) { nx = -nx; nz = -nz; }
  const R = (y: number, s: number): V3[] => [[a[0] + nx * s, y, a[1] + nz * s], [b[0] + nx * s, y, b[1] + nz * s], [b[0] + nx * (s + t), y, b[1] + nz * (s + t)], [a[0] + nx * (s + t), y, a[1] + nz * (s + t)]];
  return loft(g, [R(y0, off), R(y1, off - lean)], o);
}
export const both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };
/** X ekseni boyunca silindir */
export const xcyl = (g: GeoBuilder, r0: number, r1: number, L: number, x: number, y: number, z: number, seg = 8, o: PrimOpts & { smooth?: boolean; open?: boolean } = {}) => g.cyl(r1, r0, L, seg, x, y, z, { rz: -Math.PI / 2, ...o });
/** Z ekseni boyunca silindir */
export const zcyl = (g: GeoBuilder, r: number, L: number, x: number, y: number, z: number, seg = 10, o: PrimOpts & { smooth?: boolean } = {}) => g.cyl(r, r, L, seg, x, y, z, { rx: Math.PI / 2, ...o });

interface Chunk { g: GeoBuilder; part: number; p: V3; tag: number; r: number; flex: V2 | null; s: number[] | null; mud: boolean }
export interface PartOpts { tag?: number; p?: V3; r?: number; flex?: V2 }

export class Model {
  private ch: Chunk[] = [];
  mudH = 1.15;
  part(part: number, o: PartOpts, fn: (g: GeoBuilder) => void): this {
    const g = new GeoBuilder(); fn(g); if (g.vertexCount) this.ch.push({ g, part, p: o.p ?? [0, 0, 0], tag: o.tag ?? 0, r: o.r ?? 1, flex: o.flex ?? null, s: null, mud: part < PART.turret }); return this;
  }
  hull(fn: (g: GeoBuilder) => void, tag = 0): this { return this.part(PART.hull, { tag }, fn); }
  gear(fn: (g: GeoBuilder) => void): this { return this.part(PART.gear, {}, fn); }
  turret(fn: (g: GeoBuilder) => void, tag = 0): this { return this.part(PART.turret, { tag }, fn); }
  /** rec: geri tepme oranı 0..1 */
  barrel(trun: V3, rec: number, fn: (g: GeoBuilder) => void, tag = 0): this { return this.part(PART.barrel, { p: trun, r: rec, tag }, fn); }
  antenna(part: number, x: number, y: number, z: number, h: number, flagTag = false): this {
    this.part(part, { flex: [y, h] }, g => { g.cyl(0.05, 0.07, 0.16, 6, x, y + 0.08, z, DARK); for (let i = 0; i < 4; i++) g.cyl(0.018, 0.024, h / 4, 4, x, y + h * (i + 0.5) / 4, z, { c: 0x23231f, rough: 0.7 }); });
    if (flagTag) this.part(part, { flex: [y, h], tag: TAG.band }, g => g.box(0.34, 0.2, 0.02, x - 0.18, y + h - 0.12, z));
    return this;
  }
  lamp(x: number, y: number, z: number, r = 0.1, tail = false): this { return this.hull(g => xcyl(g, r, r, 0.06, x, y, z, 8, { c: tail ? 0x8a1a10 : 0xfff0c8, rough: 0.25 }), tail ? TAG.tail : TAG.lamp); }
  /** paletli araç yol tekeri (iki yanda) */
  roadWheel(x: number, y: number, z: number, r: number, w: number, o: { drive?: boolean; holes?: number; tone?: number } = {}): this {
    both(s => {
      const zz = z * s;
      this.part(PART.wheel, { p: [x, y, zz], r, tag: TAG.rubber }, g => { if (!o.drive) zcyl(g, r, w, x, y, zz, 14, { ...RUB, smooth: true }); });
      this.part(PART.wheel, { p: [x, y, zz], r }, g => {
        const f = zz + s * w * 0.5;
        zcyl(g, r * (o.drive ? 0.98 : 0.76), w * 0.3, x, y, f - s * w * 0.1, o.drive ? 10 : 10, PA(o.tone ?? 0.8)); zcyl(g, r * 0.26, w * 0.24, x, y, f + s * 0.02, 6, PA(0.6));
        const n = o.holes ?? 5; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; zcyl(g, r * 0.14, 0.03, x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, f + s * w * 0.05, 5, DARK); }
        if (o.drive) for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.box(r * 0.22, r * 0.2, w * 0.5, x + Math.cos(a) * r, y + Math.sin(a) * r, zz, { ...STEEL, rz: a }); }
      });
    }); return this;
  }
  /** lastik teker (iki yanda); steer: yönlü */
  tyre(x: number, y: number, z: number, r: number, w: number, steer = false, hub: PrimOpts = PA(0.75), lugs = 12): this {
    both(s => {
      const zz = z * s, part = steer ? PART.steer : PART.wheel, f = zz + s * w * 0.5;
      this.part(part, { p: [x, y, zz], r, tag: TAG.rubber }, g => {
        const c = (rr: number, zo: number): V3[] => circle(rr, 16, 1, 1, x, y).map(q => [q[0], q[1], zz + zo * s]);
        loft(g, [c(r * 0.62, w * 0.44), c(r * 0.86, w * 0.5), c(r * 0.98, w * 0.34), c(r * 0.98, -w * 0.34), c(r * 0.86, -w * 0.5), c(r * 0.62, -w * 0.44)], RUB);
        for (let i = 0; i < lugs; i++) { const a = i / lugs * Math.PI * 2; g.box(r * 0.1, r * 0.2, w * 0.82, x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97, zz, { c: 0x2b2824, rough: 0.95, rz: a }); }
      });
      this.part(part, { p: [x, y, zz], r }, g => {
        zcyl(g, r * 0.6, w * 0.5, x, y, zz + s * w * 0.12, 10, hub); zcyl(g, r * 0.3, 0.08, x, y, f - s * w * 0.08, 6, DARK);
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; zcyl(g, r * 0.07, 0.05, x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, f - s * w * 0.1, 4, STEEL); }
      });
    }); return this;
  }
  /** palet: tekerleri saran dışbükey kuşak. W: [x,y,r]; bakla adımı ≈ LINK */
  belt(W: V3[], z: number, w: number, th = 0.07): this {
    const pts: V2[] = []; for (const [x, y, r] of W) for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; pts.push([x + Math.cos(a) * (r + th), y + Math.sin(a) * (r + th)]); }
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (A: V2[]) => { const h: V2[] = []; for (const p of A) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
    const H = [...half(pts), ...half(pts.slice().reverse())], n = H.length, len: number[] = [0]; for (let i = 0; i < n; i++) len.push(len[i] + Math.hypot(H[(i + 1) % n][0] - H[i][0], H[(i + 1) % n][1] - H[i][1]));
    const links = Math.round(len[n] / LINK), k = links / len[n];
    const cx = W.reduce((a, q) => a + q[0], 0) / W.length, cy = W.reduce((a, q) => a + q[1], 0) / W.length;
    const inn = H.map((p, i) => { const a = H[(i + n - 1) % n], b = H[(i + 1) % n]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) { nx = -nx; ny = -ny; } return [p[0] - nx * th, p[1] - ny * th] as V2; });
    both(sd => {
      const P: number[] = [], S: number[] = []; const z0 = z * sd - w / 2, z1 = z * sd + w / 2;
      const quad = (a: V3, b: V3, c: V3, d: V3, sa: number, sb: number, out: V3) => {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const dt = (u[1] * v[2] - u[2] * v[1]) * out[0] + (u[2] * v[0] - u[0] * v[2]) * out[1] + (u[0] * v[1] - u[1] * v[0]) * out[2];
        if (dt >= 0) { P.push(...a, ...b, ...c, ...a, ...c, ...d); S.push(sa, sb, sb, sa, sb, sa); } else { P.push(...a, ...c, ...b, ...a, ...d, ...c); S.push(sa, sb, sb, sa, sa, sb); }
      };
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = H[i], b = H[j], ia = inn[i], ib = inn[j], s0 = len[i] * k, s1 = len[i + 1] * k; const ox = (a[0] + b[0]) / 2 - (ia[0] + ib[0]) / 2, oy = (a[1] + b[1]) / 2 - (ia[1] + ib[1]) / 2;
        quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], s0, s1, [ox, oy, 0]);
        quad([ia[0], ia[1], z0], [ib[0], ib[1], z0], [ib[0], ib[1], z1], [ia[0], ia[1], z1], s0, s1, [-ox, -oy, 0]);
        quad([a[0], a[1], z1], [b[0], b[1], z1], [ib[0], ib[1], z1], [ia[0], ia[1], z1], s0, s1, [0, 0, 1]);
        quad([a[0], a[1], z0], [b[0], b[1], z0], [ib[0], ib[1], z0], [ia[0], ia[1], z0], s0, s1, [0, 0, -1]);
      }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.computeVertexNormals();
      const g = new GeoBuilder(); g.add(G, 0, 0, 0, { c: 0x5a554c, metal: 0.35, rough: 0.6 }); this.ch.push({ g, part: PART.gear, p: [0, 0, 0], tag: TAG.belt, r: 1, flex: null, s: S, mud: true });
    }); return this;
  }
  /** aPart = (etiket*10 + parça + bükülme, pivot xyz | palet s) ; aEdge = (3 kenar uzaklığı, yuvarlak(r*100) + çamur) — toplam nitelik ≤ 15 (WebGL2 alt sınırı 16) */
  build(): THREE.BufferGeometry {
    let n = 0; const gs = this.ch.map(c => c.g.build()); for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n * 4), part = new Float32Array(n * 4), e3 = new Float32Array(n * 3), edge = new Float32Array(n * 4); let o = 0;
    gs.forEach((g, i) => {
      const c = this.ch[i], k = g.attributes.position.count, P = g.attributes.position.array as Float32Array;
      pos.set(P, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); mat.set(g.attributes.aMat.array, o * 4);
      for (let v = 0; v < k; v++) {
        const y = P[v * 3 + 1], q = (o + v) * 4; part[q] = c.tag * 10 + c.part + (c.flex ? Math.min(0.95, Math.max(0, (y - c.flex[0]) / c.flex[1] * 0.95)) : 0); part[q + 1] = c.s ? c.s[v] : c.p[0]; part[q + 2] = c.p[1]; part[q + 3] = c.p[2];
        edge[q + 3] = Math.round(c.r * 100) + 0.005 + (c.mud ? Math.min(1, Math.max(0, 1 - y / this.mudH)) * 0.98 : 0);
      }
      hardEdges(P, e3, o * 3); o += k; g.dispose();
    });
    for (let v = 0; v < n; v++) for (let i = 0; i < 3; i++) edge[v * 4 + i] = e3[v * 3 + i];
    const G = new THREE.BufferGeometry(); const A = (nm: string, a: Float32Array, s: number) => G.setAttribute(nm, new THREE.BufferAttribute(a, s));
    A('position', pos, 3); A('normal', nor, 3); A('color', col, 3); A('aMat', mat, 4); A('aPart', part, 4); A('aEdge', edge, 4); return G;
  }
}
export const LINK = 0.2;

/**
 * Üçgen köşelerine en yakın KESKİN DIŞBÜKEY kenara metre cinsinden uzaklık yazar (3 bileşen = 3 kenar; min'i alınır). Kenar aşınması/ışıltısı için.
 * Fikir: "Single-pass Wireframe Rendering" (Bærentzen ve ark., 2006) — kenar uzaklığı üçgende doğrusaldır. Uygulama özgün.
 */
function hardEdges(P: Float32Array, out: Float32Array, o: number): void {
  const nv = P.length / 3, id = new Int32Array(nv), vm = new Map<number, number>(); let c = 0;
  for (let i = 0; i < nv; i++) { const k = (Math.round(P[i * 3] * 500) + 16384) * 1073741824 + (Math.round(P[i * 3 + 1] * 500) + 16384) * 32768 + Math.round(P[i * 3 + 2] * 500) + 16384; let v = vm.get(k); if (v === undefined) vm.set(k, v = c++); id[i] = v; }
  const nt = nv / 3, N = new Float32Array(nt * 3), em = new Map<number, number>(), mate = new Int32Array(nv).fill(-1);
  for (let t = 0; t < nt; t++) {
    const a = t * 9, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l;
    for (let e = 0; e < 3; e++) { const p = id[t * 3 + (e + 1) % 3], q = id[t * 3 + (e + 2) % 3], k = p < q ? p * 1048576 + q : q * 1048576 + p, h = t * 3 + e, m = em.get(k); if (m === undefined) em.set(k, h); else if (mate[m] < 0) { mate[m] = h; mate[h] = m; } }
  }
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const h = t * 3 + e, m = mate[h], A = h * 3, B = (t * 3 + (e + 1) % 3) * 3, C = (t * 3 + (e + 2) % 3) * 3; let hard = m < 0;
    if (m >= 0) { const u = (m / 3 | 0) * 3, d = N[t * 3] * N[u] + N[t * 3 + 1] * N[u + 1] + N[t * 3 + 2] * N[u + 2], M = m * 3; hard = d < 0.84 && N[t * 3] * (P[M] - P[B]) + N[t * 3 + 1] * (P[M + 1] - P[B + 1]) + N[t * 3 + 2] * (P[M + 2] - P[B + 2]) < 1e-4; }
    if (!hard) { out[o + A + e] = out[o + B + e] = out[o + C + e] = 9; continue; }
    const bx = P[C] - P[B], by = P[C + 1] - P[B + 1], bz = P[C + 2] - P[B + 2], ax = P[A] - P[B], ay = P[A + 1] - P[B + 1], az = P[A + 2] - P[B + 2], L = Math.hypot(bx, by, bz) || 1;
    out[o + A + e] = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / L; out[o + B + e] = out[o + C + e] = 0;
  }
}
