// Karo/kenar yardımcıları — sim, ışık, görüş ve dünya üreticisi ortak kullanır.
import { E, type EdgeObj, type World } from './types';
import { PROPS } from '../data/props';
export const idx = (w: World, x: number, z: number) => (z | 0) * w.N + (x | 0);
export const inside = (w: World, x: number, z: number) => x >= 0 && z >= 0 && x < w.N && z < w.N;
export const edgeKind = (w: World, key: number): E => (key & 1 ? w.edgeW : w.edgeN)[key >> 1];
export function setEdge(w: World, key: number, k: E): void { (key & 1 ? w.edgeW : w.edgeN)[key >> 1] = k; }
/** Kenarın uçları (dünya xz) */
export function edgeSeg(w: World, key: number): [number, number, number, number] { const i = key >> 1, x = i % w.N, z = (i / w.N) | 0; return key & 1 ? [x, z, x, z + 1] : [x, z, x + 1, z]; }
export const edgeMid = (w: World, key: number): [number, number] => { const s = edgeSeg(w, key); return [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]; };
/** Komşu iki karo arasındaki kenar anahtarı */
export function edgeBetween(w: World, x0: number, z0: number, x1: number, z1: number): number { return x0 === x1 ? (Math.max(z0, z1) * w.N + x0) * 2 : (z0 * w.N + Math.max(x0, x1)) * 2 + 1; }
/** Görüşü/ışığı keser mi */
export function edgeOpaque(w: World, key: number): boolean {
  const k = edgeKind(w, key); if (k === E.none || k === E.fence || k === E.low || k === E.gate) return false; if (k === E.wall || k === E.hedge) return true; const e = w.edges.get(key); if (!e) return k !== E.window;
  if (k === E.window) return e.planks >= 3 || e.metal > 0 || e.curtain === 2; if (k === E.built) return e.hp > 0 && !e.open; return !e.open && !e.broken;
}
/** Yürümeyi keser mi (tırmanma hariç) */
export function edgeSolid(w: World, key: number): boolean {
  const k = edgeKind(w, key); if (k === E.none) return false; if (k === E.door || k === E.gate || k === E.garage || k === E.built) { const e = w.edges.get(key); return !e || (!e.open && !e.broken) || e.planks > 0 || e.metal > 0; } return true;
}
export function propSize(kind: string, rot: number): [number, number] { const p = PROPS[kind]; if (!p) return [1, 1]; return rot & 1 ? [p.d, p.w] : [p.w, p.d]; }
/** Karo engellerini prop ve ağaçlardan yeniden kur. */
export function rebuildBlock(w: World): void {
  w.block.fill(0);
  for (const p of w.props) { if (p.removed) continue; const d = PROPS[p.kind]; if (!d || !d.solid) continue; const v = d.h > 1.5 ? 2 : 1;
    if (p.yaw !== undefined) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), R = Math.ceil(Math.hypot(d.w, d.d) / 2); for (let z = Math.floor(p.z - R); z <= p.z + R; z++) for (let x = Math.floor(p.x - R); x <= p.x + R; x++) { if (!inside(w, x, z)) continue; const dx = x + .5 - p.x, dz = z + .5 - p.z, u = dx * c + dz * s, q = -dx * s + dz * c; if (Math.abs(u) < d.w / 2 + .12 && Math.abs(q) < d.d / 2 + .12) w.block[z * w.N + x] = Math.max(w.block[z * w.N + x], v); } continue; }
    const [sx, sz] = propSize(p.kind, p.rot); for (let z = Math.floor(p.z - sz / 2 + .3); z < p.z + sz / 2 - .3; z++) for (let x = Math.floor(p.x - sx / 2 + .3); x < p.x + sx / 2 - .3; x++) if (inside(w, x, z)) w.block[z * w.N + x] = Math.max(w.block[z * w.N + x], v); }
  for (const t of w.trees) if (t.kind !== 'bush' && t.felled === undefined && inside(w, t.x, t.z)) w.block[idx(w, t.x, t.z)] = 3;
}
/** Izgarada ışın: engel mesafesi (m). opaque=true görüş, false yürüme/mermi. hit: çarpan kenar anahtarı ya da -1 (karo) / -2 (yok) */
export const rayHit = { d: 0, key: -2, x: 0, z: 0 };
export function rayGrid(w: World, x0: number, z0: number, yaw: number, max: number, sight: boolean): number {
  const dx = Math.cos(yaw), dz = Math.sin(yaw); let x = Math.floor(x0), z = Math.floor(z0); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1; const ix = Math.abs(1 / (dx || 1e-9)), iz = Math.abs(1 / (dz || 1e-9));
  let tx = (dx > 0 ? x + 1 - x0 : x0 - x) * ix, tz = (dz > 0 ? z + 1 - z0 : z0 - z) * iz, t = 0;
  for (;;) { let key: number; if (tx < tz) { t = tx; tx += ix; key = (z * w.N + (sx > 0 ? x + 1 : x)) * 2 + 1; x += sx; } else { t = tz; tz += iz; key = ((sz > 0 ? z + 1 : z) * w.N + x) * 2; z += sz; }
    if (t >= max || !inside(w, x, z)) { rayHit.d = Math.min(t, max); rayHit.key = -2; break; }
    if (sight ? edgeOpaque(w, key) : (edgeSolid(w, key) && ![E.fence, E.low, E.gate].includes(edgeKind(w, key)))) { rayHit.d = t; rayHit.key = key; break; } if (w.block[z * w.N + x] === 2) { rayHit.d = t; rayHit.key = -1; break; } }
  rayHit.x = x0 + dx * rayHit.d; rayHit.z = z0 + dz * rayHit.d; return rayHit.d;
}
export const los = (w: World, x0: number, z0: number, x1: number, z1: number): boolean => { const d = Math.hypot(x1 - x0, z1 - z0); return d < .01 || rayGrid(w, x0, z0, Math.atan2(z1 - z0, x1 - x0), d, true) >= d - .02; };
export function newEdge(key: number, kind: E, bld: number, hp: number): EdgeObj { return { key, kind, bld, open: false, locked: false, broken: false, hp, maxHp: hp, planks: 0, metal: 0, curtain: 0, hitT: -99, openT: -99 }; }
export function emptyWorld(N: number, seed: number): World { const n = N * N; return { N, seed, ground: new Uint8Array(n), floor: new Uint8Array(n), bld: new Uint16Array(n), room: new Uint16Array(n), edgeN: new Uint8Array(n), edgeW: new Uint8Array(n), block: new Uint8Array(n), buildings: [null as any], rooms: [null as any], edges: new Map(), props: [], containers: [null as any], trees: [], zones: [], spawns: [], labels: [], roadDecals: [] }; }
