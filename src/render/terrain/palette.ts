// Biyom paletleri: katman başına [koyu, açık, ikincil] (sRGB). Sıra bake.ts'deki L ile aynı.
import * as THREE from 'three';
import type { Biome } from '../../core/types';
type T3 = [number, number, number];
const BASE: T3[] = [
  [0x3b3d1f, 0x8f8a52, 0xb8a468],  // ot
  [0x4d3b27, 0x997f5a, 0x8d8069],  // toprak
  [0x33281b, 0x6d583f, 0x3d3021],  // çamur
  [0x35332f, 0x76716a, 0x1f1c19],  // asfalt
  [0x6f6c64, 0xa5a196, 0x55504a],  // beton
  [0x8c7550, 0xc4aa7c, 0x6d5a40],  // kum
  [0x4f463a, 0x8f8472, 0xa39987],  // çakıl
  [0x43321f, 0x80664a, 0xb39c63],  // tarla
  [0x57504a, 0xa39c90, 0x8a4b34],  // moloz
  [0x3f2d1c, 0x8a6b4b, 0x7f715d],  // siper duvarı
  [0x4a3a29, 0x8f7655, 0x1c150e],  // tahta
  [0xc3ccd8, 0xf2f4f8, 0xffffff],  // kar
];
const OVER: Partial<Record<Biome, Partial<Record<number, T3>>>> = {
  forest: { 0: [0x28301a, 0x66713a, 0x8f8250], 1: [0x3a2c1d, 0x7c6547, 0x776c5a], 2: [0x291f15, 0x5b4933, 0x32271a], 7: [0x382a1b, 0x70583e, 0x8f8a4e] },
  desert: { 0: [0x6b5a35, 0xa89560, 0xc4ad78], 1: [0x7a5e3f, 0xb8976a, 0xb09b7a], 2: [0x5a4329, 0x927350, 0x5e4a30], 3: [0x4b453c, 0x8c8272, 0x2f2a23], 4: [0x857a66, 0xb8ab90, 0x6a5d4a], 5: [0xa07c4e, 0xd8b887, 0x8a6c48], 7: [0x6d5335, 0xa88860, 0xc4a96a], 9: [0x6b4e30, 0xb08c60, 0xa58c68], 6: [0x7a6a53, 0xb3a184, 0xcbbd9f] },
  urban: { 0: [0x34351f, 0x757349, 0x978a5c], 1: [0x443930, 0x857665, 0x827a6e], 2: [0x2f2822, 0x62564a, 0x393029] },
  winter: { 0: [0x46422c, 0x8c825a, 0xb3a677], 1: [0x40352a, 0x7e6d5a, 0x80786c], 2: [0x2e2620, 0x5c4f43, 0x382f27], 5: [0x7d705c, 0xaea08a, 0x655a4a] },
};
export function palette(b: Biome): THREE.Color[] {
  const o = OVER[b] ?? {}; return BASE.flatMap((t, i) => (o[i] ?? t).map(h => new THREE.Color(h)));
}
/** Biyom ağırlıkları: x: ot gürlüğü, y: çıplak yama eğilimi, z: kum/toz dalgacığı, w: kuru sap oranı */
export const BIOME_VEC: Record<Biome, [number, number, number, number]> = {
  steppe: [0.8, 0.0, 0.2, 0.55], forest: [1.0, -0.06, 0.0, 0.2], desert: [0.35, 0.16, 1.0, 0.9], urban: [0.65, 0.06, 0.1, 0.45], winter: [0.55, 0.04, 0.0, 0.8],
};
