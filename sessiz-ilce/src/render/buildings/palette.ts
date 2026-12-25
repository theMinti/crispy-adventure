// Yüzey kimlikleri, bina türüne göre dış görünüş, oda türüne göre iç kaplama.
import type { Building, BldType, Room, RoomType } from '../../core/types';
import { hash } from '../../core/math';

/** Gölgelendiricideki yüzey desenleri (glsl.ts → bSurface). */
export const S = { plaster: 1, brick: 2, stone: 3, wood: 4, sheet: 5, panel: 6, paint: 10, paper: 11, tile: 12, raw: 13, kiremit: 20, flat: 21, rsheet: 22, trim: 30, metal: 31, pane: 33, sign: 34, cloth: 35, bars: 40, mesh: 41, hedge: 42 } as const;

export const SHOPS = new Set<BldType>(['bakkal', 'market', 'pharmacy', 'gunshop', 'hardware', 'cafe', 'bakery', 'restaurant', 'clothing']);
export const INDUSTRIAL = new Set<BldType>(['garage', 'warehouse', 'barn', 'shed', 'firestation']);

/** Yükseklikler (m): duvar parçaları, kapı/pencere örnekleri ve cam aynı sayıları kullanır. */
export const T = 0.09 /*yarı kalınlık*/, SILL = 0.9, HEAD = 2.1, VSILL = 0.42, VHEAD = 2.32, DOORH = 2.1, GARH = 2.45;

export interface Look { surf: number; col: number; lower: number /*alt kuşak rengi, 0 yok*/; plinth: number; wear: number; trim: number; roof: number; roofCol: number; door: number; win: number; seed: number }

const PLASTER = [0xb5a88e, 0x9c8f7a, 0x8b9a92, 0xa7785e, 0xb9ae9c, 0xa39a7e, 0x9aa09a, 0xb08f6c, 0x94867c, 0xa8a08e, 0xbda98a, 0x86929a];
const TILE = [0x7d4531, 0x854c35, 0x6f3e2e, 0x8a5a42, 0x75503f];
const DOORS = [0x5e4630, 0x4a3a2c, 0x50605a, 0x6b3a2c, 0x3f4c55, 0x6a5a3e];
const WIN = [0xb8b2a4, 0x8d877a, 0x6a5a48, 0xa7a294, 0x5b6460];
const at = <X>(a: readonly X[], h: number): X => a[Math.min(a.length - 1, Math.floor(h * a.length))];

export function bldLook(b: Building): Look {
  const h = (k: number) => hash(b.style, k, 17); const t = b.type;
  const l: Look = { surf: S.plaster, col: at(PLASTER, h(1)), lower: 0, plinth: 0x6d675c, wear: .25 + h(2) * .55, trim: 0x9a9484, roof: S.kiremit, roofCol: at(TILE, h(3)), door: at(DOORS, h(4)), win: at(WIN, h(5)), seed: Math.floor(h(6) * 255) };
  const r = h(7);
  if (t === 'house') { if (r < .1) { l.surf = S.brick; l.col = 0x7c4a38; } else if (r < .22) { l.surf = S.stone; l.col = 0x857b6a; } else if (r < .36) { l.surf = S.wood; l.col = 0x6b5440; l.wear = .5; } else if (r < .55) l.lower = at([0x6d5a4a, 0x5d6660, 0x7a5648], h(8)); }
  else if (t === 'apartment') { if (r < .6) l.lower = at([0x6a6258, 0x7a4f40, 0x55605f], h(8)); }
  else if (t === 'barn') { if (r < .5) { l.surf = S.wood; l.col = 0x5b4633; } else { l.surf = r < .75 ? S.stone : S.brick; l.col = r < .75 ? 0x7c705c : 0x7a4a38; } l.wear = .75; l.door = 0x4d3b2a; }
  else if (t === 'shed') { l.surf = r < .5 ? S.wood : S.sheet; l.col = r < .5 ? 0x5e4a38 : 0x6d7570; l.wear = .8; }
  else if (t === 'warehouse' || t === 'garage') { if (r < .55) { l.surf = S.sheet; l.col = at([0x6f7c80, 0x7d7a6a, 0x5f7268, 0x80685a], h(8)); } else { l.surf = r < .8 ? S.brick : S.panel; l.col = r < .8 ? 0x7b4c3b : 0x8a867a; } l.wear = .6; l.door = 0x4f5a5c; }
  else if (t === 'firestation') { l.surf = S.plaster; l.col = 0xb3aa98; l.lower = 0x7c3228; l.door = 0x7c3228; }
  else if (t === 'gendarmerie') { l.col = 0xa9a287; l.lower = 0x59614a; l.door = 0x4a5341; l.wear = .3; }
  else if (t === 'school') { l.col = 0xb9a878; l.lower = 0x7b5142; l.wear = .4; }
  else if (t === 'townhall') { l.surf = S.stone; l.col = 0x9a9079; l.wear = .3; l.door = 0x4b3524; }
  else if (t === 'gas') { l.surf = S.panel; l.col = 0xa9aaa4; l.lower = 0x4d6a7c; l.wear = .35; }
  else if (t === 'clinic') { l.col = 0xb4b5a8; l.lower = 0x6f8a86; }
  if (b.roof === 'metal') { l.roof = S.rsheet; l.roofCol = at([0x6d7472, 0x7a5a4a, 0x5c6a66, 0x80796a], h(9)); } else if (b.roof === 'flat') { l.roof = S.flat; l.roofCol = 0x55524c; } else if ((t === 'barn' || t === 'shed') && h(10) < .5) { l.roof = S.rsheet; l.roofCol = 0x74573f; }
  return l;
}

export interface Finish { surf: number; col: number; col2: number; v: number /*0..1 desen seçimi*/; wear: number; seed: number }
const F = (surf: number, cols: number[], col2s: number[], wear: number) => ({ surf, cols, col2s, wear });
const LIVING = F(S.paper, [0xa3957a, 0x93907c, 0xa08070, 0x808c84], [0x7d6b50, 0x6f7060, 0x7c5a4c, 0x5f6f68], .35), CLASS = F(S.paint, [0xb5ae94, 0xaeb0a2, 0xb4a98c], [0x6f7d68, 0x6a7a80, 0x8a6a50], .4), RAW = F(S.raw, [0x8a867c, 0x7f7a6e], [0x6f6a60], .6);
const FIN: Record<RoomType, ReturnType<typeof F>> = {
  living: LIVING, dining: LIVING, bed: F(S.paper, [0x9a92a0, 0xa89a80, 0x8a9a94, 0xa88a7c], [0x766e7c, 0x86765c, 0x6a7a74, 0x86685a], .3), kitchen: F(S.tile, [0xb7ad92, 0xa9ae9c, 0xb8a288], [0xa7aca4, 0x9aa8a4, 0xb0a688], .4), bath: F(S.tile, [0xa9b0ac, 0xb0ab9c], [0x86a0a0, 0x9aa6a8, 0xa89a94], .5),
  hall: F(S.paint, [0xaca288, 0xa8a698], [0x776a54, 0x66706a], .4), shop: F(S.paint, [0xb6af9c, 0xaaafa2, 0xb3a68c], [0x7d8078, 0x8a7560, 0x6c7f80], .35), storage: RAW, office: F(S.paint, [0xb3ac98, 0xa6aaa2], [0x7a7462, 0x687078], .25), class: CLASS, ward: F(S.tile, [0xb4b8ae, 0xb0b4b0], [0xa8b4ae, 0x9ab0a8], .35), cell: F(S.paint, [0x9a9a90], [0x5f665e], .7), armory: F(S.paint, [0x94947f], [0x565e48], .4), workshop: F(S.raw, [0x827d72], [0x605a50], .7), barn: F(S.raw, [0x77695a], [0x5c5044], .8), garage: RAW,
};
export function roomFinish(r: Room | null | undefined): Finish {
  const f = FIN[r?.type as RoomType] ?? CLASS, id = r?.id ?? 0; return { surf: f.surf, col: at(f.cols, hash(id, 3)), col2: at(f.col2s, hash(id, 5)), v: hash(id, 7), wear: f.wear * (.7 + .6 * hash(id, 9)), seed: Math.floor(hash(id, 11) * 255) };
}
