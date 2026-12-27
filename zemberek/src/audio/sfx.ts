// ZEMBEREK efekt sesleri. Hepsi açılışta sentezlenir (dosya yok); ana iş parçacığını dilim dilim kullanır.
// Bağlantı: `sfx.out` kendiliğinden hoparlöre BAĞLANMAZ; oyun `sfx.out.connect(ctx.destination)` (ya da ana kanala) yapar.
import type { ISfx, SfxName } from '../core/types';
import { Biquad, Noise, Rng, St, level, smooth } from './sfx/dsp';
import * as M from './sfx/mech';
import * as C from './sfx/crowd';
import { tuningBody, tuningPolish, tuningShot } from './sfx/tuning';

type LoopName = 'hall-tone' | 'tuning' | 'applause' | 'ticking';
type Key = SfxName | `loop:${LoopName}`;
interface Def { /** hedef gürlük LUFS (kısa ses: 400 ms pencere) */ lufs: number; /** yankı gönderimi 0..1 */ wet: number; gen: (g: Rng, sr: number, v: number) => St | Generator<void, St>; n?: number; /** tepe sınırı (varsayılan .8) */ ceil?: number; /** çalarken perde / konum saçılması */ jit?: number; pj?: number; /** örnekleme hızı bölücü (tizi olmayan uzun sesler) */ div?: number; }
let body: St | null = null;
// Sıra = üretim sırası: arayüz sesleri ilk milisaniyelerde hazır olur.
const DEFS: Record<Key, Def> = {
  'ui-hover': { lufs: -46, wet: .1, gen: M.uiHover, n: 3, jit: .03 }, 'ui-click': { lufs: -35, wet: .15, gen: M.uiClick, n: 2, jit: .02 }, 'ui-open': { lufs: -34, wet: .2, gen: M.uiOpen, jit: .02 }, 'ui-back': { lufs: -35, wet: .18, gen: M.uiBack, jit: .02 },
  'wind-click': { lufs: -31, ceil: .4, wet: .16, gen: M.windClick, n: 4, jit: .012 }, 'wind-full': { lufs: -25, ceil: .55, wet: .25, gen: M.windFull }, 'baton-tap': { lufs: -30, ceil: .5, wet: .4, gen: M.batonTap, n: 3, jit: .015 },
  'beat-parlak': { lufs: -39, wet: .08, gen: M.beatParlak, n: 4, jit: .03, pj: .1 }, 'beat-iyi': { lufs: -40, wet: .08, gen: M.beatIyi, n: 4, jit: .03, pj: .1 }, 'beat-kacti': { lufs: -37, wet: .06, gen: M.beatKacti, n: 3, jit: .04 },
  'cue-ok': { lufs: -36, wet: .15, gen: M.cueOk, n: 3, jit: .03 }, 'cue-miss': { lufs: -35, wet: .1, gen: M.cueMiss, n: 2, jit: .04 }, 'cut-ok': { lufs: -33, wet: .25, gen: M.cutOk, n: 2, jit: .02 }, 'swell-ok': { lufs: -37, wet: .15, gen: M.swellOk, n: 2, jit: .03 },
  'unwind': { lufs: -25, wet: .2, gen: M.unwind, jit: .02 }, 'spring-break': { lufs: -20, wet: .3, gen: M.springBreak }, 'star': { lufs: -26, wet: .4, gen: M.star }, 'rose': { lufs: -33, wet: .3, gen: M.rose, n: 3, jit: .05, pj: .5 },
  'loop:ticking': { lufs: -38, wet: .12, gen: M.ticking }, 'loop:hall-tone': { lufs: -52, wet: 0, gen: M.hallTone, div: 4 }, 'curtain': { lufs: -26, wet: .3, gen: M.curtain }, 'cough': { lufs: -33, wet: .55, gen: C.cough, n: 3, jit: .05, pj: .3 }, 'gasp': { lufs: -26, wet: .4, gen: C.gasp },
  'applause-small': { lufs: -22, wet: .4, ceil: .4, gen: C.applauseSmall }, 'applause': { lufs: -15, wet: .3, gen: C.applause }, 'loop:applause': { lufs: -16, wet: .3, gen: C.applauseLoop }, 'ovation': { lufs: -14.3, wet: .3, gen: C.ovation }, 'murmur': { lufs: -34, wet: .4, gen: C.murmur, div: 2 },
  'loop:tuning': { lufs: -24.5, wet: .4, div: 2, gen: function* (g, sr) { body = yield* tuningBody(g, sr); const c = new St(sr, body.dur, true); c.l.set(body.l); c.r.set(body.r); return tuningPolish(c); } },
  'tuning': { lufs: -24, wet: .4, div: 2, gen: function* (g, sr) { body ??= yield* tuningBody(g, sr); const o = yield* tuningShot(g, sr, body); body = null; return tuningPolish(o); } },
};
export const SFX_KEYS = Object.keys(DEFS) as Key[];
const FADE: Record<LoopName, [number, number]> = { 'hall-tone': [1.5, 1.5], tuning: [1.2, 1.6], applause: [.7, 2.2], ticking: [.3, .4] };

/** Küçük tiyatro: ~1.1 sn, ahşap ve kadifeden ötürü tizleri çabuk sönen yankı. Kanal başına birim enerji. */
function room(ctx: BaseAudioContext, sr: number) {
  const n = Math.round(sr * 1.25), b = ctx.createBuffer(2, n, sr), g = new Rng(77);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), nz = new Noise(31 + c * 17), lo = new Biquad(sr, 'lp', 700), mi = new Biquad(sr, 'lp', 2600), hp = new Biquad(sr, 'hp', 130), pre = Math.round(sr * .014); for (let i = pre; i < n; i++) { const t = (i - pre) / sr, x = nz.n(), a = lo.p(x), m = mi.p(x); d[i] = hp.p(a * 1.5 * Math.exp(-t * 5.6) + (m - a) * Math.exp(-t * 7) + (x - m) * .55 * Math.exp(-t * 12)) * smooth(0, .03, t) * (1 - smooth(1, 1.23, t)); }
    for (let k = 0; k < 9; k++) d[Math.round(sr * g.r(.006, .055))] += (g.f() < .5 ? -1 : 1) * g.r(1.5, 4) * (1 - k * .06); let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e;
  }
  return b;
}
export class Sfx implements ISfx {
  readonly out: GainNode; private dry: GainNode; private rev: ConvolverNode; private bank = new Map<Key, AudioBuffer[]>(); private last = new Map<Key, number>(); private loops = new Map<LoopName, { s: AudioBufferSourceNode; g: GainNode }>(); private offline: boolean; private sr: number; private held = { t: -1, n: 0 }; private pending: Promise<void> | null = null;
  /** ölçüm için: ad → ana iş parçacığı süresi (ms) */
  readonly cost: Record<string, number> = {};
  constructor(private ctx: BaseAudioContext) {
    this.offline = 'startRendering' in ctx; this.sr = ctx.sampleRate > 50000 ? ctx.sampleRate / 2 : ctx.sampleRate; this.out = ctx.createGain(); this.dry = ctx.createGain(); this.dry.connect(this.out);
    this.rev = ctx.createConvolver(); this.rev.normalize = false; this.rev.connect(this.out);
  }
  /** Bütün sesleri üretir. Tekrar çağrı aynı sözü döndürür. Bitmeden play() hazır olanları çalar, olmayanı sessizce geçer. */
  init(onProgress?: (p: number) => void): Promise<void> { return this.pending ??= this.build(onProgress); }
  private async build(onProgress?: (p: number) => void) {
    let t0 = performance.now(); const breathe = async () => { await new Promise<void>(r => setTimeout(r, 0)); t0 = performance.now(); }; this.rev.buffer = room(this.ctx, this.ctx.sampleRate); await breathe();
    let k = 0; for (const key of SFX_KEYS) {
      const d = DEFS[key], sr = this.sr / (d.div ?? 1), bufs: AudioBuffer[] = []; let ms = 0, mark = performance.now();
      for (let v = 0; v < (d.n ?? 1); v++) {
        const r = d.gen(new Rng(9001 + k * 131 + v * 17), sr, v); let st: St; if (r instanceof St) st = r; else { let s = r.next(); while (!s.done) { if (performance.now() - t0 > 10) { ms += performance.now() - mark; await breathe(); mark = performance.now(); } s = r.next(); } st = s.value; }
        level(st, d.lufs, d.ceil); const b = this.ctx.createBuffer(2, st.n, sr); b.copyToChannel(st.l, 0); b.copyToChannel(st.r, 1); bufs.push(b);
      }
      this.bank.set(key, bufs); this.cost[key] = ms + performance.now() - mark; k++; onProgress?.(k / SFX_KEYS.length); if (performance.now() - t0 > 8) await breathe();
    }
  }
  /** Üretilmiş sesleri başka bir örnekten al (tezgâhtaki çevrimdışı ölçüm). */
  adopt(o: Sfx) { this.bank = o.bank; this.rev.buffer = o.rev.buffer; this.pending = Promise.resolve(); return this; }

  play(n: SfxName, o: { gain?: number; rate?: number; pan?: number; delay?: number } = {}) {
    const d = DEFS[n], b = this.bank.get(n); if (!d || !b) return;
    if (!this.offline && this.ctx.state !== 'running') { if (this.held.t !== this.ctx.currentTime) this.held = { t: this.ctx.currentTime, n: 0 }; if (++this.held.n > 2) return; }   // uyuyan bağlamda sesler yığılıp açılışta patlamasın
    let v = 0; if (b.length > 1) { v = Math.floor(Math.random() * b.length); if (v === this.last.get(n)) v = (v + 1) % b.length; this.last.set(n, v); }
    const rnd = () => Math.random() * 2 - 1, s = this.ctx.createBufferSource(); s.buffer = b[v]; s.playbackRate.value = Math.max(.1, Math.min(8, (o.rate ?? 1) * (1 + rnd() * (d.jit ?? 0))));
    const kill = this.route(s, Math.max(0, o.gain ?? 1), d.wet, (o.pan ?? 0) + rnd() * (d.pj ?? 0)).kill; s.onended = kill; s.start(this.ctx.currentTime + Math.max(0, o.delay ?? 0));
  }
  private route(s: AudioBufferSourceNode, gain: number, wet: number, pan: number) {
    const g = this.ctx.createGain(); g.gain.value = gain; let tail: AudioNode = g; s.connect(g); if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); tail = p; } tail.connect(this.dry); let w: GainNode | null = null; if (wet) { w = this.ctx.createGain(); w.gain.value = wet; tail.connect(w); w.connect(this.rev); } return { g, kill: () => { s.disconnect(); g.disconnect(); tail.disconnect(); w?.disconnect(); } };
  }
  /** Tekrar `on` çağrısı yalnız gürlüğü kaydırır. */
  loop(n: LoopName, on: boolean, gain = 1) {
    const f = FADE[n], cur = this.loops.get(n), t = this.ctx.currentTime; if (!f) return;
    if (on) { if (cur) { cur.g.gain.cancelScheduledValues(t); cur.g.gain.setTargetAtTime(gain, t, .15); return; } const b = this.bank.get(`loop:${n}`); if (!b) return; const s = this.ctx.createBufferSource(); s.buffer = b[0]; s.loop = true; const { g, kill } = this.route(s, 0, DEFS[`loop:${n}`].wet, 0); g.gain.setTargetAtTime(gain, t, f[0] / 3); s.onended = kill; s.start(t, n === 'applause' || n === 'hall-tone' ? Math.random() * b[0].duration * .9 : 0); this.loops.set(n, { s, g }); }
    else if (cur) { this.loops.delete(n); cur.g.gain.cancelScheduledValues(t); cur.g.gain.setTargetAtTime(0, t, f[1] / 4); cur.s.stop(t + f[1] * 1.6); }
  }
  setVolume(v: number) { this.out.gain.setTargetAtTime(Math.max(0, v), this.ctx.currentTime, .03); }
}
