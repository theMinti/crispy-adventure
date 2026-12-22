// Gerçek harita: ?map=forest|city|...  &full (arazi+bina modülleriyle)  &stat (modülün kendi çizim/üçgen/süre dökümü)
// Tezgâh: ?scene=grid|forest|city|fall  &biome=steppe|forest|winter|desert|urban  &broken=1  &only=pine,oak  &q=low  &rev=1  &snow=0.8
import * as THREE from 'three';
import type { Biome, MapData, MapId, PropType, SimEvent } from '../core/types';
import { hash2, Rng } from '../core/rng';
import { env, type Quality } from '../render/shared/env';
import { PropsRenderer } from '../render/props';
import { buildMap } from '../maps'; import { BuildingsRenderer } from '../render/buildings'; import { TerrainRenderer } from '../render/terrain';
import { harness } from './harness'; import { mockMap, mockSim } from './mock';

const q = new URLSearchParams(location.search), scene = q.get('scene') ?? 'grid', biome = (q.get('biome') ?? 'steppe') as Biome, broken = q.has('broken');
const ALL: PropType[] = ['pine', 'pine', 'pine', 'birch', 'birch', 'birch', 'oak', 'oak', 'oak', 'deadtree', 'burnttree', 'palm', 'bush', 'drybush', 'reeds', 'rock_s', 'rock_l', 'log', 'stump', 'haybale', 'fence_wood', 'fence_wire', 'wall_brick', 'wall_mud', 'powerpole', 'streetlight', 'car_a', 'car_b', 'car_wreck', 'bus_wreck', 'tank_wreck', 'container', 'crates', 'barrels', 'tires', 'dumpster', 'bench', 'sign', 'well', 'pipes', 'concrete_barrier', 'rubble_pile', 'market_stall', 'watertower', 'silo', 'grave'];
const list = q.has('only') ? q.get('only')!.split(',') as PropType[] : ALL, props: MapData['props'] = [], N = 96, r = new Rng(+(q.get('seed') ?? 5)); let look: [number, number, number] = [48, 0, 48], dist = 60, flat = true;
const put = (type: PropType, x: number, z: number, yaw = 0, scale = 1) => props.push({ type, x, z, yaw, scale });
if (scene === 'grid') { const cols = +(q.get('cols') ?? 9), gap = +(q.get('gap') ?? 6.5); list.forEach((t, i) => put(t, 48 + (i % cols - (Math.min(cols, list.length) - 1) / 2) * gap, 48 + (Math.floor(i / cols) - (Math.ceil(list.length / cols) - 1) / 2) * gap, +(q.get('py') ?? 0))); }
else if (scene === 'forest' || scene === 'fall') {
  flat = false; const mix: PropType[] = biome === 'desert' ? ['palm', 'palm', 'drybush', 'drybush', 'rock_s', 'rock_l', 'deadtree', 'bush'] : ['pine', 'pine', 'pine', 'birch', 'birch', 'oak', 'oak', 'bush', 'bush', 'drybush', 'deadtree', 'rock_s', 'rock_l', 'stump', 'log'];
  for (let i = 0; i < 2600 && props.length < 330; i++) { const x = r.range(3, N - 3), z = r.range(3, N - 3); if (Math.abs(z - 50 - Math.sin(x * 0.09) * 6) < 4.5 || hash2(x / 9 | 0, z / 9 | 0, 3) < 0.25) continue; if (props.some(p => Math.hypot(p.x - x, p.z - z) < 2.5)) continue; put(r.pick(mix), x, z, r.range(0, 6.28), r.range(0.8, 1.2)); }
  for (let i = 0; i < 6; i++) put('fence_wood', 38 + i * 3, 56 + i * 0.3, 0.1); for (let i = 0; i < 6; i++) put('reeds', 56 + r.range(-3, 3), 42 + r.range(-2, 2), r.range(0, 6));
} else {
  flat = false; for (let i = 0; i < 4; i++) { put('streetlight', 24 + i * 15, 43.5, Math.PI / 2); put('powerpole', 20 + i * 18, 58, 0.4); } put('car_a', 36, 45.5, 0.05); put('car_b', 43, 45.2, 3.1); put('car_a', 52, 52, 0.3); put('car_wreck', 57, 47, 1.1); put('bus_wreck', 47, 49, 0.35);
  for (let i = 0; i < 5; i++) put('wall_brick', 30 + i * 3, 56); for (let i = 0; i < 5; i++) put('fence_wire', 45 + i * 3, 56); for (let i = 0; i < 4; i++) put('wall_mud', 60, 55 + i * 3, Math.PI / 2); for (let i = 0; i < 4; i++) put('concrete_barrier', 58 + i * 2.2, 50, 0.1 * i);
  put('container', 36, 62, 0); put('container', 36.6, 65.2, 0.1); put('crates', 42, 61); put('barrels', 44, 62); put('tires', 46, 61); put('pipes', 51, 63, 0.2); put('dumpster', 34, 54.5, Math.PI); put('bench', 40, 42, 0); put('bench', 48, 42, 0); put('sign', 54, 43, 1.57); put('sign', 30, 43, 1.57); put('market_stall', 40, 38, 0.1); put('market_stall', 44, 37.6, -0.1); put('market_stall', 48, 38, 0); put('well', 55, 37); put('watertower', 62, 64); put('silo', 68, 58); put('rubble_pile', 54, 57.8); put('tank_wreck', 64, 44, 2.2); for (const [x, z] of [[30, 38], [36, 36], [60, 36], [66, 38], [28, 61]]) put('oak', x, z, x, 0.9); for (const [x, z] of [[33, 39], [58, 39]]) put('birch', x, z, x); for (let i = 0; i < 8; i++) put('grave', 68 + (i % 4) * 2, 34 + (i >> 2) * 3.2, 0);
}
const over: Partial<MapData> = { props, buildings: [], biome, time: (q.get('time') ?? 'morning') as any }; if (flat) over.height = new Float32Array((N + 1) * (N + 1)); const m0 = mockMap(N, over); m0.dig.fill(0);
const real = q.get('map') ? buildMap(q.get('map') as MapId) : null, full = q.has('full'); if (real) { look = [real.size / 2, 0, real.size / 2]; dist = 75; }
const sim = mockSim(real ?? m0, false), mod = new PropsRenderer(), all: SimEvent[] = []; let done = false;
if (q.has('snow')) env.uSnow.value = +q.get('snow')!; if (q.has('wind')) env.uWind.value.z = +q.get('wind')!;
const fallAt = +(q.get('fallAt') ?? 0.2), pts = new Float32Array([48, 1, 48, 3.2, 40, 1, 40, 3]);
const raw = mod.init.bind(mod), upd = mod.update.bind(mod); let tInit = 0, tUpd = 0, nUpd = 0;
mod.init = (a, b, c) => { const t = performance.now(); raw(a, b, c); tInit = performance.now() - t; }; mod.update = c => { const t = performance.now(); upd(c); tUpd += performance.now() - t; nUpd++; };
if (real) look[1] = sim.terrain.heightAt(+(q.get('x') ?? look[0]), +(q.get('z') ?? look[2]));
harness({
  modules: full ? [new TerrainRenderer(), new BuildingsRenderer(), mod] : [mod], ground: !full, sim, look, dist, quality: (q.get('q') ?? 'high') as Quality,
  events: t => { all.length = 0; if (!done && t >= fallAt && (broken || scene === 'fall')) { done = true; sim.props.forEach((p, i) => { if (scene === 'fall' && Math.hypot(p.x - 48, p.z - 48) > 14) return; p.alive = false; p.destroyedAt = sim.time; p.fallYaw = scene === 'fall' ? Math.atan2(p.z - 48, p.x - 48) : +(q.get('fy') ?? 0.4); all.push({ t: 'propDown', prop: p.id }); void i; }); } return all; },
  onFrame: (ctx, sc) => { if (q.has('rev')) { pts[1] = sim.terrain.heightAt(48, 48) + 1; pts[5] = sim.terrain.heightAt(40, 40) + 1; mod.setRevealPoints(pts, 2); if (!(window as any).__mk) { (window as any).__mk = 1; for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.7), new THREE.MeshStandardMaterial({ color: 0xff4020 })); b.position.set(pts[i * 4], pts[i * 4 + 1], pts[i * 4 + 2]); sc.add(b); } } } void ctx; },
}).then(({ scene: sc }) => {
  if (!q.has('stat')) return; let calls = 0, tris = 0; const top: [string, number, number][] = [];
  sc.getObjectByName('props')!.traverse(o => { const m = o as THREE.InstancedMesh; if (!m.geometry || !m.visible) return; calls++; if (m.isInstancedMesh) { const t = m.geometry.attributes.position.count / 3 * m.count; tris += t; top.push([m.name.slice(6), m.count, t | 0]); } });
  top.sort((a, b) => b[2] - a[2]); console.warn(`props: ${sim.props.length} nesne, görünür çizim ${calls} (gölgeyle ~x2), üçgen ${tris | 0}, init ${tInit.toFixed(0)}ms, update ort ${(tUpd / Math.max(1, nUpd)).toFixed(2)}ms\n` + top.slice(0, 12).map(t => t.join(' ')).join(' | '));
});
