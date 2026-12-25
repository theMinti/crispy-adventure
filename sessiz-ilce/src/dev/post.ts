// Son işlem + hava tezgâhı. ?look=noon|golden|dusk|night|overcast|rain|storm|snow|fog  &state=hurt|bleed|panic|tired|drunk|infected|pain|dead|crit  &raw (post kapalı, three AgX)  &tone=aces  &q=low..ultra  &lose (bağlam kaybı denemesi)  &mock (hazır modülleri kullanma)
import * as THREE from 'three';
import { harness } from './harness'; import { mockSim } from './mock'; import { GeoBuilder } from '../render/shared/geo'; import { uberMaterial } from '../render/shared/worldfx';
import { env, type Quality, type RenderModule } from '../render/shared/env'; import { G, type SimEvent } from '../core/types'; import { Post, Weather } from '../render/post';
const Q = new URLSearchParams(location.search), look = Q.get('look') ?? 'golden', state = Q.get('state') ?? '', q = (Q.get('q') ?? 'high') as Quality;
interface P { hour: number; sun: [number, number, number]; col: [number, number, number]; I: number; sky: [number, number, number]; gnd: [number, number, number]; hemi: number; night?: number; w?: any }
const PRE: Record<string, P> = {
  noon: { hour: 12, sun: [-.45, .82, -.35], col: [1, .95, .86], I: 3.2, sky: [.50, .58, .68], gnd: [.30, .26, .20], hemi: 1.5, w: { cloud: .3 } },
  golden: { hour: 17, sun: [-.80, .36, -.48], col: [1, .74, .46], I: 3.1, sky: [.44, .50, .64], gnd: [.27, .22, .18], hemi: 1.15, w: { cloud: .25, fog: .06 } },
  dusk: { hour: 19, sun: [-.85, .22, -.4], col: [.9, .5, .36], I: .9, sky: [.26, .30, .46], gnd: [.12, .11, .12], hemi: 1.0, night: .45, w: { cloud: .4, fog: .1 } },
  night: { hour: 1, sun: [-.5, .72, .45], col: [.42, .54, .82], I: .55, sky: [.075, .095, .16], gnd: [.03, .03, .04], hemi: 1.5, night: 1, w: { cloud: .3, fog: .12 } },
  overcast: { hour: 13, sun: [-.45, .82, -.35], col: [.8, .84, .9], I: .8, sky: [.55, .6, .66], gnd: [.3, .28, .25], hemi: 2.1, w: { cloud: .95 } },
  rain: { hour: 14, sun: [-.45, .82, -.35], col: [.75, .82, .9], I: .55, sky: [.45, .51, .58], gnd: [.24, .23, .22], hemi: 1.9, w: { cloud: 1, rain: .5, wetGround: .9, wind: .4, fog: .12 } },
  storm: { hour: 16, sun: [-.45, .82, -.35], col: [.7, .78, .9], I: .4, sky: [.36, .42, .50], gnd: [.2, .2, .2], hemi: 1.8, w: { cloud: 1, rain: 1, wetGround: 1, wind: .95, thunder: 1, fog: .15 } },
  snow: { hour: 11, sun: [-.45, .82, -.35], col: [.85, .88, .95], I: .9, sky: [.55, .6, .68], gnd: [.4, .4, .42], hemi: 1.7, w: { cloud: 1, snow: .8, snowCover: .85, wind: .45, temp: -3 } },
  fog: { hour: 8, sun: [-.8, .5, -.35], col: [.9, .86, .8], I: 1.1, sky: [.55, .59, .64], gnd: [.3, .29, .27], hemi: 1.6, w: { cloud: .7, fog: .9, wind: .15 } },
};
const p = PRE[look] ?? PRE.golden, sim = mockSim({ hour: p.hour, weather: p.w }), W = sim.world, pl = sim.player;
Object.assign(pl, { hp: 100, blood: 100, panic: 0, pain: 0, wounds: [], fatigue: 20, endurance: 90 }); pl.moods = {};
if (state === 'hurt') pl.hp = 14; if (state === 'bleed') { pl.hp = 60; pl.blood = 55; pl.wounds = [{ kind: 'deep', part: 'lArm', sev: 1, bleed: 1, bandage: 0, stitched: false, splint: false, dis: false, infect: 0, age: 0 }, { kind: 'cut', part: 'torso', sev: .6, bleed: .6, bandage: 0, stitched: false, splint: false, dis: false, infect: 0, age: 0 }]; }
if (state === 'panic') pl.panic = 95; if (state === 'tired') pl.fatigue = 96; if (state === 'drunk') pl.drunk = 85; if (state === 'infected') { pl.infected = true; pl.infection = .85; } if (state === 'dead') pl.dead = true;
env.uSunDir.value.set(...p.sun).normalize(); env.uSunColor.value.setRGB(...p.col); env.uSkyColor.value.setRGB(...p.sky); env.uGroundColor.value.setRGB(...p.gnd); env.uNight.value = p.night ?? 0;

/** Hazır modüller (varsa) gerçek hâliyle, yoksa kaba kutular. */
const found = Q.has('mock') ? {} : import.meta.glob(['../render/{terrain,buildings,interior,street,foliage,characters,light,fx}/index.ts']), mods: RenderModule[] = [], have = new Set<string>();
for (const k in found) { const n = k.split('/')[2]; try { const m: any = await (found as any)[k](), C = m[({ terrain: 'Terrain', buildings: 'Buildings', street: 'Street', foliage: 'Foliage', characters: 'Characters', interior: 'Interior', light: 'Light', fx: 'Fx' } as any)[n]]; if (C) { mods.push(new C()); have.add(n); } } catch (e) { console.log('modül atlandı', n, String(e)); } }
const mockScene: RenderModule = {
  init(s) {
    const add = (g: THREE.BufferGeometry, cut?: number) => { const m = new THREE.Mesh(g, uberMaterial(cut !== undefined ? { cut } : {})); m.castShadow = m.receiveShadow = true; s.add(m); };
    if (!have.has('terrain')) { const col: any = { [G.grass]: 0x6a6845, [G.asphalt]: 0x3a3b3c, [G.sidewalk]: 0x7d7b74, [G.dirt]: 0x6b5840, [G.field]: 0x4a3d2e, [G.water]: 0x2c3a40, [G.gravel]: 0x6f6b62 }; const g = new GeoBuilder(); for (let z = 0; z < W.N; z++) for (let x = 0; x < W.N; x++) { const i = z * W.N + x; if (!W.floor[i]) g.set({ c: col[W.ground[i]] ?? 0x5f5f45 }).box(1, .1, 1, x + .5, -.05, z + .5); } add(g.build()); }
    if (!have.has('buildings')) for (const b of W.buildings) { if (!b) continue; const g = new GeoBuilder(), H = b.wallH * b.storeys, w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; g.set({ c: b.id & 1 ? 0xb5a88e : 0x8b9a92 }).box(w, H, d, cx, H / 2, cz).set({ c: 0x7d4531 }).box(w + .7, .25, d + .7, cx, H + .12, cz).box(w * .7, .5, d * .7, cx, H + .5, cz); for (let i = 1; i < w; i += 2) for (let k = 0; k < b.storeys; k++) g.set({ c: 0x20262a }).box(.9, 1.1, .08, b.x0 + i + .3, 1.5 + k * b.wallH, b.z1 + .02); add(g.build(), 1.1); }
    if (!have.has('street')) { const g = new GeoBuilder(); for (const o of W.props) { if (W.floor[(o.z | 0) * W.N + (o.x | 0)]) continue; const car = /car|pickup|wreck|minibus/.test(o.kind); if (car) g.set({ c: 0x6c4a3a }).box(4.2, .8, 1.8, o.x, .8, o.z).set({ c: 0x23282c }).box(2.1, .7, 1.6, o.x - .2, 1.5, o.z); else if (/lamp|pole/.test(o.kind)) g.set({ c: 0x4a4a48 }).box(.14, 5.6, .14, o.x, 2.8, o.z).box(1.2, .1, .1, o.x, 5.6, o.z + .3).set({ c: 0xffc070, emis: 1 } as any).box(.5, .1, .3, o.x, 5.5, o.z + .6).set({ emis: 0 }); else g.set({ c: 0x5e4630 }).box(.9, .8, .9, o.x, .4, o.z); } add(g.build()); }
    if (!have.has('foliage')) { const g = new GeoBuilder(); for (const t of W.trees) { const h = t.kind === 'bush' ? 1 : 5.5 * t.s; if (h > 1) g.set({ c: 0x4a3a2a }).box(.25, h * .5, .25, t.x, h * .25, t.z); g.set({ c: t.kind === 'pine' ? 0x33402c : 0x7a5a2c }).box(h * .3, h * .5, h * .3, t.x, h * .62, t.z).box(h * .42, h * .24, h * .42, t.x, h * .5, t.z); } add(g.build(), 1.4); }
    if (!have.has('characters')) { const g = new GeoBuilder(); for (const a of [...sim.zombies, pl]) if (a.act !== 'dead') g.set({ c: a === pl ? 0x3f4d5a : 0x565a48 }).box(.34, .8, .5, a.x, .4, a.z).box(.36, .65, .55, a.x, 1.12, a.z).set({ c: 0x9a7f68 }).box(.26, .28, .24, a.x, 1.6, a.z); add(g.build()); }
  }, update() { }, dispose() { },
};
if (!have.has('light')) { // sahte ışık ızgarası: lamba, ateş, bakkal içi; a: gökyüzü
  const N = W.N, d = new Float32Array(N * N * 4), on = (p.night ?? 0) > .2 || look === 'storm' ? 1 : .1, L = [...sim.lights.map(l => ({ x: l.x, z: l.z, r: l.r, k: l.k, c: new THREE.Color(l.col) })), { x: 40, z: 33.5, r: 7, k: .9, c: new THREE.Color(0xffc890) }, { x: 50.5, z: 34, r: 11, k: 1.3, c: new THREE.Color(0xffb866) }];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = (z * N + x) * 4; d[i + 3] = W.floor[i / 4] ? 0 : 1; for (const l of L) { const q0 = Math.max(0, 1 - Math.hypot(x + .5 - l.x, z + .5 - l.z) / l.r), a = q0 * q0 * l.k * on * (W.floor[i / 4] ? 0 : 1); d[i] += l.c.r * a; d[i + 1] += l.c.g * a; d[i + 2] += l.c.b * a; } }
  const h = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) h[i] = THREE.DataUtils.toHalfFloat(d[i]); const t = new THREE.DataTexture(h, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; env.uLight.value = t;
}
if (Q.has('fow')) { const n = 64, d = new Uint8Array(n * n * 4); for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const a = Math.hypot(x - 31, z - 38); d[(z * n + x) * 4] = Math.max(0, Math.min(255, (13 - a) * 120)); } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; env.uVis.value = t; env.uVisRect.value.set(0, 0, n, 1); }
const lights: RenderModule = { init(s) { const sun = new THREE.DirectionalLight(env.uSunColor.value, p.I); sun.position.set(31, 0, 38).addScaledVector(env.uSunDir.value, 60); sun.target.position.set(31, 0, 38); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -36; c.right = c.top = 36; c.near = 5; c.far = 140; sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; s.add(sun, sun.target, new THREE.HemisphereLight(env.uSkyColor.value, env.uGroundColor.value, p.hemi)); }, update() { }, dispose() { } };
let post: Post | null = null, sent = false; const raw = Q.has('raw'), weather = new Weather();
await harness({
  modules: [...(have.has('light') ? [] : [lights]), mockScene, ...mods, weather], sim, lights: false, ground: false, dist: 34, quality: q, tone: raw,
  onFrame(ctx) { if (post) post.condition.update(ctx); },
  render(r, s, c, ctx) {
    if (raw) { r.render(s, c); return; } if (!post) { post = new Post(r, s, c); post.setQuality(q); post.setTone(Q.get('tone') === 'aces' ? 'aces' : 'agx'); post.setSettings({ grain: +(Q.get('grain') ?? .5) }); (window as any).__post = post; addEventListener('resize', () => { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); post!.setSize(innerWidth, innerHeight); }); }
    post.render(ctx); if (!sent && (state === 'pain' || state === 'crit')) { sent = true; const e: SimEvent = state === 'pain' ? { t: 'hurt', part: 'torso', kind: 'bite', dmg: 22 } : { t: 'zhit', id: 1, x: 0, z: 0, y: 1.6, yaw: 0, part: 1, dmg: 99, kill: true, gore: 0 }; post.onEvent(e); ctx.dt = .02; post.render(ctx); }
    if (state === 'dead' || state === 'tired') { ctx.dt = 0; post.condition.dead = Math.min(post.condition.dead, .62); if (state === 'tired') post.condition.lid = .5; post.render(ctx); }
    if (Q.has('lose')) { const x = r.getContext().getExtension('WEBGL_lose_context')!; x.loseContext(); post.render(ctx); setTimeout(() => { x.restoreContext(); setTimeout(() => { post!.render(ctx); (window as any).__ready = true; }, 300); }, 200); }
  },
});

