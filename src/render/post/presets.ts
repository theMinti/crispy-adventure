// Işık / renk / hava ön ayarları. Üç küçük tablo birleşir: ZAMAN (temel) × HAVA (çarpan) × BİYOM (nüans).
// Atmosphere (dünya ışığı) ve Pipeline (renk derecelendirme) aynı sonucu okur → resolveLook().
import * as THREE from 'three';
import type { Biome, MapData, TimeOfDay, Weather } from '../../core/types';

export interface Look {
  // --- dünya ışığı ---
  sunAz: number; sunEl: number;            // derece; az: güneşin durduğu yön, 180 = -X, 90 = +Z
  sun: THREE.Color; sunI: number;          // DirectionalLight (three birimi; tezgâh referansı 3.2)
  sky: THREE.Color; ground: THREE.Color; skyI: number;   // HemisphereLight (referans 1.7)
  fill: THREE.Color; fillI: number;        // güneşin karşısından gölgesiz dolgu
  envI: number;                            // scene.environmentIntensity
  shadowI: number; shadowR: number;        // gölge koyuluğu, yumuşaklık (texel)
  haze: THREE.Color; hazeT: number; hazeH: number;       // odaktaki optik kalınlık, yükseklik düşüşü
  cloudCover: number; cloudI: number; cloudSpeed: number;
  windX: number; windZ: number; windS: number;
  wet: number; snow: number; dust: number;
  // --- havada asılı/yağan şeyler (yoğunluk 0..1) ---
  rain: number; flakes: number; motes: number; ash: number; sheets: number;
  mote: THREE.Color; sheet: THREE.Color; sheetA: number;
  // --- masa / boşluk ---
  table: THREE.Color; void: THREE.Color;
  // --- derecelendirme ---
  exposure: number; wb: THREE.Color;       // beyaz dengesi kazancı (doğrusal)
  slope: THREE.Color; offset: number; power: number; sat: number;   // AgX içi ASC-CDL "look"
  shadowTint: THREE.Color; highTint: THREE.Color; split: number;    // gölge/ışık renk ayrımı
  black: number; white: number;            // son siyah/beyaz noktası
  night: number;                           // Purkinje: karanlıkta maviye kayma
  vignette: number; bloom: number; bloomThr: number; ao: number; aoColor: THREE.Color; grain: number;
}

const C = (h: string) => new THREE.Color(h);
const V = (r: number, g: number, b: number) => new THREE.Color(r, g, b); // doğrusal katsayı

const TIME: Record<TimeOfDay, () => Look> = {
  // Sabah: alçak, soluk altın-pembe güneş; soğuk uzun gölgeler, yerde ince pus.
  morning: () => ({
    sunAz: 146, sunEl: 25, sun: C('#ffd3a0'), sunI: 5.8, sky: C('#a9c3e6'), ground: C('#6b5a48'), skyI: 1.15, fill: C('#8fb0e8'), fillI: 0.42, envI: 0.34,
    shadowI: 1, shadowR: 1.7, haze: C('#c9c6c8'), hazeT: 0.05, hazeH: 0.09, cloudCover: 0.38, cloudI: 0.42, cloudSpeed: 0.010, windX: 0.8, windZ: 0.6, windS: 0.35,
    wet: 0.12, snow: 0, dust: 0, rain: 0, flakes: 0, motes: 0.55, ash: 0.25, sheets: 0.5, mote: C('#ffe2b4'), sheet: C('#d5d8e0'), sheetA: 0.22,
    table: C('#3b4049'), void: C('#0d1015'), exposure: 1.5, wb: V(1.01, 1.0, 0.99), slope: V(1.03, 1.0, 0.97), offset: 0, power: 1.34, sat: 1.20,
    shadowTint: V(-0.020, 0.000, 0.038), highTint: V(0.030, 0.010, -0.026), split: 1, black: 0.022, white: 0.875, night: 0, vignette: 0.34, bloom: 0.55, bloomThr: 1.5, ao: 2.7, aoColor: C('#0a0d16'), grain: 0.013,
  }),
  // Öğle: dik, sert ve temiz. Kontrast gölgeden gelir.
  noon: () => ({
    sunAz: 142, sunEl: 54, sun: C('#fff0d8'), sunI: 4.9, sky: C('#a4c4ee'), ground: C('#7d6b50'), skyI: 1.10, fill: C('#a5c0ec'), fillI: 0.36, envI: 0.34,
    shadowI: 1, shadowR: 1.5, haze: C('#c4cfd8'), hazeT: 0.03, hazeH: 0.06, cloudCover: 0.42, cloudI: 0.46, cloudSpeed: 0.012, windX: 0.8, windZ: 0.6, windS: 0.4,
    wet: 0, snow: 0, dust: 0.12, rain: 0, flakes: 0, motes: 0.28, ash: 0.22, sheets: 0.12, mote: C('#fff3dc'), sheet: C('#dcd6c8'), sheetA: 0.12,
    table: C('#3f4248'), void: C('#0e1014'), exposure: 1.2, wb: V(1.01, 1.0, 0.99), slope: V(1.02, 1.0, 0.98), offset: 0, power: 1.36, sat: 1.20,
    shadowTint: V(-0.016, 0.002, 0.030), highTint: V(0.018, 0.010, -0.016), split: 1, black: 0.022, white: 0.875, night: 0, vignette: 0.30, bloom: 0.45, bloomThr: 1.6, ao: 2.6, aoColor: C('#0b0d14'), grain: 0.011,
  }),
  // Akşam: oyunun kartvizit ışığı. Kor turuncusu güneş, lacivert gölge.
  dusk: () => ({
    sunAz: 154, sunEl: 21, sun: C('#ffca90'), sunI: 7.8, sky: C('#86a0d8'), ground: C('#5a4a42'), skyI: 1.34, fill: C('#7391e0'), fillI: 0.78, envI: 0.36,
    shadowI: 1, shadowR: 1.8, haze: C('#c08a66'), hazeT: 0.05, hazeH: 0.07, cloudCover: 0.40, cloudI: 0.45, cloudSpeed: 0.009, windX: 0.8, windZ: 0.6, windS: 0.4,
    wet: 0, snow: 0, dust: 0.1, rain: 0, flakes: 0, motes: 1, ash: 0.4, sheets: 0.28, mote: C('#ffb469'), sheet: C('#d89a6c'), sheetA: 0.16,
    table: C('#3a353e'), void: C('#0d0c12'), exposure: 1.86, wb: V(1.0, 1.0, 1.0), slope: V(1.03, 1.015, 0.96), offset: 0, power: 1.38, sat: 1.06,
    shadowTint: V(-0.030, -0.002, 0.056), highTint: V(0.040, 0.012, -0.034), split: 1, black: 0.020, white: 0.865, night: 0, vignette: 0.40, bloom: 0.62, bloomThr: 1.5, ao: 2.8, aoColor: C('#0b0a18'), grain: 0.014,
  }),
  // Gece: dolunay. Mavi ama okunur; sıcak ışıklar (ateş, pencere) parlar.
  night: () => ({
    sunAz: 160, sunEl: 40, sun: C('#b4caf6'), sunI: 2.3, sky: C('#6c86ba'), ground: C('#2f3440'), skyI: 0.80, fill: C('#4f6fb8'), fillI: 0.32, envI: 0.30,
    shadowI: 0.94, shadowR: 2.0, haze: C('#3a4a68'), hazeT: 0.045, hazeH: 0.08, cloudCover: 0.42, cloudI: 0.42, cloudSpeed: 0.008, windX: 0.8, windZ: 0.6, windS: 0.35,
    wet: 0.15, snow: 0, dust: 0, rain: 0, flakes: 0, motes: 0.15, ash: 0.35, sheets: 0.3, mote: C('#9fb8e8'), sheet: C('#5c7098'), sheetA: 0.20,
    table: C('#222a3a'), void: C('#070a10'), exposure: 2.0, wb: V(0.97, 1.0, 1.05), slope: V(0.99, 1.0, 1.03), offset: 0, power: 1.30, sat: 1.02,
    shadowTint: V(-0.020, -0.002, 0.044), highTint: V(0.012, 0.006, -0.006), split: 1, black: 0.018, white: 0.88, night: 0.42, vignette: 0.42, bloom: 0.85, bloomThr: 1.15, ao: 2.4, aoColor: C('#04060e'), grain: 0.020,
  }),
};

interface WeatherMod {
  sunMul: number; sunTint?: [string, number]; skyMul: number; skyTint?: [string, number]; fillMul?: number; envMul?: number;
  shadowI: number; shadowR: number; hazeAdd: number; hazeMul: number; hazeTint?: [string, number];
  cover?: number; cloudI?: number; windS?: number; expo: number; sat: number; power: number; split: number; bloom?: number; set: Partial<Look>;
  wb?: [number, number, number];
}
const WEATHER: Record<Weather, WeatherMod> = {
  clear: { sunMul: 1, skyMul: 1, shadowI: 1, shadowR: 1, hazeAdd: 0, hazeMul: 1, expo: 1, sat: 1, power: 1, split: 1, set: {} },
  // Kapalı: yumuşak gölge, çelik mavisi, ama siyahlar dolu.
  overcast: { sunMul: 0.40, sunTint: ['#eef1f4', 0.62], skyMul: 1.42, skyTint: ['#b4c2d2', 0.6], fillMul: 0.6, envMul: 1.35, shadowI: 0.86, shadowR: 2.6, hazeAdd: 0.02, hazeMul: 1.1, hazeTint: ['#a3adb8', 0.6], cover: 0.6, cloudI: 0.34, windS: 0.5, expo: 1.40, sat: 0.98, power: 1.24, split: 0.8, set: { sheets: 0.3 } },
  // Yağmur: ıslak parıltı, petrol mavisi gölge, sıcak vurguların kontrastı.
  rain: { sunMul: 0.5, sunTint: ['#d3e0ee', 0.6], skyMul: 1.28, skyTint: ['#93abc2', 0.7], fillMul: 0.8, envMul: 1.9, shadowI: 0.82, shadowR: 2.8, hazeAdd: 0.045, hazeMul: 1.2, hazeTint: ['#7d8f9e', 0.75], cover: 0.65, cloudI: 0.40, windS: 0.7, expo: 1.66, sat: 1.04, power: 1.28, split: 0.95, bloom: 1.2, set: { wet: 1, rain: 1, motes: 0, ash: 0, sheets: 0.55, dust: 0 }, wb: [0.975, 1.0, 1.03] },
  // Kar: parlak zemin; beyazlar yanmasın diye poz kısılır, gölge mavi.
  snow: { sunMul: 0.70, sunTint: ['#fff1e2', 0.35], skyMul: 0.92, skyTint: ['#9dbbec', 0.7], fillMul: 0.9, envMul: 0.8, shadowI: 0.92, shadowR: 1.7, hazeAdd: 0.04, hazeMul: 1.2, hazeTint: ['#b8c4d4', 0.7], cover: 0.5, cloudI: 0.30, windS: 0.55, expo: 1.0, sat: 1.05, power: 1.16, split: 1.15, set: { snow: 1, flakes: 1, motes: 0, ash: 0.1, sheets: 0.4, wet: 0.1, dust: 0 } },
  // Toz fırtınası: okra perde; yakın plan net, uzak plan erir.
  dust: { sunMul: 0.95, sunTint: ['#ffe2b8', 0.6], skyMul: 1.05, skyTint: ['#b9b6b0', 0.6], fillMul: 0.7, envMul: 0.8, shadowI: 0.88, shadowR: 2.0, hazeAdd: 0.13, hazeMul: 1.6, hazeTint: ['#c2a67c', 0.85], cover: 0.55, cloudI: 0.40, windS: 0.95, expo: 1.36, sat: 0.86, power: 1.30, split: 1.1, set: { dust: 1, motes: 1, ash: 0.3, sheets: 1.4, mote: C('#f0d0a0'), sheet: C('#f2dcb8'), sheetA: 0.72, wet: 0 } },
};

interface BiomeMod { ground?: [string, number]; sky?: [string, number]; sunMul?: number; skyMul?: number; expo?: number; sat?: number; wb?: [number, number, number]; shadow?: [number, number, number]; haze?: [string, number]; min?: Partial<Record<'snow' | 'dust' | 'sheets' | 'ash' | 'motes', number>>; table?: string }
const BIOME: Record<Biome, BiomeMod> = {
  steppe: { ground: ['#7d6a45', 0.4] },
  forest: { ground: ['#4f5a38', 0.5], sky: ['#a8c2bc', 0.25], expo: 1.06, wb: [0.99, 1.01, 0.985], shadow: [-0.006, 0.008, -0.004], min: { sheets: 0.4, motes: 0.3 } },
  desert: { ground: ['#a5804f', 0.6], sky: ['#c0c6cc', 0.2], expo: 0.90, sat: 0.98, wb: [1.02, 1.0, 0.97], shadow: [0.008, 0.0, -0.010], haze: ['#c9ab80', 0.4], min: { dust: 0.35, motes: 0.5 } },
  urban: { ground: ['#6d6a66', 0.5], sat: 0.98, expo: 1.04, wb: [0.965, 1.0, 1.05], shadow: [-0.010, 0.0, 0.014], min: { ash: 0.5 } },
  winter: { ground: ['#a9b2c0', 0.6], sky: ['#b4c8e6', 0.3], expo: 0.93, wb: [0.985, 1.0, 1.025], min: { snow: 0.85 } },
};

const mixc = (c: THREE.Color, m?: [string, number]) => { if (m) c.lerp(C(m[0]), m[1]); };

export function resolveLook(map: Pick<MapData, 'time' | 'weather' | 'biome'>): Look {
  const L = (TIME[map.time] ?? TIME.dusk)(), w = WEATHER[map.weather] ?? WEATHER.clear, b = BIOME[map.biome] ?? BIOME.steppe;
  const night = map.time === 'night';
  // biyom
  mixc(L.ground, b.ground); mixc(L.sky, night ? undefined : b.sky); if (b.haze && !night) mixc(L.haze, b.haze);
  L.sunI *= b.sunMul ?? 1; L.skyI *= b.skyMul ?? 1; L.exposure *= b.expo ?? 1; L.sat *= b.sat ?? 1;
  if (b.wb) { L.wb.r *= b.wb[0]; L.wb.g *= b.wb[1]; L.wb.b *= b.wb[2]; }
  if (b.shadow) { L.shadowTint.r += b.shadow[0]; L.shadowTint.g += b.shadow[1]; L.shadowTint.b += b.shadow[2]; }
  if (night) L.ground.multiplyScalar(0.6);
  // hava: gece renkleri gündüz tonuna çekilmesin → tint parlaklığı korunur
  const tint = (c: THREE.Color, t?: [string, number]) => { if (!t) return; const T = C(t[0]); if (night || map.time === 'dusk') { const a = lum(c), bb = lum(T); T.multiplyScalar(a / Math.max(1e-4, bb)); if (night) T.lerp(c, 0.6); } c.lerp(T, t[1]); };
  tint(L.sun, w.sunTint); tint(L.sky, w.skyTint); tint(L.haze, w.hazeTint);
  L.sunI *= night ? Math.sqrt(w.sunMul) : w.sunMul; L.skyI *= w.skyMul; L.fillI *= w.fillMul ?? 1; L.envI *= w.envMul ?? 1;
  L.shadowI *= w.shadowI; L.shadowR *= w.shadowR; L.hazeT = L.hazeT * w.hazeMul + w.hazeAdd;
  if (w.cover !== undefined) L.cloudCover = w.cover; if (w.cloudI !== undefined) L.cloudI = w.cloudI; if (w.windS !== undefined) L.windS = w.windS;
  L.exposure *= w.expo; L.sat *= w.sat; L.power *= w.power; L.split *= w.split; L.bloom *= w.bloom ?? 1;
  if (w.wb) { L.wb.r *= w.wb[0]; L.wb.g *= w.wb[1]; L.wb.b *= w.wb[2]; }
  const s = w.set; for (const k in s) { const v = (s as any)[k]; (L as any)[k] = v instanceof THREE.Color ? v.clone() : v; }
  if (night && map.weather === 'dust') { L.sheet.set('#6a5a48'); L.mote.set('#9a8a70'); }
  if (b.min) for (const k in b.min) { const key = k as keyof typeof b.min; if (map.weather === 'rain' && key !== 'snow' && key !== 'sheets') continue; if (map.weather === 'snow' && key === 'motes') continue; L[key] = Math.max(L[key], b.min[key]!); }
  // karlı zemin çok yansıtır: açık havada poz ve gökyüzü kıs
  if (L.snow > 0.5) { if (!night) L.sun.lerp(C('#ffffff'), map.time === 'dusk' ? 0.25 : 0.42); L.vignette *= 0.75; L.shadowTint.b += 0.02; L.shadowTint.r -= 0.012; }
  if (L.snow > 0.5 && map.weather !== 'snow') { L.exposure *= 0.9; L.skyI *= 0.9; }
  return L;
}
export const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
