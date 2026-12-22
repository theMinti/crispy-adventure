// SARI BOZKIR — sürülü tarlalar, rüzgârkıran ağaç hatları, çapraz toprak yol ve iki karşılıklı siper sistemi.
// Düzen harita merkezine göre ~180° dönel dengeli; üçüncü taraf güney kapısından girer.
import { fbm, vnoise } from '../core/rng';
import { Surface as S, type MapData } from '../core/types';
import { EAST, F, Kit, SOUTH, WEST, curve, ellipse, offset, type BuildOpts, type Mix, type P } from './kit';

const N = 208, C = N / 2, U: P = [0.894, -0.447], V: P = [0.447, 0.894];
/** Tarla eksenleri: a = ana yol boyunca (batı-), b = cepheye paralel (kuzey-). */
const f = (a: number, b: number): P => [C + a * U[0] + b * V[0], C + a * U[1] + b * V[1]];
const rect = (a0: number, a1: number, b0: number, b1: number): P[] => [f(a0, b0), f(a1, b0), f(a1, b1), f(a0, b1)];
const TREES: Mix = [['oak', 5], ['birch', 3], ['deadtree', 1]], BURNT: Mix = [['burnttree', 5], ['deadtree', 3], ['oak', 2]], UNDER: Mix = [['bush', 3], ['drybush', 3]];

export function steppe(o: BuildOpts): MapData {
  const k = new Kit(N, o.seed ?? 11), r = k.rng;
  // --- arazi: iki höyük, merkezde hafif çanak, güneyden giren kuru sel yarığı (balka)
  k.relief(1.5, 0.018, 3).relief(0.35, 0.07, 2, 40);
  k.hill(55, 62, 30, 25, 5.2, -0.5, 0.06).hill(153, 146, 30, 25, 5.2, -0.5, 0.06);
  k.hill(22, 24, 30, 24, 3.4, 0.4).hill(186, 184, 30, 24, 3.4, 0.4).hill(C, C, 40, 34, -1.5, 0.5);
  const balka = curve([[72, 176], [82, 160], [97, 141], [116, 133], [127, 118], [124, 100]]);
  for (let i = 0; i < balka.length; i += 3) k.hill(balka[i][0], balka[i][1], 9, 9, -0.52 * Math.min(1, i / 14, (balka.length - i) / 14));

  k.paint((x, z) => { const n = fbm(x * 0.05, z * 0.05, 3, 11); return n > 0.7 ? S.Dirt : S.Grass; });
  k.start(27, 128, 0); k.start(181, 80, Math.PI); k.start(110, 181, -Math.PI / 2);

  // --- yollar
  const dirt = { ragged: 0.8, grade: 8, shoulder: 1.2, patch: [S.Mud, 0.66] as [S, number] };
  const main = k.road(curve([[0, 147], [27, 145], [52, 133], [78, 117], [104, 104], [130, 91], [156, 75], [181, 63], [208, 61]]), 6.4, S.Dirt, dirt);
  const ns = k.road(curve([[90, 0], [93, 20], [98, 40], [101, 62], [103, 84], [104, 104], [103, 122], [109, 144], [122, 164], [130, 185], [128, 208]]), 5.4, S.Dirt, dirt);
  k.road(curve([[44, 138], [47, 116], [36, 94], [23, 72], [28, 46], [50, 32], [78, 30], [98, 38], [122, 31], [146, 34], [164, 45], [172, 66]]), 5, S.Dirt, dirt);
  k.road(curve([[164, 70], [163, 92], [172, 114], [185, 136], [180, 162], [158, 176], [138, 176], [121, 163], [98, 157], [70, 160], [50, 164], [36, 143]]), 5, S.Dirt, dirt);
  k.smoothRoads();

  // --- parseller: sürülü tarla ile anız dönüşümlü
  const plough = (a0: number, a1: number, b0: number, b1: number, cut = 0) => k.area(rect(a0, a1, b0, b1), (x, z) => cut && vnoise(x * 0.11, z * 0.11, 7) < cut ? null : S.Field, 0.8, F.ROAD | F.BLD | F.WATER | F.START | F.DIG);
  plough(-68, -36, -34, -5); plough(-64, -36, 11, 40); plough(-21, 22, -34, -6, 0.42); plough(-22, 21, 7, 35, 0.42); plough(36, 68, 5, 34); plough(36, 64, -40, -11);
  plough(-24, 16, -78, -44); plough(-46, -10, -118, -88); plough(56, 100, -62, -26); plough(-20, 26, 46, 76); plough(10, 46, 88, 118); plough(-100, -56, 48, 64);

  // --- çiftlik (kuzey) ve iki korucu evi
  k.area([[105, 41], [134, 38], [137, 62], [108, 66]], S.Dirt, 1.5);
  k.bld('barn', 117, 45, SOUTH); k.bld('barn', 131, 53, WEST); k.bld('house_b', 111, 60, EAST); k.bld('house_a', 91, 52, EAST); k.bld('house_a', 88, 66, EAST);
  k.bld('house_a', 60, 92, EAST); k.bld('house_a', 149, 117, WEST); k.bld('house_a', 88, 150, EAST); k.bld('barn', 133, 158, WEST);

  // --- noktalar
  k.point('Kurgan', 55, 62, 9, 0); k.point('Kel Sırt', 74, 100, 8, 1); k.point('Karaağaç Kavşağı', 104, 104, 9, 2); k.point('Kuzgun Hattı', 134, 107, 8, 3); k.point('Yelli Höyük', 153, 146, 9, 4);
  k.point('Ayvalı Çiftlik', 121, 55, 9, 2); k.point('Balka Ağzı', 100, 146, 8, 2);

  // --- siperler: ağaç hattının önünde ateş hattı, geride destek hattı, aralarında iletişim siperleri
  for (const m of [-1, 1]) {
    const g = (a: number, b: number) => f(a * m, b * m);
    k.trench([g(25, -42), g(23, -22), g(26, -3), g(24, 16), g(27, 40)], 'crenel', 1.5, 7);
    k.trench([g(43, -20), g(46, -4), g(44, 18)], 'crenel', 1.3, 6);
    k.trench([g(26, -30), g(34, -26), g(43, -20)], 'zigzag', 1.4, 5); k.trench([g(26, 28), g(35, 24), g(44, 18)], 'zigzag', 1.4, 5); k.trench([g(26, 7), g(36, 9), g(45, 7)], 'zigzag', 1.2, 5);
    k.trench([g(23, -14), g(18, -16)], 'line'); k.trench([g(25, 22), g(19, 21)], 'line'); // dinleme çukurları
  }
  // --- tarafsız tahkimat
  for (const m of [-1, 1]) {
    const g = (a: number, b: number) => f(a * m, b * m), y = m < 0 ? Math.atan2(U[1], U[0]) : Math.atan2(-U[1], -U[0]);
    k.wire([g(15.5, -40), g(14, -20), g(16, -7)], 0.25); k.wire([g(15.5, 8), g(14, 22), g(16.5, 38)], 0.25);
    for (const b of [-6.2, 6.4]) { const p = g(12.5, b); k.fort('hedgehog', p[0], p[1], 0.4); const q = g(10.2, b * 1.45); k.fort('hedgehog', q[0], q[1], 1.1); }
    const s1 = g(29.4, -5.6), s2 = g(29.4, 13), bk = g(33, -14); k.fort('sandbag', s1[0], s1[1], y); k.fort('sandbag', s2[0], s2[1], y); k.fort('bunker', bk[0], bk[1], y);
  }
  // --- gizli tünel: balkadan çiftlik altına
  k.tunnel([[77, 152], [77, 144], [87, 134], [87, 122], [96, 113], [96, 79]]); k.room(96, 98, 7, 6); k.hatch(77, 152); k.hatch(96, 79);

  // --- ara bölge kraterleri
  for (let i = 0; i < 40; i++) { const b = r.range(-42, 42), a = r.gauss() * 14, p = f(a, b); k.crater(p[0], p[1], r.range(1.6, 3.8), r.range(0.4, 0.95), r.chance(0.3) ? S.Mud : S.Dirt); }
  for (let i = 0; i < 16; i++) k.crater(r.range(40, 168), r.range(40, 165), r.range(1.4, 2.8), r.range(0.4, 0.8));
  for (const [x, z, y] of [[93, 88, 0.7], [117, 119, 3.6], [112, 84, -2.2]] as const) k.prop('tank_wreck', x, z, y);
  k.prop('car_wreck', 88, 117, 0.5); k.prop('car_wreck', 121, 90, 2.4); k.prop('car_wreck', 98, 126, 1.2);

  // --- direkler ve çiftlik ayrıntısı (ağaçlardan önce)
  k.poles('powerpole', main, 6.2, 24, { start: 6 }); k.poles('powerpole', ns.slice(0, 82), -5.4, 24, { start: 8 });
  k.fence('fence_wood', [[106, 68], [121, 68], [139, 65], [139, 47]]); k.fence('fence_wood', [[105, 38], [105, 53]]); k.fence('fence_wood', [[84, 46], [84, 73], [96, 73]]);
  k.prop('silo', 124.5, 41.5); k.prop('silo', 130, 42.5); k.prop('well', 119, 56.5); k.prop('car_b', 121, 63, 0.3); k.prop('crates', 124, 51, 0.1); k.prop('barrels', 110, 53, 0.4); k.prop('tires', 113, 53.4); k.prop('log', 137, 60, 1.4);
  for (const [x, z] of [[127, 61], [129.5, 62], [128, 64], [133, 61.5], [103, 48]] as const) k.scatter('haybale', x, z);
  k.fence('fence_wood', [[54, 86], [54, 98], [66, 98]]); k.fence('fence_wood', [[155, 123], [155, 111], [143, 111]]); k.fence('fence_wood', [[82, 144], [82, 156]]); k.prop('well', 64, 86.5); k.prop('well', 145, 123);
  for (const [x, z] of [[88, 97.5], [120, 110]] as const) k.prop('sign', x, z, 0.4);
  for (let i = 0; i < 8; i++) k.prop('grave', 64 + (i % 4) * 2.3 + r.range(-0.2, 0.2), 45 + (i >> 2) * 3 + r.range(-0.2, 0.2), -0.45); k.fence('fence_wood', [[61.5, 42.5], [73.5, 42.5]]);

  // --- rüzgârkıranlar: siper gerisindekiler yanık
  for (const m of [-1, 1]) {
    const g = (a: number, b: number) => f(a * m, b * m);
    k.belt([g(33, -46), g(32, -6)], BURNT, { rows: 2, step: 2.7, under: UNDER, hole: 0.24 }); k.belt([g(33, 6), g(34, 46)], BURNT, { rows: 2, step: 2.7, under: UNDER, hole: 0.24 });
    k.belt([g(-20, 41), g(33, 41)], TREES, { rows: 2, step: 2.8, under: UNDER, underP: 0.45, hole: 0.3 });
    k.belt([g(70, -62), g(70, 44)], TREES, { rows: 2, step: 2.9, under: UNDER, hole: 0.22 }); k.belt([g(38, -45), g(68, -45)], TREES, { rows: 2, step: 3, under: UNDER, underP: 0.5, hole: 0.25 });
    k.belt([g(-27, 81), g(32, 81)], TREES, { rows: 2, step: 3, under: UNDER, hole: 0.22 }); k.belt([g(30, 46), g(30, 84)], TREES, { rows: 2, step: 3, under: UNDER, underP: 0.4, hole: 0.25 });
    k.belt([g(46, -67), g(94, -67)], TREES, { rows: 2, step: 3, under: UNDER, underP: 0.35, hole: 0.24 }); k.belt([g(-8, -120), g(-8, -86)], TREES, { rows: 2, step: 3, under: UNDER, underP: 0.35, hole: 0.24 }); k.belt([g(-102, 45), g(-58, 45)], TREES, { rows: 2, step: 3, under: UNDER, underP: 0.35, hole: 0.24 });
    k.belt([g(38, 44), g(66, 44)], TREES, { rows: 1, step: 2.8, under: UNDER, underP: 0.6, hole: 0.25 });
  }
  // --- küçük korular, balka çalıları, anız balyaları
  const copse: Mix = [['oak', 5], ['birch', 4], ['bush', 4], ['stump', 1]];
  k.grove(ellipse(18, 34, 15, 22, 0.3), 26, copse, { thr: 0.36 }); k.grove(ellipse(190, 172, 14, 22, 0.3), 26, copse, { thr: 0.36 }); k.grove(ellipse(66, 52, 12, 9), 10, [['oak', 2], ['bush', 3], ['rock_s', 2]], { thr: 0.3 }); k.grove(ellipse(142, 156, 12, 9), 10, [['oak', 2], ['bush', 3], ['rock_s', 2]], { thr: 0.3 });
  k.grove(offsetBand(balka, 7), 44, [['bush', 3], ['drybush', 4], ['rock_s', 1.2], ['rock_l', 0.6], ['reeds', 1]], { thr: 0.3, min: 1.6, max: 3.4 });
  for (const [x, z] of [[24, 176], [31, 183], [40, 178], [27, 188], [45, 187], [147, 22], [155, 17], [163, 24], [171, 16], [75, 21], [66, 17], [140, 184], [147, 191]] as const) k.scatter('haybale', x + r.range(-2, 2), z + r.range(-2, 2));
  k.grove([[6, 6], [N - 6, 6], [N - 6, N - 6], [6, N - 6]], 80, [['drybush', 6], ['bush', 3], ['rock_s', 1.5], ['rock_l', 0.5], ['deadtree', 0.4]], { thr: 0.57, freq: 0.07, max: 4, min: 1.8, seed: 3, not: [S.Field] });
  return k.finish('steppe', { name: 'Sarı Bozkır', desc: 'Tarlalar, ağaç hatları ve karşılıklı siperler.', biome: 'steppe', weather: 'clear', time: 'dusk' }, o);
}
const offsetBand = (p: readonly P[], w: number): P[] => [...offset(p, w), ...offset(p, -w).reverse()];
