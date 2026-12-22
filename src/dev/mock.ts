// Geliştirme için sahte harita + SimView. Gerçek sim hazır olmadan render/ui/ses modüllerini denemek içindir.
import { Anim, Stance, Surface, type FactionId, type FortType, type MapData, type Role, type SimView, type Structure, type StructureType, type Unit, type VehicleType, type DroneType, type Prop, type BuildingType, type PropType, type MatchConfig } from '../core/types';
import { FACTION, FORT, ROLE, VEHICLE, DRONE } from '../core/defs';
import { FOOTPRINT } from '../core/layout';
import { fbm, hash2, Rng } from '../core/rng';
import { Terrain } from '../sim/terrain';

export function mockMap(size = 96, over: Partial<MapData> = {}): MapData {
  const N = size, height = new Float32Array((N + 1) * (N + 1)), surface = new Uint8Array(N * N), dig = new Float32Array(N * N), tunnel = new Uint8Array(N * N);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) height[j * (N + 1) + i] = (fbm(i * 0.03, j * 0.03, 4, 3) - 0.5) * 5;
  const r = new Rng(7);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i; let s = Surface.Grass; const n = fbm(i * 0.06, j * 0.06, 3, 11);
    if (n > 0.58) s = Surface.Dirt; if (n < 0.33) s = Surface.Mud; if (i > N * 0.7 && j < N * 0.35) s = Surface.Field; if (i < N * 0.2 && j > N * 0.75) s = Surface.Sand;
    const rd = Math.abs(j - (N * 0.62 + Math.sin(i * 0.05) * 5)); if (rd < 3) s = Surface.Road;
    if (i > N * 0.55 && i < N * 0.8 && j > N * 0.7 && j < N * 0.92) s = Surface.Concrete;
    if (Math.hypot(i - N * 0.15, j - N * 0.2) < 7) s = Surface.Water;
    surface[k] = s;
    const tz = N * 0.42 + Math.round(Math.sin(i * 0.18) * 1.5) + (Math.floor(i / 8) % 2 ? 2 : 0); if (i > N * 0.2 && i < N * 0.65 && Math.abs(j - tz) < 1) dig[k] = 1;
    if ((Math.abs(j - N * 0.5) < 1 && i > 20 && i < N - 20) || (Math.abs(i - N * 0.5) < 1 && j > 25 && j < N - 25) || (Math.hypot(i - N * 0.5, j - N * 0.5) < 4)) tunnel[k] = 1;
  }
  const props: MapData['props'] = []; const kinds: PropType[] = ['pine', 'birch', 'oak', 'bush', 'rock_s', 'deadtree', 'drybush', 'stump'];
  for (let i = 0; i < size * 0.9; i++) { const x = r.range(3, N - 3), z = r.range(3, N * 0.36); if (surface[(z | 0) * N + (x | 0)] === Surface.Grass) props.push({ type: r.pick(kinds), x, z, yaw: r.range(0, 6.28), scale: r.range(0.8, 1.25) }); }
  props.push({ type: 'car_wreck', x: N * 0.4, z: N * 0.63, yaw: 0.4 }, { type: 'crates', x: N * 0.6, z: N * 0.75, yaw: 1 }, { type: 'powerpole', x: N * 0.3, z: N * 0.7, yaw: 0 });
  const buildings: MapData['buildings'] = [{ type: 'house_a', x: N * 0.3, z: N * 0.78, yaw: 0 }, { type: 'house_b', x: N * 0.46, z: N * 0.8, yaw: Math.PI / 2 }, { type: 'shop', x: N * 0.68, z: N * 0.8, yaw: 0 }];
  return { id: 'steppe', name: 'Mock', desc: '', size: N, biome: 'steppe', weather: 'clear', time: 'dusk', height, surface, dig, tunnel, props, buildings, forts: [], points: [{ name: 'Alfa', x: N * 0.3, z: N * 0.5, r: 7, sector: 0 }, { name: 'Bravo', x: N * 0.7, z: N * 0.5, r: 7, sector: 1 }], starts: [{ x: 10, z: N / 2, yaw: 0 }, { x: N - 10, z: N / 2, yaw: Math.PI }, { x: N / 2, z: N - 10, yaw: -Math.PI / 2 }], ...over };
}
let uid = 1;
export function mockUnit(o: Partial<Unit> & { kind: Unit['kind']; type: Unit['type']; faction: FactionId }): Unit {
  const hp = o.kind === 'soldier' ? ROLE[o.type as Role].hp : o.kind === 'vehicle' ? VEHICLE[o.type as VehicleType].hp : DRONE[o.type as DroneType].hp;
  const u: Unit = { id: uid++, player: o.faction === 'west' ? 0 : o.faction === 'east' ? 1 : 2, squad: -1, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, yaw: 0, pyaw: 0, aimYaw: 0, paimYaw: 0, aimPitch: 0, speed: 0, hp, maxHp: hp, alive: true, layer: 0, radius: 0.35, stance: Stance.Stand, anim: Anim.Idle, animTime: 0, deathVariant: 0, deathDir: 0, status: 'idle', downed: false, bleed: 0, suppression: 0, morale: 1, ammo: 100, maxAmmo: 180, mag: 30, grenades: 2, rockets: 0, veterancy: 0, kills: 0, weapon: o.kind === 'soldier' ? ROLE[o.type as Role].weapon[o.faction] : (o.kind === 'vehicle' ? VEHICLE[o.type as VehicleType].main ?? 'smg' : 'fpvwar'), lastShot: -99, lastHit: -99, garrison: -1, slot: -1, dragging: -1, draggedBy: -1, target: -1, cover: 0, seed: hash2(uid, 5, 9), track: 0, steer: 0, burning: 0, wreckTime: 0, owner: -1, battery: 1, ...o };
  u.px = u.x; u.py = u.y; u.pz = u.z; u.pyaw = u.yaw; u.paimYaw = u.aimYaw; return u;
}
export function mockStructure(type: StructureType, x: number, z: number, yaw = 0, faction: FactionId | null = null, o: Partial<Structure> = {}): Structure {
  const f = FOOTPRINT[type], b = !(type in FORT), hp = b ? 2000 : FORT[type as FortType].hp;
  return { id: uid++, type, isBuilding: b, faction, player: faction === 'west' ? 0 : faction === 'east' ? 1 : faction === 'rebel' ? 2 : -1, x, y: 0, z, yaw, w: f.w, d: f.d, hp, maxHp: hp, built: 1, alive: true, destroyedAt: 0, damage: 0, garrison: [], capture: 0, capturingPlayer: -1, revealed: true, charge: 4, seed: hash2(uid, 3, 1), lastHit: -99, ...o };
}
export interface MockSim extends SimView { units: Unit[]; structures: Structure[]; props: Prop[]; step(dt: number): void; terrain: Terrain }
export function mockSim(map = mockMap(), fill = true): MockSim {
  const terrain = new Terrain(map), N = map.size; const units: Unit[] = [], structures: Structure[] = [];
  const props: Prop[] = map.props.map((p, i) => ({ id: i, type: p.type, x: p.x, z: p.z, yaw: p.yaw, scale: p.scale ?? 1, alive: true, destroyedAt: 0, fallYaw: 0, seed: hash2(i, 1, 2) }));
  for (const b of map.buildings) structures.push(mockStructure(b.type, b.x, b.z, b.yaw));
  if (fill) {
    const roles: Role[] = ['rifle', 'mg', 'at', 'marksman', 'medic', 'engineer', 'droneop', 'mortar']; const anims = [Anim.Idle, Anim.Run, Anim.CrouchAim, Anim.ProneAim, Anim.Aim, Anim.Walk, Anim.Operate, Anim.MortarFire];
    (['west', 'east', 'rebel'] as FactionId[]).forEach((f, fi) => roles.forEach((r, i) => units.push(mockUnit({ kind: 'soldier', type: r, faction: f, x: N * 0.36 + i * 1.8, z: N * 0.46 + fi * 2.2, yaw: fi, aimYaw: fi, anim: anims[i], stance: i === 2 ? Stance.Crouch : i === 3 ? Stance.Prone : Stance.Stand, speed: anims[i] === Anim.Run ? 3.4 : anims[i] === Anim.Walk ? 1.5 : 0 }))));
    ([['tank', 'west'], ['ifv', 'west'], ['spg', 'west'], ['tank', 'east'], ['ifv', 'east'], ['mlrs', 'east'], ['technical', 'rebel'], ['rockettruck', 'rebel'], ['ugv', 'rebel'], ['truck', 'west'], ['truck', 'east'], ['truck', 'rebel']] as [VehicleType, FactionId][]).forEach(([t, f], i) => units.push(mockUnit({ kind: 'vehicle', type: t, faction: f, x: N * 0.2 + (i % 6) * 10, z: N * 0.58 + Math.floor(i / 6) * 7, yaw: 0.3, aimYaw: 0.3 + i * 0.2, radius: 2 })));
    units.push(mockUnit({ kind: 'drone', type: 'fpv', faction: 'rebel', x: N * 0.5, z: N * 0.5, y: 6 }), mockUnit({ kind: 'drone', type: 'recon', faction: 'west', x: N * 0.55, z: N * 0.48, y: 12 }));
    (['sandbag', 'wire', 'mine', 'mgnest', 'bunker', 'dronehub', 'jammer', 'ammo', 'tunnel', 'ied', 'hedgehog', 'cache'] as FortType[]).forEach((t, i) => structures.push(mockStructure(t, N * 0.25 + (i % 6) * 8, N * 0.5 + Math.floor(i / 6) * 6, 0, t === 'tunnel' || t === 'ied' ? 'rebel' : 'west')));
    structures.push(mockStructure('hq', 10, N / 2, 0, 'west'), mockStructure('hq', N - 10, N / 2, Math.PI, 'east'));
  }
  for (const u of units) { if (u.kind !== 'drone') u.y = terrain.heightAt(u.x, u.z); else u.y += terrain.heightAt(u.x, u.z); u.py = u.y; }
  for (const s of structures) s.y = terrain.baseHeightAt(s.x, s.z);
  const fog = new Uint8Array(N * N).fill(2); const cfg: MatchConfig = { mode: 'skirmish', map: map.id, faction: 'west', enemies: ['east', 'rebel'], difficulty: 'normal', attacker: true, seed: 1 };
  const sim: MockSim = {
    tick: 0, time: 0, cfg, map, terrain, units, structures, props, squads: [], projectiles: [], pickups: [],
    points: map.points.map((p, i) => ({ id: i, ...p, owner: i - 1, progress: 0.6, capturing: -1, contested: false, locked: false })),
    players: (['west', 'east', 'rebel'] as FactionId[]).map((f, i) => ({ id: i, team: i, faction: f, name: FACTION[f].name, human: i === 0, difficulty: 'normal', supply: 640, supplyRate: 6, command: 120, commandRate: 0.6, pop: 34, popCap: 80, cooldowns: { artillery: 22 }, queue: [{ squad: 'rifle', left: 3, total: 7 }], tickets: -1, kills: 12, losses: 7, built: 3, alive: true, hq: -1, color: FACTION[f].color })),
    mode: { id: 'skirmish', time: 0, timeLeft: -1, phase: 'play', winner: -1, wave: 0, waves: 0, nextWave: 0, objectives: [], frontIndex: 0, round: 1, rounds: 1, score: [0, 0, 0] },
    unit: id => units.find(u => u.id === id), structure: id => structures.find(s => s.id === id), fog: () => fog, visible: () => true, structureVisible: () => true, canPlace: () => true,
    step(dt) { sim.time += dt; sim.tick++; for (const u of units) { u.px = u.x; u.py = u.y; u.pz = u.z; u.pyaw = u.yaw; u.paimYaw = u.aimYaw; u.animTime += dt; if (u.speed > 0) { u.yaw += dt * 0.5; u.aimYaw = u.yaw; u.x += Math.cos(u.yaw) * u.speed * dt; u.z += Math.sin(u.yaw) * u.speed * dt; u.track += u.speed * dt; if (u.kind !== 'drone') u.y = terrain.heightAt(u.x, u.z); } } },
  };
  return sim;
}
export type { BuildingType };
