// TUZ KAPISI — kerpiç kasaba, dar geçitler, pazar yolu, palmiyeli kuyu; doğusunda kuru dere, batısında tuz düzlüğü, altında galeriler.
import { fbm, vnoise } from '../core/rng';
import { Surface as S, type MapData } from '../core/types';
import { EAST, F, Kit, NORTH, SOUTH, WEST, curve, ellipse, line, offset, spot, type BuildOpts, type Mix, type P } from './kit';

const N = 200;
const SCRUB: Mix = [['drybush', 7], ['rock_s', 2], ['bush', 1]], ROCKS: Mix = [['rock_l', 3], ['rock_s', 4], ['drybush', 2]], OASIS: Mix = [['palm', 6], ['bush', 3], ['drybush', 1]], JUNK: Mix = [['crates', 3], ['barrels', 2], ['tires', 1], ['rubble_pile', 3], ['rock_s', 1]];

export function desert(o: BuildOpts): MapData {
  const k = new Kit(N, o.seed ?? 37), r = k.rng;
  // --- arazi: kayalık tepeler, güneybatıda dümdüz tuz çanağı, doğuda kuru dere
  k.relief(1.2, 0.02, 3).relief(0.3, 0.09, 2, 40);
  k.hill(33, 28, 36, 29, 6, 0.4, 0.1).hill(174, 48, 28, 27, 5.4, -0.3, 0.1).hill(172, 172, 32, 27, 4.6, 0.3).hill(90, 84, 48, 42, 1.6, 0, 0.45);
  const salt = ellipse(34, 158, 30, 28, -0.25); k.flatten(34, 158, 19, 16, -0.25, 15, -0.9);
  const wadi = curve([[148, 0], [136, 22], [143, 46], [135, 68], [141, 92], [133, 114], [138, 140], [128, 164], [133, 200]]);
  k.paint((x, z) => fbm(x * 0.045, z * 0.045, 3, 11) > 0.62 ? S.Dirt : S.Sand);
  k.carve(wadi, 9, 1.9, 6, S.Dirt); k.area(salt, (x, z) => vnoise(x * 0.16, z * 0.16, 5) > 0.84 ? S.Mud : S.Sand, 2);
  k.start(26, 86, 0); k.start(170, 112, Math.PI); k.start(97, 172, -Math.PI / 2);

  // --- kasaba zemini: sıkışmış toprak
  k.area(ellipse(90, 92, 45, 48, 0.1), (x, z) => vnoise(x * 0.22, z * 0.22, 19) > 0.24 ? S.Dirt : S.Sand, 5);
  // --- yollar
  const tr = { ragged: 0.7, shoulder: 1, grade: 7 }, al = { ragged: 0.5, shoulder: 0.5, grade: 5 };
  const main = k.road(curve([[0, 110], [26, 108], [48, 102], [70, 93], [95, 90], [118, 96], [138, 100], [156, 93], [174, 90], [200, 88]]), 6.6, S.Road, tr);
  const ns = k.road(curve([[102, 0], [98, 22], [91, 46], [95, 68], [95, 90], [90, 110], [93, 134], [110, 146], [121, 162], [120, 182], [114, 200]]), 6, S.Road, tr);
  const ring = k.road(curve([[28, 66], [38, 53], [60, 43], [91, 46], [116, 40], [140, 48], [157, 66], [168, 88]]), 5.4, S.Dirt, tr); k.road(curve([[28, 107], [38, 126], [62, 140], [93, 135], [116, 137], [137, 141], [158, 144], [173, 132]]), 5.4, S.Dirt, tr);
  k.road(curve([[59, 43], [57, 62], [60, 80], [58, 97], [54, 115], [58, 138]]), 5.2, S.Dirt, al); k.road(curve([[115, 41], [116, 60], [119, 78], [117, 95], [115, 114], [117, 137]]), 5.2, S.Dirt, al);
  k.area(ellipse(95, 91, 12, 9), S.Dirt, 0.8, F.WATER); k.mark(ellipse(95, 90, 7, 5), F.ROAD); k.mark(ellipse(104, 115, 7, 6.5), F.LANE);
  k.lane(line([[75.2, 42], [75.2, 63]]), 6.2); k.lane(line([[72.4, 95], [72.4, 118]]), 5.4); k.lane(line([[117, 114], [109, 114]]), 6.4); k.smoothRoads();

  // --- noktalar
  k.point('Tuzcu Hanı', 51.5, 56, 8, 0); k.point('Kör Avlular', 71, 117, 8, 1); k.point('Tuz Pazarı', 97, 90, 9, 2); k.point('Palmiyeli Kuyu', 104, 114, 8, 3); k.point('Kuru Geçit', 139, 100, 9, 4); k.point('Kavşak Ocağı', 115, 42, 8, 3); k.point('Beyaz Çanak', 33, 156, 9, 0);

  // --- kerpiç kasaba: kaydırılmış avlular, kıvrılan aralıklar
  const y = { yard: null, gap: 2.6, nudge: 5, fall: 4 } as const, C = (x: number, z: number, yaw: number) => k.bld('compound', x, z, yaw, y), H = (x: number, z: number, yaw: number) => k.bld('shop', x, z, yaw, y);
  C(67, 52, SOUTH); C(83.4, 55, EAST); H(67, 66.5, WEST); C(83, 69, WEST); C(70.5, 80.5, SOUTH); H(85, 82, SOUTH);
  C(104.5, 53, WEST); H(105, 66, EAST); C(103, 80, WEST); C(125, 54, WEST); C(127, 68, WEST); H(126.5, 85, SOUTH);
  C(64.5, 105, NORTH); H(80.4, 103, NORTH); C(61, 121, WEST); C(82, 116, EAST); C(73, 129.5, NORTH); 
  H(105, 102.5, NORTH); C(101.5, 127.5, NORTH); C(123, 110, WEST); C(125, 125, WEST);
  C(45, 58, SOUTH); C(68, 33.5, SOUTH); H(83, 37, SOUTH); C(107, 29, WEST); C(75, 150, NORTH); k.bld('warehouse', 54, 149, SOUTH, y); C(127, 150, WEST); C(158, 156, NORTH); H(158, 38, SOUTH); C(170, 72, SOUTH);

  // --- siperler: batı girişi, dere kıyıları, doğu girişi
  k.trench([[50, 64], [50, 76], [52, 88]], 'crenel', 1.2, 6); k.trench([[45, 108], [47, 118], [46, 128]], 'crenel', 1.3, 5);
  k.trench([[149, 64], [151, 76], [149, 88]], 'crenel', 1.4, 6); k.trench([[146, 102], [145.4, 117], [144.4, 133]], 'crenel', 1.4, 6); k.trench([[145, 118], [139, 117]], 'zigzag', 1, 5); k.trench([[151, 76], [144, 74]], 'zigzag', 1, 5);
  k.trench([[130, 74], [131, 80]], 'line'); k.trench([[95, 107], [97, 113], [95, 121]], 'crenel', 1, 5); k.trench([[72, 143], [84, 142.5], [97, 143.5]], 'crenel', 1.1, 6); k.trench([[78, 74.5], [77, 86]], 'zigzag', 0.8, 5); k.trench([[110, 72], [109.5, 86]], 'zigzag', 0.8, 5);
  // --- galeriler: üç oda, iki halka, dokuz ağız
  k.room(76, 76, 9, 7); k.room(106, 108, 10, 8); k.room(72, 120, 8, 8);
  k.tunnel([[76, 76], [92, 76], [92, 60], [114, 60], [114, 31]]); k.tunnel([[76, 76], [76, 92], [90, 98], [106, 108]]); k.tunnel([[76, 76], [62, 76], [62, 88], [50, 95]]); k.tunnel([[72, 120], [90, 120], [106, 108]]); k.tunnel([[72, 120], [58, 128], [44, 134]]);
  k.tunnel([[72, 120], [78, 136], [87, 149]]); k.tunnel([[106, 108], [120, 116], [135, 127]]); k.tunnel([[92, 76], [108, 76], [120, 90], [138, 74]]); k.tunnel([[76, 92], [62, 88]]);
  for (const [x, z] of [[49.6, 95], [73.6, 73.4], [114, 31], [72, 120.6], [110, 119], [135, 127], [138, 74], [87, 149], [41, 136.4]] as const) k.hatch(x, z, 0); k.tunnel([[44, 134], [41, 136]]); k.tunnel([[106, 110], [110, 119]]);
  // gizli çift: dere yatağından doğu kayalığına
  k.tunnel([[139, 28], [150, 34], [156, 48], [158, 58], [163, 64]]); k.hatch(139, 28); k.hatch(163, 64);

  // --- tahkimat
  const road = (type: 'sandbag' | 'hedgehog', p: readonly P[], t: number, off: number, a = 0) => { const s = spot(p, t, off); k.fort(type, s.x, s.z, s.yaw + a, -1, true); };
  road('sandbag', main, 0.262, -3.6, Math.PI); road('sandbag', main, 0.262, 3.6, Math.PI); road('sandbag', main, 0.715, -3.6); road('sandbag', main, 0.71, 3.6); road('sandbag', ns, 0.26, -3.6, Math.PI); road('sandbag', ns, 0.6, -3.6); road('sandbag', main, 0.4, 3.4); road('sandbag', main, 0.565, -3.4, Math.PI);
  road('hedgehog', main, 0.24, -3.8, 0.3); road('hedgehog', main, 0.24, 3.8, 1); road('hedgehog', main, 0.745, -3.8, 0.3); road('hedgehog', main, 0.735, 3.8, 1); k.fort('bunker', 39.8, 115, 0); k.fort('bunker', 151, 133, Math.PI); k.fort('bunker', 157, 82, Math.PI);
 k.wire([[145, 60], [146.6, 70]], 0); k.wire([[145.6, 78], [144, 90]], 0); k.wire([[141.4, 105], [141, 113]], 0); k.wire([[140.6, 121], [139.6, 133]], 0.1);

  // --- kerpiç duvarlar: avluları bağlar (bina/yol/kapı üstüne gelen parça düşer)
  const w = (...p: P[]) => k.fence('wall_mud', p, { skip: 0.07 });
  w([62.5, 48], [62.5, 60]); w([62.4, 72], [62.4, 84.6]); w([88.4, 50.5], [88.4, 62]); w([71.4, 71.6], [78, 71.6]); w([75.6, 85], [79.6, 85]); w([89.6, 66], [90.4, 78]);
  w([98.6, 48.6], [98.6, 60], [100.6, 60]); w([110, 48], [111, 60]); w([99, 62], [98.6, 75]); w([112.6, 62], [112.6, 82]); w([120.4, 48.6], [132, 48.6], [132, 63]); w([121.6, 73.4], [122, 80]); w([132, 73], [132, 74]);
 w([59.4, 100.4], [58, 113]); w([84, 100], [86, 106], [86.8, 111]); w([69.6, 109.6], [77, 109.6]); w([56.6, 117], [57.4, 129]); w([65, 134.6], [65, 126]); w([75.4, 134.6], [87.6, 133.4]); w([88, 122], [88.4, 132]);
  w([110.6, 100], [111.6, 112]); w([97, 124], [96.4, 104]); w([106.6, 132], [112.6, 132], [112.6, 122]); w([119, 104.6], [119, 101]); w([119, 115.6], [119, 119.6]); w([128.4, 104], [128.6, 116]); w([120, 130.6], [129.6, 130.6]);
  w([39.6, 51.8], [39.6, 63]); w([62, 38.6], [62, 28.4], [74, 28.4]); w([101.6, 24], [113, 24], [113, 27]); w([69, 155.4], [81, 155.4]); w([54.8, 158], [66, 158], [66, 146]); w([152.6, 161.4], [164.6, 161.4], [164.6, 149]); w([152, 33], [164, 33], [164, 42]); w([121.4, 144.6], [121.4, 156]); w([165, 66.6], [177, 66.6], [177, 77]);

  // --- pazar ve kuyu
  for (let t = 0.36, i = 0; t < 0.61; t += 0.0205, i++) for (const s of [-1, 1]) { if (r.chance(0.18)) continue; const q = spot(main, t, s * r.range(5.5, 6)); k.prop('market_stall', q.x, q.z, q.yaw + r.range(-0.12, 0.12), { allow: F.LANE }); }
  for (const [x, z, a] of [[88.4, 96.8, 1.5], [100.6, 83.6, 1.6], [90, 85, 0.1], [98.6, 97.6, 0.4], [100, 107.6, 0.3]] as const) k.prop('market_stall', x, z, a, { allow: F.LANE });
  for (let i = 0, n = 0; i < 160 && n < 16; i++) { const q = spot(main, r.range(0.33, 0.62), r.pick([-1, 1]) * r.range(5.4, 9.5)); if (k.prop('market_stall', q.x, q.z, q.yaw + r.pick([0, 0, Math.PI / 2]) + r.range(-0.14, 0.14), { gap: 0.7 })) n++; }
  k.prop('well', 104, 115, 0, { allow: F.LANE | F.POINT }); k.prop('well', 66, 162, 0); k.prop('well', 40, 60, 0);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28 + r.range(-0.25, 0.25), d = r.range(4.4, 7.6); if (Math.cos(a) > 0 && Math.abs(Math.sin(a) * d) < 3.6) continue; /* doğu ağzı araca açık */ k.scatter('palm', 104 + Math.cos(a) * d, 114 + Math.sin(a) * d, { allow: F.LANE, scale: r.range(0.85, 1.25) }); }
  k.area(ellipse(104, 114, 6, 5.5), (x, z) => vnoise(x * 0.5, z * 0.5, 2) > 0.4 ? S.Grass : null, 1.5); k.grove(ellipse(104, 114, 9, 9), 9, [['bush', 1], ['reeds', 1]], { thr: 0.1, min: 1.5, max: 2.4 });
  for (const [x, z, n] of [[67, 164, 5], [76, 61, 4], [43, 64, 3], [122, 102, 3], [31, 62, 3], [152, 46, 4], [104, 148, 3], [73, 113, 3], [90, 30, 4], [166, 82, 3], [84, 128, 5]] as const) k.grove(ellipse(x, z, 6, 5), n, OASIS, { thr: 0.1, min: 2.4, max: 3.4 });

  // --- araçlar, tuz düzlüğünde enkaz, yol boyu direk
  k.prop('tank_wreck', 26, 152, 0.8); k.prop('tank_wreck', 45, 170, 2.4); k.prop('car_wreck', 33, 172, 1.9); k.prop('tank_wreck', 141, 84, 2.1); k.prop('bus_wreck', 24, 134, 0.5);
  const cars: [readonly P[], number, number][] = [[main, 0.33, 2.7], [main, 0.66, -2.8], [ns, 0.12, 2.4], [ns, 0.4, -2.6], [ns, 0.7, 2.4], [ring, 0.36, 2.2], [ring, 0.62, -2.2]]; for (const [p, t, off] of cars) { const s = spot(p, t, off + Math.sign(off) * 1.4); k.prop(r.pick(['car_a', 'car_b', 'car_wreck'] as const), s.x, s.z, s.yaw + r.range(-0.25, 0.25), { allow: F.ROAD }); }
  k.poles('powerpole', main, 7.6, 24, { start: 5 }); k.poles('powerpole', ns, -7, 24, { start: 8 }); k.prop('sign', 55, 104.6, 0); k.prop('sign', 128.6, 103, 0); k.prop('watertower', 134, 57);
  for (let i = 0; i < 7; i++) k.prop('grave', 142 + (i % 4) * 2.2, 160 + (i >> 2) * 3, 0.2 + r.range(-0.1, 0.1)); w([140, 157.4], [152, 157.4]);
  for (let i = 0; i < 16; i++) k.crater(r.range(40, 152), r.range(40, 152), r.range(1.3, 2.6), r.range(0.35, 0.7), S.Sand);

  // --- doğa: kayalık tepeler, dere yatağı çakılı, kurakçıl çalı
  k.grove(ellipse(32, 28, 29, 24, 0.4), 44, ROCKS, { thr: 0.36, min: 2.4, max: 5 }); k.grove(ellipse(176, 46, 22, 26), 32, ROCKS, { thr: 0.36, min: 2.4, max: 5 }); k.grove(ellipse(172, 174, 25, 21), 30, ROCKS, { thr: 0.38, min: 2.4, max: 5 });
  k.grove([...offset(wadi, 8), ...offset(wadi, -8).reverse()], 70, [['rock_s', 5], ['drybush', 4], ['rock_l', 0.8], ['reeds', 0.8]], { thr: 0.3, min: 1.6, max: 4 });
  k.grove([[5, 5], [N - 5, 5], [N - 5, N - 5], [5, N - 5]], 110, SCRUB, { thr: 0.52, freq: 0.08, min: 1.9, max: 4, seed: 2 }); k.grove(ellipse(178, 18, 16, 12), 8, OASIS, { thr: 0.2, min: 3 }); k.grove(ellipse(13, 184, 9, 11), 7, OASIS, { thr: 0.2, min: 3 });
  for (let i = 0; i < 300; i++) { const p: P = [r.range(58, 132), r.range(44, 136)]; if (fbm(p[0] * 0.1, p[1] * 0.1, 2, 5) > 0.48) k.scatter(k.pick(JUNK), p[0], p[1]); }
  return k.finish('desert', { name: 'Tuz Kapısı', desc: 'Kerpiç kasaba ve altındaki tünel ağı.', biome: 'desert', weather: 'dust', time: 'noon' }, o);
}
