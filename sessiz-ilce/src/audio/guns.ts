// SESSİZ İLÇE — silah sesleri: kalibre × namlu boyu × susturucu. Katmanlar: çatlama (mermi/ağız) + gövde + alt yumruk + üfleme.
// Mekanizma (sürgü geri gelişi), yankı kuyruğu ve kovan ayrı seslerdir; karıştırıcı üst üste çalar, böylece her silah + mekân bileşimi ayrı duyulur.
import { Kit, type Recipe } from './dsp';

/** sz: büyüklük (gövde süresi/alt ağırlık), cr: çatlama, br: parlaklık Hz, lo: alt yumruk Hz, sup: mermi ses üstü mü (susturucuda çatlama kalır), vol: ağız düzeyi */
export interface Cal { sz: number; cr: number; br: number; lo: number; sonic: boolean; vol: number }
export const CAL: Record<string, Cal> = {
  '22lr': { sz: 0.42, cr: 0.8, br: 5200, lo: 210, sonic: false, vol: 0.42 }, '9mm': { sz: 0.72, cr: 1, br: 4300, lo: 165, sonic: false, vol: 0.74 }, '45': { sz: 0.92, cr: 0.7, br: 3000, lo: 128, sonic: false, vol: 0.78 }, '357': { sz: 1, cr: 1.35, br: 4600, lo: 132, sonic: true, vol: 0.95 },
  '556': { sz: 0.92, cr: 1.6, br: 6600, lo: 138, sonic: true, vol: 0.92 }, '545': { sz: 0.88, cr: 1.5, br: 6000, lo: 144, sonic: true, vol: 0.9 }, '300blk': { sz: 0.95, cr: 0.8, br: 3600, lo: 122, sonic: false, vol: 0.85 }, '762x39': { sz: 1.12, cr: 1.15, br: 4300, lo: 108, sonic: true, vol: 0.96 },
  '762x51': { sz: 1.35, cr: 1.6, br: 5000, lo: 92, sonic: true, vol: 1.06 }, '792': { sz: 1.45, cr: 1.5, br: 4500, lo: 86, sonic: true, vol: 1.1 }, '12ga': { sz: 1.6, cr: 0.7, br: 2600, lo: 74, sonic: false, vol: 1.1 },
};
export type BarrelLen = 's' | 'm' | 'l';
const HAND = new Set(['9mm', '45', '357', '22lr']);
export function barrelClass(cal: string, mm: number): BarrelLen { const [a, b] = cal === '12ga' ? [400, 600] : HAND.has(cal) ? [118, 230] : [300, 430]; return mm < a ? 's' : mm < b ? 'm' : 'l'; }
export const gunName = (cal: string, mm: number, sup: boolean): string => `g_${CAL[cal] ? cal : '9mm'}_${barrelClass(cal, mm)}${sup ? '_q' : ''}`;

function loud(k: Kit, c: Cal, b: BarrelLen): void {
  // kısa namlu: yanmamış barut dışarıda patlar → daha parlak, daha dağınık; uzun namlu: daha tok, daha derli toplu
  const bl = b === 's' ? 1.25 : b === 'l' ? 0.86 : 1, post = k.filter('highpass', 30, 0.6), sat = k.drive(2.2 + c.sz * 1.1, post), pre = k.gain(1, sat), low = k.drive(1.6, post, 0.55), bd = 0.07 + c.sz * 0.06;
  k.noise({ d: k.j(0.026 + c.sz * 0.012, 0.15), g: c.cr * bl * 1.5, type: 'highpass', f: k.j(c.br * 0.42, 0.1), a: 0.0002, to: pre });
  k.tone({ type: 'square', f: k.j(c.br * 0.5), f1: c.br * 0.07, ft: 0.004, d: 0.008, g: c.cr * 0.5, a: 0.0002, to: pre });
  k.noise({ d: k.j(bd * (b === 's' ? 1.15 : 1)), g: 1.35 * bl, f: k.j(c.br * 1.15 * bl), f1: k.j(c.br * 0.13), ft: bd * 0.6, q: 1.1, a: 0.0005, to: pre });
  k.noise({ n: 'pink', d: bd * 2, g: 1.1, type: 'bandpass', f: k.j(c.lo * 3.4), f1: c.lo * 2.2, q: 0.8, to: pre });
  k.tone({ f: k.j(c.lo * 1.9, 0.06), f1: k.j(c.lo * 0.55, 0.06), ft: 0.05 + c.sz * 0.04, d: 0.08 + c.sz * 0.09, g: (0.55 + c.sz * 0.45) * (b === 'l' ? 1.15 : 1), a: 0.001, to: low });
  if (b === 's') k.noise({ t: 0.004, a: 0.004, d: 0.13, g: 0.5, type: 'bandpass', f: c.br * 0.45, f1: c.br * 0.16, q: 0.6, to: pre }); // ağız alevi
  k.noise({ n: 'pink', t: 0.012, a: 0.02, d: 0.2 + c.sz * 0.2, g: 0.2, f: c.br * 0.4, f1: 260, q: 0.5, to: post }); // gaz artığı
}
function quiet(k: Kit, c: Cal, b: BarrelLen): void {
  // susturucu: ağız patlaması boğuk "pof" + uzayan gaz tıslaması; ses üstü mermide havadaki çatlama kalır
  const post = k.filter('highpass', 45, 0.6), pre = k.drive(1.5, post), s = 0.6 + c.sz * 0.4, bl = b === 's' ? 1.25 : 1;
  k.noise({ d: 0.05 * s, g: 1.3, f: k.j(1250 * bl), f1: k.j(300), ft: 0.04, q: 1.6, a: 0.0012, to: pre }); k.noise({ d: 0.012, g: 0.35, type: 'bandpass', f: k.j(2300), q: 1.2, a: 0.0006, to: pre });
  k.tone({ f: k.j(c.lo * 1.7), f1: c.lo * 0.6, ft: 0.04, d: 0.07 * s, g: 0.75, a: 0.0015, to: post }); k.noise({ t: 0.006, a: 0.01, d: k.j(0.16 * s), g: 0.17 * bl, type: 'bandpass', f: k.j(3600), f1: 1500, q: 0.7, to: post });
  if (c.sonic) { for (const t of [0.0035, 0.0052]) k.noise({ t, d: 0.006, g: 0.75, type: 'highpass', f: k.j(3800), a: 0.0001, to: post }); k.noise({ t: 0.02, a: 0.015, d: 0.3, g: 0.09, type: 'bandpass', f: 2400, f1: 900, q: 0.6, to: post }); }
}
/** Mekân yankısı (stereo): ilk vuruşun evlere, tepelere ya da duvarlara çarpıp dönmesi. Atışla birlikte ayrı çalınır. */
const tail = (dur: number, n: number, slaps: number, first: number, spread: number, lp: number, rumble: number, len: number): Recipe => ({ dur, n, ch: 2, build: k => { const m = k.c.createChannelMerger(2); m.connect(k.out);
  const times = Array.from({ length: slaps }, (_, i) => first + spread * Math.pow((i + k.r() * 0.8) / slaps, 1.4));
  for (let s = 0; s < 2; s++) { const g = k.c.createGain(); g.connect(m, 0, s); const to = k.filter('highpass', 55, 0.5, g);
    times.forEach((t0, i) => { const t = t0 * (1 + (s ? 1 : -1) * k.r() * 0.05), fall = Math.exp(-t0 / (len * 0.24)); k.noise({ n: 'pink', t, a: 0.002 + t0 * 0.03, d: 0.05 + t0 * 0.45, g: 1.5 * fall * (0.55 + k.r() * 0.45) * ((i + s) % 2 ? 0.7 : 1), f: lp * (0.35 + 0.65 * fall), f1: lp * 0.18, ft: 0.08 + t0 * 0.4, q: 0.6, to }); });
    k.noise({ n: 'pink', t: first * 0.5, a: first + 0.03, d: len, g: rumble, f: lp * 0.5, f1: 180, ft: len * 0.7, q: 0.5, to }); k.noise({ n: 'brown', t: first, a: 0.08, d: len, g: rumble * 1.4, f: 320, f1: 90, ft: len, to }); } } });

export const GUNS: Record<string, Recipe> = {
  tail_town: tail(3, 3, 9, 0.055, 0.95, 2900, 0.34, 2.1), tail_field: tail(3.6, 3, 4, 0.22, 1.5, 1300, 0.34, 2.9), tail_forest: tail(2.4, 2, 12, 0.05, 0.7, 1500, 0.4, 1.6), tail_room: tail(0.65, 3, 11, 0.004, 0.09, 5200, 0.5, 0.36), tail_hall: tail(1.8, 2, 12, 0.012, 0.3, 3800, 0.42, 1.2),
};
for (const c in CAL) for (const b of ['s', 'm', 'l'] as BarrelLen[]) { GUNS[`g_${c}_${b}`] = { dur: 0.5 + CAL[c].sz * 0.35, n: 3, build: k => loud(k, CAL[c], b) }; GUNS[`g_${c}_${b}_q`] = { dur: 0.6, n: 3, build: k => quiet(k, CAL[c], b) }; }

// ------------------------------------------------------------------ mekanizma: küçük "nota" dili
/** [an sn, tür, Hz, şiddet, süre?] — c tık (ince çelik), k tak (gövdeli çelik), s kayma, p yay, t tok vuruş, b pirinç çınlaması, r polimer tık */
type Mech = [number, 'c' | 'k' | 's' | 'p' | 't' | 'b' | 'r', number, number, number?];
export function mech(k: Kit, score: Mech[], pitch = 1): void {
  for (const [t0, m, f0, g, d = 0.1] of score) { const t = Math.max(0, t0 * k.range(0.95, 1.06)), f = k.j(f0 * pitch, 0.05);
    if (m === 'c') { k.noise({ t, d: 0.007, g: g * 1.2, type: 'bandpass', f: f * 1.2, q: 1.1, a: 0.0002 }); k.metal(t, f, 0.028, g * 0.6, [1, 1.53, 2.31, 3.4]); }
    else if (m === 'k') { k.noise({ t, d: 0.016, g: g * 1.3, type: 'bandpass', f: f * 1.7, q: 0.8, a: 0.0002 }); k.metal(t, f, 0.075, g * 0.65, [1, 1.41, 2.13, 2.92, 4.3]); k.tone({ t, f: 260, f1: 125, d: 0.035, g: g * 0.6 }); }
    else if (m === 's') { const am = k.gain(1); k.wander(am.gain, 0.35, 60); k.noise({ t, a: d * 0.35, d: d * 0.8, g: g * 0.55, type: 'bandpass', f: f * 0.75, f1: f * 1.3, ft: d, q: 1.3, to: am }); k.grains(t, d, f * 1.2, 2, g * 2.2, { a: d * 0.3 }); }
    else if (m === 'p') { for (const r of [1, 1.19, 1.67, 2.4]) k.tone({ t, f: f * r, f1: f * r * 0.94, d: 0.09, g: g * 0.16 / r, a: 0.004 }); }
    else if (m === 't') { k.tone({ t, f: f * 1.6, f1: f, d: 0.05, g: g * 0.9 }); k.noise({ n: 'pink', t, d: 0.045, g: g * 1.1, f: f * 7, f1: f * 3 }); }
    else if (m === 'b') { k.metal(t, f, 0.16, g * 0.45, [1, 1.34, 2.07, 2.9]); k.noise({ t, d: 0.004, g: g * 0.6, type: 'highpass', f: 5000 }); }
    else { k.noise({ t, d: 0.012, g, type: 'bandpass', f, q: 2.4, a: 0.0003 }); k.tone({ t, f: f * 0.32, f1: f * 0.2, d: 0.022, g: g * 0.6 }); }
  }
}
export type Fam = 'ar' | 'ak' | 'hk' | 'pistol' | 'pump' | 'bolt' | 'rev' | 'brk' | 'r22';
export const FAM: Record<string, Fam> = { ar15: 'ar', akm: 'ak', g3: 'hk', mp5: 'hk', g17: 'pistol', m1911: 'pistol', sw686: 'rev', r870: 'pump', cifte: 'brk', mauser: 'bolt', r1022: 'r22' };
type Phase = 'rack' | 'magout' | 'magin' | 'act';
const M: Record<Fam, Record<Phase, Mech[]>> = {
  ar: { rack: [[0, 'c', 2600, 0.4], [0.03, 's', 1900, 0.8, 0.16], [0.18, 'c', 2100, 0.6], [0.3, 'p', 2300, 0.5], [0.33, 'k', 1500, 1], [0.35, 'c', 3100, 0.5]], magout: [[0, 'r', 1700, 0.6], [0.02, 'c', 2700, 0.4], [0.05, 's', 1300, 0.6, 0.12], [0.24, 'r', 900, 0.4]], magin: [[0, 's', 1200, 0.5, 0.1], [0.1, 'r', 1500, 0.8], [0.13, 'k', 1700, 0.7], [0.36, 't', 150, 0.6], [0.37, 'r', 1200, 0.5]], act: [[0.012, 'c', 1900, 0.5], [0.05, 'k', 1350, 0.9], [0.055, 'p', 2100, 0.6]] },
  ak: { rack: [[0, 'k', 1050, 0.5], [0.03, 's', 1200, 1, 0.17], [0.19, 'k', 820, 0.8], [0.29, 's', 1500, 0.6, 0.06], [0.35, 'k', 900, 1.1], [0.37, 'b', 2400, 0.4]], magout: [[0, 'c', 1500, 0.7], [0.03, 'k', 1000, 0.6], [0.08, 's', 900, 0.6, 0.12], [0.26, 'b', 1700, 0.3]], magin: [[0, 'k', 1200, 0.6], [0.09, 's', 1000, 0.4, 0.07], [0.16, 'k', 780, 1.1], [0.17, 't', 130, 0.7], [0.19, 'c', 1900, 0.5]], act: [[0.014, 'k', 1000, 0.7], [0.06, 'k', 760, 1], [0.064, 'b', 2100, 0.3]] },
  hk: { rack: [[0, 'c', 2000, 0.5], [0.03, 's', 1500, 0.9, 0.18], [0.21, 'c', 1300, 0.6], [0.42, 't', 170, 0.6], [0.43, 'k', 1250, 1.2], [0.45, 'c', 2800, 0.5]], magout: [[0, 'r', 1500, 0.6], [0.03, 'c', 1900, 0.5], [0.07, 's', 1100, 0.6, 0.12]], magin: [[0, 's', 1000, 0.5, 0.1], [0.12, 'k', 1350, 0.9], [0.15, 'r', 1200, 0.5]], act: [[0.01, 'c', 1500, 0.6], [0.045, 'k', 1150, 0.9]] },
  pistol: { rack: [[0, 's', 2500, 0.8, 0.09], [0.1, 'c', 2300, 0.6], [0.2, 'p', 2900, 0.4], [0.22, 'k', 1900, 1], [0.235, 'c', 3300, 0.5]], magout: [[0, 'c', 3000, 0.5], [0.02, 's', 2000, 0.7, 0.1], [0.3, 'r', 1100, 0.3]], magin: [[0, 's', 1900, 0.6, 0.08], [0.09, 'k', 2000, 0.8], [0.1, 'r', 1300, 0.7]], act: [[0.01, 'c', 2700, 0.5], [0.032, 'k', 1900, 0.9]] },
  pump: { rack: [[0, 'r', 1000, 0.5], [0.02, 's', 1100, 1.1, 0.12], [0.14, 'k', 900, 1.1], [0.16, 't', 160, 0.7], [0.27, 's', 1350, 1, 0.1], [0.38, 'k', 1150, 1.25], [0.39, 't', 140, 0.8]], magout: [[0, 'r', 1300, 0.5], [0.08, 's', 1200, 0.5, 0.1], [0.2, 'r', 900, 0.5]], magin: [[0, 'r', 1500, 0.5], [0.05, 's', 1500, 0.6, 0.12], [0.18, 'c', 1700, 0.8], [0.19, 'r', 1000, 0.5]], act: [[0.03, 'r', 700, 0.4]] },
  bolt: { rack: [[0, 'k', 1500, 0.8], [0.09, 's', 1700, 0.9, 0.12], [0.22, 'k', 1100, 0.8], [0.27, 'b', 2900, 0.4], [0.42, 's', 1500, 0.9, 0.13], [0.56, 'c', 1700, 0.8], [0.63, 'k', 1300, 1.1]], magout: [[0, 'c', 1700, 0.6], [0.08, 's', 1300, 0.6, 0.15], [0.26, 'b', 2600, 0.4]], magin: [[0, 'b', 2700, 0.4], [0.06, 's', 2100, 0.8, 0.14], [0.21, 'c', 1500, 0.8], [0.3, 'b', 3300, 0.4]], act: [[0.03, 'r', 800, 0.3]] },
  rev: { rack: [[0, 'c', 2100, 0.7], [0.05, 'c', 2700, 0.5], [0.1, 'k', 1900, 0.8]], magout: [[0, 'c', 2300, 0.6], [0.06, 'k', 1500, 0.7], [0.2, 's', 2200, 0.5, 0.06], [0.27, 'b', 3400, 0.7], [0.31, 'b', 3900, 0.6], [0.36, 'b', 3100, 0.6], [0.42, 'b', 3600, 0.4]], magin: [[0, 'b', 3000, 0.4], [0.1, 'c', 2500, 0.5], [0.24, 's', 1500, 0.4, 0.08], [0.33, 'k', 1400, 1.1], [0.35, 'c', 2700, 0.5]], act: [[0.03, 'c', 2100, 0.3]] },
  brk: { rack: [[0, 'c', 1500, 0.7], [0.05, 'k', 1000, 0.8], [0.4, 'k', 760, 1.3], [0.41, 't', 125, 1]], magout: [[0, 'c', 1600, 0.7], [0.06, 'k', 850, 0.8], [0.12, 't', 140, 0.5], [0.24, 'r', 1300, 0.5], [0.33, 'r', 1450, 0.5]], magin: [[0, 'r', 1500, 0.6], [0.02, 't', 220, 0.4], [0.24, 'r', 1650, 0.6], [0.52, 'k', 780, 1.3], [0.53, 't', 120, 1]], act: [[0.03, 'r', 700, 0.3]] },
  r22: { rack: [[0, 's', 3000, 0.6, 0.07], [0.08, 'c', 2900, 0.6], [0.17, 'c', 2500, 0.9], [0.18, 'p', 3300, 0.4]], magout: [[0, 'r', 2000, 0.6], [0.05, 's', 2100, 0.4, 0.08]], magin: [[0, 'r', 1800, 0.6], [0.05, 'c', 2700, 0.7]], act: [[0.008, 'c', 3100, 0.6], [0.028, 'c', 2600, 0.8]] },
};
for (const f in M) for (const p in M[f as Fam]) { const sc = M[f as Fam][p as Phase], end = Math.max(...sc.map(s => s[0] + (s[4] ?? 0))) + 0.3; GUNS[`${p}_${f}`] = { dur: end, n: 3, build: (k, v) => mech(k, sc, 1 + (v - 1) * 0.035) }; }
const one = (dur: number, n: number, sc: Mech[]): Recipe => ({ dur, n, build: k => mech(k, sc) });
Object.assign(GUNS, {
  dry: one(0.25, 3, [[0, 'c', 2400, 0.9], [0.006, 'r', 1500, 0.6]]), jam: one(0.7, 3, [[0, 'k', 1100, 0.8], [0.04, 's', 900, 0.7, 0.08], [0.13, 't', 190, 0.6], [0.14, 'c', 1500, 0.4]]), unjam: one(0.8, 3, [[0, 't', 170, 0.7], [0.12, 's', 1500, 0.9, 0.13], [0.26, 'b', 3100, 0.6], [0.4, 'k', 1300, 1.1], [0.42, 'c', 2500, 0.5]]),
  case_p: one(0.6, 5, [[0, 'b', 5200, 0.8], [0.09, 'b', 5600, 0.5], [0.15, 'b', 5100, 0.35], [0.19, 'b', 5900, 0.2]]), case_r: one(0.7, 5, [[0, 'b', 3700, 0.9], [0.12, 'b', 4100, 0.6], [0.2, 'b', 3600, 0.4], [0.25, 'b', 4300, 0.25]]), case_s: one(0.5, 4, [[0, 'r', 950, 0.8], [0.11, 'r', 1150, 0.5], [0.18, 'r', 1050, 0.3]]),
} satisfies Record<string, Recipe>);
