import { DRONE, FACTION, FORT, HUB_RADIUS, JAM_RADIUS, POWER, ROLE, SQUAD, TICK, TRENCH_COST, TUNNEL_COST, VEHICLE, WEAPON, type WeaponDef, TOUGH } from '../core/defs';
import { FOOTPRINT, TUNNEL_Y, toLocal, toWorld, type Slot } from '../core/layout';
import { Rng, angDiff, clamp, hash2 } from '../core/rng';
import { Anim, Stance, Surface, type CapturePoint, type Command, type DroneType, type FactionId, type FortType, type HitKind, type MapData, type MatchConfig, type ModeState, type Pickup, type PlayerState, type PowerId, type Projectile, type ProjectileKind, type Prop, type Role, type SimEvent, type SimView, type Squad, type SquadId, type Structure, type StructureType, type Unit, type VehicleType, type VoiceLine, type WeaponId } from '../core/types';
import { EYE, Nav, TOP, crushable, propTough } from './nav';
import { Terrain } from './terrain';
import { updateSoldier, updateSquad } from './soldier';
import { updateDrone, updateVehicle } from './vehicle';
import { updatePowers, type Strike } from './powers';
import { updateMode, setupMode, type ModeInternal } from './modes';
import { Commander } from './commander';

export type Job =
  | { k: 'drag'; id: number; x: number; z: number; phase: 0 | 1 }
  | { k: 'heal'; id: number; t: number }
  | { k: 'loot'; pid: number; sid: number; uid: number; x: number; z: number; t: number }
  | { k: 'task'; task: Task }
  | { k: 'enter'; sid: number; t: number }
  | { k: 'tunnel'; from: number; to: number; phase: 0 | 1 }
  | { k: 'flee'; until: number }
  | { k: 'fix'; sid: number; uid: number; t: number };

/** Sim içi birim: Unit + özel beyin alanları */
export interface U extends Unit {
  vis: number; seenAt: number[]; path: number[] | null; pi: number; wantPath: boolean; pathAt: number; gx: number; gz: number; hasGoal: boolean; run: boolean;
  sx: number; sz: number; hasStation: boolean; think: number; seeAt: number; job: Job | null;
  fireAt: number; burst: number; reload: number; nadeAt: number; rocketAt: number; act: Anim | -1; actUntil: number; actFn: (() => void) | null;
  duck: boolean; crawl: boolean; peekAt: number; lean: number; tx: number; tz: number; threatT: number; coverAt: number; occK: number; hold: boolean; flank: number; noLosT: number; aimT: number;
  aimX: number; aimZ: number; aimY: number; voiceAt: number; stuck: number; lx: number; lz: number; deployed: number; bleedT: number; scrape: number;
  fire2: number; burst2: number; salvo: number; reverse: boolean; smokeAt: number; homeX: number; homeZ: number; jam: number; dive: boolean; attackS: number; groundX: number; groundZ: number; groundT: number; assT: number; wa: Anim | -1; ps: Stance; quiet: number;
}
export interface S extends Structure { slots: number[]; seen: number; hubAt: number; aliveAt: number; taskOf: Task | null; armedAt: number }
export interface SQ extends Squad { attack: boolean; contactT: number; assaultAt: number; think: number; tasks: Task[]; hold: boolean; yaw: number; garr: number; retreatT: number; tunnelTo: number; stage: number; ai?: { role: string; x: number; z: number; until: number } }
export interface Task { id: number; kind: 'fort' | 'trench' | 'tunnel'; player: number; sid: number; cells: number[]; ci: number; done: boolean; progress: number; endEntrance: boolean }
export interface P extends Projectile { x0: number; y0: number; z0: number; arc: number; T: number; homing: number; wob: number; direct: number; size: number; drop?: number[] }

const FOG_RAYS = 128; const RC = Array.from({ length: FOG_RAYS }, (_, i) => [Math.cos(i / FOG_RAYS * Math.PI * 2), Math.sin(i / FOG_RAYS * Math.PI * 2)]);
const BHP: Record<string, number> = { house_a: 900, house_b: 1300, barn: 700, apartment: 5200, office: 3800, warehouse: 2400, shop: 1500, compound: 1500 };

export class Sim implements SimView {
  tick = 0; time = 0; map: MapData; terrain: Terrain; nav: Nav; rng: Rng;
  units: U[] = []; squads: SQ[] = []; structures: S[] = []; projectiles: P[] = []; pickups: Pickup[] = []; props: Prop[]; points: CapturePoint[]; players: PlayerState[] = []; mode: ModeState; mi: ModeInternal;
  events: SimEvent[] = []; tasks: Task[] = []; strikes: Strike[] = []; commanders: Commander[] = []; rally: { x: number; z: number }[] = [];
  private um = new Map<number, U>(); private sm = new Map<number, S>(); private qm = new Map<number, SQ>(); private uid = 1; private navRects: number[] = []; private navAt = 0;
  private fogs: Uint8Array[] = []; private fogN: Uint8Array[] = []; private fogI: number[] = []; private bucket: U[][]; private bn: number; private pathQ: U[] = [];
  constructor(map: MapData, public cfg: MatchConfig, public headless = false) {
    this.map = map; this.terrain = new Terrain(map); this.nav = new Nav(this.terrain); this.rng = new Rng(cfg.seed || 1);
    this.props = map.props.map((p, i) => ({ id: i, type: p.type, x: p.x, z: p.z, yaw: p.yaw, scale: p.scale ?? 1, alive: true, destroyedAt: 0, fallYaw: 0, seed: hash2(i, 1, 2) }));
    this.points = map.points.map((p, i) => ({ id: i, name: p.name, x: p.x, z: p.z, r: p.r, owner: -1, progress: 0, capturing: -1, contested: false, sector: p.sector, locked: false }));
    this.bn = Math.ceil(map.size / 8); this.bucket = Array.from({ length: this.bn * this.bn }, () => []);
    this.mode = { id: cfg.mode, time: 0, timeLeft: -1, phase: 'play', winner: -1, wave: 0, waves: 0, nextWave: 0, objectives: [], frontIndex: 0, round: 1, rounds: 1, score: [0, 0, 0] };
    this.mi = { pts: 0, nextTick: 0, waveAlive: [], resetAt: 0, winHold: [0, 0, 0], caches: [] };
    [cfg.faction, ...cfg.enemies].slice(0, 3).forEach((f, i) => {
      this.players.push({ id: i, team: i, faction: f, name: FACTION[f].name, human: i === 0, difficulty: cfg.difficulty, supply: 400, supplyRate: 0, command: 30, commandRate: 0, pop: 0, popCap: 70, cooldowns: {}, queue: [], tickets: -1, kills: 0, losses: 0, built: 0, alive: true, hq: -1, color: FACTION[f].color });
      this.fogs.push(new Uint8Array(map.size * map.size)); this.fogN.push(new Uint8Array(map.size * map.size)); this.fogI.push(0); this.rally.push({ x: map.starts[i].x, z: map.starts[i].z });
    });
    for (const b of map.buildings) this.addStructure(b.type, b.x, b.z, b.yaw, -1, 1);
    for (const f of map.forts) this.addStructure(f.type, f.x, f.z, f.yaw, f.side >= 0 && f.side < this.players.length ? f.side : -1, 1);
    this.nav.rebuild(this.props, this.structures, this.units); this.navRects.length = 0;
    setupMode(this); for (let i = 1; i < this.players.length; i++) this.commanders.push(new Commander(this, i));
  }
  // ---------------------------------------------------------------- SimView
  unit(id: number): U | undefined { return this.um.get(id); }
  structure(id: number): S | undefined { return this.sm.get(id); }
  squad(id: number): SQ | undefined { return this.qm.get(id); }
  fog(p: number): Uint8Array { return this.fogs[p]; }
  hostile(a: number, b: number): boolean { return a !== b && a >= 0 && b >= 0 && this.players[a].team !== this.players[b].team; }
  visible(p: number, u: Unit): boolean { return !this.hostile(p, u.player) || ((u as U).vis >> p & 1) === 1 || (!u.alive && this.fogs[p][this.nav.cell(u.x, u.z)] === 2); }
  structureVisible(p: number, s: Structure): boolean { if (s.isBuilding || s.player < 0 && s.type !== 'tunnel' || s.player >= 0 && !this.hostile(p, s.player)) return true; if (s.type === 'mine' || s.type === 'ied' || s.type === 'tunnel') return s.revealed || (s.type === 'tunnel' && this.players[p].faction === 'rebel' && s.player < 0); return ((s as S).seen >> p & 1) === 1; }
  canPlace(p: number, type: FortType, x: number, z: number, yaw: number): boolean {
    const f = FOOTPRINT[type], n = this.nav; const c = Math.cos(yaw), s = Math.sin(yaw), hw = f.w / 2, hd = f.d / 2; if (!n.inside(x, z, 4)) return false;
    if (this.players[p].human && this.fogs[p][n.cell(x, z)] === 0) return false;
    for (let a = -hw; a <= hw + 0.01; a += Math.min(0.8, Math.max(0.3, f.w / 3))) for (let b = -hd; b <= hd + 0.01; b += Math.min(0.8, Math.max(0.3, f.d / 3))) { const k = n.cell(x + a * c - b * s, z + a * s + b * c); if (n.inf[k] || n.sid[k] >= 0) return false; if (type !== 'mine' && type !== 'ied' && this.terrain.dig[k] > 0.5 && type !== 'sandbag' && type !== 'mgnest') return false; }
    if (f.w > 3) { const h = [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].map(([a, b]) => this.terrain.baseHeightAt(x + a * c - b * s, z + a * s + b * c)); if (Math.max(...h) - Math.min(...h) > 1.6) return false; }
    return true;
  }
  // ---------------------------------------------------------------- yardımcılar
  emit(e: SimEvent): void { this.events.push(e); }
  voice(u: U, line: VoiceLine, cd = 6): void { if (u.voiceAt > this.time) return; u.voiceAt = this.time + cd + this.rng.next() * 4; this.emit({ t: 'voice', unit: u.id, line, x: u.x, y: u.y, z: u.z }); }
  floorY(x: number, z: number, layer: number): number { return layer ? this.terrain.baseHeightAt(x, z) + TUNNEL_Y : this.terrain.heightAt(x, z); }
  near(x: number, z: number, r: number, fn: (u: U, d: number) => void, layer: number = -1): void {
    const b = this.bn, x0 = Math.max(0, ((x - r) / 8) | 0), x1 = Math.min(b - 1, ((x + r) / 8) | 0), z0 = Math.max(0, ((z - r) / 8) | 0), z1 = Math.min(b - 1, ((z + r) / 8) | 0);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const B = this.bucket[j * b + i]; for (let q = 0; q < B.length; q++) { const u = B[q]; if (!u.alive || (layer >= 0 && u.layer !== layer)) continue; const d = Math.hypot(u.x - x, u.z - z); if (d <= r) fn(u, d); } }
  }
  eyeY(u: U): number { if (u.kind === 'soldier') return u.y + EYE[u.stance]; if (u.kind === 'drone') return u.y; return u.y + (u.type === 'ugv' ? 0.8 : 2.3); }
  topY(u: U): number { if (u.kind === 'soldier') return u.y + TOP[u.downed ? 2 : u.stance]; if (u.kind === 'drone') return u.y + 0.1; return u.y + (u.type === 'ugv' ? 0.7 : 2); }
  canSee(a: U, b: U): boolean {
    if (a.layer !== b.layer) return false; if (a.garrison >= 0 && a.garrison === b.garrison) return true; if (a.layer) return this.nav.losTunnel(a.x, a.z, b.x, b.z);
    return this.nav.los(a.x, this.eyeY(a), a.z, b.x, this.topY(b), b.z, a.garrison, b.garrison, this.time);
  }
  // ---------------------------------------------------------------- oluşturma
  addStructure(type: StructureType, x: number, z: number, yaw: number, player: number, built = 1): S {
    const f = FOOTPRINT[type], b = !(type in FORT), hp = b ? BHP[type] : FORT[type as FortType].hp; const p = player >= 0 ? this.players[player] : null;
    const s: S = { id: this.uid++, type, isBuilding: b, faction: p?.faction ?? null, player, x, y: this.terrain.baseHeightAt(x, z), z, yaw, w: f.w, d: f.d, hp: built < 1 ? hp * 0.2 : hp, maxHp: hp, built, alive: true, destroyedAt: 0, damage: 0, garrison: [], capture: 0, capturingPlayer: -1, revealed: player < 0, charge: type === 'dronehub' ? 4 : type === 'ammo' ? 1200 : 0, seed: hash2(this.uid, 3, 1), lastHit: -99, slots: f.slots.map(() => -1), seen: 0, hubAt: 0, aliveAt: this.time, taskOf: null, armedAt: this.time + 3 };
    if (type === 'tunnel' && p === null) s.revealed = false;
    this.structures.push(s); this.sm.set(s.id, s); this.dirtyS(s); return s;
  }
  addUnit(kind: U['kind'], type: U['type'], player: number, x: number, z: number, yaw = 0, squad = -1): U {
    const f = this.players[player].faction; const hp = kind === 'soldier' ? ROLE[type as Role].hp : kind === 'vehicle' ? VEHICLE[type as VehicleType].hp : DRONE[type as DroneType].hp; const r = kind === 'soldier' ? ROLE[type as Role] : null;
    const id = this.uid++; const y = this.terrain.heightAt(x, z); const weapon: WeaponId = r ? r.weapon[f] : kind === 'vehicle' ? VEHICLE[type as VehicleType].main ?? 'smg' : 'fpvwar';
    const u: U = {
      id, kind, type, faction: f, player, squad, x, y, z, px: x, py: y, pz: z, yaw, pyaw: yaw, aimYaw: yaw, paimYaw: yaw, aimPitch: 0, speed: 0, hp, maxHp: hp, alive: true, layer: 0, radius: kind === 'soldier' ? 0.35 : kind === 'vehicle' ? VEHICLE[type as VehicleType].radius : 0.3,
      stance: Stance.Stand, anim: Anim.Idle, animTime: 0, deathVariant: 0, deathDir: 0, status: 'idle', downed: false, bleed: 0, suppression: 0, morale: 1, ammo: r?.ammo ?? 9999, maxAmmo: r?.ammo ?? 9999, mag: WEAPON[weapon].mag, grenades: r?.grenades ?? 0, rockets: r?.rockets ?? 0, veterancy: 0, kills: 0, weapon, lastShot: -99, lastHit: -99, garrison: -1, slot: -1, dragging: -1, draggedBy: -1, target: -1, cover: 0, seed: this.rng.next(), track: 0, steer: 0, burning: 0, wreckTime: 0, owner: -1, battery: 1,
      vis: 0, seenAt: [-99, -99, -99], path: null, pi: 0, wantPath: false, pathAt: 0, gx: x, gz: z, hasGoal: false, run: false, sx: x, sz: z, hasStation: false, think: this.time + this.rng.next() * 0.4, seeAt: 0, job: null, fireAt: 0, burst: 0, reload: 0, nadeAt: this.time + 4 + this.rng.next() * 6, rocketAt: 0, act: -1, actUntil: 0, actFn: null, duck: false, crawl: false, peekAt: 0, lean: 0, tx: 0, tz: 0, threatT: -99, coverAt: 0, occK: -1, hold: false, flank: 0, noLosT: 0, aimT: 0, aimX: 0, aimZ: 0, aimY: 0, voiceAt: 0, stuck: 0, lx: x, lz: z, deployed: 0, bleedT: 0, scrape: 0, fire2: 0, burst2: 0, salvo: 0, reverse: false, smokeAt: 0, homeX: x, homeZ: z, jam: 0, dive: false, attackS: -1, groundX: 0, groundZ: 0, groundT: -99, assT: -1, wa: -1, ps: Stance.Crouch, quiet: 0,
    };
    if (kind === 'vehicle' && type === 'mlrs') u.mag = 12; this.units.push(u); this.um.set(id, u); this.emit({ t: 'spawn', unit: id }); return u;
  }
  spawnSquad(player: number, type: SquadId, x: number, z: number, yaw = 0): SQ {
    const d = SQUAD[type], f = this.players[player].faction; const num = this.squads.filter(s => s.player === player).length + 1;
    const q: SQ = { id: this.uid++, player, type, members: [], name: `${d.name}`, veterancy: 0, order: 'idle', ox: x, oz: z, number: num, attack: true, contactT: -99, assaultAt: this.time + 8, think: 0, tasks: [], hold: false, yaw, garr: -1, retreatT: 0, tunnelTo: -1, stage: 0 };
    this.squads.push(q); this.qm.set(q.id, q);
    if (d.vehicle) { const v = VEHICLE[d.vehicle]; const p = this.nav.nearestFree(x, z, v.radius > 1 ? 2 : 1, 0, 24) ?? { x, z }; const u = this.addUnit('vehicle', d.vehicle, player, p.x, p.z, yaw, q.id); u.sx = p.x; u.sz = p.z; q.members.push(u.id); }
    else (d.roles[f] ?? []).forEach((r, i) => { const a = i * 1.2, rad = 1 + i * 0.35; const p = this.nav.nearestFree(x + Math.cos(a) * rad, z + Math.sin(a) * rad) ?? { x, z }; const u = this.addUnit('soldier', r, player, p.x, p.z, yaw, q.id); u.flank = i % 2; u.sx = p.x; u.sz = p.z; q.members.push(u.id); });
    return q;
  }
  dropPickup(x: number, z: number, ammo: number, rockets: number, layer: 0 | 1): void { if (this.pickups.length > 60) this.pickups.shift(); this.pickups.push({ id: this.uid++, x, y: this.floorY(x, z, layer), z, ammo, rockets, alive: true, layer }); }
  // ---------------------------------------------------------------- hareket
  setGoal(u: U, x: number, z: number, run = true): void {
    if (u.hasGoal && Math.hypot(u.gx - x, u.gz - z) < 0.6 && (u.path || u.wantPath)) { u.run = run; return; }
    if (Math.hypot(u.x - x, u.z - z) < 0.25) { u.hasGoal = false; u.path = null; return; }
    u.gx = x; u.gz = z; u.hasGoal = true; u.run = run; u.path = null; if (!u.wantPath) { u.wantPath = true; this.pathQ.push(u); }
  }
  clearGoal(u: U): void { u.hasGoal = false; u.path = null; u.speed = 0; }
  reserve(u: U, x: number, z: number): void { if (u.occK >= 0 && this.nav.occ[u.occK] === u.id) this.nav.occ[u.occK] = -1; u.occK = -1; if (x < 0) return; const k = this.nav.cell(x, z); this.nav.occ[k] = u.id; u.occK = k; }
  private runPaths(): void {
    let budget = 26000; while (this.pathQ.length && budget > 0) {
      const u = this.pathQ.shift()!; u.wantPath = false; if (!u.alive || !u.hasGoal) continue; const before = this.nav.expansions;
      const mode = u.kind === 'vehicle' ? (u.radius > 1.7 ? 2 : 1) : 0; u.path = this.nav.path(u.x, u.z, u.gx, u.gz, mode, u.layer); u.pi = 0; u.pathAt = this.time; if (!u.path) u.hasGoal = false; budget -= this.nav.expansions - before + 40;
    }
  }
  /** Yol boyunca ilerle. true: hâlâ yolda. */
  follow(u: U, dt: number, speed: number, turn = 9): boolean {
    if (!u.hasGoal || !u.path) { u.speed *= 0.6; if (u.speed < 0.1) u.speed = 0; return u.hasGoal; }
    let tx = u.path[u.pi * 2], tz = u.path[u.pi * 2 + 1], dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
    while (d < 0.35) { u.pi++; if (u.pi * 2 >= u.path.length) { u.hasGoal = false; u.path = null; u.speed = 0; return false; } tx = u.path[u.pi * 2]; tz = u.path[u.pi * 2 + 1]; dx = tx - u.x; dz = tz - u.z; d = Math.hypot(dx, dz); }
    const k = this.nav.cell(u.x, u.z); const c = u.layer ? 1 : Math.max(0.8, this.nav.costI[k]); const v = speed / Math.min(4.5, Math.pow(c, 0.75)); u.speed += (v - u.speed) * Math.min(1, dt * 7);
    const want = Math.atan2(dz, dx); u.yaw += clamp(angDiff(u.yaw, want), -turn * dt, turn * dt); const st = Math.min(d, u.speed * dt); u.x += dx / d * st; u.z += dz / d * st;
    if (this.tick % 20 === u.id % 20) { if (Math.hypot(u.x - u.lx, u.z - u.lz) < 0.3) { if (++u.stuck > 2) { u.stuck = 0; const p = this.nav.nearestFree(u.x + this.rng.range(-1, 1), u.z + this.rng.range(-1, 1), 0, u.layer); if (p) { u.x = p.x; u.z = p.z; } u.path = null; if (!u.wantPath) { u.wantPath = true; this.pathQ.push(u); } } } else u.stuck = 0; u.lx = u.x; u.lz = u.z; }
    return true;
  }
  // ---------------------------------------------------------------- savaş
  armorAt(u: U, fx: number, fz: number): number { const v = VEHICLE[u.type as VehicleType]; const a = Math.abs(angDiff(u.yaw, Math.atan2(fz - u.z, fx - u.x))); return a < 0.9 ? v.armor[0] : a < 2.35 ? v.armor[1] : v.armor[2]; }
  suppress(u: U, v: number, fx: number, fz: number): void { if (u.kind !== 'soldier' || !u.alive) return; const c = u.garrison >= 0 ? 0.45 : 1 - u.cover * 0.35; u.suppression = clamp(u.suppression + v * c * (1 - u.veterancy * 0.15), 0, 1); u.tx = fx; u.tz = fz; u.threatT = this.time; }
  /** Doğrudan hasar. */
  hurt(u: U, dmg: number, by: number, fx: number, fz: number, violent = false): void {
    if (!u.alive) return; if (u.kind === 'soldier') dmg *= TOUGH[u.faction]; u.lastHit = this.time; const att = this.um.get(by);
    if (u.kind === 'soldier' && u.garrison < 0) { u.tx = fx; u.tz = fz; u.threatT = this.time; }
    if (u.downed) { u.bleed += dmg / 90; if (u.bleed >= 1) this.kill(u, by, fx, fz, violent); return; }
    u.hp -= dmg; const p = this.players[u.player]; if (p.human && this.time > this.mi.nextTick) { this.mi.nextTick = this.time + 12; this.emit({ t: 'alert', kind: 'attack', player: u.player, x: u.x, z: u.z }); }
    if (u.hp > 0) return; u.hp = 0;
    if (u.kind === 'soldier' && !violent && u.hp > -60 && this.rng.chance(0.55)) {
      u.downed = true; u.bleed = 0; u.bleedT = this.rng.range(32, 46); u.stance = Stance.Prone; u.job = null; this.clearGoal(u); this.leave(u, true); this.release(u); u.deathDir = Math.atan2(u.z - fz, u.x - fx); this.emit({ t: 'downed', unit: u.id, x: u.x, y: u.y, z: u.z });
      this.near(u.x, u.z, 14, o => { if (o.player === u.player && o.kind === 'soldier' && !o.downed) this.voice(o, 'mandown', 5); }); if (att) this.credit(att, 0.5); return;
    }
    this.kill(u, by, fx, fz, violent);
  }
  private release(u: U): void { if (u.dragging >= 0) { const o = this.um.get(u.dragging); if (o) o.draggedBy = -1; u.dragging = -1; } if (u.draggedBy >= 0) { const o = this.um.get(u.draggedBy); if (o) { o.dragging = -1; o.job = null; } u.draggedBy = -1; } }
  credit(a: U, v: number): void { a.kills += v; const n = a.kind === 'vehicle' ? 6 : 3; a.veterancy = a.kills >= n * 3 ? 3 : a.kills >= n * 1.8 ? 2 : a.kills >= n ? 1 : 0; const q = this.qm.get(a.squad); if (q) { let m = 0; for (const i of q.members) m = Math.max(m, this.um.get(i)?.veterancy ?? 0); q.veterancy = m; } }
  kill(u: U, by: number, fx: number, fz: number, violent = false): void {
    if (!u.alive) return; this.release(u); this.leave(u, true); this.reserve(u, -1, -1); u.alive = false; u.hp = 0; u.wreckTime = this.time; u.speed = 0; u.target = -1; const att = this.um.get(by); if (att && this.hostile(att.player, u.player)) { this.credit(att, u.kind === 'vehicle' ? 3 : 1); this.players[att.player].kills++; } if (u.kind !== 'drone') this.players[u.player].losses++;
    if (u.kind === 'soldier') { u.status = 'dead'; u.downed = false; u.anim = Anim.Dead; u.animTime = 0; u.deathVariant = this.rng.int(0, 3); u.deathDir = Math.atan2(u.z - fz, u.x - fx); this.emit({ t: 'death', unit: u.id, x: u.x, y: u.y, z: u.z, violent }); if (u.ammo > 40 || u.rockets > 0) this.dropPickup(u.x + 0.5, u.z + 0.3, Math.min(120, u.ammo), ROLE[u.type as Role].rockets && u.type === 'at' ? Math.min(2, u.rockets) : 0, u.layer); }
    else if (u.kind === 'vehicle') { this.emit({ t: 'wreck', unit: u.id, x: u.x, y: u.y, z: u.z }); this.dirtyNav(u.x, u.z, u.radius * 1.6); u.burning = 50; if (u.type === 'ugv') this.explode(u.x, u.y + 0.4, u.z, 'ugvbomb', u.player, u.id, 'ied', 5, 0); else this.explode(u.x, u.y + 1, u.z, null, u.player, -1, 'cookoff', u.type === 'tank' ? 4.5 : 3, 0, 4.5, 70); const s = this.qm.get(u.squad); if (s && this.players[u.player].human) this.emit({ t: 'alert', kind: 'squadlost', player: u.player, x: u.x, z: u.z }); }
    else this.emit({ t: 'explosion', kind: 'fpv', size: 0.5, x: u.x, y: u.y, z: u.z, surface: Surface.Grass, layer: 0 });
    const q = this.qm.get(u.squad); if (q) { q.members = q.members.filter(i => i !== u.id); if (u.kind === 'soldier') { for (const i of q.members) { const m = this.um.get(i)!; m.morale = Math.max(0.2, m.morale - 0.1); } if (!q.members.length && this.players[u.player].human) this.emit({ t: 'alert', kind: 'squadlost', player: u.player, x: u.x, z: u.z }); } }
  }
  /** Tek mermi. */
  bullet(u: U, w: WeaponDef, tgt: U | null, tx: number, ty: number, tz: number, accMul: number, ox = 0, oz = 0): void {
    const r = this.rng, sy = this.eyeY(u) - (u.kind === 'soldier' ? 0.12 : 0.15), sx = u.x + ox, sz = u.z + oz; let hit: HitKind = 'none', hx = tx, hy = ty, hz = tz; const d = Math.hypot(tx - sx, tz - sz);
    if (tgt) {
      const cv = tgt.kind === 'soldier' ? (tgt.garrison >= 0 ? this.garrCover(tgt) : this.nav.coverAt(tgt.x, tgt.z, sx, sz)) : 0; const q = d / w.range; let p = w.acc * (1.55 - 1.25 * q) * accMul;
      if (tgt.kind === 'soldier') { p *= (1 - cv * 0.82) * (tgt.stance === Stance.Prone ? 0.55 : tgt.stance === Stance.Crouch ? 0.78 : 1) * (tgt.speed > 2.2 ? 0.68 : 1); if (tgt.duck) p *= 0.45; if (tgt.garrison >= 0 && tgt.garrison === u.garrison) p = 0.4; } else if (tgt.kind === 'vehicle') p = Math.min(0.95, p * 2.4); else p *= 0.12;
      if (r.next() < p) {
        if (tgt.kind === 'vehicle') { hit = 'armor'; const a = this.armorAt(tgt, sx, sz); const k = clamp((w.pen - a) * 0.6 + 0.75, 0, 1); hx += r.range(-1, 1); hz += r.range(-1, 1); if (k > 0.05) this.hurt(tgt, w.dmg * k * r.range(0.7, 1.2), u.id, sx, sz); else { tgt.lastHit = this.time; tgt.tx = sx; tgt.tz = sz; tgt.threatT = this.time; } }
        else { hit = 'flesh'; this.hurt(tgt, w.dmg * r.range(0.65, 1.55), u.id, sx, sz, w.pen > 2 && r.chance(0.6)); }
      } else { const e = 0.5 + q * 1.6; hx += r.gauss() * e; hz += r.gauss() * e; const s = 1 + r.next() * 4 / Math.max(4, d); hx = sx + (hx - sx) * s; hz = sz + (hz - sz) * s; hy = this.floorY(hx, hz, u.layer) + (r.chance(0.5) ? 0 : r.range(0, 0.9)); hit = cv > 0.55 && r.chance(0.5) ? (tgt.garrison >= 0 ? 'wall' : 'sandbag') : 'ground'; if (hit !== 'ground') { hx = tx - (tx - sx) / d * 0.6; hz = tz - (tz - sz) / d * 0.6; hy = ty; } else if (this.terrain.surfaceAt(hx, hz) === Surface.Water) hit = 'water'; if (tgt.garrison >= 0) { const s = this.sm.get(tgt.garrison); if (s) s.lastHit = this.time; } }
      if (w.splash) this.splash(hx, hy, hz, w.splash, w.splashDmg!, w.pen, u.player, u.id, u.layer, tgt.id);
      this.near(hx, hz, 3, (o, dd) => { if (this.hostile(o.player, u.player)) this.suppress(o, w.supp * (1 - dd / 4), sx, sz); }, u.layer);
    } else { hx += r.gauss() * 1.6; hz += r.gauss() * 1.6; hy = this.floorY(hx, hz, u.layer) + r.range(0, 1); hit = r.chance(0.6) ? 'ground' : 'none'; this.near(hx, hz, 3.5, (o, dd) => { if (this.hostile(o.player, u.player)) { this.suppress(o, w.supp * 1.15 * (1 - dd / 5), sx, sz); if (dd < 0.5 && r.chance(0.1)) this.hurt(o, w.dmg * 0.8, u.id, sx, sz); } }, u.layer); if (w.splash) this.splash(hx, hy, hz, w.splash, w.splashDmg!, w.pen, u.player, u.id, u.layer, -1); }
    u.lastShot = this.time; const m = u.mag; this.emit({ t: 'shot', weapon: w.id, unit: u.id, faction: u.faction, x: sx, y: sy, z: sz, tx: hx, ty: hy, tz: hz, hit, tracer: w.tracer > 0 && (w.tracer === 1 || m % w.tracer === 0), layer: u.layer });
  }
  garrCover(u: U): number { const s = this.sm.get(u.garrison); if (!s) return 0; const base = s.type === 'bunker' ? 0.9 : s.type === 'mgnest' ? 0.72 : u.slot >= 0 && FOOTPRINT[s.type].slots[u.slot]?.kind === 'roof' ? 0.6 : 0.76; return base * (1 - s.damage * 0.35); }
  private splash(x: number, y: number, z: number, r: number, dmg: number, pen: number, player: number, by: number, layer: number, skip: number, extra = 1): void {
    const trench = !layer && this.terrain.dig[this.nav.cell(x, z)] > 0.5;
    this.near(x, z, r + 2, (o, d) => {
      if (o.id === skip) return; const e = Math.max(0, d - o.radius); if (e > r || (o.kind === 'drone' && Math.abs(o.y - y) > r)) return; let k = 1 - e / r; k = k * (0.35 + 0.65 * k) * extra; const own = !this.hostile(o.player, player); if (own) k *= 0.55;
      if (o.kind === 'soldier') { if (o.garrison >= 0) k *= o.garrison >= 0 && this.sm.get(o.garrison)?.type === 'bunker' ? 0.05 : 0.3; else { const it = !layer && this.terrain.dig[this.nav.cell(o.x, o.z)] > 0.5; if (it && !trench) k *= 0.22; else if (it && trench) k *= 1.1; else k *= 1 - this.nav.coverAt(o.x, o.z, x, z) * 0.5; if (o.stance === Stance.Prone || o.downed) k *= 0.6; } const v = dmg * k * this.rng.range(0.7, 1.25); if (v > 3) this.hurt(o, v, by, x, z, v > 85); this.suppress(o, 0.25 + 0.6 * (1 - e / r), x, z); }
      else if (o.kind === 'vehicle') { const a = VEHICLE[o.type as VehicleType].armor[2] * 0.8; const v = dmg * k * clamp((pen - a) * 0.35 + 0.5, 0, 1); if (v > 4) this.hurt(o, v, by, x, z); } else this.hurt(o, dmg * k, by, x, z);
    }, layer);
  }
  explode(x: number, y: number, z: number, wid: WeaponId | null, player: number, by: number, kind: 'frag' | 'he' | 'at' | 'ied' | 'fpv' | 'bomb' | 'missile' | 'cookoff', size: number, layer: 0 | 1 = 0, r0?: number, d0?: number, direct = -1): void {
    const w = wid ? WEAPON[wid] : null, r = r0 ?? w?.splash ?? 3, dmg = d0 ?? w?.splashDmg ?? 60, pen = w?.pen ?? 1; this.emit({ t: 'explosion', kind, size, x, y, z, surface: this.terrain.surfaceAt(x, z), layer });
    this.splash(x, y, z, r, dmg, pen, player, by, layer, direct);
    if (layer) return; const gy = this.terrain.heightAt(x, z);
    if (size >= 1.6 && y < gy + 2.5) { const cr = clamp(r * 0.3, 0.7, 5), dep = clamp(size * 0.16, 0.2, 1.4); if (this.nav.sid[this.nav.cell(x, z)] < 0) { const b = this.terrain.addCrater(x, z, cr, dep); this.emit({ t: 'crater', x, z, r: cr, depth: dep }); this.emit({ t: 'terrain', x0: b[0], z0: b[1], x1: b[2], z1: b[3], tunnel: false }); this.dirtyNav((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[2] - b[0]) / 2 + 1); } }
    for (const s of this.structures) { if (!s.alive || Math.abs(s.x - x) > 24 + r || Math.abs(s.z - z) > 24 + r) continue; const l = toLocal(s.x, s.z, s.yaw, x, z), dx = Math.max(0, Math.abs(l.x) - s.w / 2), dz = Math.max(0, Math.abs(l.z) - s.d / 2), d = Math.hypot(dx, dz); if (d > r) continue; const own = s.player >= 0 && !this.hostile(s.player, player); let v = (dmg * 1.5 + (w?.dmg ?? 0) * (d < 0.6 ? 0.55 : 0)) * (1 - d / r) * (own ? 0.4 : 1); if (s.type === 'bunker') v *= pen >= 7 ? 0.7 : 0.35; if (s.isBuilding) v *= 0.9; this.hurtStruct(s, v, by, x, y, z); }
    const pr = r * 0.62; for (const p of this.props) { if (!p.alive) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < pr && size >= propTough(p.type) * 0.75) this.downProp(p, Math.atan2(p.z - z, p.x - x)); }
  }
  /** Hareket ızgarasında değişen daireyi işaretle; birkaç tick'te bir toplu işlenir. Çakışan pencereler birleşir. */
  dirtyNav(x: number, z: number, r: number): void {
    let x0 = Math.floor(x - r) - 1, z0 = Math.floor(z - r) - 1, x1 = Math.ceil(x + r) + 1, z1 = Math.ceil(z + r) + 1; const q = this.navRects;
    for (let i = 0; i < q.length; i += 4) if (q[i] <= x1 && q[i + 2] >= x0 && q[i + 1] <= z1 && q[i + 3] >= z0) { x0 = Math.min(x0, q[i]); z0 = Math.min(z0, q[i + 1]); x1 = Math.max(x1, q[i + 2]); z1 = Math.max(z1, q[i + 3]); q.splice(i, 4); i = -4; }
    q.push(x0, z0, x1, z1);
  }
  dirtyS(s: S): void { this.dirtyNav(s.x, s.z, Math.hypot(s.w, s.d) / 2 + 0.3); }
  private flushNav(): void { const q = this.navRects; for (let i = 0; i < q.length; i += 4) this.nav.rebuild(this.props, this.structures, this.units, q[i], q[i + 1], q[i + 2], q[i + 3]); q.length = 0; this.navAt = this.tick; }
  downProp(p: Prop, yaw: number): void { p.alive = false; p.destroyedAt = this.time; p.fallYaw = yaw; this.emit({ t: 'propDown', prop: p.id }); this.dirtyNav(p.x, p.z, 6 * p.scale); }
  hurtStruct(s: S, v: number, by: number, x: number, y: number, z: number): void {
    if (!s.alive || v < 1 || (s.type === 'hq' && this.mode.id === 'frontlines')) return; s.hp -= v; s.lastHit = this.time; s.damage = clamp(1 - s.hp / s.maxHp, 0, 1); s.revealed = true; this.emit({ t: 'structHit', structure: s.id, x, y, z, big: v > 150 });
    if (s.type === 'hq' && s.player >= 0 && this.players[s.player].human && this.rng.chance(0.2)) this.emit({ t: 'alert', kind: 'hq', player: s.player, x: s.x, z: s.z });
    if (s.isBuilding && v > 120) for (const id of [...s.garrison]) { const g = this.um.get(id); if (g && this.rng.chance(0.4)) this.hurt(g, v * 0.16 * this.rng.next(), by, x, z); }
    if (s.hp <= 0) this.destroyStruct(s, by);
  }
  destroyStruct(s: S, by = -1): void {
    if (!s.alive) return; s.alive = false; s.hp = 0; s.damage = 1; s.destroyedAt = this.time; this.dirtyS(s); for (const id of [...s.garrison]) { const g = this.um.get(id); if (!g) continue; this.leave(g, true); if (this.rng.chance(s.isBuilding ? 0.6 : 0.35)) this.hurt(g, 150, by, s.x, s.z, true); else this.hurt(g, 45, by, s.x, s.z); }
    if (s.isBuilding) { this.emit({ t: 'collapse', structure: s.id, x: s.x, y: s.y, z: s.z }); const n = this.nav.n, R = Math.hypot(s.w, s.d) / 2; for (let j = Math.floor(s.z - R); j <= s.z + R; j++) for (let i = Math.floor(s.x - R); i <= s.x + R; i++) { if (i < 0 || j < 0 || i >= n || j >= n) continue; const l = toLocal(s.x, s.z, s.yaw, i + 0.5, j + 0.5); if (Math.abs(l.x) < s.w / 2 + 0.8 && Math.abs(l.z) < s.d / 2 + 0.8) this.terrain.surface[j * n + i] = Surface.Rubble; } this.emit({ t: 'terrain', x0: Math.max(0, Math.floor(s.x - R)), z0: Math.max(0, Math.floor(s.z - R)), x1: Math.min(n - 1, Math.ceil(s.x + R)), z1: Math.min(n - 1, Math.ceil(s.z + R)), tunnel: false }); }
    else if (s.type === 'ammo') this.explode(s.x, s.y + 0.6, s.z, null, s.player, by, 'cookoff', 4.5, 0, 7, 130);
    const a = this.um.get(by); if (a && s.player >= 0 && this.hostile(a.player, s.player)) this.credit(a, 1);
  }
  /** Mermi/roket/havan fırlat. */
  launch(kind: ProjectileKind, wid: WeaponId | null, player: number, by: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, o: { speed?: number; arc?: number; homing?: number; size?: number; layer?: 0 | 1; direct?: number; quiet?: boolean; T?: number } = {}): P {
    const w = wid ? WEAPON[wid] : null, d = Math.hypot(tx - x, tz - z), sp = o.speed ?? w?.speed ?? 30, T = o.T ?? Math.max(0.12, d / sp); const f = this.players[player].faction;
    const p: P = { id: this.uid++, kind, faction: f, player, x, y, z, px: x, py: y, pz: z, vx: (tx - x) / T, vy: (ty - y) / T, vz: (tz - z) / T, tx, ty, tz, age: 0, life: T, alive: true, weapon: wid, source: by, layer: o.layer ?? 0, x0: x, y0: y, z0: z, arc: o.arc ?? 0, T, homing: o.homing ?? -1, wob: this.rng.next() * 6, direct: o.direct ?? -1, size: o.size ?? 1 };
    p.vy += 4 * p.arc / T; this.projectiles.push(p); if (!o.quiet && wid) { const l = Math.hypot(p.vx, p.vy, p.vz) || 1; this.emit({ t: 'launch', weapon: wid, unit: by, x, y, z, dx: p.vx / l, dy: p.vy / l, dz: p.vz / l, layer: p.layer }); } return p;
  }
  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue; p.px = p.x; p.py = p.y; p.pz = p.z; p.age += dt; let t = Math.min(1, p.age / p.T);
      if (p.homing >= 0) { const h = this.um.get(p.homing); if (h?.alive) { p.tx = h.x; p.tz = h.z; p.ty = h.y + (h.kind === 'vehicle' ? 1.1 : 0.5); } }
      const nx = p.x0 + (p.tx - p.x0) * t, nz = p.z0 + (p.tz - p.z0) * t; let ny = p.y0 + (p.ty - p.y0) * t + 4 * p.arc * t * (1 - t); if (p.kind === 'ballistic') ny = p.ty + 170 * (1 - t) * (1 - t * 0.35);
      p.x = nx; p.y = ny; p.z = nz; if (p.kind === 'rocket' || p.kind === 'atgm') { const a = Math.sin(p.age * 9 + p.wob) * 0.12 * Math.min(1, p.age * 3) * (1 - t); p.y += a; } p.vx = (p.x - p.px) / dt; p.vy = (p.y - p.py) / dt; p.vz = (p.z - p.pz) / dt;
      if (p.kind === 'jet') { if (p.drop?.length && t >= p.drop[0]) { p.drop.shift(); this.launch('bomb', 'jetbomb', p.player, -1, p.x, p.y, p.z, p.x + p.vx * 0.28 + this.rng.range(-1.6, 1.6), this.terrain.heightAt(p.x, p.z), p.z + p.vz * 0.28 + this.rng.range(-1.6, 1.6), { T: 1.15, size: 6.5, quiet: true }); } if (t >= 1) p.alive = false; continue; }
      if (t < 1 && (p.kind === 'rocket' || p.kind === 'shell' || p.kind === 'atgm') && p.age > 0.1) { const k = this.nav.cell(p.x, p.z), si = this.nav.sid[k]; const src = this.um.get(p.source); if (this.nav.obH[k] > 1.4 && p.y < this.nav.ground[k] + this.nav.obH[k] && (si < 0 || si !== src?.garrison) && t < 0.94) { t = 1; p.tx = p.x; p.ty = p.y; p.tz = p.z; p.direct = -1; } }
      if (t >= 1) { p.alive = false; this.impact(p); }
    }
    if (this.tick % 40 === 0) this.projectiles = this.projectiles.filter(p => p.alive);
  }
  private impact(p: P): void {
    if (p.kind === 'smoke') { this.nav.smokes.push({ x: p.tx, z: p.tz, y: p.ty, r: 5.2, until: this.time + 20 }); this.emit({ t: 'smoke', x: p.tx, y: p.ty, z: p.tz, r: 5.2, dur: 20 }); return; }
    const w = p.weapon ? WEAPON[p.weapon] : null; const dt = p.direct >= 0 ? this.um.get(p.direct) : undefined; let direct = -1;
    if (dt?.alive && w && w.dmg && Math.hypot(dt.x - p.tx, dt.z - p.tz) < dt.radius + 1.2) { direct = dt.id; if (dt.kind === 'vehicle') { const a = this.armorAt(dt, p.x0, p.z0); const k = clamp((w.pen - a) * 0.45 + 0.55, 0.06, 1); this.hurt(dt, w.dmg * k * this.rng.range(0.75, 1.15), p.source, p.x0, p.z0); } else this.hurt(dt, 140, p.source, p.x0, p.z0, true); }
    const kind = p.kind === 'grenade' ? 'frag' : p.kind === 'rocket' || p.kind === 'atgm' ? 'at' : p.kind === 'bomb' ? 'bomb' : p.kind === 'ballistic' ? 'missile' : 'he'; const y = Math.max(p.ty, p.layer ? p.ty : this.terrain.heightAt(p.tx, p.tz)) + 0.2; this.explode(p.tx, y, p.tz, p.weapon, p.player, p.source, kind, p.size, p.layer, undefined, undefined, direct);
  }
  // ---------------------------------------------------------------- garnizon / tünel
  slotDef(s: S, i: number): Slot { return FOOTPRINT[s.type].slots[i]; }
  slotWorld(s: S, i: number): { x: number; y: number; z: number; yaw: number } { const d = this.slotDef(s, i), w = toWorld(s.x, s.z, s.yaw, d.x, d.z); return { x: w.x, y: s.y + d.y, z: w.z, yaw: d.yaw + s.yaw }; }
  doorPos(s: S): { x: number; z: number } { const l = s.isBuilding ? { x: 0, z: s.d / 2 + 1 } : s.type === 'tunnel' ? { x: 0, z: 0 } : { x: -s.w / 2 - 0.9, z: 0 }; const w = toWorld(s.x, s.z, s.yaw, l.x, l.z); return this.nav.nearestFree(w.x, w.z, 0, 0, 5) ?? w; }
  freeSlot(s: S, tx = NaN, tz = NaN, cur = -1): number { let b = -1, bs = -1e9; for (let i = 0; i < s.slots.length; i++) { if (s.slots[i] >= 0 && i !== cur) continue; const w = this.slotWorld(s, i); let sc = this.rng.next() * 0.5 + (i === cur ? 0.6 : 0); if (!isNaN(tx)) { const a = Math.abs(angDiff(w.yaw, Math.atan2(tz - w.z, tx - w.x))); sc += (1.6 - a) * 2; } const k = this.slotDef(s, i).kind; if (k === 'door') sc -= 1.2; if (s.type === 'mgnest' && i === 0) sc += 4; if (k === 'window') sc += Math.min(2, w.y - s.y > 2 ? 0.8 : 0); if (sc > bs) { bs = sc; b = i; } } return b; }
  enter(u: U, s: S): boolean { const i = this.freeSlot(s, u.threatT > this.time - 10 ? u.tx : NaN, u.tz); if (i < 0) return false; this.leave(u, true); s.slots[i] = u.id; s.garrison.push(u.id); u.garrison = s.id; u.slot = i; this.clearGoal(u); this.reserve(u, -1, -1); if (!s.isBuilding && s.player < 0) { s.player = u.player; s.faction = u.faction; } if (s.type === 'mgnest' && i === 0) { u.mag = 120; u.reload = 0; } this.emit({ t: 'garrison', structure: s.id, unit: u.id, enter: true }); return true; }
  leave(u: U, force = false): void { if (u.garrison < 0) return; const s = this.sm.get(u.garrison); if (s) { if (s.slots[u.slot] === u.id) s.slots[u.slot] = -1; s.garrison = s.garrison.filter(i => i !== u.id); const d = this.doorPos(s); u.x = d.x + this.rng.range(-0.6, 0.6); u.z = d.z + this.rng.range(-0.6, 0.6); u.y = this.terrain.heightAt(u.x, u.z); u.px = u.x; u.py = u.y; u.pz = u.z; this.emit({ t: 'garrison', structure: s.id, unit: u.id, enter: false }); } u.garrison = -1; u.slot = -1; u.mag = Math.min(u.mag, WEAPON[u.weapon].mag); }
  entrances(): S[] { return this.structures.filter(s => s.type === 'tunnel' && s.alive && s.built >= 1); }
  nearestEntrance(x: number, z: number, p: number): S | null { let b: S | null = null, bd = 1e9; for (const s of this.entrances()) { if (s.player >= 0 && this.hostile(s.player, p) && !s.revealed) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s; } } return b; }
  carve(x: number, z: number, r = 1): void { const n = this.nav.n, T = this.terrain.tunnel; let any = false; for (let j = Math.floor(z - r); j < z + r; j++) for (let i = Math.floor(x - r); i < x + r; i++) if (i > 3 && j > 3 && i < n - 4 && j < n - 4 && !T[j * n + i]) { T[j * n + i] = 1; any = true; } if (any) this.emit({ t: 'terrain', x0: Math.max(0, Math.floor(x - r)), z0: Math.max(0, Math.floor(z - r)), x1: Math.min(n - 1, Math.ceil(x + r)), z1: Math.min(n - 1, Math.ceil(z + r)), tunnel: true }); }
  /** Yeni girişi en yakın ağa bağla. */
  linkTunnel(s: S): void { this.carve(s.x, s.z, 2); const n = this.nav.n, T = this.terrain.tunnel; let bx = -1, bz = 0, bd = 70; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (T[j * n + i]) { const d = Math.hypot(i + 0.5 - s.x, j + 0.5 - s.z); if (d > 3.6 && d < bd) { bd = d; bx = i + 0.5; bz = j + 0.5; } } if (bx < 0) return; const steps = Math.ceil(bd * 1.5), nx = -(bz - s.z) / bd, nz = (bx - s.x) / bd, amp = this.rng.range(-3, 3); for (let i = 0; i <= steps; i++) { const t = i / steps, b = Math.sin(t * Math.PI) * amp; this.carve(s.x + (bx - s.x) * t + nx * b, s.z + (bz - s.z) * t + nz * b, 1); } }
  finishTask(t: Task): void { t.done = true; }
  finishFort(s: S): void { s.built = 1; s.hp = s.maxHp; s.damage = 0; s.taskOf = null; s.armedAt = this.time + 2.5; this.dirtyS(s); if (s.type === 'tunnel') this.linkTunnel(s); this.players[s.player].built++; this.emit({ t: 'built', structure: s.id, player: s.player }); }
  // ---------------------------------------------------------------- komutlar
  issue(c: Command): void {
    const t = this.time; const own = (ids: number[]) => ids.map(i => this.um.get(i)).filter((u): u is U => !!u && u.alive && u.kind !== 'drone');
    const squadsOf = (us: U[]) => { const m = new Map<SQ, U[]>(); for (const u of us) { const q = this.qm.get(u.squad); if (q) { let a = m.get(q); if (!a) m.set(q, a = []); a.push(u); } } return m; };
    const free = (u: U) => { if (u.job?.k === 'drag') { const o = this.um.get(u.dragging); if (o) o.draggedBy = -1; u.dragging = -1; } u.job = null; u.attackS = -1; u.groundT = -1; u.deployed = 0; u.scrape = 0; if (u.act !== Anim.Throw) { u.act = -1; u.actFn = null; } };
    switch (c.c) {
      case 'move': {
        const m = squadsOf(own(c.units)); let i = 0; const cnt = m.size; const cx = own(c.units); if (!cx.length) return; let mx = 0, mz = 0; for (const u of cx) { mx += u.x; mz += u.z; } mx /= cx.length; mz /= cx.length; const yaw = c.yaw ?? Math.atan2(c.z - mz, c.x - mx);
        for (const [q, us] of m) { const off = (i - (cnt - 1) / 2) * 7.5; i++; const x = c.x - Math.sin(yaw) * off, z = c.z + Math.cos(yaw) * off; q.order = c.attack ? 'attackMove' : 'move'; q.attack = !!c.attack; q.ox = x; q.oz = z; q.yaw = yaw; q.hold = false; q.garr = -1; q.tunnelTo = -1; q.stage = 0; q.assaultAt = t + 5; q.tasks = us.length === q.members.length ? [] : q.tasks; for (const u of us) { if (u.downed) continue; free(u); this.leave(u); u.hold = false; } this.assignStations(q, us.filter(u => !u.downed), x, z, yaw, c.layer); const v = us.find(u => !u.downed); if (v && this.players[q.player].human) this.voice(v, c.attack ? 'attack' : 'move', 3); } break;
      }
      case 'attack': for (const u of own(c.units)) { if (u.downed) continue; free(u); u.hold = false; if (c.structure) { u.attackS = c.target; const s = this.sm.get(c.target); if (s) { const q = this.qm.get(u.squad); if (q) { q.order = 'attack'; q.ox = s.x; q.oz = s.z; q.attack = true; } } } else { u.target = c.target; u.aimT = t + 6; const o = this.um.get(c.target), q = this.qm.get(u.squad); if (o && q) { q.order = 'attack'; q.attack = true; q.ox = o.x; q.oz = o.z; } } const w = WEAPON[u.weapon], o: { x: number; z: number } | undefined = c.structure ? this.sm.get(c.target) : this.um.get(c.target); if (o) { const d = Math.hypot(o.x - u.x, o.z - u.z), R = (u.type === 'at' && u.rockets > 0 ? 40 : u.type === 'mortar' ? 110 : w.range * 0.8); if (d > R && u.garrison < 0) { const k = (d - R) / d; u.sx = u.x + (o.x - u.x) * k; u.sz = u.z + (o.z - u.z) * k; u.hasStation = true; this.setGoal(u, u.sx, u.sz); } } } break;
      case 'stop': for (const [q, us] of squadsOf(own(c.units))) { q.order = 'idle'; q.tasks = []; let x = 0, z = 0; for (const u of us) { free(u); this.clearGoal(u); u.sx = u.x; u.sz = u.z; u.hasStation = true; x += u.x; z += u.z; } q.ox = x / us.length; q.oz = z / us.length; } break;
      case 'hold': for (const [q, us] of squadsOf(own(c.units))) { q.hold = c.on; q.order = c.on ? 'hold' : 'idle'; for (const u of us) { u.hold = c.on; if (c.on) { u.sx = u.x; u.sz = u.z; u.hasStation = true; if (u.kind === 'vehicle') this.clearGoal(u); } } } break;
      case 'garrison': { const s = this.sm.get(c.structure); if (!s?.alive || s.built < 1) return; if (s.type === 'tunnel') return this.issue({ c: 'tunnelAssault', units: c.units, from: s.id }); if (!s.slots.length) return; let n = s.slots.length - s.garrison.length; for (const [q, us] of squadsOf(own(c.units))) { q.order = 'garrison'; q.garr = s.id; q.ox = s.x; q.oz = s.z; q.hold = false; for (const u of us) { if (u.downed || u.kind !== 'soldier' || u.garrison === s.id) continue; free(u); if (n-- <= 0) { const d = this.doorPos(s); u.sx = d.x + this.rng.range(-3, 3); u.sz = d.z + this.rng.range(-3, 3); u.hasStation = true; continue; } this.leave(u); u.hold = false; u.job = { k: 'enter', sid: s.id, t: 0 }; } } break; }
      case 'exit': for (const [q, us] of squadsOf(own(c.units))) { q.order = 'idle'; q.garr = -1; for (const u of us) { if (u.garrison >= 0) { this.leave(u); u.job = null; u.sx = u.x + this.rng.range(-3, 3); u.sz = u.z + this.rng.range(-3, 3); u.hasStation = true; q.ox = u.x; q.oz = u.z; } else if (u.layer) { const e = this.nearestEntrance(u.x, u.z, u.player); if (e) { u.job = { k: 'tunnel', from: -1, to: e.id, phase: 1 }; q.ox = e.x; q.oz = e.z; } } } } break;
      case 'tunnel': { const a = this.sm.get(c.from), b = this.sm.get(c.to); if (!a?.alive || !b?.alive) return; for (const [q, us] of squadsOf(own(c.units))) { q.order = 'tunnel'; q.ox = b.x; q.oz = b.z; q.tunnelTo = b.id; for (const u of us) if (u.kind === 'soldier' && !u.downed) { free(u); this.leave(u); u.job = { k: 'tunnel', from: a.id, to: b.id, phase: u.layer ? 1 : 0 }; u.sx = b.x + this.rng.range(-4, 4); u.sz = b.z + this.rng.range(-4, 4); u.hasStation = true; } } break; }
      case 'tunnelAssault': { const a = this.sm.get(c.from); if (!a?.alive) return; for (const [q, us] of squadsOf(own(c.units))) { q.order = 'tunnel'; q.ox = a.x; q.oz = a.z; q.tunnelTo = -1; for (const u of us) if (u.kind === 'soldier' && !u.downed) { free(u); this.leave(u); u.job = { k: 'tunnel', from: a.id, to: -1, phase: 0 }; } } break; }
      case 'retreat': { for (const [q, us] of squadsOf(own(c.units))) { const h = this.homeOf(q.player, q.ox, q.oz); q.order = 'retreat'; q.attack = false; q.ox = h.x; q.oz = h.z; q.hold = false; q.tasks = []; for (const u of us) if (!u.downed) { free(u); this.leave(u); u.hold = false; } this.assignStations(q, us.filter(u => !u.downed), h.x, h.z, q.yaw); const v = us.find(u => !u.downed); if (v) this.voice(v, 'retreat', 3); } break; }
      case 'grenade': { const us = own(c.units).filter(u => u.kind === 'soldier' && !u.downed && u.garrison < 0 && (c.smoke ? true : u.grenades > 0)).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)).slice(0, c.smoke ? 2 : 2); for (const u of us) this.throwNade(u, c.x, c.z, !!c.smoke); break; }
      case 'build': { const us = own(c.units).filter(u => u.type === 'engineer' && !u.downed); const P = this.players[us[0]?.player ?? 0], d = FORT[c.type]; if (!us.length || !d.buildable || !d.factions.includes(P.faction) || P.supply < d.cost || !this.canPlace(P.id, c.type, c.x, c.z, c.yaw)) return; P.supply -= d.cost; const s = this.addStructure(c.type, c.x, c.z, c.yaw, P.id, 0); s.revealed = false; const task: Task = { id: this.uid++, kind: 'fort', player: P.id, sid: s.id, cells: [], ci: 0, done: false, progress: 0, endEntrance: false }; s.taskOf = task; this.queueTask(us, task); break; }
      case 'trench': { const us = own(c.units).filter(u => u.kind === 'soldier' && !u.downed); if (!us.length || c.path.length < 2) return; const P = this.players[us[0].player], cells = this.trenchCells(c.path); const cost = Math.ceil(cells.length / 2 * TRENCH_COST); if (P.supply < cost || !cells.length) return; P.supply -= cost; this.queueTask(us, { id: this.uid++, kind: 'trench', player: P.id, sid: -1, cells, ci: 0, done: false, progress: 0, endEntrance: false }); break; }
      case 'digtunnel': { const us = own(c.units).filter(u => u.type === 'engineer' && !u.downed); if (!us.length || c.path.length < 2) return; const P = this.players[us[0].player]; if (P.faction !== 'rebel') return; const pts: number[] = []; let L = 0; for (let i = 1; i < c.path.length; i++) { const a = c.path[i - 1], b = c.path[i], d = Math.hypot(b.x - a.x, b.z - a.z); L += d; for (let s = 0; s < d; s += 0.8) pts.push(a.x + (b.x - a.x) * s / d, a.z + (b.z - a.z) * s / d); } const e = c.path[c.path.length - 1]; pts.push(e.x, e.z); const cost = Math.ceil(L * TUNNEL_COST) + 30; if (P.supply < cost) return; P.supply -= cost; this.queueTask(us, { id: this.uid++, kind: 'tunnel', player: P.id, sid: -1, cells: pts, ci: 0, done: false, progress: 0, endEntrance: true }); break; }
      case 'fpv': { const us = own(c.units).filter(u => u.type === 'droneop' && !u.downed && u.rockets > 0 && u.rocketAt < t && u.owner < 0); const u = us[0]; if (!u) return; this.launchFpv(u, c.target, c.x, c.z); break; }
      case 'buy': { const P = this.players[c.player], d = SQUAD[c.squad]; if (!d.factions.includes(P.faction) || P.queue.length >= 6) return; const cost = d.cost[P.faction]; if (P.supply < cost || P.pop + P.queue.reduce((a, q) => a + SQUAD[q.squad].pop, 0) + d.pop > P.popCap || !this.canReinforce(P.id)) return; P.supply -= cost; P.queue.push({ squad: c.squad, left: d.time, total: d.time }); break; }
      case 'cancelBuy': { const P = this.players[c.player], q = P.queue[c.index]; if (q) { P.supply += SQUAD[q.squad].cost[P.faction]; P.queue.splice(c.index, 1); } break; }
      case 'rally': this.rally[c.player] = { x: c.x, z: c.z }; break;
      case 'power': this.usePower(c.player, c.power, c.x, c.z, c.yaw); break;
      case 'detonate': { const s = this.sm.get(c.structure); if (s?.alive && (s.type === 'ied' || s.type === 'mine')) this.blowMine(s); break; }
    }
  }
  canReinforce(p: number): boolean { return this.mode.id !== 'squads' && this.players[p].alive; }
  homeOf(p: number, x: number, z: number): { x: number; z: number } { const h = this.sm.get(this.players[p].hq); if (h?.alive) return { x: h.x + Math.cos(h.yaw) * 11, z: h.z + Math.sin(h.yaw) * 11 }; let b = this.map.starts[p], bd = 1e9; for (const q of this.points) if (q.owner === p) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd && d > 12) { bd = d; b = { x: q.x, z: q.z, yaw: 0 }; } } return b; }
  trenchCells(path: { x: number; z: number }[]): number[] { const n = this.nav.n, out: number[] = [], seen = new Set<number>(); const add = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z); if (i < 4 || j < 4 || i >= n - 4 || j >= n - 4) return; const k = j * n + i, s = this.terrain.surface[k]; if (seen.has(k) || this.terrain.dig[k] >= 1 || this.nav.inf[k] || s === Surface.Water || s === Surface.Road || s === Surface.Concrete || s === Surface.Floor || this.nav.sid[k] >= 0) return; seen.add(k); out.push(k); }; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 0.1) continue; const nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d; for (let s = 0; s <= d; s += 0.5) { const x = a.x + (b.x - a.x) * s / d, z = a.z + (b.z - a.z) * s / d; add(x + nx * 0.5, z + nz * 0.5); add(x - nx * 0.5, z - nz * 0.5); } } return out; }
  queueTask(us: U[], task: Task): void { this.tasks.push(task); for (const q of new Set(us.map(u => this.qm.get(u.squad)!))) { q.tasks.push(task); q.order = 'build'; for (const id of q.members) { const u = this.um.get(id)!; if (us.includes(u)) { if (u.job && u.job.k !== 'task') u.job = null; this.leave(u); u.think = 0; } } } }
  throwNade(u: U, x: number, z: number, smoke: boolean): void { const d = Math.hypot(x - u.x, z - u.z), max = 23; if (d > max) { x = u.x + (x - u.x) * max / d; z = u.z + (z - u.z) * max / d; } u.act = Anim.Throw; u.actUntil = this.time + 1.05; u.aimYaw = u.yaw = Math.atan2(z - u.z, x - u.x); u.stance = Stance.Stand; u.duck = false; u.nadeAt = this.time + this.rng.range(9, 16); if (!smoke) { u.grenades--; this.voice(u, 'grenade', 4); } u.actFn = () => { const e = smoke ? 0.6 : 0.7; this.launch(smoke ? 'smoke' : 'grenade', smoke ? 'smokegren' : 'grenade', u.player, u.id, u.x, u.y + 1.7, u.z, x + this.rng.gauss() * e, this.floorY(x, z, u.layer) + 0.05, z + this.rng.gauss() * e, { arc: u.layer ? 0.4 : 2.5 + d * 0.12, T: 0.7 + d * 0.055, layer: u.layer, size: 1, quiet: true }); }; }
  launchFpv(op: U | null, target: number, x: number, z: number, from?: S): U { const px = op ? op.x : from!.x, pz = op ? op.z : from!.z, pl = op ? op.player : from!.player; const d = this.addUnit('drone', 'fpv', pl, px + 0.8, pz, 0); d.y = d.py = (op ? op.y : from!.y + 1.5) + 1; d.target = target; d.gx = x; d.gz = z; d.sx = x; d.sz = z; d.owner = op ? op.id : -(from!.id) - 1; d.battery = 1; d.yaw = d.pyaw = Math.atan2(z - pz, x - px); if (op) { op.rockets--; op.owner = d.id; op.rocketAt = this.time + WEAPON.fpvwar.pause[0]; this.voice(op, 'drone', 4); } this.emit({ t: 'launch', weapon: 'fpvwar', unit: d.id, x: d.x, y: d.y, z: d.z, dx: 0, dy: 1, dz: 0, layer: 0 }); return d; }
  blowMine(s: S): void { if (!s.alive) return; s.alive = false; s.destroyedAt = this.time; this.dirtyS(s); const ied = s.type === 'ied'; const w = WEAPON[ied ? 'iedwar' : 'minewar']; let v: U | null = null; this.near(s.x, s.z, ied ? 3.4 : 2.6, o => { if (o.kind === 'vehicle' && (!v || o.radius > v.radius)) v = o; }, 0); if (v) this.hurt(v, w.dmg, -1, s.x, s.z); this.explode(s.x, s.y + 0.2, s.z, w.id, s.player, -1, 'ied', ied ? 4.6 : 2.2, 0, undefined, undefined, (v as U | null)?.id ?? -1); }
  usePower(p: number, id: PowerId, x: number, z: number, yaw: number): boolean { const P = this.players[p], d = POWER[id]; if (!d.factions.includes(P.faction) || P.command < d.cost || (P.cooldowns[id] ?? 0) > 0 || this.mode.phase === 'over') return false; P.command -= d.cost; P.cooldowns[id] = d.cd; this.emit({ t: 'power', power: id, player: p, x, z, yaw }); this.strikes.push({ id, player: p, x, z, yaw, t: 0, n: 0, next: 0 }); if (id === 'artillery' || id === 'airstrike' || id === 'mortars') { for (const o of this.players) if (o.human && this.hostile(o.id, p)) this.emit({ t: 'alert', kind: 'incoming', player: o.id, x, z }); } if (id === 'ballistic') for (const o of this.players) this.emit({ t: 'alert', kind: 'ballistic', player: o.id, x, z }); return true; }
  /** Manga üyelerine hedef çevresinde siperli yerler dağıt. */
  assignStations(q: SQ, us: U[], x: number, z: number, yaw: number, layer?: 0 | 1): void {
    const n = this.nav, dirx = Math.cos(yaw), dirz = Math.sin(yaw); const used: number[] = [];
    us.forEach((u, i) => {
      if (u.layer === 1 && layer !== 1) { const e = this.nearestExit(x, z, u); if (e) { u.job = { k: 'tunnel', from: -1, to: e.id, phase: 1 }; } } const L = layer ?? 0;
      if (u.kind === 'vehicle') { const p = n.nearestFree(x, z, u.radius > 1.7 ? 2 : 1, 0, 20) ?? { x, z }; u.sx = p.x; u.sz = p.z; u.hasStation = true; u.reverse = Math.hypot(p.x - u.x, p.z - u.z) < 20 && Math.abs(angDiff(u.yaw, Math.atan2(p.z - u.z, p.x - u.x))) > 2.2; this.setGoal(u, p.x, p.z); return; }
      let bx = x, bz = z, bs = -1e9; const sp = 1.7, row = (i - (us.length - 1) / 2) * sp * 1.25, idx = x - dirz * row, idz = z + dirx * row;
      if (L) { const p = n.nearestFree(x + ((i % 3) - 1), z + Math.floor(i / 3) - 1, 0, 1, 16) ?? { x, z }; bx = p.x; bz = p.z; }
      else for (let j = -8; j <= 8; j++) for (let k = -8; k <= 8; k++) { const cx = Math.floor(x) + 0.5 + k, cz = Math.floor(z) + 0.5 + j, c = n.cell(cx, cz); if (!n.inside(cx, cz, 2) || n.inf[c] || used.includes(c) || (n.occ[c] >= 0 && n.occ[c] !== u.id && !us.some(o => o.id === n.occ[c]))) continue; const near = n.coverNear[c]; if (!near && (Math.abs(cx - idx) > 1 || Math.abs(cz - idz) > 1)) continue; const cv = near ? n.coverAt(cx, cz, cx + dirx * 20, cz + dirz * 20) : 0; const d = Math.hypot(cx - idx, cz - idz); let s = cv * 5.5 - d * 0.42 - (Math.hypot(cx - x, cz - z) > 8.5 ? 3 : 0) - (n.costI[c] > 2 ? 2 : 0); for (const o of used) { const od = Math.hypot(cx - (o % n.n + 0.5), cz - (Math.floor(o / n.n) + 0.5)); if (od < 1.3) s -= 2.2; } if (s > bs) { bs = s; bx = cx; bz = cz; } }
      used.push(n.cell(bx, bz)); u.sx = bx; u.sz = bz; u.hasStation = true; if (!L) this.reserve(u, bx, bz); if (!u.job) this.setGoal(u, bx, bz, true); u.coverAt = this.time + 2;
    });
  }
  nearestExit(x: number, z: number, u: U): S | null { let b: S | null = null, bs = 1e9; for (const e of this.entrances()) { const d = Math.hypot(e.x - x, e.z - z) + Math.hypot(e.x - u.x, e.z - u.z) * 0.35; if (d < bs && this.nav.path(u.x, u.z, e.x, e.z, 0, 1)) { bs = d; b = e; } } return b; }
  // ---------------------------------------------------------------- görüş
  private updateVision(): void {
    const t = this.time, U = this.units;
    if (this.tick % 5 === 0) for (let i = 0; i < U.length; i++) {
      const a = U[i]; if (!a.alive || a.downed || (i + (this.tick / 5 | 0)) % 2) continue; const sight = this.sightOf(a);
      this.near(a.x, a.z, sight, (b, d) => { if (!this.hostile(a.player, b.player) || t - b.seenAt[a.player] < 0.3) return; let r = sight; if (b.kind === 'soldier') { r *= b.lastShot > t - 1.5 ? 1.1 : b.stance === Stance.Prone ? 0.55 : b.stance === Stance.Crouch ? 0.74 : 0.92; if (b.garrison >= 0 && b.lastShot < t - 2) r *= 0.55; if (b.faction === 'rebel' && b.speed < 0.5 && b.lastShot < t - 3) r *= 0.75; if (this.nav.fol[this.nav.cell(b.x, b.z)] > 0.3 && b.lastShot < t - 2) r *= 0.6; } if (d > r) return; if (this.canSee(a, b)) b.seenAt[a.player] = t; }, a.layer);
    }
    for (const u of U) { let v = 0; for (let p = 0; p < this.players.length; p++) if (p === u.player || t - u.seenAt[p] < 1.6) v |= 1 << p; u.vis = v; }
    if (this.tick % 10 === 3) for (const s of this.structures) { if (s.isBuilding || s.player < 0 || !s.alive) continue; const hid = s.type === 'mine' || s.type === 'ied' || s.type === 'tunnel'; for (let p = 0; p < this.players.length; p++) { if (!this.hostile(p, s.player)) continue; if (!hid && (s.seen >> p & 1)) continue; this.near(s.x, s.z, hid ? 9 : 42, (u, d) => { if (u.player !== p || u.downed || u.layer) return; if (hid) { const R = u.type === 'engineer' ? 9 : s.type === 'tunnel' ? 6.5 : 2.4; if (d < R && !s.revealed && this.rng.chance(u.type === 'engineer' ? 0.5 : 0.18)) { s.revealed = true; s.seen |= 1 << p; if (s.type !== 'tunnel') this.voice(u, 'mines', 3); } } else if (this.nav.los(u.x, this.eyeY(u), u.z, s.x, s.y + 1.4, s.z, u.garrison, s.id, t)) s.seen |= 1 << p; }); } }
    for (let p = 0; p < this.players.length; p++) if (this.players[p].human) this.fogStep(p);
  }
  sightOf(u: U): number { const b = u.kind === 'soldier' ? ROLE[u.type as Role].sight : u.kind === 'vehicle' ? VEHICLE[u.type as VehicleType].sight : DRONE[u.type as DroneType].sight; const night = this.map.time === 'night' ? (u.faction === 'west' ? 0.88 : 0.72) : 1, w = this.map.weather === 'dust' || this.map.weather === 'snow' ? 0.85 : 1; if (u.layer) return 26; return b * night * w * (u.garrison >= 0 ? 1.12 : 1) * (u.suppression > 0.7 ? 0.8 : 1); }
  private fogStep(p: number): void {
    const F = this.fogN[p], n = this.nav.n; let i = this.fogI[p]; const U = this.units; let c = 0; if (i === 0) for (let k = 0; k < F.length; k++) if (F[k] === 2) F[k] = 1;
    for (; i < U.length && c < 9; i++) { const u = U[i]; if (!u.alive || u.player !== p || u.downed || u.layer) continue; c++; this.castFog(F, u.x, u.z, this.eyeY(u), this.sightOf(u) * 0.92, u.garrison, u.kind === 'drone'); }
    if (i >= U.length) { for (const s of this.structures) if (s.alive && s.player === p && !s.isBuilding && s.built >= 1 && s.type !== 'mine' && s.type !== 'wire') this.castFog(F, s.x, s.z, s.y + 3, s.type === 'hq' ? 34 : 14, s.id, false, 64); for (const q of this.points) if (q.owner === p) this.castFog(F, q.x, q.z, this.terrain.heightAt(q.x, q.z) + 5, 20, -1, false, 64); this.fogs[p].set(F); this.fogI[p] = 0; } else this.fogI[p] = i; void n;
  }
  private castFog(F: Uint8Array, x: number, z: number, y: number, R: number, ign: number, air: boolean, rays = FOG_RAYS): void {
    const n = this.nav.n, N = this.nav, st = FOG_RAYS / rays; for (let r = 0; r < FOG_RAYS; r += st) { const [c, s] = RC[r]; let maxS = -9, fo = 0; for (let d = 0.5; d < R; d += 1) { const i = (x + c * d) | 0, j = (z + s * d) | 0; if (i < 0 || j < 0 || i >= n || j >= n) break; const k = j * n + i; const g = N.ground[k], sl = (g + 0.9 - y) / d; if (air || d < 2 || sl >= maxS - 0.02) { F[k] = 2; if (i + 1 < n) F[k + 1] = 2; if (j + 1 < n) F[k + n] = 2; } if (air || d < 1.3 || (ign >= 0 && N.sid[k] === ign)) continue; const o = g + N.obH[k]; const os = (o - y) / d; if (os > maxS) maxS = os; fo += N.fol[k]; if (fo > 5.5) break; } }
  }
  // ---------------------------------------------------------------- ana döngü
  step(): void {
    if (this.mode.phase === 'over') { this.tick++; this.time += TICK; this.updateProjectiles(TICK); return; }
    const dt = TICK; this.tick++; this.time += dt;
    if (this.navRects.length && this.tick - this.navAt > 4) this.flushNav();
    for (const b of this.bucket) b.length = 0; const bn = this.bn; for (const u of this.units) { u.px = u.x; u.py = u.y; u.pz = u.z; u.pyaw = u.yaw; u.paimYaw = u.aimYaw; if (u.alive) this.bucket[clamp(u.z / 8 | 0, 0, bn - 1) * bn + clamp(u.x / 8 | 0, 0, bn - 1)].push(u); }
    this.updateVision(); this.runPaths();
    for (const q of this.squads) if (q.members.length && this.time >= q.think) { q.think = this.time + 0.8 + this.rng.next() * 0.4; updateSquad(this, q); }
    for (const u of this.units) { if (u.kind === 'soldier') updateSoldier(this, u, dt); else if (u.kind === 'vehicle') updateVehicle(this, u, dt); else updateDrone(this, u, dt); }
    this.separate(); this.updateProjectiles(dt); this.updateStructs(dt); updatePowers(this, dt); this.updateEconomy(dt); updateMode(this, dt); for (const c of this.commanders) c.update();
    if (this.tick % 100 === 0) { this.units = this.units.filter(u => { const keep = u.alive || u.kind === 'vehicle' || (u.kind === 'soldier' && this.time - u.wreckTime < 50); if (!keep) this.um.delete(u.id); return keep; }); this.squads = this.squads.filter(q => { if (q.members.length) return true; this.qm.delete(q.id); return false; }); this.pickups = this.pickups.filter(p => p.alive); this.nav.smokes = this.nav.smokes.filter(s => s.until > this.time); this.tasks = this.tasks.filter(t => !t.done); this.structures = this.structures.filter(s => { const k = s.alive || s.isBuilding || this.time - s.destroyedAt < 12; if (!k) this.sm.delete(s.id); return k; }); }
  }
  /** Toplanma yerinde başka manganın tutmadığı en yakın boşluk; araçlar iç içe girmesin. */
  private musterSpot(p: number, sq: SQ): { x: number; z: number } {
    const r = this.rally[p], veh = (q: SQ) => this.um.get(q.members[0])?.kind === 'vehicle', me = veh(sq);
    for (let R = 0; R <= 32; R += 4) for (let k = 0, n = R ? Math.ceil(R * 1.3) : 1; k < n; k++) {
      const a = k / n * 6.283 + R, x = r.x + Math.cos(a) * R, z = r.z + Math.sin(a) * R; if (!this.nav.inside(x, z, 4) || (me ? this.nav.clear[this.nav.cell(x, z)] < 3 : this.nav.inf[this.nav.cell(x, z)])) continue;
      let ok = true; for (const q of this.squads) if (q !== sq && q.player === p && q.members.length && Math.hypot(q.ox - x, q.oz - z) < (me || veh(q) ? 8.5 : 6)) { ok = false; break; } if (ok) return { x, z };
    }
    return { x: r.x + this.rng.range(-6, 6), z: r.z + this.rng.range(-6, 6) };
  }
  private separate(): void {
    for (const u of this.units) { if (!u.alive || u.kind === 'drone' || u.garrison >= 0 || u.draggedBy >= 0) continue; const r = u.radius; this.near(u.x, u.z, r + 2.4, (o, d) => { if (o.id <= u.id || o.kind === 'drone' || o.garrison >= 0 || o.layer !== u.layer || o.draggedBy >= 0 || u.downed || o.downed) return; const m = r + o.radius + (u.kind === 'soldier' && o.kind === 'soldier' ? 0.12 : 0); if (d >= m || d < 0.001) { if (d < 0.001) { u.x += 0.05; } return; } const p = (m - d) / d * 0.35, dx = (u.x - o.x) * p, dz = (u.z - o.z) * p; const wu = u.kind === 'vehicle' && o.kind === 'soldier' ? 0 : 1, wo = o.kind === 'vehicle' && u.kind === 'soldier' ? 0 : 1; this.nudge(u, dx * wu, dz * wu); this.nudge(o, -dx * wo, -dz * wo); }); }
  }
  private nudge(u: U, dx: number, dz: number): void { const k = this.nav.cell(u.x + dx, u.z + dz); if (u.layer ? !this.terrain.tunnel[k] : u.kind === 'vehicle' ? this.nav.veh[k] : this.nav.inf[k]) return; u.x += dx; u.z += dz; }
  private updateStructs(dt: number): void {
    const t = this.time; for (const s of this.structures) {
      if (!s.alive) continue;
      if (s.isBuilding) { if ((this.tick + s.id) % 10 === 0 && s.garrison.length) { const own = new Set(s.garrison.map(i => this.um.get(i)!.player)); if (own.size === 1) { const p = [...own][0]; if (s.player !== p) { s.capturingPlayer = p; s.capture += 0.5 / 4; if (s.capture >= 1) { s.player = p; s.faction = this.players[p].faction; s.capture = 0; s.capturingPlayer = -1; this.emit({ t: 'structCaptured', structure: s.id, player: p }); const u = this.um.get(s.garrison[0]); if (u) this.voice(u, 'captured', 2); } } else s.capture = 0; } } continue; }
      if (s.built < 1) continue;
      if ((s.type === 'mine' || s.type === 'ied') && s.player >= 0 && t > s.armedAt && (this.tick + s.id) % 3 === 0) { let go = false; this.near(s.x, s.z, 3.6, (u, d) => { if (!this.hostile(u.player, s.player) || u.kind === 'drone' || u.downed) return; if (s.type === 'mine' ? d < (u.kind === 'vehicle' ? u.radius + 0.4 : s.revealed ? 0.25 : 0.7) : u.kind === 'vehicle' && u.type !== 'ugv' && d < 2.8) go = true; }, 0); if (go) this.blowMine(s); }
      if (s.type === 'wire' && (this.tick + s.id) % 5 === 0) this.near(s.x, s.z, 2.4, u => { if (u.kind === 'vehicle' && u.type !== 'ugv' && u.speed > 0.8) this.destroyStruct(s); }, 0);
      if (s.type === 'sandbag' && (this.tick + s.id) % 5 === 0) this.near(s.x, s.z, 2, u => { if (u.kind === 'vehicle' && VEHICLE[u.type as VehicleType].tracked && u.radius > 1 && u.speed > 1 && this.hostile(u.player, s.player < 0 ? 0 : s.player)) this.destroyStruct(s); }, 0);
      if (s.type === 'jammer' && this.tick % 4 === 0) for (const u of this.units) if (u.alive && u.kind === 'drone' && this.hostile(u.player, s.player) && Math.hypot(u.x - s.x, u.z - s.z) < JAM_RADIUS) u.jam += 0.2;
      if (s.type === 'dronehub') { if (s.charge < 4) { s.hubAt += dt; if (s.hubAt > 11) { s.hubAt = 0; s.charge++; } } if (s.charge > 0 && (this.tick + s.id) % 40 === 0) { let b: U | null = null, bs = 0; for (const u of this.units) { if (!u.alive || u.kind === 'drone' || u.layer || u.downed || !this.hostile(u.player, s.player) || !((u.vis >> s.player) & 1)) continue; const d = Math.hypot(u.x - s.x, u.z - s.z); if (d > HUB_RADIUS || this.units.some(o => o.alive && o.kind === 'drone' && o.player === s.player && o.target === u.id)) continue; const v = (u.kind === 'vehicle' ? 5 : u.garrison >= 0 ? 0.4 : 1) * (1.3 - d / HUB_RADIUS); if (v > bs) { bs = v; b = u; } } if (b) { s.charge--; this.launchFpv(null, b.id, b.x, b.z, s); } } }
      if (s.type === 'tunnel' && s.player < 0) { }
    }
  }
  private updateEconomy(dt: number): void {
    for (const P of this.players) {
      if (!P.alive) continue; for (const k in P.cooldowns) { const v = P.cooldowns[k as PowerId]!; if (v > 0) P.cooldowns[k as PowerId] = Math.max(0, v - dt); } P.supply = Math.min(3000, P.supply + P.supplyRate * dt); P.command = Math.min(300, P.command + P.commandRate * dt);
      if (this.tick % 10 === 0) { let pop = 0; for (const q of this.squads) if (q.player === P.id && q.members.length) { const d = SQUAD[q.type]; pop += d.vehicle ? d.pop : Math.ceil(d.pop * q.members.length / Math.max(1, d.roles[P.faction]?.length ?? 1)); } P.pop = pop; }
      const q = P.queue[0]; if (q) { q.left -= dt; if (q.left <= 0) { P.queue.shift(); const h = this.sm.get(P.hq), st = h?.alive ? { x: h.x + Math.cos(h.yaw) * 9.5, z: h.z + Math.sin(h.yaw) * 9.5, yaw: h.yaw } : this.map.starts[P.id]; const sq = this.spawnSquad(P.id, q.squad, st.x + this.rng.range(-2, 2), st.z + this.rng.range(-3, 3), st.yaw); const r = this.musterSpot(P.id, sq); this.issue({ c: 'move', units: sq.members, x: r.x, z: r.z, yaw: st.yaw, attack: true }); if (P.human) this.emit({ t: 'alert', kind: 'reinforce', player: P.id, x: st.x, z: st.z }); } }
    }
  }
}
export { crushable };
