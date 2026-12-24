// VANİLYA SOKAĞI — küçük kafe topluluğu: her çalgı birkaç notada örneklenir, aradaki perdeler çalma hızıyla elde edilir.
import { K, Svf, TAU, clamp, hash, loudness, mtof, rng, type F32, type Pcm } from './dsp';
export type Inst = 'ep' | 'gtr' | 'bass' | 'clar' | 'acc' | 'cel' | 'perc';
export type Perc = 'kick' | 'sweep' | 'tap' | 'rim' | 'shaker' | 'tri' | 'dum' | 'tek';
export const SRM = 32000;
/** örneklenen notalar */
export const NOTES: Record<Exclude<Inst, 'perc'>, number[]> = { ep: [46, 50, 54, 58, 62, 66, 70, 74, 78, 82], gtr: [45, 49, 53, 57, 61, 65, 69, 73, 77, 81], bass: [28, 32, 36, 40, 44, 48], clar: [53, 57, 61, 65, 69, 73, 77, 81], acc: [53, 57, 61, 65, 69, 73, 77, 81], cel: [65, 70, 75, 80, 85, 90] };
export const PERC: Perc[] = ['kick', 'sweep', 'tap', 'rim', 'shaker', 'tri', 'dum', 'tek'];
/** her çalgının hedef düzeyi (dB) */
const LV: Record<Exclude<Inst, 'perc'>, number> = { ep: -20, gtr: -20, bass: -19, clar: -21, acc: -22, cel: -22 };

const TB = 2048; /** Harmonik genliklerinden tek çevrimlik dalga tablosu */
function table(h: number[]): F32 { const t = new Float32Array(TB + 1); h.forEach((a, i) => { const w = TAU * (i + 1) / TB, p = i * i * 0.9; for (let j = 0; j <= TB; j++) t[j] += a * Math.sin(w * j + p); }); return t; }
const read = (t: F32, ph: number): number => { const x = (ph - Math.floor(ph)) * TB, i = x | 0; return t[i] + (t[i + 1] - t[i]) * (x - i); };
/** f0'a göre bant sınırlı harmonik listesi */
const harm = (f: number, amp: (n: number, fr: number) => number, top = 7000): number[] => { const o: number[] = []; for (let n = 1; n * f < top && n < 40; n++) o.push(amp(n, n * f)); return o; };
const bump = (f: number, c: number, w: number) => Math.exp(-(((f - c) / w) ** 2));

function pluck(sr: number, dur: number, f: number, r: () => number, o: { pos: number; soft: number; damp: number; t60: number }): F32 { // genişletilmiş Karplus–Strong: kesirli gecikme (allpass) + iki noktalı kayıp süzgeci
  const n = Math.round(sr * dur), out = new Float32Array(n), P = sr / f, S = o.damp, N = Math.floor(P - S - 0.1), fr = P - S - N, C = (1 - fr) / (1 + fr), d = new Float32Array(N), g = 10 ** (-3 / (f * o.t60)); let lp = 0;
  for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { lp += ((r() * 2 - 1) - lp) * o.soft; d[i] = lp; } let m = 0; for (const v of d) m += v; m /= N; const q = Math.max(1, Math.round(N * o.pos)), e = d.map((v, i) => (v - m) - 0.9 * (d[(i + N - q) % N] - m)); d.set(e);
  let i = 0, x1 = 0, a1 = 0, y1 = 0; for (let k = 0; k < n; k++) { const x = d[i]; out[k] = x; const l = ((1 - S) * x + S * x1) * g; x1 = x; const y = C * l + a1 - C * y1; a1 = l; y1 = y; d[i] = y; if (++i >= N) i = 0; } return out;
}
export function renderNote(inst: Exclude<Inst, 'perc'>, m: number): Pcm {
  const f = mtof(m), r = rng(hash(inst) + m * 131), sr = SRM, hi = clamp((m - 45) / 40);
  const mk = (dur: number): K => new K(sr, dur, 1, r, false); let k: K;
  if (inst === 'ep') { // yumuşak elektro piyano: çatal (1:1 FM) + kısa çan tını + hafif çekiç
    k = mk(3 - hi * 0.9); const t1 = 1.15 - hi * 0.6, I = 1.35 - hi * 0.5; k.ev(0, k.dur, t => { const w = TAU * f * t, e = Math.exp(-t / t1) * 0.75 + 0.25 * Math.exp(-t / (t1 * 0.25)); return (Math.sin(w + I * Math.exp(-t / 0.5) * Math.sin(w) + 0.08 * Math.sin(w * 0.5)) * e + 0.075 * Math.sin(w * 7.02 + 0.4 * Math.sin(w)) * Math.exp(-t / 0.09) + 0.05 * Math.sin(w * 2.003) * Math.exp(-t / 0.6)) * clamp(t / 0.003) * (1 - 0.1 * (0.5 - 0.5 * Math.cos(TAU * 4.6 * t)) * clamp(t * 2)); }, 0.5); k.puff(0, { a: 0.001, d: 0.014, f: 700, g: 0.06 });
  } else if (inst === 'gtr' || inst === 'bass') {
    const b = inst === 'bass'; k = mk(b ? 1.9 : 2.5 - hi * 0.7); const s = pluck(sr, k.dur, f, r, b ? { pos: 0.22, soft: 0.24, damp: 0.38, t60: 2.4 } : { pos: 0.17, soft: 0.46 + hi * 0.2, damp: 0.3, t60: 2.7 - hi * 1.1 }); // gövde: hava ve tahta rezonansları
    const A = new Svf(sr, b ? 95 : 118, 2.2), B = new Svf(sr, b ? 210 : 235, 2.4), C = new Svf(sr, b ? 1100 : 3600, 0.6); let i = 0; k.ev(0, k.dur, t => { const x = s[i++]; A.step(x); B.step(x); C.step(x); return (C.lo + 0.5 * A.bp + 0.45 * B.bp + (b ? 0.8 * Math.exp(-t / 0.7) * Math.sin(TAU * f * t) * 0.32 : 0)) * clamp(t / 0.0015); }, 0.5); k.puff(0, { a: 0.0015, d: b ? 0.03 : 0.015, f: b ? 320 : 850, q: 0.8, g: b ? 0.12 : 0.05 });
  } else if (inst === 'clar') { // klarnete yakın: tek harmonikler baskın, geç başlayan titreşim, soluk
    k = mk(3.3); const br = 1 - hi * 0.4, T = table(harm(f, (n, q) => (n & 1 ? 1 : 0.12 + 0.25 * hi) / n ** (0.85 + hi * 0.45) * (1 + 0.6 * bump(q, 1500, 600)) * (q > 2600 ? 0.4 : 1) * (n > 1 ? br : 1), 5200)), Tq = table([1, 0.04, 0.16 * br]), nz = new Svf(sr, f * 2.5, 1.2); let ph = 0; k.ev(0, k.dur, t => { const v = clamp((t - 0.3) / 0.5); ph += f * (1 + 0.0055 * v * Math.sin(TAU * 5.1 * t) - 0.012 * Math.exp(-t / 0.025)) / sr; const e = 1 - Math.exp(-t / 0.03), br2 = e * e * (0.8 + 0.2 * v); nz.step(r() * 2 - 1); return (read(Tq, ph) * (1 - br2) + read(T, ph) * br2) * e * (1 + 0.05 * v * Math.sin(TAU * 5.1 * t - 0.6)) + nz.bp * 0.018 * (1 + 2.5 * Math.exp(-t / 0.04)); }, 0.4);
  } else if (inst === 'acc') { // akordeon: üç dilli hafif musette, körük atağı
    k = mk(3.3); const T = table(harm(f, (n, q) => (1 / n ** 1.12) * (0.55 + 0.9 * bump(q, 900, 700) + 0.5 * bump(q, 2300, 700)) * (q > 3200 ? 0.35 : 1), 6000)); const c = [1, 2 ** (7 / 1200), 2 ** (-6 / 1200)], p = [0, 0.37, 0.71]; k.ev(0, k.dur, t => { let s = 0; for (let i = 0; i < 3; i++) { p[i] += f * c[i] / sr; s += read(T, p[i]) * [0.5, 0.32, 0.3][i]; } return s * (1 - Math.exp(-t / 0.045)) * (0.86 + 0.14 * Math.exp(-t / 0.2)); }, 0.35);
  } else { k = mk(2.1 - hi * 0.5); const t1 = 0.6 - hi * 0.25; for (const [q, g, d] of [[1, 1, 1], [2.004, 0.2, 0.55], [3.01, 0.12, 0.35], [5.2, 0.06, 0.12]]) k.ping(0, f * q, t1 * d, g * 0.4); k.puff(0, { a: 0.001, d: 0.01, f: 2200, g: 0.035 }); }
  return level(k, LV[inst]);
}
function level(k: K, lv: number): Pcm { const p: Pcm = { sr: k.sr, ch: k.ch }, d = k.ch[0]; let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); const g = Math.min(10 ** ((lv - loudness(p)) / 20), 0.8 / pk), fo = k.sr * 0.08 | 0; for (let i = 0; i < d.length; i++) d[i] *= g * Math.min(1, (d.length - i) / fo); return p; }
export function renderPerc(id: Perc): Pcm {
  const r = rng(hash(id)), mk = (d: number): K => new K(SRM, d, 1, r, false); let k: K, lv = -28;
  switch (id) {
    case 'kick': k = mk(0.3); { let ph = 0; k.ev(0, 0.28, t => { ph += TAU * (54 + 46 * Math.exp(-t / 0.02)) / SRM; return Math.sin(ph) * Math.exp(-t / 0.07) * clamp(t / 0.003); }, 0.6); } k.puff(0, { a: 0.002, d: 0.02, f: 420, g: 0.1 }); lv = -25; break;
    case 'sweep': k = mk(0.62); k.puff(0, { a: 0.2, d: 0.4, f: 2600, f1: 3900, q: 0.5, g: 0.4, grit: 0.25 }); lv = -34; break;
    case 'tap': k = mk(0.24); k.puff(0, { a: 0.0015, d: 0.13, f: 3000, q: 0.5, g: 0.45 }); k.ping(0, 205, 0.02, 0.18); lv = -31; break;
    case 'rim': k = mk(0.12); k.modal(0, 640, [1, 2.7, 4.2], 0.012, 0.5); k.puff(0, { d: 0.012, f: 1900, g: 0.25 }); lv = -31; break;
    case 'shaker': k = mk(0.13); k.puff(0, { a: 0.022, d: 0.075, f: 6200, q: 0.8, g: 0.4, grit: 0.5 }); lv = -36; break;
    case 'tri': k = mk(1.3); for (const [f, g] of [[2480, 0.4], [4130, 0.5], [5870, 0.3], [8210, 0.14]]) k.ping(0, f, 0.26, g * 0.3); lv = -36; break;
    case 'dum': k = mk(0.4); k.ping(0, 98, 0.085, 0.7); k.ping(0, 171, 0.035, 0.2); k.puff(0, { a: 0.002, d: 0.02, f: 500, g: 0.15 }); lv = -26; break;
    default: k = mk(0.16); k.modal(0, 610, [1, 1.62, 2.4, 3.4], 0.02, 0.35, { tilt: 0.5 }); k.puff(0, { a: 0.0006, d: 0.02, f: 2700, q: 0.7, g: 0.35 }); lv = -31;
  } return level(k, lv);
}
