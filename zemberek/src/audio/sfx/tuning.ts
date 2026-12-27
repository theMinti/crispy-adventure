// Orkestra akordu. Özgün: gövde rezonanslı eklemeli dalga tabloları + birkaç "icracı"nın ayrı perde/genlik gezinmesi.
// Akordu inandıran şey: yanlış başlayıp yerine kayan perdeler, çift telde beşlinin vuruları, aralara serpilen kısa pasajlar.
import { Biquad, Noise, Rng, St, fade, mix, scratch, smooth, wander } from './dsp';
import type { Gen } from './crowd';

type InstId = 'vn' | 'va' | 'vc' | 'cb' | 'ob' | 'cl' | 'fl' | 'bn' | 'hn' | 'tp';
interface Inst { res: [number, number, number][]; tilt: number; odd?: number; max: number; at: number; rel: number; vib: number; noise: number; nf: number; pan: number; g: number; }
// res: [Hz, kazanç, oktav cinsinden genişlik]
const I: Record<InstId, Inst> = {
  vn: { res: [[280, .7, .2], [460, 1.1, .25], [560, .8, .2], [1000, .5, .4], [2600, 1.3, .7]], tilt: .92, max: 32, at: .09, rel: .14, vib: .0032, noise: .05, nf: 3400, pan: -.5, g: 1 },
  va: { res: [[220, .9, .25], [370, 1, .25], [600, .8, .3], [1700, .7, .7]], tilt: 1, max: 32, at: .1, rel: .15, vib: .003, noise: .05, nf: 2600, pan: .15, g: 1 },
  vc: { res: [[105, .8, .3], [185, 1.1, .3], [400, .8, .4], [1300, .7, .8]], tilt: 1.02, max: 36, at: .11, rel: .18, vib: .003, noise: .045, nf: 1900, pan: .45, g: 1.05 },
  cb: { res: [[70, .9, .4], [120, 1, .4], [260, .6, .5], [800, .4, .8]], tilt: 1.2, max: 36, at: .15, rel: .22, vib: .0015, noise: .05, nf: 1200, pan: .7, g: 1.1 },
  ob: { res: [[1050, 2.6, .5], [2800, 1.5, .45]], tilt: .85, max: 20, at: .045, rel: .07, vib: .0035, noise: .008, nf: 4000, pan: .05, g: .75 },
  cl: { res: [[1500, .8, .7]], tilt: 1.05, odd: .1, max: 18, at: .04, rel: .07, vib: 0, noise: .012, nf: 2500, pan: .2, g: .8 },
  fl: { res: [[800, .8, .8]], tilt: 1.9, max: 8, at: .05, rel: .08, vib: .005, noise: .06, nf: 2600, pan: -.15, g: .85 },
  bn: { res: [[480, 2.4, .5], [1200, .7, .5]], tilt: 1.05, max: 24, at: .05, rel: .08, vib: .002, noise: .012, nf: 1500, pan: .3, g: .8 },
  hn: { res: [[340, 1.4, .8]], tilt: 1.75, max: 14, at: .07, rel: .13, vib: 0, noise: .01, nf: 1200, pan: -.6, g: .9 },
  tp: { res: [[1200, 1.4, .8], [2400, .8, .6]], tilt: 1.1, max: 18, at: .035, rel: .08, vib: .002, noise: .008, nf: 3000, pan: .55, g: .55 },
};
const T = 1024, SIN = new Float32Array(T); for (let i = 0; i < T; i++) SIN[i] = Math.sin(2 * Math.PI * i / T);
const cache = new Map<string, [Float32Array, Float32Array]>();
/** [koyu, parlak] tek dönem tablolar; genlik gezinmesiyle arası karışır (yay basıncı) */
function tables(id: InstId, midi: number, sr: number) {
  const key = id + midi, c = cache.get(key); if (c) return c; const s = I[id], f = 440 * Math.pow(2, (midi - 69) / 12), mk = (tilt: number) => { const t = new Float32Array(T + 1); let e = 0; for (let h = 1; h <= s.max && h * f < Math.min(9000, sr * .45); h++) { let b = .32; for (const [rf, rg, rw] of s.res) { const o = Math.log2(h * f / rf) / rw; b += rg * Math.exp(-o * o); } const a = b / Math.pow(h, tilt) * (s.odd !== undefined && h % 2 === 0 ? s.odd + h * .03 : 1), ph = (h * h * 97) % T; e += a * a; for (let i = 0; i < T; i++) t[i] += a * SIN[(i * h + ph) & (T - 1)]; } e = 1 / Math.sqrt(e); for (let i = 0; i < T; i++) t[i] *= e; t[T] = t[0]; return t; };
  const r: [Float32Array, Float32Array] = [mk(s.tilt + .55), mk(s.tilt)]; cache.set(key, r); return r;
}
interface Tone { /** başlangıçtaki kayma (sent) ve düzelme süresi */ off?: number; fix?: number; players?: number; spread?: number; pan?: number; at?: number; rel?: number; vib?: number; }
function tone(o: St, g: Rng, id: InstId, t: number, dur: number, midi: number, vel: number, x: Tone = {}) {
  const s = I[id], sr = o.sr, [dk, br] = tables(id, midi, sr), P = x.players ?? 1, n = Math.round((dur + (x.rel ?? s.rel)) * sr), at = x.at ?? s.at, rel = x.rel ?? s.rel, C = 64, f = 440 * Math.pow(2, (midi - 69) / 12), pan = x.pan ?? s.pan;
  for (let p = 0; p < P; p++) {
    const d = scratch(n), nz = new Noise(g.i(1e9)), wp = wander(g, sr / C, 3.1), wa = wander(g, sr / C, 5.5), wf = wander(g, sr / C, 19), vr = g.r(5, 6.1), vp = g.f(), cents = P > 1 ? g.n() * (x.spread ?? 5) : 0, off = (x.off ?? 0) * (P > 1 ? g.r(.6, 1.4) : 1), fix = x.fix ?? .8, late = P > 1 ? g.f() * .05 : 0, vib = x.vib ?? s.vib; let ph = g.f() * T, inc = 0, a = 0, b = 0, lp = 0; const kl = 1 - Math.exp(-6.2832 * s.nf / sr), kh = 1 - Math.exp(-6.2832 * s.nf * .3 / sr); let hp = 0;
    for (let i = 0; i < n; i += C) {
      const q = i / sr, ed = Math.min(C, n - i), env = smooth(late, late + at, q) * (1 - smooth(dur, dur + rel, q)), A = env * (.74 + .4 * wa() + .1 * wf()), dc = cents + off * Math.pow(1 - Math.min(1, q / fix), 1.6) + (wp() - .5) * 9, F = f * Math.pow(2, dc / 1200) * (1 + vib * smooth(.15, .6, q) * Math.sin(6.2832 * (vr * q + vp))), i1 = F * T / sr, B = Math.min(1, A * (.35 + vel * .65)), di = i ? (i1 - inc) / C : 0, da = (A - a) / C, db = (B - b) / C; if (!i) inc = i1;
      const nb = s.noise * (1 + 3 * Math.exp(-q * 22)); for (let j = 0; j < ed; j++) { ph += inc; if (ph >= T) ph -= T; inc += di; a += da; b += db; const k = ph | 0, u = ph - k, y0 = dk[k] + (dk[k + 1] - dk[k]) * u, y1 = br[k] + (br[k + 1] - br[k]) * u, w = nz.n(); lp += kl * (w - lp); hp += kh * (lp - hp); d[i + j] = (y0 + (y1 - y0) * b + (lp - hp) * nb * 6) * a; }
    }
    mix(o, d, n, t, vel * s.g / Math.sqrt(P), pan + (P > 1 ? g.r(-.18, .18) : 0));
  }
}
const run = (o: St, g: Rng, id: InstId, t: number, step: number, notes: readonly number[], vel: number, x: Tone = {}, leg = .95) => { for (const m of notes) { if (m) tone(o, g, id, t, step * leg * g.r(.9, 1.05), m, vel * g.r(.8, 1.1), { at: .018, rel: .05, vib: 0, ...x }); t += step * g.r(.94, 1.06); } return t; };
/** Timpanist perdeyi yoklar: parmak ucuyla iki hafif vuruş, pedal kayması. */
function timp(o: St, g: Rng, t: number, f0: number, f1: number, vel: number) { const n = Math.round(o.sr * 1.3), d = scratch(n), R = [1, 1.5, 1.99, 2.44], ph = [0, 0, 0, 0]; for (let i = 0; i < n; i++) { const q = i / o.sr, f = f0 + (f1 - f0) * smooth(.25, .75, q); let y = 0; for (let k = 0; k < 4; k++) { ph[k] += f * R[k] / o.sr; y += Math.sin(6.2832 * ph[k]) * Math.exp(-q * (3 + k * 1.3)) * [1, .6, .35, .2][k]; } d[i] = y * Math.min(1, q * 220); } mix(o, d, n, t, vel, -.3); }

const D = 14;
/** Kesintisiz gövde (14 sn döngü): herkes kendi telini, kendi pasajını çalıyor. */
export function* tuningBody(g: Rng, sr: number): Gen {
  const o = new St(sr, D, true); cache.clear();
  // Yaylı grupları: açık tel çiftleri (beşli), çoğu La merkezli
  const str: [InstId, number, [number, number][], number][] = [['vn', -.75, [[69, 76], [62, 69], [69, 69], [55, 62]], .62], ['vn', -.5, [[69, 69], [69, 76], [62, 69]], .6], ['vn', -.28, [[62, 69], [55, 62], [69, 76]], .5], ['va', .12, [[62, 69], [57, 57], [55, 62], [48, 55]], .55], ['vc', .42, [[50, 57], [57, 57], [43, 50], [36, 43]], .62], ['vc', .58, [[57, 57], [45, 45], [50, 57]], .5], ['cb', .8, [[33, 33], [38, 38], [28, 33]], .5]];
  for (const [id, pan, pairs, v] of str) { const t0 = g.r(0, D), end = t0 + D; let t = t0, k = g.i(3); while (t < end - .5) { const [a, b] = pairs[k++ % pairs.length], d = Math.min(g.r(1, 2.1), end - t), vel = v * g.r(.6, 1.05), off = g.r(-34, 26); tone(o, g, id, t, d, a, vel * .85, { players: a === b ? 2 : 1, pan, off: a === b ? off * .5 : off, fix: d * .7 }); if (a !== b) tone(o, g, id, t + g.r(0, .15), d - .1, b, vel * .8, { pan: pan + .1, off: -off * .4, fix: d * .5 }); t += d + (g.f() < .3 ? g.r(.35, .9) : g.r(.02, .16)); yield; } }
  // Üflemeliler: La'yı alır, bırakır
  for (const [id, m, t, d, v] of [['ob', 69, .4, 2.6, .5], ['ob', 69, 7.6, 2.2, .42], ['cl', 69, 2.1, 2.3, .36], ['cl', 57, 9.4, 1.9, .4], ['fl', 81, 3.7, 1.9, .3], ['fl', 69, 10.9, 1.8, .36], ['bn', 57, 1.3, 2.2, .4], ['bn', 45, 8.6, 2.4, .42], ['hn', 57, 4.9, 2.1, .46], ['hn', 64, 6.2, 1.7, .36], ['tp', 69, 5.6, 1.5, .34], ['hn', 57, 12.1, 1.7, .4]] as [InstId, number, number, number, number][]) { tone(o, g, id, t, d, m, v, { off: g.r(-22, 18), fix: .7 }); yield; }
  // Kısa pasajlar (özgün parmak ısıtmaları)
  run(o, g, 'cl', 5.05, .095, [52, 57, 61, 64, 69, 73, 76, 73, 69, 64, 61, 57], .34); yield;
  run(o, g, 'fl', 8.2, .085, [74, 76, 78, 79, 81, 83, 85, 86, 88, 86, 85, 83, 81], .3); run(o, g, 'fl', 1.0, .075, [81, 83, 81, 83, 81, 83, 81, 83, 81, 79, 78], .22); yield;
  run(o, g, 'vn', 3.05, .11, [62, 64, 66, 67, 69, 71, 73, 74, 76, 74, 73, 71, 69], .36, { pan: -.85 }); run(o, g, 'vn', 11.2, .13, [81, 0, 76, 0, 73, 0, 69, 0, 64, 69], .32, { pan: -.4 }, .6); yield;
  run(o, g, 'vc', 9.9, .17, [38, 45, 50, 54, 57, 54, 50, 45], .4, { pan: .6 }); run(o, g, 'va', 6.6, .14, [48, 50, 52, 53, 55, 57, 59, 60], .3, { pan: .2 }); yield;
  run(o, g, 'bn', 11.6, .15, [45, 47, 49, 50, 52, 0, 45], .36, {}, .7); run(o, g, 'ob', 4.1, .12, [74, 73, 71, 69, 71, 69], .3); run(o, g, 'tp', 12.6, .16, [57, 62, 66, 69], .26, {}, .8); run(o, g, 'hn', 2.7, .24, [57, 61, 64], .32); yield;
  timp(o, g, 6.0, 108, 110, .3); timp(o, g, 6.5, 108, 110, .24); timp(o, g, 13.1, 143, 146.8, .24); return o;
}
/** Bir kerelik akort: obua La verir, yaylılar eklenir, gövde kabarır, dağılıp susar. */
export function* tuningShot(g: Rng, sr: number, body: St): Gen {
  const L = 14.5, o = new St(sr, L); tone(o, g, 'ob', .15, 3.6, 69, .62, { off: 0, vib: .003 }); yield;
  tone(o, g, 'vn', 1.75, 2.6, 69, .5, { players: 4, off: -24, fix: 1.1, pan: -.6, at: .35 }); tone(o, g, 'va', 2.3, 2.3, 57, .42, { players: 2, off: 16, fix: .9, pan: .15, at: .3 }); yield; tone(o, g, 'vc', 2.6, 2.4, 57, .45, { players: 2, off: -14, pan: .45, at: .3 }); tone(o, g, 'cl', 2.0, 2, 69, .28, { off: -10 }); yield;
  const n = body.n, off = Math.round(1.1 * sr); let e = 0; for (let i = Math.round(2.4 * sr), n1 = Math.round(13 * sr); i < n1; i++) { if ((i & 31) === 0) { const t = i / sr; e = smooth(2.4, 5, t) * (1 - smooth(10.4, 13, t)); } { const j = (i + off) % n; o.l[i] += body.l[j] * e; o.r[i] += body.r[j] * e; } }
  yield; tone(o, g, 'va', 11.9, .9, 62, .2, { off: -12, pan: .2 }); tone(o, g, 'va', 12, .8, 69, .16, { pan: .2 }); run(o, g, 'cl', 12.7, .13, [57, 61, 64], .16); return fade(o, 0, .5);
}
export function tuningPolish(o: St) { for (const d of [o.l, o.r]) { const a = new Biquad(o.sr, 'lp', 7500), b = new Biquad(o.sr, 'hp', 45); if (o.circ) for (let i = d.length - 6000; i < d.length; i++) b.p(a.p(d[i])); for (let i = 0; i < d.length; i++) d[i] = b.p(a.p(d[i])); } return o; }
