// Harita yapım takımı: arazi, yol, siper, tünel, bina ve prop yerleştirme. Saf TypeScript; DOM/three yok.
import { FOOTPRINT, toLocal, toWorld } from '../core/layout';
import { Rng, clamp, fbm, hash2, lerp, smooth, vnoise } from '../core/rng';
import { Surface, type Biome, type BuildingType, type FortType, type MapData, type MapId, type PropType, type TimeOfDay, type Weather } from '../core/types';

export type P = readonly [number, number];
/** Önizleme ve denetim için yol eksenleri (MapData sözleşmesinde yok). */
export interface RoadInfo { path: P[]; w: number; surf: Surface }
const EXTRA = new WeakMap<MapData, { roads: RoadInfo[]; warn: string[] }>();
export const mapRoads = (m: MapData): RoadInfo[] => EXTRA.get(m)?.roads ?? [];
/** Üretim uyarıları (yalnız geliştirme aracı okur). */
export const mapWarnings = (m: MapData): string[] => EXTRA.get(m)?.warn ?? [];

export interface BuildOpts { seed?: number; weather?: Weather; time?: TimeOfDay }

/** Hücre doluluk bayrakları (yalnız üretim sırasında). */
export const F = { ROAD: 1, BLD: 2, DIG: 4, START: 8, WATER: 16, FORT: 32, LANE: 64, POINT: 128 } as const;
const ALL = 255;

// Bina yönleri: ön cephe yerel +Z. (yaw=0 → güneye, +Z'ye bakar)
export const SOUTH = 0, NORTH = Math.PI, WEST = Math.PI / 2, EAST = -Math.PI / 2;

/** Taban ölçüsü (sim/nav.ts ile aynı), binaya bırakılacak boşluk, engel türü: 0 yok, 1 yalnız araç, 2 herkes. */
export interface PropDim { w: number; d: number; pad: number; block: 0 | 1 | 2; tree?: boolean }
const tr = (pad: number): PropDim => ({ w: 0.7, d: 0.7, pad, block: 1, tree: true });
export const PROP_DIM: Record<PropType, PropDim> = {
  pine: tr(1.6), birch: tr(1.6), oak: tr(2.1), deadtree: tr(1), burnttree: tr(1), palm: tr(1.4),
  bush: { w: 1.2, d: 1.2, pad: 0.4, block: 0 }, drybush: { w: 1.1, d: 1.1, pad: 0.3, block: 0 }, reeds: { w: 1, d: 1, pad: 0.4, block: 0 },
  rock_s: { w: 1.2, d: 1.2, pad: 0.3, block: 0 }, rock_l: { w: 2.6, d: 2.4, pad: 0.8, block: 2 }, log: { w: 3, d: 0.7, pad: 0.4, block: 0 }, stump: { w: 0.8, d: 0.8, pad: 0.6, block: 0 },
  haybale: { w: 1.7, d: 1.6, pad: 0.5, block: 0 }, fence_wood: { w: 3, d: 0.3, pad: 0, block: 0 }, fence_wire: { w: 3, d: 0.3, pad: 0, block: 0 },
  wall_brick: { w: 3, d: 0.4, pad: 0, block: 2 }, wall_mud: { w: 3, d: 0.5, pad: 0, block: 2 },
  powerpole: { w: 0.4, d: 0.4, pad: 1, block: 0 }, streetlight: { w: 0.4, d: 0.4, pad: 0.6, block: 0 },
  car_a: { w: 4.3, d: 1.8, pad: 0.5, block: 2 }, car_b: { w: 4.4, d: 1.9, pad: 0.5, block: 2 }, car_wreck: { w: 4.3, d: 1.9, pad: 0.5, block: 2 },
  bus_wreck: { w: 10, d: 2.6, pad: 0.5, block: 2 }, tank_wreck: { w: 6.8, d: 3.4, pad: 0.6, block: 2 },
  container: { w: 6, d: 2.4, pad: 0.6, block: 2 }, crates: { w: 1.8, d: 1.6, pad: 0.2, block: 0 }, barrels: { w: 1.6, d: 1.4, pad: 0.2, block: 0 }, tires: { w: 1.6, d: 1.6, pad: 0.2, block: 0 },
  dumpster: { w: 2, d: 1.3, pad: 0.2, block: 2 }, bench: { w: 1.8, d: 0.6, pad: 0.3, block: 0 }, sign: { w: 0.4, d: 0.4, pad: 0.4, block: 0 },
  well: { w: 1.8, d: 1.8, pad: 0.8, block: 2 }, pipes: { w: 5, d: 1.8, pad: 0.4, block: 2 }, concrete_barrier: { w: 2, d: 0.6, pad: 0.2, block: 2 },
  rubble_pile: { w: 3.2, d: 2.6, pad: 0.1, block: 0 }, market_stall: { w: 2.6, d: 1.8, pad: 0.2, block: 0 }, watertower: { w: 4, d: 4, pad: 1, block: 2 },
  silo: { w: 5, d: 5, pad: 0.8, block: 2 }, grave: { w: 0.9, d: 0.3, pad: 0.5, block: 0 },
};
export const isWall = (t: PropType) => t === 'wall_brick' || t === 'wall_mud' || t === 'fence_wood' || t === 'fence_wire' || t === 'concrete_barrier';

export interface Box { x: number; z: number; yaw: number; w: number; d: number }
/** Yönlü iki dikdörtgen `pad` payıyla kesişiyor mu (ayırıcı eksen testi). */
export function boxHit(a: Box, b: Box, pad = 0): boolean {
  const ca = Math.cos(a.yaw), sa = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw), dx = b.x - a.x, dz = b.z - a.z;
  const c = Math.abs(ca * cb + sa * sb), s = Math.abs(ca * sb - sa * cb), aw = a.w / 2, ad = a.d / 2, bw = b.w / 2, bd = b.d / 2;
  if (Math.abs(dx * ca + dz * sa) > aw + bw * c + bd * s + pad) return false;
  if (Math.abs(-dx * sa + dz * ca) > ad + bw * s + bd * c + pad) return false;
  if (Math.abs(dx * cb + dz * sb) > bw + aw * c + ad * s + pad) return false;
  return Math.abs(-dx * sb + dz * cb) <= bd + aw * s + ad * c + pad;
}

// ------------------------------------------------------------------ eğriler
/** Catmull-Rom → ~1 m aralıklı nokta dizisi. */
export function curve(p: readonly P[]): P[] {
  if (p.length < 3) return line(p); const out: P[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1])));
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; const f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3); out.push([f(0), f(1)]); }
  }
  out.push(p[p.length - 1]); return out;
}
export function line(p: readonly P[], step = 1): P[] {
  const out: P[] = []; for (let i = 0; i < p.length - 1; i++) { const n = Math.max(1, Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / step)); for (let k = 0; k < n; k++) out.push([lerp(p[i][0], p[i + 1][0], k / n), lerp(p[i][1], p[i + 1][1], k / n)]); }
  out.push(p[p.length - 1]); return out;
}
/** Eğri boyunca `off` metre yana (sağ el: +) ötelenmiş kopya. */
export function offset(p: readonly P[], off: number): P[] {
  return p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * off, q[1] + (b[0] - a[0]) / l * off] as P; });
}
/** Eğride t (0..1) oranındaki nokta, `off` m yana; yaw = yol yönü. */
export function spot(p: readonly P[], t: number, off = 0): { x: number; z: number; yaw: number } {
  const i = clamp(Math.round(t * (p.length - 1)), 1, p.length - 2), a = p[i - 1], b = p[i + 1], yaw = Math.atan2(b[1] - a[1], b[0] - a[0]); return { x: p[i][0] - Math.sin(yaw) * off, z: p[i][1] + Math.cos(yaw) * off, yaw };
}
export function inPoly(poly: readonly P[], x: number, z: number): boolean {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j], xi = a[0], zi = a[1], xj = b[0], zj = b[1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c;
}
export const ellipse = (x: number, z: number, rx: number, rz = rx, rot = 0, n = 20): P[] => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * rz; return [x + u * Math.cos(rot) - v * Math.sin(rot), z + u * Math.sin(rot) + v * Math.cos(rot)] as P; });
export const quad = (x: number, z: number, w: number, d: number, yaw = 0): P[] => ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as const).map(([a, b]) => { const p = toWorld(x, z, yaw, a, b); return [p.x, p.z] as P; });

export type Mix = readonly (readonly [PropType, number])[];
export interface PropOpts { scale?: number; /** izin verilen doluluk bayrakları */ allow?: number; /** diğer prop'lara boşluk */ gap?: number; group?: number }

export class Kit {
  readonly N: number; readonly W: number; readonly rng: Rng;
  h: Float32Array; s: Uint8Array; dig: Float32Array; tun: Uint8Array; occ: Uint8Array; lock: Uint8Array;
  props: MapData['props'] = []; buildings: MapData['buildings'] = []; forts: MapData['forts'] = []; points: MapData['points'] = []; starts: MapData['starts'] = [];
  warn: string[] = []; roads: RoadInfo[] = [];
  private bbox: Box[] = []; private fbox: Box[] = []; private pbox: (Box & { type: PropType; group: number })[] = []; private bins: number[][]; private bw: number;
  private dist: Float32Array; private near: Int32Array; private touched: number[] = []; private groupId = 1; private maxProps = 780;

  constructor(n: number, readonly seed: number) {
    this.N = n; this.W = n + 1; this.rng = new Rng(seed);
    this.h = new Float32Array(this.W * this.W); this.lock = new Uint8Array(this.W * this.W);
    this.s = new Uint8Array(n * n); this.dig = new Float32Array(n * n); this.tun = new Uint8Array(n * n); this.occ = new Uint8Array(n * n);
    this.bw = Math.ceil(n / 8); this.bins = Array.from({ length: this.bw * this.bw }, () => []);
    this.dist = new Float32Array(this.W * this.W).fill(1e9); this.near = new Int32Array(this.W * this.W);
  }
  inside(x: number, z: number, m = 0): boolean { return x >= m && z >= m && x < this.N - m && z < this.N - m; }
  cell(x: number, z: number): number { return clamp(z | 0, 0, this.N - 1) * this.N + clamp(x | 0, 0, this.N - 1); }
  at(x: number, z: number): number {
    const w = this.W, h = this.h; x = clamp(x, 0, this.N - 0.001); z = clamp(z, 0, this.N - 0.001); const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, i = zi * w + xi;
    return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fz) + (h[i + w] * (1 - fx) + h[i + w + 1] * fx) * fz;
  }

  // ---------------------------------------------------------------- yükseklik
  relief(amp: number, freq: number, oct = 3, seed = 0): this { const w = this.W; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) this.h[j * w + i] += (fbm(i * freq, j * freq, oct, this.seed + seed) - 0.5) * 2 * amp; return this; }
  slope(fn: (x: number, z: number) => number): this { const w = this.W; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) this.h[j * w + i] += fn(i, j); return this; }
  /** Yumuşak tepe/çukur (h<0). core: 0..1 düz tepe oranı. */
  hill(x: number, z: number, rx: number, rz: number, h: number, rot = 0, core = 0): this {
    const c = Math.cos(rot), s = Math.sin(rot), R = Math.max(rx, rz) * 1.25, w = this.W;
    for (let j = Math.max(0, Math.floor(z - R)); j <= Math.min(this.N, z + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(this.N, x + R); i++) {
      const dx = i - x, dz = j - z, u = (dx * c + dz * s) / rx, v = (-dx * s + dz * c) / rz, d = Math.hypot(u, v) + (vnoise(i * 0.07, j * 0.07, this.seed + 5) - 0.5) * 0.22; if (d < 1) this.h[j * w + i] += h * (1 - smooth(core, 1, d));
    }
    return this;
  }
  /** Dikdörtgeni düzleştir; dışında `fall` metrede araziye karışır. */
  flatten(x: number, z: number, hw: number, hd: number, yaw: number, fall: number, level?: number, lock = false): number {
    const R = Math.hypot(hw, hd) + fall + 1, w = this.W; let sum = 0, n = 0;
    const each = (r: number, fn: (k: number, d: number) => void) => { for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(this.N, z + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(this.N, x + r); i++) { const l = toLocal(x, z, yaw, i, j); fn(j * w + i, Math.hypot(Math.max(0, Math.abs(l.x) - hw), Math.max(0, Math.abs(l.z) - hd))); } };
    if (level === undefined) { each(R, (k, d) => { if (d < 0.01) { sum += this.h[k]; n++; } }); level = n ? sum / n : this.at(x, z); }
    each(R, (k, d) => { if (this.lock[k]) return; const t = 1 - smooth(0, 1, d / fall); if (t > 0) this.h[k] = lerp(this.h[k], level!, t); if (lock && d < 0.01) { this.h[k] = level!; this.lock[k] = 1; } });
    return level;
  }
  /** Mermi çukuru (taban arazisine işlenir). */
  crater(x: number, z: number, r: number, depth: number, surf: Surface | null = Surface.Dirt): void {
    if (!this.inside(x, z, r + 2)) return; const w = this.W;
    for (let j = Math.floor(z - r * 1.5); j <= z + r * 1.5; j++) for (let i = Math.floor(x - r * 1.5); i <= x + r * 1.5; i++) {
      const k = this.cell(i, j), bad = this.occ[k] & (F.ROAD | F.BLD | F.START | F.WATER | F.FORT);
      const d = Math.hypot(i - x, j - z) / r; if (!bad && d < 1.45 && !this.lock[j * w + i]) this.h[j * w + i] -= d < 1 ? depth * (1 - d * d) : -depth * 0.2 * (1 - Math.abs(d - 1.2) / 0.25);
      if (!bad && surf !== null && !this.dig[k] && Math.hypot(i + 0.5 - x, j + 0.5 - z) / r < 0.95 + hash2(i, j, 3) * 0.35) this.s[k] = surf;
    }
  }
  /** Eğim sınırla: komşu köşe farkı `max` metreyi aşmasın. */
  relax(max: number, iter = 14): void {
    const w = this.W, h = this.h, L = this.lock; const fix = (a: number, b: number) => { const d = h[b] - h[a]; if (Math.abs(d) <= max) return 0; const e = (Math.abs(d) - max) * Math.sign(d); if (L[a] && L[b]) return 0; if (L[a]) h[b] -= e; else if (L[b]) h[a] += e; else { h[a] += e / 2; h[b] -= e / 2; } return 1; };
    for (let t = 0; t < iter; t++) { let c = 0; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (i < this.N) c += fix(k, k + 1); if (j < this.N) c += fix(k, k + w); } if (!c) break; }
  }

  // ---------------------------------------------------------------- yüzey
  paint(fn: (x: number, z: number, cur: Surface) => Surface): this { const n = this.N; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; this.s[k] = fn(i + 0.5, j + 0.5, this.s[k]); } return this; }
  /** Çokgen boya. edge: kenar bozulması (m). keep: dokunulmayacak bayraklar. */
  area(poly: readonly P[], surf: Surface | ((x: number, z: number) => Surface | null), edge = 1.2, keep: number = F.ROAD | F.BLD | F.WATER): this {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.max(0, Math.floor(z0 - 1)); j < Math.min(this.N, z1 + 1); j++) for (let i = Math.max(0, Math.floor(x0 - 1)); i < Math.min(this.N, x1 + 1); i++) {
      const k = j * this.N + i; if (this.occ[k] & keep) continue; const nx = (vnoise(i * 0.35, j * 0.35, 41) - 0.5) * 2 * edge, nz = (vnoise(i * 0.35, j * 0.35, 77) - 0.5) * 2 * edge;
      if (inPoly(poly, i + 0.5 + nx, j + 0.5 + nz)) { const s = typeof surf === 'function' ? surf(i + 0.5, j + 0.5) : surf; if (s !== null) this.s[k] = s; }
    }
    return this;
  }
  mark(poly: readonly P[], flag: number): this { this.area(poly, (x, z) => { this.occ[this.cell(x, z)] |= flag; return null; }, 0, 0); return this; }
  /** Yola R m'den yakın köşe/hücreler için en yakın eğri noktası: fn(k, d, i) */
  private along(path: readonly P[], R: number, vert: boolean, fn: (k: number, d: number, i: number) => void): void {
    const o = vert ? 0 : 0.5, n = vert ? this.W : this.N, D = this.dist, Q = this.near, T = this.touched; T.length = 0;
    for (let i = 0; i < path.length; i++) {
      const x = path[i][0], z = path[i][1], x0 = Math.max(0, Math.floor(x - R)), x1 = Math.min(n - 1, x + R), z1 = Math.min(n - 1, z + R), R2 = R * R;
      for (let b = Math.max(0, Math.floor(z - R)); b <= z1; b++) { const dz = b + o - z, dz2 = dz * dz; for (let a = x0; a <= x1; a++) { const dx = a + o - x, d = dx * dx + dz2, k = b * n + a; if (d < R2 && d < D[k]) { if (D[k] > 1e8) T.push(k); D[k] = d; Q[k] = i; } } }
    }
    for (let i = 0; i < T.length; i++) { const k = T[i], d = Math.sqrt(D[k]); D[k] = 1e9; fn(k, d, Q[k]); }
  }
  /** Yol: araziyi tesviye eder, boyar, araç koridoru olarak işaretler. */
  road(path: readonly P[], w: number, surf: Surface, o: { shoulder?: number; shoulderSurf?: Surface; ragged?: number; grade?: number; flag?: number; patch?: [Surface, number]; over?: boolean } = {}): P[] {
    const { shoulder = 0, shoulderSurf = Surface.Dirt, ragged = 0, grade = 5, flag = F.ROAD } = o; const n = path.length; this.roads.push({ path: path as P[], w, surf });
    if (grade > 0) {
      let lv = path.map(p => this.at(p[0], p[1])); for (let t = 0; t < 3; t++) lv = lv.map((_, i) => { let s = 0, c = 0; for (let k = -7; k <= 7; k++) { const j = i + k; if (j >= 0 && j < n) { s += lv[j]; c++; } } return s / c; });
      this.along(path, w / 2 + grade, true, (k, d, i) => { if (!this.lock[k]) this.h[k] = lerp(this.h[k], lv[i], 1 - smooth(w / 2 + 0.3, w / 2 + grade, d)); });
    }
    this.along(path, w / 2 + shoulder + ragged + 1, false, (k, d) => {
      const x = k % this.N, z = (k / this.N) | 0, r = ragged ? (vnoise(x * 0.3, z * 0.3, 9) - 0.5) * 2 * ragged : 0;
      if (this.occ[k] & (F.BLD | F.WATER) && !o.over) return;
      if (d + r < w / 2) this.s[k] = o.patch && fbm(x * 0.13, z * 0.13, 2, 31) > o.patch[1] ? o.patch[0] : surf;
      else if (d + r * 1.5 < w / 2 + shoulder && !(this.occ[k] & F.ROAD)) this.s[k] = shoulderSurf;
      if (d < w / 2 + 0.5) this.occ[k] |= flag;
    });
    return path as P[];
  }
  /** Görünmez açık koridor: ağaç/engel konmaz, zemin değişmez. */
  lane(path: readonly P[], w: number): this { this.along(path, w / 2, false, k => { this.occ[k] |= F.LANE; }); return this; }
  smoothRoads(iter = 2): void { const w = this.W, h = this.h; for (let t = 0; t < iter; t++) { const c = h.slice(); for (let j = 1; j < this.N; j++) for (let i = 1; i < this.N; i++) { if (!(this.occ[j * this.N + i] & F.ROAD)) continue; const k = j * w + i; if (!this.lock[k]) h[k] = (c[k] * 2 + c[k - 1] + c[k + 1] + c[k - w] + c[k + w]) / 6; } } }

  /** Kuru yatak/yarık: yol tesviyesinden ÖNCE çağır. */
  carve(path: readonly P[], w: number, depth: number, fall = 4, surf: Surface | null = null): void {
    const n = path.length; this.along(path, w / 2 + fall, true, (k, d, i) => { this.h[k] -= depth * (1 - smooth(w / 2 - 1, w / 2 + fall, d)) * smooth(0, 8, Math.min(i, n - 1 - i) + 2); });
    if (surf !== null) this.along(path, w / 2 + 2, false, (k, d) => { if (d + (vnoise(k % this.N * 0.3, (k / this.N | 0) * 0.3, 21) - 0.5) * 3 < w / 2) this.s[k] = surf; });
  }
  /** Dere: yollardan SONRA çağır; yol hücreleri köprü/geçit olarak kuru kalır. Kıyı `bank`, yatak `bed` seviyesine oturur (düz su düzlemi için). fords: sığ geçit daireleri. */
  river(path: readonly P[], width: (i: number) => number, bank: number, bed: number, o: { valley?: number; fords?: { x: number; z: number; r: number }[] } = {}): void {
    const { valley = 14, fords = [] } = o, n = this.N, W = this.W, wmax = Math.max(...path.map((_, i) => width(i))); const lvl = new Float32Array(W * W).fill(1e9);
    this.along(path, wmax / 2 + valley, true, (k, d, i) => { const w = width(i) / 2; if (!this.lock[k]) this.h[k] = lerp(this.h[k], bank, 1 - smooth(w + 1, w + valley, d)); lvl[k] = d - w; });
    const wet = (x: number, z: number) => !fords.some(f => Math.hypot(x - f.x, z - f.z) < f.r);
    this.along(path, wmax / 2 + 3, false, (k, d, i) => {
      const x = k % n, z = (k / n) | 0, e = d - width(i) / 2 + (vnoise(x * 0.4, z * 0.4, 14) - 0.5) * 1.1; if (this.occ[k] & F.ROAD) return;
      if (e < 0) { if (wet(x + 0.5, z + 0.5)) { this.s[k] = Surface.Water; this.occ[k] |= F.WATER; } else { this.s[k] = hash2(x, z, 4) > 0.5 ? Surface.Mud : Surface.Dirt; this.occ[k] |= F.LANE; } } else if (e < 1.6 && this.s[k] !== Surface.Road) this.s[k] = hash2(x, z, 6) > 0.35 ? Surface.Mud : Surface.Dirt;
    });
    for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
      const k = j * W + i, d = lvl[k]; if (d > 4) continue; const c = [j * n + i, j * n + i - 1, (j - 1) * n + i, (j - 1) * n + i - 1];
      if (c.some(q => this.occ[q] & F.ROAD)) { if (d < 1) { this.h[k] = Math.max(this.h[k], bank); this.lock[k] = 1; } continue; }
      if (!wet(i, j)) { if (d < 1) this.h[k] = Math.min(this.h[k], bank + (bed - bank) * 0.5); continue; }
      if (c.some(q => this.occ[q] & F.WATER)) { this.h[k] = bank + (bed - bank) * (1 - smooth(-2, 0.8, d) * 0.75); this.lock[k] = 1; }
    }
  }

  // ---------------------------------------------------------------- başlangıç, bölge
  start(x: number, z: number, yaw: number, surf: Surface | null = Surface.Dirt, r = 22): void {
    this.starts.push({ x, z, yaw }); this.flatten(x, z, 15, 15, 0, 12); const n = this.N;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - z), k = j * n + i; if (d < r) this.occ[k] |= F.START; if (surf !== null && !(this.occ[k] & (F.ROAD | F.WATER)) && d < 11 + (fbm(i * 0.12, j * 0.12, 2, 5) - 0.5) * 12) this.s[k] = surf; }
  }
  point(name: string, x: number, z: number, r: number, sector: number): void { this.points.push({ name, x, z, r, sector }); this.mark(ellipse(x, z, 2.6), F.POINT); }

  // ---------------------------------------------------------------- siper / tünel
  /** 2 hücre genişlik siper. crenel: traversli ateş hattı, zigzag: iletişim siperi. */
  trench(path: readonly P[], style: 'crenel' | 'zigzag' | 'line' = 'crenel', amp = 1.5, bay = 7): void {
    const src = line(path, 0.5), out: P[] = []; let s = 0, side = 1, next = bay * 0.5;
    if (style === 'line') out.push(...src); else for (let i = 0; i < src.length; i++) {
      if (i) s += Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1]); const a = src[Math.max(0, i - 4)], b = src[Math.min(src.length - 1, i + 4)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; const end = i === 0 || i === src.length - 1;
      if (style === 'crenel') { if (s > next && !end) { side = -side; next = s + (side > 0 ? bay : bay * 0.6) + (this.rng.next() - 0.5) * 1.6; } const q = end ? 0 : side * amp; out.push([src[i][0] + nx * q, src[i][1] + nz * q]); }
      else { const t = (s / bay) % 2, q = end ? 0 : (t < 1 ? t * 2 - 1 : 3 - t * 2) * amp; out.push([src[i][0] + nx * q, src[i][1] + nz * q]); }
    }
    const n = this.N; for (const [x, z] of line(out, 0.4)) { const cx = Math.round(x), cz = Math.round(z); for (let j = cz - 1; j <= cz; j++) for (let i = cx - 1; i <= cx; i++) if (i >= 4 && j >= 4 && i < n - 4 && j < n - 4) { const k = j * n + i; if (!(this.occ[k] & (F.ROAD | F.BLD | F.WATER | F.START | F.LANE))) this.dig[k] = 1; } }
    for (let j = 3; j < n - 3; j++) for (let i = 3; i < n - 3; i++) if (this.dig[j * n + i]) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const k = (j + b) * n + i + a, m = Math.max(Math.abs(a), Math.abs(b)); if (this.occ[k] & (F.ROAD | F.WATER)) continue; if (m < 2) { this.occ[k] |= F.DIG; if (!(this.occ[k] & F.BLD)) this.s[k] = Surface.Dirt; } else if (hash2(i + a, j + b, 8) > 0.55 && this.s[k] !== Surface.Concrete) this.s[k] = Surface.Dirt; }
  }
  tunnel(path: readonly P[]): void { for (const [x, z] of line(path, 0.4)) { const cx = Math.round(x), cz = Math.round(z); for (let j = cz - 1; j <= cz; j++) for (let i = cx - 1; i <= cx; i++) if (this.inside(i, j, 4)) this.tun[j * this.N + i] = 1; } }
  room(x: number, z: number, w: number, d: number): void { for (let j = Math.round(z - d / 2); j < Math.round(z + d / 2); j++) for (let i = Math.round(x - w / 2); i < Math.round(x + w / 2); i++) if (this.inside(i, j, 4)) this.tun[j * this.N + i] = 1; }
  /** Tünel ağzı: galerinin tam üstünde, tarafsız ve gizli. */
  hatch(x: number, z: number, yaw = 0): void { this.fort('tunnel', x, z, yaw); this.tunnel([[x, z], [x, z]]); }

  // ---------------------------------------------------------------- yapılar
  private freeBuilding(b: Box, gap: number): boolean {
    const r = Math.hypot(b.w, b.d) / 2; const c = Math.abs(Math.cos(b.yaw)) > 0.5, hw = (c ? b.w : b.d) / 2 + 1, hd = (c ? b.d : b.w) / 2 + 1;
    if (b.x - hw < 4 || b.z - hd < 4 || b.x + hw > this.N - 4 || b.z + hd > this.N - 4) return false;
    for (const o of this.bbox) if (Math.hypot(o.x - b.x, o.z - b.z) < r + 14 && boxHit(b, o, gap)) return false; for (const o of this.fbox) if (boxHit(b, o, 1.2)) return false;
    for (let z = Math.floor(b.z - hd + 0.5); z < b.z + hd - 0.5; z++) for (let x = Math.floor(b.x - hw + 0.5); x < b.x + hw - 0.5; x++) if (this.occ[this.cell(x, z)] & (F.ROAD | F.DIG | F.START | F.WATER | F.LANE | F.POINT)) return false;
    return true;
  }
  /** Bina yerleştir. Yer uygun değilse en yakın uygun konuma (en çok `nudge` m) kaydırır. */
  bld(type: BuildingType, x: number, z: number, yaw = 0, o: { gap?: number; nudge?: number; yard?: Surface | null; yardR?: number; fall?: number } = {}): boolean {
    const f = FOOTPRINT[type], gap = o.gap ?? 2.6, nud = o.nudge ?? 5; let best: Box | null = null;
    for (let r = 0; r <= nud && !best; r += 0.5) { const n = r ? Math.ceil(r * 8) : 1; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b: Box = { x: Math.round((x + Math.cos(a) * r) * 2) / 2, z: Math.round((z + Math.sin(a) * r) * 2) / 2, yaw, w: f.w, d: f.d }; if (this.freeBuilding(b, gap)) { best = b; break; } } }
    if (!best) { this.warn.push(`bina sığmadı: ${type} @${x},${z}`); return false; }
    this.bbox.push(best); this.buildings.push({ type, x: best.x, z: best.z, yaw }); this.flatten(best.x, best.z, f.w / 2 + 1, f.d / 2 + 1, yaw, o.fall ?? 5, undefined, true);
    const R = Math.hypot(f.w, f.d) / 2 + (o.yardR ?? 2.5) + 1; const yard = o.yard === undefined ? Surface.Dirt : o.yard;
    for (let j = Math.floor(best.z - R); j <= best.z + R; j++) for (let i = Math.floor(best.x - R); i <= best.x + R; i++) {
      if (!this.inside(i, j)) continue; const l = toLocal(best.x, best.z, yaw, i + 0.5, j + 0.5), dx = Math.abs(l.x) - f.w / 2, dz = Math.abs(l.z) - f.d / 2, d = Math.max(dx, dz), k = j * this.N + i;
      if (d < 0) this.s[k] = Surface.Floor; if (d < 1) this.occ[k] |= F.BLD; else if (yard !== null && d < (o.yardR ?? 2.5) * (0.6 + vnoise(i * 0.4, j * 0.4, 12) * 0.7) && !(this.occ[k] & (F.ROAD | F.WATER | F.DIG))) this.s[k] = yard;
      if (l.z > 0 && dz < 3 && dz >= 0 && Math.abs(l.x) < 1.6) this.occ[k] |= F.LANE; // kapı önü açık kalsın
    }
    return true;
  }
  fort(type: FortType, x: number, z: number, yaw = 0, side = -1, onRoad = false): boolean {
    const f = FOOTPRINT[type], b: Box = { x, z, yaw, w: f.w, d: f.d }, r = Math.hypot(f.w, f.d) / 2; if (!this.inside(x, z, 4 + r)) return false;
    for (const o of this.bbox) if (boxHit(b, o, 0.5)) { this.warn.push(`fort binaya denk: ${type} @${x.toFixed(0)},${z.toFixed(0)}`); return false; } for (const o of this.fbox) if (boxHit(b, o, type === 'wire' ? -0.15 : 0.1)) return false;
    const bad = type === 'tunnel' || type === 'bunker' ? F.ROAD | F.WATER | F.DIG | F.BLD   : onRoad ? F.WATER : F.ROAD | F.WATER; let hit = false, trench = false;
    this.cells(b, 0.1, k => { if (this.occ[k] & bad) hit = true; if (this.dig[k]) trench = true; }); if (hit || (trench && type !== 'mgnest')) { this.warn.push(`fort sığmadı: ${type} @${x.toFixed(0)},${z.toFixed(0)}`); return false; }
    for (const o of this.pbox) if (boxHit(b, o, 0.2)) return false;
    if (type === 'bunker') this.flatten(x, z, 3.4, 3.2, yaw, 3, undefined, true); if (type === 'tunnel') this.flatten(x, z, 1.8, 1.8, yaw, 2.5, undefined, true);
    this.fbox.push(b); this.forts.push({ type, x, z, yaw, side }); this.cells(b, 0.4, k => { this.occ[k] |= F.FORT; }); return true;
  }
  /** Tel örgü hattı (5 m parçalar, yerel Z hat boyunca). skip: boş bırakılacak parça oranı. */
  wire(path: readonly P[], skip = 0.12): void { const pl = line(path, 0.5); let a = 0; for (let i = 1; i < pl.length; i++) { if (Math.hypot(pl[i][0] - pl[a][0], pl[i][1] - pl[a][1]) < 5) continue; const [x0, z0] = pl[a], [x1, z1] = pl[i]; a = i; if (this.rng.chance(skip)) continue; const w = this.warn.length; this.fort('wire', (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0) - Math.PI / 2); this.warn.length = w; } }
  private cells(b: Box, pad: number, fn: (k: number) => void): void { if (this.inside(b.x, b.z)) fn(this.cell(b.x, b.z)); /* çapraz küçük kutu hiçbir hücre merkezine denk gelmeyebilir */ const R = Math.hypot(b.w, b.d) / 2 + pad + 1, c = Math.cos(b.yaw), s = Math.sin(b.yaw); for (let j = Math.floor(b.z - R); j <= b.z + R; j++) for (let i = Math.floor(b.x - R); i <= b.x + R; i++) { if (!this.inside(i, j)) continue; const dx = i + 0.5 - b.x, dz = j + 0.5 - b.z; if (Math.abs(dx * c + dz * s) <= b.w / 2 + pad + 0.35 && Math.abs(-dx * s + dz * c) <= b.d / 2 + pad + 0.35) fn(j * this.N + i); } }

  // ---------------------------------------------------------------- prop
  prop(type: PropType, x: number, z: number, yaw = 0, o: PropOpts = {}): boolean {
    if (this.props.length >= this.maxProps) return false; const D = PROP_DIM[type], sc = o.scale ?? 1, b = { x, z, yaw, w: D.w * sc, d: D.d * sc, type, group: o.group ?? 0 };
    const ex = Math.abs(Math.cos(yaw)) * b.w / 2 + Math.abs(Math.sin(yaw)) * b.d / 2, ez = Math.abs(Math.sin(yaw)) * b.w / 2 + Math.abs(Math.cos(yaw)) * b.d / 2;
    if (x - ex < 4 || z - ez < 4 || x + ex > this.N - 4 || z + ez > this.N - 4) return false;
    let bad = false; const mask = ALL & ~F.BLD & ~(o.allow ?? 0); this.cells(b, D.tree ? 0.5 : 0, k => { if (this.occ[k] & mask) bad = true; }); if (bad) return false;
    for (const q of this.bbox) if (Math.abs(q.x - x) < 20 && Math.abs(q.z - z) < 20 && boxHit(b, q, D.pad)) return false;
    const gap = o.gap ?? 0.15, R = Math.max(gap, 0) + 7, bx0 = clamp((x - R) >> 3, 0, this.bw - 1), bx1 = clamp((x + R) >> 3, 0, this.bw - 1), bz0 = clamp((z - R) >> 3, 0, this.bw - 1), bz1 = clamp((z + R) >> 3, 0, this.bw - 1);
    for (let j = bz0; j <= bz1; j++) for (let i = bx0; i <= bx1; i++) for (const q of this.bins[j * this.bw + i]) { const p = this.pbox[q]; if (b.group && p.group === b.group) continue; if (boxHit(b, p, D.tree || PROP_DIM[p.type].tree ? Math.max(gap, 0.5) : gap)) return false; }
    this.bins[(z >> 3) * this.bw + (x >> 3)].push(this.pbox.length); this.pbox.push(b); this.props.push(sc === 1 ? { type, x: r2(x), z: r2(z), yaw: r3(yaw) } : { type, x: r2(x), z: r2(z), yaw: r3(yaw), scale: r2(sc) }); return true;
  }
  pick(m: Mix): PropType { let t = 0; for (const [, w] of m) t += w; let r = this.rng.next() * t; for (const [k, w] of m) if ((r -= w) <= 0) return k; return m[0][0]; }
  scaleOf(t: PropType): number { const r = this.rng; return PROP_DIM[t].tree ? r.range(0.8, 1.25) : t === 'bush' || t === 'drybush' || t === 'reeds' ? r.range(0.75, 1.3) : t === 'rock_l' || t === 'rock_s' || t === 'rubble_pile' ? r.range(0.8, 1.2) : 1; }
  scatter(type: PropType, x: number, z: number, o: PropOpts = {}): boolean { return this.prop(type, x, z, this.rng.range(-Math.PI, Math.PI), { scale: this.scaleOf(type), ...o }); }
  /** Doğal küme: yoğunluk gürültüsü + değişken aralık. Kenara doğru seyrelir. */
  grove(poly: readonly P[], count: number, mix: Mix, o: { min?: number; max?: number; thr?: number; freq?: number; alt?: Mix; seed?: number; /** konmayacak yüzeyler */ not?: Surface[] } = {}): number {
    const { min = 2, max = 4.6, thr = 0.4, freq = 0.055, alt, seed = 0, not } = o; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let t = 0; t < count * 14 && n < count; t++) {
      const x = this.rng.range(x0, x1), z = this.rng.range(z0, z1); if (!inPoly(poly, x, z) || not?.includes(this.s[this.cell(x, z)])) continue; const q = fbm(x * freq, z * freq, 3, this.seed + 61 + seed); if (q < thr) continue;
      const u = smooth(thr, thr + 0.28, q); if (this.rng.next() > 0.35 + u) continue; const m = alt && vnoise(x * 0.035, z * 0.035, this.seed + 90 + seed) > 0.52 ? alt : mix; if (this.scatter(this.pick(m), x, z, { gap: lerp(max, min, u) - 0.7 })) n++;
    }
    return n;
  }
  /** Ağaç hattı (rüzgârkıran): sıralı ama aksak. */
  belt(path: readonly P[], mix: Mix, o: { rows?: number; step?: number; width?: number; under?: Mix; underP?: number; hole?: number } = {}): void {
    const { rows = 2, step = 3.2, width = 2.6, under, underP = 0.4, hole = 0.35 } = o, pl = line(path, 0.5), r = this.rng;
    for (let w = 0; w < rows; w++) { const off = (w - (rows - 1) / 2) * width, q = offset(pl, off); for (let s = r.range(0, step); s < q.length * 0.5; s += step * r.range(0.75, 1.35)) { const [x, z] = q[Math.min(q.length - 1, Math.floor(s * 2))]; if (fbm(x * 0.09, z * 0.09, 2, this.seed + 20) < hole) continue; const jx = r.range(-0.6, 0.6), jz = r.range(-0.6, 0.6); this.scatter(this.pick(mix), x + jx, z + jz, { gap: 0.9 }); if (under && r.chance(underP)) this.scatter(this.pick(under), x + r.range(-1.8, 1.8), z + r.range(-1.8, 1.8)); } }
  }
  /** 3 m'lik çit/duvar parçaları uç uca. Yol/şerit geçen yerde kendiliğinden kapı açılır. */
  fence(type: PropType, path: readonly P[], o: { skip?: number; allow?: number; bent?: boolean; len?: number } = {}): void {
    const g = ++this.groupId, L = o.len ?? PROP_DIM[type].w, put = (a: P, b: P) => { if (o.skip && this.rng.chance(o.skip)) return; this.prop(type, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), { group: g, gap: 0, allow: (o.allow ?? 0) | F.POINT }); };
    if (o.bent) { let a = path[0]; for (const p of line(path, 0.25)) if (Math.hypot(p[0] - a[0], p[1] - a[1]) >= L) { put(a, p); a = p; } return; }
    for (let i = 0; i < path.length - 1; i++) { const [a, b] = [path[i], path[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / L); for (let k = 0; k < n; k++) { const f = (t: number): P => [a[0] + (b[0] - a[0]) / l * L * t, a[1] + (b[1] - a[1]) / l * L * t]; put(f(k), f(k + 1)); } }
  }
  /** Yol boyu direk. faceRoad: direğin +X'i yola dönük. */
  poles(type: PropType, path: readonly P[], off: number, step = 24, o: { start?: number; faceRoad?: boolean; allow?: number } = {}): void {
    const q = offset(path, off); let last: P | null = null, s = 0, need = o.start ?? 4;
    for (let i = 1; i < q.length; i++) { s += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); if (s < need) continue; const a = path[i - 1], b = path[i], y = Math.atan2(b[1] - a[1], b[0] - a[0]); if (last && Math.hypot(last[0] - q[i][0], last[1] - q[i][1]) < step - 2) continue; if (this.prop(type, q[i][0], q[i][1], o.faceRoad ? y - Math.sign(off) * Math.PI / 2 : y, { allow: o.allow })) { last = q[i]; need = s + step; } }
  }

  finish(id: MapId, meta: { name: string; desc: string; biome: Biome; weather: Weather; time: TimeOfDay }, o: BuildOpts, maxSlope = 0.55): MapData {
    this.relax(maxSlope); const h = this.h; let bad = 0; for (let i = 0; i < h.length; i++) if (!Number.isFinite(h[i])) { h[i] = 0; bad++; } if (bad) this.warn.push(`${bad} geçersiz yükseklik`);
    const m: MapData = { id, ...meta, weather: o.weather ?? meta.weather, time: o.time ?? meta.time, size: this.N, height: h, surface: this.s, dig: this.dig, tunnel: this.tun, props: this.props, buildings: this.buildings, forts: this.forts, points: this.points, starts: this.starts };
    EXTRA.set(m, { roads: this.roads, warn: this.warn }); return m;
  }
}
const r2 = (v: number) => Math.round(v * 100) / 100, r3 = (v: number) => Math.round(v * 1000) / 1000;
