// Araç tezgâhı. ?scene=gallery | wreck | air | mix | fpv   (+ ortak parametreler: x,z,dist,yaw,pitch,t,still) &time=night &biome=winter
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim, mockUnit, type MockSim } from './mock';
import { ProjectilesRenderer, VehiclesRenderer } from '../render/vehicles';
import { env } from '../render/shared/env';
import type { FrameCtx, RenderModule } from '../render/shared/env';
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
} else if (scene === 'jets') { shot('jet', 'west', 44, 12, 36, 90, 6, 20); shot('jet', 'east', 44, 12, 56, 90, 0, -12); shot('ballistic', 'east', 62, 12, 44, 30, -110, 12); shot('mlrs', 'east', 34, 8, 46, 40, 20, 0); shot('shell', 'west', 34, 4, 50, 130, 0, 5); dist = 80; }
else if (scene === 'fpv') { add({ kind: 'vehicle', type: 'tank', faction: 'east', x: 60, z: 48, yaw: 2.6, aimYaw: 2.9 }); add({ kind: 'vehicle', type: 'truck', faction: 'east', x: 66, z: 53, yaw: 2.2 }); add({ kind: 'drone', type: 'fpv', faction: 'west', x: 36, z: 46, y: 8, yaw: 0.1, speed: 12 }); }
else {
  const S = [['tank', 'west', 40, 40, 0.2, 5], ['tank', 'west', 40, 48, 0.1, 0], ['ifv', 'west', 33, 44, 0, 5], ['spg', 'west', 28, 52, 0, 0], ['truck', 'west', 24, 45, 0.3, 6], ['tank', 'east', 62, 42, 3.3, 4], ['tank', 'east', 64, 50, 3.0, 0], ['ifv', 'east', 68, 45, 3.2, 5], ['mlrs', 'east', 74, 52, 3.1, 0], ['truck', 'east', 74, 42, 2.8, 5], ['technical', 'rebel', 50, 60, -1.2, 8], ['rockettruck', 'rebel', 57, 64, -1.5, 0], ['truck', 'rebel', 46, 66, -1, 4], ['ugv', 'rebel', 52, 54, -1.5, 4]] as [VehicleType, FactionId, number, number, number, number][];
  S.forEach(([t, f, x, z, y, s], i) => add({ kind: 'vehicle', type: t, faction: f, x, z, yaw: y, aimYaw: y + (i % 3 - 1) * 0.3, speed: s, hp: 400 - i * 12, aimPitch: ['spg', 'mlrs', 'rockettruck'].includes(t) ? 0.6 : 0.02 }));
  add({ kind: 'vehicle', type: 'tank', faction: 'east', x: 52, z: 45, yaw: 2.4, alive: false, hp: 0, wreckTime: -20, burning: 14 }); add({ kind: 'vehicle', type: 'technical', faction: 'rebel', x: 56, z: 57, yaw: 0.6, alive: false, hp: 0, wreckTime: -20 });
  const t = add({ kind: 'vehicle', type: 'ugv', faction: 'rebel', x: 50, z: 48, layer: 1 }); t.y = t.py = t.y - 5.2; // yalnız ?ug ile çizilir
  add({ kind: 'drone', type: 'fpv', faction: 'rebel', x: 48, z: 50, y: 5, yaw: -0.8, speed: 9 }); add({ kind: 'drone', type: 'recon', faction: 'west', x: 45, z: 44, y: 9, yaw: 0, speed: 4 }); shot('atgm', 'west', 50, 3, 41, 34, 0, 2); shot('rocket', 'rebel', 55, 3, 52, 30, 1, -30); dist = 75;
}
// ?muz: muzzleWorld doğrulaması için namlu uçlarına mor işaret
const mk: THREE.Mesh[] = [];
let perf = q.has('perf'); // ?perf: başlatma ve güncelleme süresi (konsol uyarısı)
if (perf) for (const [n, m] of [['araç', V], ['mermi', P]] as [string, RenderModule][]) { const f = m.init.bind(m); m.init = (a, b, c) => { const t = performance.now(); void f(a, b, c); console.warn(n, 'init ms', (performance.now() - t).toFixed(1)); }; }
const onFrame = (ctx: FrameCtx, sc: THREE.Scene): void => {
  if (perf && ctx.time > 0.3) { perf = false; const t = performance.now(); for (let i = 0; i < 300; i++) { V.update(ctx); P.update(ctx); } console.warn('update ort. ms', ((performance.now() - t) / 300).toFixed(3), sim.units.length, 'birim'); }
  if (!q.has('real')) {
  sc.background = new THREE.Color(time === 'night' ? 0x0c1018 : 0x8d949a); if (time === 'night') sc.traverse(o => { if (o instanceof THREE.DirectionalLight) o.intensity = 0.25; if (o instanceof THREE.HemisphereLight) o.intensity = 0.35; });
  }
  for (const u of sim.units) if (scene === 'mix' && u.kind === 'vehicle' && u.alive && u.type !== 'truck' && Math.floor(ctx.time / 2 + u.seed * 5) !== Math.floor((ctx.time - ctx.dt) / 2 + u.seed * 5)) u.lastShot = ctx.time;
  if (biome === 'winter' && !q.has('real')) env.uSnow.value = 1; if (scene === 'fpv') { ctx.camera.fov = 72; ctx.camera.near = 0.3; ctx.camera.updateProjectionMatrix(); V.droneCamera(sim.units.find(u => u.kind === 'drone')!.id, ctx.camera, ctx); }
  if (q.has('muz')) { const v = sim.units.filter(u => u.kind === 'vehicle'); v.forEach((u, i) => { if (!mk[i]) { mk[i] = new THREE.Mesh(new THREE.SphereGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false })); mk[i].renderOrder = 99; sc.add(mk[i]); } mk[i].visible = V.muzzleWorld(u.id, mk[i].position); }); }
};
if (!q.has('real')) void harness({ modules: [V, P], sim, dist, yaw: 1.1, onFrame }); else void real();

/** ?real: gerçek arazi + atmosfer + son-işlem (HDR) zinciriyle; ışıma şiddetleri burada doğru görünür */
async function real(): Promise<void> {
  const [{ TerrainRenderer }, { Atmosphere, Pipeline }] = await Promise.all([import('../render/terrain'), import('../render/post')]);
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#000'; const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.domElement.style.cssText = 'width:100vw;height:100vh;display:block';
  const n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 1, 600), f = new THREE.Vector3(n('x', 48), 0, n('z', 48)); f.y = sim.terrain.heightAt(f.x, f.z); const D = n('dist', dist), yaw = n('yaw', 1.1), pt = n('pitch', 0.85);
  cam.position.set(f.x + Math.cos(yaw) * Math.cos(pt) * D, f.y + Math.sin(pt) * D, f.z + Math.sin(yaw) * Math.cos(pt) * D); cam.lookAt(f); cam.updateMatrixWorld(); env.uMapSize.value = map.size;
  const mods: RenderModule[] = [new Atmosphere(), new TerrainRenderer(), V, P]; for (const m of mods) await m.init(sc, map, sim);
  const pipe = new Pipeline(r, sc, cam); pipe.setQuality('high'); pipe.setSize(innerWidth, innerHeight, 1); pipe.setMap(map);
  const ctx: FrameCtx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim, viewer: 0, reveal: true, camera: cam, focus: f, viewRadius: D * 0.6, underground: false, quality: 'high' };
  const pre = Math.round(n('t', 0.5) / 0.05); for (let i = 0; i < pre; i++) { sim.step(0.05); ctx.dt = ctx.simDt = 0.05; ctx.time = sim.time; env.uTime.value = ctx.time; for (const m of mods) m.update(ctx); onFrame(ctx, sc); pipe.update({ underground: 0, droneView: 0, thermal: 0, suppress: 0, grain: true, paused: false, time: ctx.time, focusDist: D }); if (i > pre - 4) pipe.render(0.05); }
  Object.assign(window, { __ready: true, __info: { ...r.info.render } });
}
