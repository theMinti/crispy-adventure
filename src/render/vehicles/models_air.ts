// Dronlar, mermiler/füzeler ve kurgusal jetler. İleri = +X, orijin = ağırlık merkezi.
import * as THREE from 'three';
import { GeoBuilder } from '../shared/geo';
import { both, circle, DARK, loft, loftX, Model, STEEL, TAG, xcyl, type V2, type V3 } from './kit';
import type { ProjectileKind } from '../../core/types';

export interface DroneModel { model: Model; rotors: { p: V3; r: number }[]; nose: V3 }
/** FPV: küçük X kasa, altında roket başlığı, bantlı batarya. Gerçek boyun ~1.6 katı (okunurluk). */
export function fpvModel(): DroneModel {
  const m = new Model(), A = 0.36; const rotors: DroneModel['rotors'] = [];
  m.hull(g => {
    g.box(0.42, 0.05, 0.16, 0, 0, 0, DARK); g.box(0.34, 0.03, 0.14, 0, 0.09, 0, { c: 0x2b2b29 }); for (const x of [-0.14, 0.14]) both(s => g.cyl(0.012, 0.012, 0.08, 4, x, 0.045, s * 0.05, STEEL));
    both(s => { for (const f of [1, -1]) { g.beam([f * 0.06, 0.0, s * 0.04], [f * A, 0.0, s * A], 0.028, 4, DARK); g.cyl(0.055, 0.055, 0.07, 8, f * A, 0.05, s * A, { c: 0x9a9a94, metal: 0.5, rough: 0.4 }); g.cyl(0.015, 0.03, 0.05, 6, f * A, 0.1, s * A, DARK); rotors.push({ p: [f * A, 0.115, s * A], r: 0.27 }); } });
    g.box(0.3, 0.12, 0.13, -0.03, 0.165, 0, { c: 0x3f4a52, rough: 0.6 }); g.box(0.05, 0.13, 0.14, -0.1, 0.165, 0, { c: 0xd8d2bc, rough: 0.7 }); g.box(0.09, 0.09, 0.1, 0.25, 0.06, 0, { c: 0x202020, rz: 0.5 }); g.beam([-0.2, 0.08, 0], [-0.38, 0.26, 0.03], 0.012, 4, DARK); g.ball(0.03, 1, -0.38, 0.27, 0.03, DARK);
    xcyl(g, 0.06, 0.06, 0.4, -0.02, -0.12, 0, 8, { c: 0x5a5e44, rough: 0.6 }); xcyl(g, 0.06, 0.115, 0.14, 0.22, -0.12, 0, 8, { c: 0x5a5e44, rough: 0.6 }); xcyl(g, 0.115, 0.03, 0.28, 0.43, -0.12, 0, 8, { c: 0x7b6a3c, rough: 0.55 }); xcyl(g, 0.03, 0.02, 0.09, 0.61, -0.12, 0, 6, STEEL);
  });
  m.hull(g => { for (const x of [-0.12, 0.1]) g.box(0.05, 0.22, 0.15, x, -0.06, 0); g.box(0.06, 0.135, 0.145, 0.06, 0.165, 0); }, TAG.band); m.hull(g => { g.ball(0.032, 1, -0.24, 0.05, 0); both(s => g.ball(0.018, 0, 0.1, 0.11, s * 0.08)); }, TAG.led); m.hull(g => xcyl(g, 0.03, 0.03, 0.02, 0.3, 0.085, 0, 8), TAG.glass);
  return { model: m, rotors, nose: [0.36, 0.1, 0] };
}
/** Keşif dörtlüsü: katlanır kollar, gimbal kamera (kule parçası olarak döner). */
export function reconModel(): DroneModel {
  const m = new Model(), rotors: DroneModel['rotors'] = [];
  m.hull(g => {
    loftX(g, [{ x: -0.36, y: 0.03, w: 0.16, h: 0.12, k: 0.3 }, { x: -0.2, y: 0.05, w: 0.26, h: 0.2, k: 0.3 }, { x: 0.18, y: 0.05, w: 0.26, h: 0.2, k: 0.3 }, { x: 0.38, y: 0.02, w: 0.16, h: 0.1, k: 0.3 }], 8, { c: 0x8d9296, rough: 0.55 }); g.box(0.34, 0.06, 0.18, -0.06, 0.16, 0, { c: 0x3b3f42, rough: 0.5 });
    both(s => { for (const [f, x, z, y] of [[1, 0.46, 0.52, 0.06], [-1, -0.42, 0.5, 0.01]] as [number, number, number, number][]) { g.beam([f * 0.2, y, s * 0.1], [x, y + 0.02, s * z], 0.032, 5, { c: 0x6b7074, rough: 0.55 }); g.cyl(0.055, 0.06, 0.1, 8, x, y + 0.06, s * z, DARK); g.beam([x, y, s * z], [x - f * 0.02, y - 0.2, s * z], 0.018, 4, DARK); rotors.push({ p: [x, y + 0.125, s * z], r: 0.33 }); } });
  });
  m.hull(g => { g.box(0.1, 0.205, 0.266, -0.14, 0.05, 0); }, TAG.band); m.hull(g => { both(s => g.ball(0.028, 1, -0.42, 0.0, s * 0.5)); g.ball(0.03, 1, -0.37, 0.08, 0); }, TAG.led);
  m.turret(g => { g.cyl(0.05, 0.05, 0.05, 8, 0, 0, 0, DARK); g.ball(0.095, 1, 0, -0.09, 0, { c: 0x2a2d2f, rough: 0.35 }); }); m.turret(g => xcyl(g, 0.05, 0.05, 0.04, 0.085, -0.1, 0, 8), TAG.glass);
  return { model: m, rotors, nose: [0.42, 0.05, 0] };
}
export const RECON_GIMBAL: V3 = [0.26, -0.06, 0];

// ------------------------------------------------------------------ mermiler
const OL = { c: 0x59603f, rough: 0.6 }, OCH = { c: 0x8c7a3e, rough: 0.55 }, GRY = { c: 0x73777a, rough: 0.5, metal: 0.2 }, HOT = { c: 0xff7a28, emis: 1 };
function fins(g: GeoBuilder, x: number, r: number, h: number, L: number, n = 4, o = STEEL, sweep = 0.4): void { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.PI / n; g.push(0, 0, 0, 0, a).extrude([[x - L / 2, r * 0.9], [x + L / 2, r * 0.9], [x + L / 2 - L * sweep, r + h], [x - L / 2 - L * 0.1, r + h]], 0.03, 0, 0, 0, o).pop(); } }
const ogive = (g: GeoBuilder, r: number, x: number, L: number, o: object, seg = 10) => { const k = [[0, 1], [0.35, 0.92], [0.7, 0.62], [0.92, 0.25], [1, 0.06]]; loft(g, k.map(([t, s]) => circle(r * s, seg).map(p => [x + t * L, p[0], p[1]] as V3)), o); };

export const PROJ: Record<Exclude<ProjectileKind, 'jet'>, (g: GeoBuilder) => void> = {
  rocket: g => { xcyl(g, 0.06, 0.06, 0.9, -0.3, 0, 0, 8, OL); xcyl(g, 0.06, 0.13, 0.2, 0.25, 0, 0, 8, OL); xcyl(g, 0.13, 0.13, 0.12, 0.41, 0, 0, 8, OCH); ogive(g, 0.13, 0.47, 0.42, OCH, 8); fins(g, -0.62, 0.06, 0.17, 0.2); xcyl(g, 0.045, 0.055, 0.05, -0.77, 0, 0, 8, HOT); },
  atgm: g => { xcyl(g, 0.12, 0.12, 1.1, 0, 0, 0, 10, OL); ogive(g, 0.12, 0.55, 0.36, DARK); xcyl(g, 0.124, 0.124, 0.08, 0.38, 0, 0, 10, OCH); fins(g, -0.4, 0.12, 0.2, 0.26); fins(g, 0.1, 0.12, 0.12, 0.2); xcyl(g, 0.07, 0.1, 0.06, -0.57, 0, 0, 8, HOT); },
  shell: g => { xcyl(g, 0.075, 0.075, 0.4, -0.05, 0, 0, 8, OCH); ogive(g, 0.075, 0.15, 0.4, DARK, 8); xcyl(g, 0.07, 0.07, 0.05, -0.27, 0, 0, 8, { c: 0xffc070, emis: 2.4 }); },
  mortar: g => { loft(g, [[-0.35, 0.05], [-0.1, 0.13], [0.1, 0.15], [0.3, 0.1], [0.42, 0.04]].map(([x, r]) => circle(r, 10).map(p => [x, p[0], p[1]] as V3)), OL); xcyl(g, 0.05, 0.05, 0.3, -0.48, 0, 0, 6, STEEL); fins(g, -0.56, 0.05, 0.1, 0.16, 6, STEEL, 0.1); xcyl(g, 0.152, 0.152, 0.04, 0.1, 0, 0, 10, OCH); },
  howitzer: g => { xcyl(g, 0.15, 0.16, 0.6, -0.2, 0, 0, 10, OL); ogive(g, 0.16, 0.1, 0.65, OL); xcyl(g, 0.166, 0.166, 0.06, -0.36, 0, 0, 10, { c: 0xa8703c, metal: 0.5, rough: 0.35 }); xcyl(g, 0.164, 0.164, 0.05, 0.05, 0, 0, 10, OCH); },
  mlrs: g => { xcyl(g, 0.13, 0.13, 2.0, -0.2, 0, 0, 10, OL); xcyl(g, 0.135, 0.135, 0.5, 1.0, 0, 0, 10, GRY); ogive(g, 0.135, 1.25, 0.55, { c: 0x7a3a26, rough: 0.6 }); xcyl(g, 0.137, 0.137, 0.08, 0.7, 0, 0, 10, OCH); fins(g, -1.0, 0.13, 0.2, 0.3); xcyl(g, 0.08, 0.11, 0.06, -1.22, 0, 0, 8, HOT); },
  grenade: g => { g.ball(0.11, 1, 0, 0, 0, { ...OL, sy: 1.15 }); g.cyl(0.045, 0.05, 0.08, 6, 0, 0.14, 0, STEEL); g.box(0.03, 0.17, 0.05, 0.07, 0.1, 0, { ...STEEL, rz: 0.3 }); },
  smoke: g => { g.cyl(0.085, 0.085, 0.27, 10, 0, 0, 0, GRY); g.cyl(0.088, 0.088, 0.05, 10, 0, 0.05, 0, { c: 0xd8d8d0 }); g.cyl(0.04, 0.05, 0.08, 6, 0, 0.17, 0, STEEL); },
  bomb: g => { loft(g, [[-1.05, 0.12], [-0.7, 0.23], [-0.1, 0.29], [0.4, 0.29], [0.85, 0.19], [1.12, 0.07]].map(([x, r]) => circle(r, 12).map(p => [x, p[0], p[1]] as V3)), OL); xcyl(g, 0.295, 0.295, 0.08, 0.45, 0, 0, 12, OCH); fins(g, -0.92, 0.14, 0.32, 0.42); fins(g, 0.8, 0.18, 0.16, 0.2, 4, GRY); xcyl(g, 0.07, 0.05, 0.16, 1.18, 0, 0, 8, DARK); both(s => g.box(0.12, 0.08, 0.06, 0.1, 0.32, s * 0.06, STEEL)); },
  ballistic: g => { // üç kademeli renk, kızgın burun
    const R = 0.52, S = [[-3.6, 0.5], [-3.3, 0.47], [-2.9, R], [1.6, R], [2.6, 0.42], [3.4, 0.24], [3.95, 0.05]]; loft(g, S.slice(0, 4).map(([x, r]) => circle(r, 14).map(p => [x, p[0], p[1]] as V3)), { c: 0x59614c, rough: 0.6 }); loft(g, S.slice(3, 5).map(([x, r]) => circle(r, 14).map(p => [x, p[0], p[1]] as V3)), { c: 0x3a3836, rough: 0.8 });
    loft(g, S.slice(4, 6).map(([x, r]) => circle(r, 14).map(p => [x, p[0], p[1]] as V3)), { c: 0xc2410e, emis: 0.7 }); loft(g, S.slice(5).map(([x, r]) => circle(r, 14).map(p => [x, p[0], p[1]] as V3)), { c: 0xffa347, emis: 2.2 });
    for (const x of [-1.6, 0.2]) xcyl(g, R + 0.01, R + 0.01, 0.12, x, 0, 0, 14, DARK); xcyl(g, R + 0.012, R + 0.012, 0.35, 0.9, 0, 0, 14, { c: 0xe0523a, rough: 0.6 }); fins(g, -3.0, 0.48, 0.75, 1.1, 4, { c: 0x454c3c, rough: 0.7, metal: 0.1 } as typeof STEEL, 0.6); xcyl(g, 0.3, 0.42, 0.25, -3.7, 0, 0, 12, DARK); },
};

/** ince kanat: plan (x,z) çokgeni; dihedral: z başına yükseliş */
function wing(g: GeoBuilder, p: V2[], y: number, th: number, dih: number, o: object): void {
  const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length; const ring = (k: number, dy: number): V3[] => p.map(q => { const z = cz + (q[1] - cz) * k; return [cx + (q[0] - cx) * k, y + dy + Math.abs(z) * dih, z] as V3; }); loft(g, [ring(0.94, -th / 2), ring(1, 0), ring(0.94, th / 2)], o);
}
export interface JetModel { geo: THREE.BufferGeometry; nozzles: V3[]; tips: V3[]; nozzleR: number }
/** Meridyen jeti: köşeli, elmas kanatlı, yana yatık çift kuyruk, tek geniş egzoz. */
export function jetWest(): JetModel {
  const g = new GeoBuilder(), C = { c: 0x7d8a94, rough: 0.55, metal: 0.1 }, C2 = { c: 0x65717b, rough: 0.55 };
  const R = (x: number, y: number, w: number, h: number, wt: number): V3[] => [[x, y, w], [x, y + h * 0.45, wt], [x, y + h * 0.5, 0], [x, y + h * 0.45, -wt], [x, y, -w], [x, y - h * 0.4, -wt * 0.9], [x, y - h * 0.4, wt * 0.9]];
  loft(g, [R(6.6, 0, 0.04, 0.05, 0.03), R(4.4, 0.05, 0.62, 0.8, 0.34), R(2.2, 0.1, 1.15, 1.25, 0.6), R(-1.0, 0.1, 1.55, 1.3, 0.85), R(-4.3, 0.05, 1.2, 0.95, 0.7), R(-5.2, 0.0, 0.85, 0.6, 0.55)], C);
  both(s => { wing(g, [[2.2, s * 1.0], [-1.7, s * 5.1], [-2.7, s * 5.2], [-2.9, s * 4.6], [-3.6, s * 1.1]], 0.05, 0.22, -0.02, C2); wing(g, [[-3.6, s * 0.8], [-5.2, s * 2.5], [-6.0, s * 2.5], [-5.4, s * 0.7]], 0.0, 0.12, 0, C); g.push(-4.0, 0.45, s * 0.85, 0, s * 0.55).extrude([[0.9, 0], [-0.5, 1.75], [-1.25, 1.7], [-1.0, 0]], 0.1, 0, 0, 0, C2).pop(); g.box(1.5, 0.5, 0.4, 1.5, -0.12, s * 1.15, { ...DARK, rz: 0.1 });
    g.push(-4.35, 0.45 + 1.1, s * (0.85 + 0.72), 0, s * 0.55).extrude([[0.1, -0.05], [-0.35, 0.5], [-0.85, 0.5], [-0.75, -0.05]], 0.125, 0, 0, 0, { c: 0x4fa8e0, rough: 0.6 }).pop(); g.box(0.5, 0.05, 0.9, -1.9, 0.12, s * 3.6, { c: 0x4fa8e0, ry: s * -0.7 }); });
  loft(g, [[4.6, 0.3, 0.1, 0.05], [3.9, 0.36, 0.34, 0.42], [2.9, 0.5, 0.36, 0.45], [1.9, 0.6, 0.2, 0.15]].map(([x, y, w, h]) => [[x, y, w], [x, y + h * 0.7, w * 0.6], [x, y + h, 0], [x, y + h * 0.7, -w * 0.6], [x, y, -w]] as V3[]), { c: 0x3a3a22, rough: 0.12, metal: 0.4 });
  loft(g, [[-5.1, 0.75, 0.3], [-5.7, 0.6, 0.22]].map(([x, w, h]) => [[x, h, w], [x, h, -w], [x, -h, -w], [x, -h, w]] as V3[]), DARK); return { geo: g.build(), nozzles: [[-5.65, 0, 0.28], [-5.65, 0, -0.28]], tips: [[-2.6, -0.05, 5.15], [-2.6, -0.05, -5.15]], nozzleR: 0.34 };
}
/** Voskar jeti: uzun kambur burun, kırık delta + kanard, dik çift kuyruk, aralıklı iki motor. */
export function jetEast(): JetModel {
  const g = new GeoBuilder(), C = { c: 0x5e6b62, rough: 0.6 }, C2 = { c: 0x49554e, rough: 0.6 }, RD = { c: 0xe0523a, rough: 0.6 };
  loftX(g, [{ x: 7.9, y: -0.25, w: 0.06, h: 0.06 }, { x: 6.6, y: -0.15, w: 0.62, h: 0.62 }, { x: 4.6, y: 0.1, w: 0.95, h: 1.15 }, { x: 2.4, y: 0.25, w: 1.15, h: 1.4 }, { x: 0, y: 0.2, w: 1.3, h: 1.15 }, { x: -3.5, y: 0.15, w: 0.9, h: 0.7 }, { x: -6.3, y: 0.1, w: 0.2, h: 0.2 }], 12, C);
  const nz: V3[] = []; both(s => { const h = new GeoBuilder(); loftX(h, [{ x: 2.2, y: -0.3, w: 0.8, h: 0.85, k: 0.2 }, { x: 0, y: -0.15, w: 0.98, h: 0.98, k: 0.5 }, { x: -4.3, y: 0, w: 0.98, h: 0.95, k: 0.9 }, { x: -5.5, y: 0, w: 0.76, h: 0.76 }], 12, C2); g.add(h.build(), 0, 0, s * 0.92); xcyl(g, 0.4, 0.44, 0.7, -5.7, 0, s * 0.92, 12, DARK); g.box(0.05, 0.75, 0.7, 2.22, -0.3, s * 0.92, DARK); nz.push([-6.0, 0, s * 0.92]);
    wing(g, [[4.4, s * 0.5], [1.4, s * 1.5], [-1.6, s * 5.3], [-2.9, s * 5.4], [-3.9, s * 1.2]], 0.12, 0.2, 0, C); wing(g, [[4.7, s * 0.45], [3.5, s * 2.1], [3.0, s * 2.1], [3.3, s * 0.5]], 0.3, 0.1, 0.05, C2); wing(g, [[-4.3, s * 1.3], [-5.9, s * 3.1], [-6.7, s * 3.1], [-6.2, s * 1.2]], 0.0, 0.12, 0, C2);
    g.extrude([[-2.9, 0.4], [-4.6, 2.5], [-5.6, 2.5], [-5.3, 0.3]], 0.12, 0, 0, s * 1.35, C); g.extrude([[-4.25, 2.05], [-4.6, 2.5], [-5.6, 2.5], [-5.53, 2.05]], 0.14, 0, 0, s * 1.35, RD); g.box(0.6, 0.05, 1.0, -1.7, 0.21, s * 3.7, { ...RD, ry: s * -0.65 }); xcyl(g, 0.09, 0.09, 2.6, -2.2, 0.1, s * 5.4, 6, DARK); xcyl(g, 0.13, 0.13, 2.2, -1.4, -0.35, s * 3.0, 8, { c: 0xb8b8b0 }); });
  loft(g, [[5.3, 0.45, 0.1, 0.05], [4.6, 0.55, 0.36, 0.45], [3.5, 0.75, 0.38, 0.45], [2.5, 0.9, 0.2, 0.1]].map(([x, y, w, h]) => [[x, y, w], [x, y + h * 0.7, w * 0.7], [x, y + h, 0], [x, y + h * 0.7, -w * 0.7], [x, y, -w]] as V3[]), { c: 0x18262a, rough: 0.12, metal: 0.4 });
  return { geo: g.build(), nozzles: nz, tips: [[-2.8, 0.12, 5.4], [-2.8, 0.12, -5.4]], nozzleR: 0.4 };
}
