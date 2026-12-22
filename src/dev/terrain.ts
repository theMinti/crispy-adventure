// Arazi tezgâhı. Sahte harita: ?x=&z=&dist=&w=ıslak&s=kar&d=toz&b=biyom&rain&grey&dusk&ug&boom&dig&q=kalite&N=
// Gerçek harita + gerçek ışık/pipeline: ?map=steppe|city|desert|forest|factory (&wt=hava&tm=zaman&q=&ug&boom&drive&t=sn&full: prop+bina)
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim, mockUnit, type MockSim } from './mock';
import { TerrainRenderer } from '../render/terrain/index'; import { env, type FrameCtx, type Quality, type RenderModule } from '../render/shared/env';
import type { Biome, MapId, SimEvent } from '../core/types';
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d; const quality = (q.get('q') ?? 'high') as Quality;
const boomAt = (sim: MockSim, x: number, z: number, r: number, d: number): SimEvent[] => { const c = sim.terrain.addCrater(x, z, r, d); return [{ t: 'explosion', kind: 'he', size: r * 1.4, x, y: sim.terrain.heightAt(x, z), z, surface: sim.terrain.surfaceAt(x, z), layer: 0 }, { t: 'crater', x, z, r, depth: d }, { t: 'terrain', x0: c[0], z0: c[1], x1: c[2], z1: c[3], tunnel: false }]; };

async function real(id: MapId): Promise<void> {
  const [{ buildMap }, { Atmosphere, Pipeline }] = await Promise.all([import('../maps'), import('../render/post')]); document.body.style.cssText = 'margin:0;overflow:hidden;background:#111';
  const map = buildMap(id, { weather: (q.get('wt') ?? undefined) as never, time: (q.get('tm') ?? undefined) as never }), N = map.size, sim = mockSim(map, false), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 1, 900);
  if (q.has('drive')) { const X = n('x', N / 2), Z = n('z', N / 2); (['tank', 'ifv', 'technical', 'truck'] as const).forEach((t, i) => sim.units.push(mockUnit({ kind: 'vehicle', type: t, faction: 'west', x: X - 10 + i * 8, z: Z - 8 + i * 3, yaw: i * 1.4, speed: 5 + i }))); for (let i = 0; i < 6; i++) sim.units.push(mockUnit({ kind: 'soldier', type: 'rifle', faction: 'west', x: X - 6 + i * 2.5, z: Z + 7, yaw: i, speed: 2.6 })); for (const u of sim.units) u.y = sim.terrain.heightAt(u.x, u.z); }
  const renderer = new THREE.WebGLRenderer({ antialias: false }); document.body.append(renderer.domElement); renderer.info.autoReset = false; const pipe = new Pipeline(renderer, scene, cam); pipe.setMap(map); pipe.setQuality(quality); pipe.setSize(innerWidth, innerHeight, 1);
  const x = n('x', N / 2), z = n('z', N / 2), look = new THREE.Vector3(x, sim.terrain.heightAt(x, z), z), dist = n('dist', 70), yaw = n('yaw', Math.PI / 4), pitch = n('pitch', 0.85);
  cam.position.set(x + Math.cos(yaw) * Math.cos(pitch) * dist, look.y + Math.sin(pitch) * dist, z + Math.sin(yaw) * Math.cos(pitch) * dist); cam.lookAt(look); cam.updateMatrixWorld();
  const mods: RenderModule[] = [new Atmosphere(), new TerrainRenderer()]; if (q.has('full')) { const [p, b] = await Promise.all([import('../render/props'), import('../render/buildings')]); mods.push(new p.PropsRenderer(), new b.BuildingsRenderer()); }
  for (const m of mods) { await m.init(scene, map, sim); m.setQuality?.(quality); }
  const ctx: FrameCtx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim, viewer: 0, reveal: true, camera: cam, focus: look, viewRadius: dist * 0.62, underground: q.has('ug'), quality }; let k = 0;
  const frame = (dt: number) => { k++; sim.step(dt); ctx.dt = ctx.simDt = dt; ctx.time = sim.time; env.uTime.value = sim.time; const ev = q.has('boom') && k === 2 ? [...boomAt(sim, x - 4, z - 3, 2.6, 1), ...boomAt(sim, x + 6, z + 2, 3.4, 1.3), ...boomAt(sim, x + 1, z + 8, 1.6, 0.6)] : []; for (const e of ev) for (const m of mods) m.onEvent?.(e, ctx); for (const m of mods) m.update(ctx); };
  const draw = (dt: number) => { renderer.info.reset(); pipe.update({ underground: env.uUnderground.value, time: sim.time, focusDist: dist } as never); pipe.render(dt); };
  for (let i = 0; i < n('t', 1) * 20; i++) frame(0.05); for (let i = 0; i < 2; i++) { frame(0.03); draw(0.03); } Object.assign(window, { __info: { ...renderer.info.render }, __ready: true, __sim: sim, __mods: mods, __r: renderer });
  if (!q.has('still')) { let last = performance.now(); const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); frame(dt); last = now; draw(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}
async function bench(): Promise<void> {
  env.uWet.value = n('w', 0); env.uSnow.value = n('s', 0); env.uDust.value = n('d', 0);
  if (q.has('dusk')) { env.uSunDir.value.set(-0.86, 0.3, -0.22).normalize(); env.uSunColor.value.setRGB(1, 0.66, 0.38); env.uSkyColor.value.setRGB(0.42, 0.46, 0.62); }
  if (q.has('grey')) { env.uSunColor.value.setRGB(0.5, 0.54, 0.58); env.uCloud.value.w = 0.1; env.uSkyColor.value.setRGB(0.6, 0.65, 0.7); }
  const map = mockMap(n('N', 96), { biome: (q.get('b') ?? 'steppe') as Biome, weather: q.has('rain') ? 'rain' : 'clear' }), sim = mockSim(map, true), N = map.size; sim.structures = sim.structures.filter(s => s.isBuilding); let k = 0;
  await harness({
    modules: [new TerrainRenderer()], sim, ground: false, dist: 60, quality,
    events: () => {
      k++; const e: SimEvent[] = []; if (q.has('boom')) { if (k === 2) e.push(...boomAt(sim, N * 0.42, N * 0.5, 2.6, 1.0), ...boomAt(sim, N * 0.5, N * 0.47, 1.8, 0.7)); if (k === 4) e.push(...boomAt(sim, N * 0.56, N * 0.55, 3.4, 1.3), ...boomAt(sim, N * 0.47, N * 0.61, 2.2, 0.8)); if (k === 5) e.push({ t: 'death', unit: -1, x: N * 0.46, y: 0, z: N * 0.53, violent: false }); }
      if (q.has('dig') && k === 3) { const D = sim.terrain.dig, z = Math.round(N * 0.53); for (let i = 34; i < 60; i++) D[z * N + i] = Math.min(1, (i - 34) / 20); for (let j = 0; j < 14; j++) { D[(z + j) * N + 60 + j] = 1; D[(z + j) * N + 61 + j] = 1; } e.push({ t: 'terrain', x0: 33, z0: z - 1, x1: 76, z1: z + 15, tunnel: false }); }
      return e;
    },
  });
}
(q.has('map') ? real(q.get('map') as MapId) : bench()).catch(e => { console.error(e?.stack ?? e); });
