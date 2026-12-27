// Eser → ruh hâli. Renkler sRGB hex; yoğunluklar StageLight.POWER tabanına çarpandır. (özgün)
import type { PieceId } from '../../core/types';
export interface Mood {
  key: number; keyI: number; keyPos: [number, number, number];   // sıcak ana spot
  rim: number; rimI: number; rimPos: [number, number, number];   // arka kontur
  sky: number; ground: number; fill: number;                     // dolgu
  decor: number; decorI: number;                                 // perde ağzını yıkayan spot
  beam: number; beamI: number;                                   // sahne üstü çapraz ışınlar
  back: number; backI: number;                                   // dekordan taşan ters ışık
  fog: number; fogD: number; env: number;
  exposure: number; sat: number; contrast: number; vignette: number; gain: number; shadow: number;
}
const base: Mood = {
  key: 0xffd9a6, keyI: 1, keyPos: [-4.6, 9.6, 6.2], rim: 0x5fb9c4, rimI: 1, rimPos: [5, 6.5, -12],
  sky: 0x5f98a0, ground: 0x6a3f22, fill: 1, decor: 0xffe2bd, decorI: 1, beam: 0xffc98a, beamI: 1, back: 0x9fd8dc, backI: .6,
  fog: 0x0c2a2f, fogD: .012, env: 1, exposure: 1, sat: 1.12, contrast: 1.08, vignette: .34, gain: 0xffffff, shadow: 0x04100f,
};
const M = (o: Partial<Mood>): Mood => ({ ...base, ...o });
export const MENU_MOOD: Mood = M({ keyI: .7, rimI: 1.1, fill: .75, beamI: 1.35, backI: .8, sat: 1.1, contrast: 1.12, vignette: .5 });
export const MOODS: Record<PieceId, Mood> = {
  // gece bahçesi: ay mavisi arkadan, fener sıcağı önden
  mozart: M({ key: 0xffd6a0, rim: 0x86b4e6, rimI: 1.25, rimPos: [6, 8, -12], sky: 0x5c84ad, decor: 0xb9cdf2, decorI: .8, beam: 0xffcf96, back: 0xa9c8f5, backI: .8, fog: 0x0f2438, sat: 1.12, shadow: 0x040c16 }),
  // güneşli meydan: alçak, altın, sert
  carmen: M({ key: 0xffc987, keyI: 1.18, keyPos: [-6.4, 8, 5.4], rim: 0xff9f6b, rimI: .8, rimPos: [6, 5, -12], sky: 0x8fb0a4, ground: 0x8a4a24, fill: 1.15, decor: 0xffe0a8, decorI: 1.5, beam: 0xffb765, beamI: 1.1, back: 0xffc27a, backI: .9, fog: 0x3a2417, fogD: .01, exposure: 1.02, sat: 1.18, gain: 0xfff6ea, shadow: 0x100a06 }),
  // gün doğumu: pembe-altın ters ışık
  nese: M({ key: 0xffdcb0, keyI: 1.08, rim: 0xffb49a, rimI: 1.05, rimPos: [-4, 5, -12], sky: 0x88a9bd, ground: 0x86512f, fill: 1.15, decor: 0xffdcc2, decorI: 1.35, beam: 0xffd29c, beamI: 1.1, back: 0xffc59b, backI: 1.15, fog: 0x36282f, fogD: .012, sat: 1.12, gain: 0xfff8ee, shadow: 0x0c0a10 }),
  // mağara: kor ışığı, yeşilimsi soğuk kontur
  grieg: M({ key: 0xffb878, keyI: .84, keyPos: [-5.6, 7.6, 5.6], rim: 0x54d6a8, rimI: 1.25, rimPos: [-6, 6, -12], sky: 0x35706c, ground: 0x7a3a1c, fill: .85, decor: 0x8fe0c0, decorI: .8, beam: 0x7ee0bb, beamI: .9, back: 0x6fe3b8, backI: .8, fog: 0x08261f, fogD: .02, sat: 1.14, contrast: 1.14, vignette: .42, shadow: 0x03100c }),
  // yağmur ve sis: soluk gümüş, fener alayı sıcağı
  yedi: M({ key: 0xffdcb8, keyI: .84, rim: 0x86a9c2, rimI: 1.35, sky: 0x64828f, ground: 0x4d3b34, fill: 1, decor: 0xb7cbd6, decorI: .85, beam: 0xaac6d4, beamI: 1.1, back: 0xb3cfdd, backI: .85, fog: 0x1b2c35, fogD: .026, sat: .96, contrast: 1.06, vignette: .4, gain: 0xf6faff, shadow: 0x060c12 }),
  // bozkır gecesi, ocak kızılı
  dvorak: M({ key: 0xffcd92, keyI: 1.05, rim: 0x5a9ad0, rimI: 1.2, sky: 0x4f7f9c, ground: 0x7d4020, decor: 0xffc99a, decorI: 1, beam: 0xffb978, back: 0xff9e62, backI: .75, fog: 0x13232f, sat: 1.15, contrast: 1.1, shadow: 0x050c14 }),
  // fırtına: soğuk ışık, çelik kontur
  bes: M({ key: 0xffdfb6, keyI: .98, keyPos: [-6.4, 9, 4.6], rim: 0x6ea8dc, rimI: 1.6, rimPos: [-7, 7, -11], sky: 0x496f86, ground: 0x46332c, fill: .82, decor: 0x9fc3dc, decorI: .9, beam: 0x93c1de, beamI: .95, back: 0x8fc0e6, backI: .85, fog: 0x0e2029, fogD: .018, sat: 1.06, contrast: 1.16, vignette: .42, gain: 0xfbfcff, shadow: 0x030a10 }),
};
