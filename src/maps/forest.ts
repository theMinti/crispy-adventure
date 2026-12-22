// ISLAK ORMAN — kuzeybatıdan güneye kıvrılan dere (iki köprü, bir sığ geçit), sık çam/huş ormanı, kütük sığınaklar, su değirmeni.
// Vadi tabanı y=0, dere yatağı y≈-1.2: düz su düzlemi için uygun seviye ~ -0.45.
import { fbm, vnoise } from '../core/rng';
import { Surface as S, type MapData } from '../core/types';
import { EAST, F, Kit, NORTH, SOUTH, WEST, curve, ellipse, line, offset, spot, type BuildOpts, type Mix, type P } from './kit';

const N = 200;
const PINE: Mix = [['pine', 10], ['deadtree', 0.8], ['bush', 1.2], ['stump', 0.5]], BIRCH: Mix = [['birch', 8], ['pine', 1.5], ['bush', 1.8], ['oak', 0.8], ['stump', 0.3]], UNDER: Mix = [['bush', 5], ['log', 1], ['rock_s', 1.4], ['stump', 1], ['rock_l', 0.5]];

export function forest(o: BuildOpts): MapData {
  const k = new Kit(N, o.seed ?? 53), r = k.rng;
  k.relief(1.7, 0.02, 3).relief(0.35, 0.08, 2, 40);
  k.hill(20, 36, 29, 26, 5.4, 0.3).hill(50, 88, 20, 17, 3.4, 0.5).hill(34, 178, 34, 27, 5.8, -0.2).hill(152, 112, 25, 21, 4.6, 0.4, 0.08).hill(172, 30, 32, 26, 5.6, 0.2).hill(168, 174, 33, 27, 5.4, 0.3).hill(136, 178, 20, 16, 2.6);
  k.paint((x, z) => { const n = fbm(x * 0.05, z * 0.05, 3, 11); return n > 0.7 ? S.Mud : n > 0.65 ? S.Dirt : S.Grass; });
  k.start(26, 102, 0); k.start(174, 98, Math.PI); k.start(112, 27, Math.PI / 2);

  // --- yollar: çamurlu orman yolu; dere üstünde 7 m'lik köprüler
  const mud = { ragged: 0.8, shoulder: 1, grade: 8, patch: [S.Mud, 0.52] as [S, number] };
  const stream = curve([[58, 0], [65, 18], [77, 34], [95, 50], [107, 70], [101, 92], [92, 112], [98, 133], [111, 151], [106, 176], [112, 200]]);
  const main = k.road(curve([[0, 120], [26, 121], [48, 114], [70, 105], [84, 101]]), 6, S.Dirt, mud), mainE = k.road(curve([[110, 100], [124, 96], [146, 86], [174, 79], [200, 83]]), 6, S.Dirt, mud);
  k.lane(curve([[82, 101.5], [97, 101], [112, 99.5]]), 9);
  const north = k.road(curve([[30, 88], [37, 66], [50, 46], [64, 34], [76, 32], [90, 37], [106, 43], [124, 44], [142, 50], [158, 62], [170, 78]]), 5.8, S.Dirt, mud);
  const south = k.road(curve([[30, 122], [38, 146], [58, 159], [84, 157], [108, 148], [130, 152], [154, 147], [169, 128], [174, 116]]), 5.8, S.Dirt, mud);
  k.road(curve([[62, 109], [68, 86], [60, 66], [51, 46]]), 5.2, S.Dirt, mud); k.road(curve([[142, 50], [137, 70], [131, 93], [137, 118], [131, 152]]), 5.2, S.Dirt, mud);
  k.road(curve([[58, 159], [66, 134], [71, 105]]), 5.2, S.Dirt, mud); k.road(curve([[84, 157], [80, 176], [84, 200]]), 5.2, S.Dirt, mud); k.road(curve([[124, 44], [138, 24], [134, 0]]), 5.2, S.Dirt, mud);
  k.smoothRoads();
  const bridge = (a: P, b: P) => k.road(curve([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]), 8.8, S.Road, { grade: 3 }); bridge([67.5, 33], [80, 32.2]); bridge([99.5, 151.4], [115.5, 147.6]);
  k.river(stream, i => 7 + Math.sin(i * 0.09) * 1.3, 0, -1.2, { valley: 15, fords: [{ x: 97, z: 101, r: 7 }] });

  // köprü korkulukları: kuzeyde tomruk, güneyde beton; aralarında 7 m açık kalır
  const rail = (t: 'log' | 'concrete_barrier', a: P, b: P) => { for (const s of [-4.05, 4.05]) k.fence(t, offset(line([a, b], 0.5), s).filter((_, i, l) => i === 0 || i === l.length - 1), { allow: F.ROAD | F.WATER }); }; rail('log', [68.4, 33], [80.6, 32.2]); rail('concrete_barrier', [101.4, 151], [113.2, 148.2]);

  // --- noktalar
  k.point('Avcı Kulübesi', 47, 74, 8, 0); k.point('Hızarhane', 60, 124, 9, 1); k.point('Sığ Geçit', 98, 101, 9, 2); k.point('Kaz Sırtı', 143, 107, 8, 3); k.point('Eski Karakol', 156, 71, 8, 4); k.point('Kütük Köprü', 85, 36, 8, 1); k.point('Taş Köprü', 118, 146, 8, 2);

  // --- yapılar
  const y = { yard: S.Mud, yardR: 2.2, fall: 5 } as const;
  k.bld('barn', 106, 117, WEST, y); k.bld('house_a', 117, 112, NORTH, y); // su değirmeni
  k.bld('barn', 52, 131, EAST, y); k.bld('barn', 76, 128, WEST, y); k.bld('house_b', 53, 146, EAST, y); // hızarhane
  k.bld('house_a', 44, 63, EAST, y); k.bld('house_a', 80, 66, SOUTH, y); k.bld('house_b', 149, 66, NORTH, y); k.bld('house_a', 148, 78, SOUTH, y);
  k.bld('barn', 150, 134, SOUTH, y); k.bld('house_a', 124, 163, WEST, y); k.bld('house_a', 91, 168, WEST, y); k.bld('house_b', 154, 160, NORTH, y); k.bld('house_a', 146, 34, WEST, y); k.bld('house_a', 82, 15, EAST, y); k.bld('house_a', 24, 158, EAST, y);

  // --- siperler: derenin iki yakası
  k.trench([[89, 66], [88, 78], [83, 88], [80, 96]], 'crenel', 1.4, 6); k.trench([[79, 108], [81, 118], [87, 130], [94, 143]], 'crenel', 1.4, 6); k.trench([[83, 88], [76, 84], [72, 80]], 'zigzag', 1, 5); k.trench([[81, 118], [75, 117.6]], 'zigzag', 0.8, 5);
  k.trench([[119, 64], [121, 76], [116, 86], [115, 93]], 'crenel', 1.4, 6); k.trench([[113, 104], [122, 107], [124, 118], [122, 130], [125, 142]], 'crenel', 1.4, 6); k.trench([[121, 76], [127, 79], [132, 78]], 'zigzag', 1, 5); k.trench([[124, 118], [130, 120], [133, 121]], 'zigzag', 1, 4);
  k.trench([[52, 98], [55, 90], [54, 80]], 'crenel', 1.2, 5); k.trench([[142, 118], [150, 119], [158, 116]], 'crenel', 1.2, 5); k.trench([[72, 47], [80, 51], [87, 59]], 'zigzag', 1, 5);
  // --- gizli geçit: değirmenin altından avcı yoluna, dereyi alttan geçer
  k.tunnel([[122, 60], [112, 60], [112, 74], [92, 74], [92, 60], [72, 60]]); k.room(102, 74, 7, 6); k.hatch(122, 58.6); k.tunnel([[122, 60], [122, 58]]); k.hatch(72, 60);

  // --- kütük sığınaklar, tel, kum torbası
  k.fort('bunker', 74, 95, 0); k.fort('bunker', 82, 139.6, 0); k.fort('bunker', 122, 88.6, Math.PI); k.fort('bunker', 147, 100, Math.PI); k.fort('bunker', 71.4, 41, -0.4);
  k.wire([[93, 68], [92.6, 78], [88, 90]], 0.15); k.wire([[84.6, 109], [87, 120]], 0.1); k.wire([[116, 66], [117.4, 76], [112, 88]], 0.15); k.wire([[116, 121], [118, 134]], 0.1);
  const road = (type: 'sandbag' | 'hedgehog', p: readonly P[], t: number, off: number, a = 0) => { const s = spot(p, t, off); k.fort(type, s.x, s.z, s.yaw + a, -1, true); };
  road('sandbag', main, 0.93, 4); road('sandbag', main, 0.9, -4.4); road('sandbag', mainE, 0.13, 4.6, Math.PI); road('sandbag', mainE, 0.15, -4.6, Math.PI); road('sandbag', north, 0.28, 3.6); road('sandbag', north, 0.42, -3.8, Math.PI); road('sandbag', south, 0.44, -3.8);
  road('hedgehog', main, 0.985, 4.6, 0.4); road('hedgehog', mainE, 0.01, -4.8, 0.9); road('hedgehog', south, 0.4, 4, 0.2); road('hedgehog', north, 0.5, 4, 0.7);

  // --- piyade patikaları ve açıklıklar (ağaçsız)
  for (const p of [[[84, 60], [94, 84], [90, 100]], [[126, 56], [124, 76], [126, 92]], [[70, 60], [78, 76]], [[48, 112], [56, 92], [66, 88]], [[88, 104], [84, 124], [92, 146]], [[116, 104], [111, 112], [114, 132], [116, 142]], [[150, 90], [146, 108], [154, 128]], [[40, 66], [22, 78]], [[98, 160], [112, 172], [130, 168], [146, 152]], [[40, 148], [60, 176], [80, 180]], [[166, 86], [160, 66]]] as P[][]) k.lane(curve(p), 4);

  // --- hızarhane ve değirmen ayrıntısı
  for (const [x, z, a] of [[62, 117.5, 0], [62, 119, 0.05], [62.4, 120.6, -0.04], [66, 119, 0.02], [58, 139.4, 1.5], [59.4, 139.2, 1.6], [113, 124, 0.3], [84, 136, 0.7]] as const) k.prop('log', x, z, a, { gap: 0, allow: F.POINT }); for (const [x, z] of [[58, 121], [70, 125], [111, 107], [146, 72], [157, 139]] as const) { k.scatter('crates', x, z); k.scatter('barrels', x + 2, z + 1.4); }
  k.prop('car_b', 61, 129.6, 1.4); k.prop('car_wreck', 110, 121.6, 1.2); k.prop('car_a', 154, 65, 0.2); k.prop('tank_wreck', 88, 97, 2.6, { allow: F.LANE }); k.prop('tank_wreck', 127, 101.6, 0.4); k.prop('car_wreck', 74, 36.8, 0.3); k.prop('car_wreck', 121, 154.6, 0.1); k.prop('tank_wreck', 70, 150.5, 0.4); k.prop('well', 113.6, 116, 0); k.prop('well', 156, 82, 0); k.prop('well', 40, 58, 0);
  k.fence('fence_wood', [[45, 122], [45, 152], [57, 152]], { skip: 0.08 }); k.fence('fence_wood', [[142, 60], [142, 84], [157, 84]], { skip: 0.1 }); k.fence('fence_wood', [[110, 125.6], [125, 125.6]], { skip: 0.1 }); k.fence('fence_wood', [[38, 56], [38, 70], [50, 70]], { skip: 0.08 }); k.fence('fence_wood', [[143, 143], [158, 143], [158, 129]], { skip: 0.08 }); k.fence('fence_wood', [[18, 151], [18, 166], [30, 166]], { skip: 0.08 }); k.fence('fence_wood', [[139, 28], [139, 40], [151, 40]], { skip: 0.08 });
  k.prop('sign', 74, 100.6, 0); k.prop('sign', 66, 38, 0.6); k.prop('sign', 118.6, 155, 0); k.poles('powerpole', main, 5.4, 24, { start: 6 }); k.poles('powerpole', mainE, 5.4, 24, { start: 14 });
  for (let i = 0; i < 20; i++) k.crater(r.range(68, 134), r.range(52, 150), r.range(1.4, 2.8), r.range(0.35, 0.75), S.Mud);

  // --- orman: çam ve huş meşcereleri; dere boyunca sazlık
  k.grove([...offset(stream, 5.4), ...offset(stream, -5.4).reverse()], 46, [['reeds', 6], ['bush', 1.5], ['rock_s', 1.5]], { thr: 0.3, min: 1.5, max: 3 });
  const all: P[] = [[5, 5], [N - 5, 5], [N - 5, N - 5], [5, N - 5]];
  k.grove([[62, 46], [140, 52], [142, 150], [60, 156]], 260, PINE, { thr: 0.3, freq: 0.07, min: 1.7, max: 3, alt: BIRCH }); k.grove(all, 400, PINE, { thr: 0.4, freq: 0.045, min: 1.8, max: 3.6, alt: BIRCH }); k.grove(all, 80, UNDER, { thr: 0.44, freq: 0.07, min: 1.7, max: 4, seed: 7 });
  return k.finish('forest', { name: 'Islak Orman', desc: 'Dere, köprüler, sis ve çamur.', biome: 'forest', weather: 'rain', time: 'morning' }, o);
}
