// Seyirci: alkış, ıslık, bravo, uğultu, öksürük, şaşkınlık. Özgün sentez.
// Alkış fikri: her izleyicinin kendi temposu, avuç biçimi (süzgeç) ve koltuğu var; ritme girmeyen yüzlerce tane toplanır.
import { Biquad, Noise, Rng, St, fade, filt, mix, scratch, smooth, wander } from './dsp';

export type Gen = Generator<void, St>;
let protos: Float32Array[] | null = null, pSr = 0;
const NEAR = 36, FAR = 20;
function clapBank(sr: number) {
  if (protos && pSr === sr) return protos; const g = new Rng(4711), out: Float32Array[] = [];
  for (let k = 0; k < NEAR + FAR; k++) {
    const far = k >= NEAR, n = Math.round(sr * (far ? .06 : .042)), d = new Float32Array(n), nz = new Noise(100 + k), fc = 1150 * Math.pow(2, g.r(-.95, 1.05)), cup = g.f();   // çukur avuç: alçak ve yuvarlak; düz avuç: parlak
    const a = new Biquad(sr, 'bp', fc, g.r(1.1, 2.6)), b = new Biquad(sr, 'bp', fc * g.r(2.1, 2.9), 1), c = new Biquad(sr, 'bp', g.r(260, 480), 1.3), lp = new Biquad(sr, 'lp', far ? g.r(3200, 5600) : 10500), on2 = g.r(.0008, .003) * sr, a2 = g.r(.2, .8), tau = (far ? .008 : .0036) * sr, tail = (far ? .016 : .0095) * sr;
    for (let i = 0; i < n; i++) { let e = Math.exp(-i / tau) * Math.min(1, i / (far ? 30 : 5)) + .1 * Math.exp(-i / tail); if (i > on2) e += a2 * Math.exp(-(i - on2) / tau); const x = nz.n() * e; d[i] = lp.p(a.p(x) * 1.25 + b.p(x) * (.75 - .5 * cup) + c.p(x) * (.35 + .9 * cup)) * (1 - smooth(n * .7, n, i)); }
    let s = 0; for (const v of d) s += v * v; s = 1 / Math.sqrt(s); for (let i = 0; i < n; i++) d[i] *= s; out.push(d);
  }
  pSr = sr; return protos = out;
}
interface ClapOpt { people: number; rate: number; /** başlama saçılması */ start: number; stop: number; tail: number; bed: number; /** uzaklığın kısma miktarı (5.5 = derin salon) */ depth?: number; swell?: number; }
function* claps(o: St, g: Rng, c: ClapOpt): Generator<void, void> {
  const B = clapBank(o.sr); let k = 0; yield;
  for (let p = 0; p < c.people; p++) {
    const dist = Math.pow(g.f(), .55), near = dist < .42, pan = Math.max(-1, Math.min(1, g.r(-1, 1) * (1 - dist * .25))), base = 1 / (1 + (c.depth ?? 5.5) * dist) * Math.pow(2, g.n() * .45), ia = near ? g.i(NEAR) : NEAR + g.i(FAR), ib = near ? g.i(NEAR) : NEAR + g.i(FAR), delay = dist * .035;
    let hz = Math.max(2.3, c.rate + g.n() * .62); const t0 = o.circ ? g.f() * o.dur : -Math.log(1 - g.f() * .97) * c.start, end = o.circ ? t0 + o.dur : c.stop - Math.log(1 - g.f() * .985) * c.tail; if (o.circ) hz = Math.round(hz * o.dur) / o.dur;
    let t = t0, w = 0; while (t < end - (o.circ ? .5 / hz : 0)) { const left = end - t, soft = o.circ ? 1 : smooth(0, .9, left) * .65 + .35, up = o.circ ? 1 : .6 + .4 * smooth(0, 1.1, t - t0); w = w * .8 + g.n() * .011; const d = B[g.f() < .72 ? ia : ib]; mix(o, d, d.length, t + w + delay, base * soft * up * (.72 + .56 * g.f()) * (1 + (c.swell ?? 0) * smooth(.5, 4, t)), pan); t += 1 / hz * (o.circ ? 1 : (1 + g.n() * .035) * (1 + .35 * (1 - smooth(0, 1.4, left)))); if ((++k & 127) === 0) yield; }
  }
  if (c.bed > 0) for (const d of [o.l, o.r]) {   // en arka sıralar ve balkon: tek tek seçilmeyen dip
    const s = g.i(1e9), a = new Biquad(o.sr, 'bp', 1050, .55), b = new Biquad(o.sr, 'lp', 3000), w = wander(g, o.sr, 24), n = o.n; for (let r = o.circ ? 0 : 1; r < 2; r++) { const nz = new Noise(s), m = r ? n : Math.min(n, 9000), i0 = r ? 0 : n - m; if (!r) for (let i = 0; i < i0; i++) nz.n(); for (let i = 0; i < m; i++) { const y = b.p(a.p(nz.n())), j = i + i0; if (r) { const t = j / o.sr, e = o.circ ? .85 + .15 * Math.sin(6.2832 * 3 * t / o.dur) : smooth(0, c.start * 3, t) * (1 - smooth(c.stop - .2, c.stop + c.tail * 2.2, t)) * (.8 + .4 * w()); d[j] += y * c.bed * e; } } }
    yield;
  }
}

type Vow = readonly [number, number, number];
const V: Record<string, Vow> = { a: [760, 1220, 2550], e: [500, 1850, 2550], i: [310, 2150, 2900], o: [470, 860, 2450], u: [330, 760, 2300], y: [590, 1400, 2450], r: [420, 1250, 1700], b: [230, 850, 2100], ü: [310, 1650, 2250] };
interface VoiceOpt { t: number; dur: number; gain: number; pan?: number; f0: (u: number) => number; amp: (u: number) => number; path: readonly (readonly [number, Vow])[]; breath: number; /** ses yolu ölçeği (kadın ≈1.15) */ size?: number; lp?: number; }
/** Kaynak (polyBLEP testere + nefes) → dört biçimlendirici. Kontrol hızı 48 örnek. */
function voice(o: St, g: Rng, v: VoiceOpt) {
  const sr = o.sr, n = Math.round(v.dur * sr), d = scratch(n), nz = new Noise(g.i(1e9)), sz = v.size ?? 1, C = 48, bw = [95, 120, 190, 300], am = [1, .62, .36, .16], y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0], c1 = [0, 0, 0, 0], c2 = [0, 0, 0, 0], gg = [0, 0, 0, 0], jw = wander(g, sr / C, 23), kl = 1 - Math.exp(-6.2832 * (v.lp ?? 3600) / sr); let ph = g.f(), a = 0, l1 = 0, l2 = 0, seg = 0;
  for (let i = 0; i < n; i += C) {
    const u = i / n; while (seg < v.path.length - 2 && u > v.path[seg + 1][0]) seg++; const p = v.path[seg], q = v.path[Math.min(seg + 1, v.path.length - 1)], k = q[0] > p[0] ? smooth(p[0], q[0], u) : 0;
    for (let j = 0; j < 4; j++) { const f = (j < 3 ? p[1][j] + (q[1][j] - p[1][j]) * k : 3650) * sz, w = 6.2832 * f / sr, r = Math.exp(-Math.PI * bw[j] / sr); c1[j] = 2 * r * Math.cos(w); c2[j] = -r * r; gg[j] = am[j] * (1 - r * r) * Math.sin(w) * 1.6; }
    const inc = v.f0(u) * (.985 + .03 * jw()) / sr, a1 = Math.max(0, v.amp(u)), da = (a1 - a) / C, e = Math.min(n, i + C);
    for (let s = i; s < e; s++) { ph += inc; if (ph >= 1) ph -= 1; let x = 2 * ph - 1; if (ph < inc) { const z = ph / inc; x -= z + z - z * z - 1; } else if (ph > 1 - inc) { const z = (ph - 1) / inc; x -= z * z + z + z + 1; } a += da; x = (x * (1 - v.breath) + nz.n() * v.breath * 1.3) * a; let y = 0; for (let j = 0; j < 4; j++) { const z = x * gg[j] + c1[j] * y1[j] + c2[j] * y2[j]; y2[j] = y1[j]; y1[j] = z; y += z; } l1 += kl * (y - l1); l2 += kl * (l1 - l2); d[s] = l2; }
  }
  mix(o, d, n, v.t, v.gain, v.pan ?? 0);
}
const arch = (at: number, rel: number, p = 1) => (u: number) => Math.pow(smooth(0, at, u) * (1 - smooth(1 - rel, 1, u)), p);
function bravo(o: St, g: Rng, t: number, gain: number) {
  const w = g.f() < .4, f = w ? g.r(330, 430) : g.r(175, 265), long = g.f() < .35, d = g.r(.62, .95) * (long ? 1.35 : 1), va = g.r(.5, .62), end = g.r(.72, .9);
  voice(o, g, { t, dur: d, gain, pan: g.r(-.85, .85), breath: g.r(.12, .3), size: w ? g.r(1.1, 1.2) : g.r(.94, 1.04), lp: g.r(1700, 3000), path: [[0, V.b], [.07, V.r], [.16, V.a], [va - .08, V.a], [va, V.b], [va + .09, V.o], [1, V.o]], f0: u => f * (.82 + .3 * smooth(0, .3, u) - .3 * (1 - end) * 3 * smooth(va, 1, u)) * (1 + .012 * Math.sin(u * d * 34)), amp: u => smooth(0, .04, u) * (.35 + .65 * smooth(.08, .18, u)) * (1 - .6 * Math.exp(-Math.pow((u - va) / .035, 2))) * (1 - smooth(.72, 1, u)) });
}
function woo(o: St, g: Rng, t: number, gain: number) { const w = g.f() < .5, f = w ? g.r(420, 560) : g.r(240, 330), d = g.r(.8, 1.5); voice(o, g, { t, dur: d, gain, pan: g.r(-.9, .9), breath: g.r(.1, .25), size: w ? 1.15 : 1, lp: g.r(1800, 3000), path: [[0, V.ü], [.2, V.u], [1, V.u]], f0: u => f * (.75 + .4 * smooth(0, .35, u) - .22 * smooth(.6, 1, u)) * (1 + .015 * Math.sin(u * d * 36)), amp: arch(.12, .35) }); }
/** Parmak ıslığı: yukarı sıçrayan, sonra kıvrılıp düşen ton + nefes. */
function whistle(o: St, g: Rng, t: number, gain: number) {
  const sr = o.sr, two = g.f() < .6, d1 = two ? g.r(.18, .28) : g.r(.35, .6), f = g.r(1650, 2350), pan = g.r(-.9, .9), part = (t0: number, D: number, fr: (u: number) => number, a: number) => { const n = Math.round(D * sr), d = scratch(n), nz = new Noise(g.i(1e9)), bp = new Biquad(sr, 'bp', f, 5), w = wander(g, sr, 28); let p = 0, F = 0; for (let i = 0; i < n; i++) { const u = i / n; if ((i & 31) === 0) { F = fr(u) * (1 + .014 * (w() - .5)); bp.set(sr, 'bp', F, 5); } p += F / sr; d[i] = (Math.sin(6.2832 * p) * .8 + Math.sin(12.5664 * p) * .05 + bp.p(nz.n()) * .7) * smooth(0, .1, u) * (1 - smooth(.72, 1, u)) * (.8 + .3 * w()); } mix(o, d, n, t0, gain * a, pan); };
  if (two) { part(t, d1, u => f * (.8 + .5 * smooth(0, .8, u)), .8); part(t + d1 + g.r(.03, .07), g.r(.35, .55), u => f * (.95 + .55 * smooth(0, .3, u) - .75 * smooth(.35, 1, u)), 1); } else part(t, d1, u => f * (.85 + .45 * smooth(0, .5, u) - .3 * smooth(.6, 1, u)), .9);
}
const tone = (o: St) => filt(filt(o, 'hp', 170), 'hs', 3400, .7, 3);
const rms = (o: St, a: number, b: number) => { let s = 0; const i0 = Math.floor(a * o.sr), i1 = Math.min(o.n, Math.floor(b * o.sr)); for (let i = i0; i < i1; i++) s += o.l[i] * o.l[i] + o.r[i] * o.r[i]; return Math.sqrt(s / (2 * (i1 - i0))) + 1e-9; };
let hall: St | null = null;   // döngü alkışı: ayakta alkışın arka kalabalığı olarak yeniden kullanılır
export function* applauseSmall(g: Rng, sr: number): Gen { const o = new St(sr, 4.6); yield* claps(o, g, { people: 30, rate: 3.5, start: .3, stop: 2.4, tail: .55, bed: .05, depth: 2 }); tone(o); return fade(o, 0, .5); }
export function* applause(g: Rng, sr: number): Gen { const o = new St(sr, 8.5); yield* claps(o, g, { people: 150, rate: 3.9, start: .42, stop: 5.2, tail: .95, bed: .5 }); tone(o); return fade(o, 0, .8); }
export function* applauseLoop(g: Rng, sr: number): Gen { const o = new St(sr, 8, true); yield* claps(o, g, { people: 150, rate: 4, start: 0, stop: 0, tail: 0, bed: .5 }); tone(o); hall = o; return o; }
export function* ovation(g: Rng, sr: number): Gen {
  const o = new St(sr, 12.5); yield* claps(o, g, { people: 85, rate: 4.5, start: .3, stop: 8.8, tail: 1.05, bed: 0, swell: .3 }); tone(o); hall ??= yield* applauseLoop(g, sr); yield;
  { const a = .1 / rms(o, 3, 8), b = .1 / rms(hall, 0, hall.dur), h = hall; for (let i = 0; i < o.n; i++) { const t = i / sr, e = b * smooth(0, 1.5, t) * (.85 + .3 * smooth(2, 6, t)) * (1 - smooth(8.4, 11, t)), j = i % h.n; o.l[i] = o.l[i] * a + h.l[j] * e; o.r[i] = o.r[i] * a + h.r[j] * e; } hall = null; } yield;
  for (let i = 0; i < 22; i++) { bravo(o, g, .35 + Math.pow(g.f(), .85) * 7.6, g.r(.09, .28)); if (i & 1) yield; } for (let i = 0; i < 16; i++) { woo(o, g, .15 + g.f() * 8, g.r(.05, .14)); if (i & 1) yield; }
  for (let i = 0; i < 6; i++) whistle(o, g, .7 + i * 1.25 + g.r(0, .7), g.r(.055, .12)); return fade(o, 0, 1);
}
/** Perde öncesi salon: üst üste binen, anlaşılmayan konuşmalar + birkaç koltuk ve program hışırtısı. */
export function* murmur(g: Rng, sr: number): Gen {
  const o = new St(sr, 9), vs = [V.a, V.e, V.i, V.o, V.u, V.y, V.ü, V.y];
  for (let p = 0; p < 26; p++) {
    const w = g.f() < .5, f = w ? g.r(175, 235) : g.r(95, 140), size = w ? g.r(1.08, 1.2) : g.r(.93, 1.03), pan = g.r(-1, 1), dist = g.f(), gain = 1 / (1 + 3.2 * dist), lp = 6500 - 4200 * dist; let t = g.r(-1, 1.5);
    while (t < o.dur) { const syl = 3 + g.i(8), sp = g.r(4.2, 6), D = syl / sp, path: [number, Vow][] = [], acc: number[] = []; for (let s = 0; s <= syl; s++) { path.push([s / syl, g.pick(vs)]); acc.push(g.r(.45, 1)); } const up = g.f() < .25 ? .22 : -.18; voice(o, g, { t, dur: D, gain, pan, breath: .16, size, lp, path, f0: u => f * (1.06 + up * u + .1 * Math.sin(u * syl * 2.1 + p)), amp: u => { const s = u * syl, i = Math.floor(s), x = s - i; return Math.pow(Math.sin(Math.PI * Math.min(1, x * 1.12)), .7) * (acc[i] ?? 0) * (1 - .4 * u); } }); t += D + (g.f() < .4 ? g.r(.7, 2.2) : g.r(.12, .4)); }
    yield;
  }
  for (let k = 0; k < 7; k++) { const n = Math.round(sr * g.r(.12, .4)), d = scratch(n), nz = new Noise(g.i(1e9)), b = new Biquad(sr, 'bp', g.r(1300, 3200), .8), w = wander(g, sr, 45); for (let i = 0; i < n; i++) { const c = w(); d[i] = b.p(nz.n()) * c * c * c * Math.sin(Math.PI * i / n); } mix(o, d, n, g.r(.3, 8), .16, g.r(-.9, .9)); }
  filt(filt(o, 'hp', 120), 'hs', 1000, .6, 8); return fade(o, 1.1, 1.8);
}
export function cough(g: Rng, sr: number, v: number) {
  const o = new St(sr, 1.3), w = v === 1, f = w ? 260 : v === 2 ? 118 : 150, size = w ? 1.16 : v === 2 ? .95 : 1, pan = g.r(-.7, .7), seq = v === 0 ? [[0, 1], [.33, .72]] : v === 1 ? [[0, .8], [.24, 1], [.47, .5]] : [[0, 1], [.42, .55]];
  for (const [t, a] of seq) {
    { const n = Math.round(sr * .06), d = scratch(n), nz = new Noise(g.i(1e9)), b = new Biquad(sr, 'bp', 1500 * size, .7), c = new Biquad(sr, 'bp', 620 * size, 1.6); for (let i = 0; i < n; i++) { const x = nz.n() * Math.min(1, i / 40) * Math.exp(-i / (sr * .013)); d[i] = b.p(x) + c.p(x) * 1.2; } mix(o, d, n, t, 1.1 * a, pan); }   // patlama
    voice(o, g, { t: t + .008, dur: .21, gain: 2.3 * a, pan, breath: .86, size, lp: 6000, path: [[0, V.a], [.3, V.y], [1, V.u]], f0: u => f * (1.5 - .75 * u), amp: u => smooth(0, .04, u) * Math.pow(1 - u, 1.7) });
    voice(o, g, { t: t + .07, dur: .16, gain: .8 * a, pan, breath: .25, size, lp: 2200, path: [[0, V.y], [1, V.u]], f0: u => f * (1.15 - .35 * u) * (1 + .1 * Math.sin(u * 70)), amp: arch(.25, .6) });
  }
  return fade(filt(o, 'hp', 160), 0, .1);
}
export function gasp(g: Rng, sr: number) {
  const o = new St(sr, 1.2); for (let p = 0; p < 24; p++) { const w = g.f() < .55, d = g.r(.3, .55), size = w ? g.r(1.08, 1.2) : g.r(.95, 1.03), t = Math.abs(g.n()) * .07, pan = g.r(-.95, .95); voice(o, g, { t, dur: d, gain: g.r(.5, 1.3), pan, breath: 1, size, lp: g.r(5000, 9000), path: [[0, V.u], [.45, V.y], [1, V.a]], f0: () => 200, amp: u => Math.pow(u, 1.2) * (1 - smooth(.78, 1, u)) * 1.7 }); if (p % 4 === 0) { const f = w ? g.r(270, 360) : g.r(150, 200); voice(o, g, { t: t + d * .8, dur: g.r(.2, .34), gain: g.r(.1, .22), pan, breath: .4, size, lp: 2000, path: [[0, V.a], [.5, V.o], [1, V.o]], f0: u => f * (1.12 - .3 * u), amp: arch(.12, .7) }); } }
  return fade(filt(filt(o, 'hp', 330), 'hs', 1500, .7, 4), 0, .15);
}
