// Olay reçeteleri: atış, isabet, kan, cam, kırılma, inşa, balta, patlama, adım.
import * as THREE from 'three';
import { E, type SimEvent, type SimView, type World } from '../../core/types';
import { edgeKind, inside, rayGrid, rayHit } from '../../core/grid';
import { clamp } from '../../core/math';
import { PLATFORMS } from '../../data/weapons';
import { env } from '../shared/env';
import { BLOOD, CONC, DUSTC, FIRE, HOT, PLASTER, SMOKE, SNOW, SOOT, ST, WATERC, WELD, WHITE, WOODC, type C3, type Emitter } from './emit';
import { MK, T } from './marks';

type Ev<K> = Extract<SimEvent, { t: K }>;
/** kalibre: [alev, ışık, duman, sarsıntı, kovan boyu m, kovan çapı m, ref namlu mm] */
const CAL: Record<string, readonly [number, number, number, number, number, number, number]> = {
  '22lr': [.12, 4, .3, .05, .016, .006, 120], '9mm': [.26, 10, .6, .12, .02, .01, 125], '45': [.3, 11, .7, .16, .023, .012, 127], '357': [.42, 17, .9, .26, .033, .0096, 110], '556': [.42, 16, .8, .16, .045, .0096, 368], '300blk': [.34, 13, .8, .17, .035, .0096, 229], '545': [.42, 16, .8, .15, .04, .01, 415], '762x39': [.5, 19, 1, .22, .039, .0113, 415], '762x51': [.58, 24, 1.2, .32, .051, .012, 450], '792': [.62, 26, 1.4, .36, .057, .012, 600], '12ga': [.6, 26, 1.8, .4, .065, .02, 500],
};
const BRASS = 0xc9973f, STEEL = 0x8a8578, HULLS = [0x9c2a1e, 0x9c2a1e, 0x2f5a35, 0x2b3f66]; const _m = new THREE.Vector3();
interface SrcHost { muzzleOverride?: (out: THREE.Vector3) => boolean; gore: number; kick(v: number): void; arm(x0: number, z0: number, x1: number, z1: number, dur: number, k: string): void; blaze(x: number, z: number, r: number): void }

export class Recipes {
  private W!: World; private pend = 0; private pendCal = '9mm'; private wx = 0; private wz = 0;
  constructor(private e: Emitter, private h: SrcHost) { }
  bind(sim: SimView): void { this.W = sim.world; }

  /** (x,z) noktasında dolu duvar kenarı varsa atış yönüne karşı normali wx,wz'ye yazar. */
  private wall(x: number, z: number, yaw: number): boolean {
    const w = this.W, dx = Math.cos(yaw), dz = Math.sin(yaw), rx = Math.round(x), rz = Math.round(z), fx = Math.abs(x - rx), fz = Math.abs(z - rz); if (!inside(w, x, z)) return false;
    const ew = fx < .24 && rx < w.N ? edgeKind(w, (Math.floor(z) * w.N + rx) * 2 + 1) : E.none, en = fz < .24 && rz < w.N ? edgeKind(w, (rz * w.N + Math.floor(x)) * 2) : E.none; const solid = (k: E) => k === E.wall || k === E.door || k === E.garage || k === E.built || k === E.window || k === E.low;
    const a = solid(ew), b = solid(en); if (!a && !b) return false; if (a && (!b || fx <= fz)) { this.wx = dx > 0 ? -1 : 1; this.wz = 0; } else { this.wx = 0; this.wz = dz > 0 ? -1 : 1; } return true;
  }
  dust(x: number, z: number): C3 { const w = this.W, i = inside(w, x, z) ? (z | 0) * w.N + (x | 0) : 0; if (env.uSnow.value > .4 && !w.bld[i]) return SNOW; const g = w.ground[i]; return w.bld[i] ? PLASTER : g === 2 || g === 3 || g === 7 || g === 9 ? CONC : DUSTC; }

  on(ev: SimEvent, sim: SimView): void {
    const e = this.e, t = e.now;
    switch (ev.t) {
      case 'shot': this.shot(ev, sim); break;
      case 'rack': case 'magout': case 'magin': if (this.pend > 0 && e.near(ev.x, ev.z)) { const a = PLATFORMS[ev.plat]?.action; if (ev.t === 'rack' ? a === 'pump' || a === 'bolt' : ev.t === 'magin' ? a === 'revolver' : a === 'break' || a === 'revolver') { for (let i = Math.min(this.pend, 8); i > 0; i--) this.shell(this.pendCal, ev.x, 1.15, ev.z, sim.player.yaw, a === 'break' || a === 'revolver' ? .35 : 1); this.pend = 0; } } break;
      case 'melee': if (!e.near(ev.x, ev.z)) break; if (ev.mat !== 'flesh') this.impact(ev.x, ev.y, ev.z, ev.yaw, ev.mat, ev.mat === 'wood' ? .9 : .6, false); else this.h.kick(ev.kill || ev.crit ? .3 : .14); break;
      case 'zhit': if (e.near(ev.x, ev.z, 6)) this.blood(ev.x, ev.y, ev.z, ev.yaw, clamp(ev.dmg / 45, .35, 1.7), ev.kill, ev.part === 1 && ev.kill, (ev.gore & 1) !== 0); break;
      case 'hurt': { const p = sim.player, a = e.rr(0, 6.28); this.h.kick(clamp(ev.dmg / 25, .15, .8)); if (ev.kind !== 'fracture' && ev.kind !== 'burn') this.blood(p.x, 1.2, p.z, a, clamp(ev.dmg / 30, .25, .9), false, false, false); break; }
      case 'glass': this.glass(ev.x, ev.z, ev.key); break;
      case 'break': case 'bash': this.bash(ev, ev.t === 'break'); break;
      case 'door': if (e.near(ev.x, ev.z)) for (let i = e.n(3); i > 0; i--) e.puff(ST.step, t, ev.x + e.rr(-.4, .4), .08, ev.z + e.rr(-.4, .4), e.rr(-.3, .3), .15, e.rr(-.3, .3), e.rr(.7, 1.2), .07, e.rr(.18, .3), this.dust(ev.x, ev.z), .8); break;
      case 'build': this.build(ev); break;
      case 'chop': this.chop(ev, sim); break;
      case 'throw': this.h.arm(ev.x0, ev.z0, ev.x1, ev.z1, ev.dur, ev.k); break;
      case 'boom': this.boom(ev, sim); break;
      case 'step': this.step(ev); break;
    }
  }

  private shell(cal: string, x: number, y: number, z: number, yaw: number, k: number): void {
    const e = this.e, C = CAL[cal] ?? CAL['9mm'], dx = Math.cos(yaw), dz = Math.sin(yaw), v = e.rr(1.6, 2.8) * k, b = e.rr(-.5, .25) * k, g = cal === '12ga' ? e.debris.hull : e.debris.brass, col = cal === '12ga' ? HULLS[e.r() * 4 | 0] : cal === '762x39' || cal === '545' ? STEEL : BRASS;
    // boy ×1.7: gerçek ölçüde oyun mesafesinden görünmüyor
    g.spawn(e.now, x - dz * .06, y, z + dx * .06, -dz * v + dx * b, e.rr(1.4, 2.6) * k, dx * v + dz * b, C[4] * 1.7, C[5] * 2, C[5] * 2, col, e.rr(.8, 1.1), Math.atan2(-dz, dx) / 6.283 + e.rr(-.1, .1), e.r(), e.r());
  }

  private shot(ev: Ev<'shot'>, sim: SimView): void {
    const e = this.e, t = e.now, C = CAL[ev.cal] ?? CAL['9mm'], dx = Math.cos(ev.yaw), dz = Math.sin(ev.yaw), P = sim.player; let mx = ev.x, my = ev.y || 1.35, mz = ev.z;
    if (this.h.muzzleOverride && Math.hypot(ev.x - P.x, ev.z - P.z) < 2 && this.h.muzzleOverride(_m)) { mx = _m.x; my = _m.y; mz = _m.z; }
    this.h.kick(C[3] * (ev.sup ? .7 : 1)); const act = PLATFORMS[ev.plat]?.action, bl = ev.barrel || C[6], sh = clamp(1 + (C[6] - bl) / C[6] * 1.5, .75, 2.1), f = C[0] * sh * (ev.sup ? .16 : 1), gauge = ev.cal === '12ga';
    if (e.near(mx, mz, 10)) {
      const back = Math.min(.75, bl / 1000 + .12); if (act === 'gas' || act === 'recoil' || !act) this.shell(ev.cal, mx - dx * back, my + .02, mz - dz * back, ev.yaw, 1);
      if (!ev.sup) {
        const L = .045 + .02 * f; e.glow(3, t, mx + dx * f * .25, my, mz + dz * f * .25, 0, 0, 0, L, f * .75, f, 0, 0, HOT, 1.5, 0, 0, 0, 4 + (e.r() * 3 | 0), 0, true);
        e.glow(4, t, mx, my, mz, 0, 0, 0, L + .015, f * .3, 0, 0, 0, FIRE, 2.6, dx * f * 2.3, e.rr(-.04, .1) * f, dz * f * 2.3, 0, 0, true); for (const s of [-1, 1]) if (e.r() < .75) e.glow(4, t, mx, my, mz, 0, 0, 0, L, f * .16, 0, 0, 0, FIRE, 2, (dx * .7 - dz * s * .8) * f, e.rr(-.1, .3) * f, (dz * .7 + dx * s * .8) * f);
        e.glow(0, t, mx + dx * f, my, mz + dz * f, 0, 0, 0, L + .03, f * 1.8, f * 2.4, 0, 0, FIRE, .2, 0, 0, 0, 0, 0, true); if (sh > 1.15 || gauge) e.sparks(5 * sh, t, mx + dx * f, my, mz + dz * f, dx, .1, dz, 9, .3, 4);
      } else e.glow(0, t, mx, my, mz, 0, 0, 0, .04, .06, .1, 0, 0, FIRE, 1.2);
      e.flash(0, mx + dx * .5, my + .35, mz + dz * .5, C[1] * .7 * sh * (ev.sup ? .06 : 1), 5 + C[1] * .35, .075);
      for (let i = e.n((ev.sup ? 2 : 3) * C[2] + 1); i > 0; i--) { const v = e.rr(.6, 3.4) * (gauge ? 1.5 : 1); e.puff(ST.gun, t, mx + dx * .1, my, mz + dz * .1, dx * v + e.rr(-.4, .4), e.rr(-.1, .5), dz * v + e.rr(-.4, .4), e.rr(.7, 1.7), .04, e.rr(.14, .3) * (.7 + .35 * C[2]), WHITE, ev.sup ? .5 : .9); }
      if (!ev.sup && my < 1.6) for (let i = e.n(1.5 * C[2]); i > 0; i--) e.puff(ST.step, t, mx + dx * e.rr(.3, 1.2), .06, mz + dz * e.rr(.3, 1.2), dx * 1.2 + e.rr(-.8, .8), .2, dz * 1.2 + e.rr(-.8, .8), 1, .1, .35, this.dust(mx, mz), .7);
    }
    if (act && act !== 'gas' && act !== 'recoil') { this.pend = act === 'pump' || act === 'bolt' ? 1 : this.pend + 1; this.pendCal = ev.cal; }
    let k = 0; for (const h of ev.hits) {
      const L = Math.hypot(h.x - mx, h.z - mz); if (L > 1.5 && (!gauge || k % 2 === 0)) e.glow(2, t, mx + dx * .4, my, mz + dz * .4, 0, 0, 0, L / 170 + .035, gauge ? .011 : .018, gauge ? 1.6 : 4.5, 170, 0, HOT, ev.sup ? 1 : gauge ? 2.2 : 4.5, h.x - mx - dx * .4, h.y - my, h.z - mz - dz * .4);
      if (h.mat !== 'none' && e.near(h.x, h.z)) this.impact(h.x, h.y, h.z, Math.atan2(h.z - mz, h.x - mx), h.mat, gauge ? .45 : .7 + C[1] * .018, true); k++;
    }
  }

  impact(x: number, y: number, z: number, yaw: number, mat: Ev<'shot'>['hits'][number]['mat'], k: number, hole: boolean): void {
    const e = this.e, t = e.now, W = this.wall(x, z, yaw), dx = -Math.cos(yaw), dz = -Math.sin(yaw), nx = W ? this.wx : dx, nz = W ? this.wz : dz, sd = this.surf(x, z), px = W ? this.snap(x, nx) + nx * sd : x, pz = W ? this.snap(z, nz) + nz * sd : z, vx = nx * .7 + dx * .3, vz = nz * .7 + dz * .3;
    const mark = (kd: MK, tile: number, s: number, rot = e.r() * 6.283) => { if (W && hole) e.marks.add(kd, tile, px, y, pz, nx, nz, rot, s, t, 1, 0, 1, .06); };
    const chips = (n: number, c: number, sx: number, sy: number, v = 2.6) => { for (let i = e.n(n); i > 0; i--) e.debris.chip.spawn(t, px, y, pz, (vx + e.rr(-.6, .6)) * v * e.rr(.3, 1), e.rr(-.2, 2), (vz + e.rr(-.6, .6)) * v * e.rr(.3, 1), sx * e.rr(.5, 1.3), sy * e.rr(.5, 1.2), sy * e.rr(.5, 1.4), c, e.rr(.65, 1.1), e.r(), e.r(), e.r()); };
    const puffs = (n: number, c: C3, s: number, v: number, op = 1) => { for (let i = e.n(n); i > 0; i--) { const q = v * e.rr(.2, 1); e.puff(ST.jet, t, px, y, pz, vx * q + e.rr(-.5, .5), e.rr(-.2, .9), vz * q + e.rr(-.5, .5), e.rr(.5, 1.2), s * .25, s * e.rr(.7, 1.3), c, op); } };
    switch (mat) {
      case 'wall': puffs(5 * k, PLASTER, .22 * k + .06, 3.4); chips(4 * k, 0xa89a80, .045, .03); mark(MK.plaster, T.plaster + (e.r() * 2 | 0), .09 + .05 * k); if (e.r() < .3) e.sparks(3, t, px, y, pz, vx, .2, vz, 4, .6, 3); break;
      case 'wood': puffs(2.5 * k, WOODC, .15 * k + .04, 2.2, .8); chips(7 * k, 0xa98658, .09, .016, 3); mark(MK.wood, T.wood, .08 + .05 * k, W && Math.abs(y - 1.2) < .9 ? Math.PI / 2 : 0); break;
      case 'metal': e.sparks(12 * k, t, px, y, pz, vx, .35, vz, 6.5, .75, 6); e.glow(0, t, px, y, pz, 0, 0, 0, .06, .08, .16, 0, 0, HOT, 2.4); puffs(1.2 * k, SMOKE, .1, 1, .5); mark(MK.metal, T.metal, .06 + .03 * k); break;
      case 'glass': for (let i = e.n(6 * k); i > 0; i--) this.shardAt(px, y, pz, vx, vz, .05); mark(MK.glass, T.glass, .2 + .1 * k); break;
      case 'flesh': for (let i = e.n(2.5 * k * this.h.gore); i > 0; i--) e.puff(ST.mist, t, x, y, z, dx * e.rr(.2, 1.4), e.rr(-.1, .6), dz * e.rr(.2, 1.4), e.rr(.25, .5), .04, e.rr(.1, .2), BLOOD); break;
      case 'ground': { const c = this.dust(x, z); for (let i = e.n(5 * k); i > 0; i--) e.puff(ST.jet, t, x, .04, z, e.rr(-.6, .6) - dx * .6, e.rr(1, 4.2), e.rr(-.6, .6) - dz * .6, e.rr(.5, 1), .05, e.rr(.12, .26) * (.6 + .5 * k), c, .95); chips(3 * k, 0x4a3d2e, .04, .035, 1.6); break; }
    }
  }
  /** duvar yüzü payı: kenar çizgisinden m. Bina ajanının duvar yarı kalınlığı ~0.1 */
  surf(_x: number, _z: number): number { return .095; }
  private snap(v: number, n: number): number { return n === 0 ? v : Math.round(v); }
  private shardAt(x: number, y: number, z: number, vx: number, vz: number, s: number): void { const e = this.e; e.debris.shard.spawn(e.now, x, y, z, vx * e.rr(.2, 2.2) + e.rr(-.7, .7), e.rr(-.3, 1.4), vz * e.rr(.2, 2.2) + e.rr(-.7, .7), s * e.rr(.5, 1.8), s * .5, s * e.rr(.5, 1.6), 0xb9cbc8, e.rr(.7, 1.1), e.r(), e.r(), e.r()); }

  blood(x: number, y: number, z: number, yaw: number, k: number, kill: boolean, head: boolean, burst: boolean): void {
    const e = this.e, t = e.now, G = this.h.gore; if (G <= 0) return; const dx = Math.cos(yaw), dz = Math.sin(yaw), g = Math.min(1, .4 + G * .6), K = k * (kill ? 1.35 : 1);
    for (let i = e.n((3 + 4 * K) * g); i > 0; i--) { const v = e.rr(.4, 4.6) * (.6 + .4 * K); e.puff(ST.mist, t, x, y, z, dx * v + e.rr(-.6, .6), e.rr(-.3, 1.3), dz * v + e.rr(-.6, .6), e.rr(.28, .6), .05, e.rr(.12, .28) * (.7 + .4 * K), BLOOD, .9); }
    for (let i = e.n((5 + 9 * K) * g); i > 0; i--) { const v = e.rr(1, 5.4) * (.55 + .4 * K), a = yaw + e.rr(-.42, .42), vx = Math.cos(a) * v, vz = Math.sin(a) * v, vy = e.rr(.2, 2.8), T = (vy + Math.sqrt(vy * vy + 19.6 * y)) / 9.8, s = e.rr(.014, .034); e.puff(ST.drop, t, x, y, z, vx, vy, vz, T, s, s, BLOOD, 1, 0, vx * .1, vy * .1, vz * .1, 3); if (i % 3 === 0) { const f = T * .74; e.marks.add(MK.blood, T3(e), x + vx * f, .02, z + vz * f, 0, 0, e.r() * 6.28, e.rr(.04, .11), t + T * .9); } }
    // yerdeki yönlü püskürme (karo kökeni -x kenarında)
    const s = e.rr(.32, .5) * (.65 + .45 * K); if (y < 2) e.marks.add(MK.blood, T.spray + (e.r() * 8 | 0), x + dx * (s * .75 + y * .22), .02, z + dz * (s * .75 + y * .22), 0, 0, yaw + e.rr(-.2, .2), s, t + .16, .6, .12, .55 + .45 * g);
    // arkadaki duvar
    if (rayGrid(this.W, x, z, yaw, 2.6, false) < 2.55 && rayHit.key >= 0 && this.wall(rayHit.x, rayHit.z, yaw)) { const D = rayHit.d, nx = this.wx, nz = this.wz, big = kill || K > 1; e.marks.add(MK.blood, big ? T.run + (e.r() * 2 | 0) : T.splat + (e.r() * 8 | 0), this.snap(rayHit.x, nx) + nx * .1, clamp(y - (big ? .22 : 0) + e.rr(-.1, .15), .5, 2.1), this.snap(rayHit.z, nz) + nz * .1, nx, nz, big ? e.rr(-.06, .06) : e.r() * 6.28, (big ? .6 : .34) * (.8 + .3 * K) * clamp(1.15 - D * .12, .7, 1.1), t + .04 + D * .05, .7, .1, 1, .06); }
    if (kill) { e.marks.add(MK.blood, T.splat + (e.r() * 8 | 0), x + dx * .45, .02, z + dz * .45, 0, 0, e.r() * 6.28, e.rr(.55, .85) * g, t + .3, .5, .25); }
    if (head || burst) { for (let i = e.n(8 * g); i > 0; i--) e.debris.chip.spawn(t, x, y + .05, z, dx * e.rr(.2, 3.4) + e.rr(-1.2, 1.2), e.rr(.8, 3.6), dz * e.rr(.2, 3.4) + e.rr(-1.2, 1.2), e.rr(.03, .075), e.rr(.02, .045), e.rr(.02, .05), e.r() < .25 ? 0x9a8a70 : 0x4d0f0c, e.rr(.7, 1.1), e.r(), e.r(), e.r());
      for (let i = e.n(6 * g); i > 0; i--) e.puff(ST.mist, t, x, y, z, e.rr(-1.6, 1.6) + dx * 1.4, e.rr(.2, 2.6), e.rr(-1.6, 1.6) + dz * 1.4, e.rr(.35, .75), .08, e.rr(.2, .4), BLOOD); e.marks.add(MK.blood, T.spray + (e.r() * 8 | 0), x + dx * .9, .02, z + dz * .9, 0, 0, yaw, .95 * g, t + .25, .6, .15); }
  }
  /** yere tek damla */ drip(x: number, z: number, s: number): void { this.e.marks.add(MK.blood, T3(this.e), x, .02, z, 0, 0, this.e.r() * 6.28, s, this.e.now); }

  private glass(x: number, z: number, key: number): void {
    const e = this.e, t = e.now, w = key & 1; if (!e.near(x, z)) return; for (let i = e.n(34); i > 0; i--) { const a = e.rr(-.46, .46), s = e.r() < .65 ? 1 : -1; this.shardAt(x + (w ? 0 : a), e.rr(.95, 2.05), z + (w ? a : 0), w ? s : 0, w ? 0 : s, .085); }
    for (let i = e.n(9); i > 0; i--) { const a = e.rr(-.45, .45); e.glow(5, t + e.rr(0, .25), x + (w ? 0 : a), e.rr(.6, 1.9), z + (w ? a : 0), e.rr(-1, 1), e.rr(-.6, .8), e.rr(-1, 1), e.rr(.2, .5), .016, 0, 1, -8, [.75, .85, .9], 1.6 * (1 - .75 * env.uNight.value)); }
    for (let i = e.n(4); i > 0; i--) e.puff(ST.dust, t, x + e.rr(-.3, .3), e.rr(.9, 1.7), z + e.rr(-.3, .3), e.rr(-.6, .6), -.3, e.rr(-.6, .6), .7, .08, .3, WHITE, .35);
  }
  private bash(ev: Ev<'break'> | Ev<'bash'>, big: boolean): void {
    const e = this.e, t = e.now, { x, z } = ev, w = ev.key & 1, k = big ? 1 : .3; if (!e.near(x, z)) return; if (big) this.h.kick(.12); const span = (a: number): number => e.rr(-a, a);
    if (ev.mat === 'glass') { for (let i = e.n(3); i > 0; i--) this.shardAt(x, e.rr(1, 1.8), z, w ? 1 : 0, w ? 0 : 1, .05); return; }
    if (ev.mat === 'metal') { const a = span(.4); e.sparks(big ? 22 : 5, t, x + (w ? 0 : a), e.rr(.7, 1.5), z + (w ? a : 0), 0, .4, 0, 5, 1, 5); } else for (let i = e.n(26 * k); i > 0; i--) { const a = span(.45), s = e.r() < .5 ? 1 : -1, L = big ? e.rr(.08, .42) : e.rr(.04, .1); e.debris.chip.spawn(t, x + (w ? s * .1 : a), e.rr(.3, 1.9), z + (w ? a : s * .1), (w ? s : 0) * e.rr(.3, 2.6) + span(.6), e.rr(-.2, 2), (w ? 0 : s) * e.rr(.3, 2.6) + span(.6), L, e.rr(.015, .05), e.rr(.02, .09), e.r() < .5 ? 0x7a5c3a : 0x9a7a50, e.rr(.5, 1), e.r(), e.r(), e.r()); }
    for (let i = e.n(big ? 12 : 3); i > 0; i--) { const a = span(.5); e.puff(ST.dust, t, x + (w ? 0 : a), e.rr(.1, 1.8), z + (w ? a : 0), span(big ? 1.4 : .6), e.rr(-.2, .5), span(big ? 1.4 : .6), e.rr(.8, 1.9), .1, e.rr(.25, .55) * (big ? 1.1 : .6), ev.mat === 'wood' ? WOODC : CONC, big ? .8 : .55); }
  }
  private build(ev: Ev<'build'>): void {
    const e = this.e, t = e.now, { x, z } = ev; if (!e.near(x, z)) return; const y = e.rr(.7, 1.3);
    if (ev.k === 'weld') { e.sparks(16, t, x, y, z, 0, .5, 0, 4.6, 1, 7, [1, .7, .38]); e.glow(0, t, x, y, z, 0, 0, 0, .12, .16, .22, 0, 0, WELD, 5, 0, 0, 0, 0, 0, true); e.glow(3, t, x, y, z, 0, 0, 0, .09, .35, .4, 0, 0, WELD, 2.2, 0, 0, 0, 6); e.flash(1, x, y + .4, z, 22 * e.rr(.7, 1.2), 9, .14, WELD); e.puff(ST.gun, t, x, y, z, 0, .7, 0, 1.6, .06, .3, SMOKE, .8); return; }
    const saw = ev.k === 'saw', done = ev.k === 'done'; for (let i = e.n(saw ? 9 : done ? 0 : 3); i > 0; i--) e.debris.chip.spawn(t, x + e.rr(-.2, .2), y, z + e.rr(-.2, .2), e.rr(-1, 1), e.rr(0, 1.4), e.rr(-1, 1), e.rr(.02, saw ? .035 : .07), .012, e.rr(.012, .03), 0xb8935e, e.rr(.8, 1.1), e.r(), e.r(), e.r());
    for (let i = e.n(saw ? 6 : done ? 12 : 2); i > 0; i--) { const a = e.r() * 6.283, v = done ? 1.6 : .4; e.puff(ST.dust, t, x + Math.cos(a) * (done ? .35 : .1), done ? .08 : y, z + Math.sin(a) * (done ? .35 : .1), Math.cos(a) * v, saw ? -.5 : .15, Math.sin(a) * v, e.rr(.6, 1.2), .06, e.rr(.18, .36), done ? this.dust(x, z) : WOODC, done ? .8 : .6); }
  }
  private chop(ev: Ev<'chop'>, sim: SimView): void {
    const e = this.e, t = e.now, { x, z } = ev, dx = Math.cos(ev.yaw), dz = Math.sin(ev.yaw); if (!e.near(x, z, 8)) return; this.h.kick(.08);
    for (let i = e.n(9); i > 0; i--) e.debris.chip.spawn(t, x - dx * .22, e.rr(.55, .95), z - dz * .22, -dx * e.rr(.3, 2.6) + e.rr(-1.1, 1.1), e.rr(.4, 2.8), -dz * e.rr(.3, 2.6) + e.rr(-1.1, 1.1), e.rr(.05, .13), e.rr(.012, .03), e.rr(.03, .07), e.r() < .7 ? 0xc09a62 : 0x5a4530, e.rr(.8, 1.1), e.r(), e.r(), e.r());
    e.puff(ST.dust, t, x - dx * .2, .8, z - dz * .2, -dx, .3, -dz, .7, .06, .25, WOODC, .6);
    if (ev.fell) { const s = sim.world.trees[ev.tree]?.s ?? 1, L = 6 * s, land = t + 1.35; // gövde boyunca toz perdesi
      for (let i = e.n(34); i > 0; i--) { const u = e.rr(.3, 1) * L, sd = e.r() < .5 ? -1 : 1, v = e.rr(.6, 2.6); e.puff(ST.dust, land + u * .01, x + dx * u, .12, z + dz * u, -dz * sd * v + dx * e.rr(-.3, .8), e.rr(.2, 1.1), dx * sd * v + dz * e.rr(-.3, .8), e.rr(1.2, 2.8), .15, e.rr(.45, 1), this.dust(x, z), .8); }
      for (let i = e.n(22); i > 0; i--) { const u = e.rr(.45, 1) * L; e.debris.chip.spawn(land, x + dx * u + e.rr(-.8, .8), e.rr(.3, 1.6), z + dz * u + e.rr(-.8, .8), e.rr(-2, 2), e.rr(.5, 2.6), e.rr(-2, 2), e.rr(.05, .3), .015, e.rr(.015, .08), e.r() < .5 ? 0x55512c : 0x4a3826, e.rr(.7, 1.1), e.r(), e.r(), e.r()); } }
  }
  private boom(ev: Ev<'boom'>, sim: SimView): void {
    const e = this.e, t = e.now, { x, z } = ev, p = sim.player, dist = Math.hypot(p.x - x, p.z - z), ind = this.W.bld[(z | 0) * this.W.N + (x | 0)] > 0; if (!e.near(x, z, 14)) return;
    if (ev.k === 'molotov') {
      const r = ev.r || 3; this.h.kick(.35 / (1 + dist * .12)); e.flash(1, x, 1.3, z, 46, r * 4 + 4, .55, FIRE); e.glow(0, t, x, .5, z, 0, 0, 0, .28, r * .9, r * 1.5, 0, 0, FIRE, 1.4, 0, 0, 0, 0, 0, true); this.h.blaze(x, z, r);
      for (let i = e.n(20); i > 0; i--) { const a = e.r() * 6.283, v = e.rr(.5, 1) * r * 3.6; e.puff(ST.fire, t + e.r() * .05, x, .25, z, Math.cos(a) * v, e.rr(.2, 2.4), Math.sin(a) * v, e.rr(.6, 1.3), .15, e.rr(.35, .75), SOOT, .7, e.rr(.8, 1.25)); }
      for (let i = e.n(14); i > 0; i--) this.shardAt(x, .2, z, e.rr(-1.4, 1.4), e.rr(-1.4, 1.4), .05); e.sparks(24, t, x, .3, z, 0, .8, 0, 6, 1, 5); return;
    }
    const s = clamp((ev.r || 5) / 5, .5, 2), R = 2.1 * s; this.h.kick(clamp(1.3 - dist * .035, .15, 1.2)); e.flash(1, x, 1.8, z, 150 * s, 16 + 6 * s, .34); e.glow(0, t, x, .8, z, 0, 0, 0, .14, R * 1.6, R * 2.6, 0, 0, HOT, 2.4, 0, 0, 0, 0, 0, true); e.glow(3, t, x, .7, z, 0, 0, 0, .09, R * 1.8, R * 2.2, 0, 0, HOT, 2.6, 0, 0, 0, 7, 0, true);
    for (let i = e.n(26 * s); i > 0; i--) { const a = e.r() * 6.283, u = Math.pow(e.r(), .8), c = Math.sqrt(1 - u * u), v = R * e.rr(1.4, 4.4); e.puff(ST.fire, t + e.r() * .03, x, .35, z, Math.cos(a) * c * v, u * v * 1.1, Math.sin(a) * c * v, e.rr(.9, 2.1), R * .2, R * e.rr(.36, .66), SOOT, 1.1, e.rr(.8, 1.35)); }
    const dc = this.dust(x, z); for (let i = e.n(20 * s); i > 0; i--) { const a = e.r() * 6.283, v = R * e.rr(2.4, 4.6); e.puff(ST.dust, t, x + Math.cos(a) * .3, .15, z + Math.sin(a) * .3, Math.cos(a) * v, e.rr(.1, .8), Math.sin(a) * v, e.rr(1.2, 2.6), .25, e.rr(.8, 1.5), dc, 1); }
    for (let i = e.n(12 * s); i > 0; i--) { const a = e.r() * 6.283, q = e.rr(.1, .7), v = e.rr(4, 9); e.puff(ST.jet, t, x, .1, z, Math.cos(a) * q * v, v * 1.6, Math.sin(a) * q * v, e.rr(.6, 1.2), .12, e.rr(.25, .5), dc, 1, 0, Math.cos(a) * q, 1, Math.sin(a) * q, 1.4); }
    for (let i = e.n(9 * s); i > 0; i--) e.puff(ind ? ST.indoor : ST.smoke, t + e.rr(.15, .7), x + e.rr(-.6, .6), e.rr(.5, 1.6), z + e.rr(-.6, .6), e.rr(-.4, .4), e.rr(.4, 1.3), e.rr(-.4, .4), e.rr(3, 5.5), .4, e.rr(1, 1.8), SOOT, 1.3); e.sparks(46 * s, t, x, .4, z, 0, .7, 0, 13, 1, 6);
    for (let i = e.n(22 * s); i > 0; i--) { const a = e.r() * 6.283, v = e.rr(2, 7.5); e.debris.chip.spawn(t, x, .3, z, Math.cos(a) * v, e.rr(1.5, 7), Math.sin(a) * v, e.rr(.04, .13), e.rr(.03, .07), e.rr(.03, .08), e.r() < .5 ? 0x3a3024 : 0x5c5a55, e.rr(.6, 1.1), e.r(), e.r(), e.r()); } e.marks.add(MK.scorch, T.scorch, x, .015, z, 0, 0, e.r() * 6.28, R * 1.3, t);
  }
  private step(ev: Ev<'step'>): void {
    const e = this.e, { x, z, surf } = ev; if (ev.crouch || !e.near(x, z, -8)) return; const run = ev.run ? 1 : 0, t = e.now;
    if (surf === 'water' || (surf === 'asphalt' && env.uWet.value > .6 && run)) { const c = surf === 'water' ? 1 : .5; for (let i = e.n((4 + 4 * run) * c); i > 0; i--) { const a = e.r() * 6.283, v = e.rr(.3, 1.1) * (1 + run * .5), s = e.rr(.012, .024), vy = e.rr(.9, 2); e.puff(ST.drop, t, x, .05, z, Math.cos(a) * v, vy, Math.sin(a) * v, vy / 4.9, s, s, WATERC, .8, 0, Math.cos(a) * .1, .15, Math.sin(a) * .1, 2); } if (surf === 'water') e.puff(ST.dust, t, x, .05, z, 0, .2, 0, .5, .08, .26, WATERC, .4); return; }
    if (surf === 'snow') { for (let i = e.n(2 + 2 * run); i > 0; i--) e.puff(ST.jet, t, x, .05, z, e.rr(-.5, .5), e.rr(.3, .9), e.rr(-.5, .5), e.rr(.4, .8), .04, e.rr(.1, .18), SNOW, .7); return; }
    if (ev.who === 1 && !run) return; const dry = 1 - env.uWet.value; if ((surf === 'dirt' || surf === 'gravel' || surf === 'grass' && run) && dry > .4) for (let i = e.n((surf === 'grass' ? .6 : 1.2) + run * 1.4); i > 0; i--) e.puff(ST.step, t, x + e.rr(-.08, .08), .05, z + e.rr(-.08, .08), e.rr(-.3, .3), .25, e.rr(-.3, .3), e.rr(.7, 1.4), .06, e.rr(.16, .32), DUSTC, dry);
  }
}
const T3 = (e: Emitter): number => T.drop + (e.r() * 3 | 0);
