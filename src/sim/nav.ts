import { FORT } from '../core/defs';
import { FOOTPRINT } from '../core/layout';
import { Surface, type FortType, type Prop, type PropType, type Structure, type Unit } from '../core/types';
import type { Terrain } from './terrain';

interface Ob { w: number; d: number; h: number; cov: number; inf: 0 | 1 | 2; veh: 0 | 1 | 2; fol?: number; folR?: number } // 0 serbest, 1 engel, 2 yavaş/ezilir
const tree = (fol: number, folR: number): Ob => ({ w: 0.7, d: 0.7, h: 0, cov: 0.38, inf: 0, veh: 2, fol, folR });
const PROP_OB: Partial<Record<PropType, Ob>> = {
  pine: tree(0.5, 1.6), birch: tree(0.35, 1.6), oak: tree(0.5, 2.3), deadtree: tree(0.08, 1), burnttree: tree(0.05, 1), palm: tree(0.08, 1),
  bush: { w: 1, d: 1, h: 0, cov: 0.12, inf: 0, veh: 2, fol: 0.9, folR: 1 }, drybush: { w: 1, d: 1, h: 0, cov: 0.08, inf: 0, veh: 2, fol: 0.5, folR: 0.8 }, reeds: { w: 1, d: 1, h: 0, cov: 0, inf: 0, veh: 2, fol: 0.8, folR: 1 },
  rock_s: { w: 1.2, d: 1.2, h: 0.8, cov: 0.5, inf: 2, veh: 2 }, rock_l: { w: 2.6, d: 2.4, h: 1.7, cov: 0.7, inf: 1, veh: 1 }, log: { w: 3, d: 0.7, h: 0.6, cov: 0.5, inf: 2, veh: 2 }, stump: { w: 0.8, d: 0.8, h: 0.5, cov: 0.3, inf: 0, veh: 2 },
  haybale: { w: 1.7, d: 1.6, h: 1.4, cov: 0.5, inf: 1, veh: 2 }, fence_wood: { w: 3, d: 0.3, h: 0, cov: 0.12, inf: 2, veh: 2 }, fence_wire: { w: 3, d: 0.3, h: 0, cov: 0, inf: 2, veh: 2 },
  wall_brick: { w: 3, d: 0.4, h: 1.15, cov: 0.68, inf: 2, veh: 1 }, wall_mud: { w: 3, d: 0.5, h: 1.2, cov: 0.64, inf: 2, veh: 1 },
  powerpole: { w: 0.4, d: 0.4, h: 0, cov: 0.1, inf: 0, veh: 2 }, streetlight: { w: 0.4, d: 0.4, h: 0, cov: 0.1, inf: 0, veh: 2 },
  car_a: { w: 4.3, d: 1.8, h: 1.25, cov: 0.58, inf: 1, veh: 1 }, car_b: { w: 4.4, d: 1.9, h: 1.35, cov: 0.58, inf: 1, veh: 1 }, car_wreck: { w: 4.3, d: 1.9, h: 1.1, cov: 0.58, inf: 1, veh: 1 }, bus_wreck: { w: 10, d: 2.6, h: 2.8, cov: 0.7, inf: 1, veh: 1 }, tank_wreck: { w: 6.8, d: 3.4, h: 1.9, cov: 0.78, inf: 1, veh: 1 },
  container: { w: 6, d: 2.4, h: 2.6, cov: 0.75, inf: 1, veh: 1 }, crates: { w: 1.8, d: 1.6, h: 1.2, cov: 0.55, inf: 1, veh: 2 }, barrels: { w: 1.6, d: 1.4, h: 0.95, cov: 0.4, inf: 1, veh: 2 }, tires: { w: 1.6, d: 1.6, h: 0.9, cov: 0.5, inf: 1, veh: 2 }, dumpster: { w: 2, d: 1.3, h: 1.35, cov: 0.62, inf: 1, veh: 1 },
  bench: { w: 1.8, d: 0.6, h: 0.5, cov: 0.15, inf: 2, veh: 2 }, sign: { w: 0.4, d: 0.4, h: 0, cov: 0, inf: 0, veh: 2 }, well: { w: 1.8, d: 1.8, h: 1, cov: 0.62, inf: 1, veh: 1 }, pipes: { w: 5, d: 1.8, h: 1.1, cov: 0.6, inf: 1, veh: 1 },
  concrete_barrier: { w: 2, d: 0.6, h: 0.95, cov: 0.7, inf: 2, veh: 1 }, rubble_pile: { w: 3.2, d: 2.6, h: 0.9, cov: 0.6, inf: 2, veh: 2 }, market_stall: { w: 2.6, d: 1.8, h: 1, cov: 0.25, inf: 1, veh: 2 },
  watertower: { w: 4, d: 4, h: 1, cov: 0.4, inf: 1, veh: 1 }, silo: { w: 5, d: 5, h: 8, cov: 0.75, inf: 1, veh: 1 }, grave: { w: 0.9, d: 0.3, h: 0.8, cov: 0.4, inf: 2, veh: 2 },
};
export const crushable = (t: PropType): boolean => PROP_OB[t]?.veh === 2;
export const propTough = (t: PropType): number => { const o = PROP_OB[t]; return !o ? 1 : o.veh === 2 ? (o.w < 0.8 ? 2 : 1) : 4; };

export const EYE = [1.62, 1.12, 0.36], TOP = [1.7, 1.18, 0.42];

export class Nav {
  readonly n: number;
  inf: Uint8Array; veh: Uint8Array; clear: Uint8Array; sid: Int32Array;
  ground: Float32Array; obH: Float32Array; cov: Float32Array; fol: Float32Array; costI: Float32Array; costV: Float32Array;
  coverNear: Uint8Array; occ: Int32Array;
  smokes: { x: number; z: number; y: number; r: number; until: number }[] = [];
  private g: Float32Array; private stamp: Uint32Array; private closed: Uint32Array; private par: Int32Array; private run = 1;
  private hk: Int32Array; private hf: Float32Array; private hn = 0;
  expansions = 0;
  constructor(public terrain: Terrain) {
    const n = this.n = terrain.size, m = n * n;
    this.inf = new Uint8Array(m); this.veh = new Uint8Array(m); this.clear = new Uint8Array(m); this.sid = new Int32Array(m).fill(-1); this.ground = new Float32Array(m); this.obH = new Float32Array(m);
    this.cov = new Float32Array(m); this.fol = new Float32Array(m); this.costI = new Float32Array(m); this.costV = new Float32Array(m); this.coverNear = new Uint8Array(m); this.occ = new Int32Array(m).fill(-1);
    this.g = new Float32Array(m); this.stamp = new Uint32Array(m); this.closed = new Uint32Array(m); this.par = new Int32Array(m); this.hk = new Int32Array(m * 4); this.hf = new Float32Array(m * 4);
  }
  cell(x: number, z: number): number { const n = this.n; const i = x < 0 ? 0 : x >= n ? n - 1 : x | 0, j = z < 0 ? 0 : z >= n ? n - 1 : z | 0; return j * n + i; }
  inside(x: number, z: number, m = 1): boolean { return x >= m && z >= m && x < this.n - m && z < this.n - m; }

  /** Etkin güncelleme penceresi (hücre, uçlar dahil). */
  private rx0 = 0; private rz0 = 0; private rx1 = 0; private rz1 = 0;
  private raster(x: number, z: number, yaw: number, w: number, d: number, pad: number, fn: (k: number) => void): void {
    const hw = w / 2 + pad, hd = d / 2 + pad, R = Math.hypot(hw, hd); if (x + R < this.rx0 || z + R < this.rz0 || x - R > this.rx1 + 1 || z - R > this.rz1 + 1) return;
    const c = Math.cos(yaw), s = Math.sin(yaw), n = this.n; let any = false;
    const x0 = Math.max(0, Math.floor(x - R)), x1 = Math.min(n - 1, Math.floor(x + R)), z0 = Math.max(0, Math.floor(z - R)), z1 = Math.min(n - 1, Math.floor(z + R));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const dx = i + 0.5 - x, dz = j + 0.5 - z, lx = dx * c + dz * s, lz = -dx * s + dz * c; if (lx <= hw && lx >= -hw && lz <= hd && lz >= -hd) { any = true; if (i >= this.rx0 && i <= this.rx1 && j >= this.rz0 && j <= this.rz1) fn(j * n + i); } }
    if (!any && x >= this.rx0 && z >= this.rz0 && x < this.rx1 + 1 && z < this.rz1 + 1) fn(this.cell(x, z));
  }
  /** Izgarayı yeniden kur. Dikdörtgen verilirse yalnızca o pencere güncellenir (krater, siper, devrilen ağaç). */
  rebuild(props: readonly Prop[], structs: readonly Structure[], units: readonly Unit[], x0 = 0, z0 = 0, x1 = this.n - 1, z1 = this.n - 1): void {
    const n = this.n, t = this.terrain; x0 = this.rx0 = Math.max(0, x0); z0 = this.rz0 = Math.max(0, z0); x1 = this.rx1 = Math.min(n - 1, x1); z1 = this.rz1 = Math.min(n - 1, z1); if (x1 < x0 || z1 < z0) return;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const k = j * n + i; this.inf[k] = this.veh[k] = 0; this.sid[k] = -1; this.obH[k] = this.cov[k] = this.fol[k] = 0; this.ground[k] = t.heightAt(i + 0.5, j + 0.5); const s = t.surface[k] as Surface; let ci = 1, cv = 1;
      switch (s) { case Surface.Road: case Surface.Concrete: case Surface.Floor: ci = 0.9; cv = 0.6; break; case Surface.Mud: ci = 1.3; cv = 1.7; break; case Surface.Water: this.inf[k] = 1; this.veh[k] = 1; break; case Surface.Rubble: ci = 1.4; cv = 1.6; break; case Surface.Field: ci = 1.1; cv = 1.2; break; case Surface.Sand: ci = 1.12; cv = 1.2; break; }
      if (t.dig[k] > 0.5) { ci = 0.95; cv = 4; } if (t.crater[k] > 0.5) { ci += 0.25; cv += 1.2; }
      if (i < 2 || j < 2 || i >= n - 2 || j >= n - 2) { this.inf[k] = 1; this.veh[k] = 1; }
      this.costI[k] = ci; this.costV[k] = cv;
    }
    for (const p of props) {
      const o = PROP_OB[p.type]; if (!o) continue; const sc = p.scale;
      if (!p.alive) { if (o.cov > 0.3 && o.h === 0) this.raster(p.x + Math.cos(p.fallYaw) * 2.5, p.z + Math.sin(p.fallYaw) * 2.5, p.fallYaw, 5, 0.6, 0, k => { this.obH[k] = Math.max(this.obH[k], 0.5); this.cov[k] = Math.max(this.cov[k], 0.45); this.costI[k] += 1; this.costV[k] += 2; }); else if (o.veh === 1) this.raster(p.x, p.z, p.yaw, o.w, o.d, 0, k => { this.obH[k] = Math.max(this.obH[k], 0.45); this.cov[k] = Math.max(this.cov[k], 0.4); this.costI[k] += 1.2; this.costV[k] += 2.5; }); continue; }
      this.raster(p.x, p.z, p.yaw, o.w * sc, o.d * sc, o.w > 1 ? 0.12 : 0, k => {
        this.obH[k] = Math.max(this.obH[k], o.h * sc); this.cov[k] = Math.max(this.cov[k], o.cov);
        if (o.inf === 1) this.inf[k] = 1; else if (o.inf === 2) this.costI[k] += 3.5; if (o.veh === 1) this.veh[k] = 1; else if (o.veh === 2) this.costV[k] += o.w < 0.8 ? 7 : 3;
      });
      if (o.fol) { const r = o.folR! * sc, i1 = Math.min(x1, p.x + r), j1 = Math.min(z1, p.z + r); for (let j = Math.max(z0, Math.floor(p.z - r)); j <= j1; j++) for (let i = Math.max(x0, Math.floor(p.x - r)); i <= i1; i++) if (Math.hypot(i + 0.5 - p.x, j + 0.5 - p.z) <= r) this.fol[j * n + i] = Math.max(this.fol[j * n + i], o.fol); }
    }
    for (const s of structs) {
      if (s.isBuilding) {
        const f = FOOTPRINT[s.type];
        if (s.alive) this.raster(s.x, s.z, s.yaw, s.w, s.d, 0.1, k => { this.inf[k] = this.veh[k] = 1; this.obH[k] = f.h; this.cov[k] = 0.75; this.sid[k] = s.id; });
        else this.raster(s.x, s.z, s.yaw, s.w, s.d, 0.2, k => { const e = ((k * 2654435761) >>> 0) % 5; this.obH[k] = e === 0 ? 1.3 : 0.55; this.cov[k] = 0.62; this.costI[k] = 1.9; this.costV[k] = 5; });
      } else if (s.alive) {
        const f = FORT[s.type as FortType]; const up = s.built > 0.5 || s.type === 'hq';
        this.raster(s.x, s.z, s.yaw, s.w, s.d, s.type === 'sandbag' || s.type === 'wire' ? 0 : 0.05, k => {
          this.sid[k] = s.id; if (!up) return; if (f.losH) this.obH[k] = Math.max(this.obH[k], f.losH); this.cov[k] = Math.max(this.cov[k], f.cover);
          if (f.blocks === 'all') { this.inf[k] = this.veh[k] = 1; } else if (f.blocks === 'infantry') { this.inf[k] = 1; this.costV[k] += 5; } else if (f.blocks === 'vehicle') { this.veh[k] = 1; this.costI[k] += 0.8; }
          if (s.type === 'wire') { this.costI[k] += 8; this.costV[k] += 0.5; } if (s.type === 'sandbag') { this.costI[k] += 3; this.costV[k] += 4; }
        });
      }
    }
    for (const u of units) if (u.kind === 'vehicle' && !u.alive && u.layer === 0 && u.radius > 1) this.raster(u.x, u.z, u.yaw, u.radius * 2.7, u.radius * 1.4, 0, k => { this.inf[k] = this.veh[k] = 1; this.obH[k] = Math.max(this.obH[k], 1.5); this.cov[k] = Math.max(this.cov[k], 0.7); });
    // araç açıklığı (chebyshev mesafe, en çok 4): pencere 4 hücre genişler, dışındaki değerler zaten doğrudur
    const c = this.clear, v = this.veh, ax = Math.max(1, x0 - 4), az = Math.max(1, z0 - 4), bx = Math.min(n - 2, x1 + 4), bz = Math.min(n - 2, z1 + 4);
    for (let j = Math.max(0, z0 - 4); j <= Math.min(n - 1, z1 + 4); j++) for (let i = Math.max(0, x0 - 4); i <= Math.min(n - 1, x1 + 4); i++) { const k = j * n + i; c[k] = v[k] ? 0 : 4; }
    for (let j = az; j <= bz; j++) for (let i = ax; i <= bx; i++) { const k = j * n + i; let q = c[k]; if (!q) continue; let e = c[k - 1] + 1; if (e < q) q = e; e = c[k - n] + 1; if (e < q) q = e; e = c[k - n - 1] + 1; if (e < q) q = e; e = c[k - n + 1] + 1; if (e < q) q = e; c[k] = q; }
    for (let j = bz; j >= az; j--) for (let i = bx; i >= ax; i--) { const k = j * n + i; let q = c[k]; if (!q) continue; let e = c[k + 1] + 1; if (e < q) q = e; e = c[k + n] + 1; if (e < q) q = e; e = c[k + n + 1] + 1; if (e < q) q = e; e = c[k + n - 1] + 1; if (e < q) q = e; c[k] = q; }
    const cn = this.coverNear, cv = this.cov, dig = t.dig, cr = t.crater;
    for (let j = Math.max(2, z0 - 1); j <= Math.min(n - 3, z1 + 1); j++) for (let i = Math.max(2, x0 - 1); i <= Math.min(n - 3, x1 + 1); i++) { const k = j * n + i; cn[k] = this.inf[k] ? 0 : dig[k] > 0.5 ? 2 : cv[k - 1] > 0.3 || cv[k + 1] > 0.3 || cv[k - n] > 0.3 || cv[k + n] > 0.3 || cr[k] > 0.3 ? 1 : 0; }
  }
  /** (x,z) konumundaki askerin, (tx,tz) yönünden gelen ateşe karşı siper değeri 0..1 */
  coverAt(x: number, z: number, tx: number, tz: number): number {
    const k = this.cell(x, z), t = this.terrain; let v = 0; if (t.dig[k] > 0.5) v = 0.78; else if (t.crater[k] > 0.3) v = 0.36;
    let dx = tx - x, dz = tz - z; const l = Math.hypot(dx, dz) || 1; if (l < 2) return v * 0.3; dx /= l; dz /= l;
    const a = this.cov[this.cell(x + dx * 0.9, z + dz * 0.9)], b = this.cov[this.cell(x + dx * 1.5, z + dz * 1.5)] * 0.9; return Math.max(v, a, b, this.cov[k] * 0.8);
  }
  tallCover(x: number, z: number, tx: number, tz: number): boolean { let dx = tx - x, dz = tz - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const a = this.cell(x + dx * 1.0, z + dz * 1.0), b = this.cell(x + dx * 1.6, z + dz * 1.6); return this.obH[a] > 1.5 || this.obH[b] > 1.5; }

  /** Yüzey görüş hattı. y'ler mutlak. ign: yok sayılacak yapı id'leri (garnizon). */
  los(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ignA = -1, ignB = -1, time = 0): boolean {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz); if (d < 1.2) return true; const steps = Math.ceil(d / 0.8), n = this.n; let f = 0;
    for (let i = 1; i < steps; i++) {
      const t = i / steps, s = t * d; if (s < 0.75 || d - s < 0.75) continue; const x = x0 + dx * t, z = z0 + dz * t; if (x < 0 || z < 0 || x >= n || z >= n) return false;
      const k = (z | 0) * n + (x | 0), y = y0 + (y1 - y0) * t, si = this.sid[k]; const o = si >= 0 && (si === ignA || si === ignB) ? 0 : this.obH[k];
      if (y < this.ground[k] + o) return false; const fo = this.fol[k]; if (fo && y < this.ground[k] + 5) { f += fo * 0.8; if (f > 3) return false; }
    }
    for (const q of this.smokes) { if (q.until < time) continue; const t = Math.max(0, Math.min(1, ((q.x - x0) * dx + (q.z - z0) * dz) / (d * d))); const r = q.r * 0.8; if (Math.hypot(x0 + dx * t - q.x, z0 + dz * t - q.z) < r && Math.min(y0, y1) < q.y + q.r * 1.1) return false; }
    return true;
  }
  losTunnel(x0: number, z0: number, x1: number, z1: number): boolean { const d = Math.hypot(x1 - x0, z1 - z0), s = Math.ceil(d / 0.6), T = this.terrain.tunnel; for (let i = 0; i <= s; i++) if (!T[this.cell(x0 + (x1 - x0) * i / s, z0 + (z1 - z0) * i / s)]) return false; return true; }

  nearestFree(x: number, z: number, minClear = 0, layer = 0, maxR = 14): { x: number; z: number } | null {
    const ok = (i: number, j: number) => { if (i < 2 || j < 2 || i >= this.n - 2 || j >= this.n - 2) return false; const k = j * this.n + i; return layer ? this.terrain.tunnel[k] === 1 : minClear ? this.clear[k] >= minClear : !this.inf[k]; };
    const ci = Math.floor(x), cj = Math.floor(z); if (ok(ci, cj)) return { x, z };
    for (let r = 1; r <= maxR; r++) { let bd = 1e9, bx = 0, bz = 0; for (let a = -r; a <= r; a++) for (const [i, j] of [[ci + a, cj - r], [ci + a, cj + r], [ci - r, cj + a], [ci + r, cj + a]]) if (ok(i, j)) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - z); if (d < bd) { bd = d; bx = i + 0.5; bz = j + 0.5; } } if (bd < 1e9) return { x: bx, z: bz }; }
    return null;
  }
  private hpush(k: number, f: number): void { let i = this.hn++; const K = this.hk, F = this.hf; while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; K[i] = K[p]; F[i] = F[p]; i = p; } K[i] = k; F[i] = f; }
  private hpop(): number { const K = this.hk, F = this.hf, r = K[0]; const n = --this.hn; if (n > 0) { const k = K[n], f = F[n]; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; K[i] = K[c]; F[i] = F[c]; i = c; } K[i] = k; F[i] = f; } return r; }
  /** A*. mode: 0 piyade, >0 araç (gerekli açıklık). Dönen: [x,z,x,z,...] düzleştirilmiş ara noktalar ya da null. */
  path(sx: number, sz: number, gx: number, gz: number, mode: number, layer: 0 | 1, avoid?: { x: number; z: number; r: number }): number[] | null {
    const n = this.n, T = this.terrain.tunnel; const s = this.nearestFree(sx, sz, mode, layer, 8), e = this.nearestFree(gx, gz, mode, layer, 18); if (!s || !e) return null;
    const S = this.cell(s.x, s.z), E = this.cell(e.x, e.z), ex = E % n, ez = (E / n) | 0, run = ++this.run; this.hn = 0; const G = this.g, st = this.stamp, cl = this.closed, P = this.par, cost = mode ? this.costV : this.costI, hw = mode ? 0.72 : 1.02;
    const H = (k: number) => { const dx = Math.abs(k % n - ex), dz = Math.abs(((k / n) | 0) - ez); return (dx > dz ? dx + 0.414 * dz : dz + 0.414 * dx) * hw; };
    G[S] = 0; st[S] = run; P[S] = -1; this.hpush(S, H(S)); let best = S, bh = H(S), exp = 0; const lim = 16000;
    while (this.hn > 0 && exp < lim) {
      const k = this.hpop(); if (cl[k] === run) continue; cl[k] = run; exp++; if (k === E) { best = E; break; }
      const x = k % n, z = (k / n) | 0; const h0 = H(k); if (h0 < bh) { bh = h0; best = k; }
      for (let a = 0; a < 8; a++) {
        const ox = DX[a], oz = DZ[a], nx = x + ox, nz = z + oz; if (nx < 1 || nz < 1 || nx >= n - 1 || nz >= n - 1) continue; const q = nz * n + nx; if (cl[q] === run) continue;
        if (layer) { if (!T[q] || (ox && oz && (!T[k + ox] || !T[k + oz * n]))) continue; }
        else if (mode) { if (this.clear[q] < mode && q !== E) continue; } else { if (this.inf[q]) continue; if (ox && oz && (this.inf[k + ox] || this.inf[k + oz * n])) continue; }
        let c = layer ? 1 : cost[q]; if (mode && this.clear[q] < mode + 1) c += 1.2; if (avoid && Math.hypot(nx - avoid.x, nz - avoid.z) < avoid.r) c += 6;
        const ng = G[k] + c * (ox && oz ? 1.414 : 1); if (st[q] !== run || ng < G[q]) { st[q] = run; G[q] = ng; P[q] = k; this.hpush(q, ng + H(q)); }
      }
    }
    this.expansions += exp; if (best === S) return best === E ? [e.x, e.z] : null;
    const cells: number[] = []; for (let k = best; k !== -1; k = P[k]) cells.push(k); cells.reverse();
    const out: number[] = []; let i = 0; while (i < cells.length - 1) { let j = Math.min(cells.length - 1, i + 24); for (; j > i + 1; j--) if (this.walk(cells[i], cells[j], mode, layer, cost)) break; i = j; const k = cells[i]; if (k === E) out.push(e.x, e.z); else out.push(k % n + 0.5, ((k / n) | 0) + 0.5); }
    return out;
  }
  private walk(a: number, b: number, mode: number, layer: number, cost: Float32Array): boolean {
    const n = this.n, x0 = a % n + 0.5, z0 = ((a / n) | 0) + 0.5, x1 = b % n + 0.5, z1 = ((b / n) | 0) + 0.5, d = Math.hypot(x1 - x0, z1 - z0), s = Math.ceil(d * 2), base = Math.max(cost[a], cost[b]) + 0.35;
    const nx = -(z1 - z0) / d * 0.3, nz = (x1 - x0) / d * 0.3;
    for (let i = 0; i <= s; i++) { const x = x0 + (x1 - x0) * i / s, z = z0 + (z1 - z0) * i / s; for (let o = -1; o <= 1; o += 2) { const k = this.cell(x + nx * o, z + nz * o); if (layer) { if (!this.terrain.tunnel[k]) return false; } else if (mode) { if (this.clear[k] < mode || cost[k] > base) return false; } else if (this.inf[k] || cost[k] > base) return false; } }
    return true;
  }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
