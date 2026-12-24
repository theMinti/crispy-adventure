// VANİLYA SOKAĞI — sevimli, anlamsız heceli müşteri konuşması. Kaynak-süzgeç modeli: yumuşak gırtlak darbesi → art arda formant rezonatörleri + soluk ve sürtünme gürültüsü.
import { TAU, clamp, type K } from './dsp';
/** f0: temel perde Hz, fs: gırtlak boyu (formant ölçeği), br: soluk, sp: konuşma hızı */
export interface Speaker { f0: number; fs: number; br: number; sp: number; vib: number }
export function speaker(r: () => number): Speaker { const deep = r() < 0.38; return { f0: deep ? 118 + r() * 52 : 205 + r() * 105, fs: deep ? 0.92 + r() * 0.1 : 1.08 + r() * 0.16, br: 0.03 + r() * 0.07, sp: 0.88 + r() * 0.3, vib: 0.008 + r() * 0.012 }; }
const V: Record<string, [number, number, number]> = { a: [780, 1300, 2550], e: [520, 1900, 2600], ı: [390, 1450, 2450], i: [310, 2250, 2950], o: [490, 900, 2450], ö: [440, 1520, 2300], u: [345, 820, 2300], ü: [310, 1780, 2280], m: [260, 1050, 2200], n: [270, 1550, 2500], l: [360, 1250, 2600], y: [280, 2200, 2900], r: [340, 1450, 2150], v: [300, 900, 2250], b: [280, 850, 2250], d: [280, 1700, 2600], g: [280, 1900, 2300], h: [600, 1500, 2550], s: [300, 1600, 2600] };
const CD: Record<string, [d: number, amp: number, asp: number, fric: number]> = { m: [0.075, 0.5, 0, 0], n: [0.06, 0.5, 0, 0], l: [0.055, 0.6, 0, 0], y: [0.05, 0.62, 0, 0], r: [0.035, 0.3, 0, 0], v: [0.05, 0.4, 0.1, 0], b: [0.05, 0.1, 0, 0], d: [0.045, 0.1, 0, 0], g: [0.05, 0.08, 0, 0], h: [0.06, 0.12, 0.9, 0], s: [0.075, 0, 0, 0.5] };
/** Hece: yazı (ör. "me", "lün"), ünlü süresi, başlangıç/bitiş perde çarpanı, şiddet; sus: ardından bekleme */
export interface Syl { s: string; d: number; p: number; p1?: number; g?: number; sus?: number }
export function speak(k: K, t0: number, sp: Speaker, syl: Syl[], g = 1, pan = 0): number {
  interface Seg { t: number; f: [number, number, number]; a: number; asp: number; fr: number; p: number }
  const seg: Seg[] = [], burst: [number, string][] = []; let t = 0;
  for (const y of syl) {
    const L = [...y.s], vi = L.findIndex(c => 'aeıioöuü'.includes(c)); L.forEach((c, i) => {
      const f = V[c] ?? V.a, x = CD[c], gg = y.g ?? 1; if (x) { const nv = V[L[i + 1]] ?? f; seg.push({ t, f: c === 'h' ? nv : f, a: x[1] * gg, asp: x[2] * gg, fr: x[3] * gg, p: i < vi || vi < 0 ? y.p : y.p1 ?? y.p }); if ('bdg'.includes(c)) burst.push([t + x[0] / sp.sp, c]); t += (vi < 0 ? y.d : x[0]) / sp.sp; } // ünlüsüz hece ("m") uzun mırıltıdır
      else { const d = y.d / sp.sp / 3; for (let j = 0; j < 3; j++) seg.push({ t: t + j * d, f, a: gg * [0.95, 1, 0.72][j], asp: 0.05, fr: 0, p: y.p + ((y.p1 ?? y.p) - y.p) * j / 2 }); t += d * 3; }
    });
    if (y.sus) { seg.push({ t, f: seg[seg.length - 1].f, a: 0, asp: 0, fr: 0, p: y.p1 ?? y.p }); t += y.sus / sp.sp; }
  }
  const end = t; seg.push({ t: end, f: seg[seg.length - 1].f, a: 0, asp: 0, fr: 0, p: seg[seg.length - 1].p * 0.96 });
  const sr = k.sr, R4 = [0, 0, 0, 3500 * sp.fs], BW = [75, 95, 150, 260], A = [0, 0, 0, 0], B = [0, 0, 0, 0], C = [0, 0, 0, 0], y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0]; let f1 = seg[0].f[0], f2 = seg[0].f[1], f3 = seg[0].f[2], a = 0, asp = 0, fr = 0, p = seg[0].p, si = 0, ph = 0, c = 0, wob = 0, n1 = 0, n2 = 0, src1 = 0, pe = 0;
  k.ev(t0, end + 0.09, x => {
    if ((c++ & 31) === 0) {
      while (si < seg.length - 1 && seg[si + 1].t <= x) si++; const s = seg[si], q = 1 - Math.exp(-32 / sr / 0.02), qa = 1 - Math.exp(-32 / sr / 0.013); f1 += (s.f[0] - f1) * q; f2 += (s.f[1] - f2) * q; f3 += (s.f[2] - f3) * q; a += (s.a - a) * qa; asp += (s.asp - asp) * qa; fr += (s.fr - fr) * qa; p += (s.p - p) * q * 0.6; wob += (k.r() - 0.5 - wob) * 0.08;
      R4[0] = f1 * sp.fs; R4[1] = f2 * sp.fs; R4[2] = f3 * sp.fs; for (let i = 0; i < 4; i++) { const r = Math.exp(-Math.PI * BW[i] / sr); C[i] = -r * r; B[i] = 2 * r * Math.cos(TAU * R4[i] / sr); A[i] = 1 - B[i] - C[i]; }
    }
    ph += sp.f0 * p * (1 + sp.vib * Math.sin(TAU * 5.3 * x) + wob * 0.05) / sr; if (ph >= 1) ph -= 1; const oq = 0.62, z = ph / oq, fl = ph < oq ? 6.75 * z * z * (1 - z) : 0, w = k.r() * 2 - 1; // gırtlak akışı: kübik darbe
    const dfl = (fl - src1) * sr / (sp.f0 * 14); src1 = fl; pe += (dfl - pe) * 0.22; let v = (dfl * 2.6 - pe * 1.6) * a + w * (asp * 0.35 + sp.br * a * (0.3 + fl)); for (let i = 0; i < 4; i++) { const o = A[i] * v + B[i] * y1[i] + C[i] * y2[i]; y2[i] = y1[i]; y1[i] = o; v = o; }
    const hp = w - n1; n1 = w; n2 = n2 * 0.35 + hp * 0.65; return v + n2 * fr * 0.1;
  }, g, pan);
  for (const [bt, b] of burst) k.puff(t0 + bt, { a: 0.001, d: 0.018, f: b === 'b' ? 700 : b === 'd' ? 2800 : 1700, q: 0.9, g: 0.12 * g, pan });
  return end;
}
const CON = ['m', 'n', 'l', 'y', 'b', 'd', 'g', 'r', 'v', 'h', 's', ''], VOW = 'aeıioöuüaei';
/** Rastgele cümle: eğimli tonlama, arada vurgulu hece, sonunda düşüş ya da soru yükselişi */
export function babble(r: () => number, n: number): Syl[] { const ask = r() < 0.4, o: Syl[] = []; for (let i = 0; i < n; i++) { const x = i / Math.max(1, n - 1), last = i === n - 1, acc = !last && r() < 0.28, p = 1.12 - 0.22 * x + (r() - 0.5) * 0.1 + (acc ? 0.2 : 0); o.push({ s: CON[r() * CON.length | 0] + VOW[r() * VOW.length | 0] + (r() < 0.2 ? 'nml'[r() * 3 | 0] : ''), d: last ? 0.17 : 0.075 + r() * 0.045 + (acc ? 0.04 : 0), p: last && ask ? 1.08 : p, p1: last ? (ask ? 1.42 : 0.82) : p * (0.97 + r() * 0.06), g: acc ? 1.1 : 0.85 + r() * 0.15, sus: !last && r() < 0.12 ? 0.07 : 0 }); } return o; }
export const LINES: Record<'hello' | 'happy' | 'sad', Syl[][]> = {
  hello: [[{ s: 'me', d: 0.1, p: 1 }, { s: 'la', d: 0.12, p: 1.12, p1: 1.3 }, { s: 'bo', d: 0.2, p: 1.34, p1: 0.98 }], [{ s: 'he', d: 0.1, p: 1.2 }, { s: 'yo', d: 0.26, p: 1.42, p1: 1.02 }], [{ s: 'i', d: 0.08, p: 1 }, { s: 'yi', d: 0.1, p: 1.18 }, { s: 'lün', d: 0.13, p: 1.28 }, { s: 'le', d: 0.17, p: 1.12, p1: 0.92 }]],
  happy: [[{ s: 'm', d: 0.3, p: 1.05, p1: 1.4, g: 1.2 }, { s: 'ma', d: 0.28, p: 1.5, p1: 1.05 }], [{ s: 'hi', d: 0.07, p: 1.5, p1: 1.4, sus: 0.03 }, { s: 'hi', d: 0.07, p: 1.42, p1: 1.32, sus: 0.03 }, { s: 'hi', d: 0.1, p: 1.3, p1: 1.15 }], [{ s: 'o', d: 0.13, p: 1.1, p1: 1.35 }, { s: 'le', d: 0.09, p: 1.45 }, { s: 'ya', d: 0.26, p: 1.55, p1: 1.12 }]],
  sad: [[{ s: 'hm', d: 0.24, p: 1, p1: 0.86, sus: 0.06 }, { s: 'o', d: 0.3, p: 0.95, p1: 0.72 }], [{ s: 'a', d: 0.16, p: 1.12, p1: 1 }, { s: 'vu', d: 0.32, p: 0.94, p1: 0.7 }], [{ s: 'ne', d: 0.12, p: 1.02 }, { s: 'yu', d: 0.12, p: 0.92 }, { s: 'mü', d: 0.26, p: 0.86, p1: 0.7 }]],
};
