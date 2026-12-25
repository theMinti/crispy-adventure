// Sokak nesneleri ve araçlar. Katı + cam için birer BatchedMesh, teller ve haleler için birer ağ: ~4 renk + 1 gölge çağrısı.
import * as THREE from 'three';
import type { Prop, SimEvent, SimView } from '../../core/types';
import { hash } from '../../core/rng';
import { PROPS } from '../../data/props';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { Kit, K } from './kit';
import { VARS } from './car';
import { CARS } from './cars';
import { HEAVY } from './heavy';
import { ROAD, LAMP_HEAD } from './road';
import { YARD } from './yard';
import { makeMaterials } from './material';
import { Wires, poleNetwork, type Pole } from './wires';
import { Glow } from './glow';

interface Rec { id: number; kind: string; veh: boolean; x: number; z: number; yaw: number; si: number; gi: number; R: number; on: boolean; seed: number; gone: boolean; vis: boolean }
interface Geo { s: number; g: number; R: number }
const col = (h: number) => { const c = new THREE.Color(h); return [c.r, c.g, c.b] as const; };
/** 80–90'lar Anadolu yollarının solmuş renkleri */
const CARCOL = [0x9d998a, 0x978a6a, 0x7a2618, 0x8f6c26, 0x34505e, 0x4c5b38, 0x587480, 0x4c2e20, 0x6c6e6c, 0x26354a, 0x8a8272, 0x3a4a40, 0x641c1c, 0x9a8250].map(col);
const VANCOL = [0x9c988a, 0x918a74, 0x567380, 0x7a6844, 0x4a5b54, 0x94866a].map(col), TRUCKCOL = [0x7a2618, 0x34505e, 0x8f6c26, 0x4c5b38, 0x26354a].map(col), TRACCOL = [0x8a2f20, 0x35566a, 0x5c6b3a, 0x8a5a24].map(col), BUSCOL = [0x9c988a, 0x918467, 0x7f8a84].map(col);
const PLASTIC = [0xb8b6a8, 0x7a3a30, 0x3f5a6a, 0x4f6a50, 0xa08a4a].map(col), BIN = [0x6f8a70, 0x8a8f8c, 0x5a7a8a, 0x7a7466].map(col), WHITE = col(0xffffff);
const isMine = (k: string) => { const m = PROPS[k]?.m; return m === 'street' || m === 'vehicle'; };
const variants = (kind: string) => CARS[kind] || HEAVY[kind] ? 4 : (ROAD[kind] ?? YARD[kind])?.[1] ?? 1;
/** Bir türün geometrisi (tezgâh ve küçük önizleme için de kullanılabilir). */
export function buildStreetProp(kind: string, variant = 0): Kit {
  const k = new Kit(), f = CARS[kind] ?? HEAVY[kind], p = ROAD[kind] ?? YARD[kind];
  if (f) f(k, VARS[variant % VARS.length]); else if (p) p[0](k, variant % p[1]); else { const d = PROPS[kind]; k.contact(d?.w ?? 1, d?.d ?? 1).k(K.gen); k.bbox(d?.w ?? 1, d?.h ?? 1, d?.d ?? 1, 0, (d?.h ?? 1) / 2, 0, .04, { c: 0x6b6a62 }); } return k;
}
export class Street implements RenderModule {
  private scene!: THREE.Scene; private solid!: THREE.BatchedMesh; private glass!: THREE.BatchedMesh; private mats!: ReturnType<typeof makeMaterials>; private geos = new Map<string, Geo>(); private recs: Rec[] = []; private byId = new Map<number, Rec>(); private wires?: Wires; private glow = new Glow();
  private revP = -1; private fx = 1e9; private fz = 1e9; private vr = 0; private alarms = new Map<number, number>(); private poleYaw = new Map<number, number>(); private poleKey = ''; private vCap = 0; private gCap = 0; private vUse = 0; private gUse = 0; private iCap = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); private up = new THREE.Vector3(0, 1, 0);

  init(scene: THREE.Scene, sim: SimView): void {
    this.scene = scene; const mine = sim.world.props.filter(p => !p.removed && isMine(p.kind)); const need = new Map<string, { s: THREE.BufferGeometry; g: THREE.BufferGeometry | null; R: number }>();
    for (const p of mine) { const key = this.key(p); if (!need.has(key)) need.set(key, this.make(p.kind, this.variant(p))); }
    let v = 0, g = 0; for (const n of need.values()) { v += n.s.attributes.position.count; g += n.g?.attributes.position.count ?? 0; } this.vCap = v + 24000; this.gCap = g + 3000; this.iCap = mine.length + 64;
    this.mats = makeMaterials(this.iCap * 2); this.solid = new THREE.BatchedMesh(this.iCap, this.vCap, 0, this.mats.solid); this.glass = new THREE.BatchedMesh(this.iCap, this.gCap, 0, this.mats.glass); this.solid.name = 'street'; this.glass.name = 'street-glass';
    this.solid.castShadow = this.solid.receiveShadow = true; this.solid.customDepthMaterial = this.mats.depth; this.solid.sortObjects = false; this.glass.renderOrder = 3; for (const b of [this.solid, this.glass]) b.frustumCulled = false; for (const [key, n] of need) this.store(key, n);
    this.net(sim, mine); for (const p of mine) this.place(p); this.revP = sim.rev.props; scene.add(this.solid, this.glass, this.glow.mesh);
  }
  private variant(p: Prop): number { const n = variants(p.kind), v = (p.data as { variant?: number } | undefined)?.variant; if (typeof v === 'number') return Math.abs(v | 0) % n; const h = hash(p.seed, 11); if (n === 4 && p.kind !== 'trafficsign') return h < .52 ? 0 : h < .7 ? 1 : h < .86 ? 2 : 3; if (p.kind === 'powerpole') return h < .22 ? 2 : p.seed % 3 === 1 ? 1 : 0; return Math.min(n - 1, Math.floor(h * n)); }
  private key(p: Prop): string { return p.kind + '|' + this.variant(p); }
  private make(kind: string, v: number): { s: THREE.BufferGeometry; g: THREE.BufferGeometry | null; R: number } { const k = buildStreetProp(kind, v), s = k.pack(); s.computeBoundingSphere(); const b = s.boundingSphere!; return { s, g: k.hasGlass ? k.glass.pack() : null, R: Math.hypot(b.center.x, b.center.z) + b.radius }; }
  private store(key: string, n: { s: THREE.BufferGeometry; g: THREE.BufferGeometry | null; R: number }): Geo {
    const a = n.s.attributes.position.count, b = n.g?.attributes.position.count ?? 0; if (this.vUse + a > this.vCap) { this.vCap = this.vUse + a + 24000; this.solid.setGeometrySize(this.vCap, 0); } if (this.gUse + b > this.gCap) { this.gCap = this.gUse + b + 3000; this.glass.setGeometrySize(this.gCap, 0); }
    this.vUse += a; this.gUse += b; const o: Geo = { s: this.solid.addGeometry(n.s), g: n.g ? this.glass.addGeometry(n.g) : -1, R: n.R }; this.geos.set(key, o); n.s.dispose(); n.g?.dispose(); return o;
  }
  /** Direk ağı ve teller; direk eklenip çıkınca yeniden kurulur. */
  private net(sim: SimView, mine: Prop[]): boolean {
    const P: Pole[] = mine.filter(p => p.kind === 'powerpole').map(p => ({ id: p.id, x: p.x, z: p.z, yaw: p.yaw ?? p.rot * Math.PI / 2, links: [] })); const key = P.map(p => p.id).join(); if (key === this.poleKey) return false; this.poleKey = key; if (this.wires) { this.scene.remove(this.wires.mesh); this.wires.dispose(); this.wires = undefined; } this.poleYaw.clear(); if (P.length) { const sp = poleNetwork(P); for (const p of P) this.poleYaw.set(p.id, p.yaw); this.wires = new Wires(sim.world, P, sp); this.scene.add(this.wires.mesh); } return true;
  }
  private place(p: Prop): void {
    const key = this.key(p), G = this.geos.get(key) ?? this.store(key, this.make(p.kind, this.variant(p))); if (this.byId.size >= this.iCap) { this.iCap += 128; this.solid.setInstanceCount(this.iCap); this.glass.setInstanceCount(this.iCap); this.mats.grow(this.iCap * 2); }
    const r: Rec = { id: p.id, kind: p.kind, veh: PROPS[p.kind].m === 'vehicle', x: p.x, z: p.z, yaw: 0, si: this.solid.addInstance(G.s), gi: G.g >= 0 ? this.glass.addInstance(G.g) : -1, R: G.R, on: !!p.on, seed: p.seed, gone: false, vis: true }; this.byId.set(p.id, r); this.recs.push(r); this.move(r, p); this.data(r);
  }
  private move(r: Rec, p: Prop): void { r.x = p.x; r.z = p.z; r.yaw = this.poleYaw.get(p.id) ?? p.yaw ?? p.rot * Math.PI / 2; this.q.setFromAxisAngle(this.up, -r.yaw); this.m.compose(this.p.set(p.x, 0, p.z), this.q, this.one); this.solid.setMatrixAt(r.si, this.m); if (r.gi >= 0) this.glass.setMatrixAt(r.gi, this.m); }
  /** Örnek verisi: katı yığın çift, cam yığını tek indeksleri kullanır (aynı doku). */
  private data(r: Rec): void {
    const h = (n: number) => hash(r.seed, n, 5), k = r.kind; const pool = k === 'truck' ? TRUCKCOL : k === 'tractor' ? TRACCOL : k === 'bus' ? BUSCOL : k === 'van' || k === 'minibus' ? VANCOL : r.veh ? CARCOL : k === 'dumpster' || k === 'trashcan' ? BIN : k === 'plasticchair' || k === 'gardentable' ? PLASTIC : null; const c = pool ? pool[Math.floor(h(1) * pool.length)] : WHITE; const j = pool ? .85 + h(2) * .3 : 1;
    const mil = k === 'jandarma' || k === 'miltruck' || k === 'ambulance' || k === 'firetruck'; const rust = r.veh ? (mil ? .12 : .18) + h(3) * h(3) * (mil ? .4 : .75) : .25 + h(3) * .55, dirt = .3 + h(4) * .6, blood = r.veh && h(5) < .22 ? .45 + h(6) * .55 : k === 'bodybag' || k === 'graveslab' ? .4 + h(6) * .4 : !r.veh && h(5) < .05 ? .5 : 0, leaf = h(7) < .7 ? .12 + h(8) * .4 : 0; const on = r.on ? (k === 'streetlamp' && r.seed % 11 === 3 ? 2 : 1) : 0, al = this.alarms.has(r.id) ? 1 : 0, crack = r.veh ? .12 + h(9) * .4 : k === 'busstop' ? .6 : 0, half = PROPS[k].w;
    const w = (i: number) => { this.mats.setInst(i, 0, c[0] * j, c[1] * j, c[2] * j, Math.min(1, rust)); this.mats.setInst(i, 1, dirt, h(10), blood, leaf); this.mats.setInst(i, 2, on, al, crack, half); }; w(r.si * 2); if (r.gi >= 0) w(r.gi * 2 + 1);
  }
  private sync(sim: SimView): void {
    this.revP = sim.rev.props; const mine = sim.world.props.filter(p => !p.removed && isMine(p.kind)); const seen = new Set<number>(); const net = this.net(sim, mine);
    for (const p of mine) { seen.add(p.id); const r = this.byId.get(p.id); if (r && r.kind !== p.kind) { this.drop(r); this.place(p); continue; } if (!r) { this.place(p); continue; } if (net && p.kind === 'powerpole' || r.x !== p.x || r.z !== p.z || (p.kind !== 'powerpole' && r.yaw !== (p.yaw ?? p.rot * Math.PI / 2))) this.move(r, p); if (r.on !== !!p.on) { r.on = !!p.on; this.data(r); } }
    for (const r of this.recs) if (!r.gone && !seen.has(r.id)) this.drop(r); if (this.recs.some(r => r.gone)) this.recs = this.recs.filter(r => !r.gone); this.fx = 1e9;
  }
  private drop(r: Rec): void { r.gone = true; this.byId.delete(r.id); this.alarms.delete(r.id); this.solid.deleteInstance(r.si); if (r.gi >= 0) this.glass.deleteInstance(r.gi); }
  update(ctx: FrameCtx): void {
    const s = ctx.sim, u = this.mats.u; u.uPower.value = s.power ? 1 : 0; u.uWater.value = s.water ? 1 : 0; if (s.rev.props !== this.revP) this.sync(s);
    const f = ctx.focus; if (Math.hypot(f.x - this.fx, f.z - this.fz) > 4 || Math.abs(ctx.viewRadius - this.vr) > 3) { this.fx = f.x; this.fz = f.z; this.vr = ctx.viewRadius; const R = ctx.viewRadius + 8; for (const r of this.recs) { const v = Math.hypot(r.x - f.x, r.z - f.z) < R + r.R; if (v !== r.vis) { r.vis = v; this.solid.setVisibleAt(r.si, v); if (r.gi >= 0) this.glass.setVisibleAt(r.gi, v); } } }
    if (this.alarms.size) for (const [id, t] of this.alarms) if (ctx.time > t) this.setAlarm(id, 0);
    this.halos(ctx);
  }
  private halos(ctx: FrameCtx): void {
    const g = this.glow, n = Math.min(1, Math.max(0, (env.uNight.value - .12) / .28)); g.begin(); if (n > .02 || this.alarms.size) { const bl = (ctx.time * 1.45) % 1 >= .5; for (const r of this.recs) { if (!r.vis) continue; const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      if (r.on && n > .02) { if (ctx.sim.power && r.kind === 'streetlamp' && r.seed % 11 !== 3) g.put(r.x + LAMP_HEAD[0] * c, LAMP_HEAD[1], r.z + LAMP_HEAD[0] * s, 1.5, .5 * n, .29 * n, .11 * n); else if (ctx.sim.power && r.kind === 'gascanopy') for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 2.2, z = (Math.floor(i / 3) - 1) * 3; g.put(r.x + x * c - z * s, 4.15, r.z + x * s + z * c, 1.1, .2 * n, .24 * n, .3 * n); } }
      if (r.kind === 'grill' && r.on) g.put(r.x, .86, r.z, .8, .35, .1, .02);
      if (bl && this.alarms.has(r.id)) { const d = PROPS[r.kind], k = .35 - .12 * n; for (let i = 0; i < 4; i++) { const x = (i < 2 ? 1 : -1) * d.w * .485, z = (i & 1 ? 1 : -1) * d.d * .38; g.put(r.x + x * c - z * s, d.h > 2 ? .9 : .62, r.z + x * s + z * c, .6 + n * .35, k, k * .36, k * .03); } } } } g.end();
  }
  private setAlarm(id: number, until: number): void { if (until) this.alarms.set(id, until); else this.alarms.delete(id); const r = this.byId.get(id); if (r) this.data(r); }
  onEvent(e: SimEvent, ctx: FrameCtx): void { if (e.t !== 'alarm') return; let b: Rec | null = null, bd = 7; for (const r of this.recs) { if (!r.veh || r.kind === 'wreck' || r.kind === 'trailer' || (!e.on && !this.alarms.has(r.id))) continue; const d = Math.hypot(r.x - e.x, r.z - e.z); if (d < bd) { bd = d; b = r; } } if (b) this.setAlarm(b.id, e.on ? ctx.time + 90 : 0); }
  setQuality(q: Quality): void { this.solid.castShadow = q !== 'low'; }
  dispose(): void { this.scene.remove(this.solid, this.glass, this.glow.mesh); if (this.wires) { this.scene.remove(this.wires.mesh); this.wires.dispose(); } this.solid.dispose(); this.glass.dispose(); this.mats.solid.dispose(); this.mats.glass.dispose(); this.mats.depth.dispose(); this.mats.u.uInst.value.dispose(); this.mats.u.uAtlas.value.dispose(); this.glow.dispose(); }
}
