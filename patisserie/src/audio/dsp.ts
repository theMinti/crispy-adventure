// VANİLYA SOKAĞI — örnek düzeyinde ses sentezi takımı. DOM/WebAudio'ya bağlı değildir: işçide (worker), ana iş parçacığında ya da Node'da aynı sonucu verir.
// Döngüler dikişsizdir: her olay tampon sonunda başa sarar, sürekli yataklar yinelenen gürültü + ısınma turuyla yazılır (çapraz geçiş gerekmez).
export type F32 = Float32Array<ArrayBuffer>;
export interface Pcm { sr: number; ch: F32[] }
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1): number => x < a ? a : x > b ? b : x;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mtof = (m: number): number => 440 * 2 ** ((m - 69) / 12);
/** Tohumlu rastgele (mulberry32) */
export function rng(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Topoloji korumalı durum değişkenli süzgeç (hızlı kesim oynatmaya dayanıklı). step sonrası lo / bp (tepe=1) / hi okunur. */
export class Svf {
  lo = 0; bp = 0; hi = 0; private a = 0; private b = 0; private g = 0; private k = 1; private d = 1;
  constructor(readonly sr: number, f = 1000, q = 0.7) { this.set(f, q); }
  set(f: number, q = 1 / this.k): this { this.g = Math.tan(Math.PI * clamp(f / this.sr, 0.0001, 0.47)); this.k = 1 / q; this.d = 1 / (1 + this.g * (this.g + this.k)); return this; }
  step(x: number): void { const h = (x - (this.k + this.g) * this.a - this.b) * this.d, bp = this.g * h + this.a, lo = this.g * bp + this.b; this.a = this.g * h + bp; this.b = this.g * bp + lo; this.lo = lo; this.bp = bp * this.k; this.hi = h; }
}

export type Mode = 'lo' | 'bp' | 'hi';
export interface Puff { a?: number; h?: number; d: number; f: number; f1?: number; q?: number; m?: Mode; g: number; pan?: number; /** tanecik: 0 pürüzsüz, 1 pütürlü */ grit?: number }

export class K {
  readonly n: number; readonly ch: F32[];
  constructor(readonly sr: number, readonly dur: number, chans: number, readonly r: () => number, readonly loop: boolean) { this.n = Math.round(sr * dur); this.ch = Array.from({ length: chans }, () => new Float32Array(this.n)); }
  R(a: number, b: number): number { return a + (b - a) * this.r(); }
  /** logaritmik dağılımlı rastgele frekans */
  F(a: number, b: number): number { return a * (b / a) ** this.r(); }
  j(x: number, p = 0.08): number { return x * (1 + (this.r() * 2 - 1) * p); }
  /** Zaman aralığına örnek yazan ana işlev */
  ev(t: number, dur: number, f: (t: number) => number, g = 1, pan = 0): void {
    const sr = this.sr, n = this.n, i0 = Math.round(t * sr), m = Math.min(Math.round(dur * sr), this.loop ? n * 2 : n - i0), A = this.ch[0], B = this.ch[1], gl = B ? g * Math.min(1, 1 - pan) : g, gr = g * Math.min(1, 1 + pan);
    let w = this.loop ? ((i0 % n) + n) % n : i0;
    for (let i = 0; i < m; i++, w++) { if (this.loop && w >= n) w -= n; const v = f(i / sr); if (w < 0) continue; A[w] += v * gl; if (B) B[w] += v * gr; }
  }
  /** Tampon boyunca süren yatak. nz: (döngüde yinelenen) beyaz gürültü. c: yalnız bu kanala yaz, -1 hepsine */
  bed(f: (t: number, nz: number) => number, g = 1, c = -1): void {
    const n = this.n, nz = new Float32Array(n); for (let i = 0; i < n; i++) nz[i] = this.r() * 2 - 1;
    if (this.loop) for (let i = Math.max(0, n - Math.round(this.sr * 0.4)); i < n; i++) f(i / this.sr, nz[i]);
    const o = this.ch.filter((_, i) => c < 0 || c === i); for (let i = 0; i < n; i++) { const v = f(i / this.sr, nz[i]) * g; for (const d of o) d[i] += v; }
  }
  /** Döngüde tam sayı çevrimli yavaş dalgalanma, yaklaşık −1..1 */
  wander(lo: number, hi: number, k = 5): (t: number) => number { const w = Array.from({ length: k }, () => { const c = Math.max(1, Math.round(this.R(lo, hi) * this.dur)); return [TAU * c / this.dur, this.r() * TAU] as const; }), g = 1.5 / Math.sqrt(k * 2) ; return t => { let s = 0; for (const [a, p] of w) s += Math.sin(a * t + p); return clamp(s * g, -1, 1); }; }
  /** Sönümlü sinüs: vuruş, tanecik, kısmi ton. tau: 1/e süresi (sn) */
  ping(t: number, f: number, tau: number, g: number, pan = 0): void {
    if (f > this.sr * 0.46) return; const sr = this.sr, n = this.n, w = TAU * f / sr, r = Math.exp(-1 / (tau * sr)), c = 2 * r * Math.cos(w), r2 = r * r, m = Math.ceil(tau * sr * 7), A = this.ch[0], B = this.ch[1], gl = Math.min(1, 1 - pan), gr = Math.min(1, 1 + pan);
    let y1 = 0, y = g * Math.sin(w) * r, i = Math.round(t * sr); if (this.loop) i = ((i % n) + n) % n;
    for (let k = 0; k < m; k++, i++) { if (i >= n) { if (!this.loop) return; i -= n; } if (i >= 0) { if (B) { A[i] += y * gl; B[i] += y * gr; } else A[i] += y; } const z = c * y - r2 * y1; y1 = y; y = z; }
  }
  /** Uyumsuz kısmi tonlar: porselen, ahşap, zil. damp: tizlerin ne kadar çabuk söndüğü */
  modal(t: number, f: number, ratios: number[], tau: number, g: number, o: { damp?: number; tilt?: number; pan?: number; jit?: number } = {}): void { ratios.forEach((q, i) => this.ping(t, f * q * (1 + (this.r() - 0.5) * (o.jit ?? 0.02)), tau / q ** (o.damp ?? 0.8), g / (i + 1) ** (o.tilt ?? 1), o.pan ?? 0)); }
  /** Süzülmüş gürültü soluğu: yumuşak atak, üstel sönüm */
  puff(t: number, o: Puff): void {
    const a = o.a ?? 0.002, h = o.h ?? 0, s = new Svf(this.sr, o.f, o.q ?? 0.7), m = o.m ?? 'bp', len = a + h + o.d, f1 = o.f1 ?? o.f, grit = o.grit ?? 0; let c = 0, gr = 1, tick = 0;
    this.ev(t, len * 1.02, x => { if ((c++ & 31) === 0 && f1 !== o.f) s.set(o.f * (f1 / o.f) ** clamp(x / len)); if (grit && tick-- <= 0) { gr = 1 - grit * this.r(); tick = this.sr * (0.001 + 0.006 * this.r()); } s.step((this.r() * 2 - 1) * gr); const e = x < a ? 0.5 - 0.5 * Math.cos(Math.PI * x / a) : x < a + h ? 1 : Math.exp(-(x - a - h) / o.d * 5) * clamp((len - x) / (o.d * 0.1)); return s[m] * e; }, o.g, o.pan ?? 0);
  }
  /** Kabarcık: perdesi yükselerek sönen sinüs */
  bubble(t: number, f: number, d: number, g: number, rise = 0.5, pan = 0): void { let ph = 0; const dt = 1 / this.sr; this.ev(t, d * 4, x => { ph += TAU * f * (1 + rise * x / d) * dt; return Math.sin(ph) * Math.exp(-x / d) * clamp(x / 0.0015) * clamp((d * 4 - x) / d); }, g, pan); }
  /** Poisson dizisi: rate(t) saniyedeki olay sayısı */
  poisson(t0: number, dur: number, rate: number | ((x: number) => number), f: (t: number, x: number) => void): void { let t = 0; for (let guard = 0; guard < 200000; guard++) { const x = t / dur, q = typeof rate === 'number' ? rate : rate(x); t += -Math.log(1 - this.r()) / Math.max(1, q); if (t >= dur) return; f(t0 + t, t / dur); } }
}

/** Kulak ağırlıklı (kaba K-eğrisi; dizüstü hoparlörü düşünülerek 150 Hz altı kısık) en yüksek 0,15 sn'lik düzey, dB */
export function loudness(p: Pcm): number {
  const w = Math.round(p.sr * 0.15); let best = 0; const k1 = Math.exp(-TAU * 150 / p.sr), k2 = 1 - Math.exp(-TAU * 1500 / p.sr), n = p.ch[0].length, e = new Float32Array(Math.ceil(n / 256));
  for (const d of p.ch) { let lp = 0, x1 = 0, y = 0; for (let i = 0; i < n; i++) { y = k1 * (y + d[i] - x1); x1 = d[i]; lp += (y - lp) * k2; const v = y + (y - lp) * 0.58; e[i >> 8] += v * v / p.ch.length; } }
  const m = Math.max(1, Math.round(w / 256)); let s = 0; for (let i = 0; i < e.length; i++) { s += e[i]; if (i >= m) s -= e[i - m]; if (s > best) best = s; } return 10 * Math.log10(best / (m * 256) + 1e-12);
}
/** DC atar, düzeyi lv dB'ye getirir (tepe ≤ 0,85), kuyruğu kırpar, uçları yumuşatır */
export function finish(k: K, lv: number): Pcm {
  const p: Pcm = { sr: k.sr, ch: k.ch };
  for (const d of p.ch) { const a = 1 - TAU * 22 / k.sr, n = d.length; let x1 = 0, y = 0; if (k.loop) for (let i = Math.max(0, n - k.sr / 3 | 0); i < n; i++) { y = d[i] - x1 + a * y; x1 = d[i]; } for (let i = 0; i < n; i++) { const x = d[i]; y = x - x1 + a * y; x1 = x; d[i] = y; } }
  let g = 10 ** ((lv - loudness(p)) / 20), pk = 0; for (const d of p.ch) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; }
  const soft = pk * g > 0.6; g = Math.min(g, 1.5 / (pk || 1)); for (const d of p.ch) for (let i = 0; i < d.length; i++) { let v = d[i] * g; if (soft) { const a = Math.abs(v); if (a > 0.5) v = Math.sign(v) * (0.5 + 0.35 * Math.tanh((a - 0.5) / 0.35)); } d[i] = v; }
  if (!k.loop) { const th = 0.0004; let e = k.n - 1; while (e > 400 && p.ch.every(d => Math.abs(d[e]) < th)) e--; const len = Math.min(k.n, e + 200), fo = Math.min(len >> 1, e >= k.n - 3 ? Math.round(k.sr * 0.06) : 200); p.ch = p.ch.map(d => { const o = d.slice(0, len); for (let i = 0; i < fo; i++) o[len - 1 - i] *= i / fo; for (let i = 0; i < 24; i++) o[i] *= i / 24; return o; }); }
  return p;
}
