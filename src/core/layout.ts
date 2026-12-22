import type { BuildingType, FortType, StructureType } from './types';

export const TRENCH_DEPTH = 1.45;   // dig=1 iken metre
export const TUNNEL_Y = -5.2;       // tünel zemini, yüzeye göre (yerel zemin yüksekliği + bu)
export const TUNNEL_H = 2.3;        // tünel tavan yüksekliği
export const FLOOR_H = 3.0;         // bina kat yüksekliği
export const WALL_T = 0.3;

export interface Slot { x: number; y: number; z: number; yaw: number; kind: 'window' | 'roof' | 'door' | 'pit' } // yerel koordinat (yapı merkezi, zemin=0, yaw=0)
export interface Footprint { w: number; d: number; h: number; floors: number; flatRoof: boolean; slots: Slot[] }

/** Pencere merkezleri: duvar boyunca eşit aralık. Bina modeli ve sim AYNI fonksiyonu kullanır. */
export function windowsAlong(len: number): number[] {
  const n = Math.max(1, Math.floor((len - 1.2) / 2.6));
  const step = len / n; const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(-len / 2 + step * (i + 0.5));
  return out;
}
/** Kapı: her zaman +Z duvarının (ön cephe) ortadaki penceresinin yerinde, zemin katta. warehouse/barn'da geniş kapı. */
export function doorIndex(w: number): number { return Math.floor(windowsAlong(w).length / 2); }

function building(w: number, d: number, floors: number, flatRoof: boolean, extraH = 0): Footprint {
  const slots: Slot[] = []; const inset = 0.55;
  for (let f = 0; f < floors; f++) {
    const y = f * FLOOR_H + 0.1;
    windowsAlong(w).forEach((x, i) => {
      slots.push({ x, y, z: d / 2 - inset, yaw: Math.PI / 2, kind: f === 0 && i === doorIndex(w) ? 'door' : 'window' });
      slots.push({ x, y, z: -d / 2 + inset, yaw: -Math.PI / 2, kind: 'window' });
    });
    windowsAlong(d).forEach(z => {
      slots.push({ x: w / 2 - inset, y, z, yaw: 0, kind: 'window' });
      slots.push({ x: -w / 2 + inset, y, z, yaw: Math.PI, kind: 'window' });
    });
  }
  const h = floors * FLOOR_H + extraH;
  if (flatRoof) {
    const ry = floors * FLOOR_H + 0.15, ix = w / 2 - 0.9, iz = d / 2 - 0.9;
    for (const [sx, sz, yaw] of [[1, 1, Math.PI / 4], [-1, 1, Math.PI * 3 / 4], [-1, -1, -Math.PI * 3 / 4], [1, -1, -Math.PI / 4]] as const)
      slots.push({ x: sx * ix, y: ry, z: sz * iz, yaw, kind: 'roof' });
  }
  return { w, d, h, floors, flatRoof, slots };
}
const pit = (x: number, z: number, yaw = 0, y = 0): Slot => ({ x, y, z, yaw, kind: 'pit' });
const fort = (w: number, d: number, h: number, slots: Slot[] = []): Footprint => ({ w, d, h, floors: 0, flatRoof: true, slots });

/** Tüm yapıların taban ölçüsü + mevzileri. Fortlarda "ön" yön +X'tir (yaw=0). */
export const FOOTPRINT: Record<StructureType, Footprint> = {
  house_a: building(8, 7, 1, false, 2.2),
  house_b: building(9, 8, 2, false, 2.4),
  barn: building(12, 9, 1, false, 3.4),
  apartment: building(20, 11, 5, true, 0.9),
  office: building(14, 12, 4, true, 0.9),
  warehouse: building(20, 13, 2, true, 0.8),
  shop: building(10, 8, 2, true, 0.9),
  compound: building(9, 9, 1, true, 0.8),
  hq: fort(12, 10, 4),
  sandbag: fort(0.9, 3.4, 1.05),
  wire: fort(1.4, 5, 0.95),
  mine: fort(0.6, 0.6, 0.1),
  mgnest: fort(3.4, 3.4, 1.1, [pit(0.45, 0), pit(-0.55, 0.75), pit(-0.55, -0.75)]),
  bunker: fort(5.4, 5, 2.1, [pit(1.6, 0, 0, -0.5), pit(1.6, -1.3, 0, -0.5), pit(1.6, 1.3, 0, -0.5), pit(0, 1.7, Math.PI / 2, -0.5), pit(0, -1.7, -Math.PI / 2, -0.5)]),
  dronehub: fort(4.4, 4, 2.6),
  jammer: fort(2, 2, 5.5),
  ammo: fort(3, 2.4, 1.5),
  tunnel: fort(2.6, 2.6, 0.9),
  ied: fort(0.6, 0.6, 0.12),
  hedgehog: fort(1.5, 1.5, 1.25),
  cache: fort(3, 3, 1.7),
};
export const BUILDINGS: BuildingType[] = ['house_a', 'house_b', 'barn', 'apartment', 'office', 'warehouse', 'shop', 'compound'];
export const FORTS: FortType[] = ['hq', 'sandbag', 'wire', 'mine', 'mgnest', 'bunker', 'dronehub', 'jammer', 'ammo', 'tunnel', 'ied', 'hedgehog', 'cache'];

/** Yerel (yapı) noktasını dünyaya çevir. yaw sözleşmesi: dir=(cos,sin). */
export function toWorld(sx: number, sz: number, yaw: number, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: sx + lx * c - lz * s, z: sz + lx * s + lz * c };
}
export function toLocal(sx: number, sz: number, yaw: number, x: number, z: number): { x: number; z: number } {
  const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - sx, dz = z - sz;
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
}
