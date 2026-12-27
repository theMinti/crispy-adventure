// ZEMBEREK orkestra motoru: WebAudio örnekleyici + esnek tempolu ileri bakışlı zamanlayıcı. Özgün. Örnekler: VSCO-2 CE (CC0).
// Hem AudioContext hem OfflineAudioContext ile çalışır (offline'da pump() elle çağrılır; bkz. src/dev/audio.ts).
import { SECTIONS, type Art, type IOrchestra, type PieceData, type SectionId } from '../core/types';
import { kindKey, loadBanks, type Bank, type Kind, type Sample } from './bank'; import { hallImpulse, placeOf, rng } from './hall'; import { Curve, History, TempoMap } from './tempo';

interface SecCfg { bank: string; /** dB */ trim: number; wet: number; /** nota başına ses */ ens: number; /** salma zaman sabiti */ rel: number; }
const C = (bank: string, trim: number, wet: number, ens: number, rel: number): SecCfg => ({ bank, trim, wet, ens, rel });
const CFG: Record<SectionId, SecCfg> = {
  vln1: C('vln', 4.5, .30, 2, .075), vln2: C('vln', 0, .32, 2, .075), vla: C('vla', -2, .32, 1, .08), vc: C('vc', 0, .30, 1, .085), cb: C('cb', 0, .28, 2, .09),
  fl: C('fl', -1.5, .42, 1, .05), ob: C('ob', -3, .40, 1, .045), cl: C('cl', -3.5, .42, 1, .05), bn: C('bn', -4, .40, 1, .05),
  hn: C('hn', -3, .55, 1, .07), tp: C('tp', -1, .46, 1, .05), tb: C('tb', -1, .46, 1, .06), tu: C('tu', -1.5, .42, 1, .07), timp: C('timp', 3, .46, 1, .12), perc: C('perc', -4, .44, 1, .1), harp: C('harp', -1, .42, 1, .2),
};
const LOW = new Set<SectionId>(['vc', 'cb', 'bn', 'tb', 'tu', 'timp']), HIGH = new Set<SectionId>(['vln1', 'vln2', 'fl', 'ob', 'tp', 'perc']);
const PERC: Record<string, [string, number]> = { snare: ['snare', 0], snaredrum: ['snare', 0], bassdrum: ['bassdrum', 3], cymbal: ['cymbal', 1], cymbals: ['cymbal', 1], crash: ['cymbal', -2], clash: ['cymbal', -2], suscymbal: ['suscymbal', -2], susp: ['suscymbal', -2], triangle: ['triangle', -2], tambourine: ['tambourine', -4], tamb: ['tambourine', -4] };
const STRINGS = new Set(['vln', 'vla', 'vc', 'cb', 'svl']);
/** ölçülen algısal gecikmenin telafisi (sn): [uzun, kısa] — kalın çalgılar geç konuşur */
const EARLY: Partial<Record<SectionId, [number, number]>> = { vln1: [.016, 0], vln2: [.016, 0], vla: [.024, 0], vc: [.026, .01], cb: [.026, .022], cl: [.01, 0], hn: [.02, .01], tb: [.014, 0], tu: [.02, .008] };
const MAXV = 96, LOOK = .19, DSP = .011;                 // DSP: ana hattaki sabit gecikme (wow hattı 5 ms + sıkıştırıcı 6 ms)
const dB = (x: number) => 10 ** (x / 20), clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;
/** gürlük düzeyi 0..1 → dB */
const lev = (x: number) => -22 + 23 * clamp(x, 0, 1.12);

interface Voice { src: AudioBufferSourceNode; gain: GainNode; sec: SectionId; key: number; kind: Kind; t0: number; ts: number; qEnd: number; tEnd: number; tStop: number; rate: number; g: number; vis: number; ring: boolean; dead: boolean; }
interface Ev { t: number; q: number; s: SectionId; midi: number; vel: number; dur: number; art: Art; flub?: boolean; }
interface Part { sec: SectionId; cfg: SecCfg; bank: string; inst: string; trim: number; n: number[]; legato: Uint8Array; chord: Uint8Array; i: number; }
interface Bus { in: [GainNode, GainNode]; gain: GainNode; lp: BiquadFilterNode; }

export class Orchestra implements IOrchestra {
  readonly out: GainNode; readonly energy = { all: 0, low: 0, high: 0 }; private _playing = false; get playing() { return this._playing; }
  private offline: boolean; private bus = {} as Record<SectionId, Bus>; private exprD: GainNode; private exprW: GainNode; private tilt: BiquadFilterNode; private fade: GainNode; private springLP: BiquadFilterNode; private wowG: GainNode; private flutG: GainNode; private tickBuf: AudioBuffer; private tickBus: GainNode;
  private banks = new Map<string, Bank>(); private piece: PieceData | null = null; private parts: Part[] = []; private tempo = new Curve([[0, 100]]); private map = new TempoMap([[0, 100]]); private dyn = new Curve([[0, .6]]);
  private voices: Voice[] = []; private events: Ev[] = []; private cbs = new Set<(s: SectionId, midi: number, vel: number, durSec: number, art: Art) => void>();
  private hist = new History(); private q = 0; private tH = 0; private qStart = 0; private floorQ = 0; private pausedQ: number | null = null; private holdQ: number | null = null; private cutI = 0; private nextTick = 0;
  private scaleT = 1; private scale = 1; private player = 1; private playerCur = 1; private spring = 1; private springTempo = 1; private spin = 1; private sag = 0; private sagApplied = 0; private slop = 0; private slopT = 0; private trouble = 0; private flubs = new Set<(s: SectionId) => void>(); private exprLast = -1;
  private level = Object.fromEntries(SECTIONS.map(s => [s, 1])) as Record<SectionId, number>; private act = Object.fromEntries(SECTIONS.map(s => [s, 0])) as Record<SectionId, number>; private sum = { ...this.act }; private actT = 0;
  private rr = 0; private rnd = rng(20260); private timer: ReturnType<typeof setInterval> | 0 = 0; private lastPump = 0; private look = LOOK; private token = 0;
  private clk = 0; private clkP = -1; private lat = -1; private lastPos = -1e9;

  constructor(readonly ctx: BaseAudioContext) {
    this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; const c = ctx, G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
    const dry = this.exprD = G(), wetIn = this.exprW = G(), hall = c.createConvolver(); hall.normalize = false; hall.buffer = hallImpulse(c); const wet = G(.86); wetIn.connect(hall).connect(wet);
    // ana hat: gürlük eğimi → wow/flutter gecikmesi → zemberek süzgeci → sönüş → yumuşak limiter → çıkış
    const tilt = this.tilt = c.createBiquadFilter(); tilt.type = 'highshelf'; tilt.frequency.value = 2600; tilt.gain.value = 0; dry.connect(tilt); wet.connect(tilt);
    const wow = c.createDelay(.05); wow.delayTime.value = .005; const lfo = (f: number) => { const o = c.createOscillator(); o.frequency.value = f; const g = G(0); o.connect(g).connect(wow.delayTime); o.start(); return g; }; this.wowG = lfo(.73); this.flutG = lfo(6.1);
    const lp = this.springLP = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = .3; this.fade = G(1); const pre = G(.66);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 7; comp.attack.value = .004; comp.release.value = .22; const post = G(.92);
    const clip = c.createWaveShaper(), n = 2049, cur = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); cur[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); } clip.curve = cur; const half = G(.5);
    this.out = G(1); tilt.connect(wow).connect(lp).connect(this.fade).connect(pre).connect(comp).connect(post).connect(half).connect(clip).connect(this.out);
    this.tickBus = G(0); this.tickBus.connect(pre);
    for (const s of SECTIONS) {
      const p = placeOf(s), cfg = CFG[s], gain = G(1), f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .2; f.frequency.value = 20000; const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 5000; air.gain.value = -.45 * Math.max(0, p.dist - 3);   // uzaklık tizi yutar
      const mk = (k: 0 | 1) => { const g = G(dB(cfg.trim)), pan = c.createStereoPanner(); pan.pan.value = p.pan[k]; g.connect(pan).connect(gain); return g; }; const b: Bus = this.bus[s] = { in: [mk(0), mk(1)], gain, lp: f };
      const far = clamp((p.dist - 3) / 8, 0, 1), d = G(1 - .22 * far), w = G(cfg.wet); gain.connect(f).connect(air); air.connect(d).connect(dry); air.connect(w).connect(wetIn);
      // karşı duvardan tek erken yansıma
      const er = c.createDelay(.08), ep = c.createStereoPanner(), eg = G(.16 + .1 * far), el = c.createBiquadFilter(); er.delayTime.value = .014 + .013 * (1 - Math.abs(p.pan[0])) + .001 * p.dist; ep.pan.value = clamp(-p.pan[0] * 1.1, -1, 1); el.type = 'lowpass'; el.frequency.value = 3800; b.lp.connect(er).connect(el).connect(eg).connect(ep).connect(dry);
    }
    // mekanik tıkırtı
    const sr = c.sampleRate, tb = this.tickBuf = c.createBuffer(1, Math.floor(sr * .05), sr), x = tb.getChannelData(0), r = rng(7); for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] = (r() * 2 - 1) * Math.exp(-t * 900) * .7 + Math.sin(2 * Math.PI * 3120 * t) * Math.exp(-t * 260) * .35 + Math.sin(2 * Math.PI * 1870 * t) * Math.exp(-t * 190) * .25; }
    if (!this.offline) this.timer = setInterval(() => this.pump(), 25);
  }

  // ---------------------------------------------------------------- yükleme
  async load(piece: PieceData, onProgress?: (p: number) => void): Promise<void> {
    const tok = ++this.token; if (this._playing) this.stop(.1);
    const raw = (piece.parts ?? []).filter(p => CFG[p.section] && p.n?.length); const need = new Set<string>(), parts: Part[] = [];
    for (const p of raw) {
      const cfg = CFG[p.section], inst0 = (p.inst ?? '').toLowerCase().replace(/[^a-z]/g, ''), n = p.n, N = n.length / 5; let bank = cfg.bank, inst = '', trim = 0;
      if (/^picc/.test(inst0)) { bank = 'picc'; trim = -4; } else if (/^(glock|bells|campan)/.test(inst0)) { bank = 'glock'; trim = 2; } else if (inst0 === 'harp') bank = 'harp'; else if (p.section === 'perc') { const m = PERC[inst0] ?? ['snare', 0]; inst = m[0]; trim = m[1]; }
      const str = STRINGS.has(bank);
      for (let i = 0; i < N; i++) { const art = n[i * 5 + 4]; if (!str) { need.add(bank); continue; } need.add(bank + '-sus'); need.add(bank + '-stac'); if (art === 2) need.add(bank + '-pizz'); if (art === 3) need.add(bank + '-trem'); if (bank === 'vln' && n[i * 5 + 2] >= 89) { need.add('svl-sus'); need.add('svl-stac'); } }
      // legato bağı ve akor sırası
      const legato = new Uint8Array(N), chord = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const q = n[i * 5], m = n[i * 5 + 2]; for (let j = i - 1; j >= 0 && n[j * 5] > q - 1e-4; j--) chord[i]++;
        if (n[i * 5 + 4] === 0 && p.section !== 'timp' && p.section !== 'perc') for (let j = i - 1; j >= 0 && j > i - 6; j--) { const e = n[j * 5] + n[j * 5 + 1]; if (n[j * 5] < q - 1e-4 && n[j * 5 + 4] === 0 && e >= q - .004 && e < q + .12 && m !== n[j * 5 + 2] && Math.abs(m - n[j * 5 + 2]) <= 12) { legato[i] = 1; break; } }
      }
      parts.push({ sec: p.section, cfg, bank, inst, trim, n, legato, chord, i: 0 });
    }
    const banks = await loadBanks([...need], onProgress); if (tok !== this.token) return;
    this.banks = banks; this.parts = parts; this.piece = piece; const tp: [number, number][] = piece.tempos.length ? piece.tempos : [[0, 100]]; this.tempo = new Curve(tp); this.map = new TempoMap(tp); this.dyn = new Curve(piece.dyn.length ? piece.dyn : [[0, .6]]); this.pausedQ = null; this.holdQ = null; onProgress?.(1);
  }

  // ---------------------------------------------------------------- taşıma
  start(q: number, leadIn: number): void { if (!this.piece) return; this.pausedQ = null; this.holdQ = null; this.spin = 1; this.scale = this.scaleT; this.lastPos = -1e9; this.floorQ = -1e9; this.begin(q, Math.max(.1, leadIn)); }
  private begin(q: number, lead: number) {
    this.killAll(.03); this.events.length = 0; const now = this.ctx.currentTime; this.qStart = q; this.springTempo = this.springTarget(); const r = this.tempo.at(q) / 60 * this.scale * this.springTempo;
    // zincir gecikmesi kadar geriden: duyulan ilk ses tam `lead` sonra
    this.q = q - (lead - DSP) * r; this.tH = now; this.hist.clear(); this.hist.push(now, this.q); this.seek(q - 1e-6); this._playing = true; this.exprLast = -1; this.playerCur = this.player; this.setExpr(now, true); this.lastPump = now; this.fade.gain.cancelScheduledValues(now); this.fade.gain.setValueAtTime(1, now); this.nextTick = now;
    // ortadan başlarken süren notaları yakala
    if (q > 0) for (const p of this.parts) for (let i = 0; i < p.n.length / 5; i++) { const a = p.n[i * 5]; if (a >= q - 1e-6) break; if (a + p.n[i * 5 + 1] > q + .25 && p.n[i * 5 + 4] !== 2 && p.sec !== 'perc' && p.sec !== 'timp') this.note(p, i, now + lead, true); }
    this.pump();
  }
  /** işaretçileri q'dan SONRAKİ ilk notaya kur */
  private seek(q: number) { for (const p of this.parts) { let lo = 0, hi = p.n.length / 5; while (lo < hi) { const m = (lo + hi) >> 1; if (p.n[m * 5] <= q) lo = m + 1; else hi = m; } p.i = lo; } const c = this.piece?.cuts ?? []; this.cutI = 0; while (this.cutI < c.length && c[this.cutI] <= q) this.cutI++; }
  pause(): void { if (!this._playing) return; this.pausedQ = this.position(); this._playing = false; this.killAll(.035); this.events.length = 0; }
  resume(): void { if (this.pausedQ === null || !this.piece) return; const q = this.pausedQ, h = this.holdQ; this.pausedQ = null; const at = Math.max(q, 0); this.begin(at, .14); this.floorQ = q; this.lastPos = q; this.holdQ = h; }
  stop(fade = .35): void { if (this._playing) this.lastPos = this.position(); this._playing = false; this.pausedQ = null; this.holdQ = null; this.killAll(Math.max(.02, fade / 3.5)); this.events.length = 0; }
  private killAll(tau: number) { const now = this.ctx.currentTime; for (const v of this.voices) this.damp(v, now, tau); }
  private damp(v: Voice, t: number, tau: number) { if (v.dead) return; v.dead = true; if (v.ts > t) { v.src.stop(t); v.tStop = t; return; } v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, tau); v.tEnd = Math.min(v.tEnd, t); v.tStop = Math.min(v.tStop, t + tau * 6); v.src.stop(v.tStop); }

  // ---------------------------------------------------------------- saat
  private heard(): number {
    const c = this.ctx.currentTime; if (this.offline) return c - DSP; const a = this.ctx as AudioContext, p = performance.now() / 1000; const L = clamp((a.outputLatency || 0) + (a.baseLatency || 0), 0, .3); this.lat = this.lat < 0 ? L : this.lat + (L - this.lat) * .02;
    if (this.clkP < 0 || a.state !== 'running') { this.clk = c; this.clkP = p; } else { const dp = Math.max(0, p - this.clkP); this.clkP = p; const err = c - (this.clk + dp); if (Math.abs(err) > .08) this.clk = Math.max(c, this.clk); else this.clk += dp * (1 + clamp(err * 4, -.12, .12)); }
    return this.clk - this.lat - DSP;
  }
  position(): number { if (this.pausedQ !== null) return this.pausedQ; if (!this._playing) return this.lastPos < -1e8 ? 0 : this.lastPos; const t = this.heard(); let q = this.hist.qAt(t); if (t < this.hist.firstT) q -= (this.hist.firstT - t) * this.tempo.at(this.qStart) / 60 * this.scale; this.lastPos = Math.max(this.lastPos, this.floorQ, q); return this.lastPos; }
  private secs(a: number, b: number): number { const s = this.qStart; let t = 0; if (a < s) { const e = Math.min(b, s); t += (e - a) * 60 / this.tempo.at(s); a = e; } return t + (b > a ? this.map.sec(b) - this.map.sec(a) : 0); }
  timeAt(q: number): number {
    const p = this.offline ? 0 : performance.now() / 1000; if (!this._playing) return p + (this.pausedQ !== null ? this.secs(this.pausedQ, Math.max(q, this.pausedQ)) / this.scaleT : 1e6);
    const h = this.heard(), H = this.hist; const t = q <= H.lastQ ? H.tAt(q) : H.lastT + this.secs(H.lastQ, q) / Math.max(.05, this.scaleT * this.springTempo * this.spin); return p + t - h;
  }

  // ---------------------------------------------------------------- oyuncu etkileri
  setTempoScale(s: number): void { this.scaleT = clamp(Number.isFinite(s) ? s : 1, .5, 1.6); }
  setDynamics(v: number): void { this.player = clamp(Number.isFinite(v) ? v : 1, 0, 1.5); }
  setSection(s: SectionId, v: number, ramp = .15): void { const b = this.bus[s]; if (!b) return; v = clamp(v, 0, 1.3); this.level[s] = v; const t = this.ctx.currentTime, tau = Math.max(.01, ramp / 3); b.gain.gain.setTargetAtTime(v ** 1.25, t, tau); b.lp.frequency.setTargetAtTime(v >= .95 ? 20000 : 1500 + 9000 * v * v, t, tau); }
  setSpring(v: number): void { this.spring = clamp(Number.isFinite(v) ? v : 1, 0, 1); }
  setSlop(v: number): void { this.slop = clamp(v, 0, 1); this.slopT = this.ctx.currentTime; }
  setTrouble(v: number): void { this.trouble = clamp(v, 0, 1); }
  /** bölümün o anki kayması (sn): kimi koşar, kimi geride kalır, yavaşça yer değiştirir */
  private drift(s: SectionId, t: number) { const i = SECTIONS.indexOf(s), T = this.trouble; return T < .12 ? 0 : (T - .12) * 1.13 * (.02 + .08 * Math.sin(t * (.31 + .07 * (i % 5)) + i * 2.4)); }
  onFlub(cb: (s: SectionId) => void): () => void { this.flubs.add(cb); return () => this.flubs.delete(cb); }
  blurt(sections: readonly SectionId[], how: 'erken' | 'catlak' | 'uzat'): SectionId | null {
    if (!this._playing) return null; const now = this.ctx.currentTime, on = now + .05, r = this.rnd; let p: Part | undefined; for (const s of sections) { const c = this.parts.filter(x => x.sec === s && x.sec !== 'perc'); if (c.length) { p = c[Math.floor(r() * c.length)]; break; } } if (!p) return null;
    const N = p.n.length / 5, at = clamp(p.i - (how === 'uzat' ? 1 : 0), 0, N - 1), base = p.n[at * 5 + 2], hit = p.sec === 'timp', str = STRINGS.has(p.bank), loud = how === 'erken' ? .85 : how === 'uzat' ? .62 : .5, dur = how === 'erken' ? .34 : how === 'catlak' ? .42 : 1.15; const D = this.dyn.at(Math.max(0, this.q)), g = dB(clamp(lev(loud) - lev(D), -6, 13) + p.trim + (how === 'erken' ? 5 : 3));
    // yanlış giriş yarım ton komşu iki sesle: hata olduğu tartışmasız duyulsun
    const pitches = how === 'erken' && !hit ? [base + 1, base - 5] : [base]; let done = false;
    for (const midi of pitches) {
      let kind: Kind = hit ? 'stac' : p.bank === 'harp' || p.bank === 'glock' ? 'pizz' : 'sus'; const bank = this.banks.get(str ? p.bank + '-' + kind : p.bank); if (!bank?.kinds.has(kindKey(kind, p.inst))) continue; const s = this.pick(bank, kind, p.inst, midi, loud, false); if (!s) continue; const k = this.voices.length;
      this.spawn({ s, bank, sec: p.sec, busK: 0, rate: s.n !== undefined ? 2 ** ((midi - s.n) / 12) : 1, on, g: g * s.g, leg: false, chase: false, x: loud, midi, kind, qEnd: this.q, dur, art: 0, key: midi }); const v = this.voices[this.voices.length - 1]; if (!v || this.voices.length <= k && v.t0 !== on) continue; done = true; const R = v.src.playbackRate, b = R.value;
      if (how === 'catlak') { R.setValueAtTime(b * .9, v.ts); R.linearRampToValueAtTime(b * .985, on + .16); R.setValueAtTime(b * 1.06, on + .2); R.linearRampToValueAtTime(b, on + .3); } else if (how === 'uzat') { R.setValueAtTime(b, on + dur - .35); R.linearRampToValueAtTime(b * .9, on + dur + .12); }
      if (v.src.loop) this.end(v, on + dur);
    }
    return done ? p.sec : null;
  }
  private slopNow() { return this.slop * Math.exp(-(this.ctx.currentTime - this.slopT) / .9); }
  setVolume(v: number): void { this.out.gain.setTargetAtTime(clamp(v, 0, 1.5), this.ctx.currentTime, .03); }
  private lack() { return clamp(1 - this.spring / .35, 0, 1); }
  private springTarget() { return 1 - .13 * this.lack() ** 1.3; }
  hold(q: number): void {
    if (!this._playing) { this.holdQ = q; return; } const now = this.ctx.currentTime; if (this.holdQ !== null && Math.abs(this.holdQ - q) < 1e-6) return;
    if (this.hist.lastQ > q) { const t = Math.max(this.hist.tAt(q), now + .002); this.rollback(t); this.q = t > now + .003 ? q : this.q; this.holdQ = this.q; } else this.holdQ = q;
  }
  release(): void {
    if (this.holdQ === null) return; const reached = this._playing && this.q >= this.holdQ - 1e-6; this.holdQ = null; if (!reached) return; const now = this.ctx.currentTime, t = now + .012;
    // şef keser: tutulan akor hemen susar, müzik nefes alıp kaldığı yerden yürür
    for (const v of this.voices) if (!v.dead && (v.ring || v.qEnd > this.q + 1e-6)) this.damp(v, t, v.ring ? .22 : .08); this.hist.cut(t); this.tH = Math.max(t, Math.min(this.tH, t)); this.setExpr(t, true); this.pump();
  }
  /** ufku t'ye geri al: henüz çalmamış notaları iptal et */
  private rollback(t: number) {
    this.hist.cut(t); this.tH = this.hist.lastT; this.q = this.hist.lastQ; const q = this.q + 1e-6;
    for (const v of this.voices) if (v.t0 > t + .0008) this.damp(v, this.ctx.currentTime, .008); else if (!v.dead && v.tEnd > t && v.tEnd < 1e9 && v.src.loop) { v.gain.gain.cancelScheduledValues(t); v.src.stop(1e9); v.tEnd = v.tStop = 1e9; }
    let k = 0; for (const e of this.events) if (e.t <= t + .0008) this.events[k++] = e; this.events.length = k; this.seek(q); this.setExpr(t, true);
  }

  // ---------------------------------------------------------------- zamanlayıcı
  private setExpr(t: number, hard = false) {
    const D = this.dyn.at(Math.max(this.q, 0)), p = this.playerCur, x = lev(D) + (p <= .001 ? -60 : clamp(26 * Math.log10(p), -26, 5)), v = dB(x); if (hard) for (const g of [this.exprD.gain, this.exprW.gain, this.tilt.gain]) g.cancelScheduledValues(t);
    const sh = clamp(-9 + 10 * D * Math.min(1.25, .25 + .75 * p), -10, 1.5);
    if (hard) { this.exprD.gain.setValueAtTime(v, t); this.exprW.gain.setValueAtTime(v, t); this.tilt.gain.setValueAtTime(sh, t); }
    else if (Math.abs(v - this.exprLast) > 1e-4 * (1 + v)) { this.exprD.gain.linearRampToValueAtTime(v, t); this.exprW.gain.linearRampToValueAtTime(v, t); this.tilt.gain.linearRampToValueAtTime(sh, t); } else return; this.exprLast = v;
  }
  /** Ufku ileri taşı ve sesleri zamanla. Gerçek bağlamda 25 ms'de bir ve her karede; offline'da suspend() anlarında çağrılır. */
  pump(): void {
    const now = this.ctx.currentTime; let k = 0; for (const v of this.voices) if (v.tStop > now - .35) this.voices[k++] = v; else { v.gain.disconnect(); } this.voices.length = k;
    if (!this._playing) return; if (!this.offline && (this.ctx as AudioContext).state !== 'running') return;
    // ana iş parçacığı takılıyorsa ufku uzat
    const gap = now - this.lastPump; this.lastPump = now; this.look = clamp(Math.max(this.look * .995, LOOK, gap * 1.4 + .09), LOOK, .42); const end = now + this.look; if (this.tH < now - .25) this.skipTo(now);
    let steps = 0;
    while (this.tH < end - 1e-9 && this._playing) {
      const dt = Math.min(.01, end - this.tH); this.scale += (this.scaleT - this.scale) * (1 - Math.exp(-dt / .085)); this.playerCur += (this.player - this.playerCur) * (1 - Math.exp(-dt / .06)); this.springTempo += (this.springTarget() - this.springTempo) * (1 - Math.exp(-dt / .3));
      this.spin = clamp(this.spin + (this.spring <= .004 ? -dt / 3 : dt / .8), 0, 1); const rate = this.tempo.at(Math.max(this.q, this.qStart)) / 60 * this.scale * this.springTempo * this.spin ** .8; let q = this.q + rate * dt; if (this.holdQ !== null && q >= this.holdQ) q = Math.max(this.q, this.holdQ);
      this.q = q; this.tH += dt; this.hist.push(this.tH, q); if (++steps % 2 === 0) this.setExpr(this.tH); this.schedule();
      if (this.spin <= 0) { this.lastPos = this.q; this._playing = false; this.killAll(.12); return; }
    }
    this.mechanics(now); if (this.piece && this.q > this.piece.length + 14) { this.lastPos = this.q; this._playing = false; }
  }
  /** uzun donma (sekme arkada kaldı): kaçan kısmı sessizce atla, zamanı koru */
  private skipTo(now: number) { const d = now - this.tH; this.q = Math.min(this.holdQ ?? 1e9, this.q + d * this.tempo.at(this.q) / 60 * this.scale); this.tH = now; this.hist.push(now, this.q); for (const v of this.voices) if (v.qEnd < this.q) this.damp(v, now, .05); this.seek(this.q); this.setExpr(now, true); }
  private schedule() {
    const q = this.q + 1e-7; for (const p of this.parts) { const n = p.n; while (p.i * 5 < n.length && n[p.i * 5] <= q) { this.note(p, p.i, this.hist.tAt(n[p.i * 5]), false); p.i++; } }
    for (const v of this.voices) if (!v.dead && !v.ring && v.tEnd > 1e8 && v.qEnd <= q) this.end(v, Math.max(v.t0 + .03, this.hist.tAt(v.qEnd)));
    const c = this.piece!.cuts; while (this.cutI < c.length && c[this.cutI] <= q) { const t = this.hist.tAt(c[this.cutI++]); for (const v of this.voices) if (v.ring && !v.dead && v.t0 < t - .02 && v.kind !== 'stac' || v.ring && v.sec === 'timp' && v.t0 < t - .3) this.damp(v, t, .13); }
  }
  private end(v: Voice, t: number) { const tau = CFG[v.sec].rel; v.tEnd = t; v.gain.gain.setTargetAtTime(0, t, tau); v.tStop = Math.min(v.tStop, t + tau * 6.5); v.src.stop(v.tStop); }

  // ---------------------------------------------------------------- nota → ses
  private pick(bank: Bank | undefined, kind: Kind, inst: string, midi: number, x: number, alt: boolean): Sample | null {
    if (!bank) return null; const L = bank.kinds.get(kindKey(kind, inst)); if (!L?.length) return null; let l = L.length === 1 ? 0 : L.length === 2 ? +(x > .5) : x > .74 ? 2 : x > .44 ? 1 : 0; const cost = (n: number) => { const d = midi - n; return d > 0 ? d * 1.15 : -d; };
    const best = (G: { n: number; rr: Sample[] }[]) => { let a = 0; for (let i = 1; i < G.length; i++) if (cost(G[i].n) < cost(G[a].n)) a = i; return a; };
    let i = best(L[l]); if (cost(L[l][i].n) > 5) for (let k = 0; k < L.length; k++) { const j = best(L[k]); if (cost(L[k][j].n) < cost(L[l][i].n) - 2) { l = k; i = j; } }
    const G = L[l]; if (alt && G.length > 1) { const a = i > 0 ? cost(G[i - 1].n) : 99, b = i < G.length - 1 ? cost(G[i + 1].n) : 99; const j = a < b ? i - 1 : i + 1; if (Math.min(a, b) < 6.5) i = j; } const g = G[i]; return g.rr[(this.rr++) % g.rr.length];
  }
  private note(p: Part, i: number, t: number, chase: boolean) {
    const n = p.n, o = i * 5, q0 = n[o], dq = n[o + 1], midi = n[o + 2], vel = n[o + 3], art = n[o + 4] as Art, r = this.rnd, cfg = p.cfg; const D = this.dyn.at(q0), L = clamp((vel - 22) / 90, .04, 1.12), pl = this.playerCur, live = this.level[p.sec]; const spd = this.tempo.at(q0) / 60 * this.scale, dur = dq / Math.max(.1, spd);
    const x = clamp(L * (pl > 1 ? 1 + (pl - 1) * .7 : .35 + .65 * pl) * (.65 + .35 * Math.min(1, live)), .02, 1.15); const perc = p.sec === 'perc' || p.sec === 'timp'; const leg = !chase && p.legato[i] === 1; const str = STRINGS.has(p.bank);
    let kind: Kind = art === 3 ? 'trem' : art === 2 ? 'pizz' : perc ? 'stac' : art === 1 && dur < .55 ? 'stac' : !leg && !chase && dur < (str ? .17 : .15) ? 'stac' : 'sus'; if (p.bank === 'harp' || p.bank === 'glock') kind = 'pizz';
    let name = p.bank; if (name === 'vln' && midi >= 89 && kind !== 'pizz' && kind !== 'trem') name = 'svl'; const bk = (k: Kind) => this.banks.get(str ? name + '-' + k : name); let bank = bk(kind); if (!bank?.kinds.has(kindKey(kind, p.inst))) for (const k of ['sus', 'stac', 'pizz', 'trem'] as Kind[]) { const b = bk(k); if (b?.kinds.has(kindKey(k, p.inst))) { bank = b; kind = k; break; } }
    if (!bank) return; if (!chase) { let k = this.events.length; const e: Ev = { t, q: q0, s: p.sec, midi, vel, dur, art }; this.events.push(e); while (k > 0 && this.events[k - 1].t > t) { this.events[k] = this.events[k - 1]; k--; } this.events[k] = e; }
    // birlik bozulunca bir masa komşu perdeye basar
    let off = 0; if (!perc && !chase && this.trouble > .3 && dur > .12 && r() < (this.trouble - .3) * (p.sec === 'vln1' ? .1 : .2)) { off = r() < .5 ? 1 : -1; const ev = this.events.find(e => e.s === p.sec && e.q === q0 && e.midi === midi); if (ev) ev.flub = true; }
    const sl = this.slopNow(), jit = (ms: number) => (r() + r() - 1) * ms / 1000; const rel = clamp(lev(L) - lev(D), -9, 7), gBase = dB(rel + p.trim + (kind === 'pizz' ? 1.5 : kind === 'trem' ? -4 : kind === 'stac' && !perc ? 1 : 0)); const ens = perc || art === 2 && p.sec !== 'vln1' ? 1 : cfg.ens; const secJ = sl * jit(130) + this.drift(p.sec, t), secC = sl * (r() - .5) * 70;
    // aynı davula/tele yeniden vuruş: eskileri hafifçe söndür
    if (kind === 'stac' && perc || kind === 'pizz') { let c = 0; for (let k = this.voices.length - 1; k >= 0; k--) { const v = this.voices[k]; if (v.sec === p.sec && v.ring && !v.dead && v.key === (p.inst ? p.inst.length : midi) && ++c > (perc ? 2 : 1)) this.damp(v, Math.max(this.ctx.currentTime, t), .12); } }
    for (let e = 0; e < ens; e++) {
      const mi = midi + (e === 0 ? off : 0), s = this.pick(bank, kind, p.inst, mi, clamp(x + (r() - .5) * .03, 0, 1.2), e === 1 || p.sec === 'vln2' && e === 0 && kind !== 'pizz'); if (!s) continue; const pitched = s.n !== undefined;
      const cents = (pitched ? (r() - .5) * (perc ? 4 : 7) + (ens > 1 ? (e ? 5.5 : -4.5) : 0) : (r() - .5) * 24) + secC; const rate = (pitched ? 2 ** ((mi - s.n!) / 12) : 1) * 2 ** (cents / 1200); const on = t + (chase ? 0 : jit(perc ? 3 : 7) + (e ? .004 : 0) + secJ);
      const g = gBase * s.g * (ens > 1 ? .72 : 1) * (1 + (r() - .5) * .08); this.spawn({ s, bank, sec: p.sec, busK: (ens > 1 ? e : (p.chord[i] & 1)) as 0 | 1, rate, on, g, leg, chase, x, midi, kind, qEnd: q0 + dq, dur, art, key: p.inst ? p.inst.length : midi });
    }
  }
  private spawn(o: { s: Sample; bank: Bank; sec: SectionId; busK: 0 | 1; rate: number; on: number; g: number; leg: boolean; chase: boolean; x: number; midi: number; kind: Kind; qEnd: number; dur: number; art: Art; key: number }) {
    const { s, rate, on, kind } = o, c = this.ctx, now = c.currentTime; if (this.voices.length >= MAXV - 2) this.steal(now, o.g); const loop = s.ls !== undefined, src = c.createBufferSource(), gain = c.createGain(), eff = rate * 2 ** (this.sag / 1200); src.buffer = o.bank.buf; src.playbackRate.value = eff; const base = o.bank.off + s.t; let off = 0, ts = on - s.a / eff - (kind === 'pizz' ? 0 : EARLY[o.sec]?.[loop ? 0 : 1] ?? 0), fin = 0;
    if (loop && (o.leg || o.chase)) { off = o.chase ? Math.max(0, s.ls! - s.t) : s.a + .012; ts = on - .018; fin = o.chase ? .12 : .045; }                  // bağlı nota: atağı atla, çapraz geç
    if (ts < now + .002) { off += (now + .002 - ts) * eff; ts = now + .002; fin = Math.max(fin, .006); } if (!loop && off >= s.d - .02) return;
    let node: AudioNode = src; const hi = s.l > 0 || o.bank.kinds.get(kindKey(kind, s.i))!.length === 1, b = hi ? clamp((o.x - .45) / .5, 0, 1) : clamp(o.x / .5, 0, 1); let fc = (hi ? 4600 : 2300) * 2 ** (b * 2.1); fc = Math.max(fc, 440 * 2 ** ((o.midi - 69) / 12) * 3); if (fc < 13500 && o.sec !== 'perc') { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .1; f.frequency.value = fc; src.connect(f); node = f; }
    const G = gain.gain, acc = o.art === 4 && loop, g = o.g * (acc ? 1.22 : 1); if (fin) { G.setValueAtTime(0, ts); G.linearRampToValueAtTime(g, ts + fin); } else G.setValueAtTime(g, ts); if (acc) G.setTargetAtTime(o.g * .88, Math.max(ts + fin, on + .05), .11);
    node.connect(gain).connect(this.bus[o.sec].in[o.busK]); const ring = !loop && (kind === 'pizz' || o.sec === 'timp' || o.sec === 'perc'); const v: Voice = { src, gain, sec: o.sec, key: o.key, kind, t0: on, ts, qEnd: o.qEnd, tEnd: 1e9, tStop: 1e9, rate, g, vis: (.2 + .8 * Math.min(1, o.x)) * (CFG[o.sec].ens > 1 ? .5 : .8), ring, dead: false };
    if (loop) { src.loop = true; src.loopStart = o.bank.off + s.ls!; src.loopEnd = o.bank.off + s.le!; src.start(ts, base + off); }
    else { src.start(ts, base + off, s.d - off); v.tStop = ts + (s.d - off) / eff; v.tEnd = v.tStop; if (!ring) { const e = on + Math.max(o.dur * 1.25, .13); if (e < v.tStop - .03) { G.setTargetAtTime(0, e, .07); v.tEnd = e; v.tStop = Math.min(v.tStop, e + .45); src.stop(v.tStop); } } }
    this.voices.push(v);
  }
  private steal(now: number, g: number) { let w = -1, m = 1e9; this.voices.forEach((v, i) => { if (v.dead) return; const s = v.g * (v.tEnd < now ? .15 : 1) * (v.sec === 'vln1' ? 1.6 : 1) * (v.src.loop ? 1.3 : .4 + Math.exp(-Math.max(0, now - v.t0) * 3)); if (v.t0 < now - .05 && s < m) { m = s; w = i; } }); if (w >= 0 && m < g * 3) { const v = this.voices[w]; this.damp(v, now, .012); this.voices.splice(w, 1); } }

  /** perde çökmesi, wow/flutter, tıkırtı, sönüş */
  private mechanics(now: number) {
    const d = this.lack(), sl = this.slopNow(), sp = 1 - this.spin; this.sag = -85 * d ** 1.4 - 2100 * sp ** 1.4; if (Math.abs(this.sag - this.sagApplied) > 1.5) { this.sagApplied = this.sag; const k = 2 ** (this.sag / 1200); for (const v of this.voices) if (!v.dead) { v.src.playbackRate.cancelScheduledValues(now); v.src.playbackRate.setTargetAtTime(v.rate * k, now, .05); } }
    this.wowG.gain.setTargetAtTime(.0036 * d + .0012 * sl, now, .1); this.flutG.gain.setTargetAtTime(.00022 * d + .00016 * sl, now, .1); this.springLP.frequency.setTargetAtTime(d < .02 && sp <= 0 ? 20000 : 1200 + 9500 * (1 - d) ** 1.2 * (1 - sp), now, .12); if (sp > 0) this.fade.gain.setTargetAtTime((1 - sp) ** .7, now, .05); else this.fade.gain.setTargetAtTime(1, now, .05);
    this.tickBus.gain.setTargetAtTime(.075 * d, now, .1); if (d > .02) { if (this.nextTick < now) this.nextTick = now + .02; while (this.nextTick < now + this.look && this.spin > .06) { const s = this.ctx.createBufferSource(); s.buffer = this.tickBuf; s.playbackRate.value = .9 + this.rnd() * .2; s.connect(this.tickBus); s.start(this.nextTick); this.nextTick += .135 / Math.max(.15, this.spin * this.springTempo) * (.94 + this.rnd() * .12); } }
  }

  // ---------------------------------------------------------------- görsel
  activity(s: SectionId): number { return this.act[s] ?? 0; }
  onNote(cb: (s: SectionId, midi: number, vel: number, durSec: number, art: Art) => void): () => void { this.cbs.add(cb); return () => this.cbs.delete(cb); }
  update(): void {
    this.pump(); const h = this.heard(); let k = 0; while (k < this.events.length && this.events[k].t <= h) { const e = this.events[k++]; for (const cb of this.cbs) cb(e.s, e.midi, e.vel, e.dur, e.art); if (e.flub) for (const cb of this.flubs) cb(e.s); } if (k) this.events.splice(0, k);
    const dt = clamp(h - this.actT, 0, .2); this.actT = h; for (const s of SECTIONS) this.sum[s] = 0;
    for (const v of this.voices) { if (h < v.t0) continue; let a = v.vis; if (!v.src.loop) a *= Math.exp(-(h - v.t0) / (v.ring ? .32 : .2)); if (h > v.tEnd) a *= Math.exp(-(h - v.tEnd) / .09); this.sum[v.sec] += a; }
    let all = 0, lo = 0, hi = 0; for (const s of SECTIONS) { const T = 1 - Math.exp(-1.15 * this.sum[s] * (this.level[s] ?? 1)); this.act[s] += (T - this.act[s]) * (1 - Math.exp(-dt / (T > this.act[s] ? .025 : .11))); const a = this.act[s] ** 1.5; all += a; if (LOW.has(s)) lo += a; if (HIGH.has(s)) hi += a; }
    this.energy.all = 1 - Math.exp(-all * .28); this.energy.low = 1 - Math.exp(-lo * .55); this.energy.high = 1 - Math.exp(-hi * .5);
  }
  /** deneme/ölçüm için */
  get stats() { return { voices: this.voices.length, look: this.look, sag: this.sag, spin: this.spin, holdQ: this.holdQ }; }
  dispose() { if (this.timer) clearInterval(this.timer); this.killAll(.02); this.out.disconnect(); this._playing = false; }
}
