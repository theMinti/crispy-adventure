// TunnelRenderer: terrain.tunnel (N×N, canlı) hücrelerinden kesitli yeraltı galerisi. Yalnız ctx.underground iken görünür.
//  gövde: 32 m'lik parçalar, 0.5 m kafeste yürüyen kareler (yumuşak konturlu zemin / duvar / kapak)
//  eşya : tek BatchedMesh (payanda, ampul, merdiven, ranza, sandık…) · kablo: tek ağ · hâle ve gün ışığı huzmesi: 1'er InstancedMesh
//  Yerleşim artımlıdır: kazı sürerken eski payanda/ampuller yerinde kalır, yalnız yeni hücrelere ek yapılır.
import * as THREE from 'three';
import type { MapData, SimEvent, SimView, TerrainView } from '../../core/types';
import { TUNNEL_H, TUNNEL_Y } from '../../core/layout';
import { hash2, vnoise } from '../../core/rng';
import type { FrameCtx, RenderModule } from '../shared/env';
import { glowMaterial, shaftMaterial, tunnelMaterial, tunnelPropMaterial, tunnelUniforms } from './tunnelmat';
import { FRAME_W, tpropGeo, TPROPS, type TProp } from './tunnelprops';

const CH = 32, ISO = 0.42, MAXG = 160, MAXS = 40, LR = 9, WALL_ROWS = [0, 0.22, 0.46, 0.72, 1];
interface Node { k: number; x: number; z: number; yaw: number; w: number; hang: boolean; ph: number } // payanda ya da ampul
interface Item { k: number; t: TProp; x: number; z: number; yaw: number }
interface Chunk { mesh: THREE.Mesh | null; dirty: boolean }

export class TunnelRenderer implements RenderModule {
  private root = new THREE.Group(); private T!: TerrainView; private N = 0; private nc = 0; private chunks: Chunk[] = []; private mat!: THREE.ShaderMaterial; private pmat!: THREE.ShaderMaterial;
  private props!: THREE.BatchedMesh; private gid = {} as Record<TProp, number>; private cable!: THREE.Mesh; private glow!: THREE.InstancedMesh; private shaft!: THREE.InstancedMesh;
  private frames: Node[] = []; private bulbs: Node[] = []; private items: Item[] = []; private ents: { x: number; z: number; yaw: number }[] = []; private entSig = -1;
  private light!: Uint8Array; private tex!: THREE.DataTexture; private planDirty = true; private planT = 0; private stage = 0; private wa!: Float32Array; private da!: Float32Array; private geo!: Float32Array; private vt!: THREE.DataTexture; private vpx!: Uint8Array; private vis!: Float32Array; private exp!: Uint8Array; private lamp!: Float32Array; private rim: number[] = []; private tcells: number[] = []; private visT = 0; private viewer = -1; private fade = 0; private placed: number[] = []; private any = false;

  init(scene: THREE.Scene, _map: MapData, sim: SimView): void {
    this.T = sim.terrain; const N = this.N = sim.terrain.size; this.nc = Math.ceil(N / CH); this.chunks = Array.from({ length: this.nc * this.nc }, () => ({ mesh: null, dirty: true }));
    this.wa = new Float32Array(N * N); this.da = new Float32Array(N * N); this.geo = new Float32Array(N * N).fill(1e9); this.light = new Uint8Array(N * N * 4);
    this.tex = new THREE.DataTexture(this.light, N, N, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true; tunnelUniforms.uTL.value = this.tex;
    this.vpx = new Uint8Array(N * N * 4); this.vis = new Float32Array(N * N); this.lamp = new Float32Array(N * N); this.exp = new Uint8Array(N * N); this.vt = new THREE.DataTexture(this.vpx, N, N, THREE.RGBAFormat); this.vt.minFilter = this.vt.magFilter = THREE.LinearFilter; this.vt.needsUpdate = true; tunnelUniforms.uTV.value = this.vt;
    this.mat = tunnelMaterial(TUNNEL_H); this.pmat = tunnelPropMaterial();
    const gs = TPROPS.map(t => tpropGeo(t)); this.props = new THREE.BatchedMesh(512, gs.reduce((a, g) => a + g.attributes.position.count, 0), 0, this.pmat); this.props.sortObjects = false; this.props.frustumCulled = false; TPROPS.forEach((t, i) => { this.gid[t] = this.props.addGeometry(gs[i]); gs[i].dispose(); });
    this.cable = new THREE.Mesh(new THREE.BufferGeometry(), this.pmat); this.cable.frustumCulled = false; this.cable.visible = false;
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), glowMaterial(), MAXG); this.glow.frustumCulled = false; this.glow.count = 0; this.glow.renderOrder = 6;
    const h = -TUNNEL_Y + 0.1; this.shaft = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.8, 1.35, h, 20, 6, true).translate(0, h / 2, 0), shaftMaterial(h), MAXS); this.shaft.frustumCulled = false; this.shaft.count = 0; this.shaft.renderOrder = 7;
    this.root.add(this.props, this.cable, this.glow, this.shaft); this.root.visible = false; this.root.name = 'TunnelRenderer'; scene.add(this.root);
    this.entrances(sim, 0, true); this.plan(); this.bake(); this.fill(); for (let i = 0; i < this.chunks.length; i++) this.buildChunk(i); // ilk açılışta takılma olmasın
  }

  // ------------------------------------------------------------------ alan örnekleri
  private cell(i: number, j: number): number { const N = this.N; return i >= 0 && j >= 0 && i < N && j < N ? this.T.tunnel[j * N + i] : 0; }
  /** hücre merkezli iki doğrusal maske */
  private mask(x: number, z: number): number { x -= 0.5; z -= 0.5; const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j; return (this.cell(i, j) * (1 - fx) + this.cell(i + 1, j) * fx) * (1 - fz) + (this.cell(i, j + 1) * (1 - fx) + this.cell(i + 1, j + 1) * fx) * fz; }

  // ------------------------------------------------------------------ gövde
  private buildChunk(ci: number): void {
    const c = this.chunks[ci], N = this.N, x0 = (ci % this.nc) * CH, z0 = Math.floor(ci / this.nc) * CH; c.dirty = false; let has = false;
    for (let j = Math.max(0, z0 - 3); j < Math.min(N, z0 + CH + 3) && !has; j++) for (let i = Math.max(0, x0 - 3); i < Math.min(N, x0 + CH + 3); i++) if (this.T.tunnel[j * N + i]) { has = true; break; }
    if (!has) { if (c.mesh) { this.root.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } return; }
    const n = CH * 2, w = n + 3, F = new Float32Array(w * w), D = new Float32Array(w * w), near: number[] = []; // kafes: -1..n+1
    for (let j = Math.max(0, z0 - 4); j < Math.min(N, z0 + CH + 4); j++) for (let i = Math.max(0, x0 - 4); i < Math.min(N, x0 + CH + 4); i++) if (this.T.tunnel[j * N + i] && !(this.cell(i - 1, j) && this.cell(i + 1, j) && this.cell(i, j - 1) && this.cell(i, j + 1))) near.push(i, j);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const x = x0 + (i - 1) * 0.5, z = z0 + (j - 1) * 0.5, m = this.mask(x, z); F[j * w + i] = m <= 0 ? 0 : m >= 1 ? 1 : m + (vnoise(x * 1.3, z * 1.3, 5) - 0.5) * 0.2; D[j * w + i] = 9; }
    for (let q = 0; q < near.length; q += 2) { const ax = near[q], az = near[q + 1], i0 = Math.max(0, (ax - x0) * 2 - 4), i1 = Math.min(w - 1, (ax - x0) * 2 + 8), j0 = Math.max(0, (az - z0) * 2 - 4), j1 = Math.min(w - 1, (az - z0) * 2 + 8); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i - 1) * 0.5, z = z0 + (j - 1) * 0.5, dx = Math.max(ax - x, 0, x - ax - 1), dz = Math.max(az - z, 0, z - az - 1), d = Math.sqrt(dx * dx + dz * dz), k = j * w + i; if (d < D[k]) D[k] = d; } }
    const pos: number[] = [], at: number[] = [], ak: number[] = []; type V = { x: number; z: number; f: number; d: number; ox: number; oz: number; e: boolean };
    const T = this.T, floorY = (x: number, z: number) => T.baseHeightAt(x, z) + TUNNEL_Y;
    const grad = (i: number, j: number): [number, number] => { const a = Math.max(0, i - 1), b = Math.min(w - 1, i + 1), e = Math.max(0, j - 1), g = Math.min(w - 1, j + 1); return [F[j * w + a] - F[j * w + b], F[e * w + i] - F[g * w + i]]; };
    const lat = (i: number, j: number): V => { const k = j * w + i, [gx, gz] = grad(i, j), l = Math.hypot(gx, gz); return { x: x0 + (i - 1) * 0.5, z: z0 + (j - 1) * 0.5, f: F[k], d: Math.max(0.05, D[k] - 0.05), ox: l > 1e-3 ? gx / l : 0, oz: l > 1e-3 ? gz / l : 0, e: false }; };
    const cut = (a: V, b: V): V => { const t = (ISO - a.f) / (b.f - a.f), ox = a.ox + (b.ox - a.ox) * t, oz = a.oz + (b.oz - a.oz) * t, l = Math.hypot(ox, oz) || 1; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, f: ISO, d: 0, ox: ox / l, oz: oz / l, e: true }; };
    const put = (v: V, k: number, t: number) => { pos.push(v.x, floorY(v.x, v.z) + (k === 0 ? (vnoise(v.x * 0.9, v.z * 0.9, 9) - 0.5) * 0.1 : 0) * (v.e ? 0 : 1), v.z); at.push(t, k === 0 ? v.f : v.d, v.ox, v.oz); ak.push(k); };
    const fan = (p: V[], k: number) => { for (let i = 1; i < p.length - 1; i++) { put(p[0], k, k ? 1 : 0); put(p[i + 1], k, k ? 1 : 0); put(p[i], k, k ? 1 : 0); } };
    const wall = (a: V, b: V) => { for (let r = 0; r < WALL_ROWS.length - 1; r++) { const t0 = WALL_ROWS[r], t1 = WALL_ROWS[r + 1]; put(a, 1, t0); put(b, 1, t0); put(a, 1, t1); put(a, 1, t1); put(b, 1, t0); put(b, 1, t1); } };
    for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) {
      const k = j * w + i, a = F[k] >= ISO, b = F[k + 1] >= ISO, e = F[k + w + 1] >= ISO, g = F[k + w] >= ISO, cnt = +a + +b + +e + +g;
      if (!cnt && Math.min(D[k], D[k + 1], D[k + w], D[k + w + 1]) > 2.4) continue;
      const q = [lat(i, j), lat(i + 1, j), lat(i + 1, j + 1), lat(i, j + 1)], s = [a, b, e, g]; if (cnt === 4) { fan(q, 0); continue; } if (!cnt) { fan(q, 2); continue; }
      const inn: V[] = [], out: V[] = [], xs: V[] = []; for (let u = 0; u < 4; u++) { const v = (u + 1) % 4; (s[u] ? inn : out).push(q[u]); if (s[u] !== s[v]) { const x = cut(q[u], q[v]); inn.push(x); out.push(x); xs.push(x); } }
      fan(inn, 0); if (xs.length === 4) { const o = s[0] ? 1 : 0; for (const u of [o, o + 2]) { const p = xs[(u + 3) % 4], r = xs[u % 4]; fan([p, q[u], r], 2); wall(p, r); } } else { fan(out, 2); wall(xs[0], xs[1]); }
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); G.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(at), 4)); G.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(ak), 1)); G.computeBoundingSphere(); if (G.boundingSphere) G.boundingSphere.radius += TUNNEL_H;
    if (c.mesh) { c.mesh.geometry.dispose(); c.mesh.geometry = G; } else { c.mesh = new THREE.Mesh(G, this.mat); c.mesh.name = 'tunnel-chunk'; c.mesh.matrixAutoUpdate = false; this.root.add(c.mesh); }
  }

  // ------------------------------------------------------------------ yerleşim
  /** Koridor ekseni (yakın hücrelerin ana bileşeni) ve genişliği; oda/kavşakta null. */
  private pose(x: number, z: number): { x: number; z: number; yaw: number; w: number } | null {
    let xx = 0, zz = 0, xz = 0, n = 0, mx = 0, mz = 0; const i0 = Math.floor(x), j0 = Math.floor(z); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j <= 10 && this.cell(i0 + i, j0 + j)) { const dx = i0 + i + 0.5 - x, dz = j0 + j + 0.5 - z; mx += dx; mz += dz; xx += dx * dx; zz += dz * dz; xz += dx * dz; n++; }
    if (n < 5) return null; mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz; const an = Math.hypot(xx - zz, 2 * xz) / (xx + zz + 1e-6); if (an < 0.42) return null;
    const yaw = 0.5 * Math.atan2(2 * xz, xx - zz), px = -Math.sin(yaw), pz = Math.cos(yaw); let a = 0, b = 0; while (a < 2.6 && this.mask(x + px * a, z + pz * a) > ISO) a += 0.1; while (b < 2.6 && this.mask(x - px * b, z - pz * b) > ISO) b += 0.1; const w = a + b; if (w > 3.4 || w < 0.8) return null;
    return { x: x + px * (a - b) / 2, z: z + pz * (a - b) / 2, yaw, w };
  }
  private far(L: { x: number; z: number }[], x: number, z: number, d: number): boolean { const q = d * d; for (const o of L) { const a = o.x - x, b = o.z - z; if (a * a + b * b < q) return false; } return true; }
  private plan(): void {
    const N = this.N, T = this.T.tunnel, E = this.ents; this.planDirty = false; const keep = (o: { k: number }) => T[o.k] === 1; this.items = this.items.filter(keep); this.bulbs = this.bulbs.filter(keep); this.frames = this.frames.filter(keep);
    for (const f of this.frames) { const p = this.pose((f.k % N) + 0.5, Math.floor(f.k / N) + 0.5); if (p) { f.x = p.x; f.z = p.z; f.yaw = p.yaw; f.w = p.w; } else f.w = 0; } this.frames = this.frames.filter(f => f.w > 0);
    this.any = false; const rooms: number[] = [];
    for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
      const k = j * N + i; if (!T[k]) continue; this.any = true; const x = i + 0.5, z = j + 0.5; let n5 = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) n5 += T[k + b * N + a]; if (n5 >= 24) rooms.push(k);
      if (!this.far(this.frames, x, z, 2.7) || !this.far(E, x, z, 1.5)) continue; const p = this.pose(x, z); if (!p || !this.far(this.frames, p.x, p.z, 2.7) || Math.hypot(p.x - x, p.z - z) > 1.1) continue; this.frames.push({ k, ...p, hang: false, ph: hash2(i, j, 3) });
    }
    // ampuller: koridorda payandaya asılı, odada serbest
    for (const f of this.frames) if (this.far(this.bulbs, f.x, f.z, 5.2)) this.bulbs.push({ ...f, hang: true });
    for (const k of rooms) { const x = (k % N) + 0.5, z = Math.floor(k / N) + 0.5; if (this.far(this.bulbs, x, z, 4.6)) this.bulbs.push({ k, x, z, yaw: 0, w: 0, hang: false, ph: hash2(k, 1, 3) }); }
    for (const k of rooms) { const i = k % N, j = Math.floor(k / N); let ok = true; for (let b = -3; b <= 3 && ok; b++) for (let a = -3; a <= 3; a++) if (!this.cell(i + a, j + b)) { ok = false; break; } if (ok && this.far(this.items.filter(o => o.t === 'map'), i, j, 9)) this.items.push({ k, t: 'map', x: i + 0.5, z: j + 0.5, yaw: hash2(i, j, 4) * 0.6 }); }
    const kinds: TProp[] = ['bunk', 'crates', 'radio', 'barrels', 'rack', 'crates', 'bunk'];
    for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
      const k = j * N + i; if (!T[k]) continue; const l = !T[k - 1], r = !T[k + 1], u = !T[k - N], d = !T[k + N]; if (+l + +r + +u + +d !== 1) continue; const dx = l ? 1 : r ? -1 : 0, dz = u ? 1 : d ? -1 : 0; const flat = T[k + dz + dx * N] !== undefined && !T[(j - dz + dx) * N + (i - dx + dz)] && !T[(j - dz - dx) * N + (i - dx - dz)] && T[(j + dx) * N + i + dz] && T[(j - dx) * N + i - dz]; if (!flat) continue; // düz duvar parçası
      let dep = 0; while (dep < 6 && this.cell(i + dx * (dep + 1), j + dz * (dep + 1))) dep++; const x = i + 0.5 - dx * 0.12, z = j + 0.5 - dz * 0.12, h = hash2(i, j, 21), yaw = Math.atan2(dz, dx);
      if (dep >= 4) { if (this.far(this.items, x, z, 2.35) && this.far(E, x, z, 2.2)) this.items.push({ k, t: kinds[Math.floor(h * kinds.length)], x, z, yaw }); }
      else if (dep >= 1 && h > 0.86 && this.far(this.items, x, z, 6) && this.far(this.frames, x, z, 0.8) && this.far(E, x, z, 2)) this.items.push({ k, t: 'niche', x: x - dx * 0.22, z: z - dz * 0.22, yaw });
    }
    for (const f of this.frames) if (f.ph > 0.55 && this.far(this.items, f.x + Math.cos(f.yaw) * 1.3, f.z + Math.sin(f.yaw) * 1.3, 1.6)) { const x = f.x + Math.cos(f.yaw) * 1.35, z = f.z + Math.sin(f.yaw) * 1.35; if (this.mask(x, z) > 0.8) this.items.push({ k: f.k, t: 'planks', x, z, yaw: f.yaw }); }
    this.tcells = []; this.rim = []; for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const k = j * N + i; if (T[k]) { this.tcells.push(k); continue; } let r = false; for (let b = -2; b <= 2 && !r; b++) for (let a = -2; a <= 2; a++) if (T[k + b * N + a]) { r = true; break; } if (r) this.rim.push(k); }
  }
  // ------------------------------------------------------------------ ışık haritası: tünel boyunca yayılım (duvar geçirmez)
  private spread(x: number, z: number, amp: number, R: number, core: number, out: Float32Array, ph: number): void {
    const N = this.N, T = this.T.tunnel, G = this.geo, i0 = Math.floor(x), j0 = Math.floor(z); let s = j0 * N + i0; if (!T[s]) { s = -1; for (let j = -2; j <= 2 && s < 0; j++) for (let i = -2; i <= 2; i++) if (this.cell(i0 + i, j0 + j)) { s = (j0 + j) * N + i0 + i; break; } if (s < 0) return; }
    const Q = [s], seen = [s]; G[s] = Math.hypot((s % N) + 0.5 - x, Math.floor(s / N) + 0.5 - z);
    for (let h = 0; h < Q.length && h < 4000; h++) { const k = Q[h], g = G[k]; if (g > R) continue; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const q = k + b * N + a; if (!T[q] || (a && b && !(T[k + a] && T[k + b * N]))) continue; const e = g + (a && b ? 1.414 : 1); if (e < G[q] - 1e-3) { if (G[q] > 1e8) seen.push(q); G[q] = e; Q.push(q); } } }
    for (const k of seen) { const d = G[k], e = Math.max(0, 1 - Math.pow(d / R, 3)), v = amp * e * e / (1 + (d / core) * (d / core)); if (v > out[k] && ph >= 0) this.light[k * 4 + 1] = ph * 255; out[k] += v; G[k] = 1e9; }
  }
  private bake(): void {
    const N = this.N, T = this.T.tunnel, L = this.light, W = this.wa.fill(0), D = this.da.fill(0); for (const b of this.bulbs) this.spread(b.x, b.z, 1.3, LR, 1.75, W, b.ph); for (const e of this.ents) this.spread(e.x, e.z, 1.25, 5, 1.25, D, -1);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, o = k * 4; let w = W[k], d = D[k]; if (!T[k] && i > 0 && j > 0 && i < N - 1 && j < N - 1) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = k + b * N + a; if (T[q]) { w = Math.max(w, W[q] * 0.8); d = Math.max(d, D[q] * 0.7); L[o + 1] = L[q * 4 + 1]; } }
      L[o] = Math.min(255, w * 127); L[o + 2] = Math.min(255, d * 200); L[o + 3] = T[k] ? 255 : 0;
    } this.tex.needsUpdate = true;
  }
  // ------------------------------------------------------------------ yeraltı görünürlüğü (sim.fog yalnız yüzeyi bilir)
  /** Kendi askerleri + açık girişler, tünel boyunca yayılır. İsyancılar ağın planını hep bilir; diğerleri yalnız girdikleri yeri. */
  private look(ctx: FrameCtx): void {
    const sim = ctx.sim, me = sim.players[ctx.viewer], W = this.wa.fill(0), D = this.da.fill(0), P = this.vpx, team = me?.team; if (ctx.viewer !== this.viewer) { this.viewer = ctx.viewer; this.exp.fill(0); this.vis.fill(0); }
    let n = 0; for (const u of sim.units) if (u.layer === 1 && u.alive && !u.downed && n < 40 && sim.players[u.player]?.team === team) { n++; this.spread(u.x, u.z, 1, 17, 1e3, W, -1); this.spread(u.x, u.z, 1, 5.5, 1.5, D, -1); }
    for (const e of this.ents) this.spread(e.x, e.z, 1, 8, 1e3, W, -1); const all = ctx.reveal || me?.faction === 'rebel';
    for (const k of this.tcells) { const t = ctx.reveal ? 1 : Math.min(1, W[k] * 1.7), v = this.vis[k] += (t - this.vis[k]) * 0.4, l = this.lamp[k] += (Math.min(1, D[k]) - this.lamp[k]) * 0.4; if (t > 0.3 || all) this.exp[k] = 1; const o = k * 4; P[o] = v * 255; P[o + 1] = this.exp[k] * 255; P[o + 2] = l * 255; }
    const N = this.N; for (const k of this.rim) { let r = 0, g = 0, b = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = k + j * N + i; if (this.T.tunnel[q]) { const o = q * 4; if (P[o] > r) r = P[o]; if (P[o + 1] > g) g = P[o + 1]; if (P[o + 2] > b) b = P[o + 2]; } } const o = k * 4; P[o] = r; P[o + 1] = g; P[o + 2] = b * 0.7; } this.vt.needsUpdate = true;
  }
  // ------------------------------------------------------------------ örnekler
  private fill(): void {
    const P = this.props, m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); for (let i = 0; i < this.placed.length; i++) P.deleteInstance(this.placed[i]); this.placed.length = 0;
    const y = (x: number, z: number) => this.T.baseHeightAt(x, z) + TUNNEL_Y, total = this.frames.length + this.bulbs.length + this.items.length + this.ents.length; if (total > P.maxInstanceCount) P.setInstanceCount(total + 128);
    const add = (t: TProp, x: number, z: number, yaw: number, sx = 1) => { const id = P.addInstance(this.gid[t]); this.placed.push(id); P.setMatrixAt(id, m.compose(p.set(x, y(x, z), z), q.setFromAxisAngle(up, -yaw), s.set(sx, 1, 1))); };
    for (const f of this.frames) add('frame', f.x, f.z, f.yaw + Math.PI / 2, Math.max(0.55, (f.w + 0.12) / FRAME_W)); for (const o of this.items) add(o.t, o.x, o.z, o.yaw); for (const e of this.ents) add('ladder', e.x, e.z, e.yaw);
    let g = 0; for (const b of this.bulbs) { add('bulb', b.x, b.z, 0); if (g < MAXG) { m.makeTranslation(b.x, y(b.x, b.z) + 1.76, b.z); m.elements[0] = b.ph; this.glow.setMatrixAt(g++, m); } } this.glow.count = g; this.glow.instanceMatrix.needsUpdate = true;
    let h = 0; for (const e of this.ents) if (h < MAXS) this.shaft.setMatrixAt(h++, m.makeTranslation(e.x, y(e.x, e.z), e.z)); this.shaft.count = h; this.shaft.instanceMatrix.needsUpdate = true; this.wire(y);
  }
  /** Payandalar ve ampuller arasında sarkan kablo (en yakın önceki düğüme bağlanır). */
  private wire(y: (x: number, z: number) => number): void {
    const nodes = [...this.frames, ...this.bulbs.filter(b => !b.hang)], pos: number[] = [], nor: number[] = [], col: number[] = [], mt: number[] = []; const S = 7, r = 0.022, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), X = new THREE.Vector3(); const ring: number[][] = [];
    nodes.forEach((n, i) => {
      const c: { o: Node; d: number }[] = []; for (let j = 0; j < i; j++) { const o = nodes[j], d = Math.hypot(o.x - n.x, o.z - n.z); if (d < 7.5) c.push({ o, d }); } c.sort((a, b) => a.d - b.d); let used = 0;
      for (const { o, d } of c) { if (used >= 2) break; let ok = true; for (let t = 0.1; t < 1; t += 0.1) if (this.mask(n.x + (o.x - n.x) * t, n.z + (o.z - n.z) * t) < ISO) { ok = false; break; } if (!ok) continue; if (used && d > 3.6) break; used++;
        A.set(n.x, y(n.x, n.z) + 2.08, n.z); B.set(o.x, y(o.x, o.z) + 2.08, o.z); U.subVectors(B, A).normalize(); V.set(-U.z, 0, U.x).normalize(); ring.length = 0; for (let k = 0; k <= S; k++) { const t = k / S; C.lerpVectors(A, B, t); C.y -= 4 * t * (1 - t) * Math.min(0.38, 0.05 + d * 0.06); const R: number[] = []; for (let a = 0; a < 3; a++) { X.copy(V).multiplyScalar(Math.cos(a * 2.094)); X.y += Math.sin(a * 2.094); R.push(C.x + X.x * r, C.y + X.y * r, C.z + X.z * r, X.x, X.y, X.z); } ring.push(R); }
        const put = (k: number, a: number) => { const R = ring[k], b = (a % 3) * 6; pos.push(R[b], R[b + 1], R[b + 2]); nor.push(R[b + 3], R[b + 4], R[b + 5]); col.push(0.02, 0.018, 0.016); mt.push(0.6, 0, 0, 0); }; for (let k = 0; k < S; k++) for (let a = 0; a < 3; a++) { put(k, a); put(k, a + 1); put(k + 1, a); put(k + 1, a); put(k, a + 1); put(k + 1, a + 1); } }
    });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setAttribute('aMat', new THREE.Float32BufferAttribute(mt, 4)); this.cable.geometry.dispose(); this.cable.geometry = G; this.cable.visible = pos.length > 0;
  }
  /** Görünen, sağlam tünel girişleri değiştiyse listeyi yenile. */
  private entrances(sim: SimView, viewer: number, reveal: boolean): void {
    let sig = 17; const S = sim.structures; const ok = (i: number) => { const s = S[i]; return s.type === 'tunnel' && s.alive && s.built >= 0.99 && (reveal || sim.structureVisible(viewer, s)); }; for (let i = 0; i < S.length; i++) if (ok(i)) sig = (Math.imul(sig, 31) + S[i].id) | 0;
    if (sig === this.entSig) return; this.entSig = sig; this.ents = []; for (let i = 0; i < S.length; i++) if (ok(i)) this.ents.push({ x: S[i].x, z: S[i].z, yaw: S[i].yaw }); this.planDirty = true;
  }

  update(ctx: FrameCtx): void {
    this.root.visible = ctx.underground; if (!ctx.underground) { this.fade = 0; return; } this.fade = Math.min(1, this.fade + ctx.dt / 0.4); tunnelUniforms.uFade.value = this.fade * this.fade * (3 - 2 * this.fade);
    const c = ctx.camera.position, dx = ctx.focus.x - c.x, dz = ctx.focus.z - c.z, l = Math.hypot(dx, dz) || 1; tunnelUniforms.uAway.value.set(dx / l, dz / l); this.entrances(ctx.sim, ctx.viewer, ctx.reveal);
    this.planT -= ctx.dt; if (this.stage) { if (this.stage === 1) this.bake(); else this.fill(); this.stage = this.stage === 1 ? 2 : 0; } else if (this.planT <= 0 && this.planDirty) { this.planT = 0.5; this.plan(); this.stage = 1; return; } let n = 0; // iş karelere bölünür: plan → ışık → örnekler → parçalar
    for (let i = 0; i < this.chunks.length && n < 1; i++) if (this.chunks[i].dirty) { this.buildChunk(i); n++; }
    if ((this.visT -= ctx.dt) <= 0) { this.visT = 0.1; this.look(ctx); }
    this.props.visible = this.any || this.ents.length > 0;
  }
  onEvent(e: SimEvent): void {
    if (e.t !== 'terrain' || !e.tunnel) return; this.planDirty = true; const n = this.nc, a = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v / CH))); for (let j = a(e.z0 - 4); j <= a(e.z1 + 4); j++) for (let i = a(e.x0 - 4); i <= a(e.x1 + 4); i++) this.chunks[j * n + i].dirty = true;
  }
  /** Diğer modüller isterse tüneldeki askerleri aydınlatmak için: R sıcak ışık/2, B gün ışığı, uv = xz / mapSize. */
  get lightMap(): THREE.DataTexture { return this.tex; }
  /** Yeraltı sisi: R görünür, G keşfedilmiş (env.uFow ile aynı anlam ve uv), B kafa feneri. */
  get visibilityMap(): THREE.DataTexture { return this.vt; }
  dispose(): void {
    this.root.removeFromParent(); for (const c of this.chunks) c.mesh?.geometry.dispose(); this.chunks.length = 0; this.cable?.geometry.dispose(); this.props?.dispose(); this.mat?.dispose(); this.pmat?.dispose(); for (const i of [this.glow, this.shaft]) if (i) { i.geometry.dispose(); (i.material as THREE.Material).dispose(); i.dispose(); }
    this.tex?.dispose(); this.vt?.dispose(); this.frames.length = this.bulbs.length = this.items.length = this.ents.length = 0; this.entSig = -1;
  }
}
