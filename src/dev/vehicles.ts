// Araç tezgâhı. ?scene=gallery | wreck | air | mix | fpv   (+ ortak parametreler: x,z,dist,yaw,pitch,t,still) &time=night &biome=winter
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim, mockUnit, type MockSim } from './mock';
import { ProjectilesRenderer, VehiclesRenderer } from '../render/vehicles';
import { env } from '../render/shared/env';
import type { Biome, FactionId, Projectile, ProjectileKind, TimeOfDay, VehicleType } from '../core/types';

const q = new URLSearchParams(location.search), scene = q.get('scene') ?? 'gallery', time = (q.get('time') ?? 'morning') as TimeOfDay, biome = (q.get('biome') ?? 'steppe') as Biome;
const map = mockMap(96, { time, biome }); if (scene === 'gallery' || scene === 'wreck' || scene === 'air') { map.height.fill(0); map.dig.fill(0); }
const sim: MockSim = mockSim(map, false); const V = new VehiclesRenderer(), P = new ProjectilesRenderer();
const ALL: [VehicleType, FactionId][] = [['tank', 'west'], ['tank', 'east'], ['ifv', 'west'], ['ifv', 'east'], ['spg', 'west'], ['mlrs', 'east'], ['technical', 'rebel'], ['rockettruck', 'rebel'], ['truck', 'west'], ['truck', 'east'], ['truck', 'rebel'], ['ugv', 'rebel']];
const add = (o: Parameters<typeof mockUnit>[0]) => { const u = mockUnit(o); if (u.kind !== 'drone') u.y = sim.terrain.heightAt(u.x, u.z); u.py = u.y; sim.units.push(u); return u; };
const proj: Projectile[] = []; (sim as { projectiles: readonly Projectile[] }).projectiles = proj; let pid = 1;
const shot = (kind: ProjectileKind, faction: FactionId, x: number, y: number, z: number, vx: number, vy: number, vz: number, age = 0.5) => proj.push({ id: pid++, kind, faction, player: 0, x, y, z, px: x, py: y, pz: z, vx, vy, vz, tx: 0, ty: 0, tz: 0, age, life: 9, alive: true, weapon: null, source: -1, layer: 0 });
let dist = 40;
if (scene === 'gallery' || scene === 'wreck') {
  const w = scene === 'wreck'; ALL.forEach(([t, f], i) => add({ kind: 'vehicle', type: t, faction: f, x: 48 + (i % 4 - 1.5) * 10.5, z: 48 + (Math.floor(i / 4) - 1) * 9, yaw: 0.35, aimYaw: 0.35 + (i % 3 - 1) * 0.35, aimPitch: ['spg', 'mlrs', 'rockettruck'].includes(t) ? 0.45 : 0.03, ...(w ? { alive: false, hp: 0, wreckTime: q.has('fresh') ? 0 : -20, burning: i % 2 ? 12 : 0 } : {}) })); dist = 62;
} else if (scene === 'air') {
  add({ kind: 'drone', type: 'fpv', faction: 'rebel', x: 45, z: 47, y: 2.6, yaw: 0.4 }); add({ kind: 'drone', type: 'fpv', faction: 'east', x: 45, z: 49.6, y: 2.2, yaw: -0.3 }); add({ kind: 'drone', type: 'recon', faction: 'west', x: 47.6, z: 47.4, y: 2.6, yaw: 0.2 });
  const K: ProjectileKind[] = ['rocket', 'atgm', 'shell', 'mortar', 'howitzer', 'mlrs', 'grenade', 'smoke', 'bomb']; K.forEach((k, i) => shot(k, 'west', 50 + (i % 3) * 4.4, 2, 44.5 + Math.floor(i / 3) * 2.6, 20, 2, 3)); dist = 17;
} else if (scene === 'jets') { shot('jet', 'west', 42, 14, 40, 90, 6, 20); shot('jet', 'east', 50, 14, 56, 90, 0, -12); shot('ballistic', 'east', 60, 16, 46, 30, -110, 12); dist = 60; }
else {
  const S = [['tank', 'west', 40, 40, 0.2, 5], ['tank', 'west', 40, 48, 0.1, 0], ['ifv', 'west', 33, 44, 0, 5], ['spg', 'west', 28, 52, 0, 0], ['truck', 'west', 24, 45, 0.3, 6], ['tank', 'east', 62, 42, 3.3, 4], ['tank', 'east', 64, 50, 3.0, 0], ['ifv', 'east', 68, 45, 3.2, 5], ['mlrs', 'east', 74, 52, 3.1, 0], ['truck', 'east', 74, 42, 2.8, 5], ['technical', 'rebel', 50, 60, -1.2, 8], ['rockettruck', 'rebel', 57, 64, -1.5, 0], ['truck', 'rebel', 46, 66, -1, 4], ['ugv', 'rebel', 52, 54, -1.5, 4]] as [VehicleType, FactionId, number, number, number, number][];
  S.forEach(([t, f, x, z, y, s], i) => add({ kind: 'vehicle', type: t, faction: f, x, z, yaw: y, aimYaw: y + (i % 3 - 1) * 0.3, speed: s, hp: 400 - i * 12, aimPitch: ['spg', 'mlrs', 'rockettruck'].includes(t) ? 0.6 : 0.02 }));
  add({ kind: 'vehicle', type: 'tank', faction: 'east', x: 52, z: 45, yaw: 2.4, alive: false, hp: 0, wreckTime: -20, burning: 14 }); add({ kind: 'vehicle', type: 'technical', faction: 'rebel', x: 56, z: 57, yaw: 0.6, alive: false, hp: 0, wreckTime: -20 });
  add({ kind: 'drone', type: 'fpv', faction: 'rebel', x: 48, z: 50, y: 5, yaw: -0.8, speed: 9 }); add({ kind: 'drone', type: 'recon', faction: 'west', x: 45, z: 44, y: 9, yaw: 0, speed: 4 }); shot('atgm', 'west', 50, 3, 41, 34, 0, 2); shot('rocket', 'rebel', 55, 3, 52, 30, 1, -30); dist = 75;
}
void harness({ modules: [V, P], sim, dist, yaw: 1.1, onFrame: (ctx, sc) => {
  sc.background = new THREE.Color(time === 'night' ? 0x0c1018 : 0x8d949a); if (time === 'night') sc.traverse(o => { if (o instanceof THREE.DirectionalLight) o.intensity = 0.25; if (o instanceof THREE.HemisphereLight) o.intensity = 0.35; });
  for (const u of sim.units) if (scene === 'mix' && u.kind === 'vehicle' && u.alive && u.type !== 'truck' && Math.floor(ctx.time / 2 + u.seed * 5) !== Math.floor((ctx.time - ctx.dt) / 2 + u.seed * 5)) u.lastShot = ctx.time;
  if (biome === 'winter') env.uSnow.value = 1; if (scene === 'fpv') V.droneCamera(sim.units.find(u => u.kind === 'drone')!.id, ctx.camera, ctx);
  const m = new THREE.Vector3(); (window as unknown as { __muz: unknown }).__muz = sim.units.filter(u => u.kind === 'vehicle').map(u => [u.type, V.muzzleWorld(u.id, m), m.toArray().map(v => +v.toFixed(2)), +u.x.toFixed(1), +u.z.toFixed(1)]);
} });
