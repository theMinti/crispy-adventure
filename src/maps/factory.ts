// DÖKÜMHANE — kar altında döküm tesisi: yay çizen ray hattı, haddehaneler, silolar, konteyner sahası, yıkık çevre duvarı.
import { fbm, vnoise } from '../core/rng';
import { Surface as S, type MapData } from '../core/types';
import { EAST, F, Kit, NORTH, SOUTH, WEST, curve, ellipse, line, offset, quad, spot, type BuildOpts, type Mix, type P } from './kit';

const N = 192;
const PINES: Mix = [['pine', 7], ['birch', 3], ['deadtree', 1.4], ['bush', 1.5], ['stump', 0.6]], SCRAP: Mix = [['barrels', 3], ['crates', 3], ['tires', 2], ['rubble_pile', 2.5], ['rock_s', 1]];

export function factory(o: BuildOpts): MapData {
  const k = new Kit(N, o.seed ?? 71), r = k.rng;
  // --- arazi: cüruf yığınları (KB, GD), tesis tablası
  k.relief(1.1, 0.02, 3).relief(0.25, 0.09, 2, 40);
  k.hill(23, 24, 27, 22, 5.6, 0.3, 0.08).hill(170, 164, 28, 24, 5.4, 0.3, 0.12).hill(24, 160, 30, 26, 4, 0).hill(150, 18, 32, 20, 4, 0.1).hill(98, 90, 58, 58, 1.2, 0, 0.6);
  k.paint((x, z) => fbm(x * 0.05, z * 0.05, 3, 11) > 0.64 ? S.Dirt : S.Grass);
  k.start(26, 92, 0, S.Dirt); k.start(166, 100, Math.PI, S.Dirt); k.start(88, 166, -Math.PI / 2, S.Dirt);

  // --- sert zemin avlular
  k.area([[56, 74], [78, 73], [96, 76], [142, 70], [144, 100], [140, 136], [98, 138], [58, 136], [56, 106]], (x, z) => vnoise(x * 0.12, z * 0.12, 4) > 0.2 ? S.Concrete : S.Dirt, 1.5); k.area([[62, 42], [134, 42], [134, 60], [62, 60]], (x, z) => vnoise(x * 0.12, z * 0.12, 8) > 0.34 ? S.Concrete : S.Dirt, 2);
  // --- ray hattı (balast + yol), tesis yolu, çevre yolları
  const st = { shoulder: 1.2, shoulderSurf: S.Dirt, grade: 6 };
  const rail = k.road(curve([[0, 26], [26, 42], [54, 61], [82, 69], [112, 69], [140, 60], [166, 44], [192, 32]]), 5.2, S.Road, { shoulder: 1.6, shoulderSurf: S.Rubble, grade: 7 });
  const main = k.road(curve([[0, 112], [26, 112], [50, 106], [74, 96], [98, 93], [122, 99], [144, 94], [166, 80], [192, 78]]), 7.4, S.Road, st);
  const ns = k.road(curve([[100, 0], [95, 22], [99, 44], [100, 69], [97, 93], [92, 116], [96, 138], [111, 150], [116, 168], [110, 192]]), 6.6, S.Road, st);
  k.road(curve([[28, 72], [38, 52], [60, 35], [97, 31], [128, 35], [152, 52], [163, 80]]), 5.6, S.Dirt, { ragged: 0.6, shoulder: 1, grade: 7 }); const south = k.road(curve([[28, 112], [38, 132], [60, 146], [97, 141], [126, 148], [150, 138], [165, 118]]), 5.6, S.Dirt, { ragged: 0.6, shoulder: 1, grade: 7 });
  k.road(curve([[122, 99], [124, 118], [120, 134], [125, 148]]), 6, S.Concrete, { grade: 5 }); k.road(curve([[56, 104], [52, 122], [56, 144]]), 5.4, S.Dirt, { ragged: 0.4, shoulder: 0.6 });
  // avlulara araç girişi: konteyner/hurda konmaz
  k.lane(line([[90, 128.6], [70, 128.6]]), 6.6); k.lane(line([[121, 128.4], [135, 128.4]]), 6.6); k.lane(line([[98, 61.6], [88, 60.6]]), 6.4);
  k.smoothRoads();

  // --- noktalar
  k.point('Batı Kapısı', 49, 77, 8, 0); k.point('Silo Avlusu', 72, 128, 8, 1); k.point('Döküm Meydanı', 98, 93, 9, 2); k.point('Konteyner Sahası', 133, 129, 8, 3); k.point('Ray Makası', 147, 58, 8, 4); k.point('Kömür Rampası', 100.5, 58.5, 8, 2);

  // --- yapılar
  const y = { yard: S.Concrete, yardR: 2, fall: 5, nudge: 5 } as const;
  k.bld('warehouse', 74, 49.5, SOUTH, y); k.bld('warehouse', 119, 50.5, SOUTH, y);
  k.bld('warehouse', 66, 82, SOUTH, y); k.bld('office', 87, 81, SOUTH, y); k.bld('warehouse', 114, 81.5, SOUTH, y); k.bld('warehouse', 137, 79, WEST, y);
  k.bld('warehouse', 68, 112, NORTH, y); k.bld('warehouse', 108, 111, NORTH, y); k.bld('office', 135, 110, WEST, y);
  k.bld('house_b', 60, 156, NORTH, { yard: S.Dirt }); k.bld('house_b', 46, 152, EAST, { yard: S.Dirt }); k.bld('house_a', 134, 158, NORTH, { yard: S.Dirt }); k.bld('house_b', 148, 150, WEST, { yard: S.Dirt }); k.bld('house_a', 80, 21, EAST, { yard: S.Dirt }); k.bld('barn', 118, 22, SOUTH, { yard: S.Dirt }); k.bld('house_a', 22, 61, NORTH, { yard: S.Dirt }); k.bld('shop', 172, 60, WEST, y);

  // --- siperler: çevre duvarının dışında batı ve doğu hattı, güney mevzisi, avlu içi
  k.trench([[45, 60], [48, 70], [50, 84], [50, 97]], 'crenel', 1.3, 6); k.trench([[45, 114], [44, 124], [47, 132]], 'crenel', 1.3, 6);
  k.trench([[151, 80], [155, 72], [155, 64]], 'crenel', 1, 6); k.trench([[143, 104], [144, 116], [146, 130]], 'crenel', 1.3, 6);
  k.trench([[66, 152], [78, 148.5], [90, 147.5]], 'crenel', 1.1, 5); k.trench([[78, 122], [80, 131], [86, 135]], 'zigzag', 1.1, 5); k.trench([[108, 126], [109, 137]], 'zigzag', 1.1, 5); k.trench([[106, 22], [110, 27]], 'line');
  // --- kablo galerisi: gizli geçit
  k.tunnel([[74, 135], [80, 128], [80, 116], [96, 104], [96, 86], [104, 74], [106, 62], [106, 57]]); k.room(96, 95, 8, 8); k.hatch(74, 135); k.hatch(106, 57);

  // --- tahkimat
  const rd = (type: 'sandbag' | 'hedgehog', p: readonly P[], t: number, off: number, a = 0) => { const s = spot(p, t, off); k.fort(type, s.x, s.z, s.yaw + a, -1, true); };
  rd('sandbag', main, 0.27, -4.4); rd('sandbag', main, 0.27, 4.4); rd('sandbag', main, 0.7, 4.4, Math.PI); rd('sandbag', main, 0.705, -4.6, Math.PI); rd('sandbag', ns, 0.37, 4, 0); rd('sandbag', ns, 0.67, -4, 0); rd('sandbag', main, 0.44, 4.4); rd('sandbag', main, 0.57, -4.6, Math.PI);
  rd('hedgehog', main, 0.245, -4.6, 0.3); rd('hedgehog', main, 0.24, 4.6, 0.9); rd('hedgehog', main, 0.722, 5, 0.4); rd('hedgehog', ns, 0.72, 4.2, 0.3); rd('hedgehog', rail, 0.72, 3.6, 0.3);
  k.fort('bunker', 39.2, 62.6, 0); k.fort('bunker', 150.6, 72, Math.PI); k.fort('bunker', 100, 127, Math.PI / 2); k.wire([[35, 58], [35.6, 67]], 0); k.wire([[40, 116], [39.6, 127]], 0);

  // --- çevre duvarı: yıkık, yol geçen yerde kapı
  const w = (...p: P[]) => k.fence('wall_brick', p, { skip: 0.16 });
  w([56, 38.6], [137, 38.6]); w([55, 66], [55, 99]); w([54.6, 112], [54.6, 112]); w([60, 139.4], [90, 137.4]); w([101, 138.6], [118, 141.2]); w([129, 140.6], [141, 137.6]); w([141, 135], [141, 119]); w([146, 90], [146, 69]); w([139, 42], [139, 57]); w([56, 42], [56, 57]);
  // --- silolar, kule, boru hatları
  for (const [x, z] of [[62, 124.6], [68, 124.6], [62, 131], [77.6, 74.6], [126.6, 70.4]] as const) k.prop('silo', x, z); k.prop('watertower', 85.4, 62); k.prop('watertower', 128, 91.6);
  k.fence('pipes', [[58, 90.4], [78, 90.4]], { len: 5.1 }); k.fence('pipes', [[80.5, 104], [80.5, 119]], { len: 5.1 }); k.fence('pipes', [[126.6, 74.6], [126.6, 90]], { len: 5.1 }); k.fence('pipes', [[88.6, 42], [88.6, 52.4]], { len: 5.1 }); k.fence('pipes', [[106, 73.2], [121.4, 73.2]], { len: 5.1 }); k.fence('pipes', [[97.6, 119.4], [108, 119.4]], { len: 5.1 });
  // --- konteyner sahası: üçerli-dörderli istifler
  const stack = (x: number, z: number, n: number, a: number, rows = 1) => { for (let q = 0; q < rows; q++) for (let i = 0; i < n; i++) if (!r.chance(0.12)) k.prop('container', x + (a ? q * 6.4 : i * 2.7), z + (a ? i * 2.7 : q * 6.4), (a ? 0 : Math.PI / 2) + r.range(-0.04, 0.04), { gap: 0.02 }); };
  stack(131.6, 121, 2, 1); stack(138, 121, 1, 1); stack(130.4, 134.4, 1, 1, 2); stack(130.4, 131.7, 1, 1); stack(102, 131, 1, 1); stack(114, 124.6, 1, 0, 2); stack(82, 109, 2, 0); stack(112, 60, 2, 1, 3); stack(66, 58.6, 1, 1, 2); stack(132.6, 46, 2, 0); stack(160, 66.6, 2, 1); stack(106, 46.6, 2, 0, 2); stack(91, 111, 0, 0); stack(58, 98.6, 1, 1); stack(128, 65.8, 1, 1);
  // --- araç, hurda, küçük eşya
  k.prop('bus_wreck', 40, 118, 0.6); k.prop('tank_wreck', 110, 104, 0.4); k.prop('tank_wreck', 58, 70.6, 0.7); k.prop('tank_wreck', 134, 94.6, 2.8, { allow: F.ROAD }); k.prop('car_wreck', 101, 122.6, 1.4); k.prop('car_b', 82, 91, 0.1); k.prop('car_a', 141, 120.6, 1.5); k.prop('car_wreck', 104, 54.6, 1.5); k.prop('car_wreck', 40, 145, 0.1); k.prop('car_b', 126, 28, 0.2); k.prop('car_wreck', 53, 128.6, 1.7, { allow: F.ROAD });
  for (const [x, z, a] of [[79.4, 88, 0], [78.6, 116, 1.5], [103, 100.6, 0], [131, 100.8, 0], [131.6, 56, 1.5]] as const) k.prop('dumpster', x, z, a); for (const [x, z, a] of [[88, 100, 0.2], [90.2, 100.2, 0.1], [106, 90.6, -0.1], [108.4, 90.4, 0], [103.4, 86, 1.5], [103.4, 88.4, 1.6], [92.6, 74.4, 1.5]] as const) k.prop('concrete_barrier', x, z, a);
  k.poles('powerpole', rail, -6, 24, { start: 6 }); k.poles('powerpole', south, 5.4, 24, { start: 10 }); k.poles('streetlight', main, -5.4, 18, { start: 48, faceRoad: true }); k.poles('streetlight', ns, 5, 20, { start: 44, faceRoad: true }); k.prop('sign', 45, 102, 0); k.prop('sign', 104, 38, 0);
  k.fence('fence_wire', [[34, 146], [34, 158], [55, 158]], { skip: 0.1 }); k.fence('fence_wood', [[128, 164], [140, 164]], { skip: 0.08 }); k.fence('fence_wood', [[154, 144], [154, 156], [142, 156]], { skip: 0.08 }); k.fence('fence_wire', [[110, 14], [128, 14], [128, 29]], { skip: 0.1 }); k.fence('fence_wood', [[74, 14], [86, 14]], { skip: 0.08 });
  for (const [x, z, a, b] of [[88, 58, 8, 5], [77, 100, 6, 4], [104, 104, 7, 4], [140, 92, 6, 5], [120, 128, 6, 6], [58, 88, 4, 6], [128, 60, 7, 4], [70, 134, 6, 3]] as const) k.area(ellipse(x, z, a, b, r.range(0, 3)), (px, pz) => vnoise(px * 0.5, pz * 0.5, 3) > 0.3 ? S.Rubble : null, 2, F.BLD | F.ROAD | F.DIG);
  for (let i = 0; i < 30; i++) k.crater(r.range(36, 156), r.range(36, 150), r.range(1.4, 3), r.range(0.35, 0.8));
  for (let i = 0; i < 260; i++) { const p: P = [r.range(56, 142), r.range(40, 140)]; if (fbm(p[0] * 0.1, p[1] * 0.1, 2, 5) > 0.5) k.scatter(k.pick(SCRAP), p[0], p[1]); }

  // --- ağaçlar: çevre korulukları, ray boyu çalılık
  k.grove(quad(26, 28, 42, 44), 40, PINES, { thr: 0.36, min: 2.2, max: 4.6 }); k.grove(ellipse(164, 160, 27, 26), 46, PINES, { thr: 0.36, min: 2.2, max: 4.6 }); k.grove(ellipse(24, 162, 20, 27), 40, PINES, { thr: 0.36, min: 2.2, max: 4.6 }); k.grove(quad(150, 20, 74, 26), 48, PINES, { thr: 0.38, min: 2.2, max: 4.6 }); k.grove(quad(72, 14, 40, 18), 24, PINES, { thr: 0.38, min: 2.4 }); k.grove(quad(182, 126, 14, 44), 16, PINES, { thr: 0.36 }); k.grove(quad(10, 66, 12, 34), 12, PINES, { thr: 0.36 }); k.grove(quad(58, 176, 40, 24), 22, PINES, { thr: 0.38 }); k.grove(quad(134, 176, 30, 24), 18, PINES, { thr: 0.38 });
  k.grove([...offset(rail, 9), ...offset(rail, -9).reverse()], 26, [['drybush', 4], ['bush', 2], ['rock_s', 2], ['deadtree', 0.6]], { thr: 0.36, min: 1.8 }); k.grove([[5, 5], [N - 5, 5], [N - 5, N - 5], [5, N - 5]], 60, [['drybush', 5], ['bush', 2], ['rock_s', 2], ['rock_l', 0.8], ['deadtree', 0.8]], { thr: 0.5, freq: 0.08, max: 4, seed: 3, not: [S.Concrete, S.Rubble] });
  return k.finish('factory', { name: 'Dökümhane', desc: 'Kar altında sanayi bölgesi, uzun açık avlular.', biome: 'winter', weather: 'snow', time: 'dusk' }, o);
}
