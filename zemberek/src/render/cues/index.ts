// ZEMBEREK oyun içi işaretleri: vuruş boncukları, ışık teli, giriş rozetleri, nüans şeridi, puandorg, kesiş, değerlendirme efektleri.
import * as THREE from 'three';
import { PATTERNS, ZONES, ZONE_IDS, batonPath } from '../../core/layout';
import { SECTIONS, type ChartEvent, type FrameCtx, type GameEvent, type RenderModule, type ZoneId } from '../../core/types';
import { PAL } from '../shared/stage';
import { makeAtlas } from './atlas';
import { Beams, Wave } from './beams';
import { Marks } from './marks';
import { K } from './marks.glsl';
import { S, Sparks } from './sparks';
import { Wire } from './wire';

type Ev<T extends ChartEvent['k']> = Extract<ChartEvent, { k: T }>;
interface Item<T extends ChartEvent['k']> { e: Ev<T>; done: boolean; /** değerlendirildiği an (sn) */ at: number }
interface Track<T extends ChartEvent['k']> { it: Item<T>[]; head: number }
/** Nüans şeridi: x merkezi, lift 0 ve 1'in y'si (oyun birimi) */
export const SWELL = { x: -0.92, y0: -0.6, y1: 0.52 };
const SWY = (SWELL.y0 + SWELL.y1) / 2;
/** Puandorg: beklerken üstte (S ve D rozetlerinin arasında), tutulurken ortada */
export const HOLD = { x: 0, wait: 0.80, y: 0.14 }, CUT = { x: 0, y: 0.02 };
const R_WEAK = 0.098, R_STRONG = 0.124, ZI: Record<ZoneId, number> = { tiz: 0, tahta: 1, bakir: 2, pes: 3 };
const col = (h: number) => new THREE.Color(h), cl = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const C = { gold: col(0xffb14d), ivory: col(0xffe2b0), brass: col(PAL.brass), up: col(0xffa53d), down: col(0x58b8ff), cut: col(0xffe0b8), smoke: col(0x6f7f80), glass: col(0xa8dcd6), pale: col(0xb9c4c0), miss: col(0xff8a70), zone: ZONE_IDS.reduce((o, z) => { o[z] = col(ZONES[z].color); return o; }, {} as Record<ZoneId, THREE.Color>) };
const SHOCKS = 10, TEXTS = 6;
interface Fx { t: number; x: number; y: number; a: number; b: number; w: number; c: THREE.Color; dx: number; dy: number }
const fx = (n: number): Fx[] => Array.from({ length: n }, () => ({ t: -99, x: 0, y: 0, a: 0, b: 0, w: 0, c: C.gold, dx: 0, dy: 1 }));

export class Cues implements RenderModule {
  private beats: Track<'beat'> = { it: [], head: 0 }; private cues: Track<'cue'> = { it: [], head: 0 }; private swells: Track<'swell'> = { it: [], head: 0 }; private holds: Track<'hold'> = { it: [], head: 0 }; private cuts: Track<'cut'> = { it: [], head: 0 };
  private ahead = 4; private marks!: Marks; private wire!: Wire; private sparks!: Sparks; private beams!: Beams; private wave!: Wave; private atlas!: THREE.CanvasTexture; private root = new THREE.Group();
  private shocks = fx(SHOCKS); private si = 0; private texts = fx(TEXTS); private ti = 0; private vis = 0; private lastQ = 0; private combo = 0; private wireAt = 0;
  private fill = 0; private fillOf: Item<'swell'> | null = null; private match = 0; private flow = 0; private heldFor = 0; private heldOf: Item<'hold'> | null = null; private holdK = 0; private beamFlash = new Float32Array(16);
  private tmp = { x: 0, y: 0 }; private sg = { q0: 0, q1: 1, pat: true, of: 4, u0: 0, m: 1, ax: 0, ay: 0, adx: 0, ady: 0, bx: 0, by: 0, bdx: 0, bdy: 0 };

  init(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.atlas = makeAtlas(Math.min(4, renderer.capabilities.getMaxAnisotropy())); this.marks = new Marks(this.atlas); this.wire = new Wire(); this.sparks = new Sparks(); this.beams = new Beams(); this.wave = new Wave();
    this.root.name = 'cues'; this.root.add(this.beams.mesh, this.wave.mesh, this.wire.mesh, this.marks.mesh, this.sparks.mesh); scene.add(this.root);
  }
  /** ahead: işaretlerin kaç q önceden belireceği */
  setChart(events: ChartEvent[], ahead: number): void {
    this.clear(); this.ahead = Math.max(.25, ahead || 4);
    const pick = <T extends ChartEvent['k']>(k: T): Track<T> => ({ it: events.filter((e): e is Ev<T> => e.k === k).sort((a, b) => a.q - b.q).map(e => ({ e, done: false, at: -99 })), head: 0 });
    this.beats = pick('beat'); this.cues = pick('cue'); this.swells = pick('swell'); this.holds = pick('hold'); this.cuts = pick('cut');
  }
  clear(): void {
    this.beats = { it: [], head: 0 }; this.cues = { it: [], head: 0 }; this.swells = { it: [], head: 0 }; this.holds = { it: [], head: 0 }; this.cuts = { it: [], head: 0 };
    for (const s of this.shocks) s.t = -99; for (const s of this.texts) s.t = -99; this.fillOf = this.heldOf = null; this.fill = this.match = this.holdK = this.heldFor = this.combo = this.wireAt = 0; this.lastQ = -1e9; this.beamFlash.fill(0);
    if (this.wire) { this.wire.slot.fill(-1); for (const s of this.wire.seg) s.set(0, 0, 0, 0); } this.sparks?.reset(); this.wave?.reset(); if (this.marks) { this.marks.begin(); this.marks.end(); this.wire.mesh.visible = this.beams.mesh.visible = false; }
  }
  /** aynı partisyon geri sarıldıysa */
  private rewind(q: number) { for (const t of [this.beats, this.cues, this.swells, this.holds, this.cuts]) { t.head = 0; for (const i of t.it) if (i.e.q >= q - .01) i.done = false; } this.wireAt = 0; this.wire.slot.fill(-1); this.heldOf = this.fillOf = null; this.holdK = 0; }

  // ---------- ışık teli ----------
  private onPattern(e: Ev<'beat'>) { const p = PATTERNS[e.of]?.[e.i]; return !!p && Math.abs(p[0] - e.x) < .02 && Math.abs(p[1] - e.y) < .02; }
  /** b. vuruşa varan tel parçası (sg'ye yazar) */
  private segment(b: number, bl: number) {
    const B = this.beats.it[b].e, A = b > 0 ? this.beats.it[b - 1].e : null, s = this.sg; s.q1 = B.q; s.of = B.of; s.pat = false; s.bx = B.x; s.by = B.y; s.bdx = B.dx; s.bdy = B.dy; const pb = this.onPattern(B);
    if (A && A.of === B.of && pb && this.onPattern(A)) { const m = ((B.i - A.i + B.of - 1) % B.of) + 1; if (B.q - A.q <= m * bl * 4.1) { s.pat = true; s.u0 = A.i; s.m = m; s.q0 = A.q; return; } }
    if (A && B.q - A.q <= bl * 4.1) { s.q0 = A.q; s.ax = A.x; s.ay = A.y; s.adx = A.dx; s.ady = A.dy; return; }
    // ilk vuruş / uzun ara: hazırlık vuruşu
    const n = b + 1 < this.beats.it.length ? this.beats.it[b + 1].e.q - B.q : bl; s.q0 = B.q - Math.min(Math.max(n, bl), bl * 4); if (pb) { s.pat = true; s.u0 = B.i - 1; s.m = 1; } else { s.ax = B.x - B.dx * .6; s.ay = B.y - B.dy * .6; s.adx = B.dx; s.ady = B.dy; }
  }
  private path = (f: number, o: { x: number; y: number }) => {
    const s = this.sg; if (s.pat) { const p = batonPath(s.of, s.u0 + Math.min(f, .9999) * s.m); o.x = p[0]; o.y = p[1]; return; }
    // layout.batonPath ile aynı Hermite, ölçü değişiminde kalıp dışı iki nokta arasında
    const k = s.of === 1 ? .62 : .42, t = f * f * (3 - 2 * f) * .35 + f * .65, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
    o.x = h0 * s.ax + h1 * (-s.adx * .5 + (s.bx - s.ax) * .6) + h2 * s.bx + h3 * s.bdx * 1.2; o.y = h0 * s.ay + h1 * 1.5 * k + h2 * s.by + h3 * s.bdy * 1.5;
  };
  private drawWire(c: FrameCtx, bl: number) {
    const it = this.beats.it, w = this.wire; while (this.wireAt < it.length && it[this.wireAt].e.q <= c.q) this.wireAt++; const cur = this.wireAt; let any = false; for (const s of w.seg) s.x = 0;
    for (let b = Math.max(0, cur - 1); b < Math.min(it.length, cur + 3); b++) {
      this.segment(b, bl); const s = this.sg, k = b & 3, r = b - cur; let a = 0; const gap = s.q1 - s.q0;
      if (r < 0) a = .55 * cl(1 - (c.q - s.q1) / (gap * .3));
      else { if (s.q0 - c.q > this.ahead) continue; const e = it[b].e; let dup = false; for (let j = cur; j < b; j++) if (Math.abs(it[j].e.x - e.x) + Math.abs(it[j].e.y - e.y) < .1) dup = true; if (dup) continue; const to = Math.max(0, (s.q0 - c.q) / gap); a = to <= 1 ? lerp(1, .74, to) : lerp(.74, .22, Math.min(1, to - 1)); a *= cl((this.ahead - (s.q0 - c.q)) / Math.min(gap, this.ahead * .4)); }
      a *= this.vis; if (a < .005) continue; any = true; if (w.slot[k] !== b) { w.slot[k] = b; w.build(k, this.path); }
      const f = (c.q - s.q0) / gap; w.seg[k].set(a, r < 0 ? 1.0 + (c.q - s.q1) / gap : cl(f, -.01, 1), r < 0 ? 1 : cl(1 + f * 2), 0);
      if (r === 0 && f >= 0) { this.path(f, this.tmp); const pulse = 1 + .25 * sm(.8, 1, f); this.marks.put(K.guide, this.tmp.x, this.tmp.y, .1, .1, this.vis, C.ivory, 1.25, .021 * pulse); }
    }
    w.mesh.visible = any;
  }

  // ---------- çerçeve ----------
  update(c: FrameCtx): void {
    if (!this.marks) return; const t = c.time, on = c.phase === 'play' || c.phase === 'tune' || c.phase === 'wind'; this.vis = cl(this.vis + (on ? 1 : -1) * c.dt * 4);
    if (c.q < this.lastQ - 1.5) this.rewind(c.q); this.lastQ = c.q;
    let bl = 1; const M = c.piece?.meters; if (M) { bl = M[0]?.[2] ?? 1; for (const m of M) if (m[0] <= c.q + 1e-4) bl = m[2]; } bl = bl || 1; const sq = 60 / (Math.max(10, c.bpm) * bl); // sn / q
    const m = this.marks, v = this.vis; m.begin(); this.drawCut(c, sq); this.vis = v * (1 - .7 * this.holdK); this.drawWire(c, bl); this.drawBeats(c, sq, bl); this.vis = v; this.drawSwell(c, sq); this.drawCues(c, sq); this.drawHold(c, sq);
    for (const s of this.shocks) { const u = (t - s.t) / s.b; if (u < 0 || u >= 1) continue; const r = lerp(s.a * .45, s.a, 1 - (1 - u) ** 2.4), h = s.a * 1.35; m.put(K.shock, s.x, s.y, h, h, (1 - u) ** 1.5, s.c, s.w, r, .012 + .02 * (1 - u)); }
    for (const s of this.texts) { const u = (t - s.t) / s.b; if (u < 0 || u >= 1) continue; const k = (c.reducedMotion ? 1 : .82 + .18 * sm(0, .14, u) + .05 * Math.sin(Math.min(1, u * 6) * Math.PI)) * .098; const o = .03 * sm(0, 1, u); m.put(K.text, s.x, s.y + o, k * 2, k, sm(0, .08, u) * (1 - sm(.62, 1, u)), s.c, 1.15, (s.a % 4) * .25, (s.a >> 2) * .25); }
    m.end(); this.sparks.update(t); this.wave.update(t, c.reducedMotion);
  }

  private drawBeats(c: FrameCtx, sq: number, bl: number) {
    const T = this.beats, it = T.it, m = this.marks, q = c.q; while (T.head < it.length && (it[T.head].done || q - it[T.head].e.q > .6 * bl + .35 / sq)) T.head++;
    // en çok 3 boncuk; sondan başa çizilir ki sıradaki üstte kalsın
    let last = T.head - 1; for (let i = T.head, n = 0; i < it.length && n < 3; i++) { if (it[i].e.q - q > this.ahead) break; last = i; if (!it[i].done) n++; }
    for (let i = last; i >= T.head; i--) {
      const p = it[i], e = p.e; if (p.done) continue; const to = e.q - q; let hid = false; for (let j = T.head; j < i; j++) if (!it[j].done && q - it[j].e.q < .25 && Math.abs(it[j].e.x - e.x) + Math.abs(it[j].e.y - e.y) < .16) hid = true; if (hid) continue;
      const gap = i > 0 ? Math.min(e.q - it[i - 1].e.q, bl * 4) || bl : bl, rank = to / gap, s = to * sq, gs = gap * sq; const late = Math.max(0, -s);
      let a = rank <= 1 ? 1 : rank <= 2 ? lerp(1, .92, rank - 1) : lerp(.92, .4, cl(rank - 2)); const dim = rank <= 1 ? 1 : lerp(1, .5, cl((rank - 1) / 1.4)); a *= cl((this.ahead - to) / Math.min(gap * .6, this.ahead * .4)) * this.vis * (1 - sm(.12, .32, late)); const R = (e.strong ? R_STRONG : R_WEAK) * (rank <= 1 ? 1 : lerp(1, .82, cl(rank - 1)));
      const win = cl(gs * 1.25, .42, 1.15), near = s >= 0 ? 1 - cl(s / win) : 1, imm = s >= 0 ? near ** 4 * .75 + .25 * sm(.12, 0, s) : 1 - sm(0, .25, late);
      // varış yönü kuyruğu
      if (rank < 2.2) { const L = .125; m.put(K.arrow, e.x - e.dx * (R + L + .012), e.y - e.dy * (R + L + .012), L, .075, a * (rank <= 1 ? 1 : lerp(1, .55, cl(rank - 1))), C.ivory, .9 + .5 * imm, q / gap, 0, 0, 0, 0, 0, 0, Math.atan2(e.dy, e.dx)); }
      m.put(K.bead, e.x, e.y, R * 2.3, R * 2.3, a, C.gold, 1, R, e.strong ? 1 : 0, imm, e.of > 1 ? 8 + cl(e.i, 0, 3) : -1, dim);
      // kapanan halka: sn cinsinden DOĞRUSAL; s = 0 iken tam boncuğun dış çizgisi
      const Re = R * (e.strong ? 1.17 : 1), rr = Re + Math.max(0, s) / win * .235; const ra = s >= 0 ? cl((win - s) / (win * .22)) : 1 - sm(0, .14, late);
      m.put(K.ring, e.x, e.y, rr + .09, rr + .09, a * ra, C.gold, .85 + .5 * near, rr, .0062 + .0045 * near, e.strong ? 1 : 0, near * near);
    }
  }
  private drawCues(c: FrameCtx, sq: number) {
    const T = this.cues, it = T.it, m = this.marks, q = c.q, B = this.beams, post = .4 / sq; while (T.head < it.length && (it[T.head].done || q - it[T.head].e.q > post)) T.head++;
    let any = false; for (let i = 0; i < 16; i++) { B.level[i] = this.beamFlash[i]; this.beamFlash[i] = Math.max(0, this.beamFlash[i] - c.dt * 2.2); if (B.level[i] > .004) any = true; }
    const key = c.input.source === 'fare'; let used = 0;
    for (let i = T.head; i < it.length; i++) {
      const p = it[i], e = p.e; const to = e.q - q; if (to > this.ahead) break; if (p.done) continue; const zi = ZI[e.zone]; if (zi === undefined || used & 1 << zi) continue; used |= 1 << zi; const Z = ZONES[e.zone], s = to * sq, late = Math.max(0, -s);
      const inn = cl((this.ahead - to) * sq / .3), a = inn * this.vis * (1 - sm(.18, .4, late)), win = cl(this.ahead * sq, .7, 1.7), near = s >= 0 ? 1 - cl(s / win) : 1, imm = s >= 0 ? near ** 3 : 1 - sm(0, .3, late), w = cl(e.w, 1, 3);
      const R = (.128 + .012 * w) * (c.reducedMotion ? 1 : .7 + .3 * sm(0, 1, inn) + .035 * imm * Math.max(0, Math.cos(c.beat * 6.2832))); const col = C.zone[e.zone];
      m.put(K.badge, Z.x, Z.y - R * .25, R * 1.75, R * 2.25, a, col, 1, R, zi, imm, (key ? 0 : 4) + zi, w, R * .25);
      const rr = R * 1.13 + Math.max(0, s) / win * .24; m.put(K.badgeRing, Z.x, Z.y, rr * 1.13 + .06, rr * 1.13 + .06, a * (s >= 0 ? cl((win - s) / (win * .15)) : 1 - sm(0, .16, late)), col, 1.05, rr, zi, .0075 + .004 * near, near * near);
      const lv = a * lerp(.30, 1, near * near) * (.7 + .1 * w); for (const sec of e.sections?.length ? e.sections : Z.sections) { const k = SECTIONS.indexOf(sec); if (k >= 0) { B.level[k] = Math.max(B.level[k], lv); B.close[k] = near; any = true; } }
    }
    B.mesh.visible = any && this.vis > .01;
  }
  private drawSwell(c: FrameCtx, sq: number) {
    const T = this.swells, it = T.it, q = c.q; while (T.head < it.length && (it[T.head].done ? c.time - it[T.head].at > .25 : q - it[T.head].e.q1 > .35 / sq)) T.head++;
    const p = it[T.head]; if (!p || p.e.q - q > this.ahead) return; const e = p.e; if (this.fillOf !== p) { this.fillOf = p; this.fill = this.match = 0; }
    const live = q >= e.q ? 1 : 0, f = cl((q - e.q) / Math.max(.01, e.q1 - e.q)), tg = lerp(e.v0, e.v1, f), lf = cl(c.input.left.lift), dur = Math.max(.2, (e.q1 - e.q) * sq); const d = Math.abs(lf - tg);
    const mt = 1 - sm(.20, .36, d); this.match += (mt - this.match) * (1 - Math.exp(-c.dt * 14)); if (live && !p.done && q < e.q1) this.fill = cl(this.fill + mt * c.dt / dur * 1.12);
    const s = (e.q - q) * sq, win = cl(this.ahead * sq, .7, 1.5), near = s > 0 ? cl(s / win) : 0, up = e.up ? 1 : -1; if (!c.reducedMotion) this.flow += c.dt * lerp(1.1, 2.4, live); else this.flow += c.dt * .5;
    const a = cl((this.ahead - (e.q - q)) * sq / .3) * this.vis * (p.done ? 1 - cl((c.time - p.at) / .25) : 1 - sm(.05, .35, (q - e.q1) * sq));
    // dolum oranı süreye değil hedefin geçtiği yola göre
    this.marks.put(K.swell, SWELL.x, SWY, .205, .665, a * lerp(1, .8, near), e.up ? C.up : C.down, 1, tg, lf, up, e.v0, e.v1, f > .01 ? cl(this.fill / f) : this.match, this.match, 0, near, this.flow % 1000, live);
  }
  private drawHold(c: FrameCtx, sq: number) {
    const T = this.holds, it = T.it, q = c.q; while (T.head < it.length && (it[T.head].done ? c.time - it[T.head].at > .2 : q - it[T.head].e.q > .5 / sq)) T.head++;
    const p = it[T.head]; if (!p || p.e.q - q > this.ahead) { this.holdK = 0; return; } const e = p.e; if (this.heldOf !== p) { this.heldOf = p; this.heldFor = 0; this.holdK = 0; }
    const held = q >= e.q - .02 && !p.done; if (held) this.heldFor += c.dt; const near = 1 - cl((e.q - q) * sq / 1.4); this.holdK = cl(this.holdK + ((q >= e.q - .02 ? 1 : 0) - this.holdK) * (1 - Math.exp(-c.dt * 9)));
    const mx = Math.max(.5, e.max), mn = cl(e.min * .9 / mx), f = cl(this.heldFor / mx), rdy = held ? sm(mn - .03, mn + .02, f) : 0; const a = cl((this.ahead - (e.q - q)) * sq / .3) * this.vis * (p.done ? 1 - cl((c.time - p.at) / .2) : 1);
    const S = lerp(.20 + .03 * near, .42, this.holdK), y = lerp(HOLD.wait, HOLD.y, this.holdK); this.marks.put(K.hold, HOLD.x, y + S * .45, S * 1.45, S * 1.05, a * lerp(.6, 1, Math.max(near, this.holdK)), C.gold, 1, S, f, mn, rdy, held ? 1 : 0, 0, 0);
  }
  private drawCut(c: FrameCtx, sq: number) {
    const T = this.cuts, it = T.it, q = c.q; while (T.head < it.length && (it[T.head].done || q - it[T.head].e.q > .4 / sq)) T.head++;
    const p = it[T.head]; if (!p || p.e.q - q > this.ahead) return; const s = (p.e.q - q) * sq, late = Math.max(0, -s), win = cl(this.ahead * sq, .8, 1.8), near = s >= 0 ? 1 - cl(s / win) : 1; const a = cl((win - s) / .3) * this.vis * (1 - sm(.15, .4, late)); if (a <= 0) return;
    const R = Math.max(0, s) / win * .86; this.marks.put(K.cut, CUT.x, CUT.y, R + .16, R + .16, a, C.cut, 1, R, .0085 + .006 * near * near, near ** 3, c.input.source === 'fare' ? 13 : 12, c.reducedMotion ? 0 : c.time * .35);
  }

  // ---------- değerlendirme ----------
  private take<K2 extends ChartEvent['k']>(T: Track<K2>, q: number, t: number, cost: (e: Ev<K2>) => number): Ev<K2> | null {
    let b: Item<K2> | null = null, bc = 1e9; for (let i = Math.max(0, T.head - 4); i < T.it.length; i++) { const p = T.it[i]; if (p.e.q - q > Math.max(2.5, this.ahead)) break; if (p.done) continue; const k = cost(p.e); if (k < bc) { bc = k; b = p; } } if (!b) return null; b.done = true; b.at = t; return b.e;
  }
  onEvent(e: GameEvent, c: FrameCtx): void {
    if (!this.marks) return; if (e.k === 'phase') { if (e.phase === 'play') this.combo = 0; return; } if (e.k !== 'judge') return; const t = c.time, q = c.q; let x = e.x, y = e.y, dx = 0, dy = -1, R = .12, cc = C.gold;
    if (e.what === 'beat') { const b = this.take(this.beats, q, t, b => Math.abs(b.q - q) + 1.5 * Math.min(.6, Math.hypot(b.x - e.x, b.y - e.y))); if (b) { x = b.x; y = b.y; dx = b.dx; dy = b.dy; R = b.strong ? R_STRONG : R_WEAK; } }
    else if (e.what === 'cue') { const b = this.take(this.cues, q, t, b => Math.abs(b.q - q) + (e.zone && b.zone !== e.zone ? 1e6 : 0)); const z = e.zone ?? b?.zone; if (z && ZONES[z]) { x = ZONES[z].x; y = ZONES[z].y; cc = C.zone[z]; dy = -1; } R = .16; if (b) for (const s of b.sections?.length ? b.sections : ZONES[b.zone]?.sections ?? []) { const k = SECTIONS.indexOf(s); if (k >= 0) { this.beamFlash[k] = e.grade === 'parlak' ? 1.9 : e.grade === 'iyi' ? 1.4 : e.grade === 'daginik' ? .7 : .25; this.beams.close[k] = 1; } } }
    else if (e.what === 'swell') { const b = this.take(this.swells, q, t, b => Math.abs(b.q1 - q)); if (b) { x = SWELL.x; y = lerp(SWELL.y0, SWELL.y1, b.v1); cc = b.up ? C.up : C.down; dy = b.up ? 1 : -1; } R = .11; }
    else if (e.what === 'hold') { if (this.take(this.holds, q, t, b => Math.abs(b.q - q))) { x = HOLD.x; y = HOLD.y + .12; } R = .26; dy = -1; }
    else { if (this.take(this.cuts, q, t, b => Math.abs(b.q - q))) { x = CUT.x; y = CUT.y; } cc = C.cut; R = .2; dy = -1; }
    this.burst(e.grade, t, x, y, dx, dy, R, cc, c.quality === 'low' ? .5 : 1, c.reducedMotion, e.what === 'cue');
    const w = e.grade === 'parlak' ? 0 : e.grade === 'iyi' ? 1 : e.grade === 'kacti' ? 4 : e.what === 'swell' ? 5 : e.early ? 2 : 3; const f = this.texts[this.ti = (this.ti + 1) % TEXTS]; f.t = t; f.b = e.grade === 'parlak' || e.grade === 'iyi' ? .55 : .75; f.a = w; f.c = e.grade === 'parlak' ? C.gold : e.grade === 'iyi' ? C.ivory : e.grade === 'daginik' ? C.pale : C.miss;
    f.x = x; f.y = y + (dy > .3 ? 1 : -1) * (R + (e.what === 'cue' ? .24 : .15));
    for (const [i, T] of [25, 50, 100].entries()) if (this.combo < T && e.combo >= T && e.combo < T + 25) this.wave.fire(t, i); if (e.combo > 100 && Math.floor(e.combo / 100) > Math.floor(this.combo / 100)) this.wave.fire(t, 2); this.combo = e.combo;
  }
  private shock(t: number, x: number, y: number, r: number, dur: number, gain: number, c: THREE.Color) { const s = this.shocks[this.si = (this.si + 1) % SHOCKS]; s.t = t; s.x = x; s.y = y; s.a = r; s.b = dur; s.w = gain; s.c = c; }
  private burst(g: string, t: number, x: number, y: number, dx: number, dy: number, R: number, cc: THREE.Color, n: number, calm: boolean, cue: boolean) {
    const p = this.sparks, r = () => p.rnd(); if (calm) n *= .5; const TAU = Math.PI * 2;
    if (g === 'parlak') {
      this.shock(t, x, y, R * 2.7, .42, calm ? .6 : 1.3, cc); for (let i = 0, N = Math.round(20 * n); i < N; i++) { const a = (i + r()) / N * TAU, v = 1.1 + r() * 1.5; p.put(S.spark, t, x + Math.cos(a) * R * .8, y + Math.sin(a) * R * .8, Math.cos(a) * v + dx * .4, Math.sin(a) * v + dy * .4, 0, .32 + r() * .3, .0055 + r() * .003, 0, i % 3 ? cc : C.ivory, 1.9, 1.4); }
      for (let i = 0, N = Math.round(6 * n); i < N; i++) { const a = r() * TAU, v = .5 + r() * .7; p.put(S.gear, t, x + Math.cos(a) * R * .5, y + Math.sin(a) * R * .5, Math.cos(a) * v, Math.sin(a) * v + .45, .15, .6 + r() * .35, .012 + r() * .012, (r() - .5) * 16, cue && i % 2 ? cc : C.brass, 1.5, 3.4); }
      p.put(S.glint, t, x, y, 0, 0, 0, .22, R * 1.5, 1.2, cc, calm ? .7 : 1.6, 0);
    } else if (g === 'iyi') {
      this.shock(t, x, y, R * 1.9, .32, .55, cc); for (let i = 0, N = Math.round(7 * n); i < N; i++) { const a = (i + r() * .7) / N * TAU; p.put(S.glint, t, x + Math.cos(a) * R, y + Math.sin(a) * R, Math.cos(a) * .35, Math.sin(a) * .35, 0, .28 + r() * .22, .014 + r() * .012, 2, i % 2 ? cc : C.ivory, 1.3, 0); }
    } else if (g === 'daginik') {
      for (let i = 0, N = Math.round(7 * n); i < N; i++) { const a = r() * TAU; p.put(S.smoke, t, x + Math.cos(a) * R * .5, y + Math.sin(a) * R * .5, Math.cos(a) * .16 + dx * .12, Math.sin(a) * .14 + .16, 0, .6 + r() * .35, .035 + r() * .025, (r() - .5) * 2, C.smoke, .55, -.15); }
    } else {
      for (let i = 0, N = Math.round(12 * n); i < N; i++) { const a = (i + r() * .8) / N * TAU, v = .12 + r() * .4; p.put(S.shard, t, x + Math.cos(a) * R * .55, y + Math.sin(a) * R * .55, Math.cos(a) * v, Math.sin(a) * v + .12, .05, .6 + r() * .35, .013 + r() * .016, (r() - .5) * 13, cue ? cc : C.glass, .75, 4.2); }
      for (let i = 0; i < 2; i++) p.put(S.gear, t, x, y, (r() - .5) * .5, .25, 0, .8, .017, (r() - .5) * 9, C.brass, .9, 4.2);
    }
  }
  dispose(): void { this.root.removeFromParent(); this.marks?.dispose(); this.wire?.dispose(); this.sparks?.dispose(); this.beams?.dispose(); this.wave?.dispose(); this.atlas?.dispose(); }
}
