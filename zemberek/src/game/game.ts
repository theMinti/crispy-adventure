// Oyunun kalbi: evreler, puan, zemberek dengesi, orkestraya geri besleme.
import * as THREE from 'three';
import { SECTIONS, type ChartEvent, type Difficulty, type FrameCtx, type GameEvent, type Gesture, type Grade, type HandState, type Phase, type PieceData, type PieceId, type RenderModule, type SectionId, type ZoneId } from '../core/types';
import type { HudState, PieceCard, Result } from '../core/ui';
import { ZONES, ZONE_IDS, ZONE_OF, batonPath } from '../core/layout';
import { updateU } from '../render/shared/stage';
import type { Orchestra } from '../audio/orchestra'; import type { Sfx } from '../audio/sfx'; import type { UI } from '../ui'; import type { Input } from '../input'; import type { Cues } from '../render/cues'; import type { Scenery } from '../render/scenery'; import type { Audience } from '../render/audience';
import { buildChart, buildLesson, TimeMap, type BeatEvent } from './chart'; import { Reactions } from './reaction';
import { Judge, type Verdict } from './judge'; import { Director } from './camera'; import { PROGRAM } from './catalog';

export type Mode = 'konser' | 'serbest' | 'ders';
const rec = <K extends string>(k: readonly K[], v: number) => Object.fromEntries(k.map(x => [x, v])) as Record<K, number>;
const now = () => performance.now() / 1000; const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const TIERS = [[50, 4], [25, 3], [10, 2]] as const; const mult = (c: number) => TIERS.find(t => c >= t[0])?.[1] ?? 1;
const BASE: Record<ChartEvent['k'], number> = { beat: 100, cue: 250, swell: 300, hold: 250, cut: 300 }; const GRADE: Record<Grade, number> = { parlak: 1, iyi: 0.65, daginik: 0.3, kacti: 0 };
const SPRING: Record<ChartEvent['k'], [number, number, number, number]> = { beat: [0.012, 0.007, -0.004, -0.028], cue: [0.03, 0.02, 0.005, -0.05], swell: [0.04, 0.025, 0, -0.035], hold: [0.03, 0.02, 0.01, -0.02], cut: [0.03, 0.02, 0.01, -0.03] };
const GI: Record<Grade, number> = { parlak: 0, iyi: 1, daginik: 2, kacti: 3 };

export interface Parts { orch: Orchestra; sfx: Sfx; ui: UI; input: Input; cues: Cues; scenery: Scenery; audience: Audience; musicians: { setParts(p: PieceData['parts'] | null): void }; modules: RenderModule[]; camera: THREE.PerspectiveCamera; }

export class Game {
  ctx: FrameCtx; dir = new Director(); paused = false; bot = false; nofail = false;
  private piece: PieceData | null = null; private map!: TimeMap; private chart: ChartEvent[] = []; private beats: BeatEvent[] = []; private judge: Judge | null = null; private mode: Mode = 'konser'; private diff: Difficulty = 0; private cache = new Map<PieceId, PieceData>();
  private score = 0; private raw = 0; private maxRaw = 1; private combo = 0; private maxCombo = 0; private counts: Record<Grade, number> = rec(['parlak', 'iyi', 'daginik', 'kacti'] as const, 0); private stat = { t: 0, tn: 0, cue: 0, cueN: 0, nu: 0, nuN: 0, bias: 0, biasN: 0 }; private bias = 0;
  private level = rec(SECTIONS, 1); private dullUntil = rec(SECTIONS, 0); private slop = 0; private lift = 0; private rawLift = 0; private windA = 0; private lastAng = 0; private windTick = 0; private windIdle = 0; private started = false; private endAt = 0; private markI = -1; private steps: ReturnType<typeof buildLesson>['steps'] = []; private stepI = 0; private token = 0; private countIn = -1; private prevStars: Record<string, { s: [number, number, number]; b: [number, number, number] }> = {}; private roses = 0; private brokenQ = 0; private lastIctus = 0; private freeScale = 1; private hintUntil = 0; private botCues = new Set<ChartEvent>(); private hud: HudState = { spring: 0.6, score: 0, combo: 0, mult: 1, progress: 0, mark: '', bpm: 0, targetBpm: 0, dyn: 0, lift: 0, mode: 'konser' };
  private react: Reactions; private pathHead = -1; private onEnd: Result | null = null;
  constructor(private p: Parts) {
    const hand = (): HandState => ({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
    this.ctx = { time: 0, dt: 0, phase: 'menu', phaseTime: 0, piece: null, q: 0, beat: 0, bpm: 90, energy: { all: 0, low: 0, high: 0 }, activity: rec(SECTIONS, 0) as Record<SectionId, number>, level: rec(SECTIONS, 1) as Record<SectionId, number>, attention: rec(ZONE_IDS, 0) as Record<ZoneId, number>, spring: 0.7, dyn: 0.4, combo: 0, trouble: 0, input: { source: 'fare', right: hand(), left: { ...hand(), lift: 0, fist: false } }, camera: p.camera, quality: 'high', reducedMotion: false };
    try { this.prevStars = JSON.parse(localStorage.getItem('zemberek.en-iyi') ?? '{}'); } catch { /* boş */ }
    this.react = new Reactions({ orch: p.orch, emit: e => this.emit(e), say: (z, x) => p.ui.zoneHint(z, x), hint: x => { p.ui.hint(x); this.hintUntil = this.ctx.time + 6; }, time: () => this.ctx.time, level: (s, v, ramp, until) => { this.level[s] = v; this.dullUntil[s] = until; p.orch.setSection(s, v, ramp); } });
    p.orch.onFlub(s => { if (this.ctx.phase === 'play') this.react.flub(s); }); p.input.onGesture(g => this.gesture(g)); p.orch.onNote((section, midi, vel, dur, art) => this.emit({ k: 'note', section, midi, vel, dur, art }));
  }
  // ---- veri ----
  cards(): PieceCard[] { return PROGRAM.map(x => { const r = this.prevStars[x.id]; const pd = this.cache.get(x.id); return { ...x, seconds: pd ? Math.round(new TimeMap(pd).sec(pd.length)) : SECONDS[x.id] ?? 150, stars: r?.s ?? [0, 0, 0], best: r?.b ?? [0, 0, 0] }; }); }
  async data(id: PieceId): Promise<PieceData> { let d = this.cache.get(id); if (!d) { const r = await fetch(`${import.meta.env.BASE_URL}pieces/${id}.json`); if (!r.ok) throw new Error(`Partisyon yüklenemedi: ${id}`); d = await r.json() as PieceData; this.cache.set(id, d); } return d; }
  private emit(e: GameEvent) { for (const m of this.p.modules) m.onEvent?.(e, this.ctx); }
  private setPhase(ph: Phase) { this.ctx.phase = ph; this.ctx.phaseTime = 0; this.emit({ k: 'phase', phase: ph, piece: this.piece?.id ?? null }); }
  // ---- akış ----
  menu() { this.token++; this.p.orch.stop(0.6); this.judge = null; this.piece = this.ctx.piece = null; this.paused = false; this.started = false; this.p.cues.clear(); this.p.ui.hud(false); this.p.ui.hint(null); this.p.audience.applaud(0); this.p.audience.setMood(0.6); this.p.sfx.loop('applause', false); this.p.sfx.loop('ticking', false); this.p.sfx.loop('tuning', false); this.p.sfx.loop('hall-tone', true, 0.5); this.ctx.spring = 0.7; this.resetLevels(); this.setPhase('menu'); }
  toTitle() { this.menu(); this.p.scenery.setPiece(null); this.dir.go('hall', 3); this.p.ui.title(); }
  toProgram(sel?: PieceId) { this.menu(); this.dir.go('poster', 2.4); this.p.ui.program(this.cards(), sel); }
  preview(id: PieceId | null) { this.p.scenery.setPiece(id); }
  private resetLevels() { for (const s of SECTIONS) { this.level[s] = 1; this.ctx.level[s] = 1; this.dullUntil[s] = 0; } }
  async start(id: PieceId, d: Difficulty, mode: Mode) {
    this.menu(); const tk = ++this.token; const card = this.cards().find(c => c.id === id)!; const { ui, orch, scenery, sfx } = this.p; this.mode = mode; this.diff = d; ui.loading(card, 0); scenery.setPiece(id); this.dir.go('tune', 2.6);
    const pd = await this.data(id); if (tk !== this.token) return; await orch.load(pd, x => { if (tk === this.token) ui.loading(card, x); }); if (tk !== this.token) return;
    this.piece = this.ctx.piece = pd; this.p.musicians.setParts(pd.parts); this.map = new TimeMap(pd); this.steps = []; this.stepI = 0;
    if (mode === 'ders') { const L = buildLesson(pd, this.map); this.chart = L.chart; this.steps = L.steps; this.endAt = L.endQ; } else { this.chart = mode === 'serbest' ? [] : buildChart(pd, d, this.map); this.endAt = pd.length; }
    this.beats = (mode === 'serbest' ? buildChart(pd, 1, this.map) : this.chart).filter((e): e is BeatEvent => e.k === 'beat');
    this.score = this.raw = this.combo = this.maxCombo = 0; this.counts = { parlak: 0, iyi: 0, daginik: 0, kacti: 0 }; this.stat = { t: 0, tn: 0, cue: 0, cueN: 0, nu: 0, nuN: 0, bias: 0, biasN: 0 }; this.bias = 0; this.slop = 0; this.maxRaw = this.chart.reduce((a, e) => a + BASE[e.k], 0) || 1; this.markI = -1; this.started = false; this.windA = 0; this.windIdle = 0; this.windTick = 0; this.countIn = -1e9; this.botCues.clear(); this.onEnd = null; this.freeScale = 1; this.lastIctus = 0; this.resetLevels(); this.react.reset(d); this.hintUntil = 0;
    this.ctx.spring = 0.12; this.ctx.combo = 0; this.ctx.q = pd.meters[0][0] - 4; ui.setMarks(pd.marks.filter(m => m.q < this.endAt).map(m => ({ p: m.q / this.endAt, name: m.name }))); this.hud.mark = ''; ui.hud(true); this.setPhase('tune'); sfx.loop('tuning', true, 0.7); ui.banner(card.title, card.composer, 3.2);
  }
  private wind() { this.p.sfx.loop('tuning', false); this.dir.go('podium', 1.8); this.setPhase('wind'); this.p.ui.banner('Zembereği kur', this.ctx.input.source === 'fare' ? 'Fareyi daire çizerek çevir' : 'Sağ elinle daireler çiz', 3); }
  private play() {
    const pd = this.piece!; const { orch, ui, cues, sfx } = this.p; const [q0, n, bl] = this.map.meter(0); sfx.play('wind-full'); this.ctx.spring = 0.62; orch.setSpring(1); orch.setTempoScale(this.mode === 'ders' ? 0.82 : 1); orch.setDynamics(1); orch.setSlop(0); for (const s of SECTIONS) orch.setSection(s, 1, 0.01); this.setPhase('play'); ui.banner(''); ui.hint(null); this.botT = now();
    const bs = 60 * bl / this.map.qpm(0) / (this.mode === 'ders' ? 0.82 : 1); let bars = 1; while (bars * n * bs < 2.4) bars++; const lead = Math.max(2.6, bars * n * bs + 0.35);
    this.judge = new Judge(this.chart, orch, v => this.verdict(v), this.diff, on => { this.dir.punch(on ? 1 : 0.5); }); if (this.ctx.input.source !== 'fare') { this.judge.scale *= 1.2; this.judge.radius *= 1.2; } this.judge.latency = this.p.ui.settings.latency / 1000;
    cues.setChart(this.chart, Math.max(2 * this.map.qpm(0), 1.6 * Math.max(...this.piece!.tempos.map(t => t[1]))) / 60); orch.start(0, lead); this.started = true; this.countIn = q0 - bars * n * bl; this.pathHead = -1; if (this.mode === 'serbest') ui.hint('Serbest kürsü: tempo senin kolunda. Bölümlere tuşlarla ağırlık ver, boşlukla büyüt.', ['A', 'S', 'D', 'F']); this.lastIctus = 0;
    void pd;
  }
  pause() { if (this.paused || (this.ctx.phase !== 'play' && this.ctx.phase !== 'wind' && this.ctx.phase !== 'tune')) return; this.paused = true; this.p.orch.pause(); this.p.sfx.loop('tuning', false); this.p.ui.pause(true); }
  resume() { if (!this.paused) return; this.paused = false; this.p.ui.pause(false); if (this.started) this.p.orch.resume(); this.pathHead = -1; }
  restart() { const id = this.piece?.id ?? this.onEnd?.piece.id; if (id) void this.start(id, this.diff, this.mode); }
  next() { const i = PROGRAM.findIndex(x => x.id === (this.onEnd?.piece.id ?? this.piece?.id)); void this.start(PROGRAM[(i + 1) % PROGRAM.length].id, this.diff, this.mode === 'ders' ? 'konser' : this.mode); }
  // ---- girdi ----
  private gesture(g: Gesture) {
    if (g.k === 'pause') { if (this.paused) this.resume(); else this.pause(); return; } if (this.paused || this.bot && this.ctx.phase === 'play') return; this.act(g);
  }
  private act(g: Gesture) {
    if (this.ctx.phase !== 'play' || !this.judge) return; const { orch, sfx } = this.p, c = this.ctx.input;
    if (this.mode === 'serbest') { if (g.k === 'cue') { for (const s of ZONES[g.zone].sections) { this.level[s] = 1.3; this.dullUntil[s] = this.ctx.time + 5; orch.setSection(s, 1.3, 0.15); } sfx.play('cue-ok', { gain: 0.5 }); this.emit({ k: 'judge', what: 'cue', grade: 'parlak', x: ZONES[g.zone].x, y: ZONES[g.zone].y, zone: g.zone, combo: 0, early: false }); } else if (g.k === 'ictus') this.ictus(g.t); return; }
    const r = this.judge.gesture(g); if (r === 'ok') return;
    if (g.k === 'cut') { this.react.falseCut(); return; } if (g.k !== 'cue' || this.react.late(g.zone)) return;
    if (r === 'wrong') { sfx.play('cue-miss', { gain: 0.5 }); this.addSpring(-0.012); this.react.falseCue(g.zone); return; }
    // işaretlenmemiş ama partisyonda gerçekten olan (ya da az önce verilmiş) giriş hata sayılmaz; kamerada boşa kalkan el de
    const q = orch.position(), w = 0.7 * this.map.qpm(Math.max(0, q)) / 60; if (c.source !== 'kamera' && !this.piece!.entries.some(e => ZONE_OF[e.section] === g.zone && Math.abs(e.q - q) < w) && !this.chart.some(e => e.k === 'cue' && e.zone === g.zone && Math.abs(e.q - q) < w)) this.react.falseCue(g.zone);
  }
  /** serbest kürsü: vuruş aralığından tempo, vuruş anından faz */
  private ictus(t: number) {
    const { orch } = this.p; const q = orch.position(); const b = this.beatNear(q); if (!b) return; const next = this.beats[this.beats.indexOf(b) + 1] ?? b; const dq = Math.max(0.25, next.q - b.q); const nominal = 60 * dq / this.map.qpm(q); const d = t - this.lastIctus; this.lastIctus = t;
    if (d > 0.22 && d < 2.6) { let r = nominal / d; while (r > 1.7) r /= 2; while (r < 0.42) r *= 2; const late = (t - orch.timeAt(b.q)) / nominal; const phase = Math.abs(late) < 0.5 ? late : 0; if (Math.abs(r / this.freeScale - 1) > 0.32) this.react.erratic(); else this.react.steady(); this.freeScale += (clamp(r * (1 - phase * 0.35), 0.5, 1.6) - this.freeScale) * 0.45; orch.setTempoScale(this.freeScale); }
  }
  /** orkestra şefin aceleciliğine ya da ağırlığına uyar */
  private get follow() { return clamp(1 - this.bias * 0.7, 0.9, 1.1); }
  private beatNear(q: number): BeatEvent | null { let r: BeatEvent | null = null, bd = 1e9; for (const b of this.beats) { const d = Math.abs(b.q - q); if (d < bd) { bd = d; r = b; } else if (b.q > q) break; } return r; }
  private addSpring(v: number) { if (this.mode !== 'konser' || this.nofail) { if (v > 0) this.ctx.spring = Math.min(1, this.ctx.spring + v); return; } const k = v < 0 ? [0.55, 1, 1.3][this.diff] : [1.2, 1, 0.9][this.diff]; this.ctx.spring = clamp(this.ctx.spring + v * k, 0, 1); }
  private verdict(v: Verdict) {
    const { e, grade, dt } = v; const { orch, sfx, ui } = this.p; const miss = grade === 'kacti'; this.counts[grade]++;
    if (miss) { if (this.combo >= 10 && e.k !== 'beat') this.dir.punch(1); this.combo = 0; } else if (grade !== 'daginik') this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); this.ctx.combo = this.combo;
    const g = GRADE[grade] * BASE[e.k]; this.raw += g; this.score += Math.round(g * mult(this.combo)); this.addSpring(SPRING[e.k][GI[grade]]);
    let x = 0, y = 0, zone: ZoneId | undefined;
    if (e.k === 'beat') { x = e.x; y = e.y; this.react.beat(grade); this.stat.t += GRADE[grade]; this.stat.tn++; if (!miss) { this.stat.bias += dt; this.stat.biasN++; this.bias += (dt - this.bias) * 0.22; } this.slop = clamp(this.slop + (miss ? 0.3 : grade === 'daginik' ? 0.18 : -0.22), 0, 1); orch.setSlop(this.slop); if (this.mode === 'konser') orch.setTempoScale(this.follow); if (e.strong && !miss) this.dir.punch(0.6); sfx.play(miss ? 'beat-kacti' : grade === 'parlak' ? 'beat-parlak' : 'beat-iyi', { pan: e.x * 0.4, gain: miss ? 0.8 : e.strong ? 0.9 : 0.65 }); }
    else if (e.k === 'cue') { zone = e.zone; x = ZONES[zone].x; y = ZONES[zone].y; this.stat.cueN++; this.stat.cue += GRADE[grade]; for (const s of e.sections) if (!miss) { this.level[s] = grade === 'parlak' ? 1.18 : 1; this.dullUntil[s] = this.ctx.time + 4; orch.setSection(s, this.level[s], 0.08); } if (miss) this.react.cueMissed(zone, e.sections); else this.react.cueGiven(zone); sfx.play(miss ? 'cue-miss' : 'cue-ok', { pan: x * 0.5 }); }
    else if (e.k === 'swell') { this.stat.nuN++; this.stat.nu += GRADE[grade]; x = -0.9; y = 0.2; if (miss) this.emit({ k: 'react', how: 'sasir', sections: SECTIONS }); if (!miss && grade !== 'daginik') sfx.play('swell-ok'); }
    else { y = 0.1; if (miss && e.k === 'cut') this.react.cutMissed(); if (!miss) { sfx.play('cut-ok'); this.dir.punch(1.4); } }
    this.emit({ k: 'judge', what: e.k, grade, x, y, zone, combo: this.combo, early: dt < 0 });
  }
  private botT = 0;
  private botPath(q: number, o: HandState) {
    const B = this.beats; let i = 0; while (i < B.length && B[i].q <= q) i++; const b = B[Math.min(i, B.length - 1)], a = B[i - 1]; if (!b) return;
    if (!a) { const p = batonPath(b.of, b.i - Math.min(1, b.q - q)); o.x = p[0]; o.y = p[1]; return; } const w = clamp((q - a.q) / Math.max(1e-3, b.q - a.q), 0, 1), p = batonPath(a.of, a.i + w), r = batonPath(b.of, b.i - 1 + w); o.x = p[0] + (r[0] - p[0]) * w; o.y = p[1] + (r[1] - p[1]) * w;
  }
  // ---- kare ----
  private hands(dt: number) {
    const f = this.p.input.frame, c = this.ctx.input; c.source = f.source; Object.assign(c.right, f.right); const L = c.left; L.active = f.left.active; L.x = f.left.x; L.y = f.left.y; L.vx = f.left.vx; L.vy = f.left.vy; L.fist = f.left.fist;
    let raw = f.left.lift; const sw = this.judge?.swell?.e; const se = sw && sw.k === 'swell' ? sw : null;
    if (this.bot && this.ctx.phase === 'play') { const q = this.ctx.q, T = now(), rate = this.ctx.bpm / 60 * this.map.meter(Math.max(0, q))[2]; const n = clamp(Math.ceil((T - this.botT) * 90), 1, 90), t0 = Math.max(this.botT, T - 1);
      for (let j = 1; j <= n; j++) { const tj = t0 + (T - t0) * j / n; this.botPath(q - (this.judge?.hold ? 0 : (T - tj) * rate), c.right); if (this.nofail) this.judge?.sample(tj, c.right.x, c.right.y); } this.botT = T; c.right.active = true; raw = se ? se.v0 + (se.v1 - se.v0) * (q - se.q) / (se.q1 - se.q) : 0.2;
      for (const e of this.chart) if ((e.k === 'cue' || e.k === 'cut') && !this.botCues.has(e) && this.p.orch.timeAt(e.q) <= now()) { this.botCues.add(e); if (this.nofail) this.act(e.k === 'cue' ? { k: 'cue', t: now(), zone: e.zone } : { k: 'cut', t: now() }); }
      if (this.judge?.hold && this.judge.hold.e.k === 'hold' && now() - this.judge.holdSince > this.judge.hold.e.min + 0.05) this.act({ k: 'cut', t: now() });
    } else if (f.source === 'fare') { // boşluk ikili bir tuş: şerit varken el hedefi izler
      const up = raw > this.rawLift + 1e-4 || raw > 0.985; this.rawLift = raw;
      if (se) { const u = (this.ctx.q - se.q) / (se.q1 - se.q), tg = se.v0 + (se.v1 - se.v0) * u; raw = up === se.up ? this.lift + clamp(tg - this.lift, -2.4 * dt, 2.4 * dt) : clamp(this.lift + (up ? 1 : -1) * dt * 0.8, 0, 1); }
    }
    this.lift += clamp(raw - this.lift, -4 * dt, 4 * dt); L.lift = this.lift;
    if (!this.bot && this.judge && this.ctx.phase === 'play') { const P = this.p.input.path; const N = P.t.length; if (this.pathHead < 0) this.pathHead = P.head; while (this.pathHead !== P.head) { const i = this.pathHead; this.judge.sample(P.t[i], P.x[i], P.y[i]); this.pathHead = (i + 1) % N; } }
  }
  private windStep(dt: number) {
    const r = this.ctx.input.right; let amt = 0; if (this.bot) amt = dt * 0.8; else if (r.active) { const a = Math.atan2(r.y, r.x); let d = a - this.lastAng; d = Math.atan2(Math.sin(d), Math.cos(d)); this.lastAng = a; if (Math.hypot(r.x, r.y) > 0.08 && Math.abs(d) < 1.6) amt = Math.abs(d) / (Math.PI * 2 * 3); }
    this.windIdle += dt; if (this.windIdle > 7) amt += dt * 0.35; amt = Math.min(amt, 0.05); if (amt > 0) { this.windA = Math.min(1, this.windA + amt); this.ctx.spring = 0.12 + this.windA * 0.5; this.emit({ k: 'wind', amount: amt }); this.windTick += amt; if (this.windTick > 0.045) { this.windTick = 0; this.p.sfx.play('wind-click', { rate: 0.8 + this.windA * 0.7 }); } }
    if (this.windA >= 1 && this.ctx.phaseTime > 1.2) this.play();
  }
  private finish(broken: boolean) {
    const { orch, sfx, ui, audience, cues } = this.p; const pd = this.piece!; cues.clear(); this.brokenQ = this.ctx.q; const ratio = this.raw / this.maxRaw; let stars = broken ? 0 : [0.3, 0.5, 0.66, 0.8, 0.9].filter(x => ratio >= x).length; const s = this.stat, card = this.cards().find(c => c.id === pd.id)!; const timing = s.tn ? s.t / s.tn : 0, cue = s.cueN ? s.cue / s.cueN : 1, nu = s.nuN ? s.nu / s.nuN : 1, bias = s.biasN ? s.bias / s.biasN * 1000 : 0; let best = false;
    if (this.mode === 'konser' && !broken && !this.bot) { const r = this.prevStars[pd.id] ??= { s: [0, 0, 0], b: [0, 0, 0] }; best = this.score > r.b[this.diff]; r.b[this.diff] = Math.max(r.b[this.diff], this.score); r.s[this.diff] = Math.max(r.s[this.diff], stars); try { localStorage.setItem('zemberek.en-iyi', JSON.stringify(this.prevStars)); } catch { /* özel pencere */ } }
    this.onEnd = { piece: { ...card, stars: this.prevStars[pd.id]?.s ?? card.stars }, difficulty: this.diff, score: this.score, best, stars, counts: { ...this.counts }, maxCombo: this.maxCombo, timing, cues: cue, nuance: nu, bias, broken, brokenAt: broken ? clamp(this.brokenQ / this.endAt, 0, 1) : undefined, comment: critic(broken, stars, timing, cue, nu, bias) };
    this.judge = null; this.started = false; ui.hint(null); ui.hud(false);
    if (broken) { this.setPhase('broken'); this.dir.go('broken', 0.8); orch.setSpring(0); orch.stop(3.2); sfx.play('spring-break'); sfx.play('unwind', { delay: 0.25 }); sfx.play('gasp', { delay: 0.9 }); sfx.play('murmur', { delay: 1.8 }); audience.setMood(0.1); }
    else { this.setPhase('bow'); this.dir.go('audience', 2.6); const lv = this.mode !== 'konser' ? 2 : stars >= 4 ? 3 : stars >= 2 ? 2 : 1; audience.setMood(lv / 3); audience.applaud(lv as 1 | 2 | 3); sfx.play(lv === 3 ? 'ovation' : lv === 2 ? 'applause' : 'applause-small', { delay: 0.5 }); sfx.loop('applause', true, 0.25 + lv * 0.2); this.roses = lv === 3 ? 14 : lv === 2 ? 5 : 0; }
  }
  update(dt: number, w: number, h: number) {
    const c = this.ctx, { orch, ui, audience } = this.p; this.p.input.enabled = !this.paused && (c.phase === 'play' || c.phase === 'wind' || c.phase === 'tune'); this.p.input.update(dt); if (this.paused) { ui.update(dt); this.dir.update(c, w, h); return false; }
    c.dt = dt; c.time += dt; c.phaseTime += dt; if (c.phase === 'play') this.react.update(); const tr = c.phase === 'play' ? this.react.trouble : 0; c.trouble = (c.trouble ?? 0) + (tr - (c.trouble ?? 0)) * Math.min(1, dt * 3); if (this.hintUntil && c.time > this.hintUntil) { this.hintUntil = 0; ui.hint(null); } c.reducedMotion = ui.settings.reducedMotion; c.quality = ui.settings.quality; orch.update();
    if (c.phase === 'play' && this.started) c.q = orch.position(); else if (c.phase === 'play' || c.phase === 'bow') c.q += dt; this.hands(dt); const t = now();
    if (this.piece) { const m = this.map.meter(Math.max(0, c.q)); const sc = this.mode === 'serbest' ? this.freeScale : this.mode === 'ders' ? 0.82 : this.follow; c.beat = this.map.beat(c.q); c.bpm = this.map.qpm(Math.max(0, c.q)) / m[2] * sc; this.hud.targetBpm = this.map.qpm(Math.max(0, c.q)) / m[2]; } else { c.beat += dt * 72 / 60; c.bpm = 72; }
    if (c.phase === 'tune' && c.phaseTime > (this.bot ? 0.6 : 3.4)) this.wind(); else if (c.phase === 'wind') this.windStep(dt);
    if (c.phase === 'play' && this.judge) {
      this.judge.delay = this.p.input.latency; this.judge.update(t, c.q, this.lift, dt); const pd = this.piece!;
      // sayım
      const m = this.map.meter(0); if (c.q < m[0] - 0.02 && this.countIn < m[0] - 0.02 && c.q >= this.countIn) { this.p.sfx.play('baton-tap', { gain: 0.9 }); this.countIn += m[2] * (this.hud.targetBpm > 190 ? 2 : 1); }
      for (let i = this.markI + 1; i < pd.marks.length && pd.marks[i].q <= c.q + 0.05; i++) { this.markI = i; this.hud.mark = pd.marks[i].name; this.emit({ k: 'mark', name: pd.marks[i].name, index: i }); if (i > 0 && this.mode !== 'ders') ui.banner(pd.marks[i].name, undefined, 1.8); }
      while (this.stepI < this.steps.length && this.steps[this.stepI].q <= c.q) { const s = this.steps[this.stepI++]; ui.hint(c.input.source === 'dokunma' && s.touch || c.input.source === 'kamera' && s.cam || s.text, c.input.source === 'fare' ? s.keys : undefined); }
      // dikkat: yaklaşan girişler
      for (const z of ZONE_IDS) { let a = 0; for (const it of this.judge.items) { if (it.done || it.e.k !== 'cue' || it.e.zone !== z) continue; const d = orch.timeAt(it.e.q) - t; if (d > 2) break; a = Math.max(a, clamp(1 - d / 1.8, 0, 1)); } c.attention[z] += (a - c.attention[z]) * Math.min(1, dt * 7); }
      const dy = curve(pd.dyn, c.q); let play = 1; const sw = this.judge.swell?.e; if (this.mode === 'serbest') { const amp = Math.hypot(c.input.right.vx, c.input.right.vy); this.hud.dyn += (clamp(amp / 5, 0, 1) - this.hud.dyn) * dt * 1.5; play = 0.55 + this.hud.dyn * 0.5 + this.lift * 0.4; if (t - this.lastIctus > 2.4 && this.lastIctus && !this.bot) { this.freeScale += (0.5 - this.freeScale) * dt; orch.setTempoScale(this.freeScale); } } else if (sw && sw.k === 'swell') { const u = clamp((c.q - sw.q) / (sw.q1 - sw.q), 0, 1); play = 1 + clamp(this.lift - (sw.v0 + (sw.v1 - sw.v0) * u), -0.5, 0.5) * 0.95; }
      orch.setDynamics(play); c.dyn += (clamp(dy * play, 0, 1) - c.dyn) * Math.min(1, dt * 4);
      orch.setSpring(this.mode === 'konser' ? clamp(c.spring * 1.25, 0.02, 1) : 1);
      for (const s of SECTIONS) if (this.dullUntil[s] && c.time > this.dullUntil[s]) { this.dullUntil[s] = 0; this.level[s] = 1; orch.setSection(s, 1, 1.5); }
      if (this.mode === 'konser' && c.spring <= 0.001) this.finish(true); else if (c.q >= this.endAt + 0.2 || c.q >= pd.length && !orch.playing) { if (this.mode === 'ders') { orch.stop(0.25); ui.banner('Kürsü senin', 'Programdan bir eser seç', 3); } this.finish(false); }
    }
    if (c.phase !== 'play') for (const z of ZONE_IDS) c.attention[z] *= Math.exp(-dt * 3);
    if (c.phase === 'bow' && this.roses > 0 && c.phaseTime > 2 + (14 - this.roses) * 0.35) { this.roses--; this.emit({ k: 'rose' }); if (this.roses % 3 === 0) this.p.sfx.play('rose', { pan: Math.random() - 0.5 }); }
    if (this.onEnd && (c.phase === 'bow' && c.phaseTime > (this.bot ? 7 : 5.2) || c.phase === 'broken' && c.phaseTime > 4.2)) { const r = this.onEnd; if (ui.screen !== 'results') { ui.results(r); if (c.phase === 'bow') this.p.sfx.loop('applause', true, 0.12); this.setPhaseQuiet(); } }
    for (const s of SECTIONS) { c.activity[s] = orch.activity(s); c.level[s] += (Math.min(1, this.level[s]) - c.level[s]) * Math.min(1, dt * 5); } const e = orch.energy; c.energy.all = e.all; c.energy.low = e.low; c.energy.high = e.high;
    if (c.phase === 'play' || c.phase === 'wind' || c.phase === 'tune') { const H = this.hud; H.spring = c.spring; H.score = this.score; H.combo = this.combo; H.mult = mult(this.combo); H.progress = c.phase === 'play' ? clamp(c.q / this.endAt, 0, 1) : 0; H.bpm = c.bpm; if (this.mode !== 'serbest') H.dyn = c.dyn; H.lift = this.lift; H.mode = this.mode; ui.hudUpdate(H); }
    this.dir.update(c, w, h); updateU(c); for (const m of this.p.modules) m.update(c); ui.update(dt); void audience; return true;
  }
  private setPhaseQuiet() { this.ctx.phaseTime = 100; }
  dismissResults() { this.onEnd = null; }
  get state() { return { phase: this.ctx.phase, q: this.ctx.q, score: this.score, combo: this.combo, spring: this.ctx.spring, counts: this.counts, stat: this.stat, bias: this.bias, chart: this.chart.length, mode: this.mode, screen: this.p.ui.screen }; }
}
export const SECONDS: Partial<Record<PieceId, number>> = { mozart: 113, nese: 181, yedi: 185, carmen: 123, dvorak: 183, grieg: 131, bes: 135 };
function curve(a: [number, number][], q: number): number { let i = a.length - 1; while (i > 0 && a[i][0] > q) i--; const n = a[i + 1]; return n && n[0] > a[i][0] ? a[i][1] + (n[1] - a[i][1]) * clamp((q - a[i][0]) / (n[0] - a[i][0]), 0, 1) : a[i]?.[1] ?? 0.5; }
function critic(broken: boolean, stars: number, t: number, c: number, n: number, bias: number): string {
  if (broken) return t < 0.4 ? 'Orkestra bageti göremedi. Acele etme: boncuğa değil, halkaya bak.' : 'İyi gidiyordun; art arda kaçan girişler zembereği boşalttı.';
  if (stars === 5) return 'Oyuncakçı gözlüğünü çıkardı, sildi, yeniden taktı. Kusursuza yakın.';
  const worst = Math.min(t, c, n); if (worst > 0.8) return 'Dengeli ve kendinden emin bir yönetim. Salon ayağa kalkmak için küçük bir bahane arıyordu.';
  if (worst === t) return bias > 25 ? 'Vuruşların hep bir nefes geç; orkestra da seninle birlikte ağırlaştı.' : bias < -25 ? 'Sabırsız bir baget: vuruşlar müziğin önünde koşuyor.' : 'Kolun kararsız. Büyük ve düzenli hareketler orkestraya güven verir.';
  if (worst === c) return 'Vuruş sağlam, ama bölümler çağrılmayı bekledi. Girişlerde başını kaldır.';
  return 'Notalar yerinde, nefes eksik. Sol elin müziği büyütüp küçültmeli.';
}
void ZONE_OF;
