// SESSİZ İLÇE — ses sentez takımı (önceki oyunumuz KÜL HATTI'nın dsp'sinden uyarlandı). OfflineAudioContext üstünde küçük yapı taşları: gürültü patlaması, kayan ton, metal rezonans, seyrek tık ("dust"), sürücü.
// Bu dosyadaki her şey bu proje için yazıldı; teknikler genel ses tasarımı bilgisidir (bkz. docs/credits/audio.md).

export type F32 = Float32Array<ArrayBuffer>;
export const SR = 32000; // banka örnekleme hızı: 16 kHz bant yeter, üretim ve bellek %30 ucuzlar

/** Hızlı tohumlu rastgele (mulberry32). Ses varyantları her açılışta aynı çıksın diye. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hashStr = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export type NoiseKind = 'white' | 'pink' | 'brown' | 'dust' | 'dustSparse';
const NOISE: Partial<Record<NoiseKind, AudioBuffer>> = {};
/** 4 sn'lik ortak gürültü tamponları. dust: saniyede ~600, dustSparse: ~45 rastgele genlikli tek örneklik darbe. */
export function noiseBuffer(kind: NoiseKind): AudioBuffer {
  const have = NOISE[kind]; if (have) return have;
  const n = SR * 4, b = new AudioBuffer({ length: n, sampleRate: SR, numberOfChannels: 1 }), d = b.getChannelData(0), r = rng(hashStr(kind));
  if (kind === 'white') for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  else if (kind === 'pink') { // Voss benzeri üç kutuplu yaklaşım
    let a = 0, c = 0, e = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = 0.997 * a + w * 0.03; c = 0.963 * c + w * 0.1; e = 0.6 * e + w * 0.3; d[i] = (a * 2.2 + c * 1.1 + e * 0.7 + w * 0.12) * 0.8; }
  } else if (kind === 'brown') { let a = 0; for (let i = 0; i < n; i++) { a = 0.9965 * a + (r() * 2 - 1) * 0.05; d[i] = a * 1.6; } }
  else { const p = (kind === 'dust' ? 600 : 45) / SR; for (let i = 0; i < n; i++) if (r() < p) { const m = r(); d[i] = (r() < 0.5 ? -1 : 1) * (0.15 + 0.85 * m * m * m); } }
  return (NOISE[kind] = b);
}

const CURVES = new Map<number, F32>();
/** tanh doyum eğrisi; g=1 için hafif, 6 için sert. Çıkış ±1'i geçmez. */
export function driveCurve(g: number): F32 {
  let c = CURVES.get(g); if (c) return c; const n = 1025; c = new Float32Array(n); const k = 1 / Math.tanh(g);
  for (let i = 0; i < n; i++) c[i] = Math.tanh((i / (n - 1) * 2 - 1) * g) * k; CURVES.set(g, c); return c;
}

export interface NoiseOpt { n?: NoiseKind; t?: number; a?: number; h?: number; d: number; g: number; type?: BiquadFilterType; f: number; f1?: number; ft?: number; q?: number; rate?: number; to?: AudioNode; hp?: number }
export interface ToneOpt { t?: number; a?: number; h?: number; d: number; g: number; f: number; f1?: number; ft?: number; type?: OscillatorType; to?: AudioNode }

export class Kit {
  readonly out: GainNode;
  constructor(readonly c: OfflineAudioContext, readonly dur: number, readonly r: () => number) { this.out = c.createGain(); this.out.connect(c.destination); }
  /** ±p oranında oynatılmış değer */
  j(x: number, p = 0.1): number { return x * (1 + (this.r() * 2 - 1) * p); }
  range(a: number, b: number): number { return a + (b - a) * this.r(); }
  gain(g = 1, to: AudioNode = this.out): GainNode { const n = this.c.createGain(); n.gain.value = g; n.connect(to); return n; }
  filter(type: BiquadFilterType, f: number, q = 0.7, to: AudioNode = this.out, g = 0): BiquadFilterNode { const n = this.c.createBiquadFilter(); n.type = type; n.frequency.value = Math.min(f, this.c.sampleRate * 0.48); n.Q.value = q; n.gain.value = g; n.connect(to); return n; }
  drive(g: number, to: AudioNode = this.out, post = 1): AudioNode { const s = this.c.createWaveShaper(); s.curve = driveCurve(g); s.connect(post === 1 ? to : this.gain(post, to)); return s; }
  delay(t: number, g: number, lp: number, from: AudioNode, to: AudioNode = this.out): void { const d = this.c.createDelay(2.5); d.delayTime.value = t; from.connect(d); d.connect(this.filter('lowpass', lp, 0.5, this.gain(g, to))); }
  /** a: atak, h: tutma, d: üstel sönüm süresi (−60 dB'ye değil, ~−52 dB'ye) */
  env(p: AudioParam, t: number, a: number, h: number, d: number, g: number): void { p.setValueAtTime(0, 0); if (t > 0) p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); if (h > 0) p.setValueAtTime(g, t + a + h); p.setTargetAtTime(0, t + a + h, d / 6); }
  src(kind: NoiseKind, t = 0, dur = this.dur, rate = 1): AudioBufferSourceNode { const s = this.c.createBufferSource(); s.buffer = noiseBuffer(kind); s.loop = true; s.playbackRate.value = rate; s.start(t, this.r() * 3.5); s.stop(Math.min(this.dur, t + dur)); return s; }
  noise(o: NoiseOpt): GainNode {
    const t = o.t ?? 0, a = o.a ?? 0.0008, h = o.h ?? 0, len = a + h + o.d * 1.15 + 0.01; if (t >= this.dur) return this.out;
    const g = this.c.createGain(); this.env(g.gain, t, a, h, o.d, o.g); g.connect(o.to ?? this.out);
    let into: AudioNode = g; if (o.hp) into = this.filter('highpass', o.hp, 0.7, g);
    const f = this.filter(o.type ?? 'lowpass', o.f, o.q ?? 0.7, into); if (o.f1) { f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(o.f1, t + (o.ft ?? o.d * 0.6)); }
    this.src(o.n ?? 'white', t, len, o.rate ?? 1).connect(f); return g;
  }
  tone(o: ToneOpt): OscillatorNode {
    const t = o.t ?? 0, a = o.a ?? 0.001, h = o.h ?? 0; const g = this.c.createGain(); this.env(g.gain, t, a, h, o.d, o.g); g.connect(o.to ?? this.out);
    const s = this.c.createOscillator(); s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f1) s.frequency.exponentialRampToValueAtTime(o.f1, t + (o.ft ?? o.d * 0.7)); s.connect(g); s.start(t); s.stop(Math.min(this.dur, t + a + h + o.d * 1.15 + 0.01)); return s;
  }
  /** Uyumsuz kısmi tonlardan metal/ahşap vuruş. ratios verilmezse çubuk (bar) modları. */
  metal(t: number, f: number, d: number, g: number, ratios = [1, 2.76, 5.4, 8.93], to: AudioNode = this.out): void {
    ratios.forEach((m, i) => { const fr = f * m * (1 + (this.r() - 0.5) * 0.03); if (fr < this.c.sampleRate * 0.45) this.tone({ t, f: fr, d: d / (1 + i * 0.55), g: g / (1 + i * 0.6), to }); });
  }
  /** Seyrek tane yağmuru: dust → bandpass. Moloz, çıtırtı, şarapnel. */
  grains(t: number, dur: number, f: number, q: number, g: number, o: { sparse?: boolean; a?: number; rate?: number; type?: BiquadFilterType; to?: AudioNode } = {}): void {
    this.noise({ n: o.sparse ? 'dustSparse' : 'dust', t, a: o.a ?? 0.02, d: dur, g, type: o.type ?? 'bandpass', f, q, rate: o.rate ?? 1, to: o.to });
  }
  /** Yavaş rastgele dalgalanma üretip bir parametreye bağlar (rüzgâr, gümbürtü). */
  wander(p: AudioParam, depth: number, hz: number): void { const g = this.c.createGain(); g.gain.value = depth * Math.sqrt(SR / 2 / hz) * 1.1; this.src('white').connect(this.filter('lowpass', hz, 0.5, g)); g.connect(p); }
  lfo(p: AudioParam, hz: number, depth: number, type: OscillatorType = 'sine'): void { const o = this.c.createOscillator(); o.type = type; o.frequency.value = hz; const g = this.c.createGain(); g.gain.value = depth; o.connect(g); g.connect(p); o.start(); }
  /** JS'te hesaplanmış dalga tamponunu çalar */
  play(d: F32, t = 0, g = 1, to: AudioNode = this.out, rate = 1): AudioBufferSourceNode { const b = new AudioBuffer({ length: d.length, sampleRate: SR, numberOfChannels: 1 }); b.copyToChannel(d, 0); const s = this.c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.connect(this.gain(g, to)); s.start(t); return s; }
  /** Parça parça doğrusal eğri: [zaman, değer][] */
  curve(p: AudioParam, pts: readonly (readonly [number, number])[], k = 1): void { p.setValueAtTime(pts[0][1] * k, 0); for (const [t, v] of pts) p.linearRampToValueAtTime(v * k, Math.max(t, 1e-4)); }
  reverb(ir: AudioBuffer, wet: number, to: AudioNode = this.out): GainNode { const cv = this.c.createConvolver(); cv.normalize = false; cv.buffer = ir; cv.connect(this.gain(wet, to)); const i = this.c.createGain(); i.connect(to); i.connect(cv); return i; }
}

export interface Recipe {
  dur: number; n: number; ch?: 1 | 2;
  /** döngü: bu kadar sn çapraz geçişle dikişsiz hale getirilir */
  loop?: number;
  /** periyodik döngüde doğrusal geçiş (eş güç geçiş şişirir) */
  lin?: boolean;
  /** tepe değeri; varsayılan 0.95 */
  peak?: number;
  build: (k: Kit, v: number) => void;
}

/** Ölçüm: ana iş parçacığında en uzun süren kurma/temizleme adımı */
export const cost = { ms: 0, what: '', total: 0 };
const clock = (t0: number, what: string): void => { const d = performance.now() - t0; cost.total += d; if (d > cost.ms) { cost.ms = d; cost.what = what; } };
/** Tek varyantı üretir ve temizler: DC atılır, tepe eşitlenir, kuyruk kırpılır, uç yumuşatılır. */
export async function render(name: string, rc: Recipe, v: number): Promise<AudioBuffer> {
  const ch = rc.ch ?? 1, extra = rc.loop ?? 0, dur = rc.dur + extra; const c = new OfflineAudioContext(ch, Math.ceil(dur * SR), SR);
  let t = performance.now(); rc.build(new Kit(c, dur, rng(hashStr(name) + v * 7919)), v); const wait = c.startRendering(); clock(t, name + ' kurma'); return finish(await wait, rc, ch, extra);
}
const tick = (): Promise<void> => new Promise(r => setTimeout(r, 0));
/** Uzun tamponlar 32 Ki örneklik dilimlerle işlenir; dilimler arasında ana iş parçacığı bırakılır. */
async function slices(from: number, to: number, f: (a: number, b: number) => void): Promise<void> { const B = 32768; if (to - from <= B * 1.5) { f(from, to); return; } for (let a = from; a < to; a += B) { f(a, Math.min(to, a + B)); await tick(); } }
async function finish(raw: AudioBuffer, rc: Recipe, ch: number, extra: number): Promise<AudioBuffer> {
  let peak = 1e-9; const chans: F32[] = [], L0 = raw.length;
  for (let k = 0; k < ch; k++) { const d = raw.getChannelData(k) as F32; let x1 = 0, y1 = 0; const a = 1 - 2 * Math.PI * 18 / SR; await slices(0, L0, (p, q) => { for (let i = p; i < q; i++) { const x = d[i], y = x - x1 + a * y1; x1 = x; y1 = y; d[i] = y; } }); chans.push(d); } // 18 Hz DC engelleyici
  let len = L0, cut = true; const dc = chans.map(() => 0);
  if (extra) { // kuyruğu başa bindir: dikişsiz döngü
    const n = Math.floor(extra * SR), L = len - n; for (const d of chans) for (let i = 0; i < n; i++) { const t = i / n; d[i] = rc.lin ? d[i] * t + d[L + i] * (1 - t) : d[i] * Math.sin(t * Math.PI / 2) + d[L + i] * Math.cos(t * Math.PI / 2); } len = L; for (const [c, d] of chans.entries()) { let m = 0; await slices(0, L, (p, q) => { for (let i = p; i < q; i++) m += d[i]; }); dc[c] = m / L; }
  }
  for (const [c, d] of chans.entries()) { const m = dc[c]; await slices(0, len, (p, q) => { for (let i = p; i < q; i++) { const x = Math.abs(d[i] - m); if (x > peak) peak = x; } }); }
  if (!extra) { const th = peak * 0.0012; let e = len - 1; while (e > 256 && chans.every(d => Math.abs(d[e]) < th)) e--; cut = e >= len - 2; len = Math.min(len, e + 64); }
  const out = new AudioBuffer({ length: len, sampleRate: SR, numberOfChannels: ch }), k = (rc.peak ?? 0.95) / peak, fade = cut ? len * 0.2 | 0 : Math.min(len >> 2, SR * 0.012 | 0); // süreye sığmayan sesin ucu uzun kısılır
  for (const [c, d] of chans.entries()) { const o = out.getChannelData(c), m = dc[c]; await slices(0, len, (p, q) => { for (let j = p; j < q; j++) o[j] = (d[j] - m) * k; }); if (!extra) for (let j = 0; j < fade; j++) { const t = j / fade; o[len - 1 - j] *= t * t * (3 - 2 * t); } }
  return out;
}

export type Space = 'town' | 'field' | 'forest' | 'room' | 'hall';
/** len, tau, f0, f1: kuyruk; early/taps/spread: ayrık yansımalar; rise: dağınık kuyruğun kabarması */
const SPACE: Record<Space, { len: number; tau: number; f0: number; f1: number; early: number; taps: number; spread: number; rise: number }> = {
  town: { len: 2.1, tau: 0.95, f0: 5200, f1: 480, early: 2.1, taps: 13, spread: 0.55, rise: 0.09 }, field: { len: 2.1, tau: 1.1, f0: 3200, f1: 300, early: 0.8, taps: 4, spread: 0.9, rise: 0.22 }, forest: { len: 1.6, tau: 0.8, f0: 2400, f1: 380, early: 0.45, taps: 14, spread: 0.5, rise: 0.12 },
  room: { len: 0.55, tau: 0.2, f0: 5200, f1: 900, early: 1.5, taps: 14, spread: 0.045, rise: 0.003 }, hall: { len: 1.5, tau: 0.55, f0: 4600, f1: 600, early: 1.2, taps: 14, spread: 0.11, rise: 0.012 },
};
/** Prosedürel dürtü yanıtı: ayrık erken yansımalar (cepheler/duvarlar) + zamanla koyulaşan dağınık kuyruk. Enerjisi normalize. */
export function impulse(space: Space, sr = SR): AudioBuffer {
  const { len, tau, f0, f1, early, taps, spread, rise } = SPACE[space], n = Math.floor(len * sr), b = new AudioBuffer({ length: n, sampleRate: sr, numberOfChannels: 2 });
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = rng(hashStr(space) + c * 31); let y = 0, y2 = 0, m = 0;
    let a = 0, v = 0; for (let i = 0; i < n; i++) { if (!(i & 31)) { const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / (tau * 0.45)); a = 1 - Math.exp(-2 * Math.PI * f / sr); v = Math.exp(-t / tau * 2.2) * Math.min(1, t / rise) * Math.min(1, (n - i) / (sr * 0.05)); } y += ((r() * 2 - 1) - y) * a; y2 += (y - y2) * a; d[i] = y2 * v; }
    for (let k = 0; k < taps; k++) { const t = 0.004 + spread * Math.pow((k + r() * 0.9) / taps, 1.25), i0 = Math.floor(t * sr), g = early * Math.exp(-t / tau * 2) * (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), w = Math.max(4, Math.floor(sr * (0.0004 + t * 0.012))); for (let i = 0; i < w && i0 + i < n; i++) d[i0 + i] += g * (r() * 2 - 1) * Math.sin(Math.PI * i / w) * 0.7; }
    for (let i = 0; i < n; i++) m += d[i]; m /= n; for (let i = 0; i < n; i++) d[i] -= m;
  }
  let e = 0; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) e += d[i] * d[i]; } const g = 1 / Math.sqrt(e / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; }
  return b;
}

let chain: Promise<void> = Promise.resolve();
/** Yankı tamponunu yükler. Canlı bağlamda sırayla ve gecikmeli (açılış takılmasın), çevrimdışında hemen. */
export function loadIR(cv: ConvolverNode, s: Space): void { cv.normalize = false; const c = cv.context; if (typeof AudioContext === 'undefined' || !(c instanceof AudioContext)) { cv.buffer = impulse(s, c.sampleRate); return; } chain = chain.then(() => new Promise<void>(r => setTimeout(r, 30))).then(() => { const t = performance.now(); cv.buffer = impulse(s, c.sampleRate); clock(t, 'yankı ' + s); }).catch(() => { }); }

/** Karplus–Strong telli çalgı (Karplus & Strong 1983 tekniği; bu proje için yazıldı). İki hafif akortsuz tel (çift sıra), tezene konumu tarağı, kesirli gecikme, seyreltilmiş sönüm. */
export function pluck(f: number, dur: number, o: { bright?: number; decay?: number; pos?: number; detune?: number; soft?: number; buzz?: number }, r: () => number): F32 {
  const n = Math.floor(dur * SR), out = new Float32Array(n), dt = o.detune ?? 0.0018, strings = [1 - dt, 1 + dt * 0.8];
  strings.forEach((m, si) => {
    const P = SR / (f * m) - 0.5, N = Math.floor(P), frac = P - N, line = new Float32Array(N + 1); let lp = 0; const a = o.bright ?? 0.6;
    for (let i = 0; i <= N; i++) { lp += ((r() * 2 - 1) - lp) * a; line[i] = lp; }
    const pk = Math.max(1, Math.floor(N * (o.pos ?? 0.13))), ex = new Float32Array(N + 1); for (let i = 0; i <= N; i++) ex[i] = line[i] - line[(i - pk + N + 1) % (N + 1)]; let mean = 0; for (const v of ex) mean += v; mean /= N + 1; for (let i = 0; i <= N; i++) line[i] = ex[i] - mean;
    const g = Math.pow(0.001, 1 / (f * (o.decay ?? 2.4))), at = si * Math.floor(SR * 0.0022 * (0.5 + r())), bz = o.buzz ?? 0; let p = 0, y1 = 0; // y1: iki noktalı ortalama
    for (let i = at; i < n; i++) { const q = (p + 1) % (N + 1), x = line[p] + (line[q] - line[p]) * (1 - frac); let y = (x * 0.5 + y1 * 0.5) * g; y1 = x; if (bz && y > 0.32) y = 0.32 + (y - 0.32) * (1 - bz); line[p] = y; p = q; out[i] += x; }
  });
  const sa = Math.floor(SR * (o.soft ?? 0.0006)); for (let i = 0; i < sa; i++) out[i] *= i / sa; return out;
}
