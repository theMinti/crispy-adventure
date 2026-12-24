// Karışım yüzeyi, kap duvarındaki sıvama, hamur topu: hepsi aynı uniform kümesini paylaşır. MeshPhysicalMaterial + onBeforeCompile.
import * as THREE from 'three';
import { env } from '../shared/env';
import { NOISE, NOISE3 } from './noise';
import type { MixSim } from './sim';
export const PROF = 24;
export interface Uniforms { [k: string]: { value: any } }
export const makeUniforms = (sim: MixSim, prof: number[], y0: number, y1: number): Uniforms => ({ tA: sim.tA, tB: sim.tB, uD: { value: sim.domain }, uTexel: { value: 1 / sim.size }, uProf: { value: prof }, uPY: { value: new THREE.Vector2(y0, y1) }, uLevel: { value: 0 }, uRad: { value: 0.05 }, uTime: env.uTime, uMix: { value: new THREE.Color() }, uDry: { value: new THREE.Color() }, uGrain: { value: 0 }, uHomog: { value: 0 }, uAir: { value: 0 }, uOver: { value: 0 }, uClump: { value: 0 }, uBoil: { value: 0 }, uStiff: { value: 0 }, uGloss: { value: 0.5 }, uClear: { value: 0 }, uScorch: { value: 0 }, uSpin: { value: 0 }, uShade: { value: 1 }, uFilm: { value: new THREE.Vector2(0, 0) }, uSss: { value: 0.3 }, uChoc: { value: 0 } });
const COMMON = /* glsl */ `
uniform sampler2D tA, tB; uniform float uD, uTexel, uLevel, uRad, uTime, uGrain, uHomog, uAir, uOver, uClump, uBoil, uStiff, uGloss, uClear, uScorch, uSpin, uShade, uSss, uChoc; uniform float uProf[${PROF}]; uniform vec2 uPY, uFilm; uniform vec3 uMix, uDry;
${NOISE}
float vmix_prof(float y){ float f = clamp((y - uPY.x) / (uPY.y - uPY.x), 0.0, 1.0) * ${(PROF - 1).toFixed(1)}; int i = int(min(f, ${(PROF - 2).toFixed(1)})); return mix(uProf[i], uProf[i + 1], f - float(i)); }
// tek hücreli kabarcık: doğar, büyür, patlar, halka bırakır (x: yükseklik, y: zar)
vec2 vmix_bub(vec2 p, float rate, float seed){ vec2 c = floor(p), f = fract(p) - 0.5, r = vmix_h2(c + seed); float t = uTime * rate * (0.6 + 0.8 * r.y) + r.x * 17.0, k = floor(t), ph = t - k; vec2 o = vmix_h2(c + k * 1.7 + seed) ; if (o.x * 0.75 + 0.2 > uBoil * 1.25 + 0.05) return vec2(0.0); vec2 e = f - (o - 0.5) * 0.42; float R = 0.27 * sqrt(min(ph / 0.8, 1.0)) * (0.55 + 0.45 * o.y), d = length(e);
  if (ph < 0.84) { float m = max(0.0, 1.0 - d * d / (R * R)); return vec2(sqrt(m) * R * 0.8, smoothstep(0.0, 0.25, m)); } float q = (ph - 0.84) / 0.16; return vec2(-(1.0 - q) * R * 0.55 * exp(-d * d / (R * R * 0.6)) + (1.0 - q) * 0.05 * exp(-pow((d - R * (1.0 + q)) / 0.045, 2.0)), 0.0); }
vec4 vmix_h(vec2 p){ // x: yükseklik (m) y: kabarcık zarı z: topak/kesik F1  w: kuruluk
  vec2 uv = p / (2.0 * uD) + 0.5; vec4 B = texture2D(tB, uv); float dry = texture2D(tA, uv).a, rn = length(p) / uRad, ed = 1.0 - smoothstep(1.0 - 0.016 / uRad, 1.0 - 0.001 / uRad, rn), h = B.r * mix(0.25, 1.0, ed), film = 0.0, cell = 0.0, base;
  h += uSpin * min(0.016, max(uLevel - uPY.x, 0.0) * 0.9) * (rn * rn - 0.5) * (1.0 - B.a); base = h; // duvara 16 mm kala bütün gürültü söner: yüzey duvara düz oturur
  float dd = smoothstep(0.02, 0.3, dry) * (1.0 - 0.5 * smoothstep(0.7, 1.0, dry)); if (dry > 0.02) { float f = mix(75.0, 190.0, uHomog); float part = 1.0 - smoothstep(0.75, 0.98, dry); h += dd * part * 0.0014 * (0.35 + vmix_sn2(p * f, 0.0)) + dry * (0.0009 * vmix_sn2(p * 48.0 + 3.0, 0.0) + 0.00022 * vmix_sn2(p * 260.0, 0.0)); }
  if (uClump > 0.01) { vec2 w = vmix_worley(p * 62.0 + vmix_sn2(p * 40.0, 0.0) * 0.35), w2 = vmix_worley(p * 150.0 + 9.0); h += uClump * (0.0085 * (0.55 - w.x * w.x * 1.5) + 0.0022 * (0.5 - w2.x)); cell = max(cell, uClump * smoothstep(0.55, 0.95, w.x)); }
  if (uOver > 0.01) { vec2 w = vmix_worley(p * 165.0 + vmix_sn2(p * 60.0, 0.0) * 0.5), w2 = vmix_worley(p * 340.0); h += uOver * (0.0036 * (0.5 - w.x) + 0.0011 * (0.5 - w2.x)); cell = max(cell, uOver * smoothstep(0.5, 0.8, w.x)); }
  if (uBoil > 0.01) { float th = uStiff; float s1 = mix(70.0, 34.0, th); vec2 b = vmix_bub(p * s1, mix(1.5, 0.55, th), 3.0); h += b.x / s1; film = b.y; vec2 b2 = vmix_bub(vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * s1 * 1.9, mix(2.2, 0.9, th), 11.0); if (b.y < 0.1) { h += b2.x / (s1 * 1.9); film = max(film, b2.y); } h += uBoil * (1.0 - th * 0.6) * 0.0012 * vmix_sn2(p * 38.0, uTime * 0.9); }
  h = mix(base, h, ed); cell *= ed; film *= ed;
  h += 0.0018 * exp(-(1.0 - min(rn, 1.0)) * uRad / 0.0032) * (1.0 - 0.5 * dry); return vec4(h, film, cell, dry); }
`;
function hook(m: THREE.MeshPhysicalMaterial, U: Uniforms, key: string, vpars: string, vnorm: string, vbegin: string, fpars: string, fcolor: string, frough: string, fnormal: string, fend = '') {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}${vpars}`).replace('#include <beginnormal_vertex>', vnorm).replace('#include <begin_vertex>', vbegin);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform mat3 normalMatrix;\n${COMMON}${fpars}`).replace('#include <color_fragment>', fcolor).replace('#include <roughnessmap_fragment>', frough).replace('#include <normal_fragment_maps>', fnormal).replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normal;\n#endif').replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${fend}`); };
  m.customProgramCacheKey = () => key; return m;
}
const phys = (x: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2, ...x });
export function surfaceMaterial(U: Uniforms) {
  return hook(phys(), U, 'vessel-mix-surface-5', 'varying vec2 vP;',
    'vec3 objectNormal = vec3(0.0, 1.0, 0.0);',
    `vec2 vp0 = position.xz * uRad; float vh = vmix_h(vp0 * 0.995).x; float vr = vmix_prof(uLevel + vh) + 0.0006; vP = position.xz * mix(uRad, vr, dot(position.xz, position.xz)); vec3 transformed = vec3(vP.x, max(uLevel + vh, uPY.x + 0.0012), vP.y);`,
    'varying vec2 vP; vec4 vH; vec3 vN; float vDry, vCav, vWet;',
    /* glsl */ `{
      vec2 p = vP; float e = 0.0007, rn = length(p) / uRad; vH = vmix_h(p); vec2 g = vec2(vmix_h(p + vec2(e, 0.0)).x - vH.x, vmix_h(p + vec2(0.0, e)).x - vH.x) / e; g /= 1.0 + 0.22 * length(g); vN = normalize(vec3(-g.x, 1.0, -g.y));
      vec2 uv = p / (2.0 * uD) + 0.5; vec4 A = texture2D(tA, uv); float o = 0.0045 / (2.0 * uD); float av = (texture2D(tB, uv + vec2(o, 0.0)).r + texture2D(tB, uv - vec2(o, 0.0)).r + texture2D(tB, uv + vec2(0.0, o)).r + texture2D(tB, uv - vec2(0.0, o)).r) * 0.25; vCav = clamp((av - texture2D(tB, uv).r) / 0.0022, -1.0, 1.0);
      // yarı ıslanmış un: gürültü eşiğiyle topak topak; homojenleştikçe topaklar küçülür
      float fr = mix(90.0, 330.0, uHomog), nn = vmix_sn2(p * fr, 0.0) * 0.6 + vmix_sn2(p * fr * 2.7 + 5.0, 0.0) * 0.3; float mid = 4.0 * A.a * (1.0 - A.a); vDry = smoothstep(0.34, 0.66, A.a + nn * 0.42 * mid);
      vec3 c = A.rgb; c = mix(c, uDry, vDry * mid * 0.75); c = mix(c, c * c * 1.02, (1.0 - vDry) * mid * 0.22);
      float gr = vmix_h2(floor(p * 1500.0)).x; c *= 1.0 - 0.10 * vDry * (gr - 0.35) * (0.5 + uGrain);
      c *= 1.0 + 0.035 * vmix_sn2(p * 26.0, 0.0) * (1.0 - vDry);
      vec3 deep = pow(max(c, vec3(0.002)), vec3(1.45)); float cav = max(vCav, 0.0); c = mix(c, deep, cav * 0.55 * (1.0 - uChoc * 0.4)); c *= 1.0 - 0.16 * cav; c = mix(c, min(c * 1.07 + 0.012, vec3(1.0)), max(-vCav, 0.0) * 0.5);  // çukurda renk doyar (çoklu saçılma), sırtta açılır
      c = mix(c, deep * mix(vec3(0.98, 0.93, 0.80), vec3(0.80, 0.68, 0.40), uOver), vH.z * (0.45 + 0.45 * uOver));                          // kesik: arada süzülen sulu kısım
      c = mix(c, c * 0.82 + 0.10, vH.y * 0.45 * (1.0 - uChoc));                                        // kabarcık zarı
      float sn = vmix_sn2(p * 55.0, 0.0) * 0.5 + vmix_sn2(p * 160.0, 0.0) * 0.3, sc = uScorch * smoothstep(0.50, 0.98, rn + sn * 0.30 + (uScorch - 0.5) * 0.35); c = mix(c, vec3(0.115, 0.035, 0.010), sc * 0.92);
      float wl = exp(-(uRad - length(p)) / 0.010); c *= (1.0 - 0.14 * wl) * uShade; vWet = 1.0 - vDry; diffuseColor.rgb = c; diffuseColor.a = mix(1.0, 0.42 + 0.4 * vH.y, uClear * (1.0 - vDry)); }`,
    /* glsl */ `float roughnessFactor = mix(mix(0.62, 0.16, uGloss), 0.97, vDry); roughnessFactor = mix(roughnessFactor, 0.10, vH.z * uOver * 0.8); roughnessFactor = clamp(roughnessFactor + 0.12 * uClump, 0.05, 1.0);`,
    /* glsl */ `normal = normalize(normalMatrix * vN);
      if (uGrain > 0.05 && vDry > 0.3) { vec2 cc = vmix_h2(floor(vP * 1100.0)) - 0.5; normal = normalize(normal + (normalMatrix * vec3(cc.x, 0.0, cc.y)) * 0.38 * uGrain * vDry); roughnessFactor = mix(roughnessFactor, 0.5, uGrain * vDry); }`,
    /* glsl */ `material.clearcoat *= (1.0 - vDry) * smoothstep(0.12, 0.7, uGloss) * (1.0 - 0.6 * uClump); material.clearcoatRoughness = mix(0.34, 0.07, uGloss); totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * uSss * (0.14 + 0.18 * uStiff) * (1.0 - vDry) * (1.0 - max(vCav, 0.0));`);
}
/** Kabın iç duvarına bulaşan ince tabaka: position.y 0..1 → uFilm.x..uFilm.y */
export function filmMaterial(U: Uniforms) {
  const m = hook(phys({ transparent: true, depthWrite: false }), U, 'vessel-mix-film-4', 'varying vec3 vF;', 'vec3 objectNormal = vec3(-position.x, 0.35, -position.z);',
    'float fy = mix(uFilm.x, uFilm.y, position.y); float fr0 = max(vmix_prof(fy) - 0.0007, 0.0); vec3 transformed = vec3(position.x * fr0, fy, position.z * fr0); vF = vec3(atan(position.z, position.x), position.y, fy);',
    'varying vec3 vF;', /* glsl */ `{ vec2 dr = vec2(cos(vF.x), sin(vF.x)); float n = vmix_sn2(dr * 1.3 + 4.0, 0.0) * 0.26 + vmix_sn2(dr * 3.4 + vF.z * 9.0, 0.0) * 0.12 + vmix_sn2(dr * 8.0 + vF.z * 20.0, 0.0) * 0.035, a = 1.0 - vF.y * 1.15 + n * vF.y * 1.3; diffuseColor.a = smoothstep(0.10, 0.30, a) * (0.55 + 0.45 * smoothstep(0.2, 0.6, a)); if (diffuseColor.a < 0.01) discard; diffuseColor.rgb = mix(uMix, uMix * uMix, 0.03 + 0.12 * smoothstep(0.45, 0.16, a)); float sc = uScorch * smoothstep(0.2, 0.7, 1.0 - vF.y + n); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.03, 0.01), sc * 0.9) * uShade * 0.93; }`,
    'float roughnessFactor = mix(0.6, 0.22, uGloss);', '', ''); return m;
}
const LUMP = /* glsl */ `uniform vec4 uBall; uniform vec3 uBallW; varying vec3 vO;
vec3 vmix_ball(vec3 d){ // d birim yön; uBall: yarıçap, pürüzsüzlük, kanca, dönüş
  float sm = uBall.y, a = atan(d.z, d.x), hk = uBall.z; vec3 q = d * 2.1 + uBallW; float n = vmix_sn3(q) * mix(0.20, 0.045, sm) + vmix_sn3(d * 5.3 + uBallW.zxy) * mix(0.13, 0.010, sm) + vmix_sn3(d * 13.0) * mix(0.055, 0.0, sm);
  float fold = sin(a * 2.0 + d.y * 4.2 + uBall.w * 0.6); n += hk * (0.055 * fold - 0.06 * pow(max(0.0, 1.0 - abs(fold)), 2.0)) * (1.0 - abs(d.y) * 0.6);
  vec3 p = d * (1.0 + n); p.xz *= 1.0 + 0.06 * (1.0 - hk) - hk * 0.10 * smoothstep(-0.2, 1.0, p.y); p.y *= 0.92 + 0.28 * hk * step(0.0, p.y); p.y = max(p.y, -0.80 + 0.03 * n); return p * uBall.x; }`;
/** Hamur topu ve takıma yapışan karışım: birim küre üzerinde yer değiştirme */
export function lumpMaterial(U: Uniforms, ball: Uniforms) {
  return hook(phys({ clearcoat: 0.25, clearcoatRoughness: 0.45 }), { ...U, ...ball }, 'vessel-mix-lump-3', NOISE3 + LUMP,
    `vec3 bd = normalize(position), bt = normalize(abs(bd.y) > 0.95 ? cross(bd, vec3(1.0, 0.0, 0.0)) : cross(bd, vec3(0.0, 1.0, 0.0))), bb = cross(bd, bt); vec3 bp = vmix_ball(bd), b1 = vmix_ball(normalize(bd + bt * 0.035)), b2 = vmix_ball(normalize(bd + bb * 0.035)); vec3 objectNormal = normalize(cross(b1 - bp, b2 - bp)); if (dot(objectNormal, bd) < 0.0) objectNormal = -objectNormal;`,
    'vec3 transformed = bp; vO = bp;', 'uniform vec4 uBall; varying vec3 vO;',
    /* glsl */ `{ float f = vmix_sn2(vO.xz * 170.0 + vO.y * 120.0, 0.0), sm = uBall.y; vec3 c = uMix; c = mix(c, uDry, (1.0 - sm) * smoothstep(0.1, 0.7, f + vmix_sn2(vO.xy * 60.0, 0.0) * 0.5) * 0.55); c *= 1.0 + 0.03 * f; c = mix(c, c * c * 1.05, 0.30 * smoothstep(0.0, -uBall.x * 0.8, vO.y)); diffuseColor.rgb = c * mix(1.0, uShade, 0.6); }`,
    'float roughnessFactor = mix(0.92, 0.50, uBall.y) - 0.18 * uGloss;',
    /* glsl */ `{ vec2 q = vO.xz * 420.0 + vO.y * 300.0; float s = mix(0.22, 0.045, uBall.y); normal = normalize(normal + (normalMatrix * vec3(vmix_sn2(q, 0.0), vmix_sn2(q + 31.0, 0.0), vmix_sn2(q + 57.0, 0.0))) * s); }`,
    'totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * 0.03;');
}
/** Gölge geçişi de aynı yer değiştirmeyi görsün (yoksa 1 m'lik birim küre gölge atar) */
export function lumpDepth(ball: Uniforms) { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = s => { Object.assign(s.uniforms, ball); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${NOISE}${NOISE3}${LUMP}`).replace('#include <begin_vertex>', 'vec3 transformed = vmix_ball(normalize(position));'); }; m.customProgramCacheKey = () => 'vessel-mix-lump-depth-2'; return m; }
/** Kutupsal disk: xz birim daire, kenara doğru sıklaşan halkalar */
export function discGeometry(rings = 56, segs = 120) {
  const p: number[] = [0, 0, 0], ix: number[] = []; for (let i = 1; i <= rings; i++) { const t = i / rings, r = t < 0.9 ? t * 1.02 : 0.918 + (t - 0.9) * 0.82; for (let j = 0; j < segs; j++) { const a = (j / segs) * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let j = 0; j < segs; j++) ix.push(0, 1 + ((j + 1) % segs), 1 + j); for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) { const a = 1 + i * segs + j, b = 1 + i * segs + ((j + 1) % segs), c = a + segs, d = b + segs; ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); return g;
}
export function bandGeometry(rows = 8, segs = 96) { const p: number[] = [], ix: number[] = []; for (let i = 0; i <= rows; i++) for (let j = 0; j <= segs; j++) { const a = -Math.PI + (j / segs) * Math.PI * 2; p.push(Math.cos(a), i / rows, Math.sin(a) + (j === 0 ? -1e-6 : j === segs ? 1e-6 : 0)); } for (let i = 0; i < rows; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, c = a + segs + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(ix); return g; }
