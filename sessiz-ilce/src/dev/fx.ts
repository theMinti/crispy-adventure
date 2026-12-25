// Efekt tezgâhı. ?s=shot|sup|shotgun|blood|kill|fire|boom|molotov|glass|break|weld|build|chop|burn|camp|smoke|breath|throw|step|trail|corpse|impact|atlas|idle  &age= olaydan sonra sn  &t= toplam sn  &snow &wet
import * as THREE from 'three';
import { harness } from './harness'; import { mockSim, mockZombie } from './mock'; import { env, type RenderModule } from '../render/shared/env'; import { GeoBuilder } from '../render/shared/geo'; import { uberMaterial } from '../render/shared/worldfx'; import type { SimEvent } from '../core/types'; import { Fx } from '../render/fx';
const q = new URLSearchParams(location.search), s = q.get('s') ?? 'idle', T = +(q.get('t') ?? .5), at = Math.max(0, T - +(q.get('age') ?? .05)), P = { x: +(q.get('x') ?? 31), z: +(q.get('z') ?? 38) };
const cold = q.has('snow') || s === 'breath'; const sim = mockSim({ zombies: [], weather: { temp: cold ? -4 : 11, snowCover: q.has('snow') ? 1 : 0, wetGround: q.has('wet') ? 1 : 0 } }); if (q.has('snow')) env.uSnow.value = 1; if (q.has('wet')) env.uWet.value = 1; sim.player.wounds = [];
// basit sahne: duvar + insan vekilleri (ölçek için)
const g = new GeoBuilder(); g.set({ c: 0xa08f74 }).box(9, 2.8, .2, 23.5, 1.4, 29).box(.2, 2.8, 9, 29, 1.4, 24.5).set({ c: 0x7d4531 }).box(9.4, .2, .5, 23.5, 2.85, 29); const man = (x: number, z: number, c: number) => g.set({ c }).box(.3, .8, .4, x, .4, z).box(.32, .65, .5, x, 1.12, z, { c: 0x5a5648 }).ball(.13, 1, x, 1.6, z, { c: 0xa88a70 }); man(31, 38, 0x3a4450);
const evs: SimEvent[] = []; const W = 'gun_ar15', mz = 31.75; let every = 0; const once = (...e: SimEvent[]) => evs.push(...e);
const shot = (cal: string, barrel: number, plat: string, sup: boolean, hits: any[], yaw = 0): SimEvent => ({ t: 'shot', x: mz, z: 38, y: 1.38, yaw, cal, sup, barrel, plat, hits });
const N = sim.world.N, wallKey = (29 * N + 24) * 2; void W;
switch (s) {
  case 'shot': once(shot('762x39', 314, 'akm', false, [{ x: 38, z: 38, y: 1.2, mat: 'flesh' }])); man(38, 38, 0x4c5236); break;
  case 'sup': once(shot('556', 368, 'ar15', true, [{ x: 38, z: 38, y: 1.2, mat: 'none' }])); break;
  case 'shotgun': once(shot('12ga', 350, 'r870', false, Array.from({ length: 9 }, (_, i) => ({ x: 38, z: 37.2 + i * .2, y: .9 + (i % 3) * .3, mat: 'ground' }))), { t: 'rack', x: 31, z: 38, plat: 'r870' }); break;
  case 'impact': every = .12; break;
  case 'blood': man(34, 38, 0x4c5236); once({ t: 'zhit', id: 1, x: 34, z: 38, y: 1.25, yaw: .2, part: 0, dmg: 50, kill: false, gore: 0 }); break;
  case 'kill': { const z = mockZombie(9, 25, 29.9, 'dead'); z.deadT = at; z.yaw = 0; sim.zombies.push(z); g.set({ c: 0x4c5236 }).box(1.7, .22, .5, 25, .12, 29.9); once({ t: 'zhit', id: 9, x: 24.4, z: 29.9, y: 1.5, yaw: -1.4, part: 1, dmg: 80, kill: true, gore: 1 }, { t: 'zhit', id: 9, x: 22, z: 30.2, y: 1.1, yaw: -1.7, part: 0, dmg: 60, kill: true, gore: 0 }); break; }
  case 'boom': once({ t: 'boom', x: 34, z: 38, r: 5, k: 'pipe' }); break;
  case 'molotov': case 'fire': once({ t: 'boom', x: 34, z: 38, r: 3, k: 'molotov' }); break;
  case 'glass': once({ t: 'glass', x: 24.5, z: 29, key: wallKey }); break; case 'break': once({ t: 'break', x: 24.5, z: 29, mat: 'wood', key: wallKey }); break;
  case 'weld': every = .1; break; case 'build': once({ t: 'build', x: 32, z: 38.4, k: 'saw' }, { t: 'build', x: 33.5, z: 38.4, k: 'done' }); break; case 'chop': once({ t: 'chop', x: 33, z: 38, tree: 0, fell: q.has('fell'), yaw: 0 }); break;
  case 'burn': for (let i = 0; i < 3; i++) { const z = mockZombie(20 + i, 32.5 + i * 2.4, 37 + i, i === 2 ? 'dead' : 'chase'); z.burn = 1; z.vx = i ? 0 : -1.2; if (i === 2) g.set({ c: 0x4c5236 }).box(1.7, .22, .5, z.x, .12, z.z); else man(z.x, z.z, 0x4c5236); sim.zombies.push(z); } break;
  case 'camp': sim.world.props.find(p => p.kind === 'b_campfire')!.on = true; g.set({ c: 0x4a3626 }); for (let i = 0; i < 5; i++) g.cyl(.05, .06, .7, 6, 30.5, .12, 45.5, { rz: 1.35, ry: i * 1.26 }); man(31.6, 45.2, 0x3a4450); break;
  case 'smoke': once({ t: 'throw', x0: 31, z0: 38, x1: 35, z1: 37, dur: .6, k: 'smoke_can' }); break; case 'throw': once({ t: 'throw', x0: 31, z0: 38, x1: 38, z1: 37, dur: .9, k: 'molotov' }); break;
  case 'corpse': { for (let i = 0; i < 3; i++) { const z = mockZombie(40 + i, 32 + i * 2.2, 37.4 + i * .7, 'dead'); z.yaw = i; z.deadT = -60; sim.zombies.push(z); g.push(z.x, 0, z.z, -i).box(1.7, .22, .5, 0, .12, 0, { c: 0x4c5236 }).pop(); } break; }
  case 'step': every = .15; break;
  case 'breath': break;
}
if (s === 'molotov' || s === 'fire') { const step = sim.step.bind(sim); sim.step = dt => { step(dt); if (sim.time.t >= at && !sim.fires.length) for (let j = 0; j < 14; j++) { const a = j * 2.4, d = Math.sqrt((j + .5) / 14) * 3; sim.fires.push({ x: 34 + Math.cos(a) * d, z: 38 + Math.sin(a) * d, r: .5 + (j * 7 % 5) * .1, t: 10 }); } }; }
if (s === 'trail') { sim.player.wounds = [{ kind: 'deep', part: 'lArm', sev: 1, bleed: .8, bandage: 0, stitched: false, splint: false, dis: false, infect: 0, age: 0 }]; const step = sim.step.bind(sim); sim.step = dt => { step(dt); sim.player.x += dt * 1.6; }; }
const fx = new Fx(); let done = false, acc = 0; const stage: RenderModule = { init(sc) { if (s === 'atlas') atlas(); const m = new THREE.Mesh(g.build(), uberMaterial()); m.castShadow = m.receiveShadow = true; sc.add(m); }, update() { }, dispose() { } };
const mats = ['wall', 'wall', 'wood', 'metal', 'glass', 'wall'] as const; let k = 0;
function atlas(): void { const i0 = fx.init.bind(fx); fx.init = (a, b) => { i0(a, b); const kd = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4, 5]; for (let i = 0; i < 32; i++) (fx as any).e.marks.add(kd[i], i, 29 + (i % 8) * 1.15, .02, 36 + (i >> 3) * 1.15, 0, 0, 0, .55, -(+(q.get('old') ?? 6))); }; }
void harness({ modules: [stage, fx], sim, dist: 16, look: [P.x + (s === 'camp' ? 0 : 2), .6, P.z], events: (t, dt) => {
  if (every) { acc += dt; const o: SimEvent[] = []; while (acc > every) { acc -= every; if (s === 'weld') o.push({ t: 'build', x: 33, z: 38, k: 'weld' }); else if (s === 'step') { o.push({ t: 'step', x: 31 + (k % 12) * .5, z: 38, surf: (['dirt', 'water', 'snow', 'gravel'] as const)[k >> 2 & 3], run: true, crouch: false, who: 0 }); k++; } else { o.push({ t: 'shot', x: 24 + (k % 6) * .8 - 2, z: 33, y: 1.4, yaw: -Math.PI / 2, cal: '762x51', sup: false, barrel: 450, plat: 'g3', hits: [{ x: 24 + (k % 6) * .8 - 2, z: 29, y: 1.1 + (k % 4) * .25, mat: mats[k % 6] }] }); k++; } } return o; }
  if (!done && t >= at) { done = true; return evs; } if (!q.has('still') && done && t % 4 < dt) return evs; return []; } }).then(h => { (window as any).__fx = fx; (window as any).__h = h; });
