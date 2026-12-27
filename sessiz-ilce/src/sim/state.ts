// Sim çekirdeği: durum, olaylar, gürültü, çarpanlar, akış alanları.
import { E, TICK, type Cmd, type Crop, type GameTime, type GroundItem, type Input, type ItemInst, type LightSrc, type NewGame, type Player, type Prop, type SandboxOpts, type SimEvent, type SimView, type SkillId, type T2, type Weather, type World, type Zombie } from '../core/types';
import { Rng } from '../core/rng'; import { clamp } from '../core/math'; import { edgeKind, edgeSolid, rebuildBlock, setEdge, newEdge } from '../core/grid';
import { SKILLS, OCCS, TRAITS, xpNeed, PERK_LVLS, type StatKey, type Mods } from '../data/skills'; import { ITEMS } from '../data/items'; import { PROPS } from '../data/props';

/** Sim'e özel zombi alanları */
export interface Zed extends Zombie { cd: number; mem: number; sense: number; stuck: number; cx0: number; cz0: number; cx1: number; cz1: number; group: number; hitDone: boolean; turn: number; far: number; snd: number; bumpT?: number }
export interface Task { name: T2; t: number; dur: number; act: Player['act']; done: () => void; tick?: (dt: number) => void; move?: boolean; noise?: number; snd?: SimEvent; sndEvery?: number }
export interface Field { key: number; rev: number; x0: number; z0: number; n: number; d: Float32Array; used: number }
export const FR = 44; // akış alanı yarıçapı, karo

export class Core implements SimView {
  /** gövdesine yapışan zombi sayısı: oyuncuyu yavaşlatır */ grabs = 0;
  world: World; opts: SandboxOpts; time: GameTime; weather: Weather = { rain: 0, snow: 0, fog: 0, wind: .3, windDir: .6, cloud: .3, temp: 12, thunder: 0, wetGround: 0, snowCover: 0 };
  player!: Player; zombies: Zed[] = []; ground: GroundItem[] = []; lights: LightSrc[] = []; crops: Crop[] = []; fires: { x: number; z: number; r: number; t: number }[] = [];
  power = true; grid = true; water = true; explored: Uint8Array; vis: Uint8Array; rev = { edges: 1, props: 1, trees: 1, block: 1 }; dirtyEdges: number[] = []; dirtyProps: number[] = []; dirtyTrees: number[] = []; noise: { x: number; z: number; r: number; t: number }[] = [];
  events: SimEvent[] = []; rng: Rng; tickN = 0; zid = 1; task?: Task; sleeping = false; cfg: NewGame; mods: Map<string, number> = new Map(); modsT = -1; fields: Field[] = []; buckets = new Map<number, Zed[]>(); propAt = new Map<number, number[]>(); treeAt = new Map<number, number[]>();
  input: Input = { mx: 0, mz: 0, aimX: 0, aimZ: 0, aim: false, fire: false, firePress: false, run: false, crouch: false, shove: false };
  shotCd = 0; burst = 0; aimP = 0; swingHit = false; reloadN = 0; lastShot = -9; heli = { on: false, x: 0, z: 0, vx: 0, vz: 0, t: 0, day: 6 }; wx = { kind: 'clear', until: 0 }; alarms: { x: number; z: number; until: number }[] = []; smokes: { x: number; z: number; r: number; until: number }[] = [];
  constructor(w: World, cfg: NewGame) { this.world = w; this.cfg = cfg; this.opts = cfg.opts; const n = w.N * w.N; this.explored = new Uint8Array(n); this.vis = new Uint8Array(n); this.rng = new Rng(cfg.seed * 31 + 7); const sh = [2, 9, 12, 18][this.opts.startHour ?? 1]; this.time = { t: 0, day: 1, hour: sh, month: [3, 6, 9, 0][this.opts.season ?? 2], date: 12, speed: 1 }; this.index(); }
  index(): void { this.propAt.clear(); for (const p of this.world.props) if (!p.removed) this.addPropAt(p); this.treeAt.clear(); this.world.trees.forEach((t, i) => { const k = this.ck(t.x, t.z); (this.treeAt.get(k) ?? this.treeAt.set(k, []).get(k)!).push(i); }); }
  ck(x: number, z: number): number { return (z >> 2) * 1024 + (x >> 2); }
  addPropAt(p: Prop): void { const d = PROPS[p.kind], r = d ? Math.max(d.w, d.d) / 2 : .5; const seen = new Set<number>(); for (let z = p.z - r; z <= p.z + r + 1; z += 2) for (let x = p.x - r; x <= p.x + r + 1; x += 2) { const k = this.ck(x, z); if (!seen.has(k)) { seen.add(k); (this.propAt.get(k) ?? this.propAt.set(k, []).get(k)!).push(p.id); } } }
  propsNear(x: number, z: number, r: number): Prop[] { const o: Prop[] = [], s = new Set<number>(); for (let j = (z - r) >> 2; j <= (z + r) >> 2; j++) for (let i = (x - r) >> 2; i <= (x + r) >> 2; i++) for (const id of this.propAt.get(j * 1024 + i) ?? []) if (!s.has(id)) { s.add(id); const p = this.world.props[id]; if (p && !p.removed) o.push(p); } return o; }
  /** nesne kutusuna uzaklık */
  propDist(p: Prop, x: number, z: number): number { const d = PROPS[p.kind]; if (!d) return Math.hypot(p.x - x, p.z - z); const a = p.yaw ?? p.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), dx = x - p.x, dz = z - p.z, u = Math.max(0, Math.abs(dx * c + dz * s) - d.w / 2), v = Math.max(0, Math.abs(-dx * s + dz * c) - d.d / 2); return Math.hypot(u, v); }
  ev(e: SimEvent): void { this.events.push(e); }
  msg(tr: string, en: string, tone: 'info' | 'good' | 'bad' | 'warn' = 'info'): void { this.ev({ t: 'msg', text: [tr, en], tone }); }
  say(tr: string, en: string): void { this.ev({ t: 'speech', text: [tr, en] }); }
  get hourDt(): number { return TICK * 24 / (this.opts.dayLen * 60); } // tik başına oyun saati
  // ---- çarpanlar ----
  stat(k: string): number { if (this.modsT < 0) this.calcMods(); return Math.max(.05, 1 + (this.mods.get(k) ?? 0)); }
  calcMods(): void { const m = this.mods; m.clear(); const add = (o?: Mods, n = 1) => { if (o) for (const k in o) m.set(k, (m.get(k) ?? 0) + o[k as StatKey]! * n); }; const p = this.player; add(OCCS.find(o => o.id === p.occ)?.mods); for (const t of p.traits) add(TRAITS.find(x => x.id === t)?.mods); for (const s of SKILLS) { const st = p.skills[s.id]; add(s.per, st.lvl); for (const q of s.perks) if (st.perks.includes(q.id)) add(q.mods); } let warm = 0, carry = 0, slow = 0; for (const k in p.worn) { const w = ITEMS[p.worn[k as 'head']!.id]?.wear; if (!w) continue; carry += w.carry ?? 0; slow += w.slow ?? 0; warm += w.warm; } add({ carry, speed: -slow, run_speed: -slow }); m.set('_warm', warm); const md = p.moods; add({ speed: -.03 * (md.pain ?? 0) - .06 * (md.heavy ?? 0) - .02 * (md.tired ?? 0), melee_dmg: -.08 * (md.winded ?? 0) - .05 * (md.pain ?? 0) - .05 * (md.tired ?? 0) - .04 * (md.hungry ?? 0) + (md.fed ? .08 : 0), gun_spread: .12 * (md.panic ?? 0) + .08 * (md.pain ?? 0) + .1 * (md.drunk ?? 0) + .06 * (md.tired ?? 0), sight: -.06 * (md.tired ?? 0) - .05 * (md.panic ?? 0), end_regen: -.12 * (md.hungry ?? 0) - .1 * (md.sick ?? 0) - .12 * (md.heavy ?? 0), craft_speed: -.05 * (md.sad ?? 0) }); this.modsT = this.time.t; }
  lvl(s: SkillId): number { return this.player.skills[s].lvl; }
  xp(id: SkillId, n: number): void { const s = this.player.skills[id]; if (s.lvl >= 10) return; const pas = id === 'strength' || id === 'fitness' ? .35 : 1; s.xp += n * pas * this.opts.xpMul * s.mul * this.stat('xp'); while (s.lvl < 10 && s.xp >= xpNeed(s.lvl)) { s.xp -= xpNeed(s.lvl); s.lvl++; if (PERK_LVLS.includes(s.lvl)) s.pts++; const d = SKILLS.find(x => x.id === id)!; this.ev({ t: 'ui', k: 'levelup' }); this.msg(`${d.n[0]} ${s.lvl}. seviye${PERK_LVLS.includes(s.lvl) ? '. Yetenek seçebilirsin (K)' : ''}`, `${d.n[1]} level ${s.lvl}${PERK_LVLS.includes(s.lvl) ? '. Perk available (K)' : ''}`, 'good'); this.modsT = -1; } }
  // ---- gürültü ----
  emit(x: number, z: number, r: number, player = true): void {
    r *= this.opts.noiseMul * (player ? this.stat('noise') : 1); if (this.weather.rain > .3) r *= 1 - this.weather.rain * .35; if (r < 1) return; if (player || r > 20) { this.noise.push({ x, z, r, t: this.time.t }); if (this.noise.length > 24) this.noise.shift(); }
    const R = r * this.opts.zHear, bld = this.world.bld[(z | 0) * this.world.N + (x | 0)];
    for (const q of this.zombies) { if (q.state === 'dead' || q.state === 'chase' || q.state === 'attack') continue; const d = Math.hypot(q.x - x, q.z - z); let e = R; if (bld !== this.world.bld[(q.z | 0) * this.world.N + (q.x | 0)]) e *= .72; if (d > e) continue; const j = Math.min(6, d * .15); q.tx = clamp(x + this.rng.r(-j, j), 1, this.world.N - 2); q.tz = clamp(z + this.rng.r(-j, j), 1, this.world.N - 2); if (q.state !== 'down' && q.state !== 'getup' && q.state !== 'stagger' && q.state !== 'bash') q.state = q.legs ? 'investigate' : 'crawl'; q.mem = Math.max(q.mem, 8 + d * .5); q.far = 0; }
  }
  // ---- akış alanı: hedefe giden maliyet. Kapı/pencere/barikat pahalı ama geçilebilir (zombi kırar). ----
  edgeCost(key: number): number { const k = edgeKind(this.world, key); if (k === E.none) return 0; if (k === E.wall || k === E.hedge) return -1; const e = this.world.edges.get(key); if (k === E.low) return 2.5; if (k === E.fence) return -1; if (!e) return k === E.window ? 12 : 10; if (k === E.window) return (e.broken ? 4 : 9 + e.hp / 20) + (e.planks || e.metal ? 6 + e.hp / 25 : 0); if (!edgeSolid(this.world, key)) return 0; return this.opts.zBash ? 8 + e.hp / 30 : -1; }
  fieldsMade = 0; private fT = -1; private fB = 0;
  /** Zombiler için: yakın hedefler aynı alanı paylaşır, tik başına en çok 2 yeni alan kurulur. tol: kabul edilen hedef sapması (karo) */
  fieldFor(tx: number, tz: number, tol: number): Field | null {
    if (this.fT !== this.tickN) { this.fT = this.tickN; this.fB = 2; } const x = tx | 0, z = tz | 0; let b: Field | null = null, bd = tol + .01, st: Field | null = null, sd = Math.max(8, tol * 2); for (const f of this.fields) { const d = Math.max(Math.abs(f.x0 + FR - x), Math.abs(f.z0 + FR - z)); if (f.rev === this.rev.block) { if (d < bd) { bd = d; b = f; } } if (d < sd) { sd = d; st = f; } }
    if (b) { b.used = this.tickN; return b; } if (this.fB > 0) { this.fB--; return this.field(x, z); } if (st) st.used = this.tickN; return st; }
  field(tx: number, tz: number): Field {
    const w = this.world, N = w.N, key = (tz | 0) * N + (tx | 0); let f = this.fields.find(q => q.key === key && q.rev === this.rev.block); if (f) { f.used = this.tickN; return f; }
    this.fieldsMade++; const n = FR * 2 + 1; if (this.fields.length >= 24) { this.fields.sort((a, b) => a.used - b.used); f = this.fields.shift()!; } else f = { key, rev: 0, x0: 0, z0: 0, n, d: new Float32Array(n * n), used: 0 }; f.key = key; f.rev = this.rev.block; f.used = this.tickN; f.x0 = (tx | 0) - FR; f.z0 = (tz | 0) - FR; const d = f.d; d.fill(1e9); this.fields.push(f);
    // Dial kovaları (0.5 adım)
    const Q: number[][] = []; const push = (i: number, c: number) => { const b = (c * 2) | 0; (Q[b] ??= []).push(i); }; const s = FR * n + FR; d[s] = 0; push(s, 0);
    for (let b = 0; b < Q.length && b < 260; b++) { const q = Q[b]; if (!q) continue; for (let qi = 0; qi < q.length; qi++) { const i = q[qi], c = d[i]; if (((c * 2) | 0) < b) continue; const lx = i % n, lz = (i / n) | 0, x = f.x0 + lx, z = f.z0 + lz;
      for (let k = 0; k < 4; k++) { const nx = lx + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = lz + (k === 2 ? 1 : k === 3 ? -1 : 0); if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue; const gx = f.x0 + nx, gz = f.z0 + nz; if (gx < 0 || gz < 0 || gx >= N || gz >= N) continue; const gi = gz * N + gx; if (w.block[gi] || w.ground[gi] === 5 /*su*/) continue; const ek = k === 0 ? gi * 2 + 1 : k === 1 ? (z * N + x) * 2 + 1 : k === 2 ? gi * 2 : (z * N + x) * 2; const ec = (ek & 1 ? w.edgeW : w.edgeN)[ek >> 1] ? this.edgeCost(ek) : 0; if (ec < 0) continue; const nc = c + 1 + ec, j = nz * n + nx; if (nc < d[j] - .01) { d[j] = nc; push(j, nc); } } } }
    return f;
  }
  /** Alan üzerinde bir sonraki karo; out: [x,z] merkez. false: yol yok */
  next(f: Field, x: number, z: number, out: { x: number; z: number; key: number }): boolean { const n = f.n, lx = (x | 0) - f.x0, lz = (z | 0) - f.z0; if (lx < 1 || lz < 1 || lx >= n - 1 || lz >= n - 1) return false; const w = this.world, N = w.N, c = f.d[lz * n + lx]; let best = c, bx = 0, bz = 0; const clear = (dx: number, dz: number) => { const i = (z | 0) * N + (x | 0); const k = dx > 0 ? (i + 1) * 2 + 1 : dx < 0 ? i * 2 + 1 : dz > 0 ? (i + N) * 2 : i * 2; return !(k & 1 ? w.edgeW : w.edgeN)[k >> 1] || !edgeSolid(w, k); };
    for (let k = 0; k < 4; k++) { const dx = k === 0 ? 1 : k === 1 ? -1 : 0, dz = k === 2 ? 1 : k === 3 ? -1 : 0, v = f.d[(lz + dz) * n + lx + dx]; if (v < best) { best = v; bx = dx; bz = dz; } } if (!bx && !bz) return false;
    out.key = clear(bx, bz) ? -1 : (() => { const i = (z | 0) * N + (x | 0); return bx > 0 ? (i + 1) * 2 + 1 : bx < 0 ? i * 2 + 1 : bz > 0 ? (i + N) * 2 : i * 2; })();
    if (out.key < 0) for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const v = f.d[(lz + dz) * n + lx + dx]; if (v < best - .4 && clear(dx, 0) && clear(0, dz) && f.d[lz * n + lx + dx] < 1e8 && f.d[(lz + dz) * n + lx] < 1e8 && Math.abs(f.d[lz * n + lx + dx] - v - 1) < .1 && Math.abs(f.d[(lz + dz) * n + lx] - v - 1) < .1) { best = v; bx = dx; bz = dz; } }
    out.x = (x | 0) + bx + .5; out.z = (z | 0) + bz + .5; return true; }
  // ---- dünya değişimi ----
  edgeChanged(key: number): void { this.rev.edges++; this.rev.block++; this.dirtyEdges.push(key); }
  propChanged(id: number, block = false): void { this.rev.props++; this.dirtyProps.push(id); if (block) { rebuildBlock(this.world); this.rev.block++; } }
  putEdge(key: number, kind: E, hp: number, bld = 0): void { setEdge(this.world, key, kind); if (kind === E.none) this.world.edges.delete(key); else this.world.edges.set(key, newEdge(key, kind, bld, hp)); this.edgeChanged(key); }
  addProp(kind: string, x: number, z: number, rot: number, on = false): Prop { const d = PROPS[kind]; let cont: number | undefined; if (d.cont) { cont = this.world.containers.length; this.world.containers.push({ id: cont, kind: d.cont, items: [], cap: d.cap ?? 20, filled: d.m === 'built', x, z }); } const p: Prop = { id: this.world.props.length, kind, x, z, rot, seed: this.rng.i(0, 999), cont, on, hp: d.hp }; this.world.props.push(p); this.addPropAt(p); this.propChanged(p.id, d.solid); return p; }
  drop(it: ItemInst, x: number, z: number): void { const st = ITEMS[it.id]?.stack; if (st) for (const g of this.ground) if (g.item.id === it.id && Math.hypot(g.x - x, g.z - z) < 1.6 && g.item.n + it.n <= st) { g.item.n += it.n; return; } this.ground.push({ item: it, x: x + this.rng.r(-.3, .3), z: z + this.rng.r(-.3, .3), yaw: this.rng.r(0, 6.28) }); }
  cmd(_c: Cmd): void { }
}
