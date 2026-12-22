// Kara araçları — hepsi kurgusal, özgün tasarımlar. İleri = +X, zemin y=0. Kule/namlu parçaları KULE uzayında (orijin = kule halkası).
import { GeoBuilder } from '../shared/geo';
import { both, circle, DARK, loft, loftX, loftY, Model, PA, PART, plate, RUB, RUST, STEEL, sym, TAG, WOOD, xcyl, zcyl, type V2, type V3 } from './kit';

export interface VehicleModel {
  model: Model;
  turret: V3;                 // kule halkası (gövde uzayı)
  trun: V3;                   // namlu muylusu (kule uzayı)
  muzzles: V3[];              // namlu uçları (kule uzayı, yükseliş 0)
  recoil: number;             // namlu geri tepmesi, m
  recoilRate: number;         // geri dönüş hızı
  kick: number;               // gövde sallanması (rad/s itki)
  hl: number; hw: number;     // zemin örnek noktaları (yarı uzunluk/genişlik)
  h: number;                  // kule yüksekliği (enkaz yerleşimi)
  tracked: boolean; cook: number; // cook: taret fırlama olasılığı
  lamp: V3; stiff: number; maxPitch: number;
}
const TAN = { c: 0x9c8d64, rough: 0.95 }, OLV = { c: 0x5b5b3c, rough: 0.95 }, CAGE = { c: 0x5a4a3c, rough: 0.8, metal: 0.25 };

/** istif: rulo + kasa + bidon */
function stow(g: GeoBuilder, x: number, y: number, z: number, L: number, alongZ = true, c: { c: number } = TAN): void {
  const f = alongZ ? zcyl : xcylS; f(g, 0.13, L, x, y + 0.13, z, 8, { ...c, rough: 0.95 }); for (const k of [-0.3, 0.3]) f(g, 0.14, 0.05, x + (alongZ ? 0 : k * L), y + 0.13, z + (alongZ ? k * L : 0), 8, DARK);
}
const xcylS = (g: GeoBuilder, r: number, L: number, x: number, y: number, z: number, seg = 8, o = {}) => xcyl(g, r, r, L, x, y, z, seg, o);
const jerry = (g: GeoBuilder, x: number, y: number, z: number, o = OLV) => { g.box(0.16, 0.42, 0.32, x, y + 0.21, z, o); g.box(0.05, 0.06, 0.18, x, y + 0.45, z, DARK); };
const grille = (g: GeoBuilder, x: number, y: number, z: number, w: number, d: number, n: number) => { g.box(w, 0.03, d, x, y, z, DARK); for (let i = 0; i < n; i++) g.box(w / n * 0.4, 0.05, d, x - w / 2 + w * (i + 0.5) / n, y + 0.02, z, PA(0.7)); };
function tracks(m: Model, z: number, w: number, road: number[], ry: number, rr: number, drive: V3, idler: V3, ret: V3[] = [], holes = 5): void {
  m.belt([...road.map(x => [x, ry, rr] as V3), drive, idler], z, w);
  for (const x of road) m.roadWheel(x, ry, z, rr, w * 0.72, { holes });
  m.roadWheel(drive[0], drive[1], z, drive[2], w * 0.6, { drive: true, holes: 6 }); m.roadWheel(idler[0], idler[1], z, idler[2], w * 0.6, { holes: 4 }); for (const r of ret) m.roadWheel(r[0], r[1], z, r[2], w * 0.5, { holes: 0 });
}
function mg(g: GeoBuilder, x: number, y: number, z: number, L = 0.8): void { g.box(0.42, 0.13, 0.11, x, y, z, STEEL); xcyl(g, 0.03, 0.03, L, x + 0.2 + L / 2, y + 0.01, z, 6, STEEL); g.box(0.2, 0.18, 0.13, x - 0.02, y - 0.02, z + 0.14, OLV); }

// ---------------------------------------------------------------- MERİDYEN
function tankWest(): VehicleModel {
  const m = new Model(); m.mudH = 1.1;
  tracks(m, 1.43, 0.58, [-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25], 0.4, 0.33, [-3.02, 0.66, 0.32], [3.0, 0.62, 0.3]);
  m.hull(g => {
    g.extrude([[-3.35, 0.42], [-3.5, 0.7], [-3.5, 1.24], [1.5, 1.3], [3.38, 0.95], [3.45, 0.82], [2.9, 0.4]], 2.2, 0, 0, 0, PA(0.95, { shade: 0.45 }));
    g.extrude([[-3.52, 0.98], [-3.52, 1.27], [1.5, 1.32], [3.42, 0.97], [3.42, 0.9]], 3.42, 0, 0, 0, PA(1));
    both(s => { // modüler yan etek: aralıklı kalın levhalar
      const X = [-2.95, -1.9, -0.85, 0.2, 1.25, 2.35]; X.forEach((x, i) => g.box(i > 3 ? 1.02 : 0.98, i > 3 ? 0.62 : 0.5, i > 3 ? 0.13 : 0.07, x, i > 3 ? 0.83 : 0.88, s * (i > 3 ? 1.76 : 1.75), PA(i % 2 ? 0.86 : 1.02)));
      for (let i = 0; i < 3; i++) plate(g, [2.35 - i * 0.02, s * (0.25 + i * 0.5)], [2.35, s * (0.68 + i * 0.5)], 1.13, 1.2, 0.05, 0, PA(1.06));
      g.box(0.62, 0.2, 0.5, -3.1, 1.36, s * 1.35, PA(0.9)); g.box(0.9, 0.12, 0.3, 0.9, 1.37, s * 1.5, PA(0.8));
    });
    for (let i = 0; i < 4; i++) g.box(0.5, 0.06, 0.46, 2.35, 1.17, -0.78 + i * 0.52, PA(1.08, { rz: -0.18 })); // burun modülleri
    grille(g, -2.75, 1.29, 0, 1.0, 1.7, 9); g.box(0.08, 0.36, 1.5, -3.53, 0.98, 0, DARK); g.box(0.3, 0.1, 2.0, -3.62, 0.6, 0, PA(0.7)); xcyl(g, 0.045, 0.045, 1.9, -1.4, 1.36, -1.5, 5, STEEL);
  });
  both(s => m.lamp(3.42, 1.02, s * 1.15, 0.1)); both(s => m.lamp(-3.54, 1.1, s * 1.5, 0.07, true));
  m.hull(g => both(s => g.box(0.34, 0.51, 0.02, -1.9, 0.88, s * 1.8)), TAG.band);
  m.hull(g => g.cyl(0.92, 0.92, 0.03, 14, -0.1, 1.31, 0, DARK), TAG.hole);
  const front = 1.95;
  m.turret(g => { // ok ucu / kama kule: altı oyuk, üst düz
    loftY(g, [{ y: 0, p: sym([[1.15, 0.5], [0.2, 1.15], [-1.5, 1.2], [-1.75, 0.95]]) }, { y: 0.2, p: sym([[front, 0.34], [0.45, 1.52], [-1.75, 1.45], [-2.15, 1.1]]) }, { y: 0.62, p: sym([[0.85, 0.3], [0.1, 1.05], [-1.6, 1.16], [-2.05, 0.95]]) }], PA(1, { shade: 0.3 }));
    both(s => { // yanak modülleri
      plate(g, [1.82, s * 0.44], [1.18, s * 0.94], 0.1, 0.5, 0.1, 0.55, PA(1.08)); plate(g, [1.14, s * 0.98], [0.5, s * 1.48], 0.1, 0.54, 0.1, 0.5, PA(0.92));
      plate(g, [0.36, s * 1.52], [-0.62, s * 1.49], 0.1, 0.52, 0.08, 0.28, PA(1.05)); plate(g, [-0.7, s * 1.49], [-1.7, s * 1.46], 0.1, 0.52, 0.08, 0.26, PA(0.88));
      for (let i = 0; i < 4; i++) g.cyl(0.05, 0.05, 0.26, 6, -0.75 - i * 0.15, 0.72, s * 1.12, { ...STEEL, rx: s * 0.75, rz: -0.2 });
      g.box(0.4, 0.26, 0.3, -1.35, 0.72, s * 0.95, PA(0.8)); // aktif koruma kutusu
    });
    g.box(0.52, 0.36, 0.42, 0.3, 0.8, -0.62, PA(1.05, { taper: [0.85, 0.9] })); // termal kutu
    g.cyl(0.17, 0.2, 0.26, 8, -0.35, 0.74, 0.62, PA(0.8)); g.box(0.34, 0.3, 0.3, -0.35, 1.0, 0.62, PA(1.05)); // panoramik nişangâh
    g.cyl(0.3, 0.32, 0.09, 8, -0.75, 0.66, -0.42, PA(0.75)); g.cyl(0.3, 0.32, 0.09, 8, -1.0, 0.66, 0.42, PA(0.75));
    g.box(0.12, 0.3, 0.12, -0.7, 0.85, -0.05, STEEL); mg(g, -0.6, 1.03, -0.05, 0.65);
    for (const y of [0.12, 0.42]) { g.box(0.05, 0.05, 2.1, -2.62, y, 0, STEEL); both(s => g.beam([-2.05, y, s * 1.05], [-2.62, y, s * 1.05], 0.025, 4, STEEL)); } g.box(0.5, 0.03, 2.0, -2.35, 0.1, 0, DARK);
    stow(g, -2.4, 0.12, -0.5, 0.9); g.box(0.4, 0.32, 0.7, -2.36, 0.3, 0.5, OLV); 
  });
  m.turret(g => { g.box(0.04, 0.24, 0.3, 0.57, 0.8, -0.62); g.box(0.03, 0.2, 0.2, -0.17, 1.01, 0.62); }, TAG.glass);
  m.turret(g => { g.box(0.42, 0.02, 1.5, -1.62, 0.635, 0); both(s => g.box(0.3, 0.3, 0.02, -1.2, 0.33, s * 1.545, { rx: -s * 0.55 })); }, TAG.band);
  m.antenna(PART.turret, -1.95, 0.6, 0.85, 1.9).antenna(PART.turret, -1.95, 0.6, -0.85, 1.5);
  const t: V3 = [1.25, 0.3, 0];
  m.barrel(t, 0, g => { g.box(0.75, 0.42, 0.62, 1.35, 0.3, 0, PA(0.9, { taper: [0.8, 0.8] })); });
  m.barrel(t, 1, g => { xcyl(g, 0.15, 0.14, 1.5, 2.3, 0.3, 0, 8, PA(0.95)); xcyl(g, 0.2, 0.2, 0.62, 3.25, 0.3, 0, 8, PA(0.82)); xcyl(g, 0.125, 0.115, 1.7, 4.3, 0.3, 0, 8, PA(0.95)); for (const x of [2.1, 2.7, 4.2]) xcyl(g, 0.16, 0.16, 0.06, x, 0.3, 0, 8, DARK); g.box(0.16, 0.2, 0.14, 5.05, 0.36, 0, STEEL); xcyl(g, 0.07, 0.07, 0.02, 5.16, 0.3, 0, 6, DARK); });
  return { model: m, turret: [-0.1, 1.3, 0], trun: t, muzzles: [[5.25, 0.3, 0]], recoil: 0.42, recoilRate: 4.5, kick: 0.42, hl: 2.4, hw: 1.4, h: 0.62, tracked: true, cook: 0.35, lamp: [3.5, 1.0, 1.15], stiff: 8, maxPitch: 0.35 };
}

function ifvWest(): VehicleModel {
  const m = new Model(); m.mudH = 1.15;
  tracks(m, 1.22, 0.46, [-2.1, -1.25, -0.4, 0.45, 1.3], 0.4, 0.33, [2.45, 0.72, 0.3], [-2.8, 0.66, 0.29]);
  m.hull(g => {
    g.extrude([[-3.1, 0.42], [-3.2, 0.8], [-3.2, 1.7], [1.0, 1.75], [2.75, 1.22], [3.2, 0.92], [2.7, 0.42]], 1.9, 0, 0, 0, PA(0.95, { shade: 0.45 }));
    loft(g, ([[-3.22, 1.76, 0.2], [1.0, 1.76, 0.2], [2.8, 1.2, 0.04]] as V3[]).map(([x, top, ch]) => { const w = 1.52; return [[x, 0.92, w], [x, top - ch, w], [x, top, w - 0.22], [x, top, -w + 0.22], [x, top - ch, -w], [x, 0.92, -w]] as V3[]; }), PA(1, { shade: 0.2 }));
    both(s => { for (let i = 0; i < 6; i++) { g.box(0.66, 0.46, 0.09, -2.8 + i * 0.72, 1.24, s * 1.56, PA(i % 2 ? 1.05 : 0.88)); g.box(0.66, 0.34, 0.06, -2.8 + i * 0.72, 0.8, s * 1.52, PA(i % 2 ? 0.86 : 0.98)); } g.box(1.0, 0.3, 0.07, 2.0, 0.9, s * 1.52, PA(0.95)); g.box(0.5, 0.3, 0.42, -2.9, 1.92, s * 1.0, PA(0.85)); });
    for (let i = 0; i < 3; i++) g.box(0.62, 0.07, 0.72, 1.9, 1.54, -0.78 + i * 0.78, PA(1.08, { rz: -0.295 }));
    g.box(0.1, 1.05, 1.5, -3.27, 1.1, 0, PA(0.8)); g.box(0.06, 0.5, 0.6, -3.34, 1.25, 0.2, PA(1.0)); // arka rampa
    g.cyl(0.28, 0.3, 0.08, 8, 1.05, 1.79, 0.65, PA(0.7)); g.box(0.5, 0.07, 0.85, -2.1, 1.8, 0, PA(0.72)); grille(g, 1.2, 1.76, -0.75, 0.6, 0.7, 6); stow(g, -2.3, 1.82, 0, 1.2, true, OLV);
  });
  both(s => m.lamp(3.0, 1.12, s * 0.95, 0.1)); both(s => m.lamp(-3.24, 1.45, s * 1.25, 0.07, true)); m.hull(g => both(s => g.box(0.34, 0.47, 0.02, -2.08, 1.24, s * 1.62)), TAG.band);
  m.hull(g => both(s => g.box(0.06, 0.1, 0.22, 1.33, 1.83, 0.65 + s * 0.02)), TAG.glass);
  m.turret(g => { // insansız, köşeli küçük kule + yan füze kutusu
    loftY(g, [{ y: 0, p: sym([[0.7, 0.45], [0.2, 0.72], [-0.95, 0.72], [-1.05, 0.5]]) }, { y: 0.18, p: sym([[1.0, 0.3], [0.3, 0.86], [-1.1, 0.82], [-1.25, 0.5]]) }, { y: 0.55, p: sym([[0.4, 0.26], [0.05, 0.6], [-0.95, 0.62], [-1.1, 0.42]]) }], PA(1, { shade: 0.3 }));
    g.box(1.25, 0.42, 0.36, -0.2, 0.48, 1.0, PA(1.08)); g.box(0.4, 0.14, 0.3, -0.2, 0.3, 0.8, STEEL); g.box(0.36, 0.34, 0.34, 0.0, 0.74, -0.35, PA(0.9)); g.cyl(0.1, 0.12, 0.2, 6, -0.7, 0.65, 0.25, STEEL); g.box(0.26, 0.24, 0.26, -0.7, 0.86, 0.25, PA(1.05));
    both(s => { for (let i = 0; i < 3; i++) g.cyl(0.045, 0.045, 0.24, 5, -0.55 - i * 0.14, 0.5, -0.78, { ...STEEL, rx: -0.8 }); });
  });
  m.turret(g => { g.box(0.03, 0.22, 0.24, 0.19, 0.75, -0.35); both(s => g.box(0.03, 0.15, 0.14, 0.44, 0.48, 1.0 + s * 0.085)); g.box(0.03, 0.14, 0.16, -0.56, 0.87, 0.25); }, TAG.glass);
  m.turret(g => { g.box(0.32, 0.02, 0.85, -0.5, 0.565, -0.12); g.box(0.28, 0.44, 0.02, -0.55, 0.48, 1.19); }, TAG.band);
  m.antenna(PART.hull, -3.0, 1.75, -1.2, 2.0);
  const t: V3 = [0.75, 0.32, 0]; m.barrel(t, 0, g => g.box(0.5, 0.3, 0.32, 0.8, 0.32, 0, PA(0.85)));
  m.barrel(t, 1, g => { xcyl(g, 0.085, 0.075, 1.1, 1.5, 0.32, 0, 6, PA(0.7)); xcyl(g, 0.05, 0.05, 1.2, 2.55, 0.32, 0, 6, STEEL); xcyl(g, 0.075, 0.075, 0.24, 3.15, 0.32, 0, 6, STEEL); });
  return { model: m, turret: [-0.15, 1.76, -0.12], trun: t, muzzles: [[3.3, 0.32, 0]], recoil: 0.12, recoilRate: 14, kick: 0.06, hl: 2.1, hw: 1.2, h: 0.55, tracked: true, cook: 0, lamp: [3.1, 1.1, 0.95], stiff: 9, maxPitch: 0.7 };
}

function spgWest(): VehicleModel {
  const m = new Model(); m.mudH = 1.1;
  tracks(m, 1.36, 0.5, [-2.5, -1.65, -0.8, 0.05, 0.9, 1.75], 0.4, 0.33, [2.75, 0.7, 0.32], [-3.15, 0.62, 0.28]);
  m.hull(g => {
    g.extrude([[-3.5, 0.42], [-3.6, 0.75], [-3.6, 1.22], [1.6, 1.3], [3.3, 0.98], [3.5, 0.8], [3.0, 0.42]], 2.15, 0, 0, 0, PA(0.95, { shade: 0.45 }));
    g.extrude([[-3.6, 0.95], [-3.6, 1.24], [1.6, 1.32], [3.4, 1.0], [3.4, 0.93]], 3.3, 0, 0, 0, PA(1)); both(s => { for (let i = 0; i < 4; i++) g.box(1.55, 0.26, 0.05, -2.8 + i * 1.62, 0.86, s * 1.65, PA(i % 2 ? 0.88 : 1)); });
    grille(g, 2.0, 1.27, -0.75, 1.0, 1.0, 8); g.cyl(0.28, 0.3, 0.08, 8, 1.95, 1.3, 0.8, PA(0.72));
    both(s => { g.beam([3.1, 1.02, s * 0.42], [2.75, 1.72, s * 0.12], 0.055, 5, STEEL); g.box(0.5, 0.7, 0.72, -3.72, 0.72, s * 0.85, { ...STEEL, rz: 0.22 }); }); g.box(0.16, 0.12, 0.4, 2.75, 1.74, 0, STEEL); // namlu yatağı + saban
  });
  both(s => m.lamp(3.36, 1.1, s * 1.2, 0.1)); both(s => m.lamp(-3.62, 1.1, s * 1.45, 0.07, true));
  m.turret(g => { // dev kutu kule
    const w = 1.6, R = (x: number, w0: number, y0: number, y1: number, ch: number): V3[] => [[x, y0, w0], [x, y1 - ch, w0], [x, y1, w0 - ch], [x, y1, -w0 + ch], [x, y1 - ch, -w0], [x, y0, -w0]];
    loft(g, [R(-2.35, w - 0.12, 0.05, 1.32, 0.25), R(-2.1, w, 0, 1.42, 0.28), R(0.75, w, 0, 1.42, 0.28), R(1.65, w - 0.42, 0.05, 1.0, 0.2)], PA(1, { shade: 0.25 }));
    both(s => { g.box(0.95, 0.72, 0.08, -1.5, 0.6, s * 1.62, PA(0.88)); g.box(0.95, 0.72, 0.08, -0.45, 0.6, s * 1.62, PA(1.07)); g.box(0.7, 0.5, 0.06, 0.4, 0.55, s * 1.61, PA(0.92)); for (let i = 0; i < 4; i++) g.cyl(0.05, 0.05, 0.26, 5, 1.05 + i * 0.1, 0.95 - i * 0.02, s * (1.3 - i * 0.05), { ...STEEL, rx: s * 0.8 }); });
    g.box(0.1, 0.8, 1.1, -2.4, 0.6, 0, PA(0.78)); both(s => g.box(0.36, 0.5, 0.6, -2.5, 0.75, s * 1.05, OLV)); g.cyl(0.34, 0.36, 0.1, 8, -0.4, 1.46, 0.75, PA(0.72)); g.box(0.7, 0.08, 0.7, -0.5, 1.45, -0.7, PA(0.8)); g.box(0.36, 0.3, 0.34, 0.5, 1.5, -0.95, PA(1.05)); mg(g, -0.2, 1.72, 0.75, 0.7); g.box(0.1, 0.2, 0.1, -0.2, 1.56, 0.75, STEEL); stow(g, -1.7, 1.42, 0, 1.7);
  });
  m.turret(g => { g.box(0.5, 0.02, 1.7, -1.1, 1.435, 0); both(s => g.box(0.34, 0.73, 0.02, -0.98, 0.6, s * 1.655)); }, TAG.band); m.turret(g => g.box(0.03, 0.2, 0.24, 0.69, 1.5, -0.95), TAG.glass);
  m.antenna(PART.turret, -2.1, 1.35, 1.2, 2.1);
  const t: V3 = [1.05, 0.62, 0]; m.barrel(t, 0, g => { g.box(0.95, 0.72, 0.8, 1.45, 0.62, 0, PA(0.88, { taper: [0.85, 0.9] })); xcyl(g, 0.12, 0.12, 1.5, 2.3, 0.9, 0, 6, PA(0.75)); xcyl(g, 0.1, 0.1, 1.2, 2.2, 0.38, 0, 6, PA(0.7)); });
  m.barrel(t, 1, g => { xcyl(g, 0.21, 0.19, 1.7, 2.6, 0.62, 0, 8, PA(0.95)); xcyl(g, 0.26, 0.26, 0.7, 3.7, 0.62, 0, 8, PA(0.8)); xcyl(g, 0.16, 0.14, 2.3, 5.1, 0.62, 0, 8, PA(0.95)); for (const x of [6.3, 6.62]) { g.box(0.2, 0.42, 0.52, x, 0.62, 0, { ...STEEL, taper: [0.7, 1] }); } xcyl(g, 0.15, 0.15, 0.6, 6.5, 0.62, 0, 8, STEEL); });
  return { model: m, turret: [-1.2, 1.3, 0], trun: t, muzzles: [[6.85, 0.62, 0]], recoil: 0.8, recoilRate: 2.6, kick: 0.6, hl: 2.5, hw: 1.35, h: 1.4, tracked: true, cook: 0, lamp: [3.4, 1.1, 1.2], stiff: 7, maxPitch: 1.2 };
}

/** Askerî kamyon şasisi */
function chassis(m: Model, x0: number, x1: number, y: number, w: number): void { m.gear(g => { both(s => g.box(x1 - x0, 0.2, 0.12, (x0 + x1) / 2, y, s * w, DARK)); for (let i = 0; i < 5; i++) g.box(0.1, 0.12, w * 2, x0 + (x1 - x0) * (i + 0.5) / 5, y, 0, DARK); }); }
function tarp(m: Model, x0: number, x1: number, y0: number, y1: number, w: number, arch: number, c: number, seg = 8): void {
  m.part(PART.hull, { tag: TAG.cloth }, g => { const n = 5, R: V3[][] = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, sag = i % 2 ? 0.05 : 0; const r: V3[] = [[x, y0, w], [x, y1 - arch, w - sag * 0.6]]; for (let k = 1; k < seg; k++) { const a = Math.PI * k / seg; r.push([x, y1 - arch + Math.sin(a) ** 0.8 * (arch - sag), Math.cos(a) * (w - sag * 0.6)]); } r.push([x, y1 - arch, -w + sag * 0.6], [x, y0, -w]); R.push(r); } loft(g, R, { c, rough: 0.95, shade: 0.25 }); });
  m.hull(g => { for (let i = 0; i <= 3; i++) { const x = x0 + 0.1 + (x1 - x0 - 0.2) * i / 3; let p: V3 = [x, y0, w - 0.08]; for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6, q: V3 = [x, y1 - arch + Math.sin(a) * (arch - 0.12), Math.cos(a) * (w - 0.08)]; g.beam(p, q, 0.03, 4, RUST); p = q; } g.beam(p, [x, y0, -w + 0.08], 0.03, 4, RUST); } g.box((x1 - x0) * 0.7, 0.5, w * 1.3, (x0 + x1) / 2, y0 + 0.25, 0, WOOD); });
}
function truckWest(): VehicleModel {
  const m = new Model(); m.mudH = 1.3; chassis(m, -3.1, 2.8, 0.85, 0.45); m.tyre(2.15, 0.58, 1.0, 0.58, 0.42, true).tyre(-0.95, 0.58, 1.0, 0.58, 0.42).tyre(-2.3, 0.58, 1.0, 0.58, 0.42);
  m.hull(g => {
    const R = (x: number, y0: number, y1: number, w: number, ch: number): V3[] => [[x, y0, w], [x, y1 - ch, w], [x, y1, w - ch * 0.7], [x, y1, -w + ch * 0.7], [x, y1 - ch, -w], [x, y0, -w]];
    loft(g, [R(1.2, 0.95, 2.6, 1.2, 0.2), R(2.4, 0.95, 2.6, 1.2, 0.2), R(3.0, 1.0, 1.75, 1.15, 0.12), R(3.2, 0.7, 1.3, 1.1, 0.1)], PA(1, { shade: 0.25 })); g.box(0.24, 0.36, 2.4, 3.22, 0.72, 0, PA(0.7)); g.box(0.5, 0.12, 1.3, 1.75, 2.64, 0, PA(0.85));
    both(s => { g.box(0.95, 0.5, 0.06, 1.8, 1.3, s * 1.21, PA(1.08)); g.box(1.1, 0.12, 0.5, 2.15, 1.18, s * 1.02, PA(0.7)); g.box(0.1, 0.34, 0.2, 2.75, 2.0, s * 1.38, DARK); }); g.box(0.3, 1.5, 0.6, 1.0, 1.7, -0.75, DARK); xcyl(g, 0.55, 0.55, 0.3, 0.98, 1.6, 0.45, 12, RUB);
    g.box(4.0, 0.12, 2.44, -1.2, 1.14, 0, PA(0.7)); both(s => { for (let i = 0; i < 4; i++) g.box(0.92, 0.42, 0.06, -2.72 + i * 1.0, 1.42, s * 1.22, PA(i % 2 ? 0.9 : 1.05)); g.box(1.0, 0.34, 0.3, 0.45, 0.8, s * 0.95, PA(0.8)); }); g.box(0.06, 0.42, 2.44, -3.2, 1.42, 0, PA(1));
  });
  tarp(m, -3.18, 0.78, 1.6, 2.75, 1.2, 0.22, 0x8f8861, 6);
  m.hull(g => { g.box(0.03, 0.62, 0.95, 2.72, 2.12, 0.55, { rz: 0.62 }); g.box(0.03, 0.62, 0.95, 2.72, 2.12, -0.55, { rz: 0.62 }); both(s => g.box(0.7, 0.5, 0.02, 1.85, 2.0, s * 1.215)); }, TAG.glass);
  m.hull(g => { both(s => g.box(0.36, 1.0, 0.02, -1.2, 2.05, s * 1.225)); g.box(0.5, 0.02, 1.5, -1.2, 2.76, 0); }, TAG.clothBand); both(s => m.lamp(3.36, 0.85, s * 0.9, 0.12)); both(s => m.lamp(-3.24, 1.1, s * 1.05, 0.08, true)); m.antenna(PART.hull, 1.3, 2.6, 1.05, 1.5);
  return truckMeta(m, 2.2, 1.0, [3.4, 0.85, 0.9]);
}
const truckMeta = (m: Model, hl: number, hw: number, lamp: V3): VehicleModel => ({ model: m, turret: [0, 1, 0], trun: [0, 0, 0], muzzles: [[0, 1, 0]], recoil: 0, recoilRate: 5, kick: 0, hl, hw, h: 1, tracked: false, cook: 0, lamp, stiff: 6, maxPitch: 1 });

// ---------------------------------------------------------------- VOSKAR
function era(g: GeoBuilder, x: number, y: number, z: number, o = {}): void { g.box(0.34, 0.12, 0.4, x, y, z, PA(0.94, { taper: [0.88, 0.88], ...o })); }
function tankEast(): VehicleModel {
  const m = new Model(); m.mudH = 1.05;
  tracks(m, 1.45, 0.56, [-2.3, -1.4, -0.5, 0.4, 1.3, 2.2], 0.46, 0.39, [-3.05, 0.66, 0.33], [2.98, 0.66, 0.3], [[-1.6, 0.98, 0.1], [0, 1.0, 0.1], [1.6, 0.98, 0.1]], 8);
  m.hull(g => {
    g.extrude([[-3.2, 0.45], [-3.4, 0.8], [-3.35, 1.12], [1.7, 1.14], [3.5, 0.8], [3.0, 0.42]], 2.25, 0, 0, 0, PA(0.92, { shade: 0.45 }));
    both(s => { g.extrude([[-3.4, 1.02], [-3.4, 1.12], [2.7, 1.14], [3.55, 0.92], [3.6, 0.78], [3.5, 0.78], [3.4, 0.9], [2.7, 1.04]], 0.68, 0, 0, s * 1.45, PA(0.86)); // ince çamurluk
      for (let i = 0; i < 4; i++) g.box(0.42, 0.34, 0.12, 2.35 - i * 0.48, 0.9, s * 1.8, PA(i % 2 ? 0.95 : 1.1, { taper: [0.9, 0.7] })); g.box(3.4, 0.2, 0.03, -1.7, 0.95, s * 1.79, RUB); g.box(1.2, 0.24, 0.46, -2.3, 1.26, s * 1.45, PA(0.85)); g.box(0.9, 0.2, 0.4, -0.9, 1.24, s * 1.52, PA(1)); });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) era(g, 3.02 - r * 0.42, 0.95 + r * 0.082, -0.95 + i * 0.38, { rz: -0.19, c: undefined });
    g.box(0.16, 0.1, 1.9, 1.75, 1.18, 0, PA(0.7)); grille(g, -2.55, 1.13, 0.2, 0.9, 1.5, 7);
    both(s => { zcyl(g, 0.31, 1.18, -3.72, 1.1, s * 0.68, 12, PA(0.98)); for (const k of [-0.42, 0.42]) zcyl(g, 0.33, 0.06, -3.72, 1.1, s * 0.68 + k, 12, DARK); g.beam([-3.35, 0.85, s * 0.68], [-3.75, 0.78, s * 0.68], 0.05, 4, STEEL); }); // arka yakıt varilleri
    zcyl(g, 0.15, 2.5, -3.5, 0.66, 0, 7, WOOD);
  });
  both(s => m.lamp(3.15, 1.05, s * 1.12, 0.1)); both(s => m.lamp(-3.42, 1.0, s * 1.55, 0.06, true)); m.hull(g => both(s => g.box(0.4, 0.24, 0.02, -2.3, 1.26, s * 1.685)), TAG.band);
  m.hull(g => g.cyl(0.92, 0.92, 0.03, 14, 0.1, 1.145, 0, DARK), TAG.hole);
  m.turret(g => { // basık yuvarlak kule
    const c = (r: number, sx = 1.06): V2[] => circle(r, 18, sx, 1, -0.05); loftY(g, [{ y: 0, p: c(1.18) }, { y: 0.14, p: c(1.36) }, { y: 0.36, p: c(1.26) }, { y: 0.52, p: c(0.98) }, { y: 0.61, p: c(0.6) }], PA(1, { shade: 0.35 }));
    both(s => { for (let i = 0; i < 6; i++) { const a = s * (0.3 + i * 0.27), r = 1.5 - (i > 3 ? 0.03 : 0), ca = Math.cos(a), sa = Math.sin(a); g.box(0.2, 0.26, 0.38, ca * r, 0.17, sa * r, PA(i % 2 ? 0.88 : 1.08, { ry: -a, rz: 0.12, taper: [0.7, 0.92] })); g.box(0.3, 0.1, 0.34, ca * 1.18, 0.47, sa * 1.18, PA(i % 2 ? 1.05 : 0.9, { ry: -a, rz: -0.42 })); }
      for (let i = 0; i < 4; i++) g.cyl(0.05, 0.05, 0.26, 5, -0.05 - i * 0.16, 0.42, s * 1.42, { ...STEEL, rx: s * 0.9 }); });
    for (let i = 0; i < 3; i++) g.box(0.34, 0.36, 0.52, -1.5, 0.28, -0.6 + i * 0.6, PA(0.85 + (i % 2) * 0.12)); xcyl(g, 0.12, 0.12, 1.5, -1.0, 0.5, 1.12, 8, PA(0.75)); // şnorkel
    g.cyl(0.34, 0.38, 0.18, 10, -0.35, 0.62, 0.48, PA(0.85)); g.cyl(0.28, 0.3, 0.1, 8, -0.3, 0.6, -0.5, PA(0.75)); g.box(0.3, 0.26, 0.3, 0.55, 0.62, -0.42, PA(0.95)); g.cyl(0.17, 0.17, 0.16, 8, 1.35, 0.5, -0.5, { ...STEEL, rz: -Math.PI / 2 }); mg(g, 0.0, 0.92, 0.48, 0.85);
  });
  m.part(PART.turret, { tag: TAG.cage }, g => {
    // anti-dron kafesi: kaynaklı çatı ızgarası
    const H = 1.42, X0 = -1.65, X1 = 1.35, W = 1.45; for (const [x, z] of [[X0, W], [X0, -W], [X1, W], [X1, -W]]) g.beam([x * 0.72, 0.3, z * 0.82], [x, H, z], 0.045, 4, CAGE);
    both(s => { g.beam([X0 - 0.1, H, s * W], [X1 + 0.1, H, s * W], 0.045, 4, CAGE); g.beam([X0, H, s * W], [X0, H - 0.42, s * (W + 0.22)], 0.03, 4, CAGE); g.beam([X1, H, s * W], [X1, H - 0.42, s * (W + 0.22)], 0.03, 4, CAGE); g.beam([X0, H - 0.42, s * (W + 0.22)], [X1, H - 0.42, s * (W + 0.22)], 0.03, 4, CAGE); for (let i = 1; i < 8; i++) g.beam([X0 + (X1 - X0) * i / 8, H, s * W], [X0 + (X1 - X0) * i / 8, H - 0.42, s * (W + 0.22)], 0.018, 4, CAGE); });
    for (let i = 0; i <= 9; i++) { const x = X0 + (X1 - X0) * i / 9; g.beam([x, H, -W], [x, H, W], i % 3 ? 0.022 : 0.04, 4, i % 4 === 1 ? RUST : CAGE); } for (let i = 1; i < 8; i++) { const z = -W + 2 * W * i / 8; g.beam([X0, H + 0.03, z], [X1, H + 0.03, z], 0.02, 4, CAGE); }
    g.box(0.9, 0.03, 0.8, -1.1, H + 0.05, 0.85, RUST); // sac yama
  });
  m.turret(g => { g.box(0.03, 0.18, 0.2, 0.71, 0.63, -0.42); g.cyl(0.14, 0.14, 0.02, 8, 1.44, 0.5, -0.5, { rz: -Math.PI / 2 }); }, TAG.glass);
  m.turret(g => { g.box(0.9, 0.035, 0.75, 0.55, 1.475, -0.65); both(s => g.box(0.36, 0.34, 0.02, -1.5, 0.3, s * 0.87)); g.box(0.02, 0.3, 1.0, -1.68, 0.3, 0); }, TAG.band); m.antenna(PART.turret, -1.3, 0.5, -0.75, 2.1);
  const t: V3 = [1.05, 0.26, 0]; m.barrel(t, 0, g => { g.ball(0.34, 1, 1.25, 0.26, 0, { ...OLV, sx: 1.2, sy: 0.8 }); });
  m.barrel(t, 1, g => { xcyl(g, 0.14, 0.13, 1.9, 2.3, 0.26, 0, 8, PA(0.9)); xcyl(g, 0.19, 0.19, 0.7, 3.5, 0.26, 0, 8, PA(0.78)); xcyl(g, 0.12, 0.115, 1.45, 4.55, 0.26, 0, 8, PA(0.9)); for (const x of [2.0, 3.0]) xcyl(g, 0.155, 0.155, 0.07, x, 0.26, 0, 8, DARK); xcyl(g, 0.145, 0.145, 0.12, 5.25, 0.26, 0, 8, STEEL); });
  return { model: m, turret: [0.1, 1.13, 0], trun: t, muzzles: [[5.35, 0.26, 0]], recoil: 0.42, recoilRate: 4, kick: 0.5, hl: 2.4, hw: 1.4, h: 0.6, tracked: true, cook: 0.75, lamp: [3.2, 1.05, 1.12], stiff: 7.5, maxPitch: 0.35 };
}
function ifvEast(): VehicleModel {
  const m = new Model(); m.mudH = 1.0;
  tracks(m, 1.2, 0.42, [-2.2, -1.4, -0.6, 0.2, 1.0, 1.8], 0.36, 0.29, [-2.8, 0.62, 0.27], [2.6, 0.64, 0.26], [], 4);
  m.hull(g => { // tekne biçimli alçak gövde, uzun burun
    const R = (x: number, y0: number, ym: number, y1: number, wb: number, wm: number, wt: number): V3[] => [[x, y0, wb], [x, ym, wm], [x, y1, wt], [x, y1, -wt], [x, ym, -wm], [x, y0, -wb]];
    loft(g, [R(-3.2, 0.5, 0.95, 1.35, 0.95, 1.38, 1.05), R(-2.6, 0.42, 0.95, 1.4, 0.95, 1.42, 1.1), R(0.6, 0.42, 0.95, 1.4, 0.95, 1.42, 1.1), R(3.2, 0.72, 0.9, 1.0, 0.8, 1.25, 0.95)], PA(1, { shade: 0.35 }));
    g.box(0.72, 0.04, 1.7, 2.35, 1.2, 0, PA(0.85, { rz: -0.15 })); g.box(0.4, 0.04, 1.6, 2.92, 1.12, 0, PA(1.05, { rz: 0.35 })); // dalga kıran
    both(s => { g.box(0.42, 0.72, 0.78, -3.3, 0.95, s * 0.46, PA(0.9, { taper: [0.8, 0.9] })); g.box(6.1, 0.05, 0.42, -0.2, 0.98, s * 1.24, PA(0.8)); // arka bombeli kapılar, çamurluk
      for (let i = 0; i < 5; i++) g.beam([-2.95, 0.68 + i * 0.16, s * 1.5], [2.35, 0.68 + i * 0.16, s * 1.5], 0.022, 4, CAGE); for (let i = 0; i < 7; i++) { const x = -2.95 + i * 0.883; g.box(0.05, 0.76, 0.05, x, 1.0, s * 1.5, CAGE); g.beam([x, 1.2, s * 1.25], [x, 1.1, s * 1.5], 0.025, 4, CAGE); } }); // çıta zırh
    both(s => g.box(0.75, 0.06, 0.62, -2.0, 1.43, s * 0.45, PA(0.78))); g.cyl(0.26, 0.28, 0.1, 8, 1.55, 1.36, 0.55, PA(0.75)); grille(g, 1.5, 1.33, -0.45, 0.7, 0.7, 5); zcyl(g, 0.14, 1.9, -2.95, 1.5, 0, 7, WOOD); jerry(g, -2.6, 1.4, 0.95); jerry(g, -2.38, 1.4, 0.95);
  });
  both(s => m.lamp(2.85, 1.18, s * 0.85, 0.09)); both(s => m.lamp(-3.5, 1.2, s * 0.75, 0.06, true)); m.hull(g => both(s => g.box(0.5, 0.72, 0.02, -0.75, 1.0, s * 1.535)), TAG.band);
  m.turret(g => { loftY(g, [{ y: 0, p: circle(1.02, 12) }, { y: 0.16, p: circle(1.05, 12) }, { y: 0.46, p: circle(0.72, 12) }, { y: 0.52, p: circle(0.5, 12) }], PA(1, { shade: 0.3 })); both(s => { xcyl(g, 0.13, 0.13, 1.35, -0.05, 0.5, s * 0.92, 8, PA(1.1)); xcyl(g, 0.15, 0.15, 0.1, 0.62, 0.5, s * 0.92, 8, DARK); g.box(0.3, 0.2, 0.3, -0.1, 0.36, s * 0.74, STEEL); for (let i = 0; i < 3; i++) g.cyl(0.045, 0.045, 0.24, 5, 0.45 - i * 0.14, 0.38, s * 0.82, { ...STEEL, rx: s * 0.8 }); });
    g.cyl(0.26, 0.28, 0.12, 8, -0.3, 0.56, 0.24, PA(0.78)); g.box(0.26, 0.24, 0.26, 0.25, 0.6, -0.3, PA(0.95)); g.box(0.4, 0.3, 0.9, -1.0, 0.24, 0, OLV); });
  m.turret(g => g.box(0.03, 0.16, 0.18, 0.39, 0.61, -0.3), TAG.glass); m.turret(g => { g.box(0.34, 0.02, 0.6, -0.35, 0.53, -0.25); both(s => g.box(0.36, 0.012, 0.27, -0.3, 0.63, s * 0.92)); g.box(0.02, 0.28, 0.6, -1.21, 0.24, 0); }, TAG.band); m.antenna(PART.turret, -0.7, 0.4, 0.5, 1.9);
  const t: V3 = [0.75, 0.26, 0]; m.barrel(t, 0, g => g.box(0.45, 0.26, 0.3, 0.9, 0.26, 0, PA(0.85))); m.barrel(t, 1, g => { xcyl(g, 0.065, 0.055, 2.3, 2.2, 0.26, 0, 6, STEEL); xcyl(g, 0.09, 0.05, 0.3, 3.4, 0.26, 0, 6, STEEL); xcyl(g, 0.035, 0.035, 1.0, 1.5, 0.26, 0.12, 5, STEEL); });
  return { model: m, turret: [0.05, 1.4, 0], trun: t, muzzles: [[3.55, 0.26, 0]], recoil: 0.12, recoilRate: 14, kick: 0.07, hl: 2.1, hw: 1.2, h: 0.5, tracked: true, cook: 0, lamp: [2.9, 1.18, 0.85], stiff: 9, maxPitch: 0.8 };
}
function cabEast(m: Model, X: number): void { // yuvarlak hatlı, iki camlı kabin
  m.hull(g => { const R = (x: number, y1: number, w: number): V3[] => { const r: V3[] = [[x, 0.9, w]]; for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6; r.push([x, y1 - 0.32 + Math.sin(a) * 0.32, Math.cos(a) * w]); } r.push([x, 0.9, -w]); return r; }; loft(g, [R(X - 0.75, 2.35, 1.12), R(X - 0.3, 2.42, 1.18), R(X + 0.35, 2.38, 1.18), R(X + 0.75, 1.75, 1.12)], PA(1, { shade: 0.25 })); both(s => { g.box(0.12, 0.34, 0.16, X + 0.75, 2.0, s * 1.3, DARK); }); });
  m.hull(g => { both(s => { g.box(0.03, 0.46, 0.82, X + 0.6, 1.98, s * 0.48, { rz: 0.56 }); g.box(0.62, 0.42, 0.02, X, 1.92, s * 1.185); }); }, TAG.glass);
}
function mlrsEast(): VehicleModel {
  const m = new Model(); m.mudH = 1.3; chassis(m, -3.7, 3.4, 0.86, 0.42); m.tyre(2.5, 0.56, 1.05, 0.56, 0.4, true).tyre(-1.35, 0.56, 1.05, 0.56, 0.4).tyre(-2.7, 0.56, 1.05, 0.56, 0.4); cabEast(m, 2.75);
  m.hull(g => { g.box(0.3, 0.4, 2.5, 3.66, 0.78, 0, PA(0.75)); g.box(0.1, 0.5, 1.3, 3.55, 1.3, 0, DARK); both(s => g.box(1.3, 0.1, 0.5, 2.5, 1.2, s * 1.08, PA(0.8))); g.box(0.12, 1.2, 2.3, 1.72, 1.6, 0, PA(0.85));
    g.box(5.0, 0.12, 2.3, -1.2, 1.12, 0, PA(0.8)); xcyl(g, 0.5, 0.5, 0.28, 1.45, 1.75, -0.6, 12, RUB); g.box(0.5, 0.75, 1.0, 1.35, 1.55, 0.55, PA(0.95)); both(s => { g.box(0.9, 0.36, 0.34, 0.6, 0.86, s * 0.98, PA(0.85)); g.box(1.5, 0.1, 0.46, -2.0, 1.22, s * 1.08, PA(0.9)); g.beam([-3.55, 1.0, s * 0.8], [-3.75, 0.32, s * 0.85], 0.07, 5, STEEL); g.cyl(0.17, 0.2, 0.07, 8, -3.76, 0.3, s * 0.85, STEEL); }); });
  both(s => m.lamp(3.82, 0.85, s * 0.95, 0.12)); both(s => m.lamp(-3.72, 1.05, s * 1.05, 0.07, true)); m.hull(g => { both(s => g.box(0.62, 0.3, 0.02, 2.75, 1.35, s * 1.19)); g.box(0.36, 0.02, 1.3, 2.65, 2.42, 0); }, TAG.band);
  m.turret(g => { g.cyl(0.8, 0.88, 0.2, 12, 0, 0.08, 0, PA(0.7)); both(s => g.extrude([[-0.9, 0.15], [-0.75, 0.55], [0.0, 0.2], [0.4, 0.15]], 0.1, 0, 0, s * 0.72, PA(0.85))); g.box(0.6, 0.5, 0.35, 0.05, 0.42, 1.0, PA(0.9)); });
  const t: V3 = [-0.7, 0.5, 0], muz: V3[] = []; const L = 3.3, xc = 0.75, ps = 0.33;
  m.barrel(t, 0, g => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const y = 0.52 + r * ps, z = (c - 1.5) * ps; xcyl(g, 0.15, 0.15, L, xc, y, z, 8, PA((r + c) % 2 ? 0.95 : 1.05, { open: false } as object)); xcyl(g, 0.118, 0.118, 0.02, xc + L / 2 + 0.005, y, z, 8, DARK); xcyl(g, 0.1, 0.02, 0.18, xc + L / 2 + 0.05, y, z, 6, { c: 0x7a3a26, rough: 0.6 }); muz.push([xc + L / 2 + 0.1, y, z]); }
    for (const x of [-1.2, 0, 1.15]) { g.box(0.1, 1.08, 1.42, xc + x, 0.85, 0, PA(0.7)); } g.box(L * 0.9, 0.08, 0.7, xc, 0.32, 0, STEEL); g.beam([-0.1, 0.0, 0.25], [0.7, 0.34, 0.25], 0.06, 5, STEEL); });
  m.barrel(t, 0, g => { g.box(0.4, 0.02, 1.3, xc + 0.55, 1.355, 0); both(s => g.box(0.4, 0.95, 0.02, xc + 0.55, 0.85, s * 0.665)); }, TAG.band);
  return { model: m, turret: [-1.95, 1.2, 0], trun: t, muzzles: muz, recoil: 0, recoilRate: 8, kick: 0.16, hl: 2.4, hw: 1.05, h: 1.1, tracked: false, cook: 0, lamp: [3.9, 0.85, 0.95], stiff: 6, maxPitch: 1.05 };
}
function truckEast(): VehicleModel {
  const m = new Model(); m.mudH = 1.3; chassis(m, -3.1, 3.0, 0.86, 0.42); m.tyre(2.25, 0.54, 0.98, 0.54, 0.36, true).tyre(-1.05, 0.54, 0.98, 0.54, 0.36).tyre(-2.3, 0.54, 0.98, 0.54, 0.36);
  m.hull(g => { // burunlu, yuvarlak çamurluklu
    loftX(g, [{ x: 1.25, y: 1.4, w: 1.35, h: 0.85, k: 0.3 }, { x: 2.6, y: 1.32, w: 1.2, h: 0.75, k: 0.4 }, { x: 3.0, y: 1.22, w: 1.05, h: 0.6, k: 0.5 }], 12, PA(1, { shade: 0.2 })); g.box(0.06, 0.5, 0.8, 3.03, 1.2, 0, DARK); for (let i = 0; i < 5; i++) g.box(0.04, 0.46, 0.05, 3.07, 1.2, -0.3 + i * 0.15, PA(0.8)); g.box(0.16, 0.24, 2.3, 3.2, 0.72, 0, PA(0.7));
    both(s => { loft(g, [0, 1].map(k => { const z = s * (0.68 + k * 0.52); return [[1.4, 0.95, z], [1.62, 1.22, z], [2.0, 1.32, z], [2.5, 1.3, z], [2.95, 1.05, z], [3.0, 0.9, z], [2.9, 0.92, z], [2.45, 1.2, z], [2.0, 1.22, z], [1.7, 1.12, z]] as V3[]; }), PA(0.9)); g.box(0.1, 0.32, 0.18, 1.3, 2.0, s * 1.22, DARK); g.box(1.0, 0.36, 0.32, 0.1, 0.82, s * 0.9, PA(0.8)); });
    const R = (x: number, y1: number, w: number): V3[] => [[x, 0.95, w], [x, 1.75, w], [x, y1, w - 0.16], [x, y1, -w + 0.16], [x, 1.75, -w], [x, 0.95, -w]]; loft(g, [R(0.45, 2.3, 1.1), R(1.1, 2.34, 1.12), R(1.45, 1.8, 1.12)], PA(1, { shade: 0.2 }));
    g.box(3.6, 0.14, 2.36, -1.4, 1.16, 0, WOOD); both(s => { for (let k = 0; k < 3; k++) g.box(3.6, 0.15, 0.06, -1.4, 1.34 + k * 0.18, s * 1.18, PA(k % 2 ? 0.85 : 1)); }); });
  tarp(m, -3.18, 0.36, 1.78, 2.95, 1.16, 0.75, 0x4b5238, 8);
  m.hull(g => { both(s => { g.box(0.03, 0.4, 0.84, 1.33, 2.03, s * 0.46, { rz: 0.56 }); g.box(0.55, 0.36, 0.02, 0.85, 1.98, s * 1.09, { rx: s * -0.18 }); }); }, TAG.glass);
  m.hull(g => { both(s => g.box(0.36, 0.44, 0.02, -1.4, 2.0, s * 1.175)); both(s => g.box(0.36, 0.02, 0.7, -1.4, 2.93, s * 0.32, { rx: s * 0.18 })); }, TAG.clothBand); m.hull(g => g.box(0.5, 0.02, 0.7, 2.0, 1.79, 0, { rz: -0.07 }), TAG.band); both(s => m.lamp(3.0, 1.35, s * 0.92, 0.13)); both(s => m.lamp(-3.22, 1.1, s * 1.0, 0.07, true));
  return truckMeta(m, 2.2, 0.98, [3.1, 1.35, 0.92]);
}

// ---------------------------------------------------------------- KÜL AĞI
function pickup(m: Model, crew: boolean): void { // sivil kamyonet kabuğu
  const cb = crew ? -0.6 : -0.15; m.mudH = 1.05; m.gear(g => g.box(4.2, 0.18, 0.9, 0, 0.5, 0, DARK)); m.tyre(1.55, 0.4, 0.86, 0.4, 0.27, true, { c: 0x8b877c, metal: 0.4, rough: 0.5 }, 10).tyre(-1.5, 0.4, 0.86, 0.4, 0.27, false, { c: 0x8b877c, metal: 0.4, rough: 0.5 }, 10);
  m.hull(g => {
    const R = (x: number, y1: number, w: number, y0 = 0.52, ch = 0.12): V3[] => [[x, y0, w], [x, y1 - ch, w], [x, y1, w - ch], [x, y1, -w + ch], [x, y1 - ch, -w], [x, y0, -w]];
    loft(g, [R(cb, 1.12, 1.0), R(1.1, 1.12, 1.0), R(2.1, 1.04, 0.96), R(2.42, 0.9, 0.9, 0.56)], PA(1.05, { shade: 0.35 })); g.box(0.14, 0.18, 1.9, 2.48, 0.56, 0, DARK); g.box(0.04, 0.2, 1.1, 2.41, 0.8, 0, DARK);
    loft(g, [R(cb, 1.68, 0.86, 1.08, 0.1), R(0.55, 1.72, 0.88, 1.08, 0.1), R(1.12, 1.14, 0.92, 1.08, 0.03)], PA(1, { shade: 0.1 }));
    both(s => { g.box(0.82, 0.1, 0.12, 1.55, 0.92, s * 0.98, PA(0.8)); g.box(0.1, 0.14, 0.16, 0.95, 1.22, s * 1.08, DARK); g.box(0.95, 0.42, 0.04, cb + 0.6, 0.86, s * 1.03, RUST); g.box(0.16, 0.42, 0.02, cb + 0.2, 0.86, s * 1.055, STEEL); }); // kaynaklı kapı levhası
    plate(g, [1.0, -0.8], [1.0, 0.8], 1.18, 1.56, 0.03, 0.32, RUST); g.box(0.7, 0.03, 1.2, 1.65, 1.13, 0, { ...RUST, rz: -0.06 }); 
    both(s => g.beam([2.6, 0.45, s * 0.6], [2.62, 1.02, s * 0.6], 0.045, 5, DARK)); g.beam([2.62, 1.02, -0.6], [2.62, 1.02, 0.6], 0.045, 5, DARK); g.beam([2.62, 0.75, -0.8], [2.62, 0.75, 0.8], 0.045, 5, DARK);
  });
  m.hull(g => { both(s => { g.box(crew ? 0.95 : 0.5, 0.36, 0.02, cb + (crew ? 0.62 : 0.4), 1.42, s * 0.885, { rx: s * -0.02 }); }); g.box(0.02, 0.32, 1.4, cb - 0.01, 1.4, 0); g.box(0.02, 0.08, 1.3, 1.02, 1.36, 0); }, TAG.glass); both(s => m.lamp(2.4, 0.84, s * 0.74, 0.1)); both(s => m.lamp(-2.5, 0.85, s * 0.92, 0.06, true));
}
function technical(): VehicleModel {
  const m = new Model(); pickup(m, false);
  m.hull(g => { g.box(2.3, 0.06, 1.7, -1.33, 0.68, 0, DARK); both(s => { g.box(2.3, 0.5, 0.08, -1.33, 0.84, s * 0.96, PA(1)); g.box(1.4, 0.36, 0.04, -1.2, 1.2, s * 1.0, RUST); g.box(0.1, 0.42, 0.05, -1.9, 1.18, s * 1.02, STEEL); }); g.box(0.08, 0.46, 1.9, -2.46, 0.84, 0, PA(0.95)); jerry(g, -2.25, 0.72, 0.62, { c: 0x7a2f22, rough: 0.8 }); jerry(g, -2.25, 0.72, 0.28, OLV); g.box(0.4, 0.3, 0.55, -2.15, 0.86, -0.5, WOOD); zcyl(g, 0.11, 1.3, 0.1, 1.8, 0, 7, { c: 0x6d6a4a, rough: 0.95 }); g.box(0.9, 0.04, 1.4, 0.15, 1.72, 0, DARK); g.cyl(0.07, 0.12, 0.5, 6, -1.05, 0.92, 0, STEEL); });
  m.part(PART.hull, { tag: TAG.band }, g => { both(s => g.box(0.42, 0.5, 0.02, -2.15, 0.84, s * 1.005)); g.box(0.5, 0.02, 0.9, 1.75, 1.145, 0, { rz: -0.06 }); }); m.antenna(PART.hull, -0.05, 1.68, 0.7, 1.7, true);
  // kule: kaide + kalkan + nişancı
  const t: V3 = [0.08, 0.5, 0];
  m.turret(g => { g.cyl(0.12, 0.12, 0.1, 8, 0, 0.0, 0, STEEL); both(s => g.beam([0, 0, s * 0.1], [0.05, 0.5, s * 0.12], 0.03, 4, STEEL)); });
  m.barrel(t, 0.4, g => { g.box(0.75, 0.17, 0.15, 0.1, 0.52, 0, STEEL); xcyl(g, 0.05, 0.045, 1.25, 1.05, 0.53, 0, 6, STEEL); xcyl(g, 0.075, 0.06, 0.18, 1.72, 0.53, 0, 6, DARK); g.box(0.26, 0.26, 0.2, 0.1, 0.46, 0.22, OLV); });
  m.barrel(t, 0, g => { both(s => plate(g, [0.5, s * 0.13], [0.3, s * 0.62], 0.12, 0.98, 0.035, 0.1, s > 0 ? RUST : CAGE)); });
  m.part(PART.turret, { tag: TAG.crew, p: [-0.6, 0, 0] }, g => gunner(g, -0.62)); m.part(PART.turret, { tag: TAG.crew, p: [-0.6, 0, 0] }, g => g.box(0.13, 0.1, 0.14, -0.55, 0.42, -0.25, { c: 0xe6b13c }));
  return { model: m, turret: [-1.05, 1.15, 0], trun: t, muzzles: [[1.85, 0.53, 0]], recoil: 0.1, recoilRate: 18, kick: 0.05, hl: 1.55, hw: 0.86, h: 0.5, tracked: false, cook: 0, lamp: [2.45, 0.84, 0.74], stiff: 7, maxPitch: 0.9 };
}
/** ağır makineli nişancısı (ayakta, eller tetikte) — kule uzayı; kasa tabanı y≈-0.45 */
function gunner(g: GeoBuilder, x: number): void {
  const PN = { c: 0x4a4238, rough: 0.95 }, JK = { c: 0x6b5a41, rough: 0.95 }, SK = { c: 0x9a6f4e, rough: 0.8 };
  both(s => { g.beam([x - 0.05, -0.45, s * 0.14], [x, 0.0, s * 0.1], 0.085, 6, PN); g.box(0.26, 0.1, 0.12, x, -0.42, s * 0.15, DARK); g.beam([x + 0.02, 0.5, s * 0.22], [x + 0.18, 0.36, s * 0.24], 0.065, 5, JK); g.beam([x + 0.18, 0.36, s * 0.24], [x + 0.42, 0.5, s * 0.1], 0.055, 5, SK); });
  g.box(0.28, 0.56, 0.42, x, 0.28, 0, { ...JK, taper: [0.9, 1.1] }); g.box(0.36, 0.3, 0.36, x + 0.02, 0.24, 0, { c: 0x3d3a36, rough: 0.9 }); g.ball(0.14, 1, x + 0.05, 0.74, 0, SK); g.ball(0.165, 1, x + 0.02, 0.79, 0, { c: 0x2f2b27, rough: 0.95, sy: 0.85 }); g.cyl(0.15, 0.17, 0.12, 7, x + 0.02, 0.6, 0, { c: 0x8a6a3c, rough: 0.95 });
}
function rocketTruck(): VehicleModel {
  const m = new Model(); pickup(m, true);
  m.hull(g => { g.box(2.0, 0.1, 2.0, -1.6, 0.92, 0, WOOD); for (let i = 0; i < 6; i++) g.box(0.03, 0.02, 2.0, -2.5 + i * 0.36, 0.98, 0, DARK); both(s => { g.box(2.0, 0.12, 0.05, -1.6, 0.9, s * 1.02, RUST); g.box(0.8, 0.05, 0.36, -1.5, 0.84, s * 0.86, DARK); g.beam([-2.55, 0.9, s * 0.8], [-2.62, 0.22, s * 0.92], 0.045, 5, STEEL); g.box(0.24, 0.05, 0.24, -2.62, 0.2, s * 0.92, STEEL); }); g.box(1.0, 0.05, 1.5, 0.0, 1.72, 0, RUST); zcyl(g, 0.4, 0.24, -0.15, 1.88, 0, 10, { ...RUB, rx: 0 } as object); });
  m.part(PART.hull, { tag: TAG.band }, g => { both(s => g.box(0.4, 0.13, 0.02, -2.2, 0.9, s * 1.055)); g.box(0.5, 0.02, 0.9, 1.75, 1.145, 0, { rz: -0.06 }); });
  m.turret(g => { g.cyl(0.42, 0.48, 0.14, 10, 0, 0.06, 0, RUST); both(s => { g.beam([-0.5, 0.1, s * 0.5], [-0.55, 0.42, s * 0.5], 0.05, 4, STEEL); g.beam([0.3, 0.1, s * 0.5], [-0.5, 0.4, s * 0.5], 0.035, 4, STEEL); }); });
  const t: V3 = [-0.55, 0.42, 0], muz: V3[] = [];
  m.barrel(t, 0, g => { // kaynaklı ray kafesi: 2x3
    const x0 = -1.0, x1 = 1.95, W = 0.72; for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const y = 0.62 + r * 0.46, z = (c - 1) * 0.46; both(s => g.beam([x0, y - 0.14, z + s * 0.1], [x1, y - 0.14, z + s * 0.1], 0.025, 4, RUST)); xcyl(g, 0.11, 0.11, 1.75, 0.15, y, z, 8, { c: 0x4c5038, rough: 0.7 }); xcyl(g, 0.15, 0.13, 0.5, 1.2, y, z, 8, { c: 0x6a6a5e, rough: 0.6 }); xcyl(g, 0.13, 0.02, 0.34, 1.62, y, z, 8, { c: 0x8a3b25, rough: 0.6 }); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78; g.box(0.3, 0.12, 0.02, -0.6, y + Math.sin(a) * 0.14, z + Math.cos(a) * 0.14, { ...STEEL, rx: -a + Math.PI / 2 }); } muz.push([1.9, y, z]); }
    for (const x of [x0, -0.05, 0.95, x1]) { both(s => g.beam([x, 0.42, s * W], [x, 1.36, s * W], 0.035, 4, RUST)); for (const y of [0.42, 0.9, 1.36]) g.beam([x, y, -W], [x, y, W], 0.03, 4, RUST); } both(s => { for (const y of [0.42, 1.36]) g.beam([x0, y, s * W], [x1, y, s * W], 0.035, 4, RUST); g.beam([x0, 0.42, s * W], [0.95, 1.36, s * W], 0.025, 4, STEEL); }); });
  m.barrel(t, 0, g => { both(s => { g.box(0.36, 0.5, 0.015, 0.45, 0.9, s * 0.765); }); g.box(0.36, 0.015, 0.9, 0.45, 1.4, 0); }, TAG.band);
  return { model: m, turret: [-1.45, 0.98, 0], trun: t, muzzles: muz, recoil: 0, recoilRate: 8, kick: 0.14, hl: 1.6, hw: 0.86, h: 1, tracked: false, cook: 0, lamp: [2.45, 0.84, 0.74], stiff: 6, maxPitch: 1.0 };
}
function truckRebel(): VehicleModel {
  const m = new Model(); m.mudH = 1.2; chassis(m, -3.0, 2.8, 0.78, 0.4); const hub = { c: 0x9a5a36, rough: 0.8 }; m.tyre(2.0, 0.5, 0.95, 0.5, 0.32, true, hub).tyre(-1.75, 0.5, 0.95, 0.5, 0.36, false, hub);
  m.hull(g => { // eski sivil kamyon: kısa yuvarlak burun, ahşap kasa
    loftX(g, [{ x: 1.5, y: 1.3, w: 1.5, h: 0.95, k: 0.35 }, { x: 2.5, y: 1.2, w: 1.35, h: 0.8, k: 0.5 }, { x: 2.9, y: 1.08, w: 1.1, h: 0.55, k: 0.7 }], 12, PA(1.05, { shade: 0.2 })); g.box(0.16, 0.2, 2.2, 2.9, 0.72, 0, STEEL); g.box(0.05, 0.34, 0.8, 2.9, 1.05, 0, DARK); both(s => { g.box(1.15, 0.14, 0.4, 2.0, 1.1, s * 0.96, PA(0.85, { taper: [0.8, 1] })); });
    const R = (x: number, y1: number, w: number): V3[] => [[x, 0.9, w], [x, 1.7, w], [x, y1, w - 0.22], [x, y1, -w + 0.22], [x, 1.7, -w], [x, 0.9, -w]]; loft(g, [R(0.35, 2.25, 1.05), R(1.2, 2.3, 1.08), R(1.62, 1.72, 1.06)], PA(1.05, { shade: 0.2 })); both(s => g.box(0.75, 0.6, 0.04, 0.9, 1.25, s * 1.09, RUST));
    g.box(3.4, 0.14, 2.4, -1.45, 1.05, 0, WOOD); both(s => { for (let k = 0; k < 4; k++) g.box(3.4, 0.16, 0.05, -1.45, 1.24 + k * 0.24, s * 1.2, { c: [0x7d6344, 0x6a5238, 0x8c7350, 0x5e4a34][k], rough: 0.95, jitter: 0.012 }); for (let i = 0; i < 5; i++) g.box(0.08, 1.1, 0.07, -3.08 + i * 0.8, 1.6, s * 1.24, RUST); }); for (let k = 0; k < 4; k++) g.box(0.05, 0.16, 2.4, -3.15, 1.24 + k * 0.24, 0, WOOD);
    g.box(1.0, 0.55, 0.9, -2.5, 1.4, 0.55, { c: 0x5b6048, rough: 0.9 }); g.box(0.8, 0.5, 0.8, -2.4, 1.38, -0.6, WOOD); g.cyl(0.29, 0.29, 0.85, 10, -0.3, 1.55, 0.7, { c: 0x2f5068, rough: 0.6 }); g.cyl(0.29, 0.29, 0.85, 10, -0.35, 1.55, 0.05, { c: 0x7a2f22, rough: 0.6 }); g.box(0.7, 0.6, 0.6, -0.35, 1.42, -0.7, WOOD); xcyl(g, 0.5, 0.5, 0.26, -1.4, 1.65, 0.6, 12, { ...RUB, rz: 0 } as object); });
  m.part(PART.hull, { tag: TAG.cloth }, g => { // yamalı, sarkık branda (kasanın arka yarısı + tepe)
    const xs = [-3.2, -2.6, -2.0, -1.4, -0.95]; loft(g, xs.map((x, i) => { const s = i % 2 ? 0.1 : 0; return [[x, 1.95, 1.27], [x, 2.35 - s, 1.12], [x, 2.62 - s * 1.4, 0.5], [x, 2.66 - s * 1.6, 0], [x, 2.56 - s * 1.4, -0.5], [x, 2.28 - s, -1.12], [x, 1.85, -1.27]] as V3[]; }), { c: 0x6f5e40, rough: 0.95, shade: 0.2 }); g.box(0.7, 0.03, 0.8, -2.3, 2.62, 0.35, { c: 0x4a5a5e, rough: 0.95, rx: 0.12 }); });
  m.hull(g => { both(s => { g.box(0.03, 0.42, 0.84, 1.45, 2.0, s * 0.46, { rz: 0.62 }); g.box(0.55, 0.36, 0.02, 0.8, 1.96, s * 0.985, { rx: s * -0.36 }); }); }, TAG.glass); m.hull(g => { both(s => g.box(0.5, 0.62, 0.02, -0.65, 1.62, s * 1.26)); g.box(0.5, 0.02, 0.9, 2.05, 1.72, 0, { rz: -0.1 }); g.box(0.34, 0.02, 1.0, 0.75, 2.31, 0); }, TAG.band);
  both(s => m.lamp(2.88, 1.2, s * 0.82, 0.13)); both(s => m.lamp(-3.2, 1.0, s * 1.0, 0.07, true)); m.antenna(PART.hull, 0.45, 2.2, -0.85, 1.5, true); return truckMeta(m, 1.95, 0.95, [2.95, 1.2, 0.82]);
}
function ugv(): VehicleModel {
  const m = new Model(); m.mudH = 0.5; tracks(m, 0.4, 0.2, [-0.32, 0, 0.32], 0.15, 0.11, [-0.56, 0.24, 0.12], [0.56, 0.2, 0.11], [], 3);
  m.hull(g => { g.box(1.15, 0.16, 0.56, 0, 0.36, 0, PA(0.9)); g.box(1.3, 0.04, 0.96, 0, 0.45, 0, RUST); both(s => g.box(1.25, 0.05, 0.05, 0, 0.5, s * 0.46, STEEL));
    g.beam([0.55, 0.46, 0], [0.55, 0.86, 0], 0.025, 4, STEEL); g.box(0.14, 0.12, 0.18, 0.57, 0.9, 0, DARK); g.cyl(0.16, 0.16, 0.08, 10, -0.52, 0.52, -0.28, { c: 0x1d1d1b }); g.cyl(0.05, 0.05, 0.12, 8, -0.52, 0.54, -0.28, WOOD); });
  m.part(PART.hull, { tag: TAG.crew, p: [0, 0.4, 0] }, g => {
    zcyl(g, 0.25, 0.8, -0.1, 0.73, 0, 12, { c: 0x2f5a73, rough: 0.55 }); for (const z of [-0.26, 0.26]) zcyl(g, 0.262, 0.06, -0.1, 0.73, z, 12, { c: 0xb8b2a0, rough: 0.8 }); zcyl(g, 0.07, 0.06, -0.1, 0.8, 0.42, 6, { c: 0xc8bfa8 }); // patlayıcı bidon + bant
    xcyl(g, 0.11, 0.11, 0.6, 0.4, 0.58, 0.24, 8, { c: 0x6d6f58 }); xcyl(g, 0.11, 0.02, 0.2, 0.8, 0.58, 0.24, 8, { c: 0x8a7a3a }); g.box(0.26, 0.2, 0.3, 0.42, 0.56, -0.22, { c: 0x3a3d38 }); g.beam([0.42, 0.66, -0.2], [0.1, 0.98, 0.0], 0.02, 4, { c: 0xb03020 }); g.beam([0.1, 0.98, 0], [-0.12, 0.98, 0.1], 0.02, 4, { c: 0xb03020 }); g.beam([0.36, 0.66, -0.12], [0.0, 0.99, 0.2], 0.02, 4, { c: 0xd0c040 }); g.beam([0.0, 0.99, 0.2], [0.3, 0.68, 0.24], 0.02, 4, { c: 0xd0c040 });
  });
  m.hull(g => g.box(0.02, 0.07, 0.09, 0.65, 0.9, 0), TAG.glass); m.hull(g => g.ball(0.035, 1, 0.52, 0.99, 0), TAG.led); m.hull(g => both(s => g.box(0.3, 0.05, 0.03, 0.4, 0.485, s * 0.49)), TAG.band); m.part(PART.hull, { tag: TAG.crew, p: [0, 0.4, 0] }, g => zcyl(g, 0.268, 0.16, -0.1, 0.73, 0, 12, { c: 0xe6b13c, rough: 0.8 })); m.antenna(PART.hull, -0.55, 0.47, 0.34, 1.15, true);
  return { model: m, turret: [0, 0.5, 0], trun: [0, 0, 0], muzzles: [[0, 0.3, 0]], recoil: 0, recoilRate: 5, kick: 0, hl: 0.45, hw: 0.4, h: 0.4, tracked: true, cook: 0, lamp: [0.65, 0.8, 0], stiff: 14, maxPitch: 1 };
}

/** anahtar: tip_grup; yoksa DEFAULT_OF[tip] */
export const GROUND: Record<string, () => VehicleModel> = { tank_west: tankWest, tank_east: tankEast, ifv_west: ifvWest, ifv_east: ifvEast, spg_west: spgWest, mlrs_east: mlrsEast, technical_rebel: technical, rockettruck_rebel: rocketTruck, truck_west: truckWest, truck_east: truckEast, truck_rebel: truckRebel, ugv_rebel: ugv };
export const DEFAULT_OF: Record<string, string> = { tank: 'tank_east', ifv: 'ifv_east', spg: 'spg_west', mlrs: 'mlrs_east', technical: 'technical_rebel', rockettruck: 'rockettruck_rebel', truck: 'truck_rebel', ugv: 'ugv_rebel' };
