// Binalar modülü: 32 m parçalı birleşik kabuk + örnekli kapı/pencere/barikat/oyuncu yapıları + kesit durumu.
import * as THREE from 'three';
import { E, type EdgeObj, type SimView, type World } from '../../core/types';
import { hash } from '../../core/rng';
import { PROPS } from '../../data/props';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { INDUSTRIAL, SHOPS, bldLook, type Look } from './palette';
import { Shell } from './shell';
import { bldAt, buildFences, buildWalls, isBuiltEdge, isShopWindow, kindAt, roomAt, structural } from './walls';
import { buildRoof, outline } from './roofs';
import { buildUpper, frontEdge } from './upper';
import { MAXB, bu, fadeTexture, glassMaterial, instDepth, instMaterial, shellDepth, shellMaterial } from './material';
import { BUILT, DOOR, GATE, PANE, WIN, barricadeGeo, builtGeo, doorGeo, gateGeo, glassGeo, windowGeo } from './parts';
import { propGeo } from './props';
import { InstSet } from './instances';
export { ghostMesh } from './ghost';

const CH = 32, INNER = [0x9a8f7a, 0x7a6248, 0xa39c8c, 0x6b5a46, 0x8a8f86], CURT = [0x8a7a62, 0x7a4a40, 0x5d6b66, 0x9a8f78, 0x6a6a7c, 0x84754a];
interface Chunk { x0: number; z0: number; mesh: THREE.Mesh | null; dirty: boolean; blds: number[]; keys: number[] }
const dynamic = (k: E): boolean => k === E.door || k === E.window || k === E.garage || k === E.gate || k === E.built;

export class Buildings implements RenderModule {
  private scene!: THREE.Scene; private w!: World; private sim!: SimView; private M = 0; private chunks: Chunk[] = [];
  private looks: Look[] = []; private shellMat = shellMaterial(); private shellDepth = shellDepth(); private instMat = instMaterial(); private instDepth = instDepth(); private glassMat = glassMaterial();
  private sets!: Record<'door' | 'gate' | 'window' | 'glass' | 'barricade' | 'built', InstSet>; private props = new Map<string, InstSet>();
  private kindN = new Uint8Array(0); private kindW = new Uint8Array(0); private revE = -1; private revP = -1; private nProps = 0; private builtProps: number[] = [];
  private vis: EdgeObj[] = []; private sum = 0; private fx = 1e9; private fz = 1e9; private fr = 0; private fade = new Map<number, number>(); private smallShadow = true;

  init(scene: THREE.Scene, sim: SimView): void {
    this.scene = scene; bu.uFadeT.value ??= fadeTexture(); (bu.uFadeT.value.image.data as Uint8Array).fill(0); bu.uFadeT.value.needsUpdate = true;
    const mk = (g: THREE.BufferGeometry, cap: number) => new InstSet(scene, g, this.instMat, this.instDepth, cap);
    this.sets = { door: mk(doorGeo(), 128), gate: mk(gateGeo(), 32), window: mk(windowGeo(), 256), glass: new InstSet(scene, glassGeo(), this.glassMat, null, 256), barricade: mk(barricadeGeo(), 64), built: mk(builtGeo(), 64) };
    this.load(sim);
  }
  /** Dünya değişti (yeni oyun/kayıt): her şeyi yeniden kur. */
  private load(sim: SimView): void {
    this.sim = sim; const w = this.w = sim.world; for (const c of this.chunks) this.drop(c); this.M = Math.ceil(w.N / CH); this.chunks = []; this.looks = []; this.fade.clear(); (bu.uFadeT.value!.image.data as Uint8Array).fill(0); bu.uFadeT.value!.needsUpdate = true;
    for (let j = 0; j < this.M; j++) for (let i = 0; i < this.M; i++) this.chunks.push({ x0: i * CH, z0: j * CH, mesh: null, dirty: true, blds: [], keys: [] });
    for (const b of w.buildings) if (b) this.chunkAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)?.blds.push(b.id);
    this.kindN = w.edgeN.slice(); this.kindW = w.edgeW.slice(); for (const c of this.chunks) this.scanKeys(c); this.revE = sim.rev.edges; this.revP = -1; this.fx = 1e9; const p = sim.player; for (const c of this.chunks) if (this.dist(c, p.x, p.z) < 44) this.build(c);
  }
  private chunkAt(x: number, z: number): Chunk | undefined { return this.chunks[Math.floor(z / CH) * this.M + Math.floor(x / CH)]; }
  private dist(c: Chunk, x: number, z: number): number { return Math.hypot(Math.max(c.x0 - x, 0, x - c.x0 - CH), Math.max(c.z0 - z, 0, z - c.z0 - CH)); }
  private look = (id: number): Look => this.looks[id] ??= bldLook(this.w.buildings[id]);
  private drop(c: Chunk): void { if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } }
  /** Parçadaki durumlu kenarlar */
  private scanKeys(c: Chunk): void { const w = this.w; c.keys.length = 0; for (let z = c.z0; z < Math.min(w.N, c.z0 + CH); z++) for (let x = c.x0; x < Math.min(w.N, c.x0 + CH); x++) { const i = z * w.N + x; for (const a of [0, 1] as const) { const k = kindAt(w, x, z, a), key = i * 2 + a; if (dynamic(k) || k !== E.none && isBuiltEdge(w, key)) c.keys.push(key); } } }

  private build(c: Chunk): void {
    c.dirty = false; this.drop(c); const s = new Shell(), w = this.w, cx = { w, look: this.look }, x1 = Math.min(w.N, c.x0 + CH), z1 = Math.min(w.N, c.z0 + CH); buildWalls(s, cx, c.x0, c.z0, x1, z1); buildFences(s, cx, c.x0, c.z0, x1, z1);
    for (const id of c.blds) { const b = w.buildings[id], L = this.look(id), ed = outline(w, b); if (!ed.length) continue; buildRoof(s, w, b, L, ed); buildUpper(s, w, b, L, ed, frontEdge(w, ed)); }
    if (s.empty) return; const m = new THREE.Mesh(s.build(), this.shellMat); m.customDepthMaterial = this.shellDepth; m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'bld-chunk'; this.scene.add(m); c.mesh = m;
  }

  update(ctx: FrameCtx): void {
    const s = ctx.sim, f = ctx.focus; if (s.world !== this.w) this.load(s); this.sim = s; bu.uBT.value = ctx.time; bu.uPower.value = s.power ? 1 : 0; this.fades(ctx.dt);
    if (s.rev.edges !== this.revE) { this.revE = s.rev.edges; this.diff(); this.fx = 1e9; }
    if (s.rev.props !== this.revP || s.world.props.length !== this.nProps) { this.revP = s.rev.props; this.nProps = s.world.props.length; this.builtProps = []; s.world.props.forEach((p, i) => { if (PROPS[p.kind]?.m === 'built') this.builtProps.push(i); }); this.fx = 1e9; }
    // parça görünürlüğü ve sırayla kurma
    let near: Chunk | null = null, nd = 1e9; const R = ctx.viewRadius; for (const c of this.chunks) { const d = this.dist(c, f.x, f.z); if (c.mesh) c.mesh.visible = d < R + 14; if (c.dirty && d < R + 30 && d < nd) { nd = d; near = c; } if (c.dirty && d < R + 2) this.build(c); } if (near?.dirty) this.build(near);
    if (Math.abs(f.x - this.fx) + Math.abs(f.z - this.fz) > 4 || Math.abs(R - this.fr) > 3 || this.checksum() !== this.sum) this.refresh(f.x, f.z, R);
  }
  private checksum(): number { let q = 0; for (let i = 0; i < this.vis.length; i++) { const e = this.vis[i]; q += (e.hp + e.hitT * 3.1 + e.openT * 7.7 + (e.open ? 11 : 0) + (e.broken ? 23 : 0) + e.planks * 37 + e.metal * 53 + e.curtain * 71 + (e.locked ? 97 : 0)) * (1 + (i % 13)); } for (const i of this.builtProps) { const p = this.w.props[i]; q += p?.on ? i + 1 : 0; } return q; }
  /** Izgara türlerini kopyayla karşılaştır: duvar değiştiyse parça yeniden kurulur, durumlu kenar listesi tazelenir. */
  private diff(): void {
    const w = this.w; for (const [now, old] of [[w.edgeN, this.kindN], [w.edgeW, this.kindW]] as const) for (let i = 0; i < now.length; i++) { if (now[i] === old[i]) continue; const x = i % w.N, z = (i / w.N) | 0, shell = (k: number) => structural(k) || k === E.fence || k === E.low || k === E.hedge, geo = shell(now[i]) || shell(old[i]); old[i] = now[i]; const c = this.chunkAt(x, z)!; this.scanKeys(c); if (geo) for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) { const q = x + a < 0 || z + b < 0 || x + a >= w.N || z + b >= w.N ? undefined : this.chunkAt(x + a, z + b); if (q) q.dirty = true; } }
  }
  private fades(dt: number): void {
    const cur = env.uInBld.value | 0, d = bu.uFadeT.value!.image.data as Uint8Array; if (cur && !this.fade.has(cur) && cur < MAXB) this.fade.set(cur, 0); let ch = false;
    for (const [id, v] of this.fade) { const t = id === cur ? 1 : 0; if (v === t) { if (!t) this.fade.delete(id); continue; } const n = t ? Math.min(1, v + dt / .32) : Math.max(0, v - dt / .4); this.fade.set(id, n); d[id] = Math.round(n * n * (3 - 2 * n) * 255); ch = true; } if (ch) bu.uFadeT.value!.needsUpdate = true;
  }

  private refresh(fx: number, fz: number, R: number): void {
    this.fx = fx; this.fz = fz; this.fr = R; const S = this.sets, w = this.w, r2 = (R + 12) ** 2; for (const k in S) S[k as keyof typeof S].begin(); this.vis.length = 0;
    for (const c of this.chunks) { if (this.dist(c, fx, fz) > R + 12) continue; for (const key of c.keys) { const i = key >> 1, x = i % w.N, z = (i / w.N) | 0; if ((x - fx) ** 2 + (z - fz) ** 2 < r2) this.edge(key, x, z, (key & 1) as 0 | 1); } }
    for (const k in S) S[k as keyof typeof S].end(); this.sum = this.checksum();
    for (const p of this.props.values()) p.begin(); for (const i of this.builtProps) { const p = w.props[i]; if (!p || p.removed || (p.x - fx) ** 2 + (p.z - fz) ** 2 > r2) continue; let st = this.props.get(p.kind); if (!st) { st = new InstSet(this.scene, propGeo(p.kind), this.instMat, this.instDepth, 16); st.shadow(this.smallShadow); this.props.set(p.kind, st); } st.add(p.x, p.z, -(p.yaw ?? p.rot * Math.PI / 2), 0, 0, 0, p.on ? 3 : 1, -99, false, -99, 0, 0xffffff); } for (const p of this.props.values()) p.end();
  }
  private edge(key: number, x: number, z: number, ax: 0 | 1): void {
    const w = this.w, k = kindAt(w, x, z, ax), e = w.edges.get(key), S = this.sets, bn = ax ? bldAt(w, x - 1, z) : bldAt(w, x, z - 1), bp = bldAt(w, x, z); if (e) this.vis.push(e);
    const mx = ax ? x : x + .5, mz = ax ? z + .5 : z, sd = hash(key, 3), flip = bn && bp ? sd < .5 : !bn && bp > 0, rot = (ax ? Math.PI / 2 : 0) + (flip ? Math.PI : 0), openT = e?.openT ?? -99, hitT = e?.hitT ?? -99, open = !!e?.open, broken = !!e?.broken, dmg = e ? 1 - Math.max(0, Math.min(1, e.hp / (e.maxHp || 1))) : 0, id = bn || bp, L = id ? this.look(id) : null, b = w.buildings[id];
    const put = (s: InstSet, mask: number, col: number) => s.add(mx, mz, rot, bn, bp, ax, mask, openT, open, hitT, dmg, col);
    if (k === E.built || e?.tier !== undefined) { const t = e?.tier ?? 1; put(S.built, k === E.door ? BUILT.door : k === E.low || k === E.fence ? BUILT.fence : t === 0 ? BUILT.stick : t === 2 ? BUILT.metal : BUILT.plank, 0xffffff); if (e && k === E.door) this.bars(e, put, true); return; }
    if (k === E.gate) { put(S.gate, GATE.posts | (broken ? 0 : GATE.iron), 0xffffff); return; }
    if (k === E.garage) { put(S.gate, broken ? GATE.garBroken : GATE.garage, L?.door ?? 0x5a6264); if (e) this.bars(e, put, true); return; }
    if (k === E.door) { const inner = bn > 0 && bp > 0, room = w.rooms[inner ? roomAt(w, x, z) : ax ? roomAt(w, bn ? x - 1 : x, z) : roomAt(w, x, bn ? z - 1 : z)], cell = room?.type === 'cell' || room?.type === 'armory'; const leaf = inner ? (cell ? DOOR.metal : DOOR.inner) : b && SHOPS.has(b.type) && (room?.type === 'shop' || room?.type === 'dining') ? DOOR.shop : b && INDUSTRIAL.has(b.type) ? DOOR.metal : DOOR.outer;
      put(S.door, DOOR.frame | (broken ? DOOR.broken : leaf) | (!broken && !open && e?.locked && !inner && leaf !== DOOR.outer ? DOOR.lock : 0), inner ? (cell ? 0x59605a : INNER[Math.floor(hash(id, 5) * 5)]) : L?.door ?? 0x5e4630); if (e) this.bars(e, put, true); return; }
    if (k === E.window) { const shop = isShopWindow(w, x, z, ax), cur = e?.curtain ?? 0, fr = L?.win ?? 0x9a9484; put(S.window, (shop ? WIN.shop : WIN.frame) | (broken ? (shop ? WIN.shopShards : WIN.shards) : 0), fr); if (cur && !shop) put(S.window, cur === 2 ? WIN.closed : WIN.open, CURT[Math.floor(hash(ax ? w.room[z * w.N + x] : id, 9) * 6)]); if (!broken) put(S.glass, shop ? PANE.shop : PANE.win, 0xffffff); if (e) this.bars(e, put, false); }
  }
  private bars(e: EdgeObj, put: (s: InstSet, m: number, c: number) => void, door: boolean): void { const m = ((1 << Math.min(4, e.planks)) - 1) << (door ? 4 : 0) | ((1 << Math.min(2, e.metal)) - 1) << (door ? 10 : 8); if (m) put(this.sets.barricade, m, 0xffffff); }

  /** Düşükte yalnız kabuk gölge atar (kapı, pencere, barikat, eşya gölgesi kapanır). */
  setQuality(q: Quality): void { this.smallShadow = q !== 'low'; for (const k in this.sets) this.sets[k as keyof typeof this.sets].shadow(this.smallShadow); for (const p of this.props.values()) p.shadow(this.smallShadow); }
  dispose(): void { for (const c of this.chunks) this.drop(c); this.chunks = []; for (const k in this.sets) this.sets[k as keyof typeof this.sets].dispose(); for (const p of this.props.values()) p.dispose(); this.props.clear(); for (const m of [this.shellMat, this.shellDepth, this.instMat, this.instDepth, this.glassMat]) m.dispose(); }
}
