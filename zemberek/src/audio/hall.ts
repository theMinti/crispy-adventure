// Konser salonu: sentezlenmiş tepki (erken yansımalar + frekansa bağlı sönüm) ve sahne yerleşimi. Özgün.
import { SEATS } from '../core/layout'; import type { SectionId } from '../core/types';

export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** RT60 ≈ 2.2 sn orta, basta ~2.6, tizde ~1.1: üç bandın ayrı sönümü. */
export function hallImpulse(ctx: BaseAudioContext, rt = 2.2): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * rt * 1.25), b = ctx.createBuffer(2, n, sr); const lpA = 1 - Math.exp(-2 * Math.PI * 320 / sr), lpB = 1 - Math.exp(-2 * Math.PI * 2600 / sr), lpC = 1 - Math.exp(-2 * Math.PI * 7500 / sr);
  for (let c = 0; c < 2; c++) {
    const r = rng(9176 + c * 331), d = b.getChannelData(c); let l = 0, m = 0, h = 0; const k = -6.9078 / sr; let eL = 1, eM = 1, eH = 1; const fL = Math.exp(k / (rt * 1.16)), fM = Math.exp(k / rt), fH = Math.exp(k / (rt * .5));
    const pre = .018 * sr, rise = .045 * sr;
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1; l += (w - l) * lpA; m += (w - m) * lpB; h += (w - h) * lpC; eL *= fL; eM *= fM; eH *= fH;
      const on = i < pre ? 0 : 1 - Math.exp(-(i - pre) / rise); d[i] = (l * 2.6 * eL + (m - l) * 1.05 * eM + (h - m) * .62 * eH) * on;
    }
    // erken yansımalar (yan duvar, tavan, arka)
    const T = [.0113, .0171, .0232, .0297, .0381, .0467, .0583, .0714], G = [.55, -.48, .5, .4, -.36, .33, .27, -.22];
    T.forEach((t, j) => { const p = Math.floor((t + (c ? .0017 : 0) * (j % 2 ? 1 : -.6) + r() * .0012) * sr); for (let q = 0; q < 26; q++) d[p + q] += G[j] * .5 * Math.sin(Math.PI * (q + .5) / 26) ** 2 * .32; });
    let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= g;
  }
  return b;
}
export interface Place { pan: [number, number]; dist: number; }
/** Bölümün iki yarısının açısı ve uzaklığı */
export function placeOf(s: SectionId): Place {
  const S = SEATS.filter(x => x.section === s); if (!S.length) return { pan: [0, 0], dist: 7 };
  const a = S.map(p => Math.atan2(p.x, -p.z)).sort((x, y) => x - y), h = Math.ceil(a.length / 2), avg = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length; const w = s === 'vc' || s === 'cb' ? .5 : .78, f = (x: number) => Math.max(-.72, Math.min(.72, Math.sin(x) * w));
  return { pan: [f(avg(a.slice(0, h))), f(avg(a.slice(-h)))], dist: avg(S.map(p => Math.hypot(p.x, p.z))) };
}
