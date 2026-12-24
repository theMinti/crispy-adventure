// Saat + hava → ışık, ortam, renk derecesi. Anahtar kareler arası yumuşak ara değer; hava ayrı bir katman olarak üstüne biner.
// Renkler DOĞRUSAL uzayda. Birimler: güneş/hemisfer three şiddeti, gök = pencereden görünen ışınım, lamba 0..1.
import type { Weather } from '../../core/types';
type C = [number, number, number];
export interface Mood {
  /** güneş yükselimi (derece, mutfak için; dükkân/caddede yükseltilir) */ el: number; /** -1 sabah … +1 akşam */ az: number; sun: C; sunI: number;
  sky: C; hor: C; /** gün ışığının iç yüzeylerdeki geri yansıması */ bounce: C; lamp: number;
  hemiS: C; hemiG: C; exp: number; wb: C; sat: number; con: number; shT: C; hiT: C; night: number; bloom: number;
}
const k = (a: C, s: number): C => [a[0] * s, a[1] * s, a[2] * s];
const NIGHT: Mood = { el: 34, az: -0.5, sun: [0.42, 0.58, 1], sunI: 0.35, sky: [0.05, 0.085, 0.22], hor: [0.16, 0.13, 0.15], bounce: [0.015, 0.02, 0.035], lamp: 1, hemiS: k([0.75, 0.62, 0.55], 0.11), hemiG: k([0.7, 0.45, 0.3], 0.12), exp: 0.78, wb: [0.975, 1, 1.07], sat: 1.04, con: 1.16, shT: [-0.010, -0.002, 0.020], hiT: [0.020, 0.006, -0.018], night: 1, bloom: 0.09 };
const KEYS: [number, Mood][] = [
  [5.2, NIGHT],
  [6.6, { el: 11, az: -1, sun: [1, 0.55, 0.28], sunI: 3.0, sky: k([0.62, 0.72, 1], 2.2), hor: k([1, 0.68, 0.48], 2.8), bounce: k([1, 0.84, 0.72], 0.26), lamp: 0.65, hemiS: k([0.86, 0.88, 1], 0.24), hemiG: k([1, 0.76, 0.56], 0.2), exp: 0.92, wb: [1.02, 1, 0.98], sat: 1.05, con: 1.16, shT: [-0.004, 0, 0.012], hiT: [0.022, 0.008, -0.016], night: 0.25, bloom: 0.08 }],
  [8.5, { el: 17.5, az: -0.72, sun: [1, 0.78, 0.53], sunI: 6.4, sky: k([0.66, 0.82, 1], 4.6), hor: k([1, 0.92, 0.78], 4.6), bounce: k([1, 0.93, 0.83], 0.43), lamp: 0.32, hemiS: k([0.93, 0.96, 1], 0.26), hemiG: k([1, 0.84, 0.66], 0.24), exp: 0.88, wb: [1.012, 1, 0.988], sat: 1.05, con: 1.16, shT: [-0.004, 0.001, 0.008], hiT: [0.014, 0.006, -0.012], night: 0, bloom: 0.07 }],
  [12.5, { el: 31, az: -0.1, sun: [1, 0.91, 0.76], sunI: 6.6, sky: k([0.7, 0.86, 1], 5.4), hor: k([1, 0.97, 0.9], 5.2), bounce: k([1, 0.97, 0.91], 0.5), lamp: 0.22, hemiS: k([0.95, 0.98, 1], 0.28), hemiG: k([1, 0.89, 0.74], 0.25), exp: 0.88, wb: [1, 1, 1], sat: 1.05, con: 1.16, shT: [-0.002, 0.001, 0.005], hiT: [0.008, 0.004, -0.007], night: 0, bloom: 0.06 }],
  [16, { el: 23, az: 0.55, sun: [1, 0.82, 0.58], sunI: 6.2, sky: k([0.7, 0.84, 1], 4.6), hor: k([1, 0.9, 0.74], 4.8), bounce: k([1, 0.92, 0.8], 0.44), lamp: 0.32, hemiS: k([0.95, 0.95, 1], 0.26), hemiG: k([1, 0.84, 0.64], 0.24), exp: 0.88, wb: [1.01, 1, 0.985], sat: 1.05, con: 1.16, shT: [-0.004, 0.001, 0.008], hiT: [0.014, 0.006, -0.012], night: 0, bloom: 0.07 }],
  [18.2, { el: 12, az: 0.95, sun: [1, 0.53, 0.24], sunI: 5.6, sky: k([0.72, 0.66, 0.9], 2.6), hor: k([1, 0.6, 0.34], 3.8), bounce: k([1, 0.78, 0.58], 0.34), lamp: 0.62, hemiS: k([1, 0.86, 0.84], 0.23), hemiG: k([1, 0.7, 0.46], 0.22), exp: 0.88, wb: [1.005, 1, 0.985], sat: 1.06, con: 1.16, shT: [0, -0.003, 0.014], hiT: [0.026, 0.008, -0.022], night: 0.12, bloom: 0.09 }],
  [19.8, { el: 4, az: 1, sun: [1, 0.36, 0.2], sunI: 0.7, sky: k([0.42, 0.42, 0.85], 0.9), hor: k([1, 0.5, 0.44], 1.0), bounce: k([0.8, 0.62, 0.72], 0.11), lamp: 0.95, hemiS: k([0.82, 0.68, 0.72], 0.18), hemiG: k([0.9, 0.58, 0.4], 0.18), exp: 0.84, wb: [0.99, 1, 1.02], sat: 1.05, con: 1.16, shT: [-0.004, -0.004, 0.020], hiT: [0.022, 0.006, -0.018], night: 0.7, bloom: 0.09 }],
  [21, NIGHT],
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function newMood(): Mood { return structuredClone(NIGHT); }
const mixInto = (o: Mood, a: Mood, b: Mood, t: number) => { for (const n in a) { const x = (a as any)[n], y = (b as any)[n]; if (typeof x === 'number') (o as any)[n] = lerp(x, y, t); else { const d = (o as any)[n] as C; d[0] = lerp(x[0], y[0], t); d[1] = lerp(x[1], y[1], t); d[2] = lerp(x[2], y[2], t); } } };
/** gri gök payı ve soğukluk */
export const WX: Record<Weather, { ov: number; dim: number; cool: number; snow: number }> = { sun: { ov: 0, dim: 0, cool: 0, snow: 0 }, cloud: { ov: 0.7, dim: 0.18, cool: 0.35, snow: 0 }, rain: { ov: 0.95, dim: 0.42, cool: 1, snow: 0 }, snow: { ov: 0.9, dim: 0.12, cool: 0.8, snow: 1 } };
const greyTo = (c: C, a: number, tr: number, tg: number, tb: number, g: number) => { const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; c[0] = lerp(c[0], l * tr, a) * g; c[1] = lerp(c[1], l * tg, a) * g; c[2] = lerp(c[2], l * tb, a) * g; };
/** ov/dim/cool/snow: yumuşatılmış hava değerleri (WX) */
export function evalMood(o: Mood, hour: number, w: { ov: number; dim: number; cool: number; snow: number }): Mood {
  const h = ((hour % 24) + 24) % 24, n = KEYS.length; if (h <= KEYS[0][0] || h >= KEYS[n - 1][0]) mixInto(o, NIGHT, NIGHT, 0);
  else { let i = 0; while (h > KEYS[i + 1][0]) i++; const t = (h - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]); mixInto(o, KEYS[i][1], KEYS[i + 1][1], t * t * (3 - 2 * t) * 0.5 + t * 0.5); }
  const day = 1 - o.night, g = 1 - w.dim * 0.75; o.sunI *= 1 - w.ov * 0.97; o.sunI = Math.max(o.sunI, 0.02);
  greyTo(o.sky, w.ov * 0.85, lerp(1, 0.9, w.cool), 1, lerp(1.04, 1.14, w.cool), g); greyTo(o.hor, w.ov * 0.85, lerp(1, 0.92, w.cool), 1, lerp(1.02, 1.1, w.cool), g); greyTo(o.bounce, w.ov * 0.6, 0.97, 1, 1.05, 1 - w.dim * 0.7);
  greyTo(o.hemiS, w.ov * 0.5, 0.96, 1, 1.08, 1 - w.dim * 0.25); o.lamp = Math.min(1, o.lamp + (w.ov * 0.22 + w.dim * 0.7) * day); o.exp *= 1 + (w.ov * 0.06 + w.dim * 0.12) * day - w.snow * 0.04 * day;
  o.wb[0] *= 1 - 0.02 * w.cool * day; o.wb[2] *= 1 + 0.03 * w.cool * day; o.sat *= 1 - 0.03 * w.ov * day; o.shT[2] += 0.008 * w.cool * day; o.bloom *= 1 + 0.2 * w.dim; return o;
}
