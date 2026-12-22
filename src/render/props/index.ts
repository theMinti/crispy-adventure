// Bitki örtüsü ve çevre nesneleri. Tür×varyant başına bir InstancedMesh; yalnız görünür çevredeki örnekler sıkıştırılıp GPU'ya yazılır.
import * as THREE from 'three';
import type { MapData, Prop, PropType, SimEvent, SimView } from '../../core/types';
import { clamp, hash2, Rng } from '../../core/rng';
import type { FrameCtx, Quality, RenderModule } from '../shared/env';
import { leafTint, TREES } from './foliage';
import { foliageDepthMaterial, foliageMaterial, MAX_REVEAL, meshFenceDepthMaterial, meshFenceMaterial, reveal, solidMaterial } from './materials';
import { crush, SOLIDS, TINTS } from './solids';
import { Wires } from './wires';

/** Devrilen türler: süre (sn) ve yatınca eksenin yerden yüksekliği (m) */
const FALL: Partial<Record<PropType, { T: number; lift: number }>> = {
  pine: { T: 1.25, lift: 0 }, birch: { T: 1.15, lift: 0 }, oak: { T: 1.45, lift: 0 }, deadtree: { T: 1.1, lift: 0 }, burnttree: { T: 1, lift: 0 }, palm: { T: 1.2, lift: 0 },
  powerpole: { T: 1.3, lift: 0.9 }, streetlight: { T: 1.15, lift: 0.3 }, sign: { T: 0.7, lift: 0.1 }, watertower: { T: 1.9, lift: 1.5 },
};
/** Yamaç hizalama: [yarı uzunluk X, yarı genişlik Z]; listede olmayan dik durur. */
const ALIGN: Partial<Record<PropType, [number, number]>> = {
  car_a: [1.3, 0.75], car_b: [1.35, 0.75], car_wreck: [1.3, 0.75], bus_wreck: [3.4, 1.1], tank_wreck: [2.4, 1.3], container: [2.8, 1.1], log: [1.3, 0.3], pipes: [2, 0.8], concrete_barrier: [0.9, 0.3], crates: [0.7, 0.6], barrels: [0.6, 0.5], tires: [0.6, 0.5],
  dumpster: [0.8, 0.45], bench: [0.7, 0.25], haybale: [0.6, 0.5], rubble_pile: [1.2, 1], market_stall: [1.1, 0.7], rock_s: [0.4, 0.4], rock_l: [1, 0.9], fence_wood: [1.4, 0], fence_wire: [1.4, 0], wall_brick: [1.4, 0], wall_mud: [1.4, 0], grave: [0.4, 0.6],
};
/** Dik duran geniş tabanlılar: tabanın en alçak noktasına otur */
const BASE_R: Partial<Record<PropType, number>> = { watertower: 1.6, silo: 2.2, well: 0.8, oak: 0.5 };

class Bucket {
  mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute; n = 0; dirty = false; lift = 0; bark = '#ffffff';
  constructor(public key: string, geo: THREE.BufferGeometry, mat: THREE.Material, public cap: number, depth?: THREE.Material) {
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.inst.setUsage(THREE.DynamicDrawUsage); this.tint.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aInst', this.inst); geo.setAttribute('aTint', this.tint);
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; m.count = 0; m.name = 'props-' + key; if (depth) m.customDepthMaterial = depth as THREE.MeshDepthMaterial;
  }
  flush(): void {
    const m = this.mesh; m.count = this.n; m.visible = this.n > 0; this.dirty = false; if (!this.n) return;
    for (const a of [m.instanceMatrix, this.inst, this.tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
interface Rec { alive: boolean; bucket: Bucket; far: Bucket | null; cur: Bucket; slot: number; snag: Bucket | null; variant: number; r: number }

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _ax = new THREE.Vector3(), _c = new THREE.Color();

export class PropsRenderer implements RenderModule {
  private group = new THREE.Group(); private sim!: SimView; private map!: MapData; private props: readonly Prop[] = []; private rec: Rec[] = []; private buckets = new Map<string, Bucket>(); private count = new Map<string, number>();
  private M = new Float32Array(0); private I = new Float32Array(0); private T = new Float32Array(0); private S = new Float32Array(0); // matris, aInst, aTint, dip matrisi
  private anim: number[] = []; private wires: Wires | null = null; private quality: Quality = 'high'; private low = false;
  private solid = solidMaterial(); private fence = meshFenceMaterial(); private fenceD = meshFenceDepthMaterial(); private leaf = foliageMaterial(); private leafD = foliageDepthMaterial();
  private warm: [PropType | '_snag', number][] = []; // kırık haller ilk karelerde birer birer hazırlanır (yıkım anında takılma olmasın)
  private far = false; // uzak görünüm: yapraklılar düşük detaylı geometriyle
  private cx = 1e9; private cz = 1e9; private cr = 0; private dirty = true;

  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    this.sim = sim; this.map = map; this.props = sim.props; this.group.name = 'props'; scene.add(this.group); this.setup();
  }
  private setup(): void {
    const { props, sim } = this, n = props.length; this.M = new Float32Array(n * 16); this.S = new Float32Array(n * 16); this.I = new Float32Array(n * 4); this.T = new Float32Array(n * 3); this.rec = []; this.anim.length = 0; this.count.clear();
    for (const p of props) this.count.set(p.type, (this.count.get(p.type) ?? 0) + 1);
    const poles: number[] = []; props.forEach((p, i) => { if (p.type === 'powerpole') poles.push(i); }); this.wires = new Wires(props, poles); this.group.add(this.wires.mesh);
    for (let i = 0; i < n; i++) {
      const p = props[i], tree = TREES[p.type], def = SOLIDS[p.type], total = this.count.get(p.type)!, nv = Math.min((tree ?? def ?? SOLIDS.rock_s).variants, total < 5 && tree ? 1 : 3), v = Math.floor(hash2(p.id, 7, 21) * nv) % nv;
      const bucket = this.bucket(p.type, v, false), far = tree && !this.low ? this.bucket(p.type, v, false, true) : null; this.rec.push({ alive: true, bucket, far, cur: bucket, slot: -1, snag: null, variant: v, r: 0 }); this.style(i);
      if (!p.alive) this.down(i, true); this.pose(i, sim.time);
    }
    this.wires.update(this.M, this.ground); this.dirty = true;
    const seen = new Set<string>(); this.warm.length = 0; for (let i = 0; i < n; i++) { const t = props[i].type, k = t + this.rec[i].variant; if (seen.has(k)) continue; seen.add(k); if (!TREES[t]) this.warm.push([t, this.rec[i].variant]); else if (FALL[t] && !seen.has('_snag')) { seen.add('_snag'); this.warm.push(['_snag', 0]); } }
  }
  private ground = (x: number, z: number): number => this.sim.terrain.heightAt(x, z);

  /** Geometri kovası: gerektiğinde kurulur (kırık haller ilk yıkımda). */
  private bucket(type: PropType | '_snag', v: number, broken: boolean, lod = false): Bucket {
    const key = `${type}|${v}|${broken ? 1 : 0}${lod ? '|far' : ''}`; let b = this.buckets.get(key); if (b) return b;
    const seed = hash2(type.length * 131 + type.charCodeAt(0) * 7 + type.charCodeAt(type.length - 1), v, 5) * 1e6 | 0, r = new Rng(seed + 1), cap = type === '_snag' ? Math.max(1, this.props.filter(p => TREES[p.type] && FALL[p.type]).length) : this.count.get(type) ?? 1; const tree = TREES[type];
    if (tree) { const t = tree.fn(r, { detail: this.low || lod ? 0.5 : 1, biome: this.map.biome }, v); b = new Bucket(key, t.geo, this.leaf, cap, this.leafD); b.lift = t.lift; b.bark = t.bark; }
    else {
      const d = SOLIDS[type] ?? SOLIDS.rock_s, night = this.map.time === 'night' || this.map.time === 'dusk'; let g: THREE.BufferGeometry;
      if (broken) { g = d.broken ? d.broken(r, v, night) : FALL[type as PropType] ? d.fn(r, v, false) : crush(d.fn(r, v, night), { sq: 0.55, amp: 0.12, burn: 0.35 }); } else g = d.fn(r, v, night);
      b = new Bucket(key, g, d.mesh ? this.fence : this.solid, cap, d.mesh ? this.fenceD : undefined); b.lift = FALL[type as PropType]?.lift ?? 0;
    }
    this.group.add(b.mesh); this.buckets.set(key, b); return b;
  }
  private style(i: number): void {
    const p = this.props[i], tints = TINTS[p.type]; _c.set(tints ? tints[Math.floor(hash2(p.id, 3, 9) * tints.length)] : leafTint(p.type, this.map.biome, hash2(p.id, 11, 4))); this.T.set([_c.r, _c.g, _c.b], i * 3);
    this.I.set([hash2(p.id, 5, 6), 0.86 + 0.28 * hash2(p.id, 8, 2), 1, 0], i * 4);
  }
  /** Prop yıkıldı. instant: önceden yıkık. */
  private down(i: number, instant = false): void {
    const p = this.props[i], rc = this.rec[i]; if (!rc.alive) return; rc.alive = false; const f = FALL[p.type];
    if (!f) { if (TREES[p.type]) this.I[i * 4 + 1] *= 0.6; else rc.bucket = this.bucket(p.type, rc.variant, true); }
    else { if (TREES[p.type]) rc.snag = this.bucket('_snag', 0, false); else rc.bucket = this.bucket(p.type, rc.variant, true); }
    if (!instant) this.anim.push(i); this.dirty = true;
  }
  /** i. prop'un matrisini hesapla; hareket sürüyorsa true */
  private pose(i: number, time: number): boolean {
    const p = this.props[i], rc = this.rec[i], g = this.ground, sc = p.scale || 1, yaw = (p.type === 'powerpole' ? this.wires?.yaw.get(i) : undefined) ?? p.yaw, c = Math.cos(yaw), s = Math.sin(yaw), al = ALIGN[p.type]; let y: number, pitch = 0, roll = 0, moving = false;
    if (al) {
      const hx = al[0] * sc, hz = al[1] * sc, a = g(p.x + c * hx, p.z + s * hx), b = g(p.x - c * hx, p.z - s * hx); y = (a + b) / 2; pitch = clamp(Math.atan2(a - b, 2 * hx), -0.45, 0.45);
      if (hz > 0) { const d = g(p.x - s * hz, p.z + c * hz), e = g(p.x + s * hz, p.z - c * hz); roll = -clamp(Math.atan2(d - e, 2 * hz), -0.4, 0.4); y = (y * 2 + d + e) / 4; }
    } else { const br = (BASE_R[p.type] ?? 0) * sc; y = g(p.x, p.z); if (br) y = Math.min(y, g(p.x + br, p.z), g(p.x - br, p.z), g(p.x, p.z + br), g(p.x, p.z - br)); }
    _q.setFromEuler(_e.set(roll, -yaw, pitch, 'YZX')); _s.setScalar(sc); _p.set(p.x, y, p.z); const f = rc.alive ? undefined : FALL[p.type]; let sway = 1;
    if (f) {
      const tree = !!TREES[p.type], fy = p.fallYaw, fx = Math.cos(fy), fz = Math.sin(fy), piv = (tree ? 0.42 : 0.12) * sc, H = (rc.bucket.mesh.geometry.boundingBox!.max.y || 5) * sc, L = H * 0.72, t = Math.max(0, time - p.destroyedAt), T = f.T * Math.sqrt(sc);
      const end = clamp(Math.PI / 2 - Math.atan2(g(p.x + fx * L, p.z + fz * L) + rc.bucket.lift * sc - (y + piv), L), 0.6, 1.95), u = t / T; let th: number;
      if (u < 1) { th = end * u * u * (0.25 + 0.75 * u * u); moving = true; sway = 1.6 + u; } else { const k = t - T; th = end - 0.085 * Math.abs(Math.sin(k * Math.PI / 0.36)) * Math.exp(-k * 5.5); moving = k < 1.1; sway = 0.12 + 2.4 * Math.exp(-k * 3.5); if (!moving) th = end; }
      _q2.setFromAxisAngle(_ax.set(fz, 0, -fx), th); _q.premultiply(_q2);
      _m.compose(_p.set(p.x, y, p.z), _q2.setFromEuler(_e.set(0, -yaw, 0, 'YXZ')), _s); if (tree) { const k = clamp(H / 8, 0.55, 1.35) * (p.type === 'oak' ? 1.35 : p.type === 'birch' ? 0.72 : 0.9); _m.scale(_s.set(k, 1, k)); _m.toArray(this.S, i * 16); _s.setScalar(sc); }
      _p.set(0, -piv, 0).applyQuaternion(_q); _p.x += p.x; _p.y += y + piv; _p.z += p.z; rc.r = H;
    } else if (!rc.alive) { // ezilme: kısa oturma
      const k = time - p.destroyedAt; if (k >= 0 && k < 0.45) { moving = true; const e = Math.exp(-k * 9); _s.set(sc * (1 - 0.1 * e), sc * (1 + 0.55 * e * Math.cos(k * 16)), sc * (1 - 0.1 * e)); } if (TREES[p.type]) { _s.y *= 0.42; _s.x *= 1.15; _s.z *= 1.15; }
    }
    _m.compose(_p, _q, _s); _m.toArray(this.M, i * 16); this.I[i * 4 + 2] = sway; return moving;
  }

  update(ctx: FrameCtx): void {
    if (ctx.quality !== this.quality) this.setQuality(ctx.quality);
    this.group.visible = !ctx.underground; if (ctx.underground) return;
    if (this.props.length !== this.rec.length) { this.clear(); this.setup(); }
    const w = this.warm.pop(); if (w) this.bucket(w[0], w[1], w[0] !== '_snag');
    const { props, rec } = this, fx = ctx.focus.x, fz = ctx.focus.z, R = ctx.viewRadius * 1.15 + 14;
    for (let i = 0; i < props.length; i++) if (!props[i].alive && rec[i].alive) this.down(i); // olay kaçsa da yakala
    for (let k = this.anim.length - 1; k >= 0; k--) {
      const i = this.anim[k], p = props[i], rc = rec[i], near = (p.x - fx) ** 2 + (p.z - fz) ** 2 < (R + 12) ** 2;
      const old = !near && ctx.time - p.destroyedAt < 4; if (old) continue; // görünmüyorken güncelleme; süre dolunca son hal bir kez yazılır
      const moving = this.pose(i, ctx.time); if (p.type === 'powerpole') this.wires!.update(this.M, this.ground, i);
      if (!moving) { this.anim[k] = this.anim[this.anim.length - 1]; this.anim.pop(); }
      if (rc.slot >= 0 && !this.dirty) this.write(i, rc);
    }
    const far = ctx.viewRadius > (this.far ? 58 : 64); if (far !== this.far) { this.far = far; this.dirty = true; }
    if (this.dirty || Math.abs(fx - this.cx) + Math.abs(fz - this.cz) > 3 || Math.abs(R - this.cr) > 3) this.cull(fx, fz, R + 4);
    for (const b of this.buckets.values()) if (b.dirty) b.flush();
  }
  private write(i: number, rc: Rec): void { const b = rc.cur; copy(this.M, i * 16, b.mesh.instanceMatrix.array as Float32Array, rc.slot * 16, 16); copy(this.I, i * 4, b.inst.array as Float32Array, rc.slot * 4, 4); b.dirty = true; }
  private cull(x: number, z: number, R: number): void {
    this.cx = x; this.cz = z; this.cr = R - 4; this.dirty = false; for (const b of this.buckets.values()) { if (b.n) b.dirty = true; b.n = 0; }
    const { props, rec } = this;
    for (let i = 0; i < props.length; i++) {
      const p = props[i], rc = rec[i], dx = p.x - x, dz = p.z - z, rr = R + (rc.alive ? 0 : rc.r); rc.slot = -1; if (dx * dx + dz * dz > rr * rr) continue; const b = rc.cur = this.far && rc.far ? rc.far : rc.bucket; if (b.n >= b.cap) continue;
      rc.slot = b.n++; this.write(i, rc); copy(this.T, i * 3, b.tint.array as Float32Array, rc.slot * 3, 3);
      const s = rc.snag; if (s && s.n < s.cap) { const k = s.n++; copy(this.S, i * 16, s.mesh.instanceMatrix.array as Float32Array, k * 16, 16); _c.set(b.bark); s.tint.setXYZ(k, _c.r, _c.g, _c.b); s.dirty = true; }
    }
  }

  onEvent(e: SimEvent, ctx: FrameCtx): void {
    if (e.t === 'propDown') { const i = this.props[e.prop]?.id === e.prop ? e.prop : this.props.findIndex(p => p.id === e.prop); if (i >= 0) this.down(i); }
    else if (e.t === 'terrain') { if (!e.tunnel) this.reseat(e.x0 - 1.5, e.z0 - 1.5, e.x1 + 2.5, e.z1 + 2.5, ctx.time); }
    else if (e.t === 'crater') { const r = e.r * 1.5 + 1; this.reseat(e.x - r, e.z - r, e.x + r, e.z + r, ctx.time); }
  }
  private reseat(x0: number, z0: number, x1: number, z1: number, time: number): void {
    const { props } = this; let pole = false;
    for (let i = 0; i < props.length; i++) { const p = props[i], m = ALIGN[p.type]?.[0] ?? BASE_R[p.type] ?? 0; if (p.x + m < x0 || p.x - m > x1 || p.z + m < z0 || p.z - m > z1) continue; this.pose(i, time); this.dirty = true; if (p.type === 'powerpole') pole = true; }
    if (pole) this.wires!.update(this.M, this.ground);
  }
  /** Taçların seyrelmesi gereken noktalar: ardışık (x, y, z, r); en fazla 12. Her karede çağrılabilir, tahsis yapmaz. */
  setRevealPoints(pts: Float32Array, count: number): void {
    const n = Math.min(count, MAX_REVEAL), u = reveal.uRev.value; for (let i = 0; i < n; i++) u[i].set(pts[i * 4], pts[i * 4 + 1], pts[i * 4 + 2], pts[i * 4 + 3]); reveal.uRevN.value = n;
  }
  setQuality(q: Quality): void {
    this.quality = q; const low = q === 'low'; if (low === this.low) return; this.low = low; if (!this.sim) return;
    this.clear(); this.setup(); // geometri yarıya iner; malzeme aynı kalır, yeniden derleme yok
  }
  private clear(): void { for (const b of this.buckets.values()) b.dispose(); this.buckets.clear(); if (this.wires) { this.wires.mesh.removeFromParent(); this.wires.dispose(); this.wires = null; } }
  dispose(): void { this.clear(); for (const m of [this.solid, this.fence, this.fenceD, this.leaf, this.leafD]) m.dispose(); this.group.removeFromParent(); reveal.uRevN.value = 0; }
}
function copy(a: Float32Array, i: number, b: Float32Array, j: number, n: number): void { for (let k = 0; k < n; k++) b[j + k] = a[i + k]; }
