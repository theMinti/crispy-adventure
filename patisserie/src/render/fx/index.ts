// Efekt modülü: 8 havuzlanmış instanced çizim (boşta yalnız toz zerreleri: 1). group dünya kökünde (kimlik dönüşümü) durmalı.
import * as THREE from 'three';
import type { FxHandle, FxModule } from '../contracts';
import { env, type Ctx } from '../shared/env';
import { Pool, rnd, rr } from './pool';
import { dropMat, moteMat, puffMat, sparkMat, steamMat, uPxH, uSunny } from './soft';
import { coinGeo, coinMat, confGeo, confMat, heartGeo, heartMat } from './solid';
export { createHeatHaze, type HeatHaze } from './soft';
export { createTransition, type Transition } from './screens';
const EMIT = 32, LAYERS = 3, SMOKES = 8, MOTES = 300, TAU = Math.PI * 2;
interface Slot { used: boolean; gen: number; p: THREE.Vector3; lag: THREE.Vector3; s: number; to: number; size: number; stopping: boolean; seed: number; acc: number }
const slots = (n: number): Slot[] => Array.from({ length: n }, () => ({ used: false, gen: 0, p: new THREE.Vector3(), lag: new THREE.Vector3(), s: 0, to: 0, size: 1, stopping: false, seed: 0, acc: 0 }));
const NOOP: FxHandle = { set() {}, move() {}, stop() {} };
function open(list: Slot[], p: THREE.Vector3, strength: number, size: number): FxHandle {
  let o = list.find(x => !x.used) ?? null; if (!o) for (const x of list) if (x.stopping && (!o || x.s < o.s)) o = x; if (!o) return NOOP; // dolu: sessizce yok say
  const sl = o; sl.used = true; sl.stopping = false; sl.p.copy(p); sl.lag.copy(p); sl.s = 0; sl.to = strength; sl.size = size; sl.seed = rnd(); sl.acc = 0; const gen = ++sl.gen, ok = () => sl.gen === gen && !sl.stopping;
  return { set(k) { if (ok()) sl.to = Math.max(0, k); }, move(v) { if (ok()) sl.p.copy(v); }, stop() { if (ok()) { sl.stopping = true; sl.to = 0; } } };
}
export function createFx(): FxModule {
  const group = new THREE.Group(); group.name = 'fx'; const quad = new THREE.PlaneGeometry(1, 1), T = env.uTime, col = new THREE.Color(), c2 = new THREE.Color(), res = new THREE.Vector2(); let layers = LAYERS;
  // ── buhar ──
  const steams = slots(EMIT), smokes = slots(SMOKES), sg = new THREE.InstancedBufferGeometry(), strip = new THREE.PlaneGeometry(1, 1, 1, 14); sg.index = strip.index; sg.setAttribute('position', strip.attributes.position); sg.setAttribute('uv', strip.attributes.uv);
  const sa = new Float32Array(EMIT * LAYERS * 8), sb = new THREE.InstancedInterleavedBuffer(sa, 8); sb.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('iA', new THREE.InterleavedBufferAttribute(sb, 4, 0)); sg.setAttribute('iB', new THREE.InterleavedBufferAttribute(sb, 4, 4)); sg.instanceCount = 0;
  const steam = new THREE.Mesh(sg, steamMat()); steam.name = 'fx-steam'; steam.renderOrder = 20; steam.frustumCulled = false; steam.visible = false; steam.raycast = () => {};
  // ── havuzlar ──
  const puffs = new Pool(quad, puffMat(), 192, 21, 'fx-puff'), drops = new Pool(quad, dropMat(), 640, 23, 'fx-drop'), sparks = new Pool(quad, sparkMat(), 320, 24, 'fx-spark'), hearts = new Pool(heartGeo(), heartMat(), 48, 0, 'fx-heart'), coins = new Pool(coinGeo(), coinMat(), 48, 0, 'fx-coin'), conf = new Pool(confGeo(), confMat(), 420, 0, 'fx-confetti'), pools = [puffs, drops, sparks, hearts, coins, conf];
  // ── toz zerreleri ──
  const mg = new THREE.InstancedBufferGeometry(); mg.index = quad.index; mg.setAttribute('position', quad.attributes.position); const ma = new Float32Array(MOTES * 4), mz = new Float32Array(MOTES); for (let i = 0; i < MOTES; i++) { for (let k = 0; k < 4; k++) ma[i * 4 + k] = rnd(); mz[i] = i % 2; } mg.setAttribute('iM', new THREE.InstancedBufferAttribute(ma, 4)); mg.setAttribute('iZ', new THREE.InstancedBufferAttribute(mz, 1)); mg.instanceCount = MOTES;
  const motes = new THREE.Mesh(mg, moteMat()); motes.name = 'fx-mote'; motes.frustumCulled = false; motes.renderOrder = 19; motes.raycast = () => {};
  group.add(motes, steam, ...pools.map(p => p.mesh));
  const smokeCol = new THREE.Color(0x383634), gold = new THREE.Color(0xffbe48), PINK = [0xc40a28, 0xd91c40, 0xee4a70].map(c => new THREE.Color(c)), CONF = [0xc8102e, 0xf7ae00, 0x3a9f4a, 0x38a4d6, 0xf0557f, 0xfff1d6, 0x0f6a50, 0xe08a10].map(c => new THREE.Color(c));
  const ease = (sl: Slot, dt: number) => { sl.s += (sl.to - sl.s) * (1 - Math.exp(-dt * (sl.stopping ? 2.2 : 3.2))); if (sl.stopping && sl.s < 0.01) sl.used = false; };
  return {
    group,
    update(ctx: Ctx) {
      const now = T.value, dt = Math.min(ctx.dt, 0.1); ctx.renderer.getDrawingBufferSize(res); uPxH.value = res.y; uSunny.value += ((ctx.weather === 'sun' ? 1 : 0.25) - uSunny.value) * Math.min(1, dt * 2);
      let n = 0; for (const sl of steams) { if (!sl.used) continue; ease(sl, dt); if (!sl.used) continue; sl.lag.lerp(sl.p, 1 - Math.exp(-dt * 3.5)); if (sl.s < 0.004) continue;
        const lx = (sl.lag.x - sl.p.x) * 0.8, lz = (sl.lag.z - sl.p.z) * 0.8, m = Math.min(1, Math.max(0, sl.size - 0.4)) * 0.028 * sl.size;
        for (let k = 0; k < layers; k++) { const o = n++ * 8, a = sl.seed * TAU + k * 2.1; sa[o] = sl.p.x + Math.cos(a) * m; sa[o + 1] = sl.p.y; sa[o + 2] = sl.p.z + Math.sin(a) * m; sa[o + 3] = sl.s * (k ? 0.7 : 1); sa[o + 4] = lx; sa[o + 5] = lz; sa[o + 6] = (sl.seed + k * 0.37) % 1; sa[o + 7] = sl.size * (k === 1 ? 0.72 : 1); } }
      sg.instanceCount = n; steam.visible = n > 0; if (n) sb.needsUpdate = true;
      for (const sl of smokes) { if (!sl.used) continue; ease(sl, dt); if (!sl.used) continue; sl.acc += dt * 9 * Math.min(1.5, 0.35 + sl.s);
        while (sl.acc >= 1) { sl.acc -= 1; const a = rnd() * TAU, r = 0.03 * rnd(); puffs.emit(sl.p.x + Math.cos(a) * r, sl.p.y, sl.p.z + Math.sin(a) * r, now, rr(-0.06, 0.06), rr(0.1, 0.3), rr(-0.06, 0.06), rr(1.8, 2.7), smokeCol, rr(0.035, 0.055), rnd(), Math.min(0.85, 0.62 * sl.s), rr(0.1, 0.17), 0.045); } }
      for (const p of pools) p.tick(now);
    },
    setQuality(q) { layers = q === 'low' ? 1 : q === 'med' ? 2 : LAYERS; mg.instanceCount = q === 'low' ? 110 : q === 'med' ? 200 : MOTES; },
    steam: (p, strength = 1, size = 1) => open(steams, p, strength, size),
    smoke: (p, strength = 1) => open(smokes, p, strength, 1),
    flour(p, amount = 1, color = 0xfffaf0) {
      col.set(color); const k = Math.min(2, Math.max(0.15, amount)), t = T.value, q = Math.sqrt(k), n = Math.round(7 + 10 * q);
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(), v = rr(0.12, 0.42) * q, up = rr(0.05, 0.42) * q; puffs.emit(p.x, p.y + 0.012, p.z, t + rnd() * 0.05, Math.cos(a) * v, up, Math.sin(a) * v, rr(0.9, 1.7), col, rr(0.028, 0.05) * q, rnd(), rr(0.5, 0.82), rr(-0.012, 0.016), 0.018); }
      for (let i = Math.round(60 * q); i > 0; i--) { const a = rnd() * TAU, v = rr(0.1, 0.75) * q; drops.emit(p.x, p.y + 0.01, p.z, t, Math.cos(a) * v, rr(0.15, 1.05) * q, Math.sin(a) * v, rr(0.6, 1.5), col, rr(0.0007, 0.0018), rnd(), 0, rr(0.5, 1.3), rr(4, 7)); }
    },
    sparkle(p, n = 16, color = 0xffc23a) {
      col.set(color); c2.copy(col).lerp(PINK[2], 0.35); const t = T.value;
      for (let i = 0; i < n; i++) { const a = rnd() * TAU, u = rr(-0.1, 1), h = Math.sqrt(1 - u * u), r = rr(0.02, 0.06), v = rr(0.1, 0.38); sparks.emit(p.x + Math.cos(a) * h * r, p.y + u * r, p.z + Math.sin(a) * h * r, t + rnd() * 0.3, Math.cos(a) * h * v, u * v + 0.08, Math.sin(a) * h * v, rr(0.5, 1), col, rr(0.012, 0.03) * (i % 5 ? 1 : 1.35), rnd(), 0, 0.02); }
      for (let i = 0; i < n * 2; i++) { const a = rnd() * TAU, u = rr(-0.1, 1), h = Math.sqrt(1 - u * u), v = rr(0.2, 0.7); sparks.emit(p.x, p.y + 0.01, p.z, t + rnd() * 0.2, Math.cos(a) * h * v, u * v, Math.sin(a) * h * v, rr(0.5, 1.2), i % 3 ? col : c2, rr(0.0008, 0.002), rnd(), 1, -0.015); }
    },
    hearts(p, n = 6) { const t = T.value; for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = rr(0.04, 0.16); hearts.emit(p.x + Math.cos(a) * 0.02, p.y, p.z + Math.sin(a) * 0.02, t + (i / Math.max(1, n)) * 0.45, Math.cos(a) * v, rr(0.25, 0.5), Math.sin(a) * v, rr(1.2, 1.9), PINK[i % 3], rr(0.011, 0.02), rnd()); } },
    coins(p, n = 6) { const t = T.value; for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = rr(0.05, 0.22); coins.emit(p.x, p.y, p.z, t + i * 0.035, Math.cos(a) * v, rr(1, 1.5), Math.sin(a) * v, rr(0.75, 1.05), gold, rr(0.0095, 0.0115), rnd(), 3.2, rr(7, 13)); } },
    confetti(p) { const t = T.value; for (let i = 0; i < 180; i++) { const a = rnd() * TAU, h = rr(0.2, 1.8), curl = i % 9 === 0; conf.emit(p.x, p.y, p.z, t + rnd() * 0.12, Math.cos(a) * h, rr(1.6, 4.6), Math.sin(a) * h, rr(2.4, 4.2), CONF[(rnd() * CONF.length) | 0], curl ? 0.011 : rr(0.009, 0.016), rnd(), curl ? 1 : 0, rr(2.4, 3.6), rr(0.32, 0.6)); } },
    splash(p, color) { col.set(color); const t = T.value; for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU + rnd() * 0.5, v = rr(0.12, 0.42); drops.emit(p.x + Math.cos(a) * 0.012, p.y, p.z + Math.sin(a) * 0.012, t + rnd() * 0.04, Math.cos(a) * v, rr(0.4, 1), Math.sin(a) * v, rr(0.35, 0.6), col, i % 4 ? rr(0.0016, 0.003) : rr(0.0034, 0.005), rnd(), 1, 6.5, 0.4); } },
  };
}
