// Ekipmanın ortak malzemeleri. Tek "uber" malzeme: renk + yüzey (metal, pürüz, sır, fırça) köşe niteliğinden gelir → parça başına tek çizim çağrısı.
import * as THREE from 'three';
import { env } from '../shared/env';

// ── psrnoise: 2B döndürülebilir gradyanlı simplex gürültüsü ("flow noise") ──
// Kaynak: https://github.com/ashima/webgl-noise (src/psrdnoise2D.glsl, srnoise) — Stefan Gustavson, 2016 — MIT. İsimler kısaltıldı, türevsiz sürüm.
export const FLOW_NOISE = /* glsl */ `
float eqMod289(float x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 eqMod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
float eqPerm(float x){ return eqMod289(((x * 34.0) + 1.0) * x); }
vec2 eqGrad(vec2 p, float rot){ float u = eqPerm(eqPerm(p.x) + p.y) * 0.0243902439 + rot; u = fract(u) * 6.28318530718; return vec2(cos(u), sin(u)); }
float srnoise(vec2 pos, float rot){
  pos.y += 0.001; vec2 uv = vec2(pos.x + pos.y * 0.5, pos.y); vec2 i0 = floor(uv), f0 = fract(uv);
  vec2 i1 = (f0.x > f0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec2 p0 = vec2(i0.x - i0.y * 0.5, i0.y), p1 = vec2(p0.x + i1.x - i1.y * 0.5, p0.y + i1.y), p2 = vec2(p0.x + 0.5, p0.y + 1.0);
  vec2 d0 = pos - p0, d1 = pos - p1, d2 = pos - p2;
  vec3 x = vec3(p0.x, p1.x, p2.x), y = vec3(p0.y, p1.y, p2.y); vec3 iu = eqMod289(x + 0.5 * y), iv = eqMod289(y);
  vec3 w = vec3(dot(eqGrad(vec2(iu.x, iv.x), rot), d0), dot(eqGrad(vec2(iu.y, iv.y), rot), d1), dot(eqGrad(vec2(iu.z, iv.z), rot), d2));
  vec3 t = max(0.8 - vec3(dot(d0, d0), dot(d1, d1), dot(d2, d2)), 0.0); vec3 t2 = t * t; return 11.0 * dot(t2 * t2, w);
}`;

// ── Kor rengi: kara cisim sıcaklığı → RGB ──
// Kaynak: lygia color/space/k2rgb.glsl (https://github.com/patriciogonzalezvivo/lygia) — Patricio Gonzalez Vivo — Prosperity 3.0 (ticari olmayan). 6500K üstü dalı atıldı.
export const BLACKBODY = /* glsl */ `
vec3 eqK2rgb(float t){ float l = log(t); vec3 c = clamp(vec3(220000.0 * pow(t, -1.5) + 0.5804, 0.3923 * l - 2.4431, 0.7615 * l - 5.681), 0.0, 1.0); if (t < 1000.0) c *= t / 1000.0; return c; }`;

export interface Surf { c: THREE.ColorRepresentation; /** metal */ m?: number; /** pürüz */ r?: number; /** sır (clearcoat) */ k?: number; /** fırça anizotropisi */ a?: number }
/** Yüzey sözlüğü */
export const SURF = {
  steel: { c: 0xc4c8cc, m: 1, r: 0.3, a: 0.72 }, steelDark: { c: 0x7e858b, m: 1, r: 0.36, a: 0.6 }, chrome: { c: 0xe6e9ec, m: 1, r: 0.09 }, wire: { c: 0xc9cdd1, m: 1, r: 0.2 },
  brass: { c: 0xd2a04c, m: 1, r: 0.2, a: 0.35 }, brassPol: { c: 0xdcae5c, m: 1, r: 0.11 }, iron: { c: 0x1b1d20, m: 0.35, r: 0.62 }, black: { c: 0x101214, m: 0, r: 0.35, k: 1 }, rubber: { c: 0x1a1b1c, m: 0, r: 0.85 },
  green: { c: 0x1f5b4c, m: 0, r: 0.42, k: 1 }, greenDeep: { c: 0x17473b, m: 0, r: 0.42, k: 1 }, ivory: { c: 0xf5ecd8, m: 0, r: 0.4, k: 1 }, sky: { c: 0xb0dcea, m: 0, r: 0.42, k: 1 }, white: { c: 0xf4f6f5, m: 0, r: 0.35, k: 0.4 },
  porcelain: { c: 0xf7f5ef, m: 0, r: 0.3, k: 1 }, nonstick: { c: 0x3b3d40, m: 0.55, r: 0.42 }, alu: { c: 0xb4b8bb, m: 1, r: 0.38, a: 0.5 }, paper: { c: 0xe8d9b8, m: 0, r: 0.6 }, cherry: { c: 0xd6233f, m: 0, r: 0.4, k: 0.7 }, butter: { c: 0xffd35c, m: 0, r: 0.4, k: 0.6 },
} satisfies Record<string, Surf>;

export type GlowU = { uHeat: { value: number }; uWarm: { value: number }; uLamp: { value: number } };
/** Fırın içi ışıması: üst/alt rezistanstan düşen kor + köşe lambası (fırın yerel uzayı). Işık eklemeden "içeriden aydınlanma". */
const OVEN_GLOW = /* glsl */ `
uniform float uHeat, uWarm, uLamp;
vec3 insideGlow(vec3 p, vec3 n){
  float db = max(p.y - 0.915, 0.0), dt = max(1.575 - p.y, 0.0), side = 0.65 + 0.35 * smoothstep(0.36, 0.0, abs(p.x));
  float g = exp(-db * 6.5) * (0.62 + 0.38 * max(-n.y, 0.0)) * 0.8 + exp(-dt * 6.0) * (0.6 + 0.4 * max(n.y, 0.0)); g *= side * (0.96 + 0.04 * sin(uTime * 2.3 + p.x * 9.0));
  vec3 L = vec3(0.27, 1.5, -0.24) - p; float d2 = dot(L, L), nl = 0.35 + 0.65 * max(dot(n, L * inversesqrt(d2 + 1e-4)), 0.0);
  return vec3(1.0, 0.30, 0.075) * g * (uHeat * 7.0 + uWarm * 2.6) + vec3(1.0, 0.74, 0.45) * uLamp * nl * 0.95 / (0.32 + 4.5 * d2);
}`;
/** Dolap içi ışığı: üstten soğuk beyaz ampul + arka duvar yayılımı */
const FRIDGE_GLOW = /* glsl */ `
uniform float uHeat, uWarm, uLamp;
vec3 insideGlow(vec3 p, vec3 n){
  vec3 L = vec3(0.0, 1.98, 0.16) - p; float d2 = dot(L, L), nl = 0.5 + 0.5 * max(dot(n, L * inversesqrt(d2 + 1e-4)), 0.0);
  return vec3(1.0, 0.97, 0.9) * uLamp * nl * (0.26 + 0.42 / (0.55 + d2)) * smoothstep(0.42, 0.24, p.z);
}`;

const uberCache = new Map<string, THREE.MeshPhysicalMaterial>();
/** Ortak yüzey malzemesi; `glow` verilirse iç ışıma eklenir (o zaman paylaşılmaz). */
export function uber(o: { glow?: 'oven' | 'fridge'; u?: GlowU; speckle?: boolean; double?: boolean } = {}): THREE.MeshPhysicalMaterial {
  const key = `eq-uber-${o.glow ?? ''}-${o.speckle ? 1 : 0}-${o.double ? 1 : 0}`; if (!o.glow && uberCache.has(key)) return uberCache.get(key)!;
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05, anisotropy: 0.5, roughness: 0.5, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  if (o.glow === 'oven') m.envMapIntensity = 0.45; // kapalı hacim: dış ortam yansıması kısılır
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    s.uniforms.uTime = env.uTime; if (o.u) Object.assign(s.uniforms, o.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSurf; attribute vec4 aBrush; varying vec4 vSurf; varying vec4 vBrush; varying vec3 vOP; varying vec3 vON;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vBrush = vec4(normalMatrix * aBrush.xyz, aBrush.w); vOP = position; vON = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime; varying vec4 vSurf; varying vec4 vBrush; varying vec3 vOP; varying vec3 vON;
      float eqH(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      float eqN1(float x){ float i = floor(x), f = fract(x); return mix(eqH(i), eqH(i + 1.0), f * f * (3.0 - 2.0 * f)) - 0.5; }
      float eqStreak(float s, float w){ return eqN1(s) * (1.0 - smoothstep(0.35, 1.1, w)); }
      ${o.speckle ? 'float eqH3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }' : ''}
      ${o.glow === 'oven' ? OVEN_GLOW : o.glow === 'fridge' ? FRIDGE_GLOW : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.x;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 eqT = normalize(vBrush.xyz + vec3(1e-5)); eqT = normalize(eqT - normal * dot(eqT, normal) + vec3(1e-6)); vec3 eqB = cross(normal, eqT);
      if (vSurf.w > 0.01) { // fırça izi: iz yönüne dik 1B gürültü, uzaklaşınca söner (örtüşme yok)
        float bs = vBrush.w, fw = fwidth(bs); float st = eqStreak(bs * 2600.0, fw * 2600.0) + 0.8 * eqStreak(bs * 760.0, fw * 760.0) + 0.5 * eqStreak(bs * 170.0, fw * 170.0);
        roughnessFactor = clamp(roughnessFactor + st * 0.13 * vSurf.w, 0.05, 1.0); normal = normalize(normal + eqB * st * 0.05 * vSurf.w); diffuseColor.rgb *= 1.0 + st * 0.07; }
      ${o.speckle ? 'vec3 sc = floor(vOP * 210.0); float sk = step(0.965, eqH3(sc)) * smoothstep(0.5, 0.28, length(fract(vOP * 210.0) - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.7), sk * 0.7);' : ''}`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
      { vec3 q = vOP * 23.0; vec3 wob = vec3(sin(q.y * 1.3 + 2.1 * sin(q.x)), sin(q.z * 1.1 + 1.7 * sin(q.y + 1.0)), sin(q.x * 1.2 + 1.9 * sin(q.z + 2.0))); clearcoatNormal = normalize(clearcoatNormal + wob * 0.006); } // emaye dalgası`)
      .replace('#include <emissivemap_fragment>', o.glow ? 'totalEmissiveRadiance += insideGlow(vOP, normalize(vON) * faceDirection) * mix(diffuseColor.rgb, diffuseColor.rgb * 0.8, metalnessFactor);' : '')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.clearcoat *= vSurf.z; material.anisotropy = vSurf.w; material.alphaT = mix(pow2(material.roughness), 1.0, pow2(vSurf.w)); material.anisotropyT = eqT; material.anisotropyB = eqB;`);
  };
  if (!o.glow) uberCache.set(key, m); return m;
}

/** Saydam cam: `transmission` yok; yansıma alfadan bağımsız kalır (ön çarpımlı karışım). */
export function glass(tint: THREE.ColorRepresentation = 0x9fb4b0, opacity = 0.1, streak = 0.5, refl = 1): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.04, metalness: 0, ior: 1.52, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.15, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  m.customProgramCacheKey = () => 'eq-glass'; const uS = { value: streak }, uR = { value: refl };
  m.onBeforeCompile = s => { s.uniforms.uStreak = uS; s.uniforms.uRefl = uR; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; uniform float uStreak, uRefl;')
      .replace('#include <opaque_fragment>', `float gb = vOP.x * 0.9 + vOP.y; float gl = smoothstep(0.0, 0.02, sin(gb * 7.0 + 1.0) - 0.86) + 0.6 * smoothstep(0.0, 0.02, sin(gb * 7.0 + 1.9) - 0.965); // eğik pencere parlaması
      vec3 sp0 = totalSpecular; sp0 /= 1.0 + 1.6 * max(sp0.r, max(sp0.g, sp0.b)); vec3 sp = sp0 * uRefl + vec3(0.9, 0.96, 1.0) * gl * 0.05 * uStreak; float ga = clamp(diffuseColor.a + max(sp.r, max(sp.g, sp.b)) * 0.5, 0.0, 0.9);
      gl_FragColor = vec4(totalDiffuse * diffuseColor.a + sp, ga);`); };
  return m;
}

/** Rezistans: sıcaklıkla koyu griden kiraz kırmızısı, turuncu kora */
export function elementMat(u: GlowU): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.7, metalness: 0.3 }); m.customProgramCacheKey = () => 'eq-element';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.uniforms.uTime = env.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform float uHeat, uTime; ${FLOW_NOISE} ${BLACKBODY}`)
      .replace('#include <emissivemap_fragment>', `float n = srnoise(vOP.xz * 9.0 + vOP.y, uTime * 0.12) * 0.5 + 0.5; float h = clamp(uHeat * (0.82 + 0.26 * n), 0.0, 1.15);
      float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 1.5); // kenarda soğuk kabuk → yumuşak kor
      totalEmissiveRadiance += eqK2rgb(750.0 + 900.0 * h) * h * h * mix(8.5, 3.0, rim);`); };
  return m;
}

/** Fırın ağzında asılı ısı pusu: ürünlerin üstüne turuncu/sarı ışık hissi bindirir (toplamalı, tek dörtgen). */
export function hazeMat(u: GlowU): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { ...u, uTime: env.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uHeat, uWarm, uLamp, uTime; ${FLOW_NOISE}
    void main(){ vec2 e = smoothstep(vec2(0.0), vec2(0.12), vUv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - vUv); float up = pow(vUv.y, 2.5), dn = pow(1.0 - vUv.y, 2.5), n = 0.85 + 0.15 * srnoise(vec2(vUv.x * 3.0, vUv.y * 2.0 - uTime * 0.25), uTime * 0.1);
      vec3 c = vec3(1.0, 0.36, 0.09) * (up * 0.11 + dn * 0.09 + 0.02) * (uHeat * 1.5 + uWarm * 0.8) * n + vec3(1.0, 0.72, 0.42) * uLamp * 0.075 * exp(-3.0 * length(vUv - vec2(0.86, 0.9)));
      gl_FragColor = vec4(c * e.x * e.y, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}

/** Gaz alevi halkası. uv.x açı, uv.y boy. Dil dizisi + iç koni; salınım flow-noise ile. */
export function flameMat(uPower: { value: number }, ports: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { uTime: env.uTime, uPower, uPorts: { value: ports } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; uniform float uTime, uPower; attribute float aCore; varying float vCore; ${FLOW_NOISE}
    void main(){ vUv = uv; vCore = aCore; vec3 p = position; float w = srnoise(vec2(uv.x * 14.0, uTime * 1.7), uTime * 0.5); vec2 dir = normalize(p.xz); float r = length(p.xz);
      r = mix(r, 0.036 + (r - 0.036) * (0.35 + 0.65 * uPower), 1.0) + w * 0.004 * uv.y * uv.y; p.xz = dir * r; p.y += w * 0.0022 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vCore; uniform float uTime, uPower, uPorts; ${FLOW_NOISE}
    void main(){ float a = vUv.x * uPorts, id = floor(a), c = fract(a) - 0.5; float n = srnoise(vec2(id * 1.7, uTime * 2.6), uTime * 0.7), n2 = srnoise(vec2(a * 1.3, vUv.y * 2.2 - uTime * 3.4), uTime);
      float len = (0.72 + 0.2 * n) * (0.62 + 0.38 * uPower), v = vUv.y / len; c += n2 * 0.13 * v;
      float w = 0.47 * sqrt(clamp(v * 1.6 + 0.12, 0.0, 1.0)) * sqrt(max(1.0 - v, 0.0)); float body = smoothstep(1.0, 0.25, abs(c) / max(w, 1e-3)) * step(v, 1.0);
      float vi = v / 0.5, wi = 0.27 * sqrt(max(1.0 - vi, 0.0)); float cone = smoothstep(1.0, 0.45, abs(c) / max(wi, 1e-3)) * step(vi, 1.0); float edge = cone * smoothstep(0.15, 0.95, abs(c) / max(wi, 1e-3) + vi * 0.6);
      vec3 col = mix(vec3(0.05, 0.24, 1.0), vec3(0.22, 0.2, 0.95), v) * body * (1.25 - 0.75 * v) * 1.15 + vec3(0.3, 0.82, 1.0) * (cone * 0.55 + edge * 1.5);
      col += vec3(1.0, 0.42, 0.1) * body * smoothstep(0.62, 1.0, n2 + v * 0.35) * 0.55; // tek tük turuncu dil
      col += vec3(0.05, 0.2, 0.8) * 0.12 * exp(-vUv.y * 4.0); gl_FragColor = vec4(col * 1.7 * smoothstep(0.0, 0.08, uPower) * smoothstep(0.0, 0.05, vUv.y + 0.02), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
export const glowDiscMat = (uPower: { value: number }) => new THREE.ShaderMaterial({ uniforms: { uPower, uTime: env.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform float uPower, uTime; void main(){ float r = length(vUv); float g = smoothstep(1.0, 0.25, r) * smoothstep(0.1, 0.4, r); gl_FragColor = vec4(vec3(0.05, 0.2, 0.75) * g * uPower * (0.42 + 0.03 * sin(uTime * 21.0) + 0.03 * sin(uTime * 13.7)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
  }` });

/** Mermer: alan bükmeli sırt gürültüsü (kendi yazımım, gürültü yukarıdaki srnoise) */
export function marble(): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xf3f1ec, roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.08 }); m.customProgramCacheKey = () => 'eq-marble';
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; ${FLOW_NOISE}`).replace('#include <color_fragment>', `vec2 mp = vOP.xz + vOP.y * vec2(0.6, 0.3); vec2 wq = mp * 7.0; vec2 wr = vec2(srnoise(wq, 0.1), srnoise(wq + 7.3, 0.4));
      float v1 = 1.0 - abs(srnoise(mp * vec2(5.0, 8.0) + wr * 0.55, 0.2)), v2 = 1.0 - abs(srnoise(mp * 17.0 + wr * 0.9 + 3.0, 0.7)), cl = srnoise(mp * 4.0 + 5.0, 0.0) * 0.5 + 0.5;
      float vein = pow(v1, 14.0) * 0.75 + pow(v2, 18.0) * 0.28 * cl; diffuseColor.rgb = mix(diffuseColor.rgb * (0.95 + 0.05 * cl), vec3(0.42, 0.43, 0.45), clamp(vein, 0.0, 1.0) * 0.62); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.58, 0.36), pow(v1, 40.0) * 0.22);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + 0.08 * srnoise(vOP.xz * 60.0, 0.0);'); };
  return m;
}
let woodM: THREE.MeshPhysicalMaterial | null = null;
/** Meşe/kayın: lif y ekseni boyunca; halkalar x-z'de */
export function wood(): THREE.MeshPhysicalMaterial {
  if (woodM) return woodM; const m = (woodM = new THREE.MeshPhysicalMaterial({ color: 0xc08c57, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.35 })); m.customProgramCacheKey = () => 'eq-wood';
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; ${FLOW_NOISE}`).replace('#include <color_fragment>', `vec2 wo = vOP.xz + vec2(0.031, 0.012); float wn = srnoise(vec2(vOP.y * 5.0, wo.x * 30.0), 0.3); float rp = (length(wo) + wn * 0.0022 + vOP.y * 0.004) * 1100.0, rf = 1.0 - smoothstep(0.8, 2.4, fwidth(rp)); float ring = mix(0.5, sin(rp) * 0.5 + 0.5, rf); float fp = (vOP.x + vOP.z * 1.7) * 800.0; float fib = mix(0.5, srnoise(vec2(vOP.y * 38.0, fp), 0.0) * 0.5 + 0.5, 1.0 - smoothstep(0.4, 1.2, fwidth(fp)));
      diffuseColor.rgb *= mix(vec3(1.12, 1.08, 1.02), vec3(0.72, 0.62, 0.52), ring * ring * 0.55 + (1.0 - fib) * 0.22);`); };
  return m;
}
