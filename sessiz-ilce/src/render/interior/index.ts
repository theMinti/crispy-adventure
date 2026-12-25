// İç mekân eşyaları: bütün türler tek BatchedMesh'te (katı) + bir BatchedMesh (cam, alev, ekran, su). Sahne başına 2 çizim çağrısı, gölgede 1.
import * as THREE from 'three';
import type { Prop, SimView } from '../../core/types';
import { PROPS } from '../../data/props';
import { Rng, hash } from '../../core/rng';
import type { FrameCtx, RenderModule } from '../shared/env';
import { Kit, wd, type ModelFn } from './kit';
import { makeAtlas } from './atlas';
import { fxMaterial, solidMaterial } from './surface';
import { HOME } from './models/home';
import { SHOP } from './models/shop';
import { WORK } from './models/work';

export const MODELS: Record<string, ModelFn> = { ...HOME, ...SHOP, ...WORK };
const VARIANTS = 3, PEEK = 14 /*dışarıdan pencereden görünme payı, m*/, SCAN = .15 /*sn*/;
/** `on` + şebeke ister */ const ELEC = new Set(['tv', 'computer', 'lampfloor']);
/** şebeke varsa kendiliğinden ışır */ const AUTO = new Set(['fridge', 'freezer', 'drinkcooler', 'radio', 'pharmshelf']);
/** Örnek boyaları (solgun). Listede olmayan türler kendi köşe renkleriyle kalır. */
const WOODP = [0xa7a08c, 0x8b9a92, 0xb5a88e, 0x7f8d7c, 0x9c8a78], CLOTH = [0x6d4238, 0x4c5a4e, 0x5b5647, 0x7a6547, 0x44525c, 0x6b5a63, 0x807a68], WHITE = [0xc9c6ba, 0xbdb7a2, 0xaab0a8, 0xc0b9a8], RACK = [0xb0ada2, 0x8a968f, 0xa89c84, 0x7c8890];
const TINT: Record<string, number[]> = { sofa: CLOTH, armchair: CLOTH, stool: CLOTH, fridge: [...WHITE, 0x7d959c, 0xa98f6a], washer: WHITE, shelf: RACK, shelflow: RACK, locker: [0x5f6f6a, 0x6d7a84, 0x7c7460, 0x59624e] };
export const variantOf = (seed: number): number => Math.floor(hash(seed, 17) * VARIANTS);

interface Inst { p: Prop; id: number; fx: number; bld: number; geo: string; flag: number; vis: boolean }
interface Geo { solid: number; fx: number }
interface Built { s: THREE.BufferGeometry; f: THREE.BufferGeometry | null }

/** Tek modelin geometrisi. full=false: aranmış/boş hâl (kapaklar açık, raflar seyrek). */
export function buildInterior(kind: string, v: number, full: boolean): { solid: THREE.BufferGeometry; fx: THREE.BufferGeometry | null; tris: number } {
  const D = PROPS[kind] ?? { w: .8, d: .8, h: .8 }, k = new Kit(), f = new Kit(); let h = 7; for (const c of kind) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  const fn: ModelFn = MODELS[kind] ?? ((q, _f, c) => { q.b(-c.X, c.X, 0, c.h, -c.Z, c.Z, wd(0x6b4c33)); });
  fn(k, f, { r: new Rng(h + v * 101), g: new Rng(h + v * 101 + (full ? 7 : 53)), v, full, w: D.w, d: D.d, h: D.h, X: D.w / 2, Z: D.d / 2 }); return { solid: k.build(), fx: f.verts ? f.build() : null, tris: k.tris + f.tris };
}

export class Interior implements RenderModule {
  private group = new THREE.Group(); private solid!: THREE.BatchedMesh; private glass!: THREE.BatchedMesh; private matS!: THREE.MeshStandardMaterial; private matF!: THREE.MeshStandardMaterial; private atlas!: THREE.Texture;
  private geos = new Map<string, Geo>(); private list: Inst[] = []; private byId = new Map<number, Inst>(); private world: unknown = null; private nProps = 0; private rev = -1; private wait = 0; private last = { bld: -1, tile: -1, power: false, fx: 1e9, fz: 1e9 };
  private room = { sv: 0, si: 0, fv: 0, fi: 0 }; private used = { sv: 0, si: 0, fv: 0, fi: 0 }; private _m = new THREE.Matrix4(); private _v = new THREE.Vector4(); private _c = new THREE.Color(); shadows = true;

  init(scene: THREE.Scene, sim: SimView): void { this.atlas = makeAtlas(); this.matS = solidMaterial(this.atlas); this.matF = fxMaterial(); this.group.name = 'interior'; scene.add(this.group); this.rebuild(sim); }

  /** Dünya baştan: kullanılan tür+varyantların geometrisini kur, örnekleri yerleştir. */
  private rebuild(sim: SimView): void {
    this.drop(); this.world = sim.world; const need = new Map<string, Built>(); let n = 0; const add = this.used;
    for (const p of sim.world.props) { if (PROPS[p.kind]?.m !== 'interior') continue; n++; const key = this.keyOf(p, sim); if (need.has(key)) continue; const b = this.make(key); need.set(key, b); add.sv += b.s.attributes.position.count; add.si += b.s.index!.count; if (b.f) { add.fv += b.f.attributes.position.count; add.fi += b.f.index!.count; } }
    // boş hâller istendikçe eklenir: baştan pay bırak
    const R = this.room; R.sv = Math.ceil(add.sv * 1.35) + 40000; R.si = Math.ceil(add.si * 1.35) + 60000; R.fv = Math.ceil(add.fv * 1.5) + 3000; R.fi = Math.ceil(add.fi * 1.5) + 5000; Object.assign(add, { sv: 0, si: 0, fv: 0, fi: 0 });
    const cap = Math.max(64, n + 128); this.solid = new THREE.BatchedMesh(cap, R.sv, R.si, this.matS); this.glass = new THREE.BatchedMesh(cap, R.fv, R.fi, this.matF);
    this.solid.sortObjects = false; for (const m of [this.solid, this.glass]) { m.frustumCulled = false; m.receiveShadow = true; m.visible = false; this.group.add(m); } this.solid.castShadow = this.shadows; this.glass.renderOrder = 5;
    for (const [key, b] of need) this.store(key, b); this.nProps = 0; this.adopt(sim); this.rev = sim.rev.props; this.last.bld = -1;
  }
  /** Yeni eklenen prop'ları örnekle */
  private adopt(sim: SimView): void { const P = sim.world.props; for (let i = this.nProps; i < P.length; i++) { const p = P[i]; if (PROPS[p.kind]?.m !== 'interior') continue; const it: Inst = { p, id: -1, fx: -1, bld: sim.world.bld[(p.z | 0) * sim.world.N + (p.x | 0)] ?? 0, geo: '', flag: -1, vis: false }; this.list.push(it); this.byId.set(p.id, it); } this.nProps = P.length; }

  private keyOf(p: Prop, sim: SimView): string { const c = p.cont !== undefined ? sim.world.containers[p.cont] : undefined; return `${p.kind}|${variantOf(p.seed)}|${c?.searched && c.items.length < 3 ? 0 : 1}`; }
  private make(key: string): Built { const [k, v, f] = key.split('|'), b = buildInterior(k, +v, f === '1'); return { s: b.solid, f: b.fx }; }
  private store(key: string, b: Built): Geo {
    const U = this.used, R = this.room, sv = b.s.attributes.position.count, si = b.s.index!.count; if (U.sv + sv > R.sv || U.si + si > R.si) { R.sv = Math.ceil((U.sv + sv) * 1.3); R.si = Math.ceil((U.si + si) * 1.3); this.solid.setGeometrySize(R.sv, R.si); } U.sv += sv; U.si += si; const g: Geo = { solid: this.solid.addGeometry(b.s), fx: -1 };
    if (b.f) { const fv = b.f.attributes.position.count, fi = b.f.index!.count; if (U.fv + fv > R.fv || U.fi + fi > R.fi) { R.fv = Math.ceil((U.fv + fv) * 1.5); R.fi = Math.ceil((U.fi + fi) * 1.5); this.glass.setGeometrySize(R.fv, R.fi); } U.fv += fv; U.fi += fi; g.fx = this.glass.addGeometry(b.f); b.f.dispose(); } b.s.dispose(); this.geos.set(key, g); return g;
  }
  private slot(m: THREE.BatchedMesh, geo: number): number { if (m.instanceCount >= m.maxInstanceCount) m.setInstanceCount(Math.ceil(m.maxInstanceCount * 1.4) + 32); return m.addInstance(geo); }

  /** Örneğin geometri, boya ve açık/kapalı durumunu sim ile eşitle. */
  private sync(it: Inst, sim: SimView): void {
    const p = it.p, key = this.keyOf(p, sim), on = AUTO.has(p.kind) ? sim.power : !!p.on && (!ELEC.has(p.kind) || sim.power), sd = Math.floor(hash(p.seed, 5) * 90 + 5) / 100;
    if (key !== it.geo) {
      const g = this.geos.get(key) ?? this.store(key, this.make(key)); this._m.makeRotationY(-(p.yaw ?? p.rot * Math.PI / 2)).setPosition(p.x, 0, p.z); if (it.id < 0) it.id = this.slot(this.solid, g.solid); else this.solid.setGeometryIdAt(it.id, g.solid); this.solid.setMatrixAt(it.id, this._m);
      if (g.fx >= 0) { if (it.fx < 0) it.fx = this.slot(this.glass, g.fx); else this.glass.setGeometryIdAt(it.fx, g.fx); this.glass.setMatrixAt(it.fx, this._m); } else if (it.fx >= 0) { this.glass.deleteInstance(it.fx); it.fx = -1; } it.geo = key; it.flag = -1; it.vis = false; this.solid.setVisibleAt(it.id, false); if (it.fx >= 0) this.glass.setVisibleAt(it.fx, false);
    }
    const flag = on ? 1 : 0; if (flag !== it.flag) { it.flag = flag; const T = TINT[p.kind] ?? WOODP; this._c.setHex(T[Math.floor(hash(p.seed, 9) * T.length)]); this._v.set(this._c.r, this._c.g, this._c.b, flag + sd); this.solid.setColorAt(it.id, this._v as any); if (it.fx >= 0) this.glass.setColorAt(it.fx, this._v as any); }
  }
  private show(it: Inst, v: boolean): void { if (it.vis === v || it.id < 0) return; it.vis = v; this.solid.setVisibleAt(it.id, v); if (it.fx >= 0) this.glass.setVisibleAt(it.fx, v); }

  update(ctx: FrameCtx): void {
    const sim = ctx.sim, w = sim.world, P = sim.player; if (w !== this.world || w.props.length < this.nProps) this.rebuild(sim); const tile = (ctx.plz | 0) * w.N + (ctx.plx | 0), L = this.last; let go = false;
    if (sim.rev.props !== this.rev) { this.rev = sim.rev.props; if (w.props.length !== this.nProps) this.adopt(sim); for (const id of sim.dirtyProps) { const it = this.byId.get(id); if (it && it.vis) this.sync(it, sim); } go = true; }
    this.wait -= ctx.dt; if (!go && this.wait > 0 && P.inBld === L.bld && tile === L.tile && sim.power === L.power && Math.abs(ctx.focus.x - L.fx) + Math.abs(ctx.focus.z - L.fz) < 2) return;
    this.wait = SCAN; L.bld = P.inBld; L.tile = tile; L.power = sim.power; L.fx = ctx.focus.x; L.fz = ctx.focus.z; const R2 = (ctx.viewRadius + 4) ** 2; let any = false, anyF = false;
    for (const it of this.list) { const p = it.p; let v = false;
      if (!p.removed) { const dx = p.x - ctx.focus.x, dz = p.z - ctx.focus.z; if (dx * dx + dz * dz < R2) { if (!it.bld || it.bld === P.inBld) v = true; else { const ex = p.x - ctx.plx, ez = p.z - ctx.plz; v = ex * ex + ez * ez < PEEK * PEEK && this.seen(sim, p); } } }
      if (v) { this.sync(it, sim); any = true; if (it.fx >= 0) anyF = true; } this.show(it, v); }
    this.solid.visible = any; this.glass.visible = anyF;
  }
  /** Eşyanın kapladığı ya da önündeki karolardan biri görünüyor mu */
  private seen(sim: SimView, p: Prop): boolean { const N = sim.world.N, D = PROPS[p.kind], odd = p.rot & 1, hx = (odd ? D.d : D.w) / 2 + .4, hz = (odd ? D.w : D.d) / 2 + .4; for (let z = Math.floor(p.z - hz); z <= p.z + hz; z++) for (let x = Math.floor(p.x - hx); x <= p.x + hx; x++) if (x >= 0 && z >= 0 && x < N && z < N && sim.vis[z * N + x] > 0) return true; return false; }

  setQuality(q: 'low' | 'medium' | 'high' | 'ultra'): void { this.shadows = q !== 'low'; if (this.solid) this.solid.castShadow = this.shadows; }
  private drop(): void { if (this.solid) { this.group.remove(this.solid, this.glass); this.solid.dispose(); this.glass.dispose(); } this.geos.clear(); this.list = []; this.byId.clear(); Object.assign(this.used, { sv: 0, si: 0, fv: 0, fi: 0 }); }
  dispose(): void { this.drop(); this.matS.dispose(); this.matF.dispose(); this.atlas.dispose(); this.group.removeFromParent(); }
}
