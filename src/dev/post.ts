// Işık + hava + son-işlem tezgâhı (kendi render döngüsü; Pipeline'ı gerçek zinciriyle dener).
// ?sheet=dusk-clear-steppe,night-rain-urban,...  → birleşik pafta (her hücre W/sütun)  | tekli: ?time=&weather=&biome=&dist=&q=
// ?maps=steppe,city,desert,forest,factory[@dist=70;q=low;drone=1...]  → gerçek harita + gerçek sim + tüm render modülleri
// ek: fog=1 | ug=1 | drone=1&signal=.6 | thermal=1 | flash=.4 | shock=1 | sup=.7 | raw=1 (son-işlemsiz) | frames=N
import * as THREE from 'three';
import { Atmosphere, Pipeline } from '../render/post';
import { WeatherField } from '../render/post/weather';
import { env, type FrameCtx, type Quality, type RenderModule } from '../render/shared/env';
import { applyWorldFx, uberMaterial } from '../render/shared/worldfx';
import { GeoBuilder } from '../render/shared/geo';
import { Rng } from '../core/rng';
import { Surface, type Biome, type MapData, type TimeOfDay, type Weather } from '../core/types';
import { mockMap, mockSim } from './mock';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, str = (k: string, d: string) => q.get(k) ?? d;
document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
const N = 96, extra: string[] = [], combos = (q.get('sheet') ?? `${str('time', 'dusk')}-${str('weather', 'clear')}-${str('biome', 'steppe')}`).split(',').map((s, i) => { const [a, e] = s.split('@'); extra[i] = e ?? ''; return a.split('-') as [TimeOfDay, Weather, Biome]; });
const cols = combos.length === 1 ? 1 : combos.length <= 4 ? 2 : 3, rows = Math.ceil(combos.length / cols), W = Math.floor(innerWidth / cols), H = Math.floor(innerHeight / rows);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }), sheet = combos.length > 1 ? Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }) : null, g2 = sheet?.getContext('2d');
document.body.append(sheet ?? renderer.domElement); renderer.domElement.style.cssText = 'width:100vw;height:100vh;display:block';

// --- maket ---------------------------------------------------------------------------------------------------------
const base = mockMap(N), sim = mockSim(base, false), scene = new THREE.Scene(), h = (x: number, z: number) => sim.terrain.heightAt(x, z), r = new Rng(5);
const fogArr = sim.fog(0); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = Math.hypot(i - 42, j - 50), b = Math.hypot(i - 64, j - 40); fogArr[j * N + i] = a < 13 || b < 8 ? 2 : a < 24 || b < 18 ? 1 : 0; }
{ // arazi: yüzey rengine göre köşe boyası + etek
  const S = 2, M = N * S, g = new THREE.PlaneGeometry(N, N, M, M).rotateX(-Math.PI / 2).translate(N / 2, 0, N / 2), P = g.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color();
  const tone: Record<number, string> = { [Surface.Grass]: '#6f7040', [Surface.Dirt]: '#8a7350', [Surface.Mud]: '#5b4a35', [Surface.Road]: '#5e5a54', [Surface.Concrete]: '#8c8a82', [Surface.Sand]: '#a58c62', [Surface.Water]: '#3b4a48', [Surface.Field]: '#8d7b45' };
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), xi = Math.min(N - 1, x | 0), zi = Math.min(N - 1, z | 0); P.setY(i, h(x, z)); c.set(tone[base.surface[zi * N + xi]] ?? '#6f7040'); if (base.dig[zi * N + xi] > 0) c.set('#5b4a35'); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, applyWorldFx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { grime: 0.9 })); m.receiveShadow = m.castShadow = true; scene.add(m);
  const e = new GeoBuilder().set({ c: 0x4a3c2c }); for (let i = 0; i < N; i += 2) for (const [x, z, w, d] of [[i + 1, 0, 2, 0.1], [i + 1, N, 2, 0.1], [0, i + 1, 0.1, 2], [N, i + 1, 0.1, 2]]) { const t = h(x, z) + 0.05; e.box(w, t + 6, d, x, (t - 6) / 2, z); } const em = new THREE.Mesh(e.build(), uberMaterial()); em.receiveShadow = true; scene.add(em);
}
const men: [number, number][] = [], b = new GeoBuilder(), put = (x: number, z: number, yaw: number, f: () => void) => { b.push(x, h(x, z), z, yaw); f(); b.pop(); };
const house = (w: number, d: number, fl: number, wall: number, roof: number, flat: boolean) => () => {
  const H0 = fl * 3; b.box(w, H0, d, 0, H0 / 2, 0, { c: wall, shade: 0.25 }); for (let f = 0; f < fl; f++) for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) { const lit = r.chance(0.3); b.box(1.1, 1.2, 0.12, i * w * 0.3, f * 3 + 1.7, s * d / 2, { c: lit ? 0xffb45e : 0x1c2226, rough: 0.15, emis: lit ? 0.9 : 0 }); b.box(0.12, 1.2, 1.1, s * w / 2, f * 3 + 1.7, i * d * 0.3, { c: 0x1c2226, rough: 0.15 }); }
  if (flat) { b.box(w + 0.3, 0.3, d + 0.3, 0, H0 + 0.1, 0, { c: 0x77746c }); for (const s of [-1, 1]) { b.box(w + 0.3, 0.7, 0.25, 0, H0 + 0.5, s * d / 2, { c: wall }); b.box(0.25, 0.7, d + 0.3, s * w / 2, H0 + 0.5, 0, { c: wall }); } b.box(1.6, 1.1, 1.2, w * 0.2, H0 + 0.8, 0, { c: 0x9aa0a2, metal: 0.8, rough: 0.35 }); }
  else b.extrude([[-w / 2 - 0.4, 0], [0, 2.4], [w / 2 + 0.4, 0]], d + 0.8, 0, H0, 0, { c: roof });
};
put(30, 74, 0, house(9, 7, 1, 0xb09a78, 0x7c4429, false)); put(46, 78, Math.PI / 2, house(9, 8, 2, 0x9c8f80, 0x6a4030, false)); put(65, 74, 0, house(12, 9, 3, 0x9a968c, 0, true)); put(60, 28, 0.3, house(8, 6, 1, 0xa08a68, 0x5d4a3a, false)); put(76, 56, 0, house(10, 9, 2, 0x8d887c, 0, true));
const tank = (body: number, dark: number, acc: number) => () => { b.extrude([[-3.1, 0.7], [-2.8, 1.35], [2.2, 1.4], [3.4, 0.95], [2.9, 0.5]], 2.3, 0, 0, 0, { c: body, bevel: 0.06 }); for (const s of [-1, 1]) { b.box(6.2, 0.75, 0.6, 0, 0.5, s * 1.35, { c: 0x25241f, rough: 0.6, metal: 0.4 }); b.box(6.3, 0.12, 0.7, 0, 1.02, s * 1.4, { c: dark }); } b.box(2.9, 0.75, 2.0, -0.2, 1.75, 0, { c: body, taper: [0.8, 0.8] }); b.beam([1, 1.8, 0], [4.6, 1.95, 0], 0.1, 8, { c: dark, metal: 0.6, rough: 0.4 }); b.box(0.5, 0.06, 1.3, -1.2, 2.15, 0, { c: acc }); };
put(50, 59, 0.3, tank(0x8d8763, 0x6c6a49, 0x4fa8e0)); put(38, 62, 2.7, tank(0x4d5644, 0x39402f, 0xe0523a)); put(58, 48, -0.5, tank(0x8d8763, 0x6c6a49, 0x4fa8e0));
for (let i = 0; i < 34; i++) { const a = i / 34; put(22 + a * 38, 43 + Math.sin(i) * 0.6, r.range(-0.3, 0.3), () => b.box(1.1, 0.32, 0.5, 0, 0.16, 0, { c: 0x9a8a66, jitter: 0.05 }).box(1, 0.3, 0.45, 0.1, 0.45, 0, { c: 0x8c7c5a, jitter: 0.05 })); }
for (let i = 0; i < 26; i++) { const x = r.range(26, 66), z = r.range(38, 56), f = r.int(0, 2); men.push([x, z]); put(x, z, r.range(0, 6.28), () => { b.box(0.22, 0.8, 0.36, 0, 0.42, 0, { c: [0x6c6a49, 0x39402f, 0x6b5a41][f] }).box(0.32, 0.62, 0.5, 0, 1.1, 0, { c: [0x8d8763, 0x4d5644, 0x3d3a36][f] }).ball(0.17, 1, 0.02, 1.58, 0, { c: [0x6c6a49, 0x39402f, 0x8a6a3c][f] }).beam([0, 1.2, 0.2], [0.8, 1.3, 0.1], 0.04, 4, { c: 0x202020, metal: 0.6, rough: 0.4 }).box(0.14, 0.12, 0.56, 0, 1.25, 0, { c: [0x4fa8e0, 0xe0523a, 0xe6b13c][f] }); }); }
for (let i = 0; i < 90; i++) { const x = r.range(4, N - 4), z = r.chance(0.7) ? r.range(3, 34) : r.range(82, 94), s = r.range(0.8, 1.3); if (Math.hypot(x - 60, z - 28) < 8 || Math.hypot(x - 14, z - 19) < 8) continue; put(x, z, r.range(0, 6), () => { b.cyl(0.12 * s, 0.2 * s, 2 * s, 6, 0, 1 * s, 0, { c: 0x4d3a28 }); if (i % 4) for (let k = 0; k < 3; k++) b.cyl(0.05, (1.5 - k * 0.35) * s, 1.9 * s, 7, 0, (2.2 + k * 1.15) * s, 0, { c: [0x3f4d2c, 0x4a5733, 0x35432a][k], jitter: 0.1 }); else b.ball(1.5 * s, 1, 0, 3.2 * s, 0, { c: 0x5b6334, jitter: 0.3 }); }); }
for (let i = 0; i < 4; i++) put(20 + i * 18, 64.5, 0, () => b.cyl(0.08, 0.1, 5.4, 6, 0, 2.7, 0, { c: 0x55585a, metal: 0.6, rough: 0.5 }).box(0.8, 0.14, 0.3, 0.3, 5.35, 0, { c: 0xffd9a0, emis: 1.4 }));
put(37, 61, 0, () => { for (let i = 0; i < 7; i++) b.cyl(0.02, 0.45, r.range(1, 2.2), 5, r.range(-0.9, 0.9), 2.3, r.range(-0.7, 0.7), { c: i % 2 ? 0xff7a1e : 0xffc04a, emis: 3 }); });
const maket = new THREE.Mesh(b.build(), uberMaterial()); maket.castShadow = maket.receiveShadow = true; scene.add(maket);
const surface = scene.children.filter(o => (o as THREE.Mesh).isMesh); let tunnel: THREE.Object3D;
{ const t = new GeoBuilder().set({ c: 0x6b543b }); for (let i = 22; i < 74; i += 2) for (const s of [-1, 1]) t.box(2, 2.2, 0.2, i, h(i, 48) - 4.1, 48 + s * 1.2, { shade: 0.4 }); for (let i = 22; i < 74; i += 2) t.box(2, 0.1, 2.4, i, h(i, 48) - 5.2, 48, { c: 0x5b4a35 }); for (let i = 26; i < 74; i += 8) t.box(0.2, 0.2, 0.2, i, h(i, 48) - 3.3, 47, { c: 0xffc070, emis: 3 }); const m = new THREE.Mesh(t.build(), uberMaterial()); scene.add(m); tunnel = m; }
function under(on: boolean) { for (const o of surface) o.visible = !on; tunnel.visible = on; }

// --- kamera ve döngü -----------------------------------------------------------------------------------------------
WeatherField.viewH = H; const cam = new THREE.PerspectiveCamera(num('fov', 26), W / H, 1, 600), focus = new THREE.Vector3(num('x', 49), 0, num('z', 57)); focus.y = h(focus.x, focus.z);
const place = (dist: number, yaw: number, pitch: number) => { cam.position.set(focus.x + Math.cos(yaw) * Math.cos(pitch) * dist, focus.y + Math.sin(pitch) * dist, focus.z + Math.sin(yaw) * Math.cos(pitch) * dist); cam.lookAt(focus); cam.updateMatrixWorld(); };
const dist = num('dist', 78); place(dist, num('yaw', Math.PI / 4), num('pitch', 0.85));
const quality = str('q', 'high') as Quality, pipe = new Pipeline(renderer, scene, cam); pipe.setQuality(quality); pipe.setSize(W, H, num('dpr', 1));
const ctx: FrameCtx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim, viewer: 0, reveal: true, camera: cam, focus, viewRadius: dist * 0.6, underground: false, quality };
let atmo: Atmosphere | null = null, t = 20;
const setup = (c: [TimeOfDay, Weather, Biome]) => { atmo?.dispose(); const map: MapData = { ...base, time: c[0], weather: c[1], biome: c[2] }; atmo = new Atmosphere(); atmo.init(scene, map, sim); atmo.setQuality(ctx.quality); pipe.setMap(map); if (q.has('heat')) { const a: number[] = []; for (const [x, z] of men.slice(0, 21)) a.push(x, h(x, z), z, 0.8); a.push(50, h(50, 59), 59, 3.6, 58, h(58, 48), 48, 3.6); pipe.setHeat(a, a.length / 4); } };
const frame = (dt: number) => { t += dt; ctx.dt = ctx.simDt = dt; ctx.time = t; atmo!.update(ctx); pipe.update({ underground: env.uUnderground.value, droneView: num('drone', 0), thermal: num('thermal', 0), suppress: num('sup', 0), signal: num('signal', 1), flash: num('flash', 0), shake: num('shake', 0), grain: !q.has('nograin'), paused: q.has('paused'), time: t, focusDist: cam.position.distanceTo(focus) }); if (q.has('raw')) { renderer.setRenderTarget(null); renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25; renderer.render(scene, cam); } else pipe.render(dt); };
const wait = () => new Promise(r => setTimeout(r, 120));
if (q.has('maps')) void real(); else (async () => {
  const pre = num('frames', 3);
  for (let i = 0; i < combos.length; i++) {
    for (const [k, v] of new URLSearchParams(extra[i].replace(/;/g, '&'))) q.set(k, v); { const d = num('dist', 78); place(d, num('yaw', Math.PI / 4), num('pitch', 0.85)); cam.fov = num('fov', 26); cam.updateProjectionMatrix(); ctx.viewRadius = d * 0.6; ctx.reveal = !+(q.get('fog') ?? 0); ctx.underground = !!+(q.get('ug') ?? 0); under(ctx.underground); }
    ctx.quality = str('q', 'high') as Quality; pipe.setQuality(ctx.quality); setup(combos[i]); if (ctx.underground || num('sup', 0)) for (let k = 0; k < 20; k++) { frame(k < 18 ? 0.1 : 0.03); if (k < 18) k += 5; }
    await wait(); if (num('shock', 0)) { pipe.addShockwave(new THREE.Vector3(50, h(50, 52), 52), 1); pipe.addShockwave(new THREE.Vector3(66, h(66, 62), 62), 0.35); } for (let k = 0; k < pre; k++) frame(num('shock', 0) ? 0.07 : 0.033);
    if (g2) { const x = (i % cols) * W, y = Math.floor(i / cols) * H; g2.drawImage(renderer.domElement, x, y, W, H); g2.font = '600 13px sans-serif'; g2.fillStyle = '#000a'; g2.fillRect(x, y, 300, 20); g2.fillStyle = '#fff'; g2.fillText((combos[i].join(' · ') + ' ' + extra[i]), x + 6, y + 14); }
  }
  if (q.has('perf')) { // kademe başına süre; yazılımsal GPU'da yalnız oranlar anlamlı
    const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), out: string[] = [];
    for (const t of ['low', 'medium', 'high', 'ultra'] as Quality[]) { ctx.quality = t; pipe.setQuality(t); for (let i = 0; i < 3; i++) frame(0.016); sync(); let m = Infinity; for (let i = 0; i < 6; i++) { const t0 = performance.now(); frame(0.016); sync(); m = Math.min(m, performance.now() - t0); } out.push(`${t}: ${m.toFixed(0)} ms, ${renderer.info.render.calls} çağrı`); } console.warn('PERF\n' + out.join('\n'));
  }
  Object.assign(window, { __info: { ...renderer.info.render }, __ready: true, __pipe: pipe, __atmo: atmo });
  if (!q.has('still')) { let last = performance.now(); const loop = (now: number) => { frame(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
})();

/** Gerçek haritalar: oyunun kullandığı modüllerin tümü, yapay zekâlı sim birkaç saniye ilerletilmiş hâlde. perf=1 → kademe başına kare süresi (yazılımsal GPU; yalnız oranlar anlamlı). */
async function real(): Promise<void> {
  const [{ buildMap }, { Sim }, { Commander }, T, P, B, F, I, V, X] = await Promise.all([import('../maps/index'), import('../sim/sim'), import('../sim/commander'), import('../render/terrain/index'), import('../render/props/index'), import('../render/buildings/index'), import('../render/forts/index'), import('../render/infantry/index'), import('../render/vehicles/index'), import('../render/fx/index')]);
  const Tun = (F as unknown as { TunnelRenderer?: new () => RenderModule }).TunnelRenderer, list = q.get('maps')!.split(','), modes = q.get('modes')?.split(','), cells = modes ? modes.length : list.length, cols = cells === 1 ? 1 : cells <= 4 ? 2 : 3, rows = Math.ceil(cells / cols), W = Math.floor(innerWidth / cols), H = Math.floor(innerHeight / rows);
  WeatherField.viewH = H; const cv = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }), g = cv.getContext('2d')!; document.body.replaceChildren(cells > 1 ? cv : renderer.domElement); const perf: string[] = [];
  for (let c = 0; c < list.length; c++) {
    const [id, e] = list[c].split('@'); for (const [k, v] of new URLSearchParams((e ?? '').replace(/;/g, '&'))) q.set(k, v);
    const map = buildMap(id as never, { seed: 3, weather: (q.get('weather') ?? undefined) as Weather | undefined, time: (q.get('time') ?? undefined) as TimeOfDay | undefined } as never), sim = new Sim(map, { mode: 'skirmish', map: map.id, faction: 'west', enemies: ['east', 'rebel'], difficulty: 'hard', attacker: true, seed: 3 }); sim.commanders.push(new Commander(sim, 0)); for (const p of sim.players) p.supply = 900; for (let i = 0; i < 20 * num('t', 45); i++) { sim.step(); if (i < 20 * num('t', 45) - 40) sim.events.length = 0; }
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(num('fov', 26), W / H, 2, 600), quality = str('q', 'high') as Quality, focus = new THREE.Vector3(num('x', map.size / 2), 0, num('z', map.size / 2));
    if (!q.has('x')) { let best = 0; for (const u of sim.units) { if (!u.alive) continue; let n = 0; for (const o of sim.units) if (o.alive && Math.hypot(o.x - u.x, o.z - u.z) < 22) n += o.player === u.player ? 1 : 2; if (n > best) { best = n; focus.set(u.x, 0, u.z); } } } focus.y = sim.terrain.baseHeightAt(focus.x, focus.z) + (num('ug', 0) ? -5.2 : 0);
    const D = num('dist', 78), yaw = num('yaw', Math.PI / 4), pt = num('pitch', 0.85); cam.position.set(focus.x + Math.cos(yaw) * Math.cos(pt) * D, focus.y + Math.sin(pt) * D, focus.z + Math.sin(yaw) * Math.cos(pt) * D); cam.lookAt(focus); cam.updateMatrixWorld();
    const atmo = new Atmosphere(), mods: RenderModule[] = [atmo, new T.TerrainRenderer(), new P.PropsRenderer(), new B.BuildingsRenderer(), new F.FortsRenderer(), new F.FlagsRenderer(), ...(Tun ? [new Tun()] : []), new I.InfantryRenderer(), new V.VehiclesRenderer(), new V.ProjectilesRenderer(), new X.FxRenderer()];
    const infM: THREE.Material[] = []; for (let i = 0; i < mods.length; i++) { const m = mods[i], had = new Set(scene.children); try { await m.init(scene, map, sim); if (m instanceof I.InfantryRenderer) for (const o of scene.children) if (!had.has(o)) o.traverse(k => { const mt = (k as THREE.Mesh).material; if (mt) infM.push(...(Array.isArray(mt) ? mt : [mt])); }); m.setQuality?.(quality); } catch (e) { console.error('modül atlandı', m.constructor.name, e); mods.splice(i--, 1); } }
    const pipe = new Pipeline(renderer, scene, cam); pipe.setQuality(quality); pipe.setSize(W, H, 1); pipe.setMap(map); const ctx: FrameCtx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim, viewer: 0, reveal: !num('fog', 0), camera: cam, focus, viewRadius: D * 0.62, underground: !!num('ug', 0), quality }; let clock = 5; const heat = new Float32Array(96);
    const frame = (dt: number, draw: boolean) => { clock += dt; sim.step(); ctx.dt = ctx.simDt = dt; ctx.time = sim.time; for (const ev of sim.events) for (const m of mods) m.onEvent?.(ev, ctx); sim.events.length = 0; for (const m of mods) m.update(ctx);
      let n = 0; if (num('thermal', 0)) for (const u of sim.units) if (n < 24 && u.alive && u.kind !== 'drone' && Math.hypot(u.x - focus.x, u.z - focus.z) < D * 0.6) { heat.set([u.x, u.y, u.z, u.kind === 'vehicle' ? 3.6 : 0.8], n * 4); n++; } pipe.setHeat(heat, n);
      pipe.update({ underground: env.uUnderground.value, droneView: num('drone', 0), thermal: num('thermal', 0), suppress: num('sup', 0), signal: num('signal', 1), flash: num('flash', 0), grain: true, paused: false, time: clock, focusDist: D }); if (draw) pipe.render(dt); };
    for (let i = 0; i < 14; i++) { frame(0.05, i > 10); if (i === 11) { await wait(); if (num('shock', 0)) pipe.addShockwave(new THREE.Vector3(focus.x, focus.y, focus.z), 1); } }
    const cell = (k: number, t: string) => { const x = (k % cols) * W, y = Math.floor(k / cols) * H; g.drawImage(renderer.domElement, x, y, W, H); g.font = '600 13px sans-serif'; g.fillStyle = '#000a'; g.fillRect(x, y, 300, 20); g.fillStyle = '#fff'; g.fillText(t, x + 6, y + 14); };
    // sil=1 → piyade okunurluğu: askerli/askersiz kare farkı (0-255) ve perdesiz (hava katmanı + pus kapalı) hâle göre korunan oran
    const sil = (): string => {
      if (!q.has('sil')) return ''; const c2 = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true })!, wx = scene.getObjectByName('post:weather'), hz = env.uHaze.value.x;
      const grab = (men: boolean, air: boolean) => { for (const m of infM) m.colorWrite = m.depthWrite = men; if (wx) wx.visible = air; env.uHaze.value.x = air ? hz : 0; pipe.update({ underground: 0, droneView: 0, thermal: 0, suppress: 0, flash: 0, grain: false, paused: false, time: clock, focusDist: camera2() }); pipe.render(0); c2.drawImage(renderer.domElement, 0, 0, W, H); return c2.getImageData(0, 0, W, H).data; }, camera2 = () => cam.position.distanceTo(focus);
      const A = grab(true, true), B = grab(false, true), D0 = grab(true, false), E = grab(false, false); for (const m of infM) m.colorWrite = m.depthWrite = true; if (wx) wx.visible = true; env.uHaze.value.x = hz; let n = 0, ab = 0, de = 0;
      const df = (p: Uint8ClampedArray, r: Uint8ClampedArray, i: number) => Math.hypot(p[i] - r[i], p[i + 1] - r[i + 1], p[i + 2] - r[i + 2]) / 1.732; for (let i = 0; i < A.length; i += 4) { const d = df(D0, E, i); if (d > 10) { n++; de += d; ab += df(A, B, i); } }
      const t = ` | siluet ${(ab / Math.max(1, n)).toFixed(0)}/${(de / Math.max(1, n)).toFixed(0)} = %${(100 * ab / Math.max(1, de)).toFixed(0)} (${n} px)`; console.warn('SIL ' + id + ' ' + map.time + '/' + map.weather + ' d' + camera2().toFixed(0) + t); return t; };
    if (!modes) cell(c, `${id} ${map.time}/${map.weather} ${e ?? ''}`), sil();
    else for (let k = 0; k < modes.length; k++) { // aynı harita, farklı kipler (yeniden yüklemeden)
      for (const [a, b] of new URLSearchParams(modes[k].replace(/;/g, '&'))) q.set(a, b); const d = num('dist', 78), p2 = num('pitch', 0.85), y2 = num('yaw', Math.PI / 4); cam.fov = num('fov', 26); cam.updateProjectionMatrix(); cam.position.set(focus.x + Math.cos(y2) * Math.cos(p2) * d, focus.y + Math.sin(p2) * d, focus.z + Math.sin(y2) * Math.cos(p2) * d); cam.lookAt(focus); cam.updateMatrixWorld(); ctx.viewRadius = d * 0.62; ctx.reveal = !num('fog', 0); ctx.underground = !!num('ug', 0);
      if (ctx.underground !== env.uUnderground.value > 0.5) for (let i = 0; i < 8; i++) frame(0.06, false); if (num('shock', 0)) pipe.addShockwave(focus.clone(), 1); for (let i = 0; i < 2; i++) frame(num('shock', 0) ? 0.09 : 0.05, true); cell(k, `${id} ${map.time}/${map.weather} ${modes[k]}`); sil();
    }
    if (q.has('perf')) { const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (const t of ['low', 'medium', 'high', 'ultra'] as Quality[]) { ctx.quality = t; for (const m of mods) m.setQuality?.(t); pipe.setQuality(t); for (let i = 0; i < 3; i++) frame(0.05, true); sync(); let all = Infinity; for (let i = 0; i < 6; i++) { const t0 = performance.now(); pipe.render(0.016); sync(); all = Math.min(all, performance.now() - t0); } const i0 = { ...renderer.info.render }; perf.push(`${t}: ${all.toFixed(0)} ms, ${i0.calls} çağrı, ${(i0.triangles / 1e3).toFixed(0)}k üçgen`); } console.warn('PERF ' + id + '\n' + perf.join('\n')); }
    Object.assign(window, { __info: { ...renderer.info.render } }); if (list.length > 1) { pipe.dispose(); for (const m of mods) m.dispose(); }
  }
  Object.assign(window, { __ready: true });
}
