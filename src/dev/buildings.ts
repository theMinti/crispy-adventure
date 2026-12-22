// Binalar tezgâhı. ?scene=grid|street &biome=steppe|desert|winter &time=noon|dusk|night &types=house_a,shop &states=ok,hit,heavy,ruin,cut &v=…
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim, mockStructure, mockUnit } from './mock';
import { BuildingsRenderer } from '../render/buildings'; import { BUILDINGS, FOOTPRINT, toWorld } from '../core/layout';
import { env, type RenderModule } from '../render/shared/env'; import { GeoBuilder } from '../render/shared/geo'; import { uberMaterial } from '../render/shared/worldfx';
import { buildMap } from '../maps/index';
import type { MapId, Biome, BuildingType, FactionId, TimeOfDay, SimEvent } from '../core/types';

const q = new URLSearchParams(location.search), biome = (q.get('biome') ?? 'steppe') as Biome, time = (q.get('time') ?? 'noon') as TimeOfDay, N = 224;
const real = q.get('map') as MapId | null; const map = real ? { ...buildMap(real), time: (q.get('time') ?? buildMap(real).time) as TimeOfDay } : mockMap(N, { height: new Float32Array((N + 1) * (N + 1)), buildings: [], props: [], biome, time }); if (!real) map.dig.fill(0); const sim = mockSim(map, false);
if (time === 'night') { env.uSunColor.value.set(0.09, 0.12, 0.2); env.uSkyColor.value.set(0.05, 0.07, 0.12); env.uGroundColor.value.set(0.03, 0.03, 0.04); }
if (time === 'dusk') { env.uSunColor.value.set(0.95, 0.55, 0.3); env.uSkyColor.value.set(0.3, 0.34, 0.46); env.uGroundColor.value.set(0.16, 0.13, 0.11); }
if (biome === 'winter') env.uSnow.value = 0.7;
const types = (q.get('types')?.split(',') ?? BUILDINGS) as BuildingType[], states = q.get('states')?.split(',') ?? ['ok', 'hit', 'heavy', 'ruin', 'cut'], fac: FactionId[] = ['west', 'east', 'rebel'];
const add = (t: BuildingType, x: number, z: number, yaw: number, st: string, i: number) => {
  const owned = st === 'cut' || i % 3 === 0, s = mockStructure(t, x, z, yaw, owned ? fac[i % 3] : null); if (q.has('seed')) s.seed = (s.seed + +q.get('seed')!) % 1; if (st === 'hit') s.damage = 0.5; if (st === 'heavy') s.damage = 0.85; if (st === 'ruin') { s.alive = false; s.damage = 1; }
  if (st === 'cut') { s.player = 0; const sl = FOOTPRINT[t].slots, top = Math.max(...sl.filter(k => k.kind !== 'roof').map(k => k.y)); sl.forEach((k, j) => { if (k.kind === 'roof' || (j % 3 !== 0 && k.y >= top) || (k.y < top && j % 9)) return; const p = toWorld(x, z, yaw, k.x, k.z), u = mockUnit({ kind: 'soldier', type: 'rifle', faction: 'west', x: p.x, z: p.z, y: k.y, yaw: yaw + k.yaw, garrison: s.id, slot: j }); sim.units.push(u); s.garrison.push(u.id); }); }
  sim.structures.push(s); return s;
};
let look: [number, number, number] = [N / 2, 2, N / 2]; const ev: { at: number; e: () => SimEvent }[] = [];
if (real) { look = undefined as any; sim.structures.forEach((s, i) => { const k = ['ok', 'ok', 'hit', 'ok', 'heavy', 'ok', 'ruin'][i % 7]; if (q.has('war')) { if (k === 'hit') s.damage = 0.5; if (k === 'heavy') s.damage = 0.85; if (k === 'ruin') { s.alive = false; s.damage = 1; } } if (i % 5 === 0) s.player = i % 3; }); }
else if ((q.get('scene') ?? 'grid') === 'grid') { let i = 0; const gx = +(q.get('gx') ?? 25), gz = +(q.get('gz') ?? 19); states.forEach((st, r) => types.forEach((t, c) => add(t, N / 2 + (c - (types.length - 1) / 2) * gx, N / 2 + (r - (states.length - 1) / 2) * gz, 0, st, i++))); }
else { // küçük sokak
  const H = Math.PI / 2; const L: [BuildingType, number, number, number, string][] = [['apartment', -20, -17, 0, 'hit'], ['shop', -1, -14, 0, 'ok'], ['house_b', 13, -14, 0, 'cut'], ['office', 30, -17, 0, 'ok'], ['house_a', -26, 15, Math.PI, 'ok'], ['shop', -12, 15, Math.PI, 'heavy'], ['house_b', 2, 15, Math.PI, 'ruin'], ['house_a', 15, 16, Math.PI, 'hit'], ['warehouse', 36, 20, Math.PI, 'ok'], ['barn', -40, 34, 0, 'ok'], ['compound', -20, 36, H, 'cut'], ['apartment', 6, 38, Math.PI, 'heavy'], ['house_a', 22, 34, H, 'ok']];
  L.forEach(([t, x, z, y, st], i) => add(t, N / 2 + x, N / 2 + z, y, st, i));
}
if (q.has('collapse')) for (const s of q.get('collapse') === 'all' ? sim.structures : [sim.structures[+q.get('collapse')!] ?? sim.structures[0]]) { const at = +(q.get('at') ?? 0.1); ev.push({ at, e: () => { s.alive = false; s.destroyedAt = at; return { t: 'collapse', structure: s.id, x: s.x, y: s.y, z: s.z }; } }); }
// asker maketleri: ölçek + cutaway + arkada kalanlar
const sg = new GeoBuilder().box(0.32, 0.8, 0.42, 0, 0.42, 0, { c: 0x6c6a49 }).box(0.36, 0.62, 0.52, 0, 1.12, 0, { c: 0x8d8763 }).ball(0.17, 1, 0, 1.6, 0, { c: 0x6c6a49 }).box(0.9, 0.08, 0.08, 0.42, 1.3, 0.12, { c: 0x222222 }).box(0.38, 0.12, 0.54, 0, 1.24, 0, { c: 0x4fa8e0 }).build();
if (q.has('behind')) for (const s of sim.structures) for (let k = 0; k < 2; k++) sim.units.push(mockUnit({ kind: 'soldier', type: 'rifle', faction: 'west', x: s.x - s.w * 0.25 - 1.6 + k * 2.4, z: s.z - s.d / 2 - 1.4, y: 0 }));
const mk: RenderModule = { init(sc) { const m = new THREE.InstancedMesh(sg, uberMaterial(), Math.max(1, sim.units.length)); m.castShadow = true; const o = new THREE.Object3D(); sim.units.forEach((u, i) => { o.position.set(u.x, u.y, u.z); o.rotation.y = -u.yaw; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; if (sim.units.length) sc.add(m); }, update() { }, dispose() { } };
const B = new BuildingsRenderer(); (window as any).__b = B; const t0 = performance.now();
if (q.has('hover')) { const s = sim.structures[+q.get('hover')!]; B.setHover(s?.id ?? -1, +(q.get('floor') ?? -1)); }
if (q.has('hits')) for (const s of sim.structures) for (let i = 0; i < 3; i++) ev.push({ at: 0.1, e: () => ({ t: 'structHit', structure: s.id, x: s.x - s.w * 0.3 + i * s.w * 0.28, y: s.y + 1.5 + i * 0.7, z: s.z + s.d / 2, big: true }) });
const rp = new Float32Array(64 * 4); const M = map.size;
if (q.has('fog')) { const f = new Uint8Array(M * M), px = new Uint8Array(M * M * 4); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const v = i < M / 2 - 4 ? 2 : i < M / 2 + 22 ? 1 : 0; f[j * M + i] = v; px.set([v === 2 ? 255 : 0, v ? 255 : 0, 0, 255], (j * M + i) * 4); } for (const s of sim.structures) for (let a = -4; a < 5; a++) for (let c = -4; c < 5; c++) { const k = (Math.floor(s.z) + a) * M + Math.floor(s.x) + c; if (f[k] === 2) { f[k] = 1; px[k * 4] = 0; } } const t = new THREE.DataTexture(px, M, M); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; env.uFow.value = t; env.uFowOn.value = 1; sim.fog = () => f; sim.structureVisible = (_p, s) => s.x < M / 2; }
harness({ modules: [B, mk], sim, look, dist: 120, fov: 26, yaw: 1.05, events: t => ev.filter(e => t >= e.at).map(e => (ev.splice(ev.indexOf(e), 1), e.e())), onFrame: ctx => { if (q.has('fog')) ctx.reveal = false; if (q.has('perf')) { const t0 = performance.now(); for (let k = 0; k < 200; k++) B.update(ctx); console.warn('update ms', ((performance.now() - t0) / 200).toFixed(3), 'n', sim.structures.length); } let n = 0; if (q.has('behind')) for (const u of sim.units) if (u.garrison < 0 && n < 64) { rp[n * 4] = u.x; rp[n * 4 + 1] = u.y + 1; rp[n * 4 + 2] = u.z; rp[n * 4 + 3] = 1.7; n++; } B.setRevealPoints(rp, n); } }).then(() => console.warn('init+pre ms', Math.round(performance.now() - t0)));
