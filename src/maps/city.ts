// KIRIK BULVAR — S çizen geniş bir bulvar, ona açılan eğri ara sokaklar, iç avlular, park ve meydan altından geçen altgeçit.
import { fbm, vnoise } from '../core/rng';
import { Surface as S, type FortType, type MapData, type PropType } from '../core/types';
import { EAST, F, Kit, NORTH, SOUTH, WEST, curve, ellipse, line, offset, quad, spot, type BuildOpts, type Mix, type P } from './kit';

const N = 208;
const PARK: Mix = [['oak', 5], ['birch', 3], ['bush', 3], ['stump', 1], ['burnttree', 1]], YARD: Mix = [['birch', 3], ['oak', 2], ['bush', 3], ['burnttree', 1]], JUNK: Mix = [['rubble_pile', 4], ['rock_s', 1], ['crates', 1], ['tires', 1], ['barrels', 1]];

export function city(o: BuildOpts): MapData {
  const k = new Kit(N, o.seed ?? 23), r = k.rng;
  // --- arazi: kuzeydoğuya yükselen kent, parkta tepe
  k.relief(0.6, 0.02, 3).slope((x, z) => 3.4 * (x / N) * (1 - z / N)).hill(159, 145, 26, 24, 3.6, 0.3, 0.05).hill(18, 186, 32, 26, 3.2, 0).hill(26, 26, 36, 28, 3.8, 0.5);
  k.paint((x, z) => fbm(x * 0.06, z * 0.06, 3, 11) > 0.6 ? S.Dirt : S.Grass);
  k.start(27, 112, 0, S.Concrete); k.start(181, 110, Math.PI, S.Concrete); k.start(106, 28, Math.PI / 2, S.Concrete);

  // --- sokak ağı
  const st = { shoulder: 2.4, shoulderSurf: S.Concrete, grade: 7 }, lane = { shoulder: 1.4, shoulderSurf: S.Concrete, grade: 6, ragged: 0.3 };
  const blv = k.road(curve([[0, 137], [26, 135], [52, 126], [76, 110], [100, 101], [126, 103], [150, 104], [170, 94], [188, 87], [208, 85]]), 13, S.Road, { ...st, shoulder: 4 });
  const north = k.road(curve([[31, 98], [35, 78], [50, 62], [72, 55], [98, 57], [124, 54], [148, 59], [166, 72], [174, 92]]), 7.4, S.Road, st);
  const south = k.road(curve([[37, 131], [40, 152], [56, 170], [84, 177], [110, 172], [136, 179], [162, 182], [185, 170], [193, 146], [190, 128], [184, 118]]), 7.4, S.Road, st);
  const c2 = k.road(curve([[106, 52], [108, 70], [105, 86], [103, 101]]), 7, S.Road, st), c3 = k.road(curve([[147, 59], [143, 78], [146, 103]]), 6, S.Road, lane);
  const c4 = k.road(curve([[61, 121], [67, 140], [65, 158], [70, 174]]), 6, S.Road, lane), c5 = k.road(curve([[108, 102], [116, 124], [112, 148], [111, 172]]), 7, S.Road, st);
  k.road(curve([[0, 64], [18, 70], [35, 79]]), 5.6, S.Dirt, { ragged: 0.8, shoulder: 1 }); k.road(curve([[193, 146], [208, 150]]), 6, S.Road, lane); k.road(curve([[84, 177], [88, 192], [86, 208]]), 6, S.Road, lane); k.road(curve([[148, 59], [158, 40], [162, 18], [160, 0]]), 6.5, S.Road, lane);
  k.area(ellipse(106, 101, 19, 15, 0.1), S.Concrete, 0.4, F.WATER); k.mark(ellipse(106, 101, 16, 11.5, 0.1), F.ROAD); // Saat Meydanı
  // avlu girişleri: araç geçecek genişlikte
  k.lane(line([[78.6, 60], [78.6, 83]]), 6.4); k.lane(curve([[113, 151.6], [98, 151.6], [92.6, 148], [92.4, 138]]), 6); k.lane(curve([[152, 182], [153, 168], [157, 158], [158, 146]]), 6.6);
  k.smoothRoads();

  // --- noktalar
  k.point('Depo Sokağı', 48, 76, 8, 0); k.point('Çamaşırlı Avlu', 90, 140, 8, 1); k.point('Saat Meydanı', 106, 101, 10, 2); k.point('Yanık Çarşı', 126, 76, 8, 3); k.point('Çınar Parkı', 158, 146, 10, 4); k.point('Kör Avlu', 80, 82, 8, 1);

  // --- yapılar: bulvar cephesi kademeli, iç avlular boş
  const c = { yard: S.Concrete, yardR: 2.4, fall: 6 }, g = { yard: S.Grass };
  // kuzeybatı ada
  k.bld('apartment', 64.5, 69.5, NORTH, c); k.bld('apartment', 92.4, 69, NORTH, c); k.bld('apartment', 54, 94, WEST, c); k.bld('office', 69, 94, SOUTH, c); k.bld('shop', 88, 91.5, SOUTH, c);
  // çarşı adası
  k.bld('shop', 118, 65, NORTH, c); k.bld('shop', 131, 64.5, NORTH, c); k.bld('office', 119, 88.5, SOUTH, c);
  k.bld('apartment', 154.5, 83, WEST, c);
  // kuzey yakası
  k.bld('warehouse', 66, 42, SOUTH, c); k.bld('warehouse', 38, 45, SOUTH, c); k.bld('apartment', 140, 42, SOUTH, c); k.bld('house_b', 174, 47, WEST, g); k.bld('shop', 181, 66, WEST, c); k.bld('apartment', 194, 60, WEST, c); k.bld('house_a', 176, 30, WEST, g);
  // güney adaları
  k.bld('apartment', 54, 149, EAST, c); k.bld('apartment', 90, 121, NORTH, c); k.bld('apartment', 77, 141, WEST, c); k.bld('office', 102, 140, EAST, c); k.bld('apartment', 88, 163, SOUTH, c);
  k.bld('apartment', 131, 117.5, NORTH, c); k.bld('office', 126, 137, WEST, c); k.bld('apartment', 126, 158, WEST, c); k.bld('shop', 153, 117, NORTH, c);
  // güney kıyısı ve batı mahallesi
  k.bld('warehouse', 63, 188, NORTH, c); k.bld('apartment', 104, 187, NORTH, c); k.bld('house_b', 126, 191, NORTH, g); k.bld('house_b', 149, 194, NORTH, g); k.bld('house_a', 163, 194, NORTH, g); k.bld('house_a', 25, 145, EAST, g); k.bld('house_b', 25, 158, EAST, g); k.bld('house_a', 190, 184, WEST, g);

  // --- park: ağaçlar arasında iki zikzak hat; avlularda kısa siperler
  k.trench([[141, 128], [142, 142], [140, 156], [144, 170]], 'crenel', 1.4, 6); k.trench([[170, 134], [172, 147], [169, 162]], 'crenel', 1.4, 6); k.trench([[142, 141], [156, 137.5], [171, 141]], 'zigzag', 1.3, 5); k.trench([[142, 157], [156, 158], [170, 157]], 'zigzag', 1.3, 5);
  k.trench([[86, 130], [86.4, 139], [86, 150]], 'crenel', 0.8, 5); k.trench([[48, 67], [45, 74], [47, 82]], 'crenel', 1.1, 5); k.trench([[63, 79], [74, 80.5], [86, 79]], 'crenel', 1.1, 5); k.trench([[116, 74], [122, 73], [128, 75], [137, 73]], 'crenel', 1, 5); k.trench([[16, 82], [25, 86]], 'zigzag', 1, 5);
  // --- altgeçit: meydanın altından; istasyon salonu
  k.tunnel([[79, 87], [79, 104], [92, 104], [92, 108], [116, 108], [116, 98], [112, 98], [112, 80]]); k.room(104, 108, 14, 6); k.tunnel([[104, 110], [104, 121]]); k.hatch(79, 87.4, Math.PI / 2); k.hatch(112.4, 80, 0); k.hatch(104, 121, 0);

  // --- barikatlar: bilinçli olarak yol üstünde, yanından en az bir araç şeridi açık
  const put = (t: PropType, p: readonly P[], at: number, off: number, y = 0) => { const s = spot(p, at, off); if (!k.prop(t, s.x, s.z, s.yaw + y, { allow: F.ROAD | F.POINT | F.LANE })) k.warn.push(`barikat sığmadı: ${t} @${s.x.toFixed(0)},${s.z.toFixed(0)}`); };
  const fr = (t: FortType, p: readonly P[], at: number, off: number, y = 0) => { const s = spot(p, at, off); k.fort(t, s.x, s.z, s.yaw + y, -1, true); };
  put('bus_wreck', blv, 0.29, -4.6, 1.35); put('car_wreck', blv, 0.31, 3.6, 0.5); put('rubble_pile', blv, 0.272, -7, 0.4); put('concrete_barrier', blv, 0.262, 6.6, 1.5); put('concrete_barrier', blv, 0.264, 8.9, 1.6);
  put('bus_wreck', blv, 0.715, -5, 1.2); put('car_wreck', blv, 0.68, 3.6, 0.3); put('rubble_pile', blv, 0.735, -8.5, 0.1); put('concrete_barrier', blv, 0.735, 6.4, 1.6); put('concrete_barrier', blv, 0.736, 8.8, 1.5);
  put('tank_wreck', blv, 0.545, -7.5, 0.4); put('car_wreck', blv, 0.4, 4.6, 0.2); put('car_a', blv, 0.43, -5, 0.05); put('car_wreck', blv, 0.62, 4.8, 3.0); put('car_wreck', blv, 0.17, 4.7, 0.1);
  put('car_wreck', c2, 0.3, -2.6, 0.2); put('rubble_pile', c2, 0.62, 3.2); put('car_wreck', c5, 0.3, 2.8, 0.15); put('rubble_pile', c5, 0.62, -3.2, 1); put('dumpster', c5, 0.78, 4, 1.5); put('car_wreck', c4, 0.55, 3, 0.1); put('car_b', c3, 0.6, 3, 0.05);
  put('car_wreck', north, 0.36, 3.4, 0.05); put('car_b', north, 0.66, -3.4, 0); put('car_wreck', north, 0.2, -3.5, 0.2); put('car_a', south, 0.2, 3.5, 0.1); put('car_wreck', south, 0.42, -3.5, 0.12); put('rubble_pile', south, 0.55, 4, 0.2); put('car_wreck', south, 0.72, -3.6, 0.2); put('car_b', south, 0.86, 3.6, 0);
  for (const [x, z, y] of [[98, 92.6, 0.2], [114, 112.4, 0.1], [96, 109, 0.7], [120, 107, 1.4]] as const) k.prop('bench', x, z, y, { allow: F.ROAD | F.POINT });
  // --- tahkimat
  fr('sandbag', blv, 0.335, -6.6, 0); fr('sandbag', blv, 0.34, -3, 0); fr('sandbag', blv, 0.655, -6.6, Math.PI); fr('sandbag', blv, 0.65, 3, Math.PI); fr('sandbag', c2, 0.5, -4.6, Math.PI); fr('sandbag', c5, 0.45, 4.4, 0); fr('sandbag', north, 0.47, -4.6, 0);
  fr('hedgehog', blv, 0.375, -7.6, 0.2); fr('hedgehog', blv, 0.38, -5, 0.9); fr('hedgehog', blv, 0.6, 7.4, 0.3); fr('hedgehog', blv, 0.606, -7.4, 1);
  k.fort('bunker', 152, 128, Math.PI); k.fort('bunker', 43.2, 88.5, 0); k.wire([[136.5, 129], [136, 143], [135.5, 158]], 0.1); k.wire([[178, 134], [179, 148], [177, 160]], 0.1);

  // --- yıkıntı lekeleri
  for (const [x, z, a, b] of [[62, 110, 9, 6], [138, 100, 9, 6], [155, 98, 8, 6], [110, 128, 6, 8], [77, 62, 5, 6], [136, 74, 5, 7], [99, 128, 6, 5], [56, 164, 8, 5], [182, 78, 8, 6], [116, 158, 6, 7], [70, 124, 6, 6], [104, 79, 6, 5]] as const) { k.area(ellipse(x, z, a, b, r.range(0, 3)), (px, pz) => vnoise(px * 0.5, pz * 0.5, 3) > 0.3 ? S.Rubble : null, 2, F.BLD | F.WATER | F.DIG); for (let i = 0; i < 5; i++) k.scatter(k.pick(JUNK), x + r.range(-a, a), z + r.range(-b, b)); }
  for (let i = 0; i < 26; i++) k.crater(r.range(34, 178), r.range(46, 180), r.range(1.3, 2.4), r.range(0.3, 0.6), S.Rubble);

  // --- aydınlatma, kaldırım ağaçları, duvarlar
  k.poles('streetlight', blv, 8.8, 17, { start: 8, faceRoad: true }); k.poles('streetlight', blv, -8.8, 17, { start: 16, faceRoad: true });
  k.poles('streetlight', north, 5, 21, { start: 12, faceRoad: true }); k.poles('streetlight', south, -5, 21, { start: 12, faceRoad: true });
  for (const s of [8.2, -8.2]) { const p = offset(blv, s); for (let i = 12; i < p.length - 8; i += 6) if (r.chance(0.6)) k.scatter(r.chance(0.72) ? 'birch' : 'burnttree', p[i][0], p[i][1], { scale: r.range(0.72, 0.92) }); }
  const wall = (a: P, b: P, ...m: P[]) => k.fence('wall_brick', [a, b, ...m], { skip: 0.12 });
  wall([43, 100], [43, 103]); wall([60, 78], [60, 87]); wall([138, 122], [147, 122], [147, 125]); wall([176, 130], [176, 163]); wall([137, 162], [137, 171], [146, 174]); wall([72, 156], [75, 156]); wall([112.5, 70], [112.5, 76]); wall([140, 68], [138.5, 84]);
  wall([28, 36], [52, 36]); wall([79, 34], [79, 49]); wall([133, 144], [136, 146]); wall([92, 181], [92, 196], [116, 196]); wall([50, 180], [50, 198], [77, 198]); wall([150, 71], [156, 70]); wall([186, 48], [201, 48], [201, 72]);
  k.fence('fence_wood', [[17, 139], [17, 166], [35, 166]], { skip: 0.08 }); k.fence('fence_wood', [[119, 199], [140, 199]], { skip: 0.08 }); k.fence('fence_wood', [[142, 201], [172, 201], [172, 189]], { skip: 0.08 }); k.fence('fence_wood', [[168, 24], [183, 24], [183, 54], [168, 54]], { skip: 0.06 });
  for (const [x, z, y] of [[83, 134, 1.57], [96, 78.5, 0.1], [112, 134, 1.57], [138.5, 69, 1.57], [62, 84.5, 0]] as const) k.prop('dumpster', x, z, y);
  // çarşı tezgâhları, avlu ve otopark araçları
  for (const [x, z, y] of [[118, 79.5, 0], [122, 80, 0.1], [127, 80, 0], [131.5, 79.5, 0.05], [135.5, 80.5, -0.1], [120, 71.5, 0], [134, 70.6, 0]] as const) k.prop('market_stall', x, z, y);
  for (const [x, z, y] of [[93, 85.5, 0.1], [70, 84.5, 0.05], [138, 128, 1.5], [60, 136, 1.4], [44, 142, 1.6], [96, 180.5, 0], [112, 180, 0.1], [136, 189, 1.5], [82, 184, 1.5], [150, 50, 1.2], [188, 78, 0], [54, 57, -0.4], [127, 47, 0.1], [36, 166, 0.9], [186, 60, 1.6]] as const) k.prop(r.pick(['car_a', 'car_b', 'car_wreck', 'car_wreck'] as const), x, z, y);
  for (const [x, z, y] of [[150, 134, 0.3], [164, 152, -0.4], [150, 151, 1.2], [84.6, 128.6, 0], [84, 77, 0], [161, 140, 0.8]] as const) k.prop('bench', x, z, y);
  for (const [x, z, y] of [[53, 40, 1.57], [53, 47.5, 1.57], [80, 40, 1.5], [44, 190, 0], [44, 194, 0.05], [30, 56, 0.1]] as const) k.prop('container', x, z, y); for (const [x, z] of [[47, 55], [73, 51.5], [70, 197], [79, 193], [58, 34], [26, 54]] as const) { k.scatter('crates', x, z); k.scatter('barrels', x + 2.4, z + 0.6); }
  k.prop('watertower', 24, 60); k.prop('sign', 98, 114.5, 1.6); k.prop('sign', 44, 120, 0);

  // --- yeşil: park koruluğu, avlu ağaçları, kent çeperi
  k.grove(ellipse(158, 147, 21, 26), 78, PARK, { thr: 0.3, min: 2.1, max: 4 });
  for (const [x, z, a, b] of [[80, 83, 16, 5], [90, 141, 7, 13], [126, 76, 13, 5], [138, 144, 3, 12], [46, 76, 6, 10], [58, 134, 6, 6], [120, 146, 3, 6], [46, 160, 5, 6]] as const) k.grove(ellipse(x, z, a, b), 11, YARD, { thr: 0.22, min: 2.4, max: 4 });
  const rim: Mix = [['oak', 4], ['birch', 4], ['bush', 4], ['drybush', 2], ['deadtree', 1]];
  k.grove(quad(27, 26, 46, 44), 60, rim, { thr: 0.42 }); k.grove(quad(22, 186, 36, 36), 42, rim, { thr: 0.36 }); k.grove(quad(190, 26, 28, 44), 32, rim, { thr: 0.38 }); k.grove(quad(194, 190, 22, 30), 22, rim, { thr: 0.34 }); k.grove(quad(142, 18, 26, 26), 20, rim, { thr: 0.36 }); k.grove(quad(70, 20, 28, 26), 22, rim, { thr: 0.36 }); k.grove(quad(14, 78, 20, 24), 12, rim, { thr: 0.36 });
  for (let i = 0; i < 110; i++) { const p: P = [r.range(34, 184), r.range(46, 186)]; if (fbm(p[0] * 0.08, p[1] * 0.08, 2, 5) > 0.52 && k.s[k.cell(p[0], p[1])] !== S.Grass) k.scatter(k.pick(JUNK), p[0], p[1]); }
  return k.finish('city', { name: 'Kırık Bulvar', desc: 'Apartmanlar, dar sokaklar, enkaz barikatlar.', biome: 'urban', weather: 'overcast', time: 'morning' }, o);
}
