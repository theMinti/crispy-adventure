// Dünya ızgarasından zemin haritaları. Bu proje için yazıldı.
//  uMap (2N×2N, 4 katman): 0 keskin sınıfların imzalı uzaklığı (asfalt, kaldırım, beton, parke; ±2 m)
//                          1 yumuşak ağırlıklar (toprak, çakıl, orman, tarla)  2 (kum, su uzaklığı ±4 m, ot, prop gölgesi)  3 (duvar yakınlığı, kapı aşınması, ağaç dökümü, köşe)
//  uTile (N×N): F, oda karması, ekili nem, içeride mi   uRoad (N×N): yol ekseni/ortası/genişliği/kavşak uzaklığı; tarlada sürüm yönü ve hâli
import * as THREE from 'three';
import { E, G, type SimView, type World } from '../../core/types';
import { PROPS } from '../../data/props';
import { hash } from '../../core/rng';

const HARD: Partial<Record<G, number>> = { [G.asphalt]: 0, [G.sidewalk]: 1, [G.concrete]: 2, [G.cobble]: 3 };
export const BED = 0.95, WATER_Y = -0.16;
/** su uzaklığından (m, içeride +) dip yüksekliği; GLSL eşi glsl.ts → tBed */
export const bedY = (d: number) => { const t = Math.min(1, Math.max(0, (d + 0.45) / 2.6)); return -BED * t * t * (3 - 2 * t); };

/** Kesin öklid uzaklık dönüşümü (Felzenszwalb & Huttenlocher 2012 yöntemi; kod bu proje için yazıldı). mask=1 olan en yakın hücreye uzaklık. */
function edt(mask: Uint8Array, n: number): Float32Array {
  const INF = 1e8, f = new Float32Array(n * n), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n), o = new Float32Array(n); for (let i = 0; i < f.length; i++) f[i] = mask[i] ? 0 : INF;
  const pass = (off: number, st: number) => {
    let k = 0, any = false; for (let i = 0; i < n; i++) { g[i] = f[off + i * st]; if (g[i] < INF) any = true; } if (!any) return; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); while (s <= z[k] && k > 0) { k--; s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } if (s <= z[k]) { v[0] = q; k = 0; z[0] = -INF; z[1] = INF; continue; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const d = q - v[k]; o[q] = d * d + g[v[k]]; } for (let i = 0; i < n; i++) f[off + i * st] = o[i];
  };
  for (let x = 0; x < n; x++) pass(x, n); for (let y = 0; y < n; y++) pass(y * n, 1); for (let i = 0; i < f.length; i++) f[i] = Math.sqrt(f[i]); return f;
}
function blur(a: Float32Array, n: number, times: number): Float32Array {
  const t = new Float32Array(a.length); const c = (i: number) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  for (let k = 0; k < times; k++) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) t[y * n + x] = a[y * n + c(x - 1)] * 0.25 + a[y * n + x] * 0.5 + a[y * n + c(x + 1)] * 0.25;
    for (let y = 0; y < n; y++) { const u = c(y - 1) * n, d = c(y + 1) * n, m = y * n; for (let x = 0; x < n; x++) a[m + x] = t[u + x] * 0.25 + t[m + x] * 0.5 + t[d + x] * 0.25; }
  }
  return a;
}
/** 2N ızgarasında imzalı uzaklık (m, içeride +); merdiven kenarlar hafifçe yumuşatılır. */
function signed(m: Uint8Array, n: number): Float32Array {
  const inv = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1; const a = edt(m, n), b = edt(inv, n), o = new Float32Array(m.length);
  for (let i = 0; i < o.length; i++) o[i] = Math.max(-6, Math.min(6, (m[i] ? b[i] - 0.5 : 0.5 - a[i]) * 0.5)); return blur(o, n, 1);
}
const u8 = (x: number) => (x < 0 ? 0 : x > 255 ? 255 : Math.round(x));
const wallish = (k: number) => k !== E.none && k !== E.fence && k !== E.gate && k !== E.hedge;

export class GroundMaps {
  readonly n: number; readonly map: THREE.DataArrayTexture; readonly tile: THREE.DataTexture; readonly road: THREE.DataTexture;
  waterD: Float32Array; hasWater = false; /** CPU tarafı ot/yaprak yerleşimi okur */ aux: Float32Array[] = [];
  private d: Uint8Array; private sig = 0; private revE = -1; private revP = -1; private cropSig = -1; private up = false;
  constructor(private w: World) {
    const N = w.N, n = (this.n = N * 2), q = n * n; this.d = new Uint8Array(q * 4 * 4); this.waterD = new Float32Array(q).fill(-4);
    const cls = (g: G) => { const m = new Uint8Array(q); let any = false; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (w.ground[(y >> 1) * N + (x >> 1)] === g) { m[y * n + x] = 1; any = true; } return any ? m : null; };
    for (const g of [G.asphalt, G.sidewalk, G.concrete, G.cobble]) { const m = cls(g), ch = HARD[g]!; if (!m) continue; const s = signed(m, n); for (let i = 0; i < q; i++) this.d[i * 4 + ch] = u8((s[i] / 4 + 0.5) * 255); }
    // yumuşak sınıflar: keskin karoların altı komşudan dolsun diye normalize edilmiş bulanıklık
    const soft: [G, number, number][] = [[G.dirt, 1, 0], [G.gravel, 1, 1], [G.forest, 1, 2], [G.field, 1, 3], [G.sand, 2, 0], [G.grass, 2, 2]];
    const F = soft.map(([g]) => { const m = cls(g); return m ? blur(Float32Array.from(m), n, 3) : null; });
    for (let i = 0; i < q; i++) { let s = 1e-4; for (const f of F) if (f) s += f[i]; for (let c = 0; c < soft.length; c++) { const f = F[c]; if (f) this.d[(q * soft[c][1] + i) * 4 + soft[c][2]] = u8(f[i] / s * 255 * Math.min(1, s * 40)); } }
    const wm = cls(G.water); if (wm) { this.hasWater = true; this.waterD = signed(wm, n); } for (let i = 0; i < q; i++) this.d[(q * 2 + i) * 4 + 1] = u8((this.waterD[i] / 8 + 0.5) * 255);
    this.litter();
    this.map = new THREE.DataArrayTexture(this.d as any, n, n, 4); this.map.format = THREE.RGBAFormat; this.map.minFilter = this.map.magFilter = THREE.LinearFilter; this.map.wrapS = this.map.wrapT = THREE.ClampToEdgeWrapping; this.map.needsUpdate = true;
    this.tile = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat); this.tile.minFilter = this.tile.magFilter = THREE.NearestFilter;
    this.road = new THREE.DataTexture(roadMap(w) as any, N, N, THREE.RGBAFormat); this.road.minFilter = this.road.magFilter = THREE.NearestFilter; this.road.needsUpdate = true;
  }
  /** Yapraklı ağaçların altındaki döküm (katman 3 b). */
  private litter(): void {
    const { w, n } = this, f = new Float32Array(n * n);
    for (const t of w.trees) { const k = t.kind === 'pine' ? 0.8 : t.kind === 'bush' ? 0.35 : t.kind === 'dead' ? 0.2 : t.kind === 'olive' ? 0.4 : 1, R = (t.kind === 'bush' ? 2.4 : 6.5) * t.s; for (let y = Math.floor(-R); y <= R; y++) for (let x = Math.floor(-R); x <= R; x++) { const X = Math.floor(t.x * 2) + x, Y = Math.floor(t.z * 2) + y; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const v = k * (1 - Math.hypot(x, y) / R); if (v > f[Y * n + X]) f[Y * n + X] = v; } }
    this.aux[2] = f; const o = n * n * 3; for (let i = 0; i < f.length; i++) this.d[(o + i) * 4 + 2] = u8(f[i] * 255);
  }
  /** Değişen duvar/zemin/prop/ekini dokulara yansıt. Gerçek değişiklik yoksa hiçbir şey yüklemez. true: zemin ya da duvar değişti. */
  sync(sim: SimView): boolean {
    let changed = false; const w = this.w;
    if (sim.rev.edges !== this.revE || sim.rev.props !== this.revP) {
      let h = 17; for (let i = 0; i < w.floor.length; i++) h = (Math.imul(h, 31) + w.floor[i] + (wallish(w.edgeN[i]) ? 16 : 0) + (wallish(w.edgeW[i]) ? 32 : 0)) | 0;
      if (h !== this.sig) { this.sig = h; this.walls(); this.touch(3); changed = true; this.cropSig = -1; }
      if (sim.rev.props !== this.revP) { this.propShade(); this.touch(2); }
      this.revE = sim.rev.edges; this.revP = sim.rev.props;
    }
    let c = sim.crops.length; for (const k of sim.crops) c = (Math.imul(c, 33) + (k.x | 0) * 7 + (k.z | 0) * 513 + ((k.water * 8) | 0)) | 0;
    if (c !== this.cropSig) { this.cropSig = c; this.tiles(sim); }
    if (!this.up) { this.map.onUpdate = () => { this.up = true; }; }
    return changed;
  }
  /** İlk yükleme bütün katmanları göndermeli: three, layerUpdates doluysa yalnız onları yükler. */
  private touch(layer: number): void { if (this.up) this.map.addLayerUpdate(layer); this.map.needsUpdate = true; }
  private tiles(sim: SimView): void {
    const w = this.w, N = w.N, d = this.tile.image.data as Uint8Array;
    for (let i = 0; i < N * N; i++) { d[i * 4] = w.floor[i]; d[i * 4 + 1] = hash(w.room[i] || w.bld[i] + 9000, w.bld[i], 5) * 255; d[i * 4 + 2] = 0; d[i * 4 + 3] = w.bld[i] ? 255 : 0; }
    for (const c of sim.crops) { const x = Math.floor(c.x), z = Math.floor(c.z); if (x >= 0 && z >= 0 && x < N && z < N) d[(z * N + x) * 4 + 2] = 40 + u8(Math.min(1, Math.max(0, c.water > 1 ? c.water / 100 : c.water)) * 215); }
    this.tile.needsUpdate = true;
  }
  private walls(): void {
    const { w, n } = this, N = w.N, m = new Uint8Array(n * n), dr = new Float32Array(n * n), o = n * n * 3; const put = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < n && y < n) m[y * n + x] = 1; };
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x, a = w.edgeN[i], b = w.edgeW[i]; if (wallish(a)) for (const k of [0, 1]) { put(x * 2 + k, z * 2); put(x * 2 + k, z * 2 - 1); } if (wallish(b)) for (const k of [0, 1]) { put(x * 2, z * 2 + k); put(x * 2 - 1, z * 2 + k); }
      const door = (k: number) => k === E.door || k === E.gate || k === E.garage; if (door(a) || door(b)) { const X = door(a) ? x * 2 + 1 : x * 2, Y = door(a) ? z * 2 : z * 2 + 1; for (let q = -7; q <= 7; q++) for (let p = -7; p <= 7; p++) { const XX = X + p, YY = Y + q; if (XX < 0 || YY < 0 || XX >= n || YY >= n) continue; const v = 1 - Math.hypot(p, q) / 7.5; if (v > dr[YY * n + XX]) dr[YY * n + XX] = v; } } }
    const e = edt(m, n), wall = new Float32Array(n * n); for (let i = 0; i < e.length; i++) { wall[i] = Math.max(0, 1 - (e[i] * 0.5 + 0.25) / 1.5); this.d[(o + i) * 4] = u8(wall[i] * 255); this.d[(o + i) * 4 + 1] = u8(dr[i] * 255); } this.aux[0] = wall; this.aux[1] = dr;
  }
  /** Katı propların altına yumuşak oturma gölgesi (katman 2 a). */
  private propShade(): void {
    const { w, n } = this, f = new Float32Array(n * n);
    for (const p of w.props) { if (p.removed) continue; const d = PROPS[p.kind]; if (!d || d.h < 0.3 || !d.solid) continue; const yaw = p.yaw ?? p.rot * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw), hw = d.w, hd = d.d, R = Math.ceil(Math.hypot(hw, hd)) + 1, X = p.x * 2, Y = p.z * 2, k = Math.min(1, 0.45 + d.h * 0.4);
      for (let y = Math.floor(Y - R); y <= Y + R; y++) for (let x = Math.floor(X - R); x <= X + R; x++) { if (x < 0 || y < 0 || x >= n || y >= n) continue; const dx = x + 0.5 - X, dy = y + 0.5 - Y, u = Math.abs(dx * c + dy * s) - hw, v = Math.abs(-dx * s + dy * c) - hd, q = Math.max(u, v); const a = k * Math.min(1, Math.max(0, 0.75 - q * 0.5)); if (a > f[y * n + x]) f[y * n + x] = a; } }
    const o = n * n * 2; for (let i = 0; i < f.length; i++) this.d[(o + i) * 4 + 3] = u8(f[i] * 255);
  }
  at(ch: number, x: number, z: number): number { const a = this.aux[ch], n = this.n; return a ? a[Math.min(n - 1, Math.max(0, (z * 2) | 0)) * n + Math.min(n - 1, Math.max(0, (x * 2) | 0))] : 0; }
  water(x: number, z: number): number { const n = this.n; return this.waterD[Math.min(n - 1, Math.max(0, (z * 2) | 0)) * n + Math.min(n - 1, Math.max(0, (x * 2) | 0))]; }
  dispose(): void { this.map.dispose(); this.tile.dispose(); this.road.dispose(); }
}

/** Asfalt şeritlerinin ekseni, ortası, genişliği ve kavşağa uzaklığı; tarla parçalarının sürüm yönü. */
function roadMap(w: World): Uint8Array {
  const N = w.N, o = new Uint8Array(N * N * 4), rd = (x: number, z: number) => x >= 0 && z >= 0 && x < N && z < N && w.ground[z * N + x] === G.asphalt;
  // along: her karonun eksen boyunca koşusu; [başlangıç, uzunluk]
  const runs = (ax: 0 | 1) => { const s = new Int16Array(N * N), l = new Int16Array(N * N); for (let a = 0; a < N; a++) for (let b = 0; b < N;) { const X = (k: number) => (ax ? a : k), Z = (k: number) => (ax ? k : a); if (!rd(X(b), Z(b))) { b++; continue; } let e = b; while (e < N && rd(X(e), Z(e))) e++; for (let k = b; k < e; k++) { s[Z(k) * N + X(k)] = b; l[Z(k) * N + X(k)] = e - b; } b = e; } return { s, l }; };
  const H = runs(0), V = runs(1), W = new Int16Array(N * N), ax = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) { const h = H.l[i], v = V.l[i]; if (!h) continue; if (h > v * 1.4 && v <= 14) { ax[i] = 1; W[i] = v; } else if (v > h * 1.4 && h <= 14) { ax[i] = 2; W[i] = h; } }
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x; if (!ax[i]) continue; const X = ax[i] === 1, step = X ? 1 : N, c = X ? x : z; let dj = 25; let wmin = W[i];
    for (const s of [-1, 1]) for (let k = 1; k < 25; k++) { const cc = c + s * k; if (cc < 0 || cc >= N) break; const j = i + s * k * step; if (w.ground[j] !== G.asphalt) break; if (ax[j] !== ax[i]) { dj = Math.min(dj, k); break; } if (W[j] < wmin) wmin = W[j]; }
    if (W[i] > wmin + 1) continue; const ctr = (X ? V.s[i] : H.s[i]) + W[i] / 2, off = ctr - ((X ? z : x) + 0.5);
    o[i * 4] = u8(128 + off * 8); o[i * 4 + 1] = W[i] * 10; o[i * 4 + 2] = X ? 85 : 170; o[i * 4 + 3] = u8(dj * 10);
  }
  const seen = new Uint8Array(N * N), st: number[] = [];
  for (let s = 0; s < N * N; s++) { if (seen[s] || w.ground[s] !== G.field) continue; const cells: number[] = []; let x0 = N, x1 = 0, z0 = N, z1 = 0; st.push(s); seen[s] = 1; while (st.length) { const i = st.pop()!, x = i % N, z = (i / N) | 0; cells.push(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Z = z + b, j = Z * N + X; if (X >= 0 && Z >= 0 && X < N && Z < N && !seen[j] && w.ground[j] === G.field) { seen[j] = 1; st.push(j); } } }
    const state = 1 + Math.floor(hash(cells.length, x0, z0) * 2.99); for (const i of cells) { o[i * 4] = state * 60; o[i * 4 + 2] = x1 - x0 >= z1 - z0 ? 85 : 170; } }
  return o;
}
