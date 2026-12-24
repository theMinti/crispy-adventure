// VANİLYA SOKAĞI — karıştırıcı: müzik ve efekt yolları, küçük oda yankısı, yumuşak sınırlayıcı; tek seferlik sesler ve sürekli döngüler.
import { hash, rng, Svf } from './dsp'; import type { Bank } from './bank'; import { SFX } from './recipes'; import type { Sfx } from './index';
/** Perdesi oynatılmayan tınılı sesler */
const TONAL = new Set<Sfx>(['scale-beep', 'scale-ok', 'oven-ding', 'level-up', 'success', 'fail', 'warn', 'day-start', 'day-end', 'open-panel', 'close-panel']);
const JINGLE: Partial<Record<Sfx, number>> = { 'level-up': 2.2, 'day-start': 3, 'day-end': 3.4, success: 0.8 };
const WET: Partial<Record<Sfx, number>> = { hover: 0.04, click: 0.06, 'oven-ding': 0.22, 'door-bell': 0.26, cash: 0.16, 'level-up': 0.3, success: 0.22, 'day-start': 0.32, 'day-end': 0.36, hello: 0.16, happy: 0.16, sad: 0.16, mumble: 0.16, rain: 0, street: 0, 'ambience-shop': 0, 'fire-crackle': 0.04, 'oven-hum': 0.02, mixer: 0.07 };
const VOICE = new Set<Sfx>(['hello', 'happy', 'sad', 'mumble']), RT = [0.55, 0.95];
export interface PlayOpt { vol?: number; rate?: number; pan?: number; seed?: number }

/** Küçük, sıcak dükkân: birkaç erken yansıma + 0,55 sn'de sönen, giderek koyulaşan kuyruk */
export function room(sr: number): AudioBuffer {
  const n = Math.round(sr * RT[1]), b = new AudioBuffer({ length: n, sampleRate: sr, numberOfChannels: 2 }); let e = 0; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), r = rng(hash('oda') + c * 17), f = new Svf(sr, 5200, 0.5), h = new Svf(sr, 180, 0.6); for (let i = 0; i < n; i++) { const t = i / sr; if ((i & 63) === 0) f.set(700 + 4600 * Math.exp(-t / 0.16), 0.5); f.step(r() * 2 - 1); h.step(f.lo); d[i] = h.hi * Math.exp(-6.9 * t / RT[0]) * Math.min(1, t / 0.006) * Math.min(1, (n - i) / (sr * 0.1)); } for (let k = 0; k < 7; k++) { const i0 = Math.round(sr * (0.004 + 0.034 * (k + r()) / 7)), g = 0.5 * (r() < 0.5 ? -1 : 1) * Math.exp(-k * 0.25); for (let i = 0; i < 24; i++) d[i0 + i] += g * Math.sin(Math.PI * i / 24) * 0.5; } for (let i = 0; i < n; i++) e += d[i] * d[i]; }
  const g = 1 / Math.sqrt(e / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; } return b;
}
interface Loop { vol: number; rate: number; src: AudioBufferSourceNode | null; g: GainNode; stop: number }

export class Mixer {
  readonly music: GainNode; readonly duck: GainNode; readonly sfx: GainNode; readonly out: GainNode; readonly send: GainNode; private last = new Map<Sfx, number>(); private lastV = new Map<Sfx, number>(); private live: { src: AudioBufferSourceNode; id: Sfx; end: number }[] = []; private loops = new Map<Sfx, Loop>(); private r = rng(Math.random() * 1e9 | 0);
  constructor(readonly c: BaseAudioContext, readonly bank: Bank) {
    const G = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const clip = c.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.32 * Math.tanh((a - 0.6) / 0.32)); } clip.curve = cv; clip.connect(c.destination); // tavan 0,92
    const half = G(0.5, clip), lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 9; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.16; lim.connect(half);
    this.out = G(1, lim); this.sfx = G(1, this.out); this.music = G(1, this.out); this.duck = G(1, this.music);
    const cvn = c.createConvolver(); cvn.normalize = false; cvn.buffer = room(c.sampleRate); cvn.connect(G(1, this.sfx)); this.send = G(1, cvn);
  }
  static keyOf(id: Sfx, v: number, loop = false): string { return `s:${id}:${loop ? 'loop' : 'one'}:${v}`; }
  play(id: Sfx, o: PlayOpt = {}, when = 0): void {
    const def = SFX[id]; if (!def) return; const now = when || this.c.currentTime, vol = Math.min(2, o.vol ?? 1); if (vol <= 0.001 || now - (this.last.get(id) ?? -9) < 0.03) return; this.last.set(id, now);
    let v = 0; if (def.one) { if (VOICE.has(id)) { const s = o.seed ?? this.r() * 16 | 0, q = Number.isInteger(s) ? Math.abs(s) : Math.abs(s * 9973 | 0); v = q % 16 + 16 * (this.r() * 3 | 0); } else { v = this.r() * def.one.n | 0; if (def.one.n > 1 && v === this.lastV.get(id)) v = (v + 1) % def.one.n; } } this.lastV.set(id, v);
    const key = Mixer.keyOf(id, v, !def.one), b = this.bank.get(key, late => { if (this.c.currentTime - now < 0.45) this.fire(id, late, o, vol, Math.max(now, this.c.currentTime), !def.one); }); if (b) this.fire(id, b, o, vol, now, !def.one);
  }
  private fire(id: Sfx, b: AudioBuffer, o: PlayOpt, vol: number, t: number, slice: boolean): void {
    const c = this.c; this.live = this.live.filter(x => x.end > t); const same = this.live.filter(x => x.id === id); if (same.length >= 5) { try { same[0].src.stop(t + 0.02); } catch { /* bitti */ } } if (this.live.length > 30) return;
    const s = c.createBufferSource(), g = c.createGain(), ton = TONAL.has(id), j = ton ? 0 : VOICE.has(id) ? 0.025 : 0.05; s.buffer = b; s.playbackRate.value = Math.max(0.3, Math.min(3, o.rate ?? 1)) * (1 + (this.r() * 2 - 1) * j); const a = vol * (ton ? 1 : 0.86 + this.r() * 0.2); g.gain.value = a; s.connect(g);
    let end: AudioNode = g; if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); end = p; } end.connect(this.sfx); const w = WET[id] ?? 0.12; if (w) { const e = c.createGain(); e.gain.value = w; end.connect(e); e.connect(this.send); }
    let dur = b.duration / s.playbackRate.value; if (slice) { dur = Math.min(dur, 1.7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.15); g.gain.setValueAtTime(a, t + dur - 0.5); g.gain.linearRampToValueAtTime(0, t + dur); s.start(t, this.r() * (b.duration - 1.75)); s.stop(t + dur); } else s.start(t);
    this.live.push({ src: s, id, end: t + dur }); s.onended = () => { end.disconnect(); }; const d = JINGLE[id]; if (d) { const p = this.duck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(0.3, t, 0.08); p.setTargetAtTime(1, t + d, 0.5); }
  }
  loop(id: Sfx, vol: number, rate = 1): void {
    if (!SFX[id]) return; vol = Math.max(0, Math.min(2, vol || 0)); rate = Math.max(0.25, Math.min(3, rate || 1)); let L = this.loops.get(id); const t = this.c.currentTime;
    if (!L) { if (vol <= 0.001) return; const g = this.c.createGain(); g.gain.value = 0; g.connect(this.sfx); const w = WET[id] ?? 0.08; if (w) { const e = this.c.createGain(); e.gain.value = w; g.connect(e); e.connect(this.send); } this.loops.set(id, L = { vol: 0, rate, src: null, g, stop: 0 }); }
    if (Math.abs(L.vol - vol) > 0.004 || (vol === 0 && L.vol !== 0)) { L.vol = vol <= 0.001 ? 0 : vol; L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(L.vol, t, vol > 0 ? 0.1 : 0.13); if (!L.vol && L.src) { L.stop = t + 1; try { L.src.stop(L.stop); } catch { /* durmuş */ } } }
    if (L.src && Math.abs(L.rate - rate) > 0.004) L.src.playbackRate.setTargetAtTime(rate, t, 0.09); L.rate = rate;
    if (L.vol > 0 && (!L.src || L.stop)) { const has = !!SFX[id].loop, st = L, b = this.bank.get(Mixer.keyOf(id, 0, has)); if (!b) return; const s = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; if (st.src) { st.src.onended = null; const old = st.src; setTimeout(() => old.disconnect(), 0); } s.connect(st.g); st.src = s; st.stop = 0; s.onended = () => { if (st.src === s) st.src = null; s.disconnect(); }; s.start(t, has ? this.r() * b.duration : 0); }
  }
  /** Tamponu geciken döngüleri başlatır */
  tick(): void { for (const [id, L] of this.loops) if (L.vol > 0 && !L.src) this.loop(id, L.vol, L.rate); }
  get active(): number { return this.live.filter(x => x.end > this.c.currentTime).length; }
}
