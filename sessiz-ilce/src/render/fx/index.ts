// Efektler modülü: olay reçeteleri (events.ts) + sürekli kaynaklar (ateş, soba, yanan zombi, kan gölü, nefes, sinek, baca, sis kutusu).
import * as THREE from 'three';
import type { Prop, SimEvent, SimView, Zombie } from '../../core/types';
import { inside } from '../../core/grid';
import { clamp, lerp, lerpAngle } from '../../core/math';
import { hash } from '../../core/rng';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { GeoBuilder } from '../shared/geo';
import { uberMaterial } from '../shared/worldfx';
import { Emitter, FIRE, HOT, SMOKE, SOOT, ST, VAPOR, WHITE } from './emit';
import { Recipes } from './events';
import { MK, T } from './marks';

/** yanan alan ya da yanan eşya; k: 0..1 yumuşak açılıp kapanma */
interface Src { used: boolean; prop: Prop | null; x: number; z: number; r: number; k: number; on: boolean; t0: number; seed: number }
interface Fly { on: boolean; x0: number; z0: number; x1: number; z1: number; t0: number; dur: number; mol: boolean; smoke: boolean; seed: number }
const FIREPROP: Record<string, number> = { b_campfire: 1, grill: 2, stovewood: 3, oven: 4, stove: 5, b_generator: 6 };
const NS = 128, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

export class Fx implements RenderModule {
  /** Gerçek namlu ucu (silah/karakter modülünden). true dönerse oyuncu atışlarında kullanılır. */
  muzzleOverride?: (out: THREE.Vector3) => boolean;
  /** 0 kan yok .. 1 tam (ayarlardan) */
  gore = 1;
  /** Kamera sarsıntısı 0..1; oyun okur, modül söndürür. */
  shake = 0;

  private e!: Emitter; private R!: Recipes; private src: Src[] = []; private fly: Fly[] = []; private smokes = new Float32Array(8 * 4); private si = 0;
  private bottle!: THREE.InstancedMesh; private last = -1; private scan = 0; private revP = -1; private pooled = new Map<number, number>(); private charred = new Set<number>(); private chim = new Float32Array(24); private nch = 0;
  private bleedD = 0; private bleedT = 0; private lx = 0; private lz = 0; private breathT = 0; private fireId = -1; private fireK = 0; private flick = 0;

  init(scene: THREE.Scene, sim: SimView): void {
    this.e = new Emitter(scene); this.R = new Recipes(this.e, this); this.R.bind(sim);
    for (let i = 0; i < NS; i++) this.src.push({ used: false, prop: null, x: 0, z: 0, r: 0, k: 0, on: false, t0: 0, seed: 0 }); for (let i = 0; i < 6; i++) this.fly.push({ on: false, x0: 0, z0: 0, x1: 0, z1: 0, t0: 0, dur: 1, mol: false, smoke: false, seed: 0 });
    const g = new GeoBuilder().set({ c: 0xffffff, rough: .3 }).cyl(.042, .045, .17, 8, 0, 0, 0).cyl(.016, .04, .06, 8, 0, .115, 0).cyl(.016, .016, .07, 6, 0, .175, 0).box(.03, .06, .03, .01, .23, 0, { c: 0xcfc2a4, rough: 1, rz: -.3 }).build();
    this.bottle = new THREE.InstancedMesh(g, uberMaterial({ key: 'fxbtl' }), 6); this.bottle.frustumCulled = false; this.bottle.count = 0; this.bottle.name = 'fx-thrown'; this.bottle.castShadow = true; this.bottle.setColorAt(0, _c.set(0xffffff)); scene.add(this.bottle);
  }
  /** İsteğe bağlı: atlasları yükleme ekranında pişir (çağrılmazsa ilk karede olur). */
  prewarm(r: THREE.WebGLRenderer): void { this.e.prewarm(r); }
  setQuality(q: Quality): void { this.e.setQuality(q); }
  onEvent(ev: SimEvent, ctx: FrameCtx): void { this.e.now = ctx.time; this.e.focus.copy(ctx.focus); this.e.rad = ctx.viewRadius * 1.1; this.R.on(ev, ctx.sim); }

  // --- Recipes'in kullandıkları
  kick(v: number): void { this.shake = Math.min(1, Math.max(this.shake, v) + v * .15); }
  arm(x0: number, z0: number, x1: number, z1: number, dur: number, k: string): void { for (const f of this.fly) if (!f.on) { f.on = true; f.x0 = x0; f.z0 = z0; f.x1 = x1; f.z1 = z1; f.t0 = this.e.now; f.dur = Math.max(.1, dur); f.mol = k.includes('molotov'); f.smoke = k.includes('smoke'); f.seed = this.e.r(); return; } }
  /** Molotof düştü: sim.fires gelene kadar alev boşluğu kalmasın */
  blaze(x: number, z: number, r: number): void { this.e.marks.add(MK.scorch, T.scorch, x, .015, z, 0, 0, this.e.r() * 6.28, r * 1.05, this.e.now, .25, 5); }

  private clear(): void { this.e.clear(); this.pooled.clear(); this.charred.clear(); for (const s of this.src) s.used = false; for (const f of this.fly) f.on = false; this.smokes.fill(0); this.revP = -1; this.scan = 0; this.fireK = 0; this.shake = 0; }
  private slot(): Src | null { for (const s of this.src) if (!s.used) return s; return null; }
  private open(s: Src, p: Prop | null, x: number, z: number, r: number, t: number, k: number): void { s.used = true; s.prop = p; s.x = x; s.z = z; s.r = r; s.k = k; s.on = true; s.t0 = t; s.seed = hash(x * 100 | 0, z * 100 | 0); }

  private rescan(ctx: FrameCtx): void {
    const w = ctx.sim.world, S = this.src, t = ctx.time; for (const s of S) if (s.prop && (s.prop.removed || w.props[s.prop.id] !== s.prop)) s.used = false;
    for (const p of w.props) { if (!p || p.removed || !p.on || !FIREPROP[p.kind]) continue; let has = false; for (const s of S) if (s.used && s.prop === p) { has = true; break; } if (!has) { const s = this.slot(); if (!s) break; this.open(s, p, p.x, p.z, 1, t, t < 2 ? 1 : 0); } }
    this.nch = 0; if (ctx.sim.weather.temp < 6) for (const b of w.buildings) { if (!b || b.type !== 'house' || hash(b.id, 77) > .16 || this.nch >= 8) continue; const x = lerp(b.x0, b.x1, .3 + .4 * hash(b.id, 5)), z = lerp(b.z0, b.z1, .3 + .4 * hash(b.id, 6)); if (!this.e.near(x, z, 12)) continue; const o = this.nch++ * 3; this.chim[o] = x; this.chim[o + 1] = b.storeys * b.wallH + 2.2; this.chim[o + 2] = z; }
  }

  update(ctx: FrameCtx): void {
    const e = this.e, sim = ctx.sim, dt = ctx.simDt, t = ctx.time, w = sim.world; if (this.last >= 0 && (t < this.last - .5 || t > this.last + 600)) this.clear(); this.last = t; this.R.bind(sim); e.begin(ctx);
    this.shake *= Math.exp(-ctx.dt * 7.5); if (this.shake < .002) this.shake = 0;
    if ((this.scan -= dt) <= 0 || sim.rev.props !== this.revP) { this.scan = 1; this.revP = sim.rev.props; this.rescan(ctx); }
    if (dt > 0) { e.debris.step(Math.min(dt, .05), t, w); if (dt > .06) e.debris.step(Math.min(dt - .05, .05), t, w); e.marks.U.uWash.value += env.uRain.value * dt; }
    this.areas(sim, t); for (const s of this.src) if (s.used) this.burnSrc(s, ctx, dt, t); this.zombies(ctx, dt, t); this.player(ctx, dt, t); this.thrown(ctx, dt, t); this.ambient(dt, t); this.fireLight(ctx); e.end(ctx);
  }
  /** görünmeyen karoda parçacık üretimini kıs */
  private vis(x: number, z: number): number { const s = this.S; return inside(s.world, x, z) && s.vis[(z | 0) * s.world.N + (x | 0)] < 40 ? .3 : 1; }
  private S!: SimView;

  private areas(sim: SimView, t: number): void {
    this.S = sim; for (const s of this.src) if (s.used && !s.prop) s.on = false;
    for (const f of sim.fires) { let hit: Src | null = null; for (const s of this.src) if (s.used && !s.prop && Math.abs(s.x - f.x) + Math.abs(s.z - f.z) < .08) { hit = s; break; } if (!hit) { hit = this.slot(); if (!hit) break; this.open(hit, null, f.x, f.z, f.r, t, 0); this.e.marks.add(MK.scorch, T.scorch, f.x, .015, f.z, 0, 0, hit.seed * 6.28, f.r * 1.1, t, .4, 3, .7); } hit.on = true; hit.r = f.r; }
  }

  private burnSrc(s: Src, ctx: FrameCtx, dt: number, t: number): void {
    const e = this.e, p = s.prop, on = p ? !!p.on && !p.removed : s.on, K = p ? FIREPROP[p.kind] : 0; s.k = clamp(s.k + (on ? dt * (p ? 1.2 : 3) : -dt * .7), 0, 1); if (!on && s.k <= 0) { s.used = false; return; }
    if (!e.near(s.x, s.z, 3)) return; const x = s.x, z = s.z, v = this.vis(x, z), k = s.k, ind = ctx.sim.world.bld[(z | 0) * ctx.sim.world.N + (x | 0)] > 0;
    if (!p) { // yayılan alan alevi
      const r = s.r, age = t - s.t0, spread = 1 - Math.exp(-age * 2.4), n = Math.min(40, 2.4 + r * r * 3.4 | 0), id = s.seed * 1e5 | 0;
      for (let i = 0; i < n; i++) {
        const h = hash(i, id), a = i * 2.39996 + s.seed * 6.28 + h * .5, q = Math.sqrt((i + .3) / n) * (.9 + .2 * hash(i, id, 3)), d = q * r * .92; if (q > spread * 1.05 + .08) continue; const pul = .8 + .2 * Math.sin(t * (1.1 + h) + h * 40), x1 = x + Math.cos(a) * d, z1 = z + Math.sin(a) * d;
        const low = i % 2 === 1, sz = (1.15 - .55 * q) * (.6 + .75 * h) * pul; if (low) e.flame(0, x1, 0, z1, sz * .95 * (.35 + .65 * k), sz * .78, h, k * .85); else e.flame(0, x1, 0, z1, sz * 1.55 * (.35 + .65 * k), sz * .56, h, k * (.88 + .24 * h)); if (i % 4 === 0) e.flame(1, x1, .02, z1, .7, .75, h, k * .75);
      }
      for (let i = e.n(dt * Math.min(r, r * r) * 1.7 * k * v); i > 0; i--) { const a = e.r() * 6.283, d = Math.sqrt(e.r()) * r * .7; e.puff(ind ? ST.indoor : ST.smoke, t, x + Math.cos(a) * d, e.rr(1.3, 1.9), z + Math.sin(a) * d, 0, e.rr(.5, 1.1), 0, e.rr(2.2, 4), .25, e.rr(.7, 1.25), SOOT, .7, 0); } this.embers(dt * r * 5 * k * v, x, .5, z, r * .7);
      return;
    }
    const yaw = p.yaw ?? p.rot * Math.PI / 2, dx = Math.cos(yaw), dz = Math.sin(yaw), sd = s.seed;
    switch (K) {
      case 1: { e.flame(1, x, .08, z, .42, .4, sd, k * 1.1); for (let i = 0; i < 4; i++) { const a = i * 1.7 + sd * 6, h = i === 0 ? 1.15 : .62 + .2 * hash(i, 3), d = i === 0 ? 0 : .17; e.flame(0, x + Math.cos(a) * d, .06, z + Math.sin(a) * d, h * (.4 + .6 * k) * (.92 + .08 * Math.sin(t * 2.3 + i)), i === 0 ? .34 : .22, sd + i * .23, k); } if (e.r() < dt * 2.6 * k * v * e.q) e.puff(ind ? ST.indoor : ST.smoke, t, x + e.rr(-.1, .1), 1, z + e.rr(-.1, .1), 0, .5, 0, e.rr(2.6, 4.4), .12, e.rr(.45, .8), SMOKE, .75, .12); this.embers(dt * 4.5 * k * v, x, .4, z, .15); break; }
      case 2: { e.flame(1, x, .78, z, .3, .3, sd, k * 1.3); for (let i = -1; i < 2; i++) e.flame(0, x - dz * i * .2, .76, z + dx * i * .2, .24 + .08 * Math.sin(t * 1.9 + i * 2), .12, sd + i * .3, k * .8); if (e.r() < dt * 2 * k * v) e.puff(ST.smoke, t, x, 1, z, 0, .3, 0, 2.6, .1, .5, WHITE, .6); this.embers(dt * 1.2 * k * v, x, .8, z, .15); break; }
      case 3: { e.flame(0, x + dx * .34, .3, z + dz * .34, .26, .13, sd, k * .75); e.flame(1, x + dx * .33, .26, z + dz * .33, .2, .16, sd, k); break; }
      case 4: { for (let i = -1; i < 2; i++) e.flame(0, x + dx * .8 - dz * i * .3, .95, z + dz * .8 + dx * i * .3, .42, .22, sd + i * .31, k * .9); e.flame(1, x + dx * .85, .92, z + dz * .85, .4, .5, sd, k); if (e.r() < dt * .8 * v) e.puff(ST.indoor, t, x + dx * 1.05, 1.3, z + dz * 1.05, dx * .3, .3, dz * .3, 3, .1, .5, SMOKE, .5); break; }
      case 5: { for (let i = 0; i < 2; i++) e.flame(3, x + (i ? .15 : -.15) * dx - dz * (i ? .14 : -.14), .9, z + (i ? .15 : -.15) * dz + dx * (i ? .14 : -.14), .09, .1, sd + i * .4, k); break; }
      case 6: if (e.r() < dt * 5 * v) e.puff(ST.smoke, t, x + dx * .52, .62, z + dz * .52, dx * 1.1, .3, dz * 1.1, e.rr(1, 2), .05, e.rr(.25, .45), SMOKE, .55); break;
    }
  }
  private embers(n: number, x: number, y: number, z: number, r: number): void { const e = this.e; for (let i = e.n(n); i > 0; i--) e.glow(5, e.now, x + e.rr(-r, r), y + e.rr(0, .4), z + e.rr(-r, r), e.rr(-.3, .3), e.rr(.8, 2), e.rr(-.3, .3), e.rr(.9, 2.2), .014, 0, .8, .7, FIRE, e.rr(2, 5), 0, 0, 0, 0, .8); }

  private zombies(ctx: FrameCtx, dt: number, t: number): void {
    const e = this.e, hot = ctx.sim.weather.temp > 4; for (const q of ctx.sim.zombies) {
      const dead = q.state === 'dead'; if (!dead && !(q.burn > 0)) continue; const x = lerp(q.px, q.x, ctx.alpha), z = lerp(q.pz, q.z, ctx.alpha); if (!e.near(x, z, 3)) continue; if (dead) this.corpse(q, t, hot); if (q.burn > 0) this.torch(q, x, z, lerpAngle(q.pyaw, q.yaw, ctx.alpha), dt, t);
    }
  }
  private corpse(q: Zombie, t: number, hot: boolean): void {
    const e = this.e, age = t - q.deadT; if (!this.pooled.has(q.id)) { this.pooled.set(q.id, t); if (this.gore > 0 && !(q.burn > 0)) { const a = hash(q.id, 9) * 6.28, s = (q.kind === 'brute' ? 1.15 : .78) * (.8 + .45 * hash(q.id, 4)); e.marks.add(MK.blood, T.pool + (hash(q.id, 2) * 3 | 0), q.x + Math.cos(q.yaw) * .25, .018, q.z + Math.sin(q.yaw) * .25, 0, 0, a, s * Math.min(1, .4 + this.gore * .6), q.deadT + .7, .12, 26); } }
    if (hot && age > 40 && env.uRain.value < .3 && hash(q.id, 31) < .6) e.flame(2, q.x + Math.cos(q.yaw) * .2, .55, q.z + Math.sin(q.yaw) * .2, 1, .62, hash(q.id, 8), clamp((age - 40) / 20, 0, 1) * (1 - env.uNight.value * .6));
  }
  private torch(q: Zombie, x: number, z: number, yaw: number, dt: number, t: number): void {
    const e = this.e, v = this.vis(x, z), sd = hash(q.id, 12), lie = q.state === 'dead' || q.state === 'down' || q.state === 'crawl' || !q.legs, dx = Math.cos(yaw), dz = Math.sin(yaw), k = clamp(q.burn * 3, 0, 1), lx = clamp(-q.vx * .35, -.8, .8), lz = clamp(-q.vz * .35, -.8, .8);
    if (lie) for (let i = 0; i < 4; i++) e.flame(0, x + dx * (i - 1.5) * .42, .06, z + dz * (i - 1.5) * .42, .6 + .3 * hash(i, q.id), .27, sd + i * .27, k, lx, lz, .32);
    else { e.flame(0, x, .1, z, .8, .28, sd, k * .8, lx, lz, .32); e.flame(0, x - dz * .16, .7, z + dx * .16, .95, .3, sd + .31, k, lx, lz, .32); e.flame(0, x + dz * .16, .95, z - dx * .16, .9, .27, sd + .57, k, lx, lz, .32); e.flame(0, x + dx * .1, 1.35, z + dz * .1, .75, .22, sd + .83, k, lx, lz, .32); }
    if (e.r() < dt * 7 * v * e.q) e.puff(ST.smoke, t, x, lie ? .6 : 1.9, z, 0, .6, 0, e.rr(1.6, 3), .15, e.rr(.45, .8), SOOT, .85, .2); this.embers(dt * 5 * v, x, lie ? .3 : 1.2, z, .25);
    if (q.state === 'dead' && !this.charred.has(q.id)) { this.charred.add(q.id); e.marks.add(MK.scorch, T.scorch, x, .015, z, 0, 0, sd * 6, .95, t, .3, 6); }
  }

  private player(ctx: FrameCtx, dt: number, t: number): void {
    const e = this.e, p = ctx.sim.player; if (dt <= 0 || p.dead) return; let b = 0; for (const w of p.wounds) b += w.bleed * w.sev * (w.stitched ? .1 : w.bandage > 0 ? .15 : 1);
    if (b > .04 && this.gore > 0) { const d = Math.hypot(ctx.plx - this.lx, ctx.plz - this.lz), kk = Math.min(1.6, .35 + b); this.bleedD += Math.min(d, 1) * kk; this.bleedT += dt * kk; if (this.bleedD > .85 || this.bleedT > 2.6) { this.R.drip(ctx.plx + e.rr(-.16, .16), ctx.plz + e.rr(-.16, .16), e.rr(.05, .09) + .05 * Math.min(1, b)); if (b > .5) this.R.drip(ctx.plx + e.rr(-.25, .25), ctx.plz + e.rr(-.25, .25), e.rr(.03, .07)); this.bleedD = this.bleedT = 0; } } this.lx = ctx.plx; this.lz = ctx.plz;
    const air = ctx.sim.weather.temp + (p.inBld ? 7 : 0); if (air < 7 && (this.breathT -= dt) <= 0) { const tired = p.running || p.endurance < 35; this.breathT = tired ? 1.1 : 2.7; const dx = Math.cos(p.yaw), dz = Math.sin(p.yaw), y = p.crouch ? 1.05 : 1.58, k = clamp((9 - air) / 10, .3, 1); for (let i = 0; i < 4; i++) e.puff(ST.breath, t + i * .09, ctx.plx + dx * .2, y, ctx.plz + dz * .2, dx * e.rr(.7, 1.2) + p.vx * .5, -.05, dz * e.rr(.7, 1.2) + p.vz * .5, e.rr(1, 1.7), .04, e.rr(.15, .25), VAPOR, k); }
  }

  private thrown(ctx: FrameCtx, dt: number, t: number): void {
    const e = this.e; let n = 0; for (const f of this.fly) {
      if (!f.on) continue; const u = (t - f.t0) / f.dur; if (u >= 1) { f.on = false; if (f.smoke) { const o = (this.si++ % 8) * 4; this.smokes[o] = f.x1; this.smokes[o + 1] = f.z1; this.smokes[o + 2] = t; this.smokes[o + 3] = 1; } continue; }
      const D = Math.hypot(f.x1 - f.x0, f.z1 - f.z0), x = lerp(f.x0, f.x1, u), z = lerp(f.z0, f.z1, u), y = lerp(1.7, .1, u) + 4 * (.6 + D * .13) * u * (1 - u), yaw = Math.atan2(f.z1 - f.z0, f.x1 - f.x0); _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, -yaw, -(t - f.t0) * 13, 'YXZ')), _s); this.bottle.setMatrixAt(n, _m); this.bottle.setColorAt(n, _c.set(f.mol ? 0x4e6b3a : f.smoke ? 0x5a6058 : 0x7a7468)); n++;
      if (f.mol) { e.flame(0, x, y, z, .34, .13, f.seed, 1, -Math.cos(yaw) * .9, -Math.sin(yaw) * .9); if (dt > 0) { e.glow(5, t, x, y, z, e.rr(-.3, .3), 0, e.rr(-.3, .3), .5, .02, 0, 1, -2, FIRE, 4); if (e.r() < dt * 26) e.puff(ST.gun, t, x, y, z, 0, .2, 0, .9, .05, .16, SOOT, .7); } }
    }
    this.bottle.count = n; if (n) { this.bottle.instanceMatrix.needsUpdate = true; this.bottle.instanceColor!.needsUpdate = true; }
    if (dt > 0) for (let o = 0; o < 32; o += 4) { if (!this.smokes[o + 3]) continue; const a = t - this.smokes[o + 2]; if (a > 22) { this.smokes[o + 3] = 0; continue; } const x = this.smokes[o], z = this.smokes[o + 1]; if (e.near(x, z, 4)) for (let i = e.n(dt * (a < 4 ? 9 : 4)); i > 0; i--) { const g = e.r() * 6.283, v = e.rr(.6, 3.4); e.puff(ST.screen, t, x, .3, z, Math.cos(g) * v, e.rr(.1, .9), Math.sin(g) * v, e.rr(7, 11), .3, e.rr(1.2, 2), WHITE); } }
  }
  private ambient(dt: number, t: number): void { const e = this.e; for (let i = 0; i < this.nch; i++) if (e.r() < dt * 1.5 * e.q) e.puff(ST.chimney, t, this.chim[i * 3], this.chim[i * 3 + 1], this.chim[i * 3 + 2], 0, .5, 0, e.rr(5, 8), .16, e.rr(.8, 1.5), WHITE, .8); }

  /** 3. PointLight: oyuncuya en yakın alev; hedef değişince önce söner, sonra yeni yerde yanar. */
  private fireLight(ctx: FrameCtx): void {
    let best = -1, bs = 1e9, bx = 0, by = 0, bz = 0, bi = 0, br = 0; const px = ctx.plx, pz = ctx.plz, D = (x: number, z: number) => Math.hypot(x - px, z - pz);
    for (let i = 0; i < NS; i++) { const s = this.src[i]; if (!s.used || s.prop && FIREPROP[s.prop.kind] > 4) continue; const K = s.prop ? FIREPROP[s.prop.kind] : 0, d = D(s.x, s.z) - (K ? 0 : s.r) - (this.fireId === i ? 1.5 : 0); if (d < bs) { bs = d; best = i; let ox = 0, oz = 0; if (K > 2) { const y = s.prop!.yaw ?? s.prop!.rot * Math.PI / 2; ox = Math.cos(y) * (K === 4 ? 1.5 : .7); oz = Math.sin(y) * (K === 4 ? 1.5 : .7); } bx = s.x + ox; bz = s.z + oz; by = K ? .95 : 1.3; bi = (K === 0 ? 9 + s.r * 5 : K === 1 ? 11 : 4) * s.k; br = K === 0 ? 7 + s.r * 2.5 : K === 1 ? 10 : 5; } }
    for (const q of ctx.sim.zombies) if (q.burn > 0) { const id = 1000 + q.id, d = D(q.x, q.z) - (this.fireId === id ? 1.5 : 0); if (d < bs) { bs = d; best = id; bx = lerp(q.px, q.x, ctx.alpha); bz = lerp(q.pz, q.z, ctx.alpha); by = 1.6; bi = 9; br = 9; } }
    if (best >= 0 && best < 1000 && !this.src[best].prop) { let n = 0, sx = 0, sz = 0, sr = 0; for (const s of this.src) if (s.used && !s.prop && Math.abs(s.x - bx) + Math.abs(s.z - bz) < 5) { const k = s.r * s.k; sx += s.x * k; sz += s.z * k; sr += k; n++; } if (n > 1 && sr > .01) { bx = sx / sr; bz = sz / sr; bi = 8 + Math.min(26, sr * 3); br = 8 + Math.min(6, sr); by = 1.5; for (let i = 0; i < NS; i++) if (this.src[i].used && !this.src[i].prop && Math.abs(this.src[i].x - bx) + Math.abs(this.src[i].z - bz) < 5) { best = i; break; } } }
    if (bs > ctx.viewRadius) best = -1; const l = this.e.lights[2]; if (best !== this.fireId) { this.fireK -= ctx.simDt * 6; if (this.fireK <= 0) { this.fireK = 0; this.fireId = best; } } else if (best >= 0) this.fireK = Math.min(1, this.fireK + ctx.simDt * 5);
    if (this.fireId < 0 || this.fireK <= 0) { l.intensity = 0; return; } const t = ctx.time; this.flick = .82 + .1 * Math.sin(t * 11.3) + .08 * Math.sin(t * 23.7 + 1) + .06 * Math.sin(t * 5.1); if (best === this.fireId) { l.position.set(bx + Math.sin(t * 7.1) * .06, by + Math.sin(t * 9.3) * .05, bz + Math.cos(t * 6.3) * .06); l.distance = br; l.userData.I = bi; } l.color.setRGB(HOT[0], HOT[1] * .82, HOT[2] * .72); l.intensity = (l.userData.I ?? 0) * this.flick * this.fireK;
  }
  /** hata ayıklama */ get stats(): { puffs: number; glows: number; marks: number } { return { puffs: this.e.puffs.drawn, glows: this.e.glows.drawn, marks: this.e.marks.count }; }
  dispose(): void { this.e.dispose(); this.bottle.removeFromParent(); this.bottle.geometry.dispose(); (this.bottle.material as THREE.Material).dispose(); }
}
