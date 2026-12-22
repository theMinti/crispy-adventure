// Arazi tezgâhı. URL: ?x=&z=&dist=&w=wet&s=snow&d=dust&b=biome&rain&ug&boom&q=quality&noon&N=
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim } from './mock';
import { TerrainRenderer } from '../render/terrain/index'; import { env, type Quality } from '../render/shared/env';
import type { Biome, SimEvent } from '../core/types';
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d;
env.uWet.value = n('w', 0); env.uSnow.value = n('s', 0); env.uDust.value = n('d', 0);
if (q.has('dusk')) { env.uSunDir.value.set(-0.86, 0.3, -0.22).normalize(); env.uSunColor.value.setRGB(1, 0.66, 0.38); env.uSkyColor.value.setRGB(0.42, 0.46, 0.62); }
if (q.has('grey')) { env.uSunColor.value.setRGB(0.5, 0.54, 0.58); env.uCloud.value.w = 0.1; env.uSkyColor.value.setRGB(0.6, 0.65, 0.7); }
const map = mockMap(n('N', 96), { biome: (q.get('b') ?? 'steppe') as Biome, weather: q.has('rain') ? 'rain' : 'clear' }); const sim = mockSim(map, true); sim.structures = sim.structures.filter(s => s.isBuilding);
const t = new TerrainRenderer(); let k = 0; const N = map.size;
const boom = (x: number, z: number, r: number, d: number): SimEvent[] => { const c = sim.terrain.addCrater(x, z, r, d); return [{ t: 'explosion', kind: 'he', size: r * 1.4, x, y: sim.terrain.heightAt(x, z), z, surface: sim.terrain.surfaceAt(x, z), layer: 0 }, { t: 'crater', x, z, r, depth: d }, { t: 'terrain', x0: c[0], z0: c[1], x1: c[2], z1: c[3], tunnel: false }]; };
harness({
  modules: [t], sim, ground: false, dist: 60, quality: (q.get('q') ?? 'high') as Quality,
  events: () => {
    k++; const e: SimEvent[] = []; if (q.has('boom')) { if (k === 2) e.push(...boom(N * 0.42, N * 0.5, 2.6, 1.0), ...boom(N * 0.5, N * 0.47, 1.8, 0.7)); if (k === 4) e.push(...boom(N * 0.56, N * 0.55, 3.4, 1.3), ...boom(N * 0.47, N * 0.61, 2.2, 0.8)); if (k === 5) e.push({ t: 'death', unit: -1, x: N * 0.46, y: 0, z: N * 0.53, violent: false }); }
    if (q.has('dig') && k === 3) { const D = sim.terrain.dig, z = Math.round(N * 0.53); for (let i = 34; i < 60; i++) D[z * N + i] = Math.min(1, (i - 34) / 20); for (let j = 0; j < 14; j++) { D[(z + j) * N + 60 + j] = 1; D[(z + j) * N + 61 + j] = 1; } e.push({ t: 'terrain', x0: 33, z0: z - 1, x1: 76, z1: z + 15, tunnel: false }); }
    return e;
  },
  onFrame: (_c, s) => { if (q.has('noshadow')) s.traverse(o => { if ((o as THREE.Light).isLight) o.castShadow = false; }); },
}).catch(e => { console.error(e?.stack ?? e); });
