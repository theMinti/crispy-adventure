// Zemin modülünün ortak GLSL parçaları: karma, altıgen döşeme, su birikintisi/kar maskesi, yağmur halkası.
import * as THREE from 'three';
import { TILE_M } from './bake';
import { BED } from './maps';

const f = (x: number) => { const s = x.toFixed(4); return s.includes('.') ? s : s + '.'; };
/** sRGB hex → doğrusal GLSL vec3 sabiti */
export const C = (hex: number, k = 1): string => { const c = new THREE.Color(hex); return `vec3(${f(c.r * k)},${f(c.g * k)},${f(c.b * k)})`; };
export const TILE_GLSL = `const float T_INV[${TILE_M.length}] = float[](${TILE_M.map(t => f(1 / t)).join(',')});`;

export const HASH_GLSL = /* glsl */`
// Karma: "Hash without Sine" uyarlaması — https://www.shadertoy.com/view/4djSRW — (c) 2014 David Hoskins — MIT License
float th(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 th2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }`;

/** Hava örtüsü: zemin, çıkartma ve su aynı maskeyi kullanır ki birikinti/kar kenarları çakışsın. */
export const WEATHER_GLSL = /* glsl */`
/** birikinti maskesi 0..1. n1: iri, n2: orta gürültü; hb: yüzey yüksekliği; ab: yüzeyin su tutması (asfalt 1, ot .45) */
float tPuddle(vec4 n1, vec4 n2, float hb, float ab, float px){ float m = n1.r * .55 + n2.r * .45 + ab * .16 - .16; float lim = mix(.86, .545, sqrt(clamp(uWet, 0., 1.))); return smoothstep(lim, lim + .035 + px * .4, m - (hb - .5) * .09) * smoothstep(.05, .3, uWet); }
/** kar örtüsü 0..1 */
float tSnow(vec4 n2, vec4 n3, float hb, float hold){ float s = uSnow * 1.75 - .42 + hold + (n2.r - .5) * 1.1 + (n3.r - .5) * .7 - (hb - .5) * .55 * (1.2 - uSnow); return smoothstep(.0, .34, s) * smoothstep(.01, .08, uSnow); }
/** Yağmur halkası normali: hücre başına zamanla açılan tek dalga. Bu proje için yazıldı (KÜL HATTI zemininden uyarlandı);
 *  fikir: Zavie, "Rainier mood", https://www.shadertoy.com/view/ldfyzl — kodu okunmadı, alınmadı. */
vec2 tRipple(vec2 p, float t){
  vec2 i = floor(p), f = fract(p) - .5; float h = th(i), q = t * .95 + h * 7., cyc = floor(q); q -= cyc; vec2 o = (th2(i + cyc * 1.7) - .5) * .44, d = f - o; float r = length(d), w = r - q * .44;
  return d / max(r, 1e-3) * sin(w * 44.) * smoothstep(.1, .0, abs(w)) * (1. - q) * (1. - q) * step(1. - .35 - uRain * .65, h); }
vec2 tRain(vec2 p, float px){ if (uRain < .01) return vec2(0.); float k = 1. - smoothstep(.05, .13, px); return k <= 0. ? vec2(0.) : (tRipple(p * 1.9, uTime) + tRipple(p * 2.7 + 7.3, uTime * 1.13) * .8 + tRipple(p.yx * 4.1 + 3.1, uTime * 1.31) * .5) * k; }
/** Yansıyan gökyüzü + lamba havuzu: birikinti ve su yüzeyi için ucuz yansıma (SSR yok). */
vec3 tSky(vec3 p, vec3 R, float bl){
  float cl = textureLod(uNoise, p.xz * .013 + R.xz / max(R.y, .25) * .10 + uWind.xy * uTime * .003, bl).r; vec3 s = mix(uGroundColor * .5, uSkyColor * mix(1.25, .5, smoothstep(.40, .64, cl) * (.35 + uCloud.z)), smoothstep(-.05, .3, R.y));
  s += uSunColor * pow(max(dot(R, uSunDir), 0.), 48.) * .6 * siCloud(p);
  vec3 l = texture2D(uLight, (p.xz + R.xz * 1.1) / uN).rgb * .5 + texture2D(uLight, (p.xz + R.xz * 2.6) / uN).rgb * .5; return s * .8 + l * uLightK * .22; }`;

/** Su dibi derinliği (maps.ts bedY ile aynı) */
export const BED_GLSL = `float tBed(float d){ return -${f(BED)} * smoothstep(0., 1., clamp((d + .45) / 2.6, 0., 1.)); }`;

export const HEX_GLSL = /* glsl */`
${TILE_GLSL}
/*
 * Altıgen (hex) stokastik döşeme: dokunun tekrarını gizler.
 * Uyarlama: three-hex-tiling 0.1.5 / textureNoTileNeyret — https://github.com/Ameobea/three-hex-tiling
 * (c) 2023-2024 Casey Primozic and others — MIT License (köken: Fabrice Neyret'in döşeme çalışması).
 * Değişiklik: sampler2DArray, iki dizi tek ağırlıkla, sinüssüz karma, kontrast/sRGB düzeltmesi yok.
 */
void tTile(int l, vec2 p, out vec4 a, out vec4 b){
  float it = T_INV[l], z = float(l); vec2 uv = p * it, dx = gDx * it, dy = gDy * it;
#if Q_LEVEL == 0
  a = textureGrad(uMatA, vec3(uv, z), dx, dy); b = textureGrad(uMatB, vec3(uv, z), dx, dy);
#else
  vec2 U = uv * 1.9, V = vec2(U.x - U.y * .57735, U.y * 1.154701), I = floor(V); vec3 F = vec3(V - I, 0.), W; F.z = 1. - F.x - F.y; vec2 i0, i1, i2;
  if (F.z > 0.) { W = vec3(F.z, F.y, F.x); i0 = I; i1 = I + vec2(0., 1.); i2 = I + vec2(1., 0.); } else { W = vec3(-F.z, 1. - F.y, 1. - F.x); i0 = I + 1.; i1 = I + vec2(1., 0.); i2 = I + vec2(0., 1.); }
  W *= W; W *= W; W *= W; W /= W.x + W.y + W.z; W *= step(.06, W); W /= W.x + W.y + W.z; a = vec4(0.); b = vec4(0.);
  if (W.x > 0.) { vec3 q = vec3(uv - th2(i0), z); a += textureGrad(uMatA, q, dx, dy) * W.x; b += textureGrad(uMatB, q, dx, dy) * W.x; }
  if (W.y > 0.) { vec3 q = vec3(uv - th2(i1), z); a += textureGrad(uMatA, q, dx, dy) * W.y; b += textureGrad(uMatB, q, dx, dy) * W.y; }
  if (W.z > 0.) { vec3 q = vec3(uv - th2(i2), z); a += textureGrad(uMatA, q, dx, dy) * W.z; b += textureGrad(uMatB, q, dx, dy) * W.z; }
#endif
}
/** yönlü (döndürülmüş/tekrarlı) düz örnekleme */
void tFlat(int l, vec2 p, vec2 sc, out vec4 a, out vec4 b){ float it = T_INV[l], z = float(l); vec2 k = sc * it; float m = max(length(gDx), length(gDy)); vec3 q = vec3(p * k, z); vec2 g = vec2(m) * k; a = textureGrad(uMatA, q, vec2(g.x, 0.), vec2(0., g.y)); b = textureGrad(uMatB, q, vec2(g.x, 0.), vec2(0., g.y)); }`;
