// Overlay tezgâhı. ?case=sel|hover|status|tank|mortar|fort|fortbad|mgnest|jammer|hub|trench|trenchbad|digtunnel|art|air|bal|recon|swarm|smoke|grenade|attack|fpv|build|points|front|strike|mines|pings|ug|menu
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim, mockStructure, mockUnit } from './mock';
import { OverlayRenderer } from '../render/overlay/index'; import type { GameApi, OrderPing, Tool } from '../game/controller';
import { Stance, type FactionId, type Role, type SimEvent, type Squad, type Structure, type Unit } from '../core/types'; import { env, type FrameCtx, type RenderModule } from '../render/shared/env'; import { VEHICLE } from '../core/defs'; import { FOOTPRINT, TUNNEL_Y } from '../core/layout';

const q = new URLSearchParams(location.search), cs = q.get('case') ?? 'sel', fac = (q.get('f') ?? 'west') as FactionId, me = ['west', 'east', 'rebel'].indexOf(fac);
const sim = mockSim(mockMap(96), false), T = sim.terrain, U: Unit[] = sim.units, S: Structure[] = sim.structures, squads = sim.squads as Squad[], sel = new Set<number>();
const foe: FactionId = fac === 'east' ? 'west' : 'east';
function squad(type: Squad['type'], roles: Role[], f: FactionId, x: number, z: number, select: boolean, o: Partial<Squad> = {}, each: (u: Unit, i: number) => void = () => { }): Unit[] {
  const id = squads.length + 1, us = roles.map((r, i) => { const u = mockUnit({ kind: 'soldier', type: r, faction: f, squad: id, x: x + (i % 3) * 2.6 + (i * 0.37 % 0.8), z: z + Math.floor(i / 3) * 2.8 + (i * 0.71 % 0.9), yaw: -0.6 + i * 0.1, aimYaw: -0.6 }); each(u, i); return u; });
  U.push(...us); squads.push({ id, player: us[0].player, type, members: us.map(u => u.id), name: type, veterancy: 0, order: 'idle', ox: x, oz: z, number: 1, ...o }); if (select) us.forEach(u => sel.add(u.id)); return us;
}
let tool: Tool = { kind: 'none' }, hover: GameApi['hover'] = { unit: -1, structure: -1, x: 50, z: 46 }, selS = -1; const pings: OrderPing[] = []; let events: (t: number) => SimEvent[] = () => []; let ug = false;
const vary = (u: Unit, i: number) => { u.hp *= [1, 0.82, 0.55, 0.28, 0.95, 0.7][i % 6]; u.ammo = u.maxAmmo * [0.9, 0.5, 0.15, 0.7, 1, 0.4][i % 6]; u.suppression = [0, 0.2, 0.6, 0.95, 0, 0.35][i % 6]; u.veterancy = [0, 1, 2, 3, 0, 1][i % 6]; };
const veh = (type: Unit['type'], f: FactionId, x: number, z: number, yaw: number, o: Partial<Unit> = {}) => { const u = mockUnit({ kind: 'vehicle', type, faction: f, x, z, yaw, aimYaw: yaw + 0.5, radius: 2, ...o }); U.push(u); return u; };
const put = (type: Structure['type'], x: number, z: number, yaw = 0, f: FactionId | null = fac, o: Partial<Structure> = {}) => { const s = mockStructure(type, x, z, yaw, f, o); S.push(s); return s; };
const rifles: Role[] = ['rifle', 'rifle', 'mg', 'at', 'medic', 'rifle'];

// ortak sahne: bir manga, bir tank, birkaç düşman
const A = squad('rifle', rifles, fac, 42, 46, true, { order: 'move', ox: 58, oz: 40 }, vary), tank = veh('tank', fac, 52, 53, -0.5), E = squad('rifle', ['rifle', 'mg', 'rifle'], foe, 58, 35, false), eTank = veh('ifv', foe, 66, 42, 2.4, { hp: 300, lastHit: 0 });
switch (cs) {
  case 'sel': sel.add(tank.id); squad('mg', ['mg', 'mg', 'rifle'], fac, 36, 54, true, { order: 'attack', ox: 58.5, oz: 36 }); break;
  case 'hover': sel.clear(); hover = { unit: E[1].id, structure: -1, x: E[1].x, z: E[1].z }; sel.add(tank.id); break;
  case 'hoverf': sel.clear(); hover = { unit: A[1].id, structure: -1, x: 0, z: 0 }; break;
  case 'status': { sel.clear(); const st: Partial<Unit>[] = [{ status: 'healing' }, { status: 'dragging' }, { ammo: 0, mag: 0 }, { status: 'suppressed', suppression: 0.9 }, { status: 'digging' }, { status: 'building' }, { status: 'piloting' }, { status: 'retreating' }, { downed: true, bleed: 0.35, stance: Stance.Prone }, { status: 'looting' }, { status: 'shelling' }, { status: 'assaulting' }]; const r: Role[] = Array(12).fill('rifle'); squad('rifle', r, fac, 50, 44, false, {}, (u, i) => { Object.assign(u, st[i]); if (i > 8) sel.add(u.id); u.veterancy = i % 4; }); break; }
  case 'tank': sel.clear(); sel.add(tank.id); break;
  case 'mg': sel.clear(); { const m = squad('mg', ['mg', 'mg', 'rifle'], fac, 47, 50, true); m.forEach(u => u.aimYaw = u.paimYaw = -0.9); } break;
  case 'mortar': sel.clear(); squad('mortar', ['mortar', 'mortar'], fac, 48, 50, true); break;
  case 'fort': tool = { kind: 'fort', type: 'bunker', x: 50, z: 47, yaw: -0.6, valid: true }; break;
  case 'fortbad': tool = { kind: 'fort', type: 'sandbag', x: 50, z: 47, yaw: -0.6, valid: false }; break;
  case 'mgnest': tool = { kind: 'fort', type: 'mgnest', x: 48, z: 48, yaw: -0.7, valid: true }; break;
  case 'jammer': tool = { kind: 'fort', type: 'jammer', x: 48, z: 48, yaw: 0, valid: true }; break;
  case 'hub': tool = { kind: 'fort', type: 'dronehub', x: 48, z: 48, yaw: 0, valid: true }; break;
  case 'trench': case 'trenchbad': case 'digtunnel': { const p: { x: number; z: number }[] = []; for (let i = 0; i <= 60; i++) p.push({ x: 40 + i * 0.32, z: 46 + Math.sin(i * 0.09) * 5 }); tool = { kind: cs === 'digtunnel' ? 'digtunnel' : 'trench', path: p, cost: 60, valid: cs !== 'trenchbad' }; break; }
  case 'art': tool = { kind: 'power', power: 'artillery', x: 52, z: 44, yaw: 0, aiming: false }; break;
  case 'air': tool = { kind: 'power', power: 'airstrike', x: 50, z: 46, yaw: -0.4, aiming: true }; break;
  case 'smoke': tool = { kind: 'power', power: 'smoke', x: 50, z: 46, yaw: 0.8, aiming: true }; break;
  case 'bal': tool = { kind: 'power', power: 'ballistic', x: 50, z: 46, yaw: 0, aiming: false }; break;
  case 'recon': tool = { kind: 'power', power: 'recon', x: 50, z: 46, yaw: 0, aiming: false }; break;
  case 'swarm': tool = { kind: 'power', power: 'fpvswarm', x: 50, z: 46, yaw: 0, aiming: false }; break;
  case 'grenade': tool = { kind: 'grenade' }; hover = { unit: -1, structure: -1, x: 55, z: 41 }; break;
  case 'attack': tool = { kind: 'attackMove' }; hover = { unit: -1, structure: -1, x: 54, z: 44 }; break;
  case 'fpv': sel.clear(); squad('drone', ['droneop', 'droneop'], fac, 44, 52, true); tool = { kind: 'fpv' }; hover = { unit: eTank.id, structure: -1, x: eTank.x, z: eTank.z }; break;
  case 'build': { const b = put('shop', 46, 42, 0, fac), n = put('mgnest', 56, 50, -0.6, fac), h = put('house_b', 60, 38, Math.PI / 2, null, { capture: 0.45, capturingPlayer: me, player: -1 }); put('bunker', 44, 56, 0, fac, { built: 0.4 }); b.garrison = A.slice(0, 4).map((u, i) => { u.garrison = b.id; u.slot = [0, 2, 8, 17][i]; return u.id; }); selS = n.id; hover = { unit: -1, structure: b.id, x: 0, z: 0 }; n.garrison = [A[4].id]; A[4].garrison = n.id; A[4].slot = 0; void h; break; }
  case 'points': case 'front': { sel.clear(); const P = sim.points as any[]; P.length = 0; const mk = (id: number, x: number, z: number, o: object) => P.push({ id, name: 'P' + id, x, z, r: 7, owner: -1, progress: 0, capturing: -1, contested: false, sector: id, locked: false, ...o }); mk(0, 32, 44, { owner: me, progress: 1 }); mk(1, 48, 46, { owner: me, progress: 0.65, capturing: me === 1 ? 0 : 1, contested: true }); mk(2, 64, 42, { owner: me === 1 ? 0 : 1, progress: 1, locked: cs === 'front' }); mk(3, 48, 64, { progress: 0.4, capturing: me }); if (cs === 'front') { sim.mode.id = 'frontlines'; P.pop(); } break; }
  case 'strike': { sel.clear(); const at = +(q.get('at') ?? 0.4); let done = false; events = t => { if (done || t < at) return []; done = true; return [{ t: 'power', power: 'ballistic', player: 1 - Math.min(1, me), x: 56, z: 40, yaw: 0 }, { t: 'power', power: 'artillery', player: me, x: 36, z: 54, yaw: 0 }]; }; break; }
  case 'mines': sel.clear(); for (let i = 0; i < 7; i++) put('mine', 40 + i * 2.2, 44 + (i % 2) * 1.6, 0, fac); for (let i = 0; i < 3; i++) put('ied', 44 + i * 5, 50, 0, fac); for (let i = 0; i < 4; i++) put('mine', 54 + i * 2, 38 + i, 0, foe); if (fac === 'rebel') tool = { kind: 'power', power: 'detonate', x: 49, z: 48, yaw: 0, aiming: false }; else hover = { unit: -1, structure: S[S.length - 5].id, x: 0, z: 0 }; break;
  case 'pings': sel.clear(); (['move', 'attack', 'garrison', 'build', 'tunnel', 'rally', 'fpv'] as const).forEach((k, i) => pings.push({ kind: k, x: 38 + i * 4.2, z: 57 - i * 4.2, at: 0 })); break;
  case 'ug': ug = true; [...U].forEach(u => { if (u.squad === 1) { u.layer = 1; u.x += 4; u.z += 1; } }); break;
  case 'crowd': sel.clear(); for (let k = 0; k < 14; k++) squad('rifle', rifles, k % 3 === 2 ? foe : fac, 24 + (k % 5) * 10, 36 + Math.floor(k / 5) * 10, k < 9, { order: 'move', ox: 70, oz: 40 + k }, vary); break;
}
for (const u of U) { if (u.kind !== 'drone') u.y = u.layer ? T.baseHeightAt(u.x, u.z) + TUNNEL_Y : T.heightAt(u.x, u.z); if (u.garrison >= 0) { const s = S.find(s => s.id === u.garrison)!, l = FOOTPRINT[s.type].slots[u.slot]; u.x = s.x + l.x; u.z = s.z + l.z; u.y = T.baseHeightAt(s.x, s.z) + l.y; } u.px = u.x; u.pz = u.z; u.py = u.y; }
for (const s of S) s.y = T.baseHeightAt(s.x, s.z);
const game = { state: cs === 'menu' ? 'menu' : 'playing', sim, me, selection: sel, selectedStructure: selS, get hover() { return hover; }, get tool() { return tool; }, speed: 1, underground: ug, droneView: -1, pings, settings: { friendlyBars: q.get('bars') ?? 'damaged' } } as unknown as GameApi;

let soldiersOnly = false;
// yer tutucu gövdeler: örtme davranışını görmek için
const dummy: RenderModule = {
  init(scene) {
    const m = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }), FC = { west: 0x8d8763, east: 0x4d5644, rebel: 0x6b5a41 }; const add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number, yaw: number) => { const o = new THREE.Mesh(g, m(c)); o.position.set(x, y, z); o.rotation.y = -yaw; o.castShadow = o.receiveShadow = true; scene.add(o); };
    for (const u of U) { if (u.kind === 'soldier') { if (u.downed) add(new THREE.CapsuleGeometry(0.22, 1.1).rotateZ(Math.PI / 2).translate(0, 0.2, 0), FC[u.faction], u.x, u.y, u.z, u.yaw); else add(new THREE.CapsuleGeometry(0.24, 1.25).translate(0, 0.86, 0), FC[u.faction], u.x, u.y, u.z, u.yaw); } else if (!soldiersOnly) { const V = VEHICLE[u.type as 'tank']; add(new THREE.BoxGeometry(V.len, 1.3, V.wid).translate(0, 0.9, 0), FC[u.faction], u.x, u.y, u.z, u.yaw); add(new THREE.BoxGeometry(2.6, 0.8, 2.1).translate(0, 1.9, 0), FC[u.faction], u.x, u.y, u.z, u.aimYaw); add(new THREE.BoxGeometry(4, 0.18, 0.18).translate(3, 2, 0), FC[u.faction], u.x, u.y, u.z, u.aimYaw); } }
    for (const s of S) { const F = FOOTPRINT[s.type]; if (!soldiersOnly || s.isBuilding) add(new THREE.BoxGeometry(F.w, F.h, F.d).translate(0, F.h / 2, 0), s.isBuilding ? 0x8c8a82 : 0x6b543b, s.x, s.y, s.z, s.yaw); }
    if (ug && !soldiersOnly) { const g = new THREE.PlaneGeometry(96, 96, 96, 96).rotateX(-Math.PI / 2).translate(48, 0, 48), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, T.baseHeightAt(P.getX(i), P.getZ(i)) + TUNNEL_Y); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, m(0x4a4038))); }
  }, update() { }, dispose() { },
};
const ov = new OverlayRenderer(game); if (cs === 'ug' && !q.has('ug')) { location.search += '&ug'; }
const look: [number, number, number] | undefined = ug ? [48, T.baseHeightAt(48, 48) + TUNNEL_Y, 48] : undefined;
if (!q.has('real')) harness({ modules: [dummy, ov], sim, dist: 60, look, ground: !ug, events: t => events(t) }).then(h => perf(h.ctx));
else real();
function perf(ctx: FrameCtx) { if (q.has('perf')) { const n = 400, t0 = performance.now(); for (let i = 0; i < n; i++) ov.update(ctx); console.warn('update ort. ms', ((performance.now() - t0) / n).toFixed(3)); } }

/** ?real=1: gerçek arazi + tahkimat + araç + atmosfer + son-işlem hattıyla (time=, weather=) */
async function real(): Promise<void> {
  const [{ TerrainRenderer }, { FortsRenderer }, { VehiclesRenderer }, { Atmosphere, Pipeline }] = await Promise.all([import('../render/terrain'), import('../render/forts'), import('../render/vehicles'), import('../render/post')]);
  const map = sim.map; map.time = (q.get('time') ?? 'dusk') as typeof map.time; map.weather = (q.get('weather') ?? 'clear') as typeof map.weather; map.biome = (q.get('biome') ?? 'steppe') as typeof map.biome;
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#000'; const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.domElement.style.cssText = 'width:100vw;height:100vh;display:block';
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, 1, 600), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, f = new THREE.Vector3(n('x', 48), 0, n('z', 48)); f.y = ug ? look![1] : T.heightAt(f.x, f.z); const dist = n('dist', 70), yaw = n('yaw', Math.PI / 4), pt = n('pitch', 0.85);
  cam.position.set(f.x + Math.cos(yaw) * Math.cos(pt) * dist, f.y + Math.sin(pt) * dist, f.z + Math.sin(yaw) * Math.cos(pt) * dist); cam.lookAt(f); cam.updateMatrixWorld(); env.uMapSize.value = map.size;
  const mods: RenderModule[] = [new Atmosphere(), new TerrainRenderer(), new FortsRenderer(), new VehiclesRenderer(), dummy, ov]; soldiersOnly = true; for (const m of mods) await m.init(scene, map, sim);
  const pipe = new Pipeline(r, scene, cam); pipe.setQuality('high'); pipe.setSize(innerWidth, innerHeight, 1); pipe.setMap(map); const ctx: FrameCtx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim, viewer: Math.max(0, me), reveal: true, camera: cam, focus: f, viewRadius: dist * 0.6, underground: ug, quality: 'high' };
  const frame = (dt: number, draw: boolean) => { sim.step(dt); ctx.dt = ctx.simDt = dt; ctx.time = sim.time; env.uTime.value = ctx.time; for (const e of events(ctx.time)) for (const m of mods) m.onEvent?.(e, ctx); for (const m of mods) m.update(ctx); pipe.update({ underground: env.uUnderground.value, droneView: 0, thermal: 0, suppress: 0, grain: true, paused: false, time: ctx.time, focusDist: dist }); if (draw) pipe.render(dt); };
  const pre = Math.round(n('t', 1) / 0.05); for (let i = 0; i < pre; i++) { frame(0.05, i > pre - 5); if (i % 4 === 0) await new Promise(k => setTimeout(k, 10)); } perf(ctx); Object.assign(window, { __ready: true, __info: { ...r.info.render } });
  if (!q.has('still')) { let last = performance.now(); const loop = (t: number) => { frame(Math.min(0.05, (t - last) / 1000), true); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}
