// Arazi modülü: canlı kazı/krater yer değiştirmeli zemin, su, ot, lekeler, yeraltı haritası ve maket kaidesi.
import * as THREE from 'three';
import { Surface, type MapData, type SimEvent, type SimView, type Unit } from '../../core/types';
import { VEHICLE } from '../../core/defs';
import { TUNNEL_H, TUNNEL_Y } from '../../core/layout';
import { clamp, hash2, Rng } from '../../core/rng';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { GroundMaps } from './maps';
import { MaterialBake } from './bake';
import { BIOME_VEC, palette } from './palette';
import { groundDepth, groundMaterial, groundUniforms, topoMaterial } from './ground';
import { DecalLayer, DK } from './decals';
import { Grass } from './grass';
import { buildWater } from './water';
import { buildEdge, type EdgeParts } from './edge';

const CH = 4;                                   // parça boyu (m)
const LINES = [[0], [0, 0.5], [0, 0.17, 0.36, 0.64, 0.83]]; // metre başına ızgara çizgileri: düz / krater / siper (duvar kenarlarına hizalı)
const LQ: Record<Quality, number> = { low: 0, medium: 1, high: 2, ultra: 3 };

function chunkGeo(lines: number[]): THREE.BufferGeometry {
  const c: number[] = []; for (let m = 0; m < CH; m++) for (const l of lines) c.push(m + l); c.push(CH); const n = c.length, P: number[] = [], I: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.push(c[i], 0, c[j]);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, d = a + n, e = d + 1; if ((i + j) & 1) I.push(a, d, b, b, d, e); else I.push(a, d, e, a, e, b); }
  // etek: parça sınırlarındaki T-birleşim çatlaklarını kapatır (position.y = -1 işareti)
  const ring = (f: (k: number) => number, x: number, z: number, flip: boolean) => { let o = -1; for (let k = 0; k < n; k++) { const v = f(k), q = P.length / 3; P.push(P[v * 3] + x * 0.001, -1, P[v * 3 + 2] + z * 0.001); if (k) { const p = f(k - 1); if (flip) I.push(p, o, v, v, o, q); else I.push(p, v, o, v, q, o); } o = q; } };
  ring(k => k, 0, -1, false); ring(k => (n - 1) * n + k, 0, 1, true); ring(k => k * n, -1, 0, true); ring(k => k * n + n - 1, 1, 0, false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

export class TerrainRenderer implements RenderModule {
  private scene!: THREE.Scene; private sim!: SimView; private N = 0; private maps!: GroundMaps; private bake!: MaterialBake; private decals!: DecalLayer; private grass: Grass | null = null; private water: THREE.Mesh | null = null; private edge!: EdgeParts;
  private u: Record<string, THREE.IUniform> = {}; private meshes: THREE.InstancedMesh[] = []; private topo: THREE.InstancedMesh[] = []; private mats: (THREE.Material | null)[] = [null, null, null]; private depth!: THREE.Material; private topoMat!: THREE.Material;
  private nc = 0; private lod!: Uint8Array; private vis!: Uint8Array; private dirtyChunks = true; private quality: Quality = 'high'; private bakeSize = 512; private first = true;
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere(); private last = new Map<number, Float32Array>(); private slow = 0; private rng = new Rng(77);

  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    this.scene = scene; this.sim = sim; const N = this.N = map.size; const gm = this.maps = new GroundMaps(map, sim); this.bake = new MaterialBake(this.bakeSize); this.decals = new DecalLayer(N, this.quality === 'low' ? 1024 : 2048);
    const b = BIOME_VEC[map.biome] ?? BIOME_VEC.steppe, weather = sim.cfg?.weather ?? map.weather;
    Object.assign(this.u, groundUniforms(), {
      uN: { value: N }, uHeight: { value: gm.height }, uDyn: { value: gm.dyn }, uSlope: { value: gm.slope }, uSplat0: { value: gm.splat[0] }, uSplat1: { value: gm.splat[1] }, uSplat2: { value: gm.splat[2] }, uMisc: { value: gm.misc }, uRoad: { value: gm.road },
      uMatA: { value: this.bake.A.texture }, uMatB: { value: this.bake.B.texture }, uDecal: { value: this.decals.rt.texture }, uPal: { value: palette(map.biome) }, uBiome: { value: new THREE.Vector4(...b) }, uRain: { value: weather === 'rain' ? 1 : 0 },
    });
    this.depth = groundDepth(this.u); this.topoMat = topoMaterial(this.u, { uSlope: this.u.uSlope, uFow: env.uFow, uNoise: env.uNoise, uUnderground: env.uUnderground, uFowOn: env.uFowOn, uTime: env.uTime }, TUNNEL_Y, TUNNEL_H);
    const nc = this.nc = Math.ceil(N / CH); this.lod = new Uint8Array(nc * nc); this.vis = new Uint8Array(nc * nc).fill(255); const mat = this.material();
    LINES.forEach((l, i) => {
      const g = chunkGeo(l), im = new THREE.InstancedMesh(g, mat, nc * nc); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.customDepthMaterial = this.depth; im.name = 'terrain-' + i; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.renderOrder = -4;
      const m = im.instanceMatrix.array as Float32Array; for (let k = 0; k < nc * nc; k++) { m[k * 16] = m[k * 16 + 5] = m[k * 16 + 10] = m[k * 16 + 15] = 1; }
      const tm = new THREE.InstancedMesh(g, this.topoMat, nc * nc); tm.instanceMatrix = im.instanceMatrix; tm.count = 0; tm.frustumCulled = false; tm.renderOrder = -10; tm.visible = false; tm.name = 'terrain-topo-' + i; scene.add(im, tm); this.meshes.push(im); this.topo.push(tm);
    });
    this.edge = buildEdge(N, gm.minH, this.u, !!scene.getObjectByName('post:table')); scene.add(this.edge.ground, this.edge.wall, this.edge.frame);
    // Doku pişirme ve leke biriktirme renderer ister; sahnenin en önce çizilen nesnesine bağlanır.
    this.edge.ground.onBeforeRender = r => { this.bake.run(r); this.decals.flush(r); };
    this.water = buildWater(map, gm, this.u); if (this.water) scene.add(this.water);
    this.makeGrass(); this.relod(0, 0, N - 1, N - 1); this.scars(map);
  }
  private material(): THREE.Material { const q = Math.min(2, LQ[this.quality]); return this.mats[q] ??= groundMaterial(this.u, q); }
  private makeGrass(): void { this.grass?.dispose(); this.grass = new Grass(this.scene, this.u, LQ[this.quality] - 1); }
  setQuality(q: Quality): void {
    if (q === this.quality) return; this.quality = q; if (!this.N) return; const m = this.material(); for (const im of this.meshes) im.material = m; this.makeGrass();
    const size = q === 'low' ? 256 : q === 'ultra' ? 1024 : 512; if (size !== this.bakeSize && !this.bake.done) { this.bake.dispose(); this.bakeSize = size; this.bake = new MaterialBake(size); this.u.uMatA.value = this.bake.A.texture; this.u.uMatB.value = this.bake.B.texture; }
  }
  /** Haritadaki eski savaş izleri: cansız başlangıç zeminini kırar. */
  private scars(map: MapData): void {
    const r = this.rng, N = this.N; for (let i = 0; i < N * 0.22; i++) { const x = r.range(4, N - 4), z = r.range(4, N - 4), s = map.surface[(z | 0) * N + (x | 0)]; if (s === Surface.Water || s === Surface.Floor) continue; const R = r.range(1, 2.6); this.decals.stamp(DK.Scorch, x, z, R, R, r.range(0, 6.28), r.range(0.2, 0.5), r.next()); }
  }
  private relod(x0: number, z0: number, x1: number, z1: number): void {
    const n = this.nc, a = Math.max(0, ((x0 - 1) / CH) | 0), b = Math.max(0, ((z0 - 1) / CH) | 0), c = Math.min(n - 1, ((x1 + 1) / CH) | 0), d = Math.min(n - 1, ((z1 + 1) / CH) | 0);
    for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const l = this.maps.detail(i * CH, j * CH, i * CH + CH, j * CH + CH), k = j * n + i; if (this.lod[k] !== l) { this.lod[k] = l; this.dirtyChunks = true; } }
  }
  private touch(x0: number, z0: number, x1: number, z1: number): void { this.maps.touch(x0, z0, x1, z1); this.relod(x0, z0, x1, z1); }

  onEvent(e: SimEvent, ctx: FrameCtx): void {
    const D = this.decals;
    switch (e.t) {
      case 'terrain': this.touch(e.x0, e.z0, e.x1, e.z1); break;
      case 'crater': { const R = e.r * 1.6 + 1; this.touch(e.x - R, e.z - R, e.x + R, e.z + R); const E = clamp(e.r * 2.7, 1.2, 14); D.stamp(DK.Ejecta, e.x, e.z, E, E, 0, clamp(0.55 + e.depth * 0.4, 0, 1), hash2(e.x * 9, e.z * 9)); break; }
      case 'explosion': { if (e.layer === 1 || e.surface === Surface.Water || e.y > this.sim.terrain.heightAt(e.x, e.z) + 4) break; const s = clamp(e.size, 0.4, 12), R = e.kind === 'frag' ? 0.7 + s * 0.35 : 1 + s * 0.75; D.stamp(DK.Scorch, e.x, e.z, R, R, 0, e.kind === 'frag' ? 0.55 : 0.95, hash2(e.x * 7, e.z * 7, 3)); break; }
      case 'wreck': D.stamp(DK.Scorch, e.x, e.z, 3.4, 3.4, 0, 0.8, hash2(e.unit, 1)); D.stamp(DK.Blood, e.x + 0.8, e.z - 0.5, 1.5, 1.5, 0, 0.45, hash2(e.unit, 2)); break;
      case 'collapse': D.stamp(DK.Ejecta, e.x, e.z, 11, 11, 0, 0.55, hash2(e.structure, 3)); D.stamp(DK.Scorch, e.x, e.z, 7, 7, 0, 0.35, hash2(e.structure, 4)); break;
      case 'downed': case 'death': { const u = this.sim.unit(e.unit); if (u && (u.layer === 1 || u.kind !== 'soldier')) break; const R = e.t === 'death' ? 0.62 : 0.4; D.stamp(DK.Blood, e.x, e.z, R, R, 0, e.t === 'death' ? 0.8 : 0.55, hash2(e.unit, 5)); break; }
    }
  }
  /** Palet/teker ve ayak izleri. st: [track, x, z, yan] */
  private trails(ctx: FrameCtx): void {
    const T = this.sim.terrain, D = this.decals, foot = LQ[this.quality] >= 2, snow = env.uSnow.value, wet = env.uWet.value;
    for (const u of ctx.sim.units as readonly Unit[]) {
      if (!u.alive || u.layer === 1 || u.kind === 'drone' || (u.kind === 'soldier' && !foot)) continue; let st = this.last.get(u.id); if (!st) { st = new Float32Array(4); st[0] = u.track; st[1] = u.x; st[2] = u.z; this.last.set(u.id, st); continue; }
      const dx = u.x - st[1], dz = u.z - st[2], d2 = dx * dx + dz * dz;
      if (u.kind === 'vehicle') {
        const v = VEHICLE[u.type as keyof typeof VEHICLE], step = v && !v.tracked ? 0.9 : 0.75; if (d2 < step * step) continue; const d = Math.sqrt(d2); st[0] += d; const jump = d > 4; const mx = (u.x + st[1]) / 2, mz = (u.z + st[2]) / 2; st[1] = u.x; st[2] = u.z; if (jump || !(ctx.reveal || ctx.sim.visible(ctx.viewer, u))) continue;
        const s = T.surfaceAt(mx, mz); if (s === Surface.Water || s === Surface.Floor) continue; const k = (s === Surface.Road ? 0.24 : s === Surface.Concrete ? 0.2 : s === Surface.Mud || s === Surface.Field ? 1 : s === Surface.Grass ? 0.62 : s === Surface.Rubble ? 0.35 : 0.8) + snow * 0.3 + wet * 0.15;
        const tr = v?.tracked ?? true, w = v?.wid ?? 2.4, hw = tr ? Math.min(0.32, w * 0.11) : 0.17, off = w / 2 - hw - 0.05, yaw = Math.atan2(dz, dx), c = Math.cos(yaw), n = Math.sin(yaw), hl = d / 2 + 0.14;
        for (let i = -1; i <= 1; i += 2) D.stamp(tr ? DK.Track : DK.Wheel, mx - n * off * i, mz + c * off * i, hl, hw, yaw, Math.min(1, k), st[0] % 64);
      } else {
        if (d2 < 0.6) continue; st[1] = u.x; st[2] = u.z; if (d2 > 9 || u.garrison >= 0 || u.speed < 0.2) continue; const s = T.surfaceAt(u.x, u.z); const k = Math.max(snow * 0.42, s === Surface.Mud ? 0.36 : s === Surface.Sand ? 0.3 : s === Surface.Field ? 0.22 : (s === Surface.Grass || s === Surface.Dirt) && wet > 0.4 ? 0.2 : 0); if (k < 0.12 || !(ctx.reveal || ctx.sim.visible(ctx.viewer, u))) continue;
        st[3] = st[3] ? 0 : 1; const o = st[3] ? 0.12 : -0.12, c = Math.cos(u.yaw), n = Math.sin(u.yaw); D.stamp(DK.Foot, u.x - n * o, u.z + c * o, 0.24, 0.14, u.yaw, k, u.seed);
      }
    }
  }
  update(ctx: FrameCtx): void {
    const dt = ctx.dt; this.maps.tick(ctx.simDt || dt); this.trails(ctx); this.decals.tick(ctx.simDt);
    if ((this.slow -= dt) < 0) { this.slow = 0.4; this.maps.structures(); if (this.last.size > 400) for (const id of this.last.keys()) { const u = ctx.sim.unit(id); if (!u || !u.alive) this.last.delete(id); } }
    const ug = env.uUnderground.value, top = ug < 0.995; this.cull(ctx.camera);
    for (let i = 0; i < 3; i++) { this.meshes[i].visible = top && this.meshes[i].count > 0; this.topo[i].visible = ug > 0.003 && this.meshes[i].count > 0; this.topo[i].count = this.meshes[i].count; }
    if (this.water) this.water.visible = ug < 0.5; const w = this.edge.wall.material as THREE.Material; w.depthWrite = ug < 0.5; w.depthTest = ug < 0.5; this.edge.wall.renderOrder = ug < 0.5 ? -3 : -12;
    this.grass?.update(ctx.focus.x, ctx.focus.z, ug < 0.5);
  }
  private cull(cam: THREE.PerspectiveCamera): void {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, (cam as any).reversedDepth === true); const n = this.nc, s = this.sp, hy = (this.maps.minH + this.maps.maxH) / 2, r = Math.hypot(CH / 2, CH / 2, (this.maps.maxH - this.maps.minH) / 2 + 1.6) + 9; let ch = this.dirtyChunks;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { s.center.set(i * CH + CH / 2, hy, j * CH + CH / 2); s.radius = r; const v = this.fr.intersectsSphere(s) ? 1 : 0, k = j * n + i; if (this.vis[k] !== v) { this.vis[k] = v; ch = true; } }
    if (!ch) return; this.dirtyChunks = false; const c = [0, 0, 0]; for (let k = 0; k < n * n; k++) if (this.vis[k]) { const l = this.lod[k], a = this.meshes[l].instanceMatrix.array as Float32Array, o = c[l]++ * 16; a[o + 12] = (k % n) * CH; a[o + 14] = ((k / n) | 0) * CH; }
    for (let l = 0; l < 3; l++) { this.meshes[l].count = c[l]; this.meshes[l].instanceMatrix.needsUpdate = true; }
  }
  dispose(): void {
    for (const m of [...this.meshes, ...this.topo]) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } for (const m of this.mats) m?.dispose(); this.depth?.dispose(); this.topoMat?.dispose(); this.grass?.dispose();
    for (const m of [this.water, this.edge?.wall, this.edge?.frame, this.edge?.ground]) if (m) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.maps?.dispose(); this.bake?.dispose(); this.decals?.dispose(); this.meshes.length = this.topo.length = 0; this.last.clear(); this.N = 0;
  }
}
