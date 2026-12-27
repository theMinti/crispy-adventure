// Karakterler: oyuncu + bütün zombiler ve cesetler. GPU skinning kemik dokusuyla; kalabalık parça gruplarına bölünüp örneklenir (crowd.ts).
import * as THREE from 'three';
import type { SimEvent, SimView, Zombie } from '../../core/types';
import { angDiff, clamp, lerp, lerpAngle } from '../../core/math';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { type Bones, BASE, TEX_W, blobMaterial, bodyMaterial, depthMaterial } from './material';
import { Crowd, split } from './crowd';
import { buildDressed, buildHorde, wornKey } from './outfit';
import { SNAP, blendFrom, save } from './pose';
import { DEAD_SETTLE, Z, evalZombie, zStride, zStyle, type ZStyle } from './poseZombie';
import { ROW, dressRow, playerShape, setGore, useShape, writeBones, writeRoot, zombieRow, zombieShape, type Shape } from './people';
import { PlayerActor } from './actor';
import { loadWeapons } from './held'; import { Lean } from './motion';
export { Portrait } from './portrait';

const LIVE = 320, CORPSE = 640, SO = BASE * 4 + 5;
interface Rec { id: number; z: Zombie; row: Float32Array; wear: Uint8Array; st: ZStyle; shape: Shape; bits: number; gore: number; burn: number; crow: number /*ceset satırı ya da -1*/; settled: boolean; posed: boolean; snap: Float32Array; last: Float32Array; bl: number; blT: number; state: string; act: string; actSeed: number; t: number; off: number; ph: number; v: number; mv: number; x: number; z_: number; yaw: number; hitT: number; hit: number; scream: number; y: number; stamp: number; acc: number; seen: number; food: number; hx: number; hz: number; mdx: number; mdz: number; lean: Lean }
const NONE = new Uint8Array(0);
let active: Characters | null = null;
/** Oyuncunun silah namlusunun dünya konumu; silah yoksa false */
export function muzzleWorld(out: THREE.Vector3): boolean { return active?.muzzle(out) ?? false; }
const boneTex = (rows: number, data = new Float32Array(rows * ROW)): THREE.DataTexture => { const t = new THREE.DataTexture(data as Float32Array<ArrayBuffer>, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };

export class Characters implements RenderModule {
  private scene!: THREE.Scene; private liveA = new Float32Array(LIVE * ROW); /* sıra ile kullanılan üç doku: ekran kartının hâlâ okuduğu dokuya yazılmaz */ private ring = [32, 96, LIVE].map(n => [0, 1, 2].map(() => boneTex(n, this.liveA.subarray(0, n * ROW)))); private liveU: THREE.IUniform<THREE.Texture> = { value: this.ring[0][0] }; private deadT = boneTex(CORPSE); private dirty = new Uint8Array(CORPSE); private free: number[] = []; private owner: (Rec | null)[] = [];
  private live!: Crowd; private dead!: Crowd; private body!: THREE.Mesh; private blob!: THREE.Mesh; private aP!: THREE.InstancedBufferAttribute; private aS!: THREE.InstancedBufferAttribute;
  private recs = new Map<number, Rec>(); private pool: Rec[] = []; private player = new PlayerActor(); private pkey = ''; private pbase = ''; private pshape: Shape = playerShape({ male: true, skin: 0, hair: 0, hairCol: 0, beard: 0, build: 0 }); private prow = new Float32Array(ROW); private frame = 0; private lod = 1; private nb = 0; private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = [];
  /** Ölçüm: son karedeki poz süresi (ms), canlı ve ceset sayısı */ readonly stats = { ms: 0, live: 0, dead: 0, posed: 0 };

  async init(scene: THREE.Scene, _sim: SimView): Promise<void> {
    this.scene = scene; active = this; await loadWeapons(); const horde = buildHorde(), parts = split(horde), rim = { value: 1 };
    const crowd = (t: Bones, n: number): Crowd => { const m = bodyMaterial(t, rim), d = depthMaterial(t); this.mats.push(m, d); return new Crowd(scene, horde, parts, n, m, d); };
    this.live = crowd(this.liveU, LIVE); this.dead = crowd(this.deadT, CORPSE); const bm = bodyMaterial(this.prow, rim), bd = depthMaterial(this.prow); this.mats.push(bm, bd); this.body = new THREE.Mesh(new THREE.BufferGeometry(), bm); this.body.customDepthMaterial = bd; this.body.castShadow = this.body.receiveShadow = true; this.body.frustumCulled = false; this.body.visible = false; scene.add(this.body); scene.add(this.player.root);
    const q = new THREE.InstancedBufferGeometry(), pl = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2); q.index = pl.index; q.setAttribute('position', pl.attributes.position); this.aP = new THREE.InstancedBufferAttribute(new Float32Array((LIVE + CORPSE) * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; this.aS = new THREE.InstancedBufferAttribute(new Float32Array((LIVE + CORPSE) * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; q.setAttribute('aP', this.aP); q.setAttribute('aS', this.aS); q.instanceCount = 0; this.geos.push(q); this.blob = new THREE.Mesh(q, blobMaterial({ uVis: env.uVis, uVisRect: env.uVisRect })); this.mats.push(this.blob.material as THREE.Material); this.blob.frustumCulled = false; this.blob.renderOrder = 2; scene.add(this.blob);
    for (let i = CORPSE - 1; i >= 0; i--) this.free.push(i); this.deadT.onUpdate = () => { this.dirty.fill(0); this.deadT.clearUpdateRanges(); };
  }
  muzzle(out: THREE.Vector3): boolean { return this.player.muzzle(out); }
  setQuality(q: Quality): void { this.lod = q === 'low' ? 2 : q === 'medium' ? 1.4 : 1; if (this.dead) { this.dead.shadow = q === 'high' || q === 'ultra'; } }
  onEvent(e: SimEvent, ctx: FrameCtx): void { if (e.t === 'shot') { if (Math.hypot(e.x - ctx.plx, e.z - ctx.plz) < 2) this.player.shot = 0; } else if (e.t === 'zsound' && e.k === 'scream') { const r = this.recs.get(e.id); if (r) r.scream = 0; } }
  private pushBlob(x: number, z: number, yaw: number, k: number, rx: number, rz: number, y: number): void { const i = this.nb++, a = this.aP.array as Float32Array, s = this.aS.array as Float32Array; if (i >= LIVE + CORPSE) { this.nb--; return; } a[i * 4] = x; a[i * 4 + 1] = z; a[i * 4 + 2] = yaw; a[i * 4 + 3] = k; s[i * 3] = rx; s[i * 3 + 1] = rz; s[i * 3 + 2] = y; }
  update(ctx: FrameCtx): void {
    const t0 = performance.now(); this.frame++; this.nb = 0; const dt = Math.max(0, ctx.simDt), p = ctx.sim.player, L = this.liveA;
    // --- oyuncu ---
    let key = wornKey(p.look, p.worn); if (key !== this.pbase || this.frame % 20 === 0) { this.pbase = key; for (const w of p.wounds) if (w.bandage > 0) key += w.part; if (key !== this.pkey) { this.pkey = key; const o = this.body.geometry, g = buildDressed(p.look, p.worn, 1, p.wounds.filter(w => w.bandage > 0).map(w => w.part)); g.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k in g.attributes) ig.setAttribute(k, g.attributes[k]); ig.instanceCount = 1; this.body.geometry = ig; o.dispose(); this.body.visible = true; this.pshape = playerShape(p.look); } }
    const yaw = lerpAngle(p.pyaw, p.yaw, ctx.alpha); this.player.update(p, this.pshape, this.prow, ctx.plx, ctx.plz, yaw, dt, ctx.alpha, ctx.sim.world); const bt = ctx.time * 0.31, blink = p.dead || p.act === 'sleep' ? 0 : bt - Math.floor(bt) < 0.035 ? 0 : p.pain > 50 ? 0.7 : 1;
    dressRow(this.prow, p.look, p.worn, this.pshape, { wounds: p.wounds, hp: p.hp, blink }); writeRoot(this.prow, ctx.plx, this.player.y, ctx.plz, this.player.yaw, 1); if (!this.player.lie) this.pushBlob(ctx.plx, ctx.plz, this.player.yaw, 0.62, 0.36, 0.34, Math.max(0, this.player.y)); else this.pushBlob(ctx.plx, ctx.plz, this.player.yaw, 0.5, 0.95, 0.36, this.player.y);
    // --- zombiler ---
    let nl = 0, nd = 0, posed = 0; const fx = ctx.focus.x, fz = ctx.focus.z, R = ctx.viewRadius + 1.5, a = ctx.alpha; this.live.begin(); this.dead.begin();
    for (const z of ctx.sim.zombies) {
      if (z.seen < 0.015) continue; const x = lerp(z.px, z.x, a), zz = lerp(z.pz, z.z, a), dx = x - fx, dz = zz - fz, d = Math.sqrt(dx * dx + dz * dz); if (d > R) continue;
      let r = this.recs.get(z.id); if (!r) { r = this.make(z, x, zz, lerpAngle(z.pyaw, z.yaw, a)); this.recs.set(z.id, r); } if (r.stamp !== this.frame - 1) { r.x = x; r.z_ = zz; r.acc = 1; } r.stamp = this.frame; r.z = z;
      const isDead = z.state === 'dead'; if (isDead && r.settled && r.crow >= 0) { if (Math.abs(z.seen - r.seen) > 0.012 || z.burn !== r.burn || z.gore !== r.gore) { r.seen = z.seen; this.goreOf(r); const o = r.crow * ROW, dD = this.deadT.image.data as unknown as Float32Array; dD.set(r.row.subarray(BASE * 4, BASE * 4 + 8), o + BASE * 4); dD[o + SO] = z.seen; this.touch(r.crow); } this.dead.add(r.crow, r.wear); nd++; this.corpseBlob(r); continue; }
      this.track(r, x, zz, dt, a); const every = (d < 15 ? 1 : d < 27 ? 2 : 3) * this.lod; r.acc += dt; if (!r.posed || r.bl < 1 && d < 20 || (this.frame + r.id) % Math.round(every) === 0) { this.pose(r, dt); posed++; }
      r.seen = z.seen; writeRoot(r.row, x, r.y, zz, r.yaw, z.seen);
      if (isDead) { if (r.crow < 0) this.claim(r); if (r.crow >= 0) { if (r.t > DEAD_SETTLE && r.bl >= 1) { this.pose(r, 0); writeRoot(r.row, x, 0, zz, r.yaw, z.seen); r.settled = true; } (this.deadT.image.data as unknown as Float32Array).set(r.row, r.crow * ROW); this.touch(r.crow); this.dead.add(r.crow, r.wear); nd++; this.corpseBlob(r); continue; } }
      if (nl >= LIVE - 1) continue; const row = ++nl; L.set(r.row, row * ROW); this.live.add(row, r.wear); const low = !z.legs || z.state === 'crawl' || z.state === 'down' || z.state === 'eat'; this.pushBlob(x, zz, r.yaw, 0.55 * z.seen, low ? 0.7 : 0.34 * r.shape.scale * r.shape.gt, 0.33 * r.shape.scale * r.shape.gt, r.y);
    }
    if (nl) { const t = this.ring[nl < 32 ? 0 : nl < 96 ? 1 : 2][this.frame % 3]; t.needsUpdate = true; this.liveU.value = t; } this.live.end(); this.dead.end(); this.set(this.blob, this.aP, this.nb); this.aS.needsUpdate = true; const s = this.stats; s.live = nl; s.dead = nd; s.posed = posed; s.ms += (performance.now() - t0 - s.ms) * 0.1;
    if (this.frame % 240 === 0) this.sweep();
  }
  private set(m: THREE.Mesh, a: THREE.InstancedBufferAttribute, n: number): void { (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n; m.visible = n > 0; a.needsUpdate = true; }
  private corpseBlob(r: Rec): void { this.pushBlob(r.x, r.z_, r.yaw, 0.42 * r.seen, 0.92 * r.shape.scale, 0.42 * r.shape.scale, 0); }
  private touch(row: number): void { if (!this.dirty[row]) { this.dirty[row] = 1; this.deadT.addUpdateRange(row * ROW, ROW); } this.deadT.needsUpdate = true; }
  private claim(r: Rec): void { let i = this.free.pop(); if (i === undefined) { for (let k = 0; k < CORPSE; k++) { const o = this.owner[k]; if (o && o.stamp < this.frame - 1) { this.recs.delete(o.id); o.crow = -1; i = k; break; } } if (i === undefined) return; } r.crow = i; this.owner[i] = r; }
  /** Uzun süredir görülmeyen canlı kayıtlarını ve silinmiş cesetleri bırak */
  private sweep(): void { for (const [id, r] of this.recs) if (this.frame - r.stamp > (r.crow >= 0 ? 6000 : 600)) { this.recs.delete(id); if (r.crow >= 0) { this.owner[r.crow] = null; this.free.push(r.crow); r.crow = -1; } if (this.pool.length < 200) this.pool.push(r); } }
  private goreOf(r: Rec): void { const z = r.z; r.gore = z.gore; r.burn = z.burn; setGore(r.row, z.gore | r.bits, z.burn); }
  private make(z: Zombie, x: number, zz: number, yaw: number): Rec {
    const k = zombieShape(z), o = this.pool.pop(), dead = z.state === 'dead', r: Rec = { id: z.id, z, wear: NONE, row: o?.row ?? new Float32Array(ROW), st: zStyle(z.seed, z.kind), shape: k.shape, bits: k.bits, gore: z.gore, burn: z.burn, crow: -1, settled: false, posed: false, snap: o?.snap ?? new Float32Array(SNAP), last: o?.last ?? new Float32Array(SNAP), bl: 1, blT: 0.2, state: z.state, act: z.act, actSeed: z.actSeed, t: dead && z.actT >= 1 ? 9 : dead ? z.actT * 0.9 : (z.seed % 100) / 25, off: 0, ph: z.seed % 7 / 7, v: 0, mv: 0, x, z_: zz, yaw, hitT: z.hitT, hit: 9, scream: 9, y: 0, stamp: this.frame - 1, acc: 0, seen: z.seen, food: 0.55 + (z.seed % 10) * 0.012, hx: 0, hz: 0, mdx: 1, mdz: 0, lean: o?.lean ?? new Lean(48, 6.5, 0.045, 0.34) }; r.lean.reset();
    r.hx = Math.cos(z.hitDir - yaw); r.hz = Math.sin(z.hitDir - yaw); zombieRow(r.row, z, k); r.wear = this.live.dress(r.row); return r;
  }
  /** Hız, yürüme fazı, durum süresi */
  private track(r: Rec, x: number, zz: number, dt: number, a: number): void {
    const z = r.z, vx = dt > 0 ? (x - r.x) / dt : 0, vz = dt > 0 ? (zz - r.z_) / dt : 0, d = Math.hypot(x - r.x, zz - r.z_); r.x = x; r.z_ = zz; const e = (k: number) => 1 - Math.exp(-dt * k), v = dt > 0 && d / dt < 7 ? d / dt / r.shape.scale : 0; r.v += (v - r.v) * e(8); r.mv += ((r.v > 0.12 ? Math.min(1, r.v * 2.2) : 0) - r.mv) * e(8); r.ph += (z.legs ? d / r.shape.scale / zStride(r.v, z.kind) : d / 0.6); r.t += dt; r.hit += dt; r.scream += dt; if (z.state !== 'dead' || r.t < 0.2) r.yaw += angDiff(r.yaw, lerpAngle(z.pyaw, z.yaw, a)) * e(12);
    if (dt > 0 && d / dt < 7 && z.act !== 'climb') { if (d / dt > 0.12) { const m = Math.atan2(vz, vx) - r.yaw, k = e(11); r.mdx += (Math.cos(m) - r.mdx) * k; r.mdz += (Math.sin(m) - r.mdz) * k; } r.lean.step(vx, vz, r.yaw, 0, dt); }
    if (z.hitT !== r.hitT) { r.hitT = z.hitT; r.hit = 0; r.hx = Math.cos(z.hitDir - r.yaw); r.hz = Math.sin(z.hitDir - r.yaw); }
    if (z.state !== r.state || (z.act === 'climb') !== (r.act === 'climb')) { const low = r.state === 'down' || r.state === 'crawl' || r.state === 'eat' || !z.legs; r.snap.set(r.last); r.bl = r.posed ? 0 : 1; r.blT = z.state === 'dead' ? (low ? 0.4 : 0.1) : z.state === 'stagger' ? 0.08 : z.state === 'down' ? 0.1 : z.state === 'getup' ? 0.5 : 0.25; r.t = z.state === 'dead' && low ? 3 : 0; if (z.state === 'dead') { r.hx = Math.cos(z.hitDir - r.yaw); r.hz = Math.sin(z.hitDir - r.yaw); r.settled = false; } if (r.state === 'dead') { r.settled = false; if (r.crow >= 0) { this.owner[r.crow] = null; this.free.push(r.crow); r.crow = -1; } } r.state = z.state; }
    if (z.act !== r.act || z.actSeed !== r.actSeed) { r.act = z.act; r.actSeed = z.actSeed; } if (z.gore !== r.gore || z.burn !== r.burn) this.goreOf(r); if (r.bl < 1) r.bl = Math.min(1, r.bl + dt / r.blT);
  }
  private pose(r: Rec, _dt: number): void {
    const z = r.z; Z.state = z.state; Z.kind = z.kind; Z.st = r.st; Z.t = r.t; Z.actT = clamp(z.actT, 0, 1); Z.act = z.act === 'swing'; Z.climb = z.act === 'climb' && z.state !== 'dead'; Z.ph = r.ph; Z.v = r.v; Z.mv = r.mv; Z.time = r.t + (z.seed % 1000) * 0.37; Z.seed = z.seed; Z.hit = r.hit; Z.hx = r.hx; Z.hz = r.hz; Z.scream = r.scream; Z.legs = z.legs; Z.gore = z.gore; Z.food = r.food; Z.mdx = r.mdx; Z.mdz = r.mdz; Z.lf = r.lean.f; Z.ls = r.lean.s; Z.part = z.hitPart;
    useShape(r.shape); evalZombie(); if (r.bl < 1) blendFrom(r.snap, r.bl * r.bl * (3 - 2 * r.bl)); save(r.last); writeBones(r.row); r.y = Z.y; r.posed = true; r.acc = 0;
  }
  dispose(): void { if (active === this) active = null; this.live.dispose(); this.dead.dispose(); this.scene.remove(this.body, this.blob, this.player.root); for (const g of this.geos) g.dispose(); this.body.geometry.dispose(); for (const m of this.mats) m.dispose(); for (const r of this.ring) for (const t of r) t.dispose(); this.deadT.dispose(); this.player.dispose(); this.recs.clear(); this.pool.length = 0; }
}
