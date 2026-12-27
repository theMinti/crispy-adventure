// Efekt sesleri için küçük DSP takımı. Özgün; K-ağırlık katsayıları ITU-R BS.1770 formülünden.
export class Rng {
  constructor(private s: number) { }
  f = () => { let t = (this.s = (this.s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r(a: number, b: number) { return a + (b - a) * this.f(); }
  /** yaklaşık normal dağılım (σ=1) */
  n() { return (this.f() + this.f() + this.f() + this.f() - 2) * 1.732; }
  i(n: number) { return Math.floor(this.f() * n); }
  pick<T>(a: readonly T[]) { return a[this.i(a.length)]; }
}
/** Ucuz beyaz gürültü (xorshift): iç döngülerde kullanılır. */
export class Noise { private x: number; constructor(seed: number) { this.x = (seed * 2654435761) | 0 || 1; } n() { let x = this.x; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.x = x; return x * 4.656612873e-10; } }

export class St {
  readonly l: Float32Array<ArrayBuffer>; readonly r: Float32Array<ArrayBuffer>; readonly n: number;
  constructor(readonly sr: number, sec: number, readonly circ = false) { this.n = Math.ceil(sr * sec); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); }
  get dur() { return this.n / this.sr; }
}
let S = new Float32Array(1 << 18);
/** Paylaşılan tek kanal karalama tamponu (temizlenmiş). Bir sonraki scratch() çağrısına dek geçerli. */
export function scratch(n: number) { if (S.length < n) S = new Float32Array(n * 2); S.fill(0, 0, n); return S; }

/** Tek kanalı stereoya ekler: eşit güç konum + küçük kulaklar arası gecikme. Döngüsel tamponda başa sarar. */
export function mix(o: St, m: Float32Array, n: number, t: number, gain: number, pan = 0) {
  const a = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4, itd = Math.round(pan * 0.00035 * o.sr), i0 = Math.round(t * o.sr);
  addCh(o.l, m, n, i0 + Math.max(0, itd), gain * Math.cos(a) * 1.414, o.circ); addCh(o.r, m, n, i0 + Math.max(0, -itd), gain * Math.sin(a) * 1.414, o.circ);
}
function addCh(d: Float32Array, m: Float32Array, n: number, i0: number, g: number, circ: boolean) {
  const N = d.length;
  if (circ) { let i = ((i0 % N) + N) % N, k = 0; while (k < n) { const c = Math.min(n - k, N - i); for (let j = 0; j < c; j++) d[i + j] += m[k + j] * g; k += c; i = 0; } }
  else { const k0 = Math.max(0, -i0), k1 = Math.min(n, N - i0); for (let k = k0; k < k1; k++) d[i0 + k] += m[k] * g; }
}

export type BqType = 'lp' | 'hp' | 'bp' | 'hs' | 'ls';
export class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; z1 = 0; z2 = 0;
  constructor(sr: number, type: BqType, f: number, q = 0.707, db = 0) { this.set(sr, type, f, q, db); }
  set(sr: number, type: BqType, f: number, q = 0.707, db = 0) {
    const w = 2 * Math.PI * Math.min(f, sr * 0.47) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, db / 40), sq = 2 * Math.sqrt(A) * al; let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else { const s = type === 'hs' ? 1 : -1; b0 = A * (A + 1 + s * (A - 1) * c + sq); b1 = -2 * s * A * (A - 1 + s * (A + 1) * c); b2 = A * (A + 1 + s * (A - 1) * c - sq); a0 = A + 1 - s * (A - 1) * c + sq; a1 = 2 * s * (A - 1 - s * (A + 1) * c); a2 = A + 1 - s * (A - 1) * c - sq; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this;
  }
  p(x: number) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
  run(d: Float32Array, n = d.length) { for (let i = 0; i < n; i++) d[i] = this.p(d[i]); return this; }
}
/** Stereo tamponu yerinde süzer. Döngüselse süzgeç önce bir tur ısınır, dikiş kalmaz. */
export function filt(o: St, type: BqType, f: number, q?: number, db?: number) { for (const d of [o.l, o.r]) { const b = new Biquad(o.sr, type, f, q, db); if (o.circ) { const m = Math.min(d.length, Math.round(o.sr * 0.25)); for (let i = d.length - m; i < d.length; i++) b.p(d[i]); } b.run(d); } return o; }

/** [frekans Hz, genlik, T60 sn] */
export type Mode = [number, number, number];
export interface HitOpt { /** temas süresi ms: kısa = sert/parlak */ tc?: number; /** temas gürültüsü 0..1 ve sönümü ms */ noise?: number; nMs?: number; gain?: number; pan?: number; /** hafif perde/genlik saçılması */ jit?: number; }
/** Modal vuruş: yarım sinüs kuvvet darbesi + temas gürültüsü, rezonatör takımını uyarır. */
export function hit(o: St, rng: Rng, t: number, modes: readonly Mode[], { tc = 0.4, noise = 0.2, nMs = 3, gain = 1, pan = 0, jit = 0.015 }: HitOpt = {}) {
  const sr = o.sr, nF = Math.max(2, Math.round(sr * tc / 1000)), nN = Math.round(sr * nMs * 5 / 1000), nz = new Noise(1 + rng.i(1e9)); let T = 0; for (const m of modes) T = Math.max(T, m[2]);
  const N = Math.ceil(sr * T * 1.15) + nN, x = new Float32Array(Math.max(nF, nN)), d = scratch(N);
  for (let i = 0; i < nF; i++) x[i] = Math.sin(Math.PI * (i + .5) / nF) * 1.57 / nF; const kn = noise * 0.12, ke = Math.exp(-1000 / (sr * nMs)); let e = kn; for (let i = 0; i < nN; i++) { x[i] += nz.n() * e * Math.min(1, i / 8); e *= ke; }
  for (const [f0, a0, t60] of modes) {
    const f = f0 * (1 + rng.n() * jit); if (f > sr * 0.45) continue; const a = a0 * (1 + rng.n() * jit * 6), w = 2 * Math.PI * f / sr, r = Math.pow(10, -3 / (t60 * sr)), c1 = 2 * r * Math.cos(w), c2 = -r * r, g = a * Math.sin(w), n = Math.min(N, Math.ceil(sr * t60 * 1.15) + x.length); let y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const y = (i < x.length ? x[i] : 0) + c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[i] += y * g; }
  }
  for (let i = 0; i < x.length; i++) d[i] += x[i] * noise * 1.5;   // temasın kuru sesi
  mix(o, d, N, t, gain, pan);
}
/** Yumuşak rastgele eğri: hz hızında yeni hedef, kosinüs geçiş. 0..1 */
export function wander(rng: Rng, sr: number, hz: number) { let a = rng.f(), b = rng.f(), u = 0; const du = hz / sr; return () => { u += du; if (u >= 1) { u -= 1; a = b; b = rng.f(); } return a + (b - a) * (.5 - .5 * Math.cos(Math.PI * u)); }; }
export const smooth = (a: number, b: number, x: number) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
export function fade(o: St, inS: number, outS: number) { const a = Math.round(inS * o.sr), b = Math.round(outS * o.sr), n = o.n; for (let i = 0; i < a && i < n; i++) { const g = smooth(0, a, i); o.l[i] *= g; o.r[i] *= g; } for (let i = 0; i < b && i < n; i++) { const g = smooth(0, b, i); o.l[n - 1 - i] *= g; o.r[n - 1 - i] *= g; } return o; }

/** BS.1770 K-ağırlıklı gürlük (LUFS). Kısa sesler: 400 ms penceredeki en yüksek an; uzunlar: en yükseğin 10 dB altına dek pencerelerin ortalaması. */
export function loudness(o: St) {
  const sr = o.sr, H = Math.round(sr * 0.1), B = Math.max(4, Math.ceil(o.n / H) + 3), e = new Float64Array(B);
  let K = Math.tan(Math.PI * 1681.974450955533 / sr); const Q = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416); let a0 = 1 + K / Q + K * K;
  const [p0, p1, p2, p3, p4] = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]; K = Math.tan(Math.PI * 38.13547087602444 / sr); const Q2 = 0.5003270373238773; a0 = 1 + K / Q2 + K * K; const c1 = 2 * (K * K - 1) / a0, c2 = (1 - K / Q2 + K * K) / a0;
  for (const d of [o.l, o.r]) { let z1 = 0, z2 = 0, y1 = 0, y2 = 0, s = 0, k = 0, b = 0; for (let i = 0, n = o.n; i < n; i++) { const x = d[i], u = p0 * x + z1; z1 = p1 * x - p3 * u + z2; z2 = p2 * x - p4 * u; const y = u + y1; y1 = -2 * u - c1 * y + y2; y2 = u - c2 * y; s += y * y; if (++k === H) { e[b++] += s; s = 0; k = 0; } } e[b] += s; }
  let m = 0; const w: number[] = []; for (let i = 0; i + 4 <= B; i++) { const v = (e[i] + e[i + 1] + e[i + 2] + e[i + 3]) / (4 * H); w.push(v); m = Math.max(m, v); }
  if (o.dur > 2.5) { const g = w.filter(v => v > m * 0.1); m = g.reduce((a, b) => a + b, 0) / g.length; } return -0.691 + 10 * Math.log10(m + 1e-12);
}
/** Hedef gürlüğe getirir, tepeleri yumuşak dizle sınırlar. Bir kez döner; tepe değeri verir. */
export function level(o: St, lufs: number, ceil = 0.8) { const g = Math.pow(10, (lufs - loudness(o)) / 20), k = ceil * 0.6, c = ceil - k; let p = 0; for (const d of [o.l, o.r]) for (let i = 0; i < o.n; i++) { let x = d[i] * g; const a = Math.abs(x); if (a > k) x = Math.sign(x) * (k + c * Math.tanh((a - k) / c)); d[i] = x; if (a > p) p = a; } return p; }
