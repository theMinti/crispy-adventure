// Bitki örtüsü: ağaçlar, ekinler, kurumuş tarla, yaprak yığını, düşen yapraklar, kesim. Karede yalnız odak değişince yeniden dizilir.
import * as THREE from 'three';
import type { SimEvent, SimView, Tree } from '../../core/types';
import { hash } from '../../core/rng';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import type { PlantGeo } from './build';
import { DriftLeaves, Burst } from './flying';
import { FSTRIDE, layoutField } from './field';
import { plantDepth, plantMaterial } from './material';
import { CROPS, cropGeo, fieldGeo, litterGeo, stumpGeo } from './plants';
import { SPECIES, type Species, type TreeKind } from './species';

const CS = 32, FALL = 1.9, REST = 4.5, FADE = 1.6, STUMP_H = .34;
const KINDS = Object.keys(SPECIES) as TreeKind[]; const spec = (t: Tree): Species => SPECIES[t.kind] ?? SPECIES.bush;
/** Ay → [sonbahar 0..1, yaprak yoğunluğu 0..1] (yaprak döken türler) */
const SEASON: [number, number][] = [[1, .06], [1, .06], [.0, .3], [0, .75], [0, 1], [.02, 1], [.06, 1], [.14, 1], [.34, .96], [.6, .84], [.88, .5], [1, .16]];

/** Örnek dizisi: matris + aInst (+ aCrop). */
class Batch {
  mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; crop?: THREE.InstancedBufferAttribute; n = 0; geo: PlantGeo;
  constructor(geo: PlantGeo, mat: THREE.Material, depth: THREE.Material | null, public cap: number, crop = false) {
    this.geo = geo; this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aInst', this.inst);
    if (crop) { this.crop = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aCrop', this.crop); }
    const m = this.mesh; m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.matrixAutoUpdate = false;
    if (depth) { m.castShadow = true; m.customDepthMaterial = depth; const u = geo.userData; let s = 0, c = 0; m.onBeforeShadow = () => { s = geo.drawRange.start; c = geo.drawRange.count; geo.setDrawRange(u.lo[0], u.lo[1]); }; m.onAfterShadow = () => geo.setDrawRange(s, c); } // gölge hep sade bölümden
  }
  lod(l: 0 | 1): void { const u = this.geo.userData; this.geo.setDrawRange(...(l ? u.lo : u.hi)); }
  /** düzgün ölçekli, y ekseninde dönük örnek */
  put(x: number, y: number, z: number, rot: number, s: number, sy: number, a: number, b: number, c: number, d: number): number {
    const i = this.n++, M = this.mesh.instanceMatrix.array as Float32Array, o = i * 16, co = Math.cos(rot) * s, si = Math.sin(rot) * s; M[o] = co; M[o + 1] = 0; M[o + 2] = -si; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = sy; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = si; M[o + 9] = 0; M[o + 10] = co; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
    const I = this.inst.array as Float32Array; I[i * 4] = a; I[i * 4 + 1] = b; I[i * 4 + 2] = c; I[i * 4 + 3] = d; return i;
  }
  touch(i: number): void { this.mesh.instanceMatrix.addUpdateRange(i * 16, 16); this.inst.addUpdateRange(i * 4, 4); this.mesh.instanceMatrix.needsUpdate = this.inst.needsUpdate = true; }
  begin(): void { this.n = 0; }
  end(): void { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, this.n * 4); m.instanceMatrix.needsUpdate = this.inst.needsUpdate = true; if (this.crop) this.crop.needsUpdate = true; }
  dispose(): void { this.geo.dispose(); this.mesh.dispose(); }
}
interface Anim { i: number; t0: number; yaw: number; fell: boolean; thud: boolean }

export class Foliage implements RenderModule {
  private root = new THREE.Group(); private sim!: SimView; private kinds = {} as Record<TreeKind, Batch[]>; private litter!: Batch; private stumps!: Batch; private field!: [Batch, Batch]; private crops!: Batch; private drift!: DriftLeaves; private burst!: Burst; private mats: THREE.Material[] = [];
  private chunks: number[][] = []; private cn = 0; private fieldChunks: [number[], number[]][] = []; private slotB: (Batch | null)[] = []; private slotI = new Int32Array(0); private state = new Uint8Array(0) /*0 ayakta, 1 devriliyor, 2 kütük*/;
  private fx = 1e9; private fz = 0; private fr = 0; private month = -1; private rev = -1; private treeN = 0; private lodNow: 0 | 1 = 0; private q: Quality = 'high'; private anims: Anim[] = []; private lastYaw = new Map<number, number>(); private cropSig = -1; private dirty = true;
  private cam = new THREE.Vector3(1e9, 0, 0); private fr3 = new THREE.Frustum(); private sph = new THREE.Sphere(); private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private Q2 = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private A = new THREE.Vector3(); private Y = new THREE.Vector3(0, 1, 0);

  init(scene: THREE.Scene, sim: SimView): void {
    this.sim = sim; const w = sim.world, tree = plantMaterial('tree'), dTree = plantDepth('tree'), low = plantMaterial('low'), dLow = plantDepth('low'), cropM = plantMaterial('crop'), dCrop = plantDepth('crop'), lit = plantMaterial('litter'); this.mats = [tree, dTree, low, dLow, cropM, dCrop, lit];
    const count = {} as Record<string, number>; for (const t of w.trees) { const k = SPECIES[t.kind] ? t.kind : 'bush', s = k + this.variant(t); count[s] = (count[s] ?? 0) + 1; }
    for (const k of KINDS) this.kinds[k] = Array.from({ length: SPECIES[k].variants }, (_, v) => new Batch(SPECIES[k].make(v), tree, dTree, (count[k + v] ?? 0) + 8)); // +8: oyunda eklenen fidan payı
    this.cn = Math.ceil(w.N / CS); this.fieldChunks = layoutField(w, CS, this.cn).chunks; const fc = (t: 0 | 1) => Math.max(1, this.fieldChunks.reduce((s, c) => s + c[t].length / FSTRIDE, 0));
    this.field = [new Batch(fieldGeo(0), low, dLow, fc(0)), new Batch(fieldGeo(1), low, dLow, fc(1))]; this.litter = new Batch(litterGeo(), lit, null, w.trees.length + 8); this.stumps = new Batch(stumpGeo(), tree, dTree, 512); this.crops = new Batch(cropGeo(), cropM, dCrop, 512, true); this.litter.mesh.renderOrder = -1;
    this.drift = new DriftLeaves(720); this.burst = new Burst(); this.root.name = 'foliage'; for (const b of this.all()) this.root.add(b.mesh); this.root.add(this.drift.mesh, this.burst.mesh); scene.add(this.root); this.index(true);
  }
  private *all(): Generator<Batch> { for (const k of KINDS) yield* this.kinds[k]; yield* this.field; yield this.litter; yield this.stumps; yield this.crops; }
  private variant(t: Tree): number { return Math.floor(hash(t.seed, 3) * .9999 * spec(t).variants); }
  private index(first = false): void {
    const T = this.sim.world.trees, st = new Uint8Array(T.length); this.chunks = Array.from({ length: this.cn * this.cn }, () => []); this.slotB = new Array(T.length).fill(null); this.slotI = new Int32Array(T.length); const now = this.sim.time.t;
    T.forEach((t, i) => { const c = (v: number) => Math.max(0, Math.min(this.cn - 1, Math.floor(v / CS))); this.chunks[c(t.z) * this.cn + c(t.x)].push(i); st[i] = i < this.state.length && !first ? this.state[i] : t.felled === undefined ? 0 : now - t.felled > FALL + REST ? 2 : 0; }); this.state = st; this.treeN = T.length; this.dirty = true;
  }

  onEvent(e: SimEvent, ctx: FrameCtx): void {
    if (e.t !== 'chop') return; const t = this.sim.world.trees[e.tree]; if (!t || !(e.tree in this.state)) return; this.lastYaw.set(e.tree, e.yaw); const s = spec(t), hue = this.hue(t);
    // yonga: baltanın geldiği yana (yaw'ın tersine) sıçrar
    if (t.kind !== 'bush') this.burst.emit(e.fell ? 18 : 9, 0, t.x - Math.cos(e.yaw) * s.trunk * t.s, .75, t.z - Math.sin(e.yaw) * s.trunk * t.s, .1, e.yaw + Math.PI, 1.9, 2.4, 2.4, .13, -11, .5);
    if (t.kind !== 'dead' && this.leafy(t) > .1) this.burst.emit(e.fell ? 26 : 7, 1, t.x, s.crownY * t.s, t.z, s.crown * t.s * .8, 0, 6.28, .5, .2, .15, s.leafId, hue);
    if (e.fell) this.fell(e.tree, e.yaw, ctx.time); else if (this.state[e.tree] === 0) { const a = this.anims.find(a => a.i === e.tree); if (a) { a.t0 = ctx.time; a.yaw = e.yaw; } else this.anims.push({ i: e.tree, t0: ctx.time, yaw: e.yaw, fell: false, thud: false }); }
  }
  private fell(i: number, yaw: number, t0: number): void { if (this.state[i]) return; this.state[i] = 1; this.anims = this.anims.filter(a => a.i !== i); this.anims.push({ i, t0, yaw, fell: true, thud: false }); this.dirty = true; }

  private leafy(t: Tree): number { const s = spec(t), r = hash(t.seed, 11); if (s.evergreen) return .88 + .12 * r; const m = this.sim.time.month, a = SEASON[m] ?? SEASON[9], b = SEASON[(m + 1) % 12], k = Math.min(1, this.sim.time.date / 30), d = a[1] + (b[1] - a[1]) * k; return Math.max(.03, Math.min(1, d + (r - .55) * .38 * (d < .98 ? 1 : 0))); }
  private hue(t: Tree): number { const s = spec(t), r = hash(t.seed, 12); if (s.evergreen) return .22 + .25 * r; const m = this.sim.time.month, a = SEASON[m] ?? SEASON[9], b = SEASON[(m + 1) % 12], k = Math.min(1, this.sim.time.date / 30); return Math.max(.1, Math.min(.95, .12 + (a[0] + ((b[0] < a[0] ? a[0] : b[0]) - a[0]) * k) * .62 + (r - .5) * .5)); }

  update(ctx: FrameCtx): void {
    const sim = this.sim = ctx.sim, w = sim.world; if (w.trees.length !== this.treeN) this.index();
    if (sim.rev.trees !== this.rev) { this.rev = sim.rev.trees; for (let i = 0; i < w.trees.length; i++) { const f = w.trees[i].felled; if (f !== undefined && this.state[i] === 0) { if (ctx.time - f < FALL) this.fell(i, this.lastYaw.get(i) ?? Math.atan2(w.trees[i].z - ctx.plz, w.trees[i].x - ctx.plx), f); else { this.state[i] = 2; this.dirty = true; } } else if (f === undefined && this.state[i] === 2) { this.state[i] = 0; this.dirty = true; } } }
    const month = sim.time.month * 4 + (sim.time.date >> 3); if (month !== this.month) { this.month = month; this.dirty = true; }
    const lod = this.q === 'low' || ctx.camera.position.distanceTo(ctx.focus) > (this.q === 'medium' ? 46 : 62) ? 1 : 0; if (lod !== this.lodNow) { this.lodNow = lod; for (const b of this.all()) b.lod(lod); }
    if (this.dirty || Math.hypot(ctx.focus.x - this.fx, ctx.focus.z - this.fz) > 4 || Math.abs(ctx.viewRadius - this.fr) > 3 || this.P.copy(ctx.camera.position).sub(ctx.focus).distanceToSquared(this.cam) > 6) this.fill(ctx);
    let sig = sim.crops.length; for (const c of sim.crops) sig = (sig * 31 + c.x * 7 + c.z * 13 + Math.round(c.grow * 100) + Math.round(c.water * 40) * 3 + Math.round(c.health * 20) * 5 + c.kind.length) % 1e9; if (sig !== this.cropSig) { this.cropSig = sig; this.fillCrops(); }
    this.animate(ctx); this.burst.update(); this.drift.uFocus.value.set(ctx.focus.x, ctx.focus.z, Math.min(70, ctx.viewRadius * 2), 0);
  }
  /** Bitki ya da gölgesi görüş hacminde mi (yeniden dizmeler arası hareket için 5 m pay) */
  private seen(x: number, z: number, h: number, r: number): boolean { const s = this.sph, d = env.uSunDir.value, k = h * .5 / Math.max(.3, d.y); s.radius = Math.max(h * .5, r) + 5; s.center.set(x, h * .5, z); if (this.fr3.intersectsSphere(s)) return true; s.center.set(x - d.x * k, 0, z - d.z * k); s.radius += k * .5; return this.fr3.intersectsSphere(s); }
  private fill(ctx: FrameCtx): void {
    ctx.camera.updateMatrixWorld(); this.fr3.setFromProjectionMatrix(this.M.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse)); this.cam.copy(ctx.camera.position).sub(ctx.focus);
    const w = this.sim.world, fx = this.fx = ctx.focus.x, fz = this.fz = ctx.focus.z; this.fr = ctx.viewRadius; const R = ctx.viewRadius + 12; this.dirty = false;
    for (const b of this.all()) if (b !== this.crops) b.begin(); this.slotB.fill(null); const c0 = (v: number) => Math.max(0, Math.min(this.cn - 1, Math.floor(v / CS))), src: number[] = [], cap = this.stumps.cap;
    for (let cz = c0(fz - R); cz <= c0(fz + R); cz++) for (let cx = c0(fx - R); cx <= c0(fx + R); cx++) {
      const ch = cz * this.cn + cx;
      for (const i of this.chunks[ch]) { const t = w.trees[i], dx = t.x - fx, dz = t.z - fz; if (dx * dx + dz * dz > R * R) continue; const s = spec(t); if (!this.seen(t.x, t.z, s.h * t.s, s.crown * t.s)) continue; const hue = this.hue(t), dens = this.leafy(t), seed = hash(t.seed, 1);
        if (this.state[i] > 0 && t.kind !== 'bush' && this.stumps.n < cap) this.stumps.put(t.x, 0, t.z, t.rot, s.trunk * t.s, STUMP_H * t.s, seed, .5, 1, 0);
        if (this.state[i] < 2) { const L = this.kinds[t.kind] ?? this.kinds.bush, b = L[this.variant(t)]; if (b.n < b.cap) { this.slotB[i] = b; this.slotI[i] = b.put(t.x, 0, t.z, t.rot, t.s, t.s, seed, hue, dens, 0); } }
        if (s.litter && this.litter.n < this.litter.cap) { const r = s.crown * t.s * s.litter * 1.15; this.litter.put(t.x + (seed - .5) * .8, seed * .012, t.z + (hash(t.seed, 2) - .5) * .8, t.rot, r, 1, seed, s.needles ? .8 + seed * .15 : Math.min(1, hue + .2), s.needles ? 1 : 0, s.needles ? 1 : s.leafId); if (!s.evergreen && dens > .12) src.push(i); } }
      const F = this.fieldChunks[ch]; for (const ty of [0, 1] as const) { const a = F[ty], b = this.field[ty], step = this.q === 'low' ? 2 : 1; for (let k = 0; k < a.length; k += FSTRIDE * step) { const dx = a[k] - fx, dz = a[k + 1] - fz; if (dx * dx + dz * dz > R * R || !this.seen(a[k], a[k + 1], 1.5, .5)) continue; b.put(a[k], 0, a[k + 1], a[k + 2], a[k + 3], a[k + 3], a[k + 4], .25 + a[k + 4] * .5, a[k + 5], 0); } }
    }
    for (const b of this.all()) if (b !== this.crops) b.end();
    // düşen yapraklar: %65'i görünen ağaçlardan, kalanı yerde savrulur
    const max = { low: 90, medium: 220, high: 420, ultra: 720 }[this.q], o = this.drift.org.array as Float32Array, q = this.drift.ins.array as Float32Array, pal = src.length ? src : null; let n = 0;
    for (let k = 0; k < max; k++) { const j = k * 4; if (pal && k % 20 < 13) { const t = w.trees[pal[Math.floor(hash(k, 7) * pal.length)]], s = spec(t); o[j] = t.x; o[j + 1] = t.z; o[j + 2] = s.h * t.s * .92; o[j + 3] = s.crown * t.s * .85; q[j + 1] = this.hue(t) + .15; q[j + 3] = s.leafId; } else { if (!pal && k % 3) continue; o[j] = o[j + 1] = 0; o[j + 2] = -1; o[j + 3] = 0; q[j + 1] = .6 + .4 * hash(k, 9); q[j + 3] = 2 + k % 2; } if (n !== k) for (let e = 0; e < 4; e++) { o[n * 4 + e] = o[j + e]; q[n * 4 + e] = q[j + e]; } q[n * 4] = hash(k, 3); q[n * 4 + 2] = 1; n++; }
    this.drift.commit(n);
  }
  private fillCrops(): void {
    const b = this.crops; b.begin(); for (const c of this.sim.crops) { if (b.n >= b.cap) break; const x = Math.floor(c.x) + .5, z = Math.floor(c.z) + .5, h = hash(x * 2, z * 2), i = b.put(x, 0, z, Math.floor(h * 4) * Math.PI / 2 + (h - .5) * .2, 1, 1, h, .15 + .25 * h + .3 * (1 - Math.min(1, c.health)), 1, 0), k = CROPS.indexOf(c.kind as any); (b.crop!.array as Float32Array).set([k < 0 ? 1 : k, c.grow, c.water, c.health], i * 4); } b.end();
  }
  /** Kesim sarsıntısı ve devrilme: yalnız ilgili örneklerin matrisi yazılır. */
  private animate(ctx: FrameCtx): void {
    for (let n = this.anims.length - 1; n >= 0; n--) { const a = this.anims[n], t = this.sim.world.trees[a.i], b = this.slotB[a.i], dt = ctx.time - a.t0; let ang = 0, shiver = 0, end = false, py = 0;
      if (!a.fell) { ang = .02 * Math.exp(-dt * 4.5) * Math.sin(dt * 26); shiver = Math.exp(-dt * 3); end = dt > 1.4; if (end) ang = shiver = 0; }
      else { py = STUMP_H * .8; const p = Math.min(1, dt / FALL), hit = dt - FALL, rest = 1.5; ang = hit < 0 ? rest * (.04 * Math.min(1, dt * 3) + .96 * Math.pow(p, 3.1)) : rest - .09 * Math.abs(Math.sin(hit * 6)) * Math.exp(-hit * 3.2); shiver = hit < 0 ? .15 + p * .8 : 1.6 * Math.exp(-hit * 2.2);
        if (hit >= 0 && !a.thud) { a.thud = true; const s = spec(t), L = s.crownY * t.s; if (hit < .5 && t.kind !== 'dead') this.burst.emit(46, 1, t.x + Math.cos(a.yaw) * L, .9, t.z + Math.sin(a.yaw) * L, s.crown * t.s, 0, 6.28, 2.2, 1.6, .16, s.leafId, this.hue(t)); }
        if (hit > REST) shiver = -Math.min(1, (hit - REST) / FADE); if (hit > REST + FADE) { this.state[a.i] = 2; this.dirty = true; end = true; } }
      if (b && t) { this.A.set(Math.sin(a.yaw), 0, -Math.cos(a.yaw)); this.Q.setFromAxisAngle(this.A, ang).multiply(this.Q2.setFromAxisAngle(this.Y, t.rot)); this.S.setScalar(t.s); this.P.set(t.x, 0, t.z); if (py) { const s = Math.sin(ang), c = Math.cos(ang); this.P.x -= Math.cos(a.yaw) * s * py; this.P.z -= Math.sin(a.yaw) * s * py; this.P.y = py - c * py; } this.M.compose(this.P, this.Q, this.S); const i = this.slotI[a.i]; this.M.toArray(b.mesh.instanceMatrix.array as Float32Array, i * 16); (b.inst.array as Float32Array)[i * 4 + 3] = shiver; b.touch(i); }
      if (end) this.anims.splice(n, 1); }
  }
  setQuality(q: Quality): void { this.q = q; this.dirty = true; }
  dispose(): void { for (const b of this.all()) b.dispose(); this.drift.dispose(); this.burst.dispose(); for (const m of this.mats) m.dispose(); this.root.removeFromParent(); }
}
