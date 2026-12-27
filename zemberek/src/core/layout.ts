// Sahne ölçüleri ve yerleşim. SÖZLEŞME. Metre. Şef orijinde, orkestraya (-Z) bakar; seyirci +Z'de; sol = -X. Sahne zemini y=0.
import type { SectionId, ZoneId } from './types';

export const EYE = { x: 0, y: 1.95, z: 0.1 };            // kürsü üstü şefin gözü
export const LOOK = { x: 0, y: 1.3, z: -6 };              // oyun bakışı
export const FOV = 60;
export const PODIUM = { h: 0.3, w: 1.3, d: 1.2 };         // orijin merkezli
export const STAGE = { halfW: 11, front: 2.4, back: -13, hallFloor: -1.1, hallBack: 27, hallHalfW: 14, ceiling: 15 };  // sahne z: back..front ; salon z: front..hallBack
/** Oyuncak tiyatro perde ağzı (dekor modülü bunun içinde ve arkasında yaşar) */
export const PROSCENIUM = { z: -12.6, w: 19, h: 8.6, y0: 0.9, depth: 6 };   // ağız x:-w/2..w/2, y:y0..y0+h ; dekor katmanları z: PROSCENIUM.z-depth .. PROSCENIUM.z

// ---- Oyun düzlemi: ellerin/işaretlerin durduğu, dünyada sabit düzlem. Birim: y -1..1 ekrana rahat sığar, x -1.6..1.6 ----
export const PLAY = { cx: 0, cy: 1.80, cz: -1.5, s: 0.62 };
export function playToWorld(x: number, y: number, out: { x: number; y: number; z: number }, z = 0): void { out.x = PLAY.cx + x * PLAY.s; out.y = PLAY.cy + y * PLAY.s; out.z = PLAY.cz + z; }
export function worldToPlay(wx: number, wy: number): [number, number] { return [(wx - PLAY.cx) / PLAY.s, (wy - PLAY.cy) / PLAY.s]; }

/** Giriş bölgeleri: oyun düzlemindeki işaret yeri, tuş, renk, bölümler. */
export const ZONES: Record<ZoneId, { x: number; y: number; key: string; color: number; name: string; sections: SectionId[] }> = {
  tiz:   { x: -1.3, y: 0.18, key: 'A', color: 0xff6f59, name: 'Kemanlar',            sections: ['vln1', 'vln2', 'harp'] },
  tahta: { x: -0.5, y: 0.66, key: 'S', color: 0x63d6b5, name: 'Tahta üflemeliler',   sections: ['fl', 'ob', 'cl', 'bn'] },
  bakir: { x: 0.5,  y: 0.70, key: 'D', color: 0xffc94d, name: 'Bakır ve vurmalılar', sections: ['hn', 'tp', 'tb', 'tu', 'timp', 'perc'] },
  pes:   { x: 1.3,  y: 0.18, key: 'F', color: 0xb692ff, name: 'Viyola, çello, bas',  sections: ['vla', 'vc', 'cb'] },
};
export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];
export const ZONE_OF = Object.fromEntries(ZONE_IDS.flatMap(z => ZONES[z].sections.map(s => [s, z]))) as Record<SectionId, ZoneId>;

/** Şef vuruş kalıpları: vuruşun (ictus) oyun düzlemindeki yeri ve bagetin oraya VARIŞ yönü. [x, y, dx, dy] */
export const PATTERNS: Record<number, [number, number, number, number][]> = {
  1: [[0.1, -0.42, 0, -1]],
  2: [[0.1, -0.45, 0, -1], [0.32, 0.18, 0.35, 0.94]],
  3: [[0.05, -0.45, 0, -1], [0.62, -0.2, 0.97, 0.22], [0.12, 0.24, -0.45, 0.89]],
  4: [[0.05, -0.45, 0, -1], [-0.5, -0.2, -0.97, 0.22], [0.6, -0.2, 0.99, 0.05], [0.1, 0.26, -0.5, 0.87]],
};
/** Kalıp boyunca ideal baget yolu; u = vuruş cinsinden faz (0..of). Vuruş noktasından tam zamanında geçer, arada sekerek yükselir. */
export function batonPath(of: number, u: number): [number, number] {
  const P = PATTERNS[of] ?? PATTERNS[1]; const n = P.length; u = ((u % n) + n) % n; const i = Math.floor(u), f = u - i; const a = P[i], b = P[(i + 1) % n];
  const k = n === 1 ? 0.62 : 0.42; const t = f * f * (3 - 2 * f) * 0.35 + f * 0.65;
  // Hermite: a'dan sekme (geliş yönünün yansıması), b'ye varış yönü
  const m0x = n === 1 ? 0.5 : -a[2] * 0.5 + (b[0] - a[0]) * 0.6, m0y = 1.5 * k + (n === 1 ? 1.4 : 0), m1x = b[2] * 1.2, m1y = b[3] * 1.5;
  const t2 = t * t, t3 = t2 * t; const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  return [h00 * a[0] + h10 * m0x + h01 * b[0] + h11 * m1x, h00 * a[1] + h10 * m0y + h01 * b[1] + h11 * m1y];
}

// ---- Müzisyen yerleşimi ----
export interface Seat { section: SectionId; i: number; x: number; y: number; z: number; /** three rotation.y: yerel +Z şefe bakar */ ry: number; standing: boolean; }
const D = Math.PI / 180;
/** [bölüm, yarıçap, açı0, açı1 (sola -), adet, yükselti] */
const ROWS: [SectionId, number, number, number, number, number][] = [
  ['vln1', 3.0, -63, -42, 2, 0], ['vln1', 4.1, -62, -42, 2, 0], ['vln1', 5.2, -64, -41, 3, 0], ['vln1', 6.3, -63, -42, 3, 0],
  ['vln2', 3.1, -29, -9, 2, 0], ['vln2', 4.2, -31, -10, 2, 0], ['vln2', 5.3, -32, -9, 3, 0],
  ['vla', 3.1, 9, 29, 2, 0], ['vla', 4.2, 10, 31, 2, 0], ['vla', 5.3, 11, 31, 2, 0],
  ['vc', 3.0, 42, 65, 2, 0], ['vc', 4.2, 42, 62, 2, 0], ['vc', 5.4, 41, 60, 2, 0],
  ['cb', 6.7, 39, 60, 3, 0.15], ['cb', 7.9, 48, 48, 1, 0.15],
  ['fl', 6.6, -20, -9, 2, 0.3], ['ob', 6.6, 6, 17, 2, 0.3], ['cl', 7.8, -20, -9, 2, 0.5], ['bn', 7.8, 6, 17, 2, 0.5],
  ['hn', 9.1, -37, -19, 4, 0.75], ['tp', 9.1, -9, -1, 2, 0.75], ['tb', 9.1, 9, 23, 3, 0.75], ['tu', 9.1, 31, 31, 1, 0.75],
  ['timp', 10.8, 5, 5, 1, 1.0], ['perc', 10.8, -20, -8, 2, 1.0], ['harp', 7.9, -49, -49, 1, 0.15],
];
export const SEATS: Seat[] = (() => {
  const out: Seat[] = [], cnt: Partial<Record<SectionId, number>> = {};
  for (const [section, r, a0, a1, n, y] of ROWS) for (let k = 0; k < n; k++) {
    const a = (n === 1 ? a0 : a0 + (a1 - a0) * k / (n - 1)) * D; const i = cnt[section] = (cnt[section] ?? -1) + 1; const x = Math.sin(a) * r, z = -Math.cos(a) * r;
    out.push({ section, i, x, y, z, ry: Math.atan2(-x, -z), standing: section === 'cb' || section === 'timp' || section === 'perc' });
  }
  return out;
})();
/** Yükselti basamakları (salon modülü çizer): [iç yarıçap, dış yarıçap, açı0, açı1, y] */
export const RISERS: [number, number, number, number, number][] = [[6.0, 7.2, -27, 25, 0.3], [7.2, 8.4, -27, 25, 0.5], [8.4, 10.0, -43, 37, 0.75], [10.0, 11.8, -30, 22, 1.0], [6.0, 8.6, 34, 66, 0.15], [7.2, 8.7, -58, -44, 0.15]];

// ---- Figür (kurmalı ahşap müzisyen) bedeni. Müzisyen yereli: orijin = leğen kemiğinin zemindeki izdüşümü, +Z şefe (ileri), +X figürün SOLU, +Y yukarı ----
export const BODY = {
  sit:   { hipY: 0.48, chestY: 0.86, shoulderY: 1.02, neckY: 1.10, headY: 1.24, kneeZ: 0.42 },
  stand: { hipY: 0.88, chestY: 1.26, shoulderY: 1.42, neckY: 1.50, headY: 1.64, kneeZ: 0.05 },
  shoulderX: 0.185, upperArm: 0.29, foreArm: 0.27, headR: 0.115,
};
