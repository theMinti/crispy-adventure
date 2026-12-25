// Sokak nesnesi ve araç gölgelendiricileri: solmuş vernik + pas yayılması + kir, bez dalgası, dörtlü flaşör, cam, akan su.
// Örnek başına veri (renk, pas, kir, kan, yaprak, açık, alarm, çatlak) `uInst` dokusundan okunur: örnek başına 3 teksel.
import * as THREE from 'three';
import { env } from '../shared/env';
import { applyWorldFx } from '../shared/worldfx';
import { makeAtlas } from './atlas';

export const INST_W = 768; // 256 örnek × 3 teksel genişlik
export interface StreetUniforms extends Record<string, THREE.IUniform> { uInst: THREE.IUniform<THREE.DataTexture>; uAtlas: THREE.IUniform<THREE.Texture>; uPower: THREE.IUniform<number>; uWater: THREE.IUniform<number> }

// Kaynak: "Cellular noise (Worley noise) in 2D" — https://github.com/stegu/webgl-noise (src/cellular2D.glsl)
// Copyright (c) Stefan Gustavson 2011-04-19 — MIT. Uyarlama: adlar değişti, makrolar sabite açıldı, mod289/permute sadeleştirildi.
const CELLULAR = /* glsl */`
vec3 stM289(vec3 x){ return x - floor(x * (1. / 289.)) * 289.; } vec2 stM289(vec2 x){ return x - floor(x * (1. / 289.)) * 289.; } vec3 stM7(vec3 x){ return x - floor(x * (1. / 7.)) * 7.; }
vec3 stPerm(vec3 x){ return stM289((34. * x + 1.) * x); }
vec2 stCell(vec2 P){
  const float K = .142857142857, Ko = .428571428571; vec2 Pi = stM289(floor(P)), Pf = fract(P);
  vec3 oi = vec3(-1., 0., 1.), of = vec3(-.5, .5, 1.5), px = stPerm(Pi.x + oi);
  vec3 p = stPerm(px.x + Pi.y + oi), ox = fract(p * K) - Ko, oy = stM7(floor(p * K)) * K - Ko, dx = Pf.x + .5 + ox, dy = Pf.y - of + oy, d1 = dx * dx + dy * dy;
  p = stPerm(px.y + Pi.y + oi); ox = fract(p * K) - Ko; oy = stM7(floor(p * K)) * K - Ko; dx = Pf.x - .5 + ox; dy = Pf.y - of + oy; vec3 d2 = dx * dx + dy * dy;
  p = stPerm(px.z + Pi.y + oi); ox = fract(p * K) - Ko; oy = stM7(floor(p * K)) * K - Ko; dx = Pf.x - 1.5 + ox; dy = Pf.y - of + oy; vec3 d3 = dx * dx + dy * dy;
  vec3 d1a = min(d1, d2); d2 = max(d1, d2); d2 = min(d2, d3); d1 = min(d1a, d2); d2 = max(d1a, d2);
  d1.xy = (d1.x < d1.y) ? d1.xy : d1.yx; d1.xz = (d1.x < d1.z) ? d1.xz : d1.zx; d1.yz = min(d1.yz, d2.yz); d1.y = min(d1.y, d1.z); d1.y = min(d1.y, d2.x);
  return sqrt(d1.xy);
}`;

// Kaynak: LYGIA `lighting/common/schlick.glsl` ve `lighting/pbrClearCoat.glsl` — https://github.com/patriciogonzalezvivo/lygia
// Patricio Gonzalez Vivo, Prosperity Public License 3.0.0 (yalnız ticari olmayan). Uyarlama: vernik Fresnel'i, alt katmanın (1-Fc) ile
// zayıflatılması ve vernik lobunun ×3 kazancı alındı; ortam haritası yerine env gök/yer renginden kurulan ucuz yansıma konuldu.
const CLEARCOAT = /* glsl */`
float stSchlick(float f0, float f90, float VoH){ return f0 + (f90 - f0) * pow(1. - VoH, 5.); }
/* bu proje için yazıldı: gök kubbe + ufuk çizgisindeki bina/ağaç lekesi */
vec3 stSky(vec3 r, float acc){ float tree = texture2D(uNoise, vec2(atan(r.z, r.x) * .32, .37)).r; float h = smoothstep(.02, .1, r.y - (tree - .32) * .55); vec3 up = uSkyColor * mix(1.3, .5, clamp(r.y, 0., 1.)) + uSunColor * .35 * pow(max(dot(r, uSunDir), 0.), 6.);
  return mix(uGroundColor * .45, up, h) * mix(.15, 1., acc); }
vec3 stCoat(vec3 lit, vec3 p, vec3 n, float coat, float rough){
  vec3 V = normalize(cameraPosition - p); float NoV = clamp(dot(n, V), 0., 1.); float Fc = stSchlick(.04, 1., NoV) * coat; vec3 R = reflect(-V, n);
  return lit * (1. - Fc) + stSky(R, texture2D(uLight, p.xz / uN).a) * Fc * 3. * (1. - rough * .75);
}`;

const VERT_PARS = /* glsl */`
attribute vec4 aFx; attribute vec2 aUv; uniform highp sampler2D uInst;
flat varying float vKind; varying vec4 vFx; varying vec2 vUvS; flat varying vec4 vI0, vI1, vI2; varying vec3 vNl; varying vec3 vVp;
vec4 stInst(float i, int k){ int j = int(i) * 3 + k; return texelFetch(uInst, ivec2(j % ${INST_W}, j / ${INST_W}), 0); }`;
/** Rüzgâr: faz dünya konumuna bağlı sinüs toplamı; genlik aFx.y (m). Bu proje için yazıldı. */
const CLOTH = /* glsl */`
{ float stId = getIndirectIndex(gl_DrawID); float kd = floor(aFx.x * 255. + .5);
  if (kd == 2.) { vec3 wp = (batchingMatrix * vec4(position, 1.)).xyz; float t = uTime * (2.2 + 2.6 * uWind.z), ph = aFx.z * 40.;
    float along = dot(wp.xz, uWind.xy), s1 = sin(along * 2.1 - t + ph), s2 = sin(along * 4.7 + wp.y * 3.1 - t * 1.9 + ph * 1.7), s3 = sin(dot(wp, vec3(3.3, 1.1, 2.7)) + t * .6 + ph);
    float gust = .35 + .65 * texture2D(uNoise, wp.xz * .004 - uWind.xy * uTime * .02).r * 1.6; float a = aFx.y * (.25 + uWind.z * 1.1) * gust;
    vec3 d = vec3(uWind.x, 0., uWind.y) * a * (.55 + .45 * s1 + .18 * s2) + vec3(-uWind.y, 0., uWind.x) * a * .22 * s3 + vec3(0., a * .3 * abs(s1), 0.);
    transformed += transpose(mat3(batchingMatrix)) * d; } }`;

const FRAG_PARS = /* glsl */`
flat varying float vKind; varying vec4 vFx; varying vec2 vUvS; flat varying vec4 vI0, vI1, vI2; varying vec3 vNl; varying vec3 vVp;
uniform sampler2D uAtlas; uniform float uPower, uWater; float stCoatK; float stBump;
float stH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
${CELLULAR}${CLEARCOAT}
vec2 stUv(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > .7 ? p.xz : (a.x > a.z ? p.zy : p.xy); }
/* dökülmüş yaprak: hücre başına bir döndürülmüş mercek. rgb renk, a örtü */
vec4 stLeaf(vec2 q, float k){ vec4 o = vec4(0.); for (int i = 0; i < 2; i++) { vec2 u = q * (i == 0 ? 7. : 9.5) + float(i) * 17.3, c = floor(u), f = fract(u) - .5; float h = stH(c); if (h < k) { float a = stH(c + 3.1) * 6.283; f -= (vec2(stH(c + 7.7), stH(c + 1.9)) - .5) * .35; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; float l = length(vec2(f.x, abs(f.y) + .16)); float m = 1. - smoothstep(.27, .33, l); float r = stH(c + 5.5); vec3 lc = r < .4 ? vec3(.24, .13, .04) : (r < .75 ? vec3(.15, .07, .03) : vec3(.3, .2, .05)); o = mix(o, vec4(lc * (.7 + .6 * stH(c + 9.)) * (1. - .35 * smoothstep(.03, .0, abs(f.y))), 1.), m); } } return o; }
/* pas katmanı. d: pas isteği 0..1; döner: x pas, y kabarmış boya halkası, z akıntı */
vec3 stRust(vec2 q, float d, float side){
  float f0 = texture2D(uNoise, q * .33).r * .62 + texture2D(uNoise, q * 1.45 + .21).g * .38, c = 0.; vec2 w = stCell(q * 11.); f0 += (.5 - w.x) * .1; float th = mix(.86, .4, d);
  float m = smoothstep(th, th + .035, f0), ring = smoothstep(th - .055, th - .01, f0) * (1. - m);
  if (side > .5) for (int i = 1; i <= 3; i++) { float y = float(i) * .085; float g = texture2D(uNoise, (q + vec2(0., y)) * .33).r * .62 + texture2D(uNoise, (q + vec2(0., y)) * 1.45 + .21).g * .38; c = max(c, smoothstep(th, th + .06, g) * (1. - float(i) * .24)); }
  c *= smoothstep(.35, .75, texture2D(uNoise, vec2(q.x * 3.1, q.y * .16)).g); return vec3(m, ring, c * (1. - m)); }
vec3 stRustCol(vec2 q){ float a = texture2D(uNoise, q * 2.3).g, b = texture2D(uNoise, q * 6.1 + .4).r; return mix(mix(vec3(.05, .022, .014), vec3(.15, .05, .022), smoothstep(.3, .62, a)), vec3(.27, .105, .038), smoothstep(.52, .74, b) * .65); }`;

const FRAG_COLOR = /* glsl */`
stCoatK = 0.; stBump = 0.;
{ vec3 col = diffuseColor.rgb; vec3 tint = vI0.rgb; float rustA = vI0.a, dirt = vI1.x, seed = vI1.y, blood = vI1.z, leaf = vI1.w; vec3 n = normalize(vNl); float up = n.y, side = step(abs(up), .7);
  vec2 q = stUv(vObj, n) + seed * vec2(13.7, 5.1); vec4 nA = texture2D(uNoise, q * .35 + .1), nB = texture2D(uNoise, q * 1.7), nS = texture2D(uNoise, vec2(q.x * 2.3, q.y * .11)); vec4 at = texture2D(uAtlas, vUvS); float dirtK = 1.;
  if (vKind == 1.) { /* araç boyası */
    float fr = vFx.y * 16. - 8.; vec3 base = mix(tint, col, vFx.w); if (vFx.w < .5 && fract(seed * 7.31) < .2 && vObj.x > fr && fr > -7.) base = mix(vec3(.17, .16, .15), tint.brg * .8 + .05, step(.1, fract(seed * 7.31))); /* başka renkten takılmış çamurluk */
    float fade = fract(seed * 3.77) * .7 + .3; float chalk = smoothstep(.42, .62, nA.r + .16 * max(up, 0.) + .06 * nB.g) * fade; float g = dot(base, vec3(.3, .59, .11));
    base = mix(base, mix(vec3(g), base, .72) * 1.12 + .018, chalk * (.3 + .4 * max(up, 0.))); base *= .94 + .12 * nB.r;
    float want = rustA * (.5 + .55 * smoothstep(.62, .22, vObj.y)) + vFx.z * (.2 + rustA * .45); vec3 r = stRust(q, clamp(want, 0., 1.), side);
    col = mix(base, base * .55 + vec3(.05, .025, .012), r.z * .75); col = mix(col, base * 1.15 + .03, r.y * .55); col = mix(col, stRustCol(q), r.x); siRough = mix(mix(.3, .72, chalk), .96, max(r.x, r.z * .5)); siMetal = 0.; stCoatK = (1. - r.x) * (1. - .7 * chalk) * (1. - .6 * r.z); stBump = r.y * .6 - r.x * .5;
  } else if (vKind == 2.) { if (vFx.w > .8) col = at.rgb; else if (vFx.w > .3) col *= tint; col *= .8 + .3 * nB.g; col = mix(col, vec3(.1, .08, .06), smoothstep(.56, .75, nA.r) * .5 * dirt); siRough = .95; dirtK = .4; }
  else if (vKind == 3.) { float on = min(vI2.x, 1.) * uPower * smoothstep(.12, .4, uNight); if (vI2.x > 1.5) on *= .12 + .88 * step(.42, texture2D(uNoise, vec2(uTime * .21, seed)).r); siEmis = on * 2.2; col = mix(col * .75, col, on); siRough = .3; }
  else if (vKind == 4.) { float bl = vI2.y * step(.5, fract(uTime * 1.45)); siEmis = bl * 2.6; siRough = .25; col = mix(col, mix(vec3(1., .42, .06), col * 9., vFx.w), bl); stCoatK = .6; }
  else if (vKind == 5.) { siRough = .18; siMetal = .2; stCoatK = 1.; col *= .7 + .6 * nB.g; dirtK = .7; }
  else if (vKind == 6.) { col = mix(col, vec3(.12, .095, .07), clamp(dirt * (.25 + nB.r), 0., .75)); siRough = .92; }
  else if (vKind == 7.) { col = mix(col, col * tint * 1.6, vFx.w); vec3 r = stRust(q * 1.25, clamp(rustA * .7 + vFx.z * .8, 0., 1.), side); col = mix(col, col * .6 + vec3(.05, .022, .01), r.z * .7); col = mix(col, stRustCol(q), r.x); siRough = mix(siRough, .95, r.x); siMetal *= 1. - r.x; }
  else if (vKind == 8.) { col *= tint; col = mix(col, vec3(dot(col, vec3(.33))) * 1.15, .25 * nA.r); }
  else if (vKind == 9.) { /* yanmış sac: kurum, beyaz kül, turuncu ısı pası */
    float a = nA.r * .65 + nB.g * .35 + .12 * (vObj.y - .6); col = mix(vec3(.022, .02, .019), stRustCol(q) * 1.15, smoothstep(.47, .66, a) * .85); vec2 w = stCell(q * 6.); col = mix(col, vec3(.17, .16, .15), smoothstep(.62, .76, nA.r + .1 * up) * .6); col *= .75 + .5 * w.x; siRough = .97; siMetal = 0.; dirtK = .4; }
  else if (vKind == 10.) { float k = vI2.x * (.55 + .45 * sin(uTime * 3.1 + nB.r * 20.)); vec2 w = stCell(vObj.xz * 26.); float e = smoothstep(.55, .1, w.x); col = mix(col, vec3(1., .22, .03), vI2.x * e); siEmis = k * e * 2.2; siRough = 1.; }
  else if (vKind == 11.) { col = at.rgb; vec3 r = stRust(q * 1.3, clamp(rustA * .55 + vFx.z, 0., 1.), 1.); col = mix(col, mix(col, vec3(dot(col, vec3(.33))), .4) * 1.05, nA.r * .6); col = mix(col, col * .6 + vec3(.05, .02, .01), r.z * .6); col = mix(col, stRustCol(q), r.x); siEmis = vFx.w * vI2.x * uPower * smoothstep(.2, .5, uNight) * .45; }
  else { col *= mix(1., .72 + .5 * nS.g, side * .5 * dirt); }
  /* ortak: toz, çamur, kan, yaprak */
  float dust = dirt * dirtK * (.1 + (vKind == 1. ? .26 : .42) * smoothstep(.3, .9, up) * smoothstep(.3, .62, nA.r) + .22 * side * smoothstep(.55, .3, nS.g)); col = mix(col, vec3(.16, .128, .09), clamp(dust, 0., .7));
  float mud = dirt * dirtK * smoothstep(.72, .12, vObj.y + (nB.r - .5) * .9) * smoothstep(.36, .58, nA.r + .1); col = mix(col, vec3(.075, .054, .036), clamp(mud * 1.25, 0., .92)); float cov = max(dust, mud);
  if (blood > 0. && vKind != 3.) { vec3 bc = vec3(sin(seed * 91.) * vI2.w * .42, .7, cos(seed * 57.) * .8); float bd = distance(vObj * vec3(1., 1.25, 1.), bc); float m = smoothstep(.0, .06, (nA.r * .7 + nB.r * .3) * blood * 1.35 - bd * .85); float dr = smoothstep(.5, .6, nS.r) * side * smoothstep(1.0, .3, bd) * step(vObj.y, bc.y) * blood; m = max(m, dr * .85); col = mix(col, mix(vec3(.075, .008, .006), vec3(.035, .008, .006), nB.g), m * .93); siRough = mix(siRough, .45, m); stCoatK *= 1. - m; }
  if (leaf > 0. && up > .55 && vKind != 3. && vKind != 10.) { vec4 l = stLeaf(vObj.xz + seed * 9.3, leaf * (vKind == 2. ? .45 : 1.25) * smoothstep(.45, .62, nA.r)); col = mix(col, l.rgb, l.a); cov = max(cov, l.a); }
  siRough = mix(siRough, .95, cov); siMetal *= 1. - cov; stCoatK *= 1. - cov; stCoatK = min(1., stCoatK + uWet * .25 * step(.5, up)); diffuseColor.rgb = max(col, 0.); }`;

/** Bez için türev normali, pas kabarcığı için yükseklikten bükme. Yükseklik→normal: three `bumpmap_pars_fragment` (MIT) ile aynı yöntem (Mikkelsen 2010), burada elle. */
const FRAG_NORMAL = /* glsl */`#include <normal_fragment_maps>
if (vKind == 2.) { vec3 fn = normalize(cross(dFdx(vVp), dFdy(vVp))); normal = dot(fn, normalize(-vVp)) < 0. ? -fn : fn; }
else if (stBump != 0.) { vec3 sx = dFdx(vVp), sy = dFdy(vVp); vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float dt = dot(sx, R1); vec3 gr = sign(dt) * (clamp(dFdx(stBump), -1., 1.) * R1 + clamp(dFdy(stBump), -1., 1.) * R2) * .006; normal = normalize(abs(dt) * normal - gr); }`;
const after = (m: THREE.Material, f: (sh: { vertexShader: string; fragmentShader: string }) => void) => { const o = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { o.call(m, sh, r); f(sh); }; };
const vertMain = (odd: number) => /* glsl */`{ float stI = getIndirectIndex(gl_DrawID) * 2. + ${odd}.; vI0 = stInst(stI, 0); vI1 = stInst(stI, 1); vI2 = stInst(stI, 2); vKind = floor(aFx.x * 255. + .5); vFx = aFx; vUvS = aUv; vNl = normal; }`;
const VIEW = '#include <project_vertex>\nvVp = mvPosition.xyz;';

export function makeMaterials(count: number): { solid: THREE.MeshStandardMaterial; glass: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; u: StreetUniforms; setInst(i: number, k: number, x: number, y: number, z: number, w: number): void; grow(n: number): void } {
  const mk = (n: number) => { const h = Math.ceil(n * 3 / INST_W) + 1, t = new THREE.DataTexture(new Float32Array(INST_W * h * 4), INST_W, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const u: StreetUniforms = { uInst: { value: mk(count) }, uAtlas: { value: makeAtlas() }, uPower: { value: 1 }, uWater: { value: 1 } };
  const solid = applyWorldFx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), { uber: true, grime: .45, uniforms: u, objectNoise: false, cut: 1.65, key: 'street-solid', vertPars: VERT_PARS, vertMain: vertMain(0) + CLOTH, fragPars: FRAG_PARS, fragColor: FRAG_COLOR, fragLit: 'if (stCoatK > .01) outgoingLight = stCoat(outgoingLight, vWfx, normalize(vWn), stCoatK, siRough);' });
  after(solid, sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', VIEW); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', FRAG_NORMAL); });
  const glass = applyWorldFx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: 0, transparent: true, depthWrite: false }), {
    uber: true, grime: 0, weather: false, uniforms: u, cut: 1.65, key: 'street-glass', vertPars: VERT_PARS, vertMain: vertMain(1), fragPars: FRAG_PARS, fragColor: /* glsl */`
stCoatK = 0.; { float seed = vI1.y, dirt = vI1.x; vec2 uv = vUvS; float ed = min(min(uv.x, 1. - uv.x), min(uv.y, 1. - uv.y)); vec4 nn = texture2D(uNoise, uv * .37 + seed * 3.1 + vFx.y * 5.), nb = texture2D(uNoise, stUv(vObj, normalize(vNl)) * 1.3 + seed);
  if (vKind == 0.) { /* cam: kenarda toz, ön camda silecek yayı, çatlak ağı */
    float a = .5; vec3 c = diffuseColor.rgb; float dst = dirt * (.25 + .75 * smoothstep(.28, .0, ed)) * (.35 + nb.r); if (vFx.z > .5) { float w1 = length((uv - vec2(.3, -.1)) * vec2(1.5, 1.)), w2 = length((uv - vec2(.78, -.1)) * vec2(1.5, 1.)); dst *= mix(.25, 1., smoothstep(.72, .78, min(w1, w2))); }
    c = mix(c, vec3(.21, .18, .14), clamp(dst, 0., .8)); a = mix(a, .88, clamp(dst, 0., 1.)); float ck = 0.;
    if (vFx.z > .5 && fract(seed * 5.13 + vFx.y * 7.77) < vI2.z * 1.4) { vec2 o = vec2(fract(seed * 17.3 + vFx.y * 3.1), fract(seed * 29.1 + vFx.y)) * .6 + .2; vec2 d = (uv - o) * vec2(1.6, 1.); float r = length(d), an = atan(d.y, d.x); vec2 w = stCell(vec2(an * 2.6, log(r + .03) * 2.4) + seed * 11.); ck = smoothstep(.09, .02, w.y - w.x) * smoothstep(1.1, .15, r); ck = max(ck, smoothstep(.13, .02, r) * .8); }
    c = mix(c, vec3(.42, .46, .46), ck * .8); a = max(a, ck * .85); if (vI1.z > .25 && vFx.z > .5) { float b = smoothstep(.52, .64, nn.r + .1 * nb.g); c = mix(c, vec3(.06, .007, .006), b); a = max(a, b * .92); }
    if (vI1.w > 0. && vNl.y > .2) { vec4 l = stLeaf(vObj.xz + seed * 9.3, vI1.w * smoothstep(.35, .0, uv.y)); c = mix(c, l.rgb, l.a); a = max(a, l.a); }
    stCoatK = (1. - clamp(dst, 0., 1.)) * (1. - ck * .5); siRough = .16 + dst * .7; diffuseColor = vec4(c, a);
  } else if (vKind == 1.) { /* akan su ipi */
    float fl = texture2D(uNoise, vec2(uv.x * .35 + seed, uv.y * .3 + uTime * .9)).g, f2 = texture2D(uNoise, vec2(uv.x * .8, uv.y * .7 + uTime * 1.7)).r; float e = smoothstep(.0, .22, min(uv.x, 1. - uv.x)); diffuseColor = vec4(mix(vec3(.3, .37, .4), vec3(.75, .8, .82), smoothstep(.45, .65, fl)), uWater * e * (.35 + .5 * smoothstep(.35, .65, f2))); siRough = .08; stCoatK = .8;
  } else if (vKind == 2.) { /* yalak suyu */
    float t = uTime * uWater; vec2 c = uv - vec2(.5, .5); float rp = sin(length(c * vec2(3., 1.)) * 42. - t * 9.) * exp(-length(c) * 5.) * uWater; float nz = texture2D(uNoise, uv * .8 + t * .03).g; diffuseColor = vec4(vec3(.035, .05, .045) + rp * .05 + smoothstep(.6, .7, nz) * .02, .82); siRough = .08; stCoatK = 1.;
    vec4 l = stLeaf(vObj.xz + seed, .16); diffuseColor = mix(diffuseColor, vec4(l.rgb, 1.), l.a);
  } else { vec2 s = smoothstep(vec2(0.), vec2(.32), min(uv, 1. - uv)); float a = s.x * s.y; diffuseColor = vec4(vec3(.012, .011, .01), a * vFx.y * mix(1., .55, uNight) * (.75 + .35 * nb.r)); siRough = 1.; } }`,
    fragLit: 'if (stCoatK > .01) { outgoingLight = stCoat(outgoingLight, vWfx, normalize(vWn), stCoatK, siRough); }',
  });
  after(glass, sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', VIEW); });
  // Gölge geçişi: bez aynı biçimde kıpırdasın
  const depth = new THREE.MeshDepthMaterial(); depth.onBeforeCompile = sh => { sh.uniforms.uTime = env.uTime; sh.uniforms.uWind = env.uWind; sh.uniforms.uNoise = env.uNoise; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx; uniform float uTime; uniform vec3 uWind; uniform sampler2D uNoise;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${CLOTH}`); }; depth.customProgramCacheKey = () => 'street-depth';
  return { solid, glass, depth, u, setInst(i, k, x, y, z, w) { const j = (i * 3 + k) * 4, t = u.uInst.value; (t.image.data as Float32Array).set([x, y, z, w], j); t.needsUpdate = true; }, grow(n) { const o = u.uInst.value, t = mk(n); (t.image.data as Float32Array).set((o.image.data as Float32Array).subarray(0, Math.min((o.image.data as Float32Array).length, (t.image.data as Float32Array).length))); u.uInst.value = t; o.dispose(); } };
}
