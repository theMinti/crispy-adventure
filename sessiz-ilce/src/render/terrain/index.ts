// Arazi modülü: zemin (1 çağrı), çıkartmalar (1), su (1), ot (1), yaprak (1).
import * as THREE from 'three';
import { G, type SimView, type World } from '../../core/types';
import type { FrameCtx, Quality, RenderModule } from '../shared/env';
import { bakeMaterials } from './bake';
import { buildDecals } from './decals';
import { ACTORS, grassMaterial, leafGeometry, leafMaterial, placeGrass, placeLeaves, tuftGeometry } from './grass';
import { groundMaterial } from './ground';
import { bedY, GroundMaps } from './maps';
import { Scatter, type ScatterData } from './scatter';
import { buildWater } from './water';

const LEVEL: Record<Quality, { q: number; frac: number; blades: number; lod: number; leaves: number }> = {
  low: { q: 0, frac: 0.4, blades: 5, lod: 1, leaves: 0.4 }, medium: { q: 1, frac: 0.7, blades: 6, lod: 1, leaves: 0.7 }, high: { q: 1, frac: 1, blades: 7, lod: 0, leaves: 1 }, ultra: { q: 1, frac: 1, blades: 9, lod: 0, leaves: 1 },
};
const BLOCK = 8, SKIRT = 70;

/** Düz bloklar tek dörtgen; suya değen 8 m'lik bloklar 0.5 m ızgarayla dere yatağına oyulur; harita dışına etek. */
function groundGeometry(w: World, m: GroundMaps): THREE.BufferGeometry {
  const N = w.N, P: number[] = [], Nr: number[] = [], I: number[] = []; const quad = (x0: number, z0: number, x1: number, z1: number, y = 0) => { const o = P.length / 3; P.push(x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1); for (let k = 0; k < 4; k++) Nr.push(0, 1, 0); I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); };
  const wet = (bx: number, bz: number) => { for (let z = Math.max(0, bz - 1); z < Math.min(N, bz + BLOCK + 1); z++) for (let x = Math.max(0, bx - 1); x < Math.min(N, bx + BLOCK + 1); x++) if (w.ground[z * N + x] === G.water) return true; return false; };
  const n = m.n, D = (i: number, j: number) => { const k = (v: number) => Math.min(n - 1, Math.max(0, v)), a = k(i - 1), b = k(i), c = k(j - 1), d = k(j); return (m.waterD[c * n + a] + m.waterD[c * n + b] + m.waterD[d * n + a] + m.waterD[d * n + b]) / 4; }, Y = (i: number, j: number) => bedY(D(i, j)), e = 0.01;
  for (let bz = 0; bz < N; bz += BLOCK) for (let bx = 0; bx < N; bx += BLOCK) {
    if (!m.hasWater || !wet(bx, bz)) { quad(bx - e, bz - e, Math.min(N, bx + BLOCK) + e, Math.min(N, bz + BLOCK) + e); continue; }
    const S = BLOCK * 2, o = P.length / 3; for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) { const X = Math.min(n, bx * 2 + i), Z = Math.min(n, bz * 2 + j); P.push(X / 2, Y(X, Z), Z / 2); const nx = Y(X - 1, Z) - Y(X + 1, Z), nz = Y(X, Z - 1) - Y(X, Z + 1), l = Math.hypot(nx, 1, nz); Nr.push(nx / l, 1 / l, nz / l); }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = o + j * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  }
  // etek: kenar yüksekliğini (dere yatağı dahil) dışarı uzatır
  const T = N + SKIRT, strip = (f: (k: number, out: boolean) => [number, number, number], flip: boolean) => { const o = P.length / 3; for (let k = 0; k <= n; k++) for (const s of [false, true]) { P.push(...f(k, s)); Nr.push(0, 1, 0); } for (let k = 0; k < n; k++) { const a = o + k * 2, b = a + 1, c = a + 2, d = a + 3; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); } };
  const H = (i: number, j: number) => (m.hasWater ? Y(i, j) : 0); strip((k, s) => [k / 2, H(k, 0), s ? -SKIRT : 0], true); strip((k, s) => [k / 2, H(k, n), s ? T : N], false); strip((k, s) => [s ? -SKIRT : 0, H(0, k), k / 2], false); strip((k, s) => [s ? T : N, H(n, k), k / 2], true);
  quad(-SKIRT, -SKIRT, 0, 0, H(0, 0)); quad(N, -SKIRT, T, 0, H(n, 0)); quad(-SKIRT, N, 0, T, H(0, n)); quad(N, N, T, T, H(n, n));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nr, 3)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

export class Terrain implements RenderModule {
  private scene!: THREE.Scene; private maps!: GroundMaps; private mats!: { A: THREE.DataArrayTexture; B: THREE.DataArrayTexture }; private u!: Record<string, THREE.IUniform>; private ground!: THREE.Mesh; private water: THREE.Mesh | null = null; private decals: ReturnType<typeof buildDecals> = null;
  private grass: Scatter | null = null; private leaves: Scatter | null = null; private dataG!: ScatterData; private dataL!: ScatterData; private q: Quality = 'high'; private act = Array.from({ length: ACTORS }, () => new THREE.Vector4()); private dist = new Float32Array(ACTORS);
  init(scene: THREE.Scene, sim: SimView): void {
    this.scene = scene; const w = sim.world; this.maps = new GroundMaps(w); this.maps.sync(sim); this.mats = bakeMaterials();
    this.u = { uMatA: { value: this.mats.A }, uMatB: { value: this.mats.B }, uMap: { value: this.maps.map }, uTile: { value: this.maps.tile }, uRoad: { value: this.maps.road }, uAct: { value: this.act } };
    this.ground = new THREE.Mesh(groundGeometry(w, this.maps), groundMaterial(this.u, LEVEL[this.q].q)); this.ground.receiveShadow = true; this.ground.renderOrder = -10; this.ground.name = 'terrain-ground'; scene.add(this.ground);
    this.decals = buildDecals(w, this.u); if (this.decals) scene.add(this.decals.mesh); this.water = buildWater(w, this.maps, this.u); if (this.water) scene.add(this.water); this.dataG = placeGrass(w, this.maps); this.dataL = placeLeaves(w, this.maps); this.scatter();
  }
  private scatter(): void {
    this.grass?.dispose(); this.leaves?.dispose(); const L = LEVEL[this.q]; this.grass = new Scatter(this.dataG, tuftGeometry(L.blades, L.lod), grassMaterial(this.u), L.frac, 1.3); this.leaves = new Scatter(this.dataL, leafGeometry(), leafMaterial(this.u), L.leaves, 0.1); this.grass.mesh.name = 'terrain-grass'; this.leaves.mesh.name = 'terrain-leaves'; this.scene.add(this.grass.mesh, this.leaves.mesh);
  }
  setQuality(q: Quality): void { if (q === this.q) return; const old = LEVEL[this.q].q; this.q = q; if (!this.ground) return; if (LEVEL[q].q !== old) { (this.ground.material as THREE.Material).dispose(); this.ground.material = groundMaterial(this.u, LEVEL[q].q); } this.scatter(); }
  update(ctx: FrameCtx): void { this.maps.sync(ctx.sim); this.actors(ctx); this.grass?.update(ctx); this.leaves?.update(ctx); }
  /** Otu ezenler: oyuncu + odağa en yakın zombiler (tahsissiz ekleme sıralaması). */
  private actors(ctx: FrameCtx): void {
    const A = this.act, D = this.dist, p = ctx.sim.player; A[0].set(ctx.plx, ctx.plz, 0.75, p.dead ? 0.6 : p.crouch ? 0.85 : 1); let n = 1;
    for (const z of ctx.sim.zombies) {
      const dx = z.x - ctx.focus.x, dz = z.z - ctx.focus.z, d = dx * dx + dz * dz; if (d > ctx.viewRadius * ctx.viewRadius || (n === ACTORS && d >= D[n - 1])) continue; let i = n < ACTORS ? n++ : n - 1; for (; i > 1 && D[i - 1] > d; i--) { D[i] = D[i - 1]; A[i].copy(A[i - 1]); }
      const low = z.state === 'dead' || z.state === 'down' || z.state === 'crawl'; D[i] = d; A[i].set(z.px + (z.x - z.px) * ctx.alpha, z.pz + (z.z - z.pz) * ctx.alpha, low ? 1.05 : 0.7, low ? 1 : 0.9);
    }
    for (; n < ACTORS; n++) A[n].w = 0;
  }
  dispose(): void { this.ground.removeFromParent(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose(); this.water?.removeFromParent(); this.water?.geometry.dispose(); (this.water?.material as THREE.Material | undefined)?.dispose(); this.decals?.dispose(); this.grass?.dispose(); this.leaves?.dispose(); this.maps.dispose(); this.mats.A.dispose(); this.mats.B.dispose(); }
}
