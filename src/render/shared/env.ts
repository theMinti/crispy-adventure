import * as THREE from 'three';
import type { SimView, MapData, SimEvent } from '../../core/types';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Her karede modüllere geçirilen bağlam. */
export interface FrameCtx {
  dt: number;                 // sn, oyun hızı/pause'dan bağımsız gerçek süre (dt sınırlandırılmış)
  simDt: number;              // sn, oyun zamanı ilerlemesi (pause'da 0)
  time: number;               // interpolasyonlu sim zamanı (sn) → sim.time - (1-alpha)*TICK
  alpha: number;              // tick interpolasyonu 0..1  (konum = lerp(px,x,alpha))
  sim: SimView;
  viewer: number;             // bakan oyuncu indeksi (fog)
  reveal: boolean;            // true: fog kapalı (menü arka planı, izleyici)
  camera: THREE.PerspectiveCamera;
  focus: THREE.Vector3;       // kameranın baktığı zemin noktası
  viewRadius: number;         // odak çevresinde görünen yarıçap, m (kırpma/LOD için)
  underground: boolean;       // yeraltı görünümü açık mı
  quality: Quality;
}
/** Her render modülü bunu uygular. */
export interface RenderModule {
  /** Maç başlayınca çağrılır; sahneye kendi nesnelerini ekler. */
  init(scene: THREE.Scene, map: MapData, sim: SimView): void | Promise<void>;
  update(ctx: FrameCtx): void;
  /** Sim olayları, tick başına sırayla. */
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
 * Paylaşılan uniform nesneleri. Her malzeme AYNI nesne referanslarını kullanır (shader.uniforms.uTime = env.uTime).
 * Atmosfer modülü değerleri yazar; diğerleri okur.
 */
export const env = {
  uTime: { value: 0 },
  uMapSize: { value: 192 },
  uNoise: { value: makeNoiseTexture() as THREE.Texture },
  uFow: { value: white1() as THREE.Texture },   // R: görünürlük 0..1, G: keşfedilmişlik 0..1 (yumuşatılmış), uv = xz/mapSize
  uFowOn: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.72, 0.62, -0.12).normalize() }, // güneşe doğru
  uSunColor: { value: new THREE.Color(1.0, 0.86, 0.66) },
  uSkyColor: { value: new THREE.Color(0.52, 0.62, 0.75) },
  uGroundColor: { value: new THREE.Color(0.32, 0.27, 0.2) },
  uWind: { value: new THREE.Vector3(0.8, 0.6, 0.5) }, // xz yön, z bileşeni = şiddet 0..1
  uWet: { value: 0 },                            // 0..1 ıslaklık
  uSnow: { value: 0 },                           // 0..1 kar örtüsü
  uDust: { value: 0 },                           // 0..1 toz
  uCloud: { value: new THREE.Vector4(0.011, 0.012, 0.5, 0.45) }, // ölçek, hız, kaplama, güç
  uHazeColor: { value: new THREE.Color(0.7, 0.72, 0.72) },
  uHaze: { value: new THREE.Vector2(0.0, 0.0) }, // yoğunluk, yükseklik düşüşü
  uUnderground: { value: 0 },                    // 0..1 geçiş
};
export type Env = typeof env;
