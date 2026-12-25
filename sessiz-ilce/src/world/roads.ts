// İlçe iskeleti: düğümler, yollar, dere, meydan. Taban koordinatları 256×256; tohum 8 simetriden birini ve küçük kaymaları seçer.
import { G } from '../core/types';
import { E } from '../core/types';
import { O, noise2, type Gen, type Rect } from './gen';

export type P2 = [number, number];
export interface Road { id: string; pts: P2[] /*~.5 m örnek, dünya*/; tan: P2[]; hw: number; walk: number; ground: G; cls: 'hw' | 'main' | 'street' | 'lane' | 'track' | 'alley' }
const NODES: Record<string, P2> = {
  H0: [-6, 228], H1: [27, 227], H1b: [71, 224], H2: [93, 221], H3: [137, 216], H4: [178, 219], H5: [222, 218], H6: [262, 212],
  M1: [137, 189], M2: [141, 164], M3: [141, 143], M4: [140, 111], M5: [137, 86], M6: [134, 59], M7: [138, 34], F1: [122, 22], F2: [97, 27], F3: [76, 21], F4: [148, 9],
  K1: [113, 144], K2: [89, 140], K3: [71, 136], K4: [55, 133], K5: [40, 135], A1: [29, 146], A2: [20, 172], A3: [28, 200], A4: [30, 108], A5: [35, 74], A6: [26, 42],
  S2: [87, 118], C1: [85, 90], D1: [91, 60], C3: [168, 88], D3: [165, 61], I1: [171, 109], I2: [197, 113], I3: [219, 118], I4: [222, 147], I5: [218, 181],
  J1: [197, 84], J2: [204, 68], E1: [184, 49], L1: [91, 164], N1: [86, 192], R1: [177, 160], R2: [200, 158], Q1: [174, 134], T1: [178, 190], W1: [70, 166], W2: [66, 196], V1: [69, 87], V2: [68, 60], X1: [160, 35], Y1: [84, 43], Y2: [112, 41], Z1: [196, 30], Z2: [222, 92],
};
const ROADS: [string, string, number, number, G, Road['cls']][] = [
  ['cevre', 'H0 H1 H1b H2 H3 H4 H5 H6', 4, 1, G.asphalt, 'hw'],
  ['carsi', 'H3 M1 M2 M3 M4 M5 M6 M7', 3.2, 2, G.asphalt, 'main'], ['okul', 'M3 K1 K2 K3', 3, 2, G.asphalt, 'main'], ['sanayi', 'M4 I1 I2 I3', 3.2, 1.6, G.asphalt, 'main'],
  ['dogu', 'I3 I4 I5 H5', 2.8, 1, G.asphalt, 'street'], ['s1', 'I1 C3 D3 M6', 2.4, 1, G.asphalt, 'street'], ['s2', 'K2 S2 C1 D1 M6', 2.4, 1, G.asphalt, 'street'], ['s3', 'C1 M5 C3', 2.4, 1, G.cobble, 'street'], ['s4', 'K2 L1 N1 H2', 2.4, 1, G.asphalt, 'street'], ['s5', 'L1 M2 R1 R2 I4', 2.4, 1, G.asphalt, 'street'], ['s6', 'I1 Q1 R1 T1 H4', 2.4, 1, G.asphalt, 'street'], ['s7', 'N1 M1 T1', 2.2, 1, G.cobble, 'street'], ['s9', 'C3 J1 I2', 2.4, 1, G.asphalt, 'street'], ['jan', 'J1 J2', 2.8, 0, G.asphalt, 'street'],
  ['s8', 'L1 W1 W2 H1b', 2.2, 0, G.dirt, 'lane'], ['nw', 'C1 V1 V2 D1', 2.2, 0, G.dirt, 'lane'], ['koy', 'V2 Y1 Y2 M7', 2.1, 0, G.dirt, 'lane'], ['dogukoy', 'E1 Z1', 1.9, 0, G.dirt, 'lane'], ['dogukoy2', 'J1 Z2 I3', 2.1, 0, G.dirt, 'lane'], ['kuzey', 'M7 X1 D3 E1 J2', 2.2, 0, G.dirt, 'lane'],
  ['kopru', 'K3 K4 K5', 2.4, 0, G.gravel, 'track'], ['tarla1', 'K5 A1 A2 A3 H1', 1.9, 0, G.dirt, 'track'], ['tarla2', 'K5 A4 A5 A6', 1.9, 0, G.dirt, 'track'], ['orman', 'M7 F1 F2 F3', 1.7, 0, G.dirt, 'track'], ['orman2', 'M7 F4', 1.7, 0, G.dirt, 'track'],
];
const STREAM: P2[] = [[70, -6], [58, 26], [50, 56], [55, 96], [54, 133], [46, 168], [51, 200], [44, 228], [36, 262]];

const crom = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** Yumuşak eğri, ~step aralıklı örnek + teğet */
export function curve(p: P2[], step = .5): { pts: P2[]; tan: P2[] } {
  const pts: P2[] = [], at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))];
  for (let i = 0; i < p.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, l = .55; /*yarı doğrusal: kavşakta savrulmasın*/ pts.push([crom(a[0], b[0], c[0], d[0], t) * l + (b[0] + (c[0] - b[0]) * t) * (1 - l), crom(a[1], b[1], c[1], d[1], t) * l + (b[1] + (c[1] - b[1]) * t) * (1 - l)]); } }
  pts.push(p[p.length - 1]); const tan = pts.map((_, i): P2 => { const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }); return { pts, tan };
}
export interface Skeleton { roads: Road[]; node: (k: string) => P2; T: (p: P2) => P2; rectT: (q: Rect) => Rect; plaza: Rect; stream: P2[] }

export function layRoads(g: Gen): Skeleton {
  const r = g.r, N = g.N, fx = r.ok(.5), fz = r.ok(.5), sw = r.ok(.5), S = N / 256;
  const T = ([x, z]: P2): P2 => { x *= S; z *= S; if (fx) x = N - x; if (fz) z = N - z; return sw ? [z, x] : [x, z]; };
  const rectT = (q: Rect): Rect => { const a = T([q.x0, q.z0]), b = T([q.x1, q.z1]); return { x0: Math.round(Math.min(a[0], b[0])), z0: Math.round(Math.min(a[1], b[1])), x1: Math.round(Math.max(a[0], b[0])), z1: Math.round(Math.max(a[1], b[1])) }; };
  const calm = new Set(['M3', 'M4', 'K1', 'H0', 'H6']), nodes: Record<string, P2> = {}; for (const k in NODES) { const j = calm.has(k) ? 1.2 : 'AFWVXYZ'.includes(k[0]) ? 4.5 : k[0] === 'H' ? 2.5 : 4; nodes[k] = [NODES[k][0] + r.r(-j, j), NODES[k][1] + r.r(-j, j)]; }
  const node = (k: string) => T(nodes[k]), put = (x: number, z: number, R: number, fn: (i: number, d: number) => void) => { for (let j = Math.floor(z - R); j <= z + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) if (g.inn(i, j)) { const d = Math.hypot(i + .5 - x, j + .5 - z); if (d <= R) fn(j * N + i, d); } };
  const roads: Road[] = ROADS.map(([id, ns, hw, walk, ground, cls]) => ({ id, ...curve(ns.split(' ').map(node)), hw, walk, ground, cls }));
  // dere
  const st = curve(STREAM.map(p => T([p[0] + r.r(-3, 3), p[1] + r.r(-4, 4)])));
  const width = (p: P2) => 2 + noise2(g.w.seed + 9, p[0], p[1], 14) * 1.5;
  for (const p of st.pts) put(p[0], p[1], width(p) + 1.7, i => { if (g.occ[i] === O.free) { g.occ[i] = O.water; g.w.ground[i] = noise2(g.w.seed, i % N, i / N, 9) > .5 ? G.gravel : G.sand; } });
  for (const p of st.pts) put(p[0], p[1], width(p), i => { g.w.ground[i] = G.water; });
  // meydan
  const plaza = rectT({ x0: 111, z0: 117, x1: 136, z1: 139 }); for (let z = plaza.z0; z < plaza.z1; z++) for (let x = plaza.x0; x < plaza.x1; x++) { const i = z * N + x; g.occ[i] = O.plaza; g.w.ground[i] = G.cobble; }
  // kaldırım, sonra yol (sonraki yol öncekinin kaldırımını ezer)
  for (const o of roads) if (o.walk) for (const p of o.pts) put(p[0], p[1], o.hw + o.walk, i => { if (g.occ[i] === O.free || g.occ[i] === O.plaza) { if (g.occ[i] === O.free) g.occ[i] = O.walk; g.w.ground[i] = o.cls === 'hw' ? G.gravel : G.sidewalk; } });
  for (const o of roads.slice().reverse()) for (const p of o.pts) put(p[0], p[1], o.hw, i => { g.occ[i] = O.road; g.w.ground[i] = o.ground; });
  // çarşı sokağı (yaya) meydandan batıya
  const al: Road = { id: 'carsisok', ...curve([T([112, 124]), T([98, 122]), node('S2')]), hw: 1.9, walk: .8, ground: G.cobble, cls: 'alley' }; for (const p of al.pts) put(p[0], p[1], al.hw + al.walk, i => { if (g.occ[i] === O.free) { g.occ[i] = O.walk; g.w.ground[i] = G.sidewalk; } }); for (const p of al.pts) put(p[0], p[1], al.hw, i => { if (g.occ[i] === O.walk || g.occ[i] === O.free) { g.occ[i] = O.road; g.w.ground[i] = G.cobble; } }); roads.push(al);
  // köprü korkulukları: yol karosu ile su karosu arası alçak duvar
  for (let z = 1; z < N; z++) for (let x = 1; x < N; x++) { const i = z * N + x; for (const k of [i * 2, i * 2 + 1]) { const [a, b] = g.sides(k), ra = g.occ[a] === O.road || g.occ[a] === O.walk, rb = g.occ[b] === O.road || g.occ[b] === O.walk; if (ra !== rb && g.w.ground[ra ? b : a] === G.water) g.edge(k, E.low); } }
  return { roads, node, T, rectT, plaza, stream: st.pts };
}
/** Karantina teli: kademeli, kesintisiz kapalı çevre. Dışarısı O.out. */
export function perimeter(g: Gen) {
  const N = g.N, r = g.r, steps = () => { const a: number[] = []; let v = r.i(4, 7), n = 0; for (let i = 0; i < N; i++) { if (n-- <= 0) { n = r.i(14, 34); v = Math.max(4, Math.min(9, v + r.i(-2, 2))); } a.push(v); } return a; };
  const [T, B, L, R] = [steps(), steps(), steps(), steps()], ins = (x: number, z: number) => x >= 0 && z >= 0 && x < N && z < N && x >= L[z] && x < N - R[z] && z >= T[x] && z < N - B[x];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x, a = ins(x, z); if (!a) { if (g.occ[i] === O.free) g.occ[i] = O.out; } if (a !== ins(x, z - 1)) g.edge(i * 2, E.fence); if (a !== ins(x - 1, z)) g.edge(i * 2 + 1, E.fence); }
  return ins;
}
