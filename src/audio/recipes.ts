// KÜL HATTI — ses reçeteleri. Hepsi prosedürel; her biri çatlama / gövde / alt yumruk / mekanik / kuyruk katmanlarına ayrılıp kurulur.
import { Kit, type Recipe } from './dsp';

// ------------------------------------------------------------------ silahlar
interface Gun {
  crack: number; cf: number; cd: number;               // çatlama: şiddet, yüksek geçiren Hz, sönüm sn
  body: number; f0: number; f1: number; bd: number;    // gövde: alçak geçiren süpürme
  thump: number; t0: number; t1: number; td: number;   // alt yumruk: sinüs düşüşü
  mech: number; mf: number; mt: number;                // mekanizma: metal tık, frekans, gecikme
  tail: number; tf: number; tl: number;                // açık hava kuyruğu
  slap?: [number, number, number][];                   // yankı: gecikme, güç, alçak geçiren
  ring?: [number, number, number];                     // namlu/kule çınlaması: Hz, sönüm, güç
  drive: number; q?: number;
}
function gun(k: Kit, p: Gun): void {
  const post = k.filter('highpass', 32, 0.6), sat = k.drive(p.drive, post), pre = k.gain(1, sat), low = k.drive(1.5, post, 0.5);
  k.noise({ d: k.j(p.cd, 0.15) * 2, g: p.crack * 1.5, type: 'highpass', f: k.j(p.cf, 0.12), a: 0.0003, to: pre });
  k.tone({ type: 'square', f: k.j(p.cf * 1.1), f1: p.cf * 0.18, ft: 0.004, d: 0.007, g: p.crack * 0.5, a: 0.0002, to: pre });
  k.noise({ d: k.j(p.bd), g: p.body, f: k.j(p.f0), f1: k.j(p.f1), ft: p.bd * 0.55, q: p.q ?? 0.9, a: 0.0006, to: pre });
  k.noise({ n: 'pink', d: p.bd * 1.5, g: p.body * 0.9, type: 'bandpass', f: k.j(p.f1 * 1.7), q: 0.8, to: pre });
  k.tone({ f: k.j(p.t0, 0.06), f1: k.j(p.t1, 0.06), ft: p.td * 0.45, d: p.td, g: p.thump * 0.8, a: 0.0012, to: low });
  if (p.mech > 0) { const t = k.j(p.mt, 0.12); k.metal(t, k.j(p.mf), 0.035, p.mech, [1, 1.53, 2.31], post); k.noise({ t: t * 0.55, d: 0.014, g: p.mech * 0.8, type: 'bandpass', f: p.mf * 1.2, q: 1.5, to: post }); }
  if (p.ring) k.metal(0.002, k.j(p.ring[0], 0.03), p.ring[1], p.ring[2], [1, 1.47, 2.09, 2.9], post);
  k.noise({ n: 'pink', t: 0.012, a: 0.02, d: k.j(p.tl), g: p.tail, f: k.j(p.tf), f1: p.tf * 0.25, ft: p.tl, q: 0.5, to: post });
  // yankılar yayılmış gürültü olarak (tek örnek kopyası 'tık' gibi duyuluyor)
  for (const [t, g, lp] of p.slap ?? []) { const at = k.j(t, 0.14); k.noise({ n: 'pink', t: at, a: 0.004 + at * 0.05, d: 0.07 + at * 0.5, g: g * 2.6, f: lp, f1: lp * 0.5, ft: 0.1 + at * 0.4, q: 0.5, to: post }); }
}
const G = (n: number, dur: number, p: Gun): Recipe => ({ dur, n, build: k => gun(k, p) });

/** Uzaktan duyulan atış: çatlama gitmiş, tok "pat" + yayılmış yankı */
const far = (n: number, dur: number, f: number, thump: number, rounds: number, tail: number): Recipe => ({
  dur, n, build: k => {
    const o = k.filter('highpass', 40, 0.6);
    for (let i = 0; i < rounds; i++) { const t = i * k.j(0.11, 0.2), g = 0.7 + k.r() * 0.3; k.noise({ n: 'pink', t, a: 0.004, d: 0.09, g: 1.6 * g, type: 'bandpass', f: k.j(f, 0.15), q: 1.1, to: o }); k.tone({ t, f: thump * 1.5, f1: thump, d: 0.1, g: 0.5 * g, a: 0.004, to: o }); for (let e = 1; e < 4; e++) k.noise({ n: 'pink', t: t + 0.02 + (e - 1) * k.j(0.14, 0.35), a: 0.02 + e * 0.012, d: tail * (0.7 + e * 0.2), g: 0.34 * g / (e * e * 0.6 + 0.4), f: f * (1.1 - e * 0.15), q: 0.5, to: o }); }
  },
});

// ------------------------------------------------------------------ patlamalar
interface Blast { crack: number; body: number; f0: number; f1: number; bd: number; sub: number; s0: number; s1: number; sd: number; rumble: number; rf: number; rl: number; debris: number; df: number; dl: number; drive: number; echo?: [number, number, number][]; metal?: number; pre?: number }
function blast(k: Kit, p: Blast): void {
  const post = k.filter('highpass', 24, 0.6), sat = k.drive(p.drive, post), pre = k.gain(1, sat), low = k.drive(1.8, post, 0.62), t = p.pre ?? 0;
  k.noise({ t, d: 0.07, g: p.crack * 1.3, type: 'highpass', f: k.j(1500), a: 0.0004, to: pre });
  k.noise({ t, d: k.j(p.bd), g: p.body, f: k.j(p.f0), f1: k.j(p.f1), ft: p.bd * 0.8, q: 0.6, a: 0.002, to: pre });
  k.noise({ n: 'pink', t, a: 0.006, d: p.bd * 1.3, g: p.body * 0.8, f: p.f0 * 0.4, f1: p.f1 * 0.8, q: 0.7, to: pre });
  k.tone({ t, f: k.j(p.s0, 0.08), f1: k.j(p.s1, 0.05), ft: p.sd * 0.5, d: p.sd, g: p.sub * 0.7, a: 0.003, to: low });
  // gümbürtü: rastgele kabaran kahverengi gürültü
  const am = k.gain(0.75, post); k.wander(am.gain, 0.35, 7); k.noise({ n: 'brown', t: t + 0.03, a: 0.08, d: k.j(p.rl), g: p.rumble * 2.6, f: k.j(p.rf * 1.3), f1: p.rf * 0.4, ft: p.rl, q: 0.5, to: am });
  if (p.debris > 0) { const d0 = t + 0.09; k.grains(d0, p.dl, k.j(p.df), 0.9, p.debris * 7, { a: 0.1 }); k.grains(d0 + 0.12, p.dl * 1.3, k.j(p.df * 1.7), 1.4, p.debris * 15, { sparse: true, a: 0.15 }); k.grains(d0 + 0.2, p.dl * 1.2, k.j(p.df * 0.4), 1.6, p.debris * 14, { sparse: true, a: 0.2 }); }
  if (p.metal) for (let i = 0; i < 4; i++) k.metal(t + 0.01 + k.r() * 0.13 * i, k.range(260, 900), k.range(0.2, 0.6), p.metal * 0.8 / (1 + i * 0.5), [1, 1.48, 2.17, 3.3], post);
  for (const [dt, g, lp] of p.echo ?? []) { const at = t + k.j(dt, 0.1); k.noise({ n: 'pink', t: at, a: 0.01 + dt * 0.12, d: 0.15 + dt * 1.3, g: g * 2.6, f: lp, f1: lp * 0.45, ft: 0.2 + dt, q: 0.5, to: post }); }
}
const B = (n: number, dur: number, p: Blast): Recipe => ({ dur, n, build: k => blast(k, p) });

/** Fırlatma: patlama + yükselip uzaklaşan alev hışırtısı */
function whoosh(k: Kit, t: number, d: number, f0: number, f1: number, g: number, o: { q?: number; a?: number; low?: number; to?: AudioNode } = {}): void {
  const am = k.gain(0.8, o.to ?? k.out); k.wander(am.gain, 0.22, 26);
  k.noise({ t, a: o.a ?? 0.03, d, g, type: 'bandpass', f: f0, f1, ft: d * 0.8, q: o.q ?? 0.8, to: am }); k.noise({ n: 'brown', t, a: (o.a ?? 0.03) * 1.5, d: d * 0.9, g: g * (o.low ?? 1.5), f: f0 * 0.5, f1: f1 * 0.4, ft: d, to: am });
}
const hit = (n: number, dur: number, build: Recipe['build']): Recipe => ({ dur, n, build });

// ------------------------------------------------------------------ tablo
export const RECIPES: Record<string, Recipe> = {
  // hafif silahlar
  rifle_w: G(5, 0.55, { crack: 1.5, cf: 2900, cd: 0.024, body: 1, f0: 7500, f1: 1100, bd: 0.075, thump: 0.7, t0: 235, t1: 98, td: 0.05, mech: 0.13, mf: 3500, mt: 0.05, tail: 0.3, tf: 3200, tl: 0.42, slap: [[0.071, 0.13, 3000], [0.126, 0.08, 2000]], drive: 2.2 }),
  rifle_e: G(5, 0.6, { crack: 0.9, cf: 1900, cd: 0.02, body: 1.3, f0: 4200, f1: 620, bd: 0.1, thump: 0.85, t0: 180, t1: 70, td: 0.07, mech: 0.24, mf: 2150, mt: 0.062, tail: 0.36, tf: 2000, tl: 0.46, slap: [[0.088, 0.16, 1900], [0.15, 0.09, 1300]], drive: 2.8, q: 2.4 }),
  rifle_r: G(5, 0.7, { crack: 0.5, cf: 1300, cd: 0.022, body: 1.4, f0: 2300, f1: 300, bd: 0.14, thump: 1.4, t0: 142, t1: 50, td: 0.1, mech: 0.2, mf: 1450, mt: 0.075, tail: 0.42, tf: 1250, tl: 0.6, slap: [[0.105, 0.2, 1200], [0.19, 0.12, 800]], drive: 3, q: 1.2 }),
  lmg: G(6, 0.42, { crack: 1.1, cf: 2400, cd: 0.016, body: 1.3, f0: 5600, f1: 720, bd: 0.075, thump: 0.95, t0: 165, t1: 74, td: 0.055, mech: 0.38, mf: 2700, mt: 0.036, tail: 0.28, tf: 2000, tl: 0.32, slap: [[0.06, 0.12, 2000]], drive: 3.2 }),
  hmg: G(5, 0.8, { crack: 1.3, cf: 1500, cd: 0.03, body: 1.7, f0: 4200, f1: 330, bd: 0.13, thump: 1.5, t0: 118, t1: 44, td: 0.11, mech: 0.34, mf: 1180, mt: 0.062, tail: 0.5, tf: 1300, tl: 0.6, slap: [[0.118, 0.2, 1000]], drive: 3.8 }),
  dmr: G(4, 2.4, { crack: 2.2, cf: 3000, cd: 0.036, body: 1.3, f0: 9000, f1: 800, bd: 0.13, thump: 1.1, t0: 160, t1: 54, td: 0.1, mech: 0.05, mf: 2600, mt: 0.2, tail: 0.6, tf: 2600, tl: 2, slap: [[0.17, 0.2, 2600], [0.35, 0.18, 1900], [0.62, 0.13, 1300], [1.02, 0.08, 900]], drive: 2.6 }),
  smg: G(5, 0.32, { crack: 0.5, cf: 1700, cd: 0.012, body: 1.2, f0: 3000, f1: 1100, bd: 0.05, thump: 0.5, t0: 300, t1: 150, td: 0.035, mech: 0.4, mf: 3900, mt: 0.034, tail: 0.18, tf: 2300, tl: 0.22, drive: 2, q: 3 }),
  coax: G(5, 0.5, { crack: 0.35, cf: 1500, cd: 0.01, body: 1.3, f0: 1700, f1: 480, bd: 0.08, thump: 0.8, t0: 140, t1: 66, td: 0.06, mech: 0.24, mf: 1750, mt: 0.045, tail: 0.24, tf: 1000, tl: 0.34, ring: [690, 0.22, 0.34], slap: [[0.018, 0.3, 1500]], drive: 2.6 }),
  autocannon: G(5, 1.5, { crack: 0.9, cf: 1500, cd: 0.03, body: 1.6, f0: 2600, f1: 200, bd: 0.3, thump: 2, t0: 88, t1: 31, td: 0.26, mech: 0.9, mf: 610, mt: 0.13, tail: 0.75, tf: 800, tl: 1.3, slap: [[0.16, 0.3, 800], [0.34, 0.2, 520]], ring: [505, 0.7, 0.85], drive: 3.4 }),
  far_small: far(5, 1.0, 720, 110, 1, 0.42), far_burst: far(5, 1.5, 640, 100, 4, 0.4), far_heavy: far(4, 1.8, 300, 58, 3, 0.7),

  // ağır silahlar
  cannon: { dur: 2.4, n: 4, build: k => { blast(k, { crack: 1.3, body: 1.8, f0: 4200, f1: 130, bd: 0.34, sub: 2.4, s0: 78, s1: 27, sd: 0.55, rumble: 0.7, rf: 300, rl: 1.7, debris: 0, df: 0, dl: 0, drive: 4, echo: [[0.2, 0.22, 700], [0.42, 0.13, 420]] }); k.metal(0.004, k.j(335, 0.04), 0.9, 0.42, [1, 1.34, 2.02, 2.71, 3.9]); k.metal(k.j(0.36), 560, 0.2, 0.24, [1, 1.6, 2.5]); k.noise({ t: k.j(0.36), d: 0.05, g: 0.1, type: 'bandpass', f: 1500, q: 1.4 }); } },
  howitzer: { dur: 3.4, n: 3, build: k => { blast(k, { crack: 0.7, body: 1.8, f0: 2100, f1: 80, bd: 0.6, sub: 2.6, s0: 62, s1: 22, sd: 0.95, rumble: 0.7, rf: 210, rl: 2.8, debris: 0, df: 0, dl: 0, drive: 3.6, echo: [[0.31, 0.3, 460], [0.66, 0.2, 320], [1.1, 0.1, 240]] }); k.metal(k.j(0.5), 240, 0.3, 0.07, [1, 1.5, 2.4]); } },
  rpg: { dur: 1.7, n: 4, build: k => { blast(k, { crack: 0.9, body: 1.2, f0: 3600, f1: 320, bd: 0.16, sub: 1, s0: 130, s1: 50, sd: 0.16, rumble: 0.15, rf: 500, rl: 0.8, debris: 0, df: 0, dl: 0, drive: 2.6 }); whoosh(k, 0.09, 1.25, 4600, 520, 1.1, { a: 0.07 }); } },
  atgm: { dur: 2.2, n: 3, build: k => { k.noise({ d: 0.09, g: 1.1, f: 1500, f1: 250 }); k.tone({ f: 150, f1: 58, d: 0.12, g: 1 }); k.noise({ t: 0.03, d: 0.1, g: 0.4, type: 'bandpass', f: 900, q: 2 }); const t = k.j(0.24, 0.08); whoosh(k, t, 1.8, 5600, 2300, 1.3, { a: 0.045, q: 1.4, low: 0.25 }); k.tone({ t, type: 'sawtooth', f: 1900, f1: 1180, ft: 1.4, d: 1.4, g: 0.035, a: 0.1 }); } },
  mortar82: { dur: 0.95, n: 4, build: k => { const o = k.drive(1.6); k.tone({ f: k.j(205, 0.05), f1: 118, ft: 0.05, d: 0.2, g: 1.1, a: 0.002, to: o }); k.tone({ f: k.j(412, 0.05), f1: 330, d: 0.13, g: 0.42, a: 0.002, to: o }); k.tone({ f: 74, f1: 44, d: 0.24, g: 0.9, to: o }); k.noise({ d: 0.05, g: 0.55, type: 'bandpass', f: 850, q: 1.4, to: o }); k.metal(0.003, k.j(980, 0.04), 0.2, 0.12, [1, 1.7, 2.6]); k.noise({ n: 'pink', t: 0.02, a: 0.03, d: 0.6, g: 0.3, f: 800, f1: 200 }); } },
  mlrs: { dur: 2.3, n: 4, build: k => { const o = k.drive(2.4); k.noise({ d: 0.08, g: 0.9, f: 2600, f1: 300, to: o }); k.tone({ f: 105, f1: 42, d: 0.22, g: 0.9, to: o }); const am = k.gain(0.75, o); k.lfo(am.gain, k.j(31), 0.22, 'sawtooth'); whoosh(k, 0.02, 1.9, 2300, 480, 1.5, { a: 0.09, q: 0.6, to: am }); k.tone({ t: 0.03, type: 'sawtooth', f: k.j(620), f1: 210, ft: 1.3, d: 1.5, g: 0.12, a: 0.12, to: am }); } },
  rocketpod: { dur: 1.8, n: 4, build: k => { const hp = k.filter('highpass', 190, 0.7), o = k.drive(2.8, hp); k.noise({ d: 0.05, g: 1, f: 3500, f1: 700, to: o }); k.metal(0.002, k.j(720), 0.3, 0.5, [1, 1.5, 2.2], o); const am = k.gain(0.6, o); k.lfo(am.gain, k.j(41), 0.38, 'square'); whoosh(k, 0.02, 1.4, 2900, 1100, 0.9, { a: 0.03, q: 2, to: am }); k.tone({ t: 0.02, type: 'sawtooth', f: k.j(1150), f1: 430, ft: 1, d: 1.2, g: 0.34, a: 0.05, to: am }); } }, // borudan çıkan cızırtılı, titrek çığlık
  throw: hit(3, 0.4, k => { k.metal(0.002, k.j(3100), 0.05, 0.4, [1, 1.7]); k.noise({ t: 0.05, a: 0.06, d: 0.22, g: 0.7, type: 'bandpass', f: 700, f1: 1500, q: 1 }); }),
  fpvlaunch: hit(2, 1.1, k => { const f = k.filter('bandpass', 1500, 0.6); for (const m of [1, 1.03, 2.02, 3.1]) { const o = k.tone({ type: 'sawtooth', a: 0.3, h: 0.3, f: 120 * m, f1: 480 * m, ft: 0.8, d: 0.45, g: 0.35 / m, to: f }); o.detune.value = k.range(-20, 20); } k.noise({ a: 0.3, d: 0.6, g: 0.3, type: 'highpass', f: 3000 }); }),
  far_boom: { dur: 3.2, n: 5, build: k => { const o = k.filter('highpass', 26, 0.6), am = k.gain(0.75, o); k.wander(am.gain, 0.4, 5); k.noise({ n: 'brown', a: 0.03, d: 2.4, g: 1.6, f: k.j(230, 0.2), f1: 85, ft: 1.6, to: am }); k.tone({ f: k.j(58), f1: 30, d: 0.8, g: 0.9, a: 0.02, to: o }); k.noise({ n: 'pink', a: 0.015, d: 0.3, g: 0.8, f: 480, f1: 160, to: o }); k.noise({ n: 'brown', t: k.j(0.55, 0.3), a: 0.12, d: 1.5, g: 0.9, f: 170, to: am }); } },

  // patlamalar
  ex_frag: B(4, 1.7, { crack: 1.7, body: 1.4, f0: 5200, f1: 280, bd: 0.2, sub: 1.2, s0: 112, s1: 44, sd: 0.24, rumble: 0.3, rf: 480, rl: 1, debris: 0.2, df: 3000, dl: 0.75, drive: 3, echo: [[0.13, 0.16, 1200], [0.27, 0.08, 800]] }),
  ex_he: B(4, 3, { crack: 1, body: 1.8, f0: 3000, f1: 120, bd: 0.5, sub: 2.1, s0: 74, s1: 27, sd: 0.7, rumble: 0.85, rf: 330, rl: 2, debris: 0.26, df: 1700, dl: 1.5, drive: 3.8, echo: [[0.24, 0.2, 600], [0.5, 0.12, 400]] }),
  ex_at: B(3, 2, { crack: 1.9, body: 1.4, f0: 6000, f1: 330, bd: 0.2, sub: 1.4, s0: 96, s1: 40, sd: 0.3, rumble: 0.35, rf: 420, rl: 1.2, debris: 0.14, df: 3600, dl: 0.8, drive: 3.4, metal: 0.3, echo: [[0.17, 0.15, 1100]] }),
  ex_ied: B(3, 3.4, { crack: 0.6, body: 2, f0: 1700, f1: 85, bd: 0.75, sub: 2.6, s0: 60, s1: 23, sd: 0.95, rumble: 1.1, rf: 240, rl: 2.3, debris: 0.5, df: 950, dl: 2.2, drive: 4.6, echo: [[0.29, 0.2, 480]] }),
  ex_fpv: B(4, 1.5, { crack: 2, body: 1.2, f0: 7000, f1: 520, bd: 0.13, sub: 1, s0: 136, s1: 56, sd: 0.17, rumble: 0.2, rf: 560, rl: 0.8, debris: 0.2, df: 4600, dl: 0.6, drive: 3, metal: 0.12, echo: [[0.11, 0.2, 1700], [0.21, 0.1, 1100]] }),
  ex_bomb: B(3, 4.4, { crack: 1, body: 2.2, f0: 2400, f1: 65, bd: 0.95, sub: 3, s0: 54, s1: 20, sd: 1.35, rumble: 1.5, rf: 230, rl: 3.4, debris: 0.3, df: 1200, dl: 2.4, drive: 4.6, echo: [[0.36, 0.28, 420], [0.78, 0.18, 300], [1.3, 0.1, 220]] }),
  ex_cook: B(3, 2.6, { crack: 1.2, body: 1.5, f0: 3600, f1: 190, bd: 0.36, sub: 1.5, s0: 88, s1: 34, sd: 0.4, rumble: 0.6, rf: 520, rl: 1.9, debris: 0.55, df: 2300, dl: 1.9, drive: 3.6, metal: 0.42, echo: [[0.19, 0.4, 1500], [0.34, 0.3, 1300], [0.47, 0.34, 1700], [0.83, 0.2, 1000]] }),
  ex_missile: { dur: 8, n: 2, ch: 2, build: k => { // çatlama → kısa emilme → dev gümbürtü → tepeden tepeye yuvarlanan yankı
    k.noise({ d: 0.05, g: 0.7, type: 'highpass', f: 1200, a: 0.0004 }); k.noise({ d: 0.16, g: 0.5, f: 1800, f1: 200 });
    blast(k, { pre: 0.17, crack: 0.8, body: 2.6, f0: 1900, f1: 48, bd: 1.7, sub: 3.4, s0: 46, s1: 17.5, sd: 2.4, rumble: 2.4, rf: 190, rl: 9, debris: 0.26, df: 900, dl: 3.6, drive: 5 });
    [[0.62, -0.7, 0.55, 380], [1.15, 0.65, 0.5, 300], [1.85, -0.4, 0.42, 240], [2.7, 0.5, 0.33, 200], [3.75, -0.2, 0.24, 160]].forEach(([t, pan, g, f]) => { const p = k.c.createStereoPanner(); p.pan.value = pan; p.connect(k.out); k.noise({ n: 'brown', t: k.j(t, 0.08), a: 0.16, d: 2.3, g: g * 4, f: f * 1.2, f1: f * 0.6, ft: 2, to: p }); });
  } },
  splash: hit(3, 1.6, k => { k.tone({ f: 120, f1: 45, d: 0.2, g: 0.8 }); k.noise({ a: 0.04, d: 0.8, g: 1, type: 'bandpass', f: 1300, f1: 3200, q: 0.5 }); k.grains(0.35, 1, 3200, 1.6, 3.5, { a: 0.3 }); k.grains(0.45, 1, 1500, 4, 5, { sparse: true, a: 0.2 }); }),

  // isabetler
  hit_ground: hit(6, 0.42, k => { k.noise({ n: 'pink', d: 0.07, g: 1.3, f: k.j(1100, 0.25), f1: 260, q: 1 }); k.tone({ f: k.j(150), f1: 70, d: 0.06, g: 0.7 }); k.grains(0.015, 0.28, k.j(2300, 0.3), 1.4, 2.2); }),
  hit_wall: hit(6, 0.5, k => { k.noise({ d: 0.022, g: 1.1, type: 'bandpass', f: k.j(3300, 0.25), q: 1.1 }); k.noise({ d: 0.06, g: 0.7, f: 1700, f1: 500 }); k.tone({ f: k.j(520, 0.2), f1: 260, d: 0.03, g: 0.4 }); k.grains(0.02, 0.38, k.j(4200, 0.2), 2, 2.8); k.grains(0.05, 0.4, 1400, 3, 4, { sparse: true }); }),
  hit_armor: hit(6, 1.1, k => { k.noise({ d: 0.012, g: 1.1, type: 'highpass', f: 2600 }); k.metal(0, k.j(760, 0.3), 0.85, 0.75, [1, 1.52, 2.34, 3.17, 4.41, 6.1]); k.noise({ d: 0.05, g: 0.5, type: 'bandpass', f: 1500, q: 2 }); k.tone({ f: 190, f1: 90, d: 0.06, g: 0.5 }); }),
  hit_flesh: hit(4, 0.24, k => { k.noise({ n: 'pink', d: 0.07, g: 1.2, f: k.j(620), f1: 180, q: 1.2 }); k.tone({ f: 130, f1: 62, d: 0.08, g: 0.9 }); k.noise({ t: 0.012, d: 0.04, g: 0.28, type: 'bandpass', f: 1700, q: 1.2 }); }),
  hit_wood: hit(5, 0.4, k => { k.metal(0, k.j(430, 0.25), 0.075, 1, [1, 1.9, 3.1, 4.4]); k.noise({ d: 0.02, g: 0.9, type: 'bandpass', f: 1900, q: 1 }); k.grains(0.015, 0.22, k.j(2800), 2.4, 2.4); }),
  hit_sand: hit(4, 0.38, k => { k.noise({ n: 'brown', d: 0.12, g: 2, f: k.j(420), f1: 130 }); k.tone({ f: 105, f1: 58, d: 0.09, g: 0.8 }); k.noise({ t: 0.02, a: 0.02, d: 0.24, g: 0.35, type: 'highpass', f: 3300 }); }),
  hit_water: hit(4, 0.6, k => { k.noise({ a: 0.004, d: 0.24, g: 0.9, type: 'bandpass', f: k.j(1700), f1: 3600, q: 0.8 }); for (let i = 0; i < 4; i++) { const f = k.range(480, 1300); k.tone({ t: 0.03 + i * k.range(0.03, 0.07), f, f1: f * 1.8, ft: 0.04, d: 0.05, g: 0.45, a: 0.004 }); } }),
  rico: hit(7, 0.95, (k, v) => { const f = k.range(1500, 3300), up = v % 3 === 0; k.noise({ d: 0.012, g: 0.9, type: 'highpass', f: 2300 }); const am = k.gain(0.7); k.lfo(am.gain, k.range(22, 55), 0.3); for (const [m, g] of [[1, 1], [1.505, 0.4], [2.02, 0.22]]) k.tone({ t: 0.004, f: f * m, f1: f * m * (up ? 1.35 : k.range(0.35, 0.55)), ft: 0.7, d: k.range(0.45, 0.8), g: 0.6 * g, a: 0.012, to: am }); k.noise({ a: 0.02, d: 0.4, g: 0.55, type: 'bandpass', f: f * 1.4, f1: f * 0.6, ft: 0.4, q: 7 }); }),
  whiz: hit(6, 0.42, k => { const f = k.range(2100, 3600); k.noise({ a: k.range(0.05, 0.09), d: 0.22, g: 1.4, type: 'bandpass', f, f1: f * 0.33, ft: 0.28, q: 5 }); k.noise({ a: 0.06, d: 0.2, g: 0.12, type: 'highpass', f: 4200 }); }),
  snap: hit(6, 0.22, k => { const o = k.drive(2.4); k.noise({ d: 0.009, g: 1.6, type: 'highpass', f: k.j(3600), a: 0.0002, to: o }); k.tone({ type: 'sawtooth', f: k.j(2700, 0.2), f1: 700, ft: 0.003, d: 0.006, g: 0.9, a: 0.0002, to: o }); k.noise({ t: 0.004, d: 0.09, g: 0.28, type: 'bandpass', f: 2400, f1: 900, q: 1 }); k.delay(k.j(0.034), 0.2, 2600, o); }),
  hit_ac: B(4, 0.95, { crack: 1.4, body: 1.1, f0: 4400, f1: 420, bd: 0.1, sub: 0.8, s0: 145, s1: 62, sd: 0.12, rumble: 0.18, rf: 560, rl: 0.5, debris: 0.22, df: 3300, dl: 0.45, drive: 2.6 }),

  // yapılar ve enkaz
  collapse: { dur: 5.2, n: 2, ch: 2, build: k => {
    const o = k.drive(2.2), am = k.gain(0.7, o); k.wander(am.gain, 0.45, 4); k.noise({ n: 'brown', a: 0.35, h: 0.8, d: 3, g: 2.6, f: 480, f1: 130, ft: 3.6, to: am }); k.tone({ f: 52, f1: 24, d: 1.6, g: 1.2, a: 0.1, to: o });
    for (let i = 0; i < 16; i++) { const t = 0.05 + Math.pow(i / 16, 1.4) * 2.9 + k.r() * 0.12, p = k.c.createStereoPanner(); p.pan.value = k.range(-0.8, 0.8); p.connect(o); const g = k.range(0.5, 1) * (1 - i / 22); k.noise({ n: 'pink', t, d: k.range(0.1, 0.35), g: g * 1.7, f: k.range(500, 1900), f1: 140, to: p }); k.tone({ t, f: k.range(80, 150), f1: 45, d: 0.16, g: g * 0.9, to: p }); if (i % 4 === 1) k.metal(t, k.range(240, 620), 0.4, 0.14 * g, [1, 1.45, 2.3], p); }
    k.grains(0.3, 3.4, 2100, 1, 3.4, { a: 0.5 }); k.grains(0.6, 4, 1100, 2.4, 6, { sparse: true, a: 0.6 }); k.noise({ n: 'pink', t: 0.7, a: 1, d: 3, g: 0.4, type: 'highpass', f: 2400 });
  } },
  struct_hit: B(4, 1.5, { crack: 0.7, body: 1.4, f0: 2300, f1: 210, bd: 0.18, sub: 1.1, s0: 92, s1: 44, sd: 0.2, rumble: 0.4, rf: 420, rl: 0.9, debris: 0.6, df: 1800, dl: 1, drive: 2.6 }),
  treefall: hit(2, 2.1, k => { for (let i = 0; i < 9; i++) k.metal(0.02 + Math.pow(i / 9, 0.7) * 0.75 + k.r() * 0.03, k.range(280, 720), 0.06, k.range(0.4, 0.9), [1, 1.8, 2.9, 4.6]); k.tone({ t: 0.1, type: 'sawtooth', f: 150, f1: 95, d: 0.6, g: 0.1, a: 0.2, to: k.filter('bandpass', 700, 3) }); k.noise({ t: 0.5, a: 0.45, d: 0.7, g: 0.9, type: 'bandpass', f: 2600, f1: 1500, q: 0.5 }); k.noise({ n: 'brown', t: 1.12, d: 0.4, g: 2.4, f: 300, f1: 100 }); k.tone({ t: 1.12, f: 80, f1: 42, d: 0.25, g: 1 }); k.grains(1.13, 0.7, 2400, 1.4, 2.4); }),
  propcrash: hit(3, 1.3, k => { k.noise({ d: 0.12, g: 1.1, f: 2400, f1: 400 }); for (let i = 0; i < 6; i++) k.metal(i * k.range(0.03, 0.09), k.range(210, 900), k.range(0.15, 0.5), 0.5 / (1 + i * 0.3), [1, 1.41, 2.23, 3.4]); k.tone({ f: 120, f1: 55, d: 0.15, g: 0.8 }); k.grains(0.06, 0.8, 4600, 3, 3.6); }),
  wreck: { dur: 3, n: 2, build: k => { blast(k, { crack: 1, body: 1.6, f0: 2600, f1: 140, bd: 0.4, sub: 1.8, s0: 76, s1: 30, sd: 0.5, rumble: 0.8, rf: 420, rl: 2.2, debris: 0.3, df: 2700, dl: 1.6, drive: 3.6, metal: 0.6 }); for (let i = 0; i < 9; i++) k.metal(0.12 + i * k.range(0.08, 0.17), k.range(180, 760), k.range(0.3, 0.9), k.range(0.25, 0.6), [1, 1.41, 2.23, 3.3]); const f = k.filter('bandpass', 900, 4, k.gain(0.6)); k.tone({ t: 0.35, type: 'sawtooth', f: 205, f1: 118, ft: 1, d: 1.2, g: 1, a: 0.2, to: f }); } },

  // işçilik ve ayrıntı
  dig: hit(6, 0.75, k => { k.noise({ a: 0.012, d: 0.13, g: 1, type: 'bandpass', f: k.j(2100), f1: 3300, q: 1.2 }); k.metal(0.004, k.j(1550), 0.07, 0.16, [1, 1.6, 2.7]); k.grains(0.02, 0.2, 1500, 1.2, 2.4); const t = k.j(0.36, 0.12); k.noise({ n: 'pink', t, a: 0.012, d: 0.2, g: 1.1, f: 900, f1: 260 }); k.grains(t, 0.26, 1100, 1.4, 3); }),
  build: hit(6, 0.5, (k, v) => { if (v % 3 === 2) { for (let i = 0; i < 6; i++) k.metal(i * 0.055, 2500 + i * 40, 0.024, 0.6, [1, 1.7]); } else { const a = k.j(v % 3 ? 900 : 560, 0.12); k.metal(0, a, 0.34, 0.9, [1, 1.58, 2.6, 4.2]); k.noise({ d: 0.02, g: 0.8, type: 'bandpass', f: 2400, q: 1 }); k.tone({ f: 170, f1: 100, d: 0.05, g: 0.7 }); } }),
  built: hit(2, 0.9, k => { k.tone({ f: 110, f1: 60, d: 0.18, g: 1 }); k.noise({ d: 0.05, g: 0.8, f: 1800, f1: 400 }); k.metal(0.004, 420, 0.25, 0.4); k.metal(0.17, 1280, 0.12, 0.4, [1, 1.52, 2.4]); k.metal(0.26, 1720, 0.22, 0.4, [1, 1.52, 2.4]); }),
  reload_s: hit(4, 1.35, k => { const mt = (t: number, f: number, g: number) => { k.metal(t, k.j(f), 0.05, g, [1, 1.47, 2.2, 3.1]); k.noise({ t, d: 0.02, g: g * 1.1, type: 'bandpass', f: f * 1.1, q: 1.2 }); }; mt(0.01, 1700, 0.5); k.noise({ t: 0.06, a: 0.04, d: 0.12, g: 0.25, type: 'bandpass', f: 1500, f1: 2600, q: 1 }); const t = k.j(0.55); mt(t, 1100, 0.8); k.tone({ t, f: 190, f1: 120, d: 0.04, g: 0.5 }); mt(t + 0.31, 1950, 0.6); mt(t + 0.41, 1450, 0.95); }),
  reload_l: hit(3, 2, k => { const mt = (t: number, f: number, g: number) => { k.metal(t, k.j(f), 0.09, g, [1, 1.47, 2.2, 3.1]); k.noise({ t, d: 0.03, g, type: 'bandpass', f: f * 1.3, q: 1 }); }; mt(0.01, 820, 0.8); for (let i = 0; i < 9; i++) k.metal(0.4 + i * k.range(0.05, 0.065), k.range(2300, 3400), 0.03, 0.3, [1, 1.6]); mt(1.12, 640, 1); mt(1.42, 1180, 0.7); mt(1.55, 900, 0.95); }),
  reload_t: hit(2, 2, k => { k.metal(0.01, 310, 0.35, 0.7, [1, 1.5, 2.3, 3.6]); k.noise({ d: 0.06, g: 0.7, f: 1300, f1: 300 }); k.noise({ t: 0.4, a: 0.15, d: 0.4, g: 0.5, type: 'bandpass', f: 650, f1: 1200, q: 2 }); k.tone({ t: 0.95, f: 105, f1: 52, d: 0.2, g: 1.1 }); k.metal(0.95, 230, 0.6, 0.9, [1, 1.38, 2.1, 3.2]); k.noise({ t: 0.95, d: 0.08, g: 0.9, f: 1600, f1: 300 }); }),
  wire: hit(4, 0.7, k => { for (let i = 0; i < 9; i++) k.metal(0.005 + k.r() * 0.36, k.range(2300, 5600), k.range(0.05, 0.16), k.range(0.15, 0.55), [1, 1.34, 1.91]); k.noise({ a: 0.05, d: 0.35, g: 0.25, type: 'bandpass', f: 5200, q: 2.5 }); }),
  step_soft: hit(6, 0.22, k => { k.noise({ n: 'pink', a: 0.006, d: 0.075, g: 1, f: k.j(700, 0.25), f1: 260 }); k.grains(0.005, 0.12, k.j(2900, 0.25), 1, 1.5); }),
  step_hard: hit(6, 0.18, k => { k.noise({ d: 0.028, g: 0.9, type: 'bandpass', f: k.j(1500, 0.25), q: 1.2 }); k.tone({ f: k.j(185), f1: 95, d: 0.04, g: 0.7 }); k.grains(0.01, 0.09, 4200, 1.6, 1.4); }),
  step_water: hit(5, 0.5, k => { k.noise({ a: 0.02, d: 0.26, g: 0.9, type: 'bandpass', f: k.j(900, 0.2), f1: 2500, q: 0.8 }); for (let i = 0; i < 4; i++) { const f = k.range(420, 1100); k.tone({ t: 0.05 + k.r() * 0.2, f, f1: f * 1.7, ft: 0.04, d: 0.06, g: 0.35, a: 0.004 }); } }),
  bodyfall: hit(3, 0.65, k => { k.noise({ n: 'brown', a: 0.01, d: 0.16, g: 2.4, f: 380, f1: 120 }); k.tone({ f: 88, f1: 46, d: 0.14, g: 1, a: 0.004 }); k.noise({ t: 0.03, a: 0.02, d: 0.16, g: 0.35, type: 'bandpass', f: 2100, q: 0.8 }); k.metal(k.j(0.17, 0.2), k.j(1300), 0.07, 0.3, [1, 1.6, 2.4]); }),
  door: hit(2, 0.7, k => { k.metal(0, 1700, 0.04, 0.4, [1, 1.5]); k.tone({ t: 0.05, type: 'sawtooth', f: 330, f1: 470, d: 0.24, g: 0.25, a: 0.06, to: k.filter('bandpass', 1300, 5) }); k.tone({ t: 0.38, f: 135, f1: 70, d: 0.12, g: 1 }); k.metal(0.38, 310, 0.09, 0.7, [1, 1.9, 3.1]); k.noise({ t: 0.38, d: 0.05, g: 0.7, f: 1300, f1: 300 }); }),
  hatch: hit(2, 1.1, k => { k.tone({ type: 'sawtooth', f: 240, f1: 330, d: 0.4, g: 0.3, a: 0.08, to: k.filter('bandpass', 1700, 8) }); k.metal(0.46, 185, 0.5, 0.9, [1, 1.47, 2.32, 3.5]); k.tone({ t: 0.46, f: 95, f1: 48, d: 0.2, g: 1 }); k.noise({ t: 0.46, d: 0.06, g: 0.8, f: 1100, f1: 250 }); k.grains(0.5, 0.4, 1700, 1.5, 2); }),
  hiss: hit(2, 2.6, k => { k.metal(0, 1500, 0.05, 0.4); k.noise({ d: 0.09, g: 0.9, f: 900, f1: 250 }); k.noise({ t: 0.06, a: 0.12, h: 0.7, d: 1.5, g: 0.6, type: 'bandpass', f: 4200, f1: 2600, ft: 2, q: 0.6 }); }),
  pickup: hit(3, 0.45, k => { k.noise({ a: 0.03, d: 0.16, g: 0.6, type: 'bandpass', f: 1700, q: 0.8 }); for (let i = 0; i < 3; i++) k.metal(0.05 + i * k.range(0.05, 0.09), k.range(1900, 3100), 0.05, 0.5, [1, 1.56, 2.3]); }),
  heal: hit(3, 0.9, k => { for (let i = 0; i < 26; i++) k.noise({ t: 0.01 + i * 0.011, d: 0.007, g: k.range(0.4, 1), type: 'bandpass', f: 2700, q: 0.9 }); k.noise({ t: 0.48, a: 0.08, d: 0.22, g: 0.5, type: 'bandpass', f: 1200, f1: 2100, q: 0.9 }); }),
  siren: { dur: 7, n: 1, build: k => { // cephe gerisi sireni: iki uyumsuz rotor, uzaktan
    const lp = k.filter('lowpass', 1100, 0.8), am = k.gain(1, lp); am.gain.setValueAtTime(0, 0); am.gain.linearRampToValueAtTime(1, 1.4); am.gain.setValueAtTime(1, 5); am.gain.linearRampToValueAtTime(0, 6.9);
    for (const [m, g] of [[1, 0.5], [1.189, 0.32], [2.01, 0.1]]) { const o = k.c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(170 * m, 0); o.frequency.exponentialRampToValueAtTime(415 * m, 2.1); o.frequency.setValueAtTime(415 * m, 3); o.frequency.exponentialRampToValueAtTime(235 * m, 4.5); o.frequency.exponentialRampToValueAtTime(330 * m, 5.6); o.connect(k.gain(g, am)); o.start(); } } },
  suck: hit(1, 1.2, k => { k.noise({ n: 'pink', a: 0.85, d: 0.12, g: 1, type: 'bandpass', f: 260, f1: 2200, ft: 0.85, q: 1.2 }); k.tone({ f: 38, f1: 90, ft: 0.85, a: 0.85, d: 0.1, g: 0.8 }); }),

  // ---------------------------------------------------------------- döngüler
  l_diesel: { dur: 2, n: 2, loop: 0.25, build: (k, v) => engine(k, v ? 26 : 22, 12, 900, 1.1, 0.5) },      // tank / kundağı motorlu: ağır dizel, kompresör ıslığı
  l_truck: { dur: 1.6, n: 2, loop: 0.2, build: (k, v) => engine(k, v ? 38 : 34, 6, 1300, 0.7, 0.16) },
  l_light: { dur: 1.4, n: 2, loop: 0.2, build: (k, v) => engine(k, v ? 58 : 52, 4, 2000, 0.5, 0) },
  l_ugv: { dur: 1.5, n: 1, loop: 0.2, build: k => { const f = k.filter('bandpass', 1100, 0.7); for (const [m, g] of [[1, 0.5], [2, 0.35], [3.02, 0.25], [7.1, 0.2]]) { const o = k.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 164 * m; o.connect(k.gain(g, f)); k.lfo(o.frequency, 9, 2 * m); o.start(); } k.grains(0, 9, 2600, 1.2, 2); } },
  l_tracks: { dur: 2.4, n: 2, loop: 0.3, build: k => { // bakla vuruşları + gıcırtı
    for (let i = 0; i < 32; i++) { const t = i * 2.7 / 32; k.metal(t, k.j(420, 0.2), 0.05, 0.4 * k.range(0.6, 1), [1, 1.62, 2.7, 4.3]); k.noise({ t, d: 0.03, g: 0.4, type: 'bandpass', f: k.j(1700), q: 1 }); }
    for (let i = 0; i < 4; i++) { const f = k.range(1250, 2100); k.tone({ t: i * 0.62 + k.r() * 0.2, type: 'sawtooth', f, f1: f * k.range(0.85, 1.2), d: 0.5, g: 0.34, a: 0.08, to: k.filter('bandpass', f * 1.5, 4) }); }
    const am = k.gain(0.8); k.wander(am.gain, 0.2, 8); k.noise({ n: 'brown', h: 9, d: 1, g: 0.35, f: 340, to: am }); k.grains(0, 12, 1900, 0.9, 1.6);
  } },
  l_fpv: { dur: 1.6, n: 2, loop: 0.25, build: (k, v) => rotor(k, v ? 236 : 218, [1, 1.021, 0.984, 1.043], 2600, 1) },
  l_recon: { dur: 1.8, n: 1, loop: 0.25, build: k => rotor(k, 104, [1, 1.012, 0.991], 1100, 0.4) },
  l_jet: { dur: 2.2, n: 1, loop: 0.3, build: k => { const o = k.drive(2), am = k.gain(0.8, o); k.wander(am.gain, 0.18, 12); k.noise({ n: 'brown', h: 9, d: 1, g: 1.7, f: 700, to: am }); k.noise({ n: 'pink', h: 9, d: 1, g: 0.9, type: 'bandpass', f: 1500, q: 0.5, to: am }); for (const [f, g] of [[2350, 0.06], [2790, 0.045], [4710, 0.03]]) k.tone({ f, h: 9, d: 1, g }); } },
  l_rocket: { dur: 1.6, n: 1, loop: 0.25, build: k => { const am = k.gain(0.75); k.wander(am.gain, 0.25, 32); k.noise({ h: 9, d: 1, g: 1, type: 'bandpass', f: 1700, q: 0.7, to: am }); k.noise({ n: 'brown', h: 9, d: 1, g: 0.35, f: 420, to: am }); k.tone({ type: 'sawtooth', f: 330, h: 9, d: 1, g: 0.07, to: am }); } },
  l_whistle: { dur: 1.5, n: 1, loop: 0.25, build: k => { for (const [f, g] of [[1180, 0.5], [1204, 0.4], [2371, 0.13]]) { const o = k.tone({ f, h: 9, d: 1, g }); k.wander(o.frequency, f * 0.006, 14); } k.noise({ h: 9, d: 1, g: 2, type: 'bandpass', f: 1240, q: 9 }); k.noise({ h: 9, d: 1, g: 0.25, type: 'bandpass', f: 3000, q: 1 }); } },
  l_fire: { dur: 3.2, n: 1, loop: 0.4, build: k => { const am = k.gain(0.7); k.wander(am.gain, 0.4, 5); k.noise({ n: 'brown', h: 9, d: 1, g: 0.45, f: 420, to: am }); k.noise({ n: 'pink', h: 9, d: 1, g: 0.45, type: 'bandpass', f: 900, q: 0.6, to: am }); k.grains(0, 40, 2100, 1.4, 5, { sparse: true }); k.grains(0, 40, 4300, 1, 4, { sparse: true, rate: 1.7 }); k.grains(0, 40, 3000, 1, 1.1); } },

  // ---------------------------------------------------------------- ortam (stereo döngüler)
  a_wind: amb(7, k => side(k, (to, s) => { for (const [f, g] of [[260, 1], [620, 0.6], [1500, 0.16]]) { const a = k.gain(g * 0.7, to), b = k.filter('bandpass', f, 0.9, a); k.wander(a.gain, g * 0.4, 0.45); k.wander(b.frequency, f * 0.22, 0.5); k.src('pink', 0, k.dur, 1 + s * 0.03).connect(b); } })),
  a_dust: amb(6, k => side(k, (to) => { const a = k.gain(0.7, to), b = k.filter('bandpass', 900, 0.8, a); k.wander(a.gain, 0.35, 0.7); k.wander(b.frequency, 260, 0.6); k.src('pink').connect(b); const h = k.gain(0.16, to); k.wander(h.gain, 0.08, 0.9); k.src('white').connect(k.filter('highpass', 4200, 0.5, h)); })),
  a_rain: amb(5, k => side(k, (to) => { k.src('pink').connect(k.filter('highpass', 900, 0.4, k.gain(0.5, to))); k.src('white').connect(k.filter('bandpass', 5200, 0.5, k.gain(0.09, to))); k.src('dust', 0, k.dur, 1.3).connect(k.filter('bandpass', 2700, 1.4, k.gain(1.6, to))); k.src('dustSparse').connect(k.filter('bandpass', 1150, 6, k.gain(4, to))); k.src('brown').connect(k.filter('lowpass', 260, 0.5, k.gain(0.3, to))); })),
  a_night: amb(6, k => side(k, (to, s) => { // cırcır böcekleri: 3 taşıyıcı, farklı darbe düzeni
    const v = [[4150, 13.2, 1.1, 0.22], [4620, 17.5, 0.7, 0.13], [3380, 9.4, 1.7, 0.1]]; v.forEach(([f, r, p, g], i) => { const gate = k.gain(0, to); const t0 = 0.1 * i + s * 0.23; for (let t = t0; t < k.dur; t += p * k.range(0.9, 1.15)) { const n = 3 + (i * 2 + s) % 4; for (let q = 0; q < n; q++) { const at = t + q / r; gate.gain.setValueAtTime(0, at); gate.gain.linearRampToValueAtTime(g * (i === s ? 1 : 0.45), at + 0.012); gate.gain.linearRampToValueAtTime(0, at + 0.6 / r); } } const o = k.c.createOscillator(); o.frequency.value = f * (1 + s * 0.004); o.connect(gate); o.start(); }); k.src('pink').connect(k.filter('lowpass', 420, 0.5, k.gain(0.1, to))); })),
  a_day: amb(5, k => side(k, (to, s) => { const a = k.gain(0.14, to), b = k.filter('bandpass', 6100, 5, a); k.lfo(a.gain, 41 + s * 2, 0.07, 'triangle'); k.wander(a.gain, 0.05, 0.5); k.src('white').connect(b); const c = k.gain(0.05, to); k.lfo(c.gain, 23, 0.035); k.src('white').connect(k.filter('bandpass', 3700, 9, c)); k.src('pink').connect(k.filter('lowpass', 500, 0.5, k.gain(0.07, to))); })),
  a_cave: amb(7, k => side(k, (to, s) => { k.src('brown').connect(k.filter('lowpass', 120, 0.9, k.gain(1.1, to))); k.src('pink').connect(k.filter('bandpass', 320, 3, k.gain(0.12, to))); for (let i = 0; i < 3; i++) { const t = 0.6 + i * 2.2 + s * 1.1 + k.r() * 0.6, f = k.range(900, 1700); for (let e = 0; e < 4; e++) k.tone({ t: t + e * 0.17, f, f1: f * 1.5, ft: 0.03, d: 0.12, g: 0.22 / (1 + e * 1.4), a: 0.003, to }); } })),
  bird: hit(5, 0.9, (k, v) => { const n = 2 + (v % 3), f = k.range(2300, 3900); for (let i = 0; i < n; i++) k.tone({ t: i * k.range(0.12, 0.2), f: f * k.range(0.9, 1.15), f1: f * k.range(0.75, 1.35), ft: 0.08, d: 0.13, g: 0.6, a: 0.012 }); }),

  // ---------------------------------------------------------------- arayüz
  ui_click: hit(2, 0.09, k => { k.noise({ d: 0.008, g: 0.9, type: 'bandpass', f: 2600, q: 1.2 }); k.tone({ f: 900, f1: 420, ft: 0.01, d: 0.03, g: 0.6 }); }),
  ui_hover: hit(2, 0.05, k => { k.noise({ d: 0.01, g: 0.8, type: 'bandpass', f: 4200, q: 2 }); k.tone({ f: 1900, d: 0.016, g: 0.25 }); }),
  ui_open: hit(1, 0.34, k => { k.noise({ a: 0.05, d: 0.16, g: 0.7, type: 'bandpass', f: 700, f1: 3200, q: 1.2 }); k.metal(0.1, 1300, 0.05, 0.4, [1, 1.52]); k.noise({ t: 0.1, d: 0.014, g: 0.7, type: 'bandpass', f: 2200, q: 1 }); }),
  ui_close: hit(1, 0.3, k => { k.noise({ a: 0.02, d: 0.16, g: 0.7, type: 'bandpass', f: 2800, f1: 500, q: 1.2 }); k.tone({ t: 0.09, f: 300, f1: 130, d: 0.06, g: 0.7 }); k.noise({ t: 0.09, d: 0.014, g: 0.6, type: 'bandpass', f: 1300, q: 1 }); }),
  ui_error: hit(1, 0.36, k => { const f = k.filter('bandpass', 900, 0.8); for (const t of [0, 0.12]) { k.tone({ t, type: 'square', f: 196, h: 0.05, d: 0.04, g: 0.6, to: f }); k.tone({ t, type: 'square', f: 208, h: 0.05, d: 0.04, g: 0.5, to: f }); } k.noise({ h: 0.17, d: 0.08, g: 0.16, type: 'bandpass', f: 1800, q: 0.8 }); }),
  ui_buy: hit(1, 0.5, k => { k.noise({ d: 0.012, g: 0.7, type: 'bandpass', f: 1800, q: 1 }); k.metal(0.002, 760, 0.1, 0.5, [1, 1.51, 2.4]); [880, 1174].forEach((f, i) => k.tone({ t: 0.1 + i * 0.085, type: 'triangle', f, h: 0.03, d: 0.09, g: 0.4 })); k.noise({ t: 0.08, h: 0.16, d: 0.1, g: 0.1, type: 'bandpass', f: 2200, q: 0.8 }); }),
  ui_place: hit(2, 0.4, k => { k.tone({ f: 150, f1: 62, d: 0.13, g: 1 }); k.noise({ n: 'pink', d: 0.07, g: 0.9, f: 1300, f1: 260 }); k.grains(0.01, 0.2, 2300, 1.2, 1.8); k.metal(0.05, 1900, 0.04, 0.2, [1, 1.5]); }),
  ui_select: hit(3, 0.14, (k, v) => { k.noise({ d: 0.006, g: 0.6, type: 'bandpass', f: 3200, q: 1.4 }); k.tone({ type: 'triangle', f: 620 + v * 45, f1: 780 + v * 45, ft: 0.03, h: 0.012, d: 0.05, g: 0.55 }); }),
  ui_order: hit(3, 0.24, (k, v) => { const b = k.filter('bandpass', 1500, 0.6); k.noise({ d: 0.01, g: 0.9, type: 'bandpass', f: 2100, q: 1, to: b }); k.tone({ type: 'square', f: 540 + v * 20, h: 0.025, d: 0.03, g: 0.4, to: b }); k.tone({ t: 0.065, type: 'square', f: 405 + v * 15, h: 0.025, d: 0.04, g: 0.4, to: b }); k.noise({ h: 0.09, d: 0.06, g: 0.2, type: 'bandpass', f: 1700, q: 0.8, to: b }); }),
  // uyarılar: telsiz bandında kısa kodlar
  al_attack: alert([[392, 0, 0.09], [392, 0.14, 0.09], [523, 0.28, 0.16]], 'square'),
  al_hq: alert([[330, 0, 0.16], [311, 0.2, 0.16], [330, 0.4, 0.16], [311, 0.6, 0.24]], 'sawtooth'),
  al_point: alert([[440, 0, 0.1], [587, 0.13, 0.18]], 'triangle'),
  al_incoming: { dur: 0.95, n: 1, build: k => { const b = k.filter('bandpass', 1300, 0.6); for (let i = 0; i < 3; i++) k.tone({ t: i * 0.27, type: 'sawtooth', f: 520, f1: 980, ft: 0.18, h: 0.13, d: 0.06, g: 0.6, to: b }); k.noise({ h: 0.75, d: 0.1, g: 0.09, type: 'bandpass', f: 1900, q: 0.8 }); } },
  al_squadlost: alert([[349, 0, 0.16], [294, 0.2, 0.16], [208, 0.4, 0.34]], 'triangle'),
  al_reinforce: alert([[294, 0, 0.09], [440, 0.11, 0.09], [659, 0.22, 0.2]], 'triangle'),
  al_low: alert([[233, 0, 0.2], [233, 0.3, 0.2], [220, 0.6, 0.35]], 'square'),
  al_wave: { dur: 2.3, n: 1, build: k => { const b = k.filter('lowpass', 1000, 1, k.drive(1.6)); for (const [m, g] of [[1, 0.5], [1.006, 0.4], [1.5, 0.22]]) k.tone({ type: 'sawtooth', f: 146 * m, f1: 139 * m, a: 0.12, h: 1, d: 0.9, g, to: b }); k.tone({ f: 60, f1: 36, d: 0.9, g: 0.8 }); } },
  al_ballistic: { dur: 1.9, n: 1, build: k => { const b = k.filter('bandpass', 850, 0.7, k.drive(1.8)); for (let i = 0; i < 4; i++) { k.tone({ t: i * 0.45, type: 'square', f: i % 2 ? 466 : 622, h: 0.26, d: 0.08, g: 0.5, to: b }); k.tone({ t: i * 0.45, type: 'square', f: (i % 2 ? 466 : 622) * 1.012, h: 0.26, d: 0.08, g: 0.4, to: b }); } } },
  cap_good: { dur: 1.7, n: 1, build: k => { k.tone({ f: 78, f1: 44, d: 0.5, g: 0.9 }); k.noise({ n: 'pink', d: 0.2, g: 0.6, f: 900, f1: 200 }); [[294, 0.02], [440, 0.16], [587, 0.3]].forEach(([f, t]) => { k.tone({ t, type: 'triangle', f, h: 0.1, d: 0.8, g: 0.35 }); k.tone({ t, type: 'sawtooth', f: f * 1.004, h: 0.08, d: 0.5, g: 0.1, to: k.filter('lowpass', 1500) }); }); } },
  cap_bad: { dur: 1.7, n: 1, build: k => { k.tone({ f: 70, f1: 36, d: 0.6, g: 1 }); [[311, 0.02], [294, 0.2], [208, 0.4]].forEach(([f, t]) => { k.tone({ t, type: 'triangle', f, h: 0.12, d: 0.7, g: 0.35 }); k.tone({ t, type: 'sawtooth', f: f * 0.994, h: 0.1, d: 0.5, g: 0.13, to: k.filter('lowpass', 1100) }); }); } },
  power: { dur: 0.7, n: 1, build: k => { const b = k.filter('bandpass', 1400, 0.5); k.noise({ d: 0.02, g: 0.8, type: 'bandpass', f: 1500, q: 1, to: b }); [700, 700, 1050].forEach((f, i) => k.tone({ t: 0.05 + i * 0.1, type: 'square', f, h: 0.035, d: 0.03, g: 0.4, to: b })); k.noise({ h: 0.4, d: 0.15, g: 0.24, type: 'bandpass', f: 1800, q: 0.7, to: b }); } },
};

function alert(notes: [number, number, number][], type: OscillatorType): Recipe {
  const [, t, d] = notes[notes.length - 1]; return { dur: t + d + 0.35, n: 1, build: k => { const b = k.filter('bandpass', 950, 0.45); for (const [f, at, h] of notes) { k.tone({ t: at, type, f, h, d: 0.12, g: 0.5, a: 0.004, to: b }); k.tone({ t: at, type, f: f * 1.007, h, d: 0.12, g: 0.3, a: 0.004, to: b }); } k.noise({ d: 0.02, g: 0.6, type: 'bandpass', f: 1700, q: 1 }); k.noise({ h: t + d, d: 0.12, g: 0.1, type: 'bandpass', f: 1900, q: 0.7 }); } };
}
/** Ateşleme sıklığı hz olan silindirli motor: darbe katarı → rezonanslar; tamsayı katlar döngüde fazı korur. */
function engine(k: Kit, hz: number, cyl: number, lp: number, rumble: number, whine: number): void {
  const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) { const fire = i % (cyl >> 1) === 0 ? 1 : 0.3; im[i] = fire * (0.5 + k.r() * 0.5) / Math.pow(i, 0.62); re[i] = im[i] * (k.r() - 0.5); }
  const o = k.drive(1.8), f = k.filter('lowpass', lp, 0.8, o), b = k.filter('peaking', lp * 0.35, 1.2, f, 6); const w = k.c.createPeriodicWave(re, im);
  for (const [m, g] of [[1, 0.8], [1.004, 0.4]]) { const s = k.c.createOscillator(); s.setPeriodicWave(w); s.frequency.value = hz * m; k.wander(s.frequency, hz * 0.006, 5); s.connect(k.gain(g, b)); s.start(); }
  const am = k.gain(0.6, o); k.lfo(am.gain, hz * (cyl >> 2 || 1), 0.4, 'sawtooth'); k.src('brown').connect(k.filter('lowpass', lp * 0.6, 0.6, k.gain(rumble, am))); k.src('pink').connect(k.filter('bandpass', lp * 1.6, 0.7, k.gain(rumble * 0.25, am)));
  if (whine) for (const m of [31.2, 47.5]) { const s = k.c.createOscillator(); s.frequency.value = hz * m * 1.6; k.wander(s.frequency, 6, 3); s.connect(k.gain(whine * 0.05)); s.start(); }
}
/** Pervane: her motor testere dişi + kanat hışırtısı, hafif farklı devirler → vuru */
function rotor(k: Kit, hz: number, m: number[], bp: number, air: number): void {
  const f = k.filter('peaking', bp, 0.8, k.filter('highpass', hz * 0.8, 0.6), 8), lp = k.filter('lowpass', bp * 2.4, 0.6, f);
  m.forEach((x, i) => { for (const [h, g] of [[1, 0.3], [2, 0.26]]) { const o = k.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz * x * h; k.wander(o.frequency, hz * h * 0.007, 6 + i * 2); o.connect(k.gain(g / m.length * 2, lp)); o.start(); } });
  const a = k.gain(0.4 * air, f); k.lfo(a.gain, hz, 0.3 * air, 'triangle'); k.src('white').connect(k.filter('bandpass', bp * 1.3, 0.7, k.gain(0.5, a)));
}
function amb(dur: number, build: (k: Kit) => void): Recipe { return { dur, n: 1, ch: 2, loop: 1, peak: 0.7, build }; }
function side(k: Kit, fn: (to: AudioNode, s: number) => void): void { const m = k.c.createChannelMerger(2); m.connect(k.out); for (let s = 0; s < 2; s++) { const g = k.c.createGain(); g.connect(m, 0, s); fn(g, s); } }
