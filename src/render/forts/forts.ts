// FortsRenderer: tüm tahkimat tek BatchedMesh'te (1 ana + 1 gölge çağrısı) + karıştırıcı halkaları (1 çağrı).
import * as THREE from 'three';
import type { FactionId, FortType, MapData, SimEvent, SimView, Structure, TerrainView } from '../../core/types';
import { FACTION, FORT } from '../../core/defs';
import { FOOTPRINT, FORTS, toWorld } from '../../core/layout';
import { angDiff, clamp, lerpAngle, turnTo } from '../../core/rng';
import type { FrameCtx, RenderModule } from '../shared/env';
import { fortMaterial, fortUniforms, haloMaterial, TEXELS } from './fortmat';
import { fortModel } from './models';

interface Rec { s: Structure; inst: number; stamp: number; fac: FactionId; dirty: boolean; vis: boolean; done: boolean; goneAt: number; maxCharge: number; gun: number; kick: number; y: number; rad: number; built: number; dmg: number; col: number; charge: number }
const MAX_HALO = 24;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3();

export class FortsRenderer implements RenderModule {
  private root = new THREE.Group(); private mesh!: THREE.BatchedMesh; private halo!: THREE.InstancedMesh; private haloTint!: THREE.InstancedBufferAttribute;
  private data!: Float32Array; private tex!: THREE.DataTexture; private cap = 384; private verts = 0; private geo = new Map<string, number>(); private recs = new Map<number, Rec>();
  private stamp = 0; private texDirty = true; private terrain!: TerrainView; private accents = {} as Record<FactionId, THREE.Color>; private depth!: THREE.Material;

  init(scene: THREE.Scene, _map: MapData, sim: SimView): void {
    this.terrain = sim.terrain; for (const f of ['west', 'east', 'rebel'] as FactionId[]) this.accents[f] = new THREE.Color(FACTION[f].color);
    const facs = new Set<FactionId>(sim.players.map(p => p.faction)), need: [FortType, FactionId][] = []; let nv = 0;
    for (const s of sim.structures) if (!s.isBuilding) facs.add(s.faction ?? 'west'); if (!facs.size) facs.add('west');
    for (const f of facs) for (const t of FORTS) if (FORT[t].factions.includes(f)) { need.push([t, f]); nv += fortModel(t, f).attributes.position.count; }
    const { mat, depth } = fortMaterial(); this.depth = depth; this.verts = Math.max(3000, nv);
    this.mesh = new THREE.BatchedMesh(this.cap, this.verts, 0, mat); this.mesh.sortObjects = false; this.mesh.perObjectFrustumCulled = true; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = depth; this.mesh.name = 'forts';
    for (const [t, f] of need) this.geoId(t, f); this.makeTex();
    this.halo = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), haloMaterial(), MAX_HALO); const hg = this.halo.geometry; // iç köşe sayısı yeterli: halka parça shader'ında
    this.haloTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HALO * 4), 4); hg.setAttribute('aTint', this.haloTint); this.halo.frustumCulled = false; this.halo.count = 0; this.halo.renderOrder = 5; this.halo.name = 'jammer-halo';
    this.root.add(this.mesh, this.halo); this.root.name = 'FortsRenderer'; scene.add(this.root);
  }
  private makeTex(): void {
    const old = this.data; this.tex?.dispose(); this.data = new Float32Array(this.cap * TEXELS * 4); if (old) this.data.set(old);
    this.tex = new THREE.DataTexture(this.data, TEXELS, this.cap, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true; fortUniforms.uFort.value = this.tex;
  }
  private geoId(t: FortType, f: FactionId): number {
    const k = `${t}|${f}`; let id = this.geo.get(k); if (id !== undefined) return id; const g = fortModel(t, f), n = g.attributes.position.count;
    if (this.mesh.unusedVertexCount < n) this.mesh.setGeometrySize(this.verts = this.verts + n + 4000, 0);
    id = this.mesh.addGeometry(g); this.geo.set(k, id); return id;
  }
  private create(s: Structure): Rec {
    const t = (FOOTPRINT[s.type] && !s.isBuilding ? s.type : 'sandbag') as FortType, f = s.faction ?? 'west', gid = this.geoId(t, f);
    if (this.mesh.instanceCount >= this.cap) { this.cap *= 2; this.mesh.setInstanceCount(this.cap); this.makeTex(); }
    const inst = this.mesh.addInstance(gid), r: Rec = { s, inst, stamp: 0, fac: f, dirty: true, vis: true, done: false, goneAt: 0, maxCharge: 0, gun: 0, kick: 0, y: 0, rad: Math.hypot(s.w, s.d) / 2 + 1.5, built: -1, dmg: -1, col: -1, charge: -1 };
    this.data.fill(0, inst * TEXELS * 4, (inst + 1) * TEXELS * 4); this.recs.set(s.id, r); return r;
  }
  private seat(r: Rec): void { // merkez + 3×3 göreli yükseklik
    const s = r.s, T = this.terrain, o = r.inst * TEXELS * 4, D = this.data, hw = s.w / 2, hd = s.d / 2, big = s.type === 'hq' || s.type === 'bunker'; r.dirty = false;
    const y = r.y = T.heightAt(s.x, s.z); _q.setFromAxisAngle(_up, -s.yaw); this.mesh.setMatrixAt(r.inst, _m.compose(_p.set(s.x, y, s.z), _q, _one));
    for (let j = 0, k = 0; j < 3; j++) for (let i = 0; i < 3; i++) { if (i === 1 && j === 1) continue; const w = toWorld(s.x, s.z, s.yaw, (i - 1) * hw, (j - 1) * hd); D[o + 4 + k++] = clamp(T.heightAt(w.x, w.z) - y, big ? -0.6 : -1.5, big ? 0.6 : 1.5); }
    D[o + 3] = s.seed; const a = this.accents[r.fac]; D[o + 12] = a.r; D[o + 13] = a.g; D[o + 14] = a.b; D[o + 18] = hw; D[o + 19] = hd; this.texDirty = true;
  }
  update(ctx: FrameCtx): void {
    this.root.visible = !ctx.underground; const sim = ctx.sim, st = ++this.stamp, D = this.data; let nh = 0;
    fortUniforms.uPx.value = 2 * Math.tan(ctx.camera.fov * Math.PI / 360) / Math.max(300, globalThis.innerHeight || 720);
    for (let i = 0; i < sim.structures.length; i++) {
      const s = sim.structures[i]; if (s.isBuilding) continue; let r = this.recs.get(s.id);
      if (!r) { if (!s.alive && ctx.time - s.destroyedAt > 18) continue; r = this.create(s); } r.stamp = st; r.s = s; if (r.done) continue;
      if (s.faction && s.faction !== r.fac) { r.fac = s.faction; this.mesh.setGeometryIdAt(r.inst, this.geoId(s.type as FortType, r.fac)); r.dirty = true; }
      this.refresh(r, ctx, s.alive ? 0 : Math.max(0.001, ctx.time - s.destroyedAt));
      if (s.type === 'jammer' && s.alive && r.vis && s.built > 0.99 && nh < MAX_HALO) {
        _q.identity(); this.halo.setMatrixAt(nh, _m.compose(_p.set(s.x, r.y + 4.75, s.z), _q, _s.set(5.5, 5.5, 5.5))); const a = this.accents[r.fac]; this.haloTint.setXYZW(nh++, a.r, a.g, a.b, s.seed);
      }
    }
    for (const [id, r] of this.recs) if (r.stamp !== st) { // sim listesinden silinmiş
      if (r.done) { this.recs.delete(id); continue; } if (!r.goneAt) r.goneAt = r.s.alive ? ctx.time : r.s.destroyedAt; this.refresh(r, ctx, Math.max(0.001, ctx.time - r.goneAt)); if (r.done) this.recs.delete(id);
    }
    if (nh || this.halo.count) { this.halo.count = nh; this.halo.instanceMatrix.needsUpdate = true; this.haloTint.needsUpdate = true; } this.halo.visible = nh > 0;
    if (this.texDirty) { this.tex.needsUpdate = true; this.texDirty = false; } void D;
  }
  private refresh(r: Rec, ctx: FrameCtx, col: number): void {
    const s = r.s, o = r.inst * TEXELS * 4, D = this.data, small = s.type === 'mine' || s.type === 'ied';
    if (col > (small ? 1.4 : 18)) { this.mesh.deleteInstance(r.inst); r.done = true; return; }
    const vis = !(small && col > 0.05) && (ctx.reveal || ctx.sim.structureVisible(ctx.viewer, s)); if (vis !== r.vis) { r.vis = vis; this.mesh.setVisibleAt(r.inst, vis); } if (!vis) return;
    if (r.dirty) this.seat(r);
    let ch = s.charge; if (s.type === 'ammo') { r.maxCharge = Math.max(r.maxCharge, ch); ch = r.maxCharge > 0 ? ch / r.maxCharge : 1; } if (s.built < 1 && s.type !== 'dronehub') ch = 1;
    if (s.built !== r.built || s.damage !== r.dmg || col !== r.col || ch !== r.charge) { r.built = s.built; r.dmg = s.damage; r.col = col; r.charge = ch; D[o] = s.built; D[o + 1] = s.damage; D[o + 2] = col; D[o + 15] = ch; this.texDirty = true; }
    if (s.type === 'mgnest') {
      let want = 0, kick = 0; for (let i = 0; i < s.garrison.length; i++) { const u = ctx.sim.unit(s.garrison[i]); if (u && u.alive && !u.downed && (u.slot <= 0 || i === s.garrison.length - 1)) { want = angDiff(s.yaw, lerpAngle(u.paimYaw, u.aimYaw, ctx.alpha)); kick = clamp(1 - (ctx.time - u.lastShot) * 11, 0, 1); break; } }
      const g = turnTo(r.gun, want, ctx.dt * 5); if (Math.abs(g - r.gun) > 1e-4 || kick !== r.kick) { r.gun = g; r.kick = kick; D[o + 16] = g; D[o + 17] = kick; this.texDirty = true; }
    }
  }
  onEvent(e: SimEvent): void {
    if (e.t === 'terrain' && !e.tunnel) this.touch(e.x0, e.z0, e.x1 + 1, e.z1 + 1); else if (e.t === 'crater') this.touch(e.x - e.r * 1.5, e.z - e.r * 1.5, e.x + e.r * 1.5, e.z + e.r * 1.5);
  }
  private touch(x0: number, z0: number, x1: number, z1: number): void { for (const r of this.recs.values()) if (!r.done && r.s.x + r.rad > x0 && r.s.x - r.rad < x1 && r.s.z + r.rad > z0 && r.s.z - r.rad < z1) r.dirty = true; }
  dispose(): void { this.root.removeFromParent(); this.mesh.dispose(); (this.mesh.material as THREE.Material).dispose(); this.depth.dispose(); this.tex.dispose(); this.halo.geometry.dispose(); (this.halo.material as THREE.Material).dispose(); this.halo.dispose(); this.recs.clear(); this.geo.clear(); }
}
