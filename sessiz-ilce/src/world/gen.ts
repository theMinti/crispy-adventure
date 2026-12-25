// Üretici bağlamı: dünya + rastgele + doluluk ızgarası + çakışma denetimli eşya yerleştirme.
import { E, F, G, type BldType, type Building, type Container, type Prop, type RoomType, type SandboxOpts, type World } from '../core/types';
import { emptyWorld, newEdge, setEdge } from '../core/grid';
import { Rng } from '../core/rng';
import { PROPS } from '../data/props';

/** Karo doluluğu (yerleşim aşaması) */
export const enum O { free, road, walk, water, lot, plaza, out, field }
export type Face = 0 | 1 | 2 | 3; // binanın önünün baktığı yön: 0 +X, 1 +Z, 2 -X, 3 -Z (prop.rot ile aynı)
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Box { x: number; z: number; c: number; s: number; hx: number; hz: number }
/** Bir binanın oturduğu parsel */
export interface Lot extends Rect { bld: Building; face: Face; kind: string; fenced: boolean; tag?: string; front: number /*ön çizgi ile bina arası*/ }

export const mkBox = (kind: string, x: number, z: number, rot: number, yaw?: number, pad = 0): Box => {
  const d = PROPS[kind], a = yaw ?? rot * Math.PI / 2; return { x, z, c: Math.cos(a), s: Math.sin(a), hx: d.w / 2 + pad, hz: d.d / 2 + pad };
};
const proj = (b: Box, ax: number, az: number) => Math.abs((b.c * ax + b.s * az) * b.hx) + Math.abs((-b.s * ax + b.c * az) * b.hz);
/** Yönlü kutu çakışması (SAT). eps: hoş görülen iç içe geçme */
export function hitBox(a: Box, b: Box, eps = .02): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const [ax, az] of [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]]) if (Math.abs(dx * ax + dz * az) >= proj(a, ax, az) + proj(b, ax, az) - eps) return false;
  return true;
}
/** Doğru parçası kutunun içinden geçiyor mu */
export function hitSeg(b: Box, x0: number, z0: number, x1: number, z1: number, eps = .03): boolean {
  const loc = (x: number, z: number): [number, number] => { const dx = x - b.x, dz = z - b.z; return [dx * b.c + dz * b.s, -dx * b.s + dz * b.c]; };
  const [ax, az] = loc(x0, z0), [bx, bz] = loc(x1, z1); let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[ax, bx - ax, b.hx - eps], [az, bz - az, b.hz - eps]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= h) return false; continue; }
    let a = (-h - p) / d, c = (h - p) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 >= t1) return false;
  }
  return true;
}
/** grid.ts rebuildBlock ile aynı karo örtüsü */
export function propCells(N: number, kind: string, x: number, z: number, rot: number, yaw?: number): number[] {
  const d = PROPS[kind], o: number[] = [];
  if (yaw !== undefined) {
    const c = Math.cos(yaw), s = Math.sin(yaw), R = Math.ceil(Math.hypot(d.w, d.d) / 2);
    for (let j = Math.floor(z - R); j <= z + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const dx = i + .5 - x, dz = j + .5 - z; if (Math.abs(dx * c + dz * s) < d.w / 2 + .12 && Math.abs(-dx * s + dz * c) < d.d / 2 + .12) o.push(j * N + i); }
    return o;
  }
  const sx = rot & 1 ? d.d : d.w, sz = rot & 1 ? d.w : d.d;
  for (let j = Math.floor(z - sz / 2 + .3); j < z + sz / 2 - .3; j++) for (let i = Math.floor(x - sx / 2 + .3); i < x + sx / 2 - .3; i++) if (i >= 0 && j >= 0 && i < N && j < N) o.push(j * N + i);
  return o;
}

export class Gen {
  w: World; N: number; r: Rng; occ: Uint8Array; blk: Uint8Array; keep: Uint8Array; lots: Lot[] = []; opts: SandboxOpts;
  private hash = new Map<number, number[]>(); boxes: (Box | null)[] = [];
  constructor(N: number, seed: number, opts: SandboxOpts) { this.w = emptyWorld(N, seed); this.N = N; this.r = new Rng(Math.imul(seed ^ 0x5bd1e995, 2654435761) >>> 0); this.opts = opts; this.occ = new Uint8Array(N * N); this.blk = new Uint8Array(N * N); this.keep = new Uint8Array(N * N); }
  i(x: number, z: number) { return (z | 0) * this.N + (x | 0); }
  inn(x: number, z: number) { return x >= 0 && z >= 0 && x < this.N && z < this.N; }
  g(x: number, z: number): G { return this.w.ground[this.i(x, z)]; }

  // --- eşya ---
  private cells8(b: Box): number[] { const R = Math.hypot(b.hx, b.hz), o: number[] = []; for (let j = Math.floor((b.z - R) / 8); j <= Math.floor((b.z + R) / 8); j++) for (let i = Math.floor((b.x - R) / 8); i <= Math.floor((b.x + R) / 8); i++) o.push(j * 64 + i); return o; }
  overlap(b: Box, eps = .02, skip?: (p: Prop) => boolean): number { for (const c of this.cells8(b)) for (const id of this.hash.get(c) ?? []) { const p = this.w.props[id]; if (p.removed || skip?.(p)) continue; if (hitBox(b, this.boxes[id]!, eps)) return id; } return -1; }
  /** Kutu bir duvar/çit/kapı kenarını kesiyor mu */
  hitsEdge(b: Box, eps = .03): boolean {
    const ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz, N = this.N, w = this.w;
    for (let z = Math.max(0, Math.floor(b.z - ez)); z <= Math.min(N - 1, b.z + ez); z++) for (let x = Math.max(0, Math.floor(b.x - ex)); x <= Math.min(N - 1, b.x + ex); x++) { const i = z * N + x; if (w.edgeN[i] && hitSeg(b, x, z, x + 1, z, eps)) return true; if (w.edgeW[i] && hitSeg(b, x, z, x, z + 1, eps)) return true; }
    return false;
  }
  /** Denetimsiz ekle */
  add(kind: string, x: number, z: number, rot = 0, o: { yaw?: number; bt?: BldType; data?: any } = {}): Prop {
    const w = this.w, d = PROPS[kind], id = w.props.length; let cont: number | undefined;
    if (d.cont) { cont = w.containers.length; const c: Container = { id: cont, kind: d.cont, items: [], cap: d.cap ?? 20, filled: false, bldType: o.bt, x, z }; w.containers.push(c); }
    const p: Prop = { id, kind, x: +x.toFixed(3), z: +z.toFixed(3), rot: rot & 3, seed: this.r.i(0, 999999), cont, on: d.light ? kind === 'streetlamp' || kind === 'gascanopy' : undefined };
    if (o.yaw !== undefined) p.yaw = o.yaw; if (o.data) p.data = o.data; if (d.hp) p.hp = d.hp; w.props.push(p);
    const b = mkBox(kind, x, z, rot, o.yaw); this.boxes[id] = b; for (const c of this.cells8(b)) { const a = this.hash.get(c); if (a) a.push(id); else this.hash.set(c, [id]); }
    if (d.solid) for (const c of propCells(this.N, kind, x, z, rot, o.yaw)) this.blk[c] = Math.max(this.blk[c], d.h > 1.5 ? 2 : 1); return p;
  }
  /** Dışarıya, çakışmıyorsa ekle. ok: karo izni */
  put(kind: string, x: number, z: number, rot = 0, o: { yaw?: number; pad?: number; ok?: (i: number) => boolean; bt?: BldType; data?: any; keep?: boolean } = {}): Prop | null {
    const b = mkBox(kind, x, z, rot, o.yaw, o.pad ?? .05), ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz;
    if (x - ex < 1 || z - ez < 1 || x + ex > this.N - 1 || z + ez > this.N - 1) return null;
    for (let j = Math.floor(z - ez); j < z + ez; j++) for (let i = Math.floor(x - ex); i < x + ex; i++) { const k = j * this.N + i; const dx = i + .5 - x, dz = j + .5 - z; if (Math.abs(dx * b.c + dz * b.s) > b.hx + .45 || Math.abs(-dx * b.s + dz * b.c) > b.hz + .45) continue; if (this.w.bld[k] || this.blk[k] === 3 || this.w.ground[k] === G.water && !this.isRoad(k) || (!o.keep && this.keep[k]) || (o.ok && !o.ok(k))) return null; }
    if (this.hitsEdge(b, 0) || this.overlap(b) >= 0) return null; return this.add(kind, x, z, rot, o);
  }
  isRoad(k: number) { const o = this.occ[k]; return o === O.road; }

  // --- kenarlar ---
  edge(key: number, k: E, bld = 0, hp = 300) { setEdge(this.w, key, k); if (k === E.door || k === E.window || k === E.garage || k === E.gate) { const e = newEdge(key, k, bld, hp); this.w.edges.set(key, e); return e; } this.w.edges.delete(key); return null; }
  /** İki köşe arasındaki birim kenarın anahtarı */
  segKey(xa: number, za: number, xb: number, zb: number): number { return za === zb ? (za * this.N + Math.min(xa, xb)) * 2 : (Math.min(za, zb) * this.N + xa) * 2 + 1; }
  /** Kenarın iki yanındaki karolar (kuzey/batı, güney/doğu) */
  sides(key: number): [number, number] { const i = key >> 1; return key & 1 ? [i - 1, i] : [i - this.N, i]; }
  edgeAt(key: number): E { return (key & 1 ? this.w.edgeW : this.w.edgeN)[key >> 1]; }
  /** Dikdörtgen çevresine kenar: yalnız boş kenarlara; test ile atla */
  ring(q: Rect, k: E, skip?: (key: number) => boolean) { const s = (key: number) => { if (this.edgeAt(key) === E.none && !skip?.(key)) this.edge(key, k, 0, 120); }; for (let x = q.x0; x < q.x1; x++) { s((q.z0 * this.N + x) * 2); s((q.z1 * this.N + x) * 2); } for (let z = q.z0; z < q.z1; z++) { s((z * this.N + q.x0) * 2 + 1); s((z * this.N + q.x1) * 2 + 1); } }
  fill(q: Rect, g: G, only?: (i: number) => boolean) { for (let z = q.z0; z < q.z1; z++) for (let x = q.x0; x < q.x1; x++) { const i = z * this.N + x; if (this.inn(x, z) && (!only || only(i))) this.w.ground[i] = g; } }
  decal(kind: World['roadDecals'][number]['kind'], x: number, z: number, yaw = 0) { this.w.roadDecals.push({ x, z, yaw, kind }); }
  tree(kind: World['trees'][number]['kind'], x: number, z: number, s = 1): boolean { const i = this.i(x, z); if (!this.inn(x, z) || this.w.bld[i] || this.blk[i] || this.keep[i]) return false; const b: Box = { x, z, c: 1, s: 0, hx: .35, hz: .35 }; if (this.overlap(b) >= 0 || this.hitsEdge(b, 0)) return false; this.w.trees.push({ x: +x.toFixed(2), z: +z.toFixed(2), kind, s: +s.toFixed(2), rot: this.r.r(0, 6.283), hp: kind === 'bush' ? 30 : 100, seed: this.r.i(0, 1e6) }); if (kind !== 'bush') this.blk[i] = 3; return true; }
}
export type RoomSpec = [number, number, number, number, RoomType, F];

/** Düz gürültü (değer gürültüsü, 2 oktav) */
export function noise2(seed: number, x: number, z: number, s: number): number {
  const h = (a: number, b: number) => { let k = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1274126177) | 0; k = Math.imul(k ^ (k >>> 13), 1274126177); return ((k ^ (k >>> 16)) >>> 0) / 4294967296; };
  const n = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  return n(x / s, z / s) * .67 + n(x / s * 2.1 + 17, z / s * 2.1 + 5) * .33;
}
