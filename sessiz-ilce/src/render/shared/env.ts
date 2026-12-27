// SÖZLEŞME — paylaşılan çizim ortamı.
import * as THREE from 'three';
import type { SimView, SimEvent } from '../../core/types';

/** İzometrik kamera (klasik 2:1): eğim 30°, paralel izdüşüm. CAM_D yalnız göz konumudur, büyüklüğü değiştirmez. */
export const CAM_D = 400, PITCH = Math.PI / 6, HALF_K = Math.tan(14 * Math.PI / 180);
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
/** Her karede modüllere geçirilen bağlam. */
export interface FrameCtx {
  dt: number;            // sn, gerçek süre (sınırlandırılmış)
  simDt: number;         // sn, sim ilerlemesi (duraklatınca 0)
  time: number;          // sim zamanı, sn (interpolasyonlu)
  alpha: number;         // tik interpolasyonu 0..1: konum = lerp(px,x,alpha), yön = lerpAngle(pyaw,yaw,alpha)
  sim: SimView;
  camera: THREE.OrthographicCamera; dist: number /*yakınlık: ekran yarı yüksekliği = dist·HALF_K metre*/; focus: THREE.Vector3 /*kameranın baktığı zemin noktası*/; viewRadius: number /*kırpma yarıçapı, m*/;
  plx: number; plz: number;  // oyuncunun interpolasyonlu konumu
  quality: Quality;
}
/** Her render modülü bunu uygular. */
export interface RenderModule {
  init(scene: THREE.Scene, sim: SimView): void | Promise<void>;
  update(ctx: FrameCtx): void;
  onEvent?(e: SimEvent, ctx: FrameCtx): void;
  setQuality?(q: Quality): void;
  dispose(): void;
}

function white1(v = 255): THREE.DataTexture { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; }

/** Döşenebilir RGBA gürültü (R: değer fbm, G: ince değer, B: voronoi benzeri, A: beyaz gürültü). */
export function makeNoiseTexture(n = 256): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4);
  const lat = (p: number, s: number) => { const g = new Float32Array(p * p); let x = (s * 7919 + 13) >>> 0; for (let i = 0; i < g.length; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; g[i] = x / 4294967296; } return g; };
  const L = [8, 16, 32, 64, 128].map((p, i) => ({ p, g: lat(p, i + 1) }));
  const smp = (o: { p: number; g: Float32Array }, u: number, v: number) => { const x = u * o.p, y = v * o.p, xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const w = (a: number) => a % o.p; const a = o.g[w(yi) * o.p + w(xi)], b = o.g[w(yi) * o.p + w(xi + 1)], c = o.g[w(yi + 1) * o.p + w(xi)], e = o.g[w(yi + 1) * o.p + w(xi + 1)]; return a + (b - a) * fx + (c - a) * fy + (a - b - c + e) * fx * fy; };
  const pts = lat(12, 99), pts2 = lat(12, 77); let s = 12345;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, k = (j * n + i) * 4;
    let f = 0, a = 0.5; for (const o of L) { f += a * smp(o, u, v); a *= 0.5; }
    let m = 9; const cx = u * 12, cy = v * 12, ci = Math.floor(cx), cj = Math.floor(cy);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = ((cj + y + 12) % 12) * 12 + (ci + x + 12) % 12; m = Math.min(m, Math.hypot(ci + x + pts[q] - cx, cj + y + pts2[q] - cy)); }
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    d[k] = f / 0.97 * 255; d[k + 1] = (smp(L[3], u, v) * 0.6 + smp(L[4], u, v) * 0.4) * 255; d[k + 2] = Math.min(1, m) * 255; d[k + 3] = s >>> 24;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/**
 * Paylaşılan uniform nesneleri. Her malzeme AYNI nesne referansını kullanır (shader.uniforms.uTime = env.uTime).
 * [ışık] = render/light yazar, [hava] = render/post yazar, [oyun] = ana döngü yazar. Diğer herkes yalnız okur.
 */
export const env = {
  uTime: { value: 0 },                                   // [oyun]
  uN: { value: 256 },                                    // [oyun] dünya kenarı, m
  uNoise: { value: makeNoiseTexture() as THREE.Texture },
  uVis: { value: white1() as THREE.Texture },            // [ışık] görüş maskesi, R: şu an görünüyor 0..1 (yumuşak)
  uVisRect: { value: new THREE.Vector4(0, 0, 256, 0) },  // [ışık] x0, z0, boyut (m), açık 0/1 → uv = (xz - x0z0)/boyut
  uLight: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })() as THREE.Texture }, // [ışık] dünya haritalı (uv = xz/uN): rgb yapay ışık (karekök kodlu değil, doğrusal), a: gökyüzü erişimi 0 (kapalı iç mekân)..1 (açık hava)
  uLightK: { value: 3 },                                 // [ışık] rgb çarpanı
  uSunDir: { value: new THREE.Vector3(-0.62, 0.66, -0.42).normalize() }, // [ışık] güneşe/aya doğru
  uSunColor: { value: new THREE.Color(1.0, 0.88, 0.7) },
  uSkyColor: { value: new THREE.Color(0.5, 0.58, 0.68) },
  uGroundColor: { value: new THREE.Color(0.3, 0.26, 0.2) },
  uNight: { value: 0 },                                  // [ışık] 0 gündüz..1 gece
  uWind: { value: new THREE.Vector3(0.8, 0.6, 0.4) },    // [hava] xy = dünya xz yönü, z = şiddet 0..1
  uWet: { value: 0 },                                    // [hava] zemin ıslaklığı
  uRain: { value: 0 },                                   // [hava] şu anki yağmur 0..1
  uSnow: { value: 0 },                                   // [hava] kar örtüsü 0..1
  uCloud: { value: new THREE.Vector4(0.012, 0.014, 0.45, 0.35) }, // [hava] ölçek, hız, kaplama, güç
  uHazeColor: { value: new THREE.Color(0.62, 0.65, 0.66) }, // [hava]
  uHaze: { value: new THREE.Vector2(0.0, 0.25) },        // [hava] yoğunluk, yükseklik düşüşü
  uPlayer: { value: new THREE.Vector3(0, 0, 0) },        // [oyun]
  uCut: { value: new THREE.Vector4(1, 0, 3.2, 1) },      // [oyun] xy: oyuncudan kameraya yatay birim yön, z: görme çemberinin yarıçapı m, w: açık 0..1
  uInBld: { value: 0 },                                  // [oyun] oyuncunun içinde olduğu bina id'si (0: dışarıda)
};
export type Env = typeof env;
