// ZEMBEREK müzisyenleri: 56 kurmalı ahşap figür, tek çizim çağrısı. Özgün.
import * as THREE from 'three';
import type { FrameCtx, GameEvent, PartData, RenderModule, SectionId } from '../../core/types';
import { SECTIONS } from '../../core/types';
import type { InstrumentFactory, InstrumentModel, V3 } from '../../core/instruments';
import { BODY, EYE, SEATS, ZONES, ZONE_OF, type Seat } from '../../core/layout';
import { PAL } from '../shared/stage';
import { buildInstrument } from '../instruments';
import { B, F0, PartBuilder, SkinBatch, TEX_W, type Part } from './skin';
import * as P from './parts';
import { POSES, type Pose } from './poses';

type M4 = THREE.Matrix4; const V = THREE.Vector3, M = THREE.Matrix4;
type Inst = InstrumentModel & { kneeX?: number; toolLength?: number };
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** yumuşak 1B gürültü -1..1 */
const noise = (t: number, seed: number) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return mix(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1; };
const damp = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);

interface Fig {
  seat: Seat; k: number; sec: number; inst: Inst; pose: Pose; seed: number; delay: number; amp: number; c: number; s: number;
  hipSit: number; knee: number; toolLen: number; eyePitch: number;
  // durum
  ready: number; readyV: number; slump: number; slumpV: number; sleep: number; att: number; look: number; stand: number; shiver: number; keyA: number; nextStep: number;
  pend: number; pDur: number; pArt: number; pVel: number; pMidi: number; pSign: number;   // bekleyen nota
  t0: number; dur: number; art: number; vel: number; midi: number; bs0: number; bs1: number; bow: number; lift: number; pizz: number; accent: number;
  slide: number; shift: number; pluck: number; hand: number; hitR: number; hitL: number; ptR: number; ptL: number; ioi: number; fl: Float32Array; fr: Float32Array;
  // hataya tepki: tür, başlangıç, süre, bakılan yerel açı; yüz taban değerleri
  rk: React; r0: number; rd: number; ry: number; smile: number; blush: number;
}
/** 0 yok, 1 şaşkın, 2 utanmış, 3 ters bakış, 4 onay */
type React = 0 | 1 | 2 | 3 | 4;
interface Sec { last: number; lastEnd: number; sign: number; onsets: Float64Array | null; ptr: number; next: number }

const UP = new V(0, 1, 0), XA = new V(1, 0, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new V(1, 1, 1);
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _h = new V(), _x = new V(), _y = new V(), _z = new V(), _w = new V();
const mT = new M(), mH = new M(), mI = new M(), mA = new M(), mB = new M(), mP = new M(), mHd = new M();
const gL = new V(), gR = new V(), sh = new V(), wr = new V(), tdR = new V(), tdL = new V(), hip = new V(), ank = new V(), hz = new V(), hy = new V();

export class Musicians implements RenderModule {
  private batch = new SkinBatch(SEATS.length); private figs: Fig[] = []; private secs = {} as Record<SectionId, Sec>; private inspect = { reach: 0, who: '' }; private q0 = 0; private secPerQ = .6;
  readonly stats = { by: {} as Record<string, number>, triangles: 0, vertices: 0, maxReach: 0, worst: '' };
  constructor(private factory: InstrumentFactory = buildInstrument) { for (const s of SECTIONS) this.secs[s] = { last: -9, lastEnd: -9, sign: 1, onsets: null, ptr: 0, next: 1e9 }; }

  /** İsteğe bağlı: partisyon verilirse tokmak/yay/çalgı kaldırma nota gelmeden HAZIRLANIR (olaylar yine 'note' ile tetiklenir). */
  setParts(parts: PartData[] | null): void {
    for (const s of SECTIONS) { const S = this.secs[s]; S.ptr = 0; S.next = 1e9; if (!parts) { S.onsets = null; continue; } const a: number[] = []; for (const p of parts) if (p.section === s) for (let i = 0; i + 4 < p.n.length; i += 5) a.push(p.n[i]); a.sort((x, y) => x - y); S.onsets = Float64Array.from(a.filter((x, i) => !i || x - a[i - 1] > .01)); }
  }

  init(scene: THREE.Scene): void {
    const cache = new Map<string, Part>(), get = (k: string, f: () => Part) => { let p = cache.get(k); if (!p) cache.set(k, p = f()); return p; }; const C = (h: number) => new THREE.Color(h);
    const jackets = [0x1d5a60, 0x5f2a49, 0x2a3a55, 0x17484f, 0x4d2140, 0x35506b].map(C), dresses = [0x2b7478, 0x74355a, 0x3a5078, 0x1f5f66, 0x8a4a5e, 0x4a3f72].map(C), accents = [0xc9963e, 0xa8433a, 0x6fae9c, 0xd8b779, 0x7d6bb0, 0xc56a52].map(C);
    const hairs = [0x2a1710, 0x5d3218, 0x15120f, 0x8f5426, 0xb98a4a, 0xcfc6b8, 0x6e2f1a].map(C), woods = [0xd9a066, 0xc98d4f, 0xb9773f, 0xe0b27c].map(C), irises = [0x2f7f78, 0x6a4322, 0x3e6b9a, 0x5a7a35].map(C), cushions = [PAL.petrol, PAL.plum, PAL.petrolLight];
    const white = C(0xffffff), shirt = C(PAL.ivory), trousers = [0x20262c, 0x2a2326, 0x1c2c33].map(C), shoes = [0x17120f, 0x3a1d12].map(C), fez = C(0x7a1f33), bowler = C(0x24282c);
    const order = [0, 1, 5, 7, 9, 2, 4, 3, 6, 8]; const secN: Partial<Record<SectionId, number>> = {}; let sIdx = 0; const secIx = {} as Record<SectionId, number>; for (const s of SECTIONS) secIx[s] = sIdx++;
    SEATS.forEach((seat, k) => {
      const r = Math.hypot(seat.x, seat.z), l: P.Lod = r < 3.6 ? 2 : r < 5.1 ? 1 : 0, h = (n: number) => hash(k * 7.13 + n * 3.7), pick = <T,>(a: T[], n: number) => a[Math.floor(h(n) * a.length) % a.length];
      secN[seat.section] = seat.i; const style = order[(seat.i * 1 + secIx[seat.section] * 3 + Math.floor(seat.i / 2) * 2) % order.length], fem = P.FEMALE[style], extra = Math.floor(h(3) * 3);
      const inst = this.factory(seat.section, seat.i) as Inst, pose = POSES[seat.section], skirt = fem && seat.section !== 'vc' && seat.section !== 'tu';
      const jac = pick(fem ? dresses : jackets, 1), acc = pick(accents, 2), hair = pick(hairs, 4), wood = pick(woods, 5), puff = fem && h(6) < .6, vest = h(7) < .65, collar = h(8) < .5 ? 0 : 1;
      const pal = [white, jac, acc, hair, wood, shirt, skirt ? jac : pick(trousers, 9), pick(shoes, 10), style === 5 ? fez : style === 8 ? acc : bowler, jac.clone().multiplyScalar(.42)];
      const add = (bone: number, key: string, f: () => Part) => this.batch.add(get(key + l, f), bone, k, pal);
      if (fem) add(B.torso, 'tf' + collar, () => P.torsoFemale(l, collar)); else add(B.torso, 'tm' + vest, () => P.torsoMale(l, vest));
      const ears = style !== 2 && style !== 8 && style !== 3; add(B.head, 'hd' + fem + ears, () => P.head(l, fem, ears)); add(B.head, 'hr' + style + '_' + extra, () => P.hair(style, l, extra));
      add(B.uaL, 'ua' + puff, () => P.upperArm(l, puff)); add(B.uaR, 'ua' + puff, () => P.upperArm(l, puff)); add(B.faL, 'fa' + puff, () => P.foreArm(l, puff)); add(B.faR, 'fa' + puff, () => P.foreArm(l, puff));
      const kind = inst.motion.kind, gripR = kind !== 'wind' && kind !== 'pluck', gripL = kind === 'strike' || kind === 'slide'; add(B.haL, 'hl' + gripL, () => P.hand(l, true, gripL)); add(B.haR, 'hR' + gripR, () => P.hand(l, false, gripR));
      add(B.pelvis, 'pe' + skirt, () => P.pelvis(l, skirt)); for (const b of skirt ? [B.thL] : [B.thL, B.thR]) add(b, 'th' + skirt, () => P.thigh(l, skirt)); for (const b of skirt ? [B.shL] : [B.shL, B.shR]) add(b, 'sh' + skirt, () => P.shin(l, skirt)); add(B.key, 'key', () => P.key(l));
      if (!seat.standing) { const t = pick(cushions, 11); add(B.seat, 'ch' + t, () => P.chair(l, t)); }
      const ig = (bone: number, nm: string, g?: THREE.BufferGeometry) => { if (g) this.batch.add(get('i' + nm + g.uuid, () => new PartBuilder().geo(g).build()), bone, k, pal); };
      ig(B.inst, 'b', inst.body); ig(B.seat, 'f', inst.floor); ig(B.tool, 't', inst.tool); ig(B.toolL, 'u', inst.toolL); ig(B.slide, 's', inst.slide);
      let toolLen = inst.toolLength ?? .34; if (inst.toolLength === undefined && inst.tool) { inst.tool.computeBoundingBox(); toolLen = inst.tool.boundingBox!.max.x; }
      const by = seat.standing ? BODY.stand : BODY.sit;
      this.figs.push({ seat, k, sec: secIx[seat.section], inst, pose, seed: k + 1, delay: (h(12) - .5) * .08, amp: .82 + .3 * h(13), c: Math.cos(seat.ry), s: Math.sin(seat.ry), hipSit: by.hipY, knee: inst.kneeX ?? (skirt ? .082 : .115), toolLen, eyePitch: -Math.atan2(EYE.y - seat.y - by.headY, r),
        ready: seat.standing ? 1 : 0, readyV: 0, slump: 0, slumpV: 0, sleep: 0, att: 0, look: 0, stand: 0, shiver: 0, keyA: h(14) * 6, nextStep: 0, pend: -1, pDur: 0, pArt: 0, pVel: 0, pMidi: 60, pSign: 1, t0: -9, dur: .1, art: 0, vel: .6, midi: 60, bs0: 0, bs1: 0, bow: 0, lift: 1, pizz: 0, accent: 0, slide: 0, shift: 0, pluck: -9, hand: 0, hitR: -9, hitL: -9, ptR: 0, ptL: 0, ioi: 1, fl: new Float32Array(4), fr: new Float32Array(4), rk: 0, r0: -9, rd: 1, ry: 0, smile: .6 + .6 * h(16), blush: h(17) });
      this.put(this.figs[k], B.seat, mI.identity()); // sandalye, sehpa, timpani: sabit
      // sabit yüz değerleri
      const o = (k * TEX_W + F0 + 4) * 4, D = this.batch.data; const brow = hair.clone().multiplyScalar(style === 4 || hair.r > .4 ? .55 : .8); D[o] = brow.r; D[o + 1] = brow.g; D[o + 2] = brow.b; D[o + 3] = fem ? 1 : 0; const ir = pick(irises, 15); D[o + 4] = ir.r; D[o + 5] = ir.g; D[o + 6] = ir.b; D[o + 7] = fem ? 1 : 0; D[o + 8] = .6 + .6 * h(16); D[o + 9] = h(17);
    });
    const m = this.batch.build(); this.stats.triangles = this.batch.tris; this.stats.vertices = this.batch.verts; this.stats.by = this.batch.by; scene.add(m);
  }

  onEvent(e: GameEvent, ctx: FrameCtx): void {
    if (e.k === 'note') {
      const S = this.secs[e.section]; if (!S) return; const t = ctx.time, chord = t - S.last < .03; if (!chord && e.art !== 3) S.sign = -S.sign; S.last = t; S.lastEnd = Math.max(chord ? S.lastEnd : 0, t + e.dur);
      for (const f of this.figs) if (f.seat.section === e.section) {
        const strike = f.inst.motion.kind === 'strike'; if (strike) { this.strike(f, e.midi, e.art, e.vel, e.dur, t); continue; }
        if (chord && f.pend >= 0) { f.pDur = Math.max(f.pDur, e.dur); continue; } if (chord) { f.dur = Math.max(f.dur, e.dur); continue; }
        f.pend = t + .04 + f.delay; f.pDur = e.dur; f.pArt = e.art; f.pVel = e.vel / 127; f.pMidi = e.midi; f.pSign = S.sign; if (f.delay <= -.03) this.fire(f, t);
      }
    } else if (e.k === 'react') this.react(e, ctx.time);
    else if (e.k === 'wind') { for (const f of this.figs) f.shiver = Math.min(1, f.shiver + .35 + .65 * Math.min(1, Math.abs(e.amount) * 4)); }
    else if (e.k === 'phase') { for (const S of Object.values(this.secs)) { S.ptr = 0; S.last = S.lastEnd = -9; } for (const f of this.figs) { f.pend = -1; f.dur = 0; f.t0 = ctx.time - 9; f.hitR = f.hitL = -9; f.rk = 0; } }
    else if (e.k === 'rose') for (let i = 0; i < 6; i++) this.figs[i * 9].look = 1;
  }
  /** a'nın b'ye bakması için baş açısı (yerel) */
  private toward(a: Fig, x: number, z: number): number { let d = Math.atan2(x - a.seat.x, z - a.seat.z) - a.seat.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); return clamp(d, -1.25, 1.25); }
  private set(f: Fig, k: React, t0: number, d: number, ry = 0): void { if (f.rk === 2 && k !== 2 && k !== 4 && t0 < f.r0 + f.rd) return; f.rk = k; f.r0 = t0; f.rd = d; f.ry = ry; }
  private react(e: Extract<GameEvent, { k: 'react' }>, t: number): void {
    const F = this.figs, mine = F.filter(f => e.sections.includes(f.seat.section)), h = (f: Fig, n: number) => hash(f.seed * 3.3 + n + Math.floor(t * 2));
    if (e.how === 'sasir') for (const f of mine) { const near = F.filter(g => g !== f && Math.hypot(g.seat.x - f.seat.x, g.seat.z - f.seat.z) < 1.7), g = near[Math.floor(h(f, 1) * near.length)]; this.set(f, 1, t + .3 * h(f, 2), 1.7 + .8 * h(f, 3), g ? this.toward(f, g.seat.x, g.seat.z) : .6); }
    else if (e.how === 'evet') for (const f of mine) this.set(f, 4, t + .35 * h(f, 4), 1.3);
    else if (e.how === 'bak') {
      const T = F.filter(f => f.seat.section === e.at); if (!T.length) return; const x = T[0].seat.x, z = T[0].seat.z, own = e.sections.length === 1;
      for (const f of mine) { if (f === T[0] || !own && f.seat.section === e.at) continue; const d = Math.hypot(f.seat.x - x, f.seat.z - z); if (h(f, 5) > (d < 2.6 ? .95 : d < 4.5 ? .6 : .3)) continue; this.set(f, 3, t + .22 + .5 * h(f, 6), 1.5 + .7 * h(f, 7), this.toward(f, x, z)); }
    } else for (const f of e.solo ? mine.slice(0, 1) : mine) { // utan, uzat
      if (e.how === 'uzat') { f.pend = -1; f.pDur = 1.15; f.pArt = 0; f.pVel = .7; f.pMidi = f.midi; f.pSign = -f.pSign || 1; f.ready = Math.max(f.ready, .8); this.fire(f, t); this.set(f, 2, t + 1.05, 2.2); } else this.set(f, 2, t + (e.solo ? 0 : .1 * h(f, 8)), 1.9 + .5 * h(f, 9));
    }
  }
  private fire(f: Fig, t: number): void {
    f.pend = -1; const m = f.inst.motion; f.t0 = t; f.dur = f.pDur; f.art = f.pArt; f.vel = f.pVel; f.midi = f.pMidi; f.accent = f.pArt === 4 ? 1 : f.pVel * .45;
    if (m.kind === 'bow') { f.bs0 = f.bow; const a = (f.art === 1 ? .22 : clamp(f.dur * 1.25, .16, 1)) * (.55 + .45 * f.vel) * f.amp; f.bs1 = f.art >= 2 && f.art < 4 ? f.bow * .6 : clamp(f.bow * .75 + f.pSign * a * 1.35, -.96, .96); }
    if (m.kind === 'pluck') { f.pluck = t; f.hand ^= 1; if (f.hand) f.hitL = t; else f.hitR = t; }
    const n = f.midi | 0; for (let i = 0; i < 4; i++) { f.fl[i] = hash(n * 1.7 + i) > .5 ? 1 : .15; f.fr[i] = hash(n * 2.3 + i + 9) > .5 ? 1 : .15; } f.fl[n & 3] = 1;
  }
  private strike(f: Fig, midi: number, art: number, vel: number, dur: number, t: number): void {
    const pts = (f.inst.motion as { points: V3[] }).points, n = pts.length; let p = 0;
    if (f.seat.section === 'timp') p = clamp(Math.round((midi - 40) / 14 * (n - 1)), 0, n - 1);
    else { const v0 = f.seat.i % 2 === 0; const low = midi < 38, snare = midi >= 38 && midi <= 40, cym = midi >= 41 && midi <= 59, tri = midi === 80 || midi === 81; if (v0 !== (low || cym || tri)) return; p = v0 ? low ? 0 : cym ? 1 : 2 : snare ? 0 : 1 + Math.round(clamp((midi - 60) / 28) * Math.max(0, n - 3)); p = Math.min(p, n - 1); }
    f.ioi = clamp(t - f.t0, .12, 3); f.t0 = t; f.dur = dur; f.art = art; f.vel = vel / 127; f.midi = midi; f.accent = f.vel * .8;
    const px = pts[p][0], right = art === 3 ? f.hand === 0 : px < -.25 ? true : px > .25 ? false : (f.hand ^= 1) === 0; if (right || art === 3) { f.hitR = t; f.ptR = p; } if (!right || art === 3) { f.hitL = t; f.ptL = p; }
  }

  update(ctx: FrameCtx): void {
    const dt = Math.min(.1, Math.max(0, ctx.dt)), t = ctx.time; const dq = ctx.q - this.q0; if (dt > 0 && dq > 0 && dq < 2) this.secPerQ += (clamp(dt / dq, .15, 3) - this.secPerQ) * .1; this.q0 = ctx.q;
    for (const s of SECTIONS) { const S = this.secs[s]; if (!S.onsets) { S.next = 1e9; continue; } while (S.ptr > 0 && S.onsets[S.ptr - 1] > ctx.q) S.ptr--; while (S.ptr < S.onsets.length && S.onsets[S.ptr] <= ctx.q) S.ptr++; S.next = S.ptr < S.onsets.length && ctx.phase === 'play' ? (S.onsets[S.ptr] - ctx.q) * this.secPerQ : 1e9; }
    const spring = clamp(ctx.spring), dead = spring < .02 || ctx.phase === 'broken', stepping = spring < .35 && (ctx.phase === 'play' || ctx.phase === 'broken');
    for (const f of this.figs) {
      const sec = f.seat.section, S = this.secs[sec], zone = ZONE_OF[sec], att = clamp(ctx.attention[zone] ?? 0), level = clamp(ctx.level[sec] ?? 1), act = clamp(ctx.activity[sec] ?? 0), play = ctx.phase === 'play';
      if (f.pend >= 0 && t >= f.pend) this.fire(f, t);
      // --- durum
      const sleepT = play && att < .3 && !dead ? ss(.5, .2, level) * (f.rk && t < f.r0 + f.rd ? 0 : 1) : ctx.phase === 'menu' && hash(f.seed * 3.1) < .16 ? .9 : 0; f.sleep += (sleepT - f.sleep) * damp(dt, sleepT > f.sleep ? 1.3 : 6);
      const slumpT = dead ? 1 : ctx.phase === 'wind' ? ss(.55, .05, spring) * .9 : ss(.2, .02, spring) * .45; f.slumpV += ((slumpT - f.slump) * (dead ? 26 : 40) - f.slumpV * (dead ? 4.2 : 8)) * dt; f.slump = clamp(f.slump + f.slumpV * dt, 0, 1.12);
      f.att += (att * (1 - f.slump) - f.att) * damp(dt, 7); f.shiver *= Math.exp(-dt * 2.6); f.accent *= Math.exp(-dt * 7);
      const tuneOn = ctx.phase === 'tune' && hash(Math.floor(t / 2.7 + f.seed * .37) + f.seed * 9) < .66; const want = dead ? 0 : play ? (act > .03 || t < S.lastEnd + 1.5 || att > .15 || S.next < 1.6 ? 1 : 0) : tuneOn ? 1 : 0; const rk = f.rk === 1 || f.rk === 2 ? ss(.05, .3, t - f.r0) * (1 - ss(f.rd - .5, f.rd, t - f.r0)) * (f.rk === 1 ? .62 : .42) : 0; const readyT = want * (1 - .55 * f.sleep) * (1 - f.slump) * (1 - rk);
      f.readyV += ((readyT - f.ready) * 60 - f.readyV * 13) * dt; f.ready = clamp(f.ready + f.readyV * dt, 0, 1.02);
      const standT = ctx.phase === 'bow' ? ss(.15, 1.25, ctx.phaseTime - .35 * hash(f.seed * 5.7)) : 0; f.stand += (standT - f.stand) * damp(dt, 14);
      f.keyA += dt * (.35 + 1.5 * spring * (.5 + ctx.energy.all)) * (dead ? 0 : 1) - f.shiver * dt * 9;
      const glance = ctx.phase === 'bow' || ctx.phase === 'wind' ? 1 : ss(.35, .6, noise(t * .35, f.seed + 40)); f.look += (Math.max(att, glance) * (1 - f.sleep) - f.look) * damp(dt, 8);
      this.playState(f, ctx, dt, tuneOn, S);
      // --- zemberek boşalınca kare kare
      if (stepping && t < f.nextStep && f.shiver < .3) continue; if (stepping) f.nextStep = t + mix(.19, .045, spring / .35) * (.8 + .4 * hash(f.seed + Math.floor(t * 3)));
      this.solve(f, ctx, stepping ? 1 - spring / .35 : 0, tuneOn);
    }
    this.batch.tex.needsUpdate = true; this.stats.maxReach = this.inspect.reach; this.stats.worst = this.inspect.who;
  }

  private playState(f: Fig, ctx: FrameCtx, dt: number, tuneOn: boolean, S: Sec): void {
    const t = ctx.time, m = f.inst.motion, e = t - f.t0, on = e < f.dur;
    if (m.kind === 'bow') {
      if (tuneOn) { f.bow = Math.sin(t * (1.6 + hash(f.seed) * 1.6) + f.seed) * .8; f.lift += (0 - f.lift) * damp(dt, 10); f.pizz *= .9; f.dur = .2; }
      else {
        const u = clamp(e / Math.max(.09, f.dur)); const k = f.art === 1 || f.art === 4 ? 1 - (1 - u) * (1 - u) : u * (2 - u) * .35 + u * .65; f.bow = mix(f.bs0, f.bs1, k); if (f.art === 3 && on) f.bow += .075 * Math.sin(t * 72 + f.seed * 2) * f.amp;
        const soon = S.next < .3; f.pizz += ((f.art === 2 && e < 1.4 ? 1 : 0) - f.pizz) * damp(dt, 9); f.lift += ((on || (f.art !== 1 && e < f.dur + .15) || soon ? 0 : 1) - f.lift) * damp(dt, on ? 30 : 6);
      }
    } else if (m.kind === 'slide') { const p = tuneOn ? .5 + .5 * noise(t * 1.4, f.seed) : ((f.midi * 5) % 7) / 6; f.slide += (p - f.slide) * damp(dt, 16); }
    const vib = on && f.dur > .22 && f.art === 0 ? 1 : 0; const sh = ((f.midi % 12) / 11 - .5) * .055 + (vib ? .0045 * Math.sin(t * 34 + f.seed) : 0); f.shift += (sh - f.shift) * damp(dt, 26);
    if (tuneOn) for (let i = 0; i < 4; i++) { f.fl[i] = .5 + .5 * noise(t * 5, f.seed + i * 11); f.fr[i] = .5 + .5 * noise(t * 5, f.seed + i * 13 + 5); }
  }

  /** kemiği yerelden dünyaya çevirip dokuya yaz */
  private put(f: Fig, bone: number, m: M4): void {
    const D = this.batch.data, o = (f.k * TEX_W + bone * 3) * 4, e = m.elements, c = f.c, s = f.s, p = f.seat;
    for (let j = 0; j < 4; j++) { const x = e[j * 4], y = e[j * 4 + 1], z = e[j * 4 + 2]; D[o + j] = c * x + s * z; D[o + 4 + j] = y; D[o + 8 + j] = -s * x + c * z; } D[o + 3] += p.x; D[o + 7] += p.y; D[o + 11] += p.z;
  }
  /** -Y'si a→b olan uzuv matrisi; k = boy ölçeği */
  private limb(f: Fig, bone: number, a: THREE.Vector3, b: THREE.Vector3, ref: THREE.Vector3, len: number): void {
    _y.subVectors(a, b); const L = _y.length() || 1e-4; _y.multiplyScalar(1 / L); _z.copy(ref).addScaledVector(_y, -ref.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_y, -_y.z); _z.normalize(); _x.crossVectors(_y, _z); _y.multiplyScalar(L / len); mB.makeBasis(_x, _y, _z).setPosition(a); this.put(f, bone, mB);
  }
  /** iki kemik IK; dirsek/diz _h'ye. Erişim aşılırsa kemikler hafif uzar (dikiş görünmez). */
  private ik(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, hint: THREE.Vector3): number {
    _d.subVectors(b, a); const D = _d.length() || 1e-4; _d.multiplyScalar(1 / D); const k = Math.max(1, D / ((l1 + l2) * .995)); l1 *= k; l2 *= k; const x = clamp((D * D + l1 * l1 - l2 * l2) / (2 * D), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); _w.copy(hint).addScaledVector(_d, -hint.dot(_d)).normalize(); _h.copy(a).addScaledVector(_d, x).addScaledVector(_w, h); return k;
  }
  private arm(f: Fig, left: boolean, grip: THREE.Vector3, stretch: boolean): void {
    // el çatısı: hz, hy (dikleştir) → bilek
    hz.normalize(); hy.addScaledVector(hz, -hy.dot(hz)).normalize(); _x.crossVectors(hy, hz); mHd.makeBasis(_x, hy, hz).setPosition(grip); wr.set(P.WRIST[0], P.WRIST[1], P.WRIST[2]).applyMatrix4(mHd);
    sh.set(left ? BODY.shoulderX : -BODY.shoulderX, .54 - .012, 0).applyMatrix4(mT); const e = left ? f.pose.eL : f.pose.eR; _c.set(e[0], e[1], e[2]).transformDirection(mT);
    const k = this.ik(sh, wr, BODY.upperArm, BODY.foreArm, _c); if (stretch && k > this.inspect.reach) { this.inspect.reach = k; this.inspect.who = f.seat.section + f.seat.i + (left ? 'L' : 'R'); }
    _a.copy(_h); _b.set(0, 0, 1); this.limb(f, left ? B.uaL : B.uaR, sh, _a, _b, BODY.upperArm); this.limb(f, left ? B.faL : B.faR, _a, wr, hy, BODY.foreArm); this.put(f, left ? B.haL : B.haR, mHd);
  }

  private solve(f: Fig, ctx: FrameCtx, jerk: number, tuneOn: boolean): void {
    const t = ctx.time, beat = ctx.beat, m = f.inst.motion, pose = f.pose, sit = !f.seat.standing, wake = 1 - f.slump, awake = wake * (1 - f.sleep), calm = ctx.reducedMotion ? .4 : 1, r = clamp(f.ready), S = this.secs[f.seat.section];
    // --- tepki zarfı: e saniye, w ağırlık
    const re = t - f.r0, w = f.rk && awake > .2 ? ss(0, f.rk === 2 ? .09 : .22, re) * (1 - ss(f.rd - .4, f.rd, re)) : 0; if (f.rk && re > f.rd) f.rk = 0; const tr = clamp(ctx.trouble ?? 0), R1 = f.rk === 1 ? w : 0, R2 = f.rk === 2 ? w : 0, R3 = f.rk === 3 ? w : 0, R4 = f.rk === 4 ? w : 0, jolt = R2 * (1 - ss(.1, .45, re)), duck = R2 * ss(.12, .5, re), nodYes = R4 * Math.max(0, Math.sin(re * 9)) ** 2;
    const play = ctx.phase === 'play' ? 1 : 0, live = play * r * awake; const ph = f.seed * 1.7, dir = f.sec & 1 ? 1 : -1;
    // --- beden
    const bounce = Math.pow(.5 + .5 * Math.cos((beat - f.delay * 3 - tr * (hash(f.sec * 3.7 + 1) * .7 + hash(f.seed) * .3)) * Math.PI * 2), 4), swing = Math.sin((beat + f.delay * 2) * Math.PI) * dir; const breath = Math.sin(t * (1.5 - .6 * f.sleep) + ph); const amp = (.45 + .8 * ctx.dyn) * f.amp * calm;
    let bowA = 0; if (ctx.phase === 'bow') { const u = ctx.phaseTime - f.delay * 3, c = u < 6.2 ? u : 6.2 + ((u - 6.2) % 7); bowA = ss(1.6, 2.35, c) - ss(3.1, 3.9, c) + .8 * (ss(8.4, 9.1, c) - ss(9.7, 10.4, c)); }
    const nod = f.sleep * (.5 + .5 * Math.sin(t * .8 + ph)), startle = f.sleep * Math.pow(Math.max(0, Math.sin(t * .8 + ph - 1.35)), 24);
    let pitch = .03 + .012 * breath * wake + live * amp * (.022 * bounce + .05 * f.accent) - .055 * f.att - .07 * jolt * calm + .13 * duck + .04 * R3 + f.sleep * (.12 + .10 * nod - .10 * startle) + f.slump * pose.slump + bowA * .85 - .03 * f.stand;
    let roll = live * amp * .042 * swing + .012 * noise(t * .4, f.seed) * awake + f.sleep * .06 * dir + f.slump * .10 * (hash(f.seed) - .5) * 2, yaw = live * amp * .05 * Math.sin(beat * Math.PI * .5 + ph * .2) + .03 * noise(t * .3, f.seed + 7) * awake + f.ry * (.16 * R3 + .10 * R1);
    const idle = (1 - play) * awake; if (jerk) { roll += jerk * .035 * noise(t * 7, f.seed + 3) * wake; pitch += jerk * .04 * noise(t * 6, f.seed + 5) * wake; }
    if (f.shiver > .01) { roll += f.shiver * .03 * Math.sin(t * 44 + ph) * calm; yaw += f.shiver * .025 * Math.sin(t * 37 + ph) * calm; pitch -= f.shiver * .05; }
    if (m.kind === 'wind') { roll += live * m.sway * swing; yaw += live * m.sway * .8 * noise(t * .5, f.seed); }
    if (m.kind === 'bow') { yaw += live * .05 * -f.bow; roll += live * .015 * f.bow; }
    if (f.seat.section === 'cb') { pitch += .09 * r * wake; yaw += .10 * r * wake; }
    const st = f.stand; hip.set(0, mix(f.hipSit, BODY.stand.hipY, st) + .008 * f.att + live * amp * .006 * bounce - .02 * f.slump, sit ? st * (pose.worn ? .27 : .08) : 0);
    mT.compose(hip, _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _one); this.put(f, B.torso, mT); mP.compose(hip, _q.setFromEuler(_e.set(pitch * .3, yaw * .4, 0, 'YXZ')), _one); this.put(f, B.pelvis, mP);
    // --- bacaklar
    for (const s of [1, -1]) {
      const kx = sit ? mix(f.knee, Math.min(f.knee, .12), st) : .10; _a.set(s * .082, -.025, 0).applyMatrix4(mP); ank.set(s * (sit ? kx + .005 : .115), 0, sit ? mix(.40, .30, st) : s > 0 ? .05 : .0); ank.y = .46; // topuk kökeni: baldır parçası diz altı .46
      if (sit && st < .02) { _c.set(s * kx, .465, .425); } else { ank.y = .06; this.ik(_a, ank, .42, .405, _c.set(s * .15, .1, 1)); _c.copy(_h); }
      _b.set(0, 0, 1); _w.set(0, 1, 0); this.limb(f, s > 0 ? B.thL : B.thR, _a, _c, sit ? _w : _b, .42); _a.copy(_c); ank.y = 0; if (sit) ank.z = mix(.40, .30, st); this.limb(f, s > 0 ? B.shL : B.shR, _a, ank, _b, .465);
    }
    // --- baş
    const H = f.inst.head, hp = H ? H[0] * r : 0, hyw = H ? H[1] * r : 0, hr = H ? H[2] * r : 0; const lk = clamp(f.look) * awake * (1 - bowA); const chat = idle * (ctx.phase === 'wind' || ctx.phase === 'bow' ? 0 : 1) * (1 - r) * ss(.05, .3, noise(t * .22, f.seed * .5 + 3)) * (f.k & 1 ? 1 : -1); const drift = idle * noise(t * .27, f.seed + 21);
    let hPitch = mix(.14, f.eyePitch * .75 - pitch * .8, lk) + hp * (1 - .6 * lk) + live * amp * .035 * bounce + f.sleep * (.30 + .22 * nod - .5 * startle) + f.slump * .55 + bowA * .25 + .04 * drift, hYaw = hyw * (1 - .55 * lk) + chat * .75 + drift * .25 * (1 - lk) - yaw * .6 + live * .05 * noise(t * .6, f.seed + 2), hRoll = hr * (1 - .3 * lk) - roll * .7 + f.sleep * .18 * dir + f.slump * .22 * (hash(f.seed + 4) - .5) * 2 + chat * .08 + (tuneOn ? .08 * noise(t * .7, f.seed) : 0);
    if (w > 0) { // şaşkın: başı yana eğip komşuyla şef arasında gidip gelir; utanan gömülür; bakan başını sallar; onaylayan iki kez başını eğer
      const sw = R1 * (.5 + .5 * Math.sin(re * 4.2 - .6)); hYaw = mix(hYaw, f.ry * .8, clamp(sw + R3)); hYaw += R3 * .10 * Math.sin(re * 11) * ss(.5, .8, re) * calm; hRoll += R1 * .24 * dir * calm; hPitch = mix(hPitch, .08, .7 * R3); hPitch += duck * .34 - jolt * .22 + nodYes * .20 * calm - R1 * .04;
    }
    if (chat) hPitch += .05 * Math.sin(t * 5 + ph) * Math.abs(chat); hPitch = clamp(hPitch, -.45, .85);
    mHd.compose(_a.set(0, .635, 0), _q.setFromEuler(_e.set(hPitch, hYaw, hRoll, 'YXZ')), _one); mHd.multiply(mB.makeTranslation(0, .128, .008)); mH.multiplyMatrices(mT, mHd); this.put(f, B.head, mH);
    // --- sırt anahtarı
    mHd.compose(_a.set(0, .455, -.118), _q.setFromAxisAngle(_b.set(0, 0, 1), -f.keyA), _one); mA.multiplyMatrices(mT, mHd); this.put(f, B.key, mA);
    // --- çalgı: I = (gövde ∘ dinlenme⁻¹) ∘ indirme
    const R = pose.rest, q1 = 1 - r;
    if (pose.worn) { mI.copy(mT).multiply(mB.makeTranslation(0, -f.hipSit, 0)); if (q1 > .001 && (R.an || R.d[0] || R.d[1] || R.d[2])) { _q2.setFromAxisAngle(_a.set(R.ax[0], R.ax[1], R.ax[2]), R.an * q1); mA.compose(_a.set(R.p[0] + R.d[0] * q1, R.p[1] + R.d[1] * q1, R.p[2] + R.d[2] * q1), _q2, _one).multiply(mB.makeTranslation(-R.p[0], -R.p[1], -R.p[2])); mI.multiply(mA); } if (m.kind !== 'bow') { const lft = live * (.05 * f.accent + .05 * f.att); if (lft > .001) { mA.compose(_a.set(0, 1.18, .1), _q2.setFromAxisAngle(XA, -lft), _one).multiply(mB.makeTranslation(0, -1.18, -.1)); mI.multiply(mA); } } }
    else if (f.inst.floor && (f.seat.section === 'timp' || f.seat.section === 'perc')) mI.identity();
    else mI.compose(_a.set(0, 0, sit ? st * .12 : 0), _q.setFromEuler(_e.set(clamp(pitch, -.05, .1) * .25, yaw * .3, roll * .45)), _one);
    this.put(f, B.inst, mI);
    const L = f.inst.left, Rr = f.inst.right, kneeY = .16;
    // --- sol el
    gL.set(L[0], L[1], L[2]); hz.fromArray(pose.L.z); hy.fromArray(pose.L.y);
    if (m.kind === 'bow') { _c.set(m.contact[0] - L[0], m.contact[1] - L[1], m.contact[2] - L[2]).normalize(); gL.addScaledVector(_c, .02 + f.shift * r); const vb = f.dur > .22 && f.art === 0 && t - f.t0 < f.dur ? Math.sin(t * 34 + f.seed) * .10 * r : 0; hz.addScaledVector(_c, vb); }
    // --- sağ el + takım
    let tool = false, toolL = false; gR.set(Rr[0], Rr[1], Rr[2]);
    if (m.kind === 'bow') {
      const D = m.dir, C = m.contact, tr = m.travel * .5; tdR.set(D[0], D[1], D[2]); gR.addScaledVector(tdR, f.bow * tr); // çekiş ekseni; pizzicato: el tele, yay yukarı açılır
      hy.set(0, 1, 0); if (f.lift > .01) gR.y += .05 * f.lift; if (f.pizz > .01) { const e = t - f.t0, pull = Math.exp(-Math.max(0, e) * 9) * (e < .02 ? .3 : 1); _a.set(C[0] - D[0] * .055, C[1] + .03 + .045 * pull, C[2] - D[2] * .055 + .05 * pull + .02); gR.lerp(_a, f.pizz * .92); tdR.addScaledVector(UP, f.pizz * (pose.worn ? .6 : -.35)); if (!pose.worn) tdR.z += .55 * f.pizz; tdR.normalize(); }
      gR.applyMatrix4(mI); tdR.transformDirection(mI); hy.set(0, 1, 0); if (!pose.worn) hy.set(0, .75, .65);
      // dinlenme: el dizde, yay yukarı-ileri; ayakta yanda aşağı
      _a.set(mix(-.17, -.30, sit ? st : 1), hip.y + mix(kneeY, .02, sit ? st : 1), hip.z + mix(.33, .14, sit ? st : 1)); if (f.slump > .01) _a.y -= .03 * f.slump; _b.set(mix(.42, .06, sit ? st : 1), mix(.52, -.86, sit ? st : 1), mix(.74, .5, sit ? st : 1)); if (!pose.worn && sit) _b.set(mix(-.35, .06, st), mix(.45, -.86, st), mix(.82, .5, st)); gR.lerp(_a, q1); tdR.lerp(_b, q1).normalize();
      hy.addScaledVector(tdR, -hy.dot(tdR)).normalize(); hz.fromArray([0, 0, 0]); tool = true;
      _x.copy(tdR); _z.crossVectors(_x, hy); // sol el çatısı bozulmasın diye sağ el sonra kurulur
    }
    // sol eli çalgıyla taşı
    { const lz = pose.L.z, ly = pose.L.y; if (m.kind === 'strike') this.stick(f, true, S, r, t); else if (m.kind === 'pluck') this.harp(f, true, m, r, t, S); else { const vb = m.kind === 'bow' && f.dur > .22 && f.art === 0 && t - f.t0 < f.dur ? Math.sin(t * 34 + f.seed) * .10 * r : 0; hz.set(lz[0], lz[1], lz[2]); if (vb) hz.addScaledVector(_c.set(.5, 0, .86), vb); hy.set(ly[0], ly[1], ly[2]); gL.applyMatrix4(mI); hz.transformDirection(mI); hy.transformDirection(mI); if (bowA > 0 || st > 0) { /* çalgı elde kalır */ } } toolL = m.kind === 'strike'; }
    this.arm(f, true, gL, true); if (toolL && f.inst.toolL) { mA.compose(gL, _q.setFromUnitVectors(XA, tdL), _one); this.put(f, B.toolL, mA); }
    if (m.kind === 'strike') { this.stick(f, false, S, r, t); tool = true; } else if (m.kind === 'pluck') this.harp(f, false, m, r, t, S);
    else if (m.kind === 'bow') { hy.set(0, 1, pose.worn ? 0 : .7 * r); hy.addScaledVector(tdR, -hy.dot(tdR)); if (hy.lengthSq() < .02) hy.set(0, 0, 1).addScaledVector(tdR, -tdR.z); hy.normalize(); hz.crossVectors(tdR, hy); _a.set(.25, -.25, .9); hz.lerp(_a, q1 * .7); }
    else {
      hz.fromArray(pose.R.z); hy.fromArray(pose.R.y); const k = m.kind === 'slide' ? m.travel * f.slide * r : 0; if (m.kind === 'slide') { gR.x += m.axis[0] * k; gR.y += m.axis[1] * k; gR.z += m.axis[2] * k; if (f.inst.slide) { mA.copy(mI).multiply(mB.makeTranslation(m.axis[0] * k, m.axis[1] * k, m.axis[2] * k)); this.put(f, B.slide, mA); } }
      gR.applyMatrix4(mI); hz.transformDirection(mI); hy.transformDirection(mI);
    }
    this.arm(f, false, gR, true);
    if (tool && f.inst.tool) { mA.compose(gR, _q.setFromUnitVectors(XA, tdR), _one); this.put(f, B.tool, mA); }
    // --- yüz ve parmaklar
    const D = this.batch.data, o = (f.k * TEX_W + F0) * 4; const bt = (t + f.seed * 1.37) % (2.6 + 2.4 * hash(f.seed + 8)); const blink = bt < .16 ? 1 - Math.abs(bt / .08 - 1) : 0; const gx0 = clamp(-(hYaw + yaw) * 1.6 * lk + (1 - lk) * (.35 * noise(t * .5, f.seed + 60) - .4 * hyw), -1, 1), gx = mix(gx0, clamp(f.ry * 1.6, -1, 1), clamp(R3 + R1 * (.5 + .5 * Math.sin(re * 4.2)))), gy0 = clamp((-(f.eyePitch) + hPitch + pitch) * 1.4 * lk - (1 - lk) * .35 * play, -1, 1), gy = mix(gy0, .8, duck);
    D[o] = gx; D[o + 1] = gy; D[o + 2] = Math.max(blink, clamp(f.sleep * 1.4 - startle * 2), clamp(f.slump * 1.5 - .25), .06); D[o + 3] = .25 * breath * (1 - f.sleep) + 1.1 * f.att + .5 * f.accent * live + f.shiver * 1.2 - .5 * f.sleep + 1.5 * jolt + 1.1 * R1 + .7 * duck - 1.5 * R3 - .7 * tr * live;
    D[o + 24] = mix(f.smile, -1.3, clamp(.75 * tr * live + R3 + .8 * duck)) + R4 * 1.0; D[o + 25] = f.blush + 2.4 * R2; D[o + 27] = clamp(jolt * 1.2 + R1 * .55 * (1 - ss(.7, 1.3, re)));
    const on = t - f.t0 < f.dur ? 1 : .35; for (let i = 0; i < 4; i++) { D[o + 4 + i] = mix(.15, f.fl[i], r * on); D[o + 8 + i] = m.kind === 'wind' ? mix(.15, f.fr[i], r * on) : .2; }
    const z = ZONES[ZONE_OF[f.seat.section]].color, g = f.att * .55 * (1 - f.slump); D[o + 12] = ((z >> 16) / 255) ** 2.2 * g; D[o + 13] = (((z >> 8) & 255) / 255) ** 2.2 * g; D[o + 14] = ((z & 255) / 255) ** 2.2 * g; const blow = (m.kind === 'wind' || m.kind === 'slide') && t - f.t0 < f.dur && !tuneOn ? .45 + .55 * f.vel : 0; D[o + 15] += (blow * live + .25 * f.sleep * (.5 + .5 * breath) - D[o + 15]) * .35;
  }

  /** tokmak: uç vuruş noktasında, nota anında deride; sonra seker. Sonuç gL/gR, tdL/tdR, hz, hy */
  private stick(f: Fig, left: boolean, S: Sec, r: number, t: number): void {
    const m = f.inst.motion as Extract<InstrumentModel['motion'], { kind: 'strike' }>, g = left ? gL : gR, td = left ? tdL : tdR, hd = left ? f.pose.L : f.pose.R, len = f.toolLen; const p = m.points[Math.min(m.points.length - 1, left ? f.ptL : f.ptR)] ?? m.points[0], hit = left ? f.hitL : f.hitR, e = t - hit;
    const roll = f.art === 3 && t - f.t0 < f.dur; let h = e < .03 ? 0 : e < .2 ? Math.sin((e - .03) / .17 * Math.PI * .5) : mix(1, .5, ss(.2, .55, e)); if (roll) h = .16 * (.5 + .5 * Math.sin(t * 58 + (left ? Math.PI : 0)));
    const next = S.next < 1e8 ? S.next : f.ioi < 1.2 && e > .1 ? Math.max(.02, f.ioi - (t - f.t0)) : 1e9; if (!roll && next < .45 && (left ? f.hand === 1 : f.hand === 0)) h = next > .16 ? mix(h, 1.15, ss(.45, .16, next)) : mix(.12, 1.15, ss(0, .16, next));
    _a.set(p[0], p[1], p[2]); const sx = left ? BODY.shoulderX : -BODY.shoulderX; _d.set(sx * .9 - p[0], 0, .02 - p[2]); const dl = _d.length(); _d.multiplyScalar(1 / Math.max(.01, dl)); // uçtan ele yatay yön
    const pc = .20, lift = m.lift * (.55 + .6 * f.vel); td.copy(_d).multiplyScalar(-Math.cos(pc)); td.y = -Math.sin(pc); g.copy(_a).addScaledVector(td, -len); g.y += lift * h * .42; const an = -pc + Math.asin(clamp(lift * h * .62 / len, 0, .9)); td.set(-_d.x * Math.cos(an), Math.sin(an), -_d.z * Math.cos(an));
    if (e < .3) r = Math.max(r, 1 - ss(.15, .3, e)) * (1 - f.slump); const rp = left ? f.inst.left : f.inst.right, q = 1 - r * clamp(1.6 - e * .25 + (S.next < 2 ? 1 : 0)); _b.set(rp[0] * 1.05, rp[1] - .10 * (1 - r), rp[2]); _b.applyMatrix4(mA.copy(mT).multiply(mB.makeTranslation(0, -f.hipSit, 0))); g.lerp(_b, clamp(q)); _b.set(left ? -.28 : .28, .05 - .5 * f.slump, .9); td.lerp(_b, clamp(q)).normalize();
    hy.fromArray(hd.y); hz.copy(td).multiplyScalar(.75); hz.x += left ? -.22 : .22; hz.z += .2;
  }
  private harp(f: Fig, left: boolean, m: Extract<InstrumentModel['motion'], { kind: 'pluck' }>, r: number, t: number, S: Sec): void {
    void S; const g = left ? gL : gR, hd = left ? f.pose.L : f.pose.R, e = t - (left ? f.hitL : f.hitR), pull = e < 0 ? 0 : Math.exp(-e * 6) * Math.min(1, e * 25); const u = clamp((f.midi - 36) / 60 + (left ? .18 : -.12) + .1 * Math.sin(t * 1.1 + (left ? 1 : 0)) * r, 0, 1), sd = left ? 1 : -1;
    g.set(mix(m.b[0], m.a[0], u) + sd * (.045 + .05 * pull), mix(m.b[1], m.a[1], u) + .02 * pull, mix(m.b[2], m.a[2], u) - .03 - .09 * pull).applyMatrix4(mI); _a.set(sd * .19, hip.y + .15, hip.z + .30); g.lerp(_a, 1 - r); hz.fromArray(hd.z); hy.fromArray(hd.y); _b.set(-sd * .1, -.1, 1); hz.lerp(_b, 1 - r); _b.set(sd * .2, 1, 0); hy.lerp(_b, 1 - r);
  }
  dispose(): void { this.batch.mesh?.removeFromParent(); this.batch.dispose(); }
}
