// Ses tezgâhı için ölçüm: tepe, RMS, spektral ağırlık, süre, DC, NaN, parmak izi; dalga biçimi + spektrogram çizimi.
export interface Meas { name: string; v: number; dur: number; eff: number; peak: number; rms: number; dc: number; centroid: number; low: number; high: number; nan: number; clip: number; seam: number; fp: number[] }

export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let s = 2; s <= n; s <<= 1) { const a = -2 * Math.PI / s, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += s) { let cr = 1, ci = 0; for (let k = 0; k < s / 2; k++) { const p = i + k, q = p + s / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
/** Hann pencereli STFT genlikleri; [çerçeve][kutu] */
export function stft(d: Float32Array, N = 512, hop = 256): Float32Array[] {
  const out: Float32Array[] = [], w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  for (let p = 0; p < Math.max(1, d.length - N / 2); p += hop) { const re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) re[i] = (d[p + i] ?? 0) * w[i]; fft(re, im); const m = new Float32Array(N / 2); for (let i = 0; i < N / 2; i++) m[i] = Math.hypot(re[i], im[i]) / N * 4; out.push(m); }
  return out;
}
export function measure(name: string, v: number, b: AudioBuffer, loop = false): Meas {
  const d = b.getChannelData(0), sr = b.sampleRate; let peak = 0, e = 0, dc = 0, nan = 0, clip = 0; for (let c = 0; c < b.numberOfChannels; c++) { const x = b.getChannelData(c); for (let i = 0; i < x.length; i++) { const y = x[i]; if (!Number.isFinite(y)) { nan++; continue; } const a = Math.abs(y); if (a > peak) peak = a; if (a >= 0.999) clip++; if (!c) { e += y * y; dc += y; } } }
  const th = peak * 0.01; let end = d.length - 1; while (end > 0 && Math.abs(d[end]) < th) end--;
  const S = stft(d), N2 = S[0].length; let num = 0, den = 0, lo = 0, hi = 0; const bands = 16, fp = new Array<number>(bands * 6).fill(0);
  S.forEach((m, t) => { for (let i = 1; i < N2; i++) { const p = m[i] * m[i], f = i * sr / 2 / N2; num += p * f; den += p; if (f < 160) lo += p; if (f > 3000) hi += p; const bi = Math.min(bands - 1, Math.floor(Math.log2(f / 60) * bands / 8.1)), ti = Math.min(5, Math.floor(t / S.length * 6)); if (bi >= 0) fp[ti * bands + bi] += p; } });
  const lf = fp.map(x => Math.log10(x / (den || 1) + 1e-6)), mean = lf.reduce((a, x) => a + x, 0) / lf.length, nrm = Math.sqrt(lf.reduce((a, x) => a + (x - mean) ** 2, 0)) || 1;
  // döngü dikişi: son→ilk örnek sıçraması, ortalama komşu farkına oranı
  let df = 0; for (let i = 1; i < d.length; i++) df += Math.abs(d[i] - d[i - 1]); df /= d.length; const seam = loop ? Math.abs(d[0] - d[d.length - 1]) / (df || 1) : 0;
  return { name, v, dur: b.duration, eff: end / sr, peak, rms: Math.sqrt(e / d.length), dc: dc / d.length, centroid: num / (den || 1), low: lo / (den || 1), high: hi / (den || 1), nan, clip, seam, fp: lf.map(x => (x - mean) / nrm) };
}
export const similarity = (a: Meas, b: Meas): number => a.fp.reduce((s, x, i) => s + x * b.fp[i], 0);

const HEAT = (t: number): [number, number, number] => { t = Math.max(0, Math.min(1, t)); return [Math.min(255, 700 * t * t * (1.2 - t * 0.4)), 255 * Math.pow(t, 1.9), 255 * (t < 0.35 ? t * 1.6 : 0.56 - (t - 0.35) * 0.75 + (t > 0.85 ? (t - 0.85) * 5 : 0))]; };
/** Hücre: üstte dalga biçimi, altta log-frekans spektrogram (60 Hz–16 kHz, 70 dB) */
export function drawCell(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: AudioBuffer, label: string): void {
  const d = b.getChannelData(0), wh = Math.round(h * 0.28), sh = h - wh - 14; c.fillStyle = '#101214'; c.fillRect(x, y, w, h); c.fillStyle = '#d8cfb8'; c.font = '11px monospace'; c.fillText(`${label}  ${b.duration.toFixed(2)}s`, x + 3, y + 11);
  c.fillStyle = '#e6b13c'; for (let i = 0; i < w; i++) { let mn = 1, mx = -1; const a = Math.floor(i / w * d.length), z = Math.max(a + 1, Math.floor((i + 1) / w * d.length)); for (let k = a; k < z; k++) { if (d[k] < mn) mn = d[k]; if (d[k] > mx) mx = d[k]; } const m = y + 14 + wh / 2; c.fillRect(x + i, m - mx * wh / 2, 1, Math.max(1, (mx - mn) * wh / 2)); }
  const N = 1024, hop = Math.max(64, Math.floor(d.length / w)), S = stft(d, N, hop), im = c.createImageData(w, sh); let top = 1e-6; for (const m of S) for (const v of m) if (v > top) top = v;
  for (let i = 0; i < w; i++) { const m = S[Math.min(S.length - 1, Math.floor(i / w * S.length))]; for (let j = 0; j < sh; j++) { const f = 60 * Math.pow(16000 / 60, 1 - j / sh), k = Math.min(N / 2 - 1, f / (b.sampleRate / N)), k0 = Math.floor(k), v = m[k0] + ((m[k0 + 1] ?? 0) - m[k0]) * (k - k0), [r, g, bl] = HEAT(1 + 20 * Math.log10(v / top + 1e-9) / 70), o = (j * w + i) * 4; im.data[o] = r; im.data[o + 1] = g; im.data[o + 2] = bl; im.data[o + 3] = 255; } }
  c.putImageData(im, x, y + 14 + wh); c.fillStyle = '#ffffff30'; for (const f of [100, 1000, 10000]) c.fillRect(x, y + 14 + wh + sh * (1 - Math.log(f / 60) / Math.log(16000 / 60)), w, 1);
}
