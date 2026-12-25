// SESSİZ İLÇE — gırtlak sesleri: düzensiz gırtlak darbesi (titreme, alt harmonik, atlama, nefes) → kayan formant zinciri → doyum. Zombiler, oyuncu, uzak hayvanlar.
// Alt harmonikle hırıltı fikri: Loscos & Bonada, "Emulating rough and growl voice in spectral domain" (DAFx 2004). Kod bu proje için yazıldı.
import { Kit, SR, type F32, type Recipe } from './dsp';

type Pt = readonly [number, number];
const at = (p: readonly Pt[], u: number): number => { for (let i = 1; i < p.length; i++) if (u <= p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return x + (y - x) * (u - a) / (b - a || 1); } return p[p.length - 1][1]; };
interface Glot { f0: number; bend: readonly Pt[]; jit: number; shim: number; sub: number; skip: number; breath: number; oq?: number }
/** Rosenberg benzeri gırtlak akışı türevi; her periyot ayrı süre ve şiddet */
function glottis(k: Kit, dur: number, o: Glot): F32 {
  const n = Math.floor(dur * SR), d = new Float32Array(n), r = k.r, oq = o.oq ?? 0.62; let i = 0, c = 0, wob = 0, prev = 0, tilt = 0;
  while (i < n) {
    wob = wob * 0.8 + (r() - 0.5) * o.jit; const f = Math.max(12, o.f0 * at(o.bend, i / n) * (1 + wob)), T = Math.max(8, Math.floor(SR / f)); let A = (1 - r() * o.shim) * (c++ & 1 ? 1 - o.sub : 1); if (r() < o.skip) A *= 0.12;
    const T1 = oq * 0.68, T2 = oq * 0.32; for (let j = 0; j < T && i < n; j++, i++) { const u = j / T, flow = u < T1 ? 0.5 - 0.5 * Math.cos(Math.PI * u / T1) : u < oq ? Math.cos(Math.PI / 2 * (u - T1) / T2) : 0; const dv = (flow - prev) * T * 0.09; prev = flow; tilt += ((r() * 2 - 1) - tilt) * 0.75; d[i] = A * dv + tilt * o.breath * (0.18 + flow * 0.8) * (0.4 + A * 0.6); }
  }
  return d;
}
/** Ünlüler: F1..F4 (Hz), yetişkin erkek gırtlağı */
const VOW = { a: [730, 1090, 2440, 3400], o: [500, 800, 2400, 3300], u: [320, 760, 2240, 3200], e: [540, 1840, 2480, 3500], i: [280, 2200, 2900, 3600], y: [520, 1190, 2390, 3400], m: [250, 950, 2100, 3100] } as const;
export type Vowel = keyof typeof VOW;
/** Gırtlak kaynağını ünlü yolundan geçirir. tract: ses yolu ölçeği (>1 kısa/kadın), wet: boğaz balgamı */
function say(k: Kit, src: F32, dur: number, path: readonly (readonly [number, Vowel])[], amp: readonly Pt[], o: { tract: number; drive: number; g?: number; lp?: number; t?: number; res?: number; to?: AudioNode }): void {
  const t0 = o.t ?? 0, sat = k.drive(o.drive, k.filter('highpass', 70, 0.6, o.to ?? k.out)), g = k.gain(0, sat); k.curve(g.gain, [[0, 0], ...amp.map(([u, v]) => [t0 + u * dur, v] as Pt)], o.g ?? 1);
  let to: AudioNode = k.filter('lowpass', o.lp ?? 5200, 0.6, g); const gains = [17, 15, 12, 7], res = o.res ?? 1;
  for (let i = 3; i >= 0; i--) { const f = k.filter('peaking', 500, (i ? 6.5 : 4) * res, to, gains[i]); k.curve(f.frequency, path.map(([u, w]) => [t0 + u * dur, VOW[w][i] * o.tract] as Pt)); to = f; }
  k.play(src, t0, 0.32, to);
}
/** Boğaz ıslaklığı: kabarcık + tıkırtı */
function gurgle(k: Kit, t: number, dur: number, g: number, f = 420): void { const n = Math.floor(dur * 14); for (let i = 0; i < n; i++) { const a = k.range(f * 0.6, f * 1.9); k.tone({ t: t + k.r() * dur, f: a, f1: a * 1.6, ft: 0.03, d: 0.05, g: g * k.range(0.2, 0.6), a: 0.004 }); } k.grains(t, dur, f * 3, 1.6, g * 2.2, { sparse: true, a: dur * 0.3 }); }

// ------------------------------------------------------------------ zombi: altı temel gırtlak; her zombi tohumundan birini + kendi perdesini alır
interface Throat { f0: number; tract: number; jit: number; sub: number; skip: number; breath: number; drive: number; wet: number }
export const THROATS: Throat[] = [
  { f0: 74, tract: 0.94, jit: 0.07, sub: 0.45, skip: 0.05, breath: 0.35, drive: 2.2, wet: 0.3 }, { f0: 98, tract: 1, jit: 0.16, sub: 0.3, skip: 0.18, breath: 1.3, drive: 1.6, wet: 0.5 }, { f0: 158, tract: 1.16, jit: 0.08, sub: 0.5, skip: 0.06, breath: 0.55, drive: 2, wet: 0.25 },
  { f0: 58, tract: 1.02, jit: 0.24, sub: 0.6, skip: 0.3, breath: 0.45, drive: 2.6, wet: 0.2 }, { f0: 128, tract: 1.12, jit: 0.2, sub: 0.35, skip: 0.22, breath: 1.5, drive: 1.5, wet: 0.45 }, { f0: 112, tract: 1.05, jit: 0.1, sub: 0.55, skip: 0.1, breath: 0.6, drive: 3, wet: 0.7 },
];
const src = (k: Kit, T: Throat, dur: number, bend: readonly Pt[], x: Partial<Glot> & { mul?: number } = {}): F32 => glottis(k, dur, { f0: k.j(T.f0 * (x.mul ?? 1), 0.06), bend, jit: T.jit, shim: 0.35, sub: T.sub, skip: T.skip, breath: T.breath, ...x });
const MOUTH: readonly (readonly [Vowel, Vowel, Vowel])[] = [['m', 'u', 'o'], ['u', 'y', 'a'], ['o', 'a', 'y'], ['m', 'o', 'm'], ['y', 'e', 'a']];
const Z: Record<string, (T: Throat, vi: number) => Recipe> = {
  // yavaş, amaçsız inilti: ağız kapalı başlar, açılır, söner
  groan: (T, vi) => ({ dur: 2.7, n: 3, build: (k, v) => { const d = k.range(1.5, 2.4), m = MOUTH[(v + vi) % MOUTH.length], up = k.range(0.92, 1.14); say(k, src(k, T, d, [[0, 0.86], [0.25, up], [0.55, 0.96], [0.8, 0.9], [1, 0.66]]), d, [[0, m[0]], [0.35, m[1]], [0.65, m[2]], [1, 'u']], [[0.12, 0.35], [0.35, 0.95], [0.55, 0.7], [0.7, 0.8], [1, 0]], { tract: T.tract, drive: T.drive, lp: 3000 }); gurgle(k, d * 0.45, d * 0.5, T.wet * 0.2); } }),
  // fark etti: hırıltılı iç çekiş, sonra yükselen ses
  alert: (T) => ({ dur: 1.5, n: 2, build: k => { k.noise({ a: 0.12, d: 0.16, g: 0.35, type: 'bandpass', f: 900 * T.tract, f1: 1900, q: 2.2 }); const d = k.range(0.75, 1); say(k, src(k, T, d, [[0, 0.9], [0.35, 1.5], [0.7, 1.35], [1, 0.9]], { mul: 1.15 }), d, [[0, 'y'], [0.3, 'e'], [0.7, 'a'], [1, 'o']], [[0.08, 0.8], [0.45, 1], [0.8, 0.6], [1, 0]], { tract: T.tract, drive: T.drive + 0.8, lp: 4300, t: 0.2 }); } }),
  // saldırı: kısa, sert, diş çarpmasıyla biter
  attack: (T) => ({ dur: 1.1, n: 3, build: k => { const d = k.range(0.5, 0.75); say(k, src(k, T, d, [[0, 1.1], [0.2, 1.75], [0.6, 1.5], [1, 0.8]], { mul: 1.3, sub: 0.6, breath: T.breath + 0.4 }), d, [[0, 'e'], [0.4, 'a'], [1, 'y']], [[0.05, 1], [0.5, 0.9], [0.85, 0.5], [1, 0]], { tract: T.tract * 1.04, drive: T.drive + 2, lp: 5600 }); k.noise({ t: d * 0.93, d: 0.012, g: 0.6, type: 'bandpass', f: 2300, q: 2 }); k.tone({ t: d * 0.93, f: 900, f1: 500, d: 0.018, g: 0.3 }); } }),
  // ölüm: hava boşalır, perde düşer; çığlık değil
  die: (T) => ({ dur: 1.9, n: 2, build: k => { const d = k.range(1, 1.4); say(k, src(k, T, d, [[0, 1.15], [0.2, 0.95], [1, 0.42]], { skip: T.skip + 0.15, breath: T.breath + 0.7 }), d, [[0, 'a'], [0.4, 'y'], [1, 'u']], [[0.04, 0.9], [0.3, 0.6], [0.7, 0.28], [1, 0]], { tract: T.tract, drive: T.drive, lp: 3300 }); gurgle(k, 0.3, 0.9, 0.3 + T.wet * 0.25); } }),
};
export const VOICES: Record<string, Recipe> = {};
THROATS.forEach((T, i) => { for (const n in Z) VOICES[`z_${n}_${i}`] = Z[n](T, i); });
const roughAM = (k: Kit, hz: number, depth: number, to: AudioNode = k.out): GainNode => { const g = k.gain(1 - depth, to); k.lfo(g.gain, hz, depth, 'triangle'); k.wander(g.gain, depth * 0.4, 30); return g; };
const H = { m: { f0: 122, tract: 1 }, f: { f0: 215, tract: 1.17 } };
Object.assign(VOICES, {
  // çığırtkan: sürüyü çağıran, iki perdeli yırtık çığlık
  z_scream: { dur: 3, n: 3, build: k => { const T = THROATS[2], am = roughAM(k, k.range(48, 72), 0.4), b: Pt[] = [[0, 0.55], [0.12, 1.1], [0.4, 1.24], [0.75, 1.08], [1, 0.5]]; for (const [m, g] of [[1, 1], [1.335, 0.55]] as const) say(k, src(k, T, 2.1, b, { f0: k.j(560 * m, 0.05), jit: 0.035, sub: 0.35, breath: 0.5, skip: 0.02 }), 2.1, [[0, 'y'], [0.15, 'e'], [0.6, 'a'], [1, 'o']], [[0.08, 0.7], [0.3, 1], [0.7, 0.85], [1, 0]], { tract: 1.2, drive: 3.4, lp: 7000, g, res: 0.8, to: am }); } },
  z_bite: { dur: 0.5, n: 3, build: k => { k.noise({ d: 0.02, g: 0.8, type: 'bandpass', f: 1900, q: 1.6 }); k.noise({ n: 'pink', t: 0.01, a: 0.02, d: 0.14, g: 0.9, type: 'bandpass', f: 700, f1: 1500, q: 1.2 }); gurgle(k, 0.02, 0.25, 0.4, 600); } },
  cough: { dur: 1, n: 2, build: k => { for (const t of [0, 0.34]) { k.noise({ t, d: 0.13, g: 1, type: 'bandpass', f: 1300, f1: 700, q: 0.9 }); say(k, glottis(k, 0.16, { f0: 150, bend: [[0, 1.2], [1, 0.7]], jit: 0.2, shim: 0.5, sub: 0.3, skip: 0.2, breath: 1.2 }), 0.16, [[0, 'a'], [1, 'y']], [[0.05, 0.8], [1, 0]], { tract: 1, drive: 1.5, t }); } } },
} satisfies Record<string, Recipe>);
for (const s of ['m', 'f'] as const) { const { f0, tract } = H[s], G = (k: Kit, d: number, mul: number, bend: Pt[], breath: number): F32 => glottis(k, d, { f0: k.j(f0 * mul), bend, jit: 0.035, shim: 0.2, sub: 0.08, skip: 0.01, breath, oq: 0.7 });
  VOICES['hurt_' + s] = { dur: 0.75, n: 4, build: (k, v) => { const d = k.range(0.22, 0.4); say(k, G(k, d, 1.25, [[0, 1.25], [0.3, 1.1], [1, 0.75]], 0.5), d, [[0, v & 1 ? 'y' : 'a'], [1, 'y']], [[0.05, 1], [0.4, 0.7], [1, 0]], { tract, drive: 1.6, lp: 3800 }); k.noise({ t: d * 0.85, a: 0.05, d: 0.2, g: 0.16, type: 'bandpass', f: 1500 * tract, q: 1 }); } };
  VOICES['effort_' + s] = { dur: 0.4, n: 3, build: k => { const d = k.range(0.14, 0.2); say(k, G(k, d, 1.05, [[0, 1.1], [1, 0.85]], 0.9), d, [[0, 'm'], [1, 'y']], [[0.1, 0.7], [1, 0]], { tract, drive: 1.2, lp: 2400 }); k.noise({ t: 0.03, a: 0.03, d: 0.14, g: 0.3, type: 'bandpass', f: 1300 * tract, q: 0.9 }); } };
  VOICES['dying_' + s] = { dur: 2.6, n: 1, build: k => { say(k, G(k, 0.9, 1.1, [[0, 1.2], [0.4, 0.9], [1, 0.6]], 0.9), 0.9, [[0, 'a'], [1, 'u']], [[0.05, 0.9], [0.5, 0.4], [1, 0]], { tract, drive: 1.4, lp: 3000 }); k.noise({ t: 0.9, a: 0.5, d: 1.1, g: 0.32, type: 'bandpass', f: 1100 * tract, f1: 500, q: 1 }); } };
  // nefes: sessiz; burun/ağız gürültüsü
  VOICES['inh_' + s] = { dur: 0.8, n: 3, build: k => { const f = 1700 * tract; k.noise({ a: k.range(0.22, 0.3), d: 0.3, g: 1, type: 'bandpass', f: f * 0.8, f1: f * 1.25, ft: 0.4, q: 1.3 }); k.noise({ a: 0.25, d: 0.25, g: 0.3, type: 'bandpass', f: 4300, q: 1 }); } };
  VOICES['exh_' + s] = { dur: 0.95, n: 3, build: k => { const f = 1050 * tract; k.noise({ a: k.range(0.08, 0.13), d: 0.5, g: 1, type: 'bandpass', f: f * 1.15, f1: f * 0.7, ft: 0.5, q: 1.2 }); k.noise({ n: 'pink', a: 0.1, d: 0.45, g: 0.5, f: 700 }); } }; }

// ------------------------------------------------------------------ hayvanlar (uzaktan)
Object.assign(VOICES, {
  crow: { dur: 1.9, n: 4, build: (k, v) => { const n = 1 + (v % 3), am = roughAM(k, 38, 0.3); for (let i = 0; i < n; i++) { const d = k.range(0.24, 0.34); say(k, glottis(k, d, { f0: k.j(430, 0.05), bend: [[0, 0.8], [0.25, 1.12], [0.7, 1], [1, 0.72]], jit: 0.12, shim: 0.4, sub: 0.55, skip: 0.06, breath: 0.6 }), d, [[0, 'y'], [0.4, 'a'], [1, 'a']], [[0.12, 1], [0.7, 0.8], [1, 0]], { tract: 1.55, drive: 3, lp: 5200, t: i * k.range(0.5, 0.58), to: am }); } } },
  dog: { dur: 2.8, n: 3, build: (k, v) => { let t = 0; for (let i = 0; i < 2 + v; i++) { const d = k.range(0.13, 0.19); say(k, glottis(k, d, { f0: k.j(300, 0.06), bend: [[0, 0.7], [0.3, 1.3], [1, 0.6]], jit: 0.08, shim: 0.3, sub: 0.3, skip: 0.02, breath: 0.6 }), d, [[0, 'u'], [0.35, 'a'], [1, 'o']], [[0.1, 1], [0.6, 0.7], [1, 0]], { tract: 1.15, drive: 2.6, lp: 3400, t }); t += k.range(0.32, 0.62); } } },
  howl: { dur: 4.2, n: 2, build: k => { const o = k.gain(1); k.tone({ type: 'triangle', f: 330, f1: 520, ft: 0.8, a: 0.5, h: 1.6, d: 1.5, g: 0.7, to: k.filter('lowpass', 1500, 0.7, o) }).detune.setValueAtTime(0, 0); k.noise({ a: 0.5, h: 1.4, d: 1.2, g: 0.06, type: 'bandpass', f: 900, q: 3 }); k.lfo(o.gain, 5.2, 0.06); } },
  owl: { dur: 2.8, n: 3, build: k => { const f = k.range(345, 400), o = k.filter('lowpass', 1100, 0.6); for (const [t, d] of [[0, 0.32], [0.95, 0.1], [1.2, 0.1], [1.45, 0.55]] as const) { k.tone({ t, f: f * 0.94, f1: f, ft: 0.1, a: 0.06, h: d, d: 0.2, g: 0.8, to: o }); k.noise({ t, a: 0.06, h: d, d: 0.16, g: 0.12, type: 'bandpass', f: f * 1.5, q: 2, to: o }); } } },
  bird: { dur: 0.9, n: 4, build: (k, v) => { const f = k.range(2600, 3900); for (let i = 0; i < 2 + (v % 3); i++) k.tone({ t: i * k.range(0.12, 0.2), f: f * k.range(0.9, 1.1), f1: f * k.range(0.8, 1.25), ft: 0.08, d: 0.12, g: 0.6, a: 0.014 }); } },
} satisfies Record<string, Recipe>);
