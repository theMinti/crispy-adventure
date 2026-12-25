// İç mekân yüzey gölgelendiricisi: tek programda ahşap damarı, emaye + pas, çıplak metal, dokuma, atlas (kilim/dantel), karton, porselen, tuğla, saman, ambalaj, fayans.
import * as THREE from 'three';
import { uberMaterial } from '../shared/worldfx';

const VERT_PARS = /* glsl */`
attribute vec4 aLoc, aTex; varying vec4 vLoc; flat varying vec4 vTex; varying vec2 vInst; varying float vPaint; varying vec3 vLn;`;
// Örnek rengi: rgb = boya, a = tohum + (açıksa 1). Köşe rengi karekök kodlu.
const VERT = /* glsl */`
vLoc = vec4(aLoc.xyz * 4., aLoc.w); vTex = vec4(aTex.x, aTex.yzw * aTex.yzw * (2.55 / 65025.)); vPaint = aMat.w; vLn = normal; /* model ekseninde: dünya normali dönük eşyada yanlış yüzü seçer */ vInst = vec2(0., .5);
#ifdef USE_BATCHING_COLOR
{ vec4 bc = getBatchingColor(getIndirectIndex(gl_DrawID)); vInst = vec2(step(1., bc.a), fract(bc.a)); vColor = vec4(color.rgb * color.rgb * mix(vec3(1.), bc.rgb, step(.5, aMat.w)), 1.); }
#endif`;

/*
 * Ahşap: three.js examples/jsm/materials/WoodNodeMaterial.js (three.js authors, MIT) içindeki woodCenter / spaceWarp / woodRings /
 * woodDetail / softLightMix zincirinin GLSL'e uyarlaması. Değişenler: MaterialX gürültüsü yerine ortak uNoise dokusu, 27 örnekli voronoi
 * hücreleri yerine gürültünün B kanalı, bulanıklık fwidth ile, renkler köşe renginden. Parametreler 'teak'/'walnut' önayarlarının karışımı.
 */
const WOOD = /* glsl */`
vec3 siN3(vec3 p){ vec2 q = p.xy + p.z * vec2(.371, .613); return vec3(texture2D(uNoise, q).r, texture2D(uNoise, q.yx * 1.13 + .41).r, texture2D(uNoise, q + .77).r); }
vec2 siWarp(vec2 xy, float z, float k, float sxy, float sz, float len){ return xy + (siN3(vec3(xy * sxy, z * sz) * .3).xy - .5) * k * normalize(xy + 1e-4); }
vec3 siSoftLight(float t, vec3 a, vec3 b){ vec3 s = 1. - (1. - b) * (1. - a); return (1. - t) * a + t * ((1. - a) * b * a + a * s); }
vec3 siWood(vec3 L, float sd, vec3 col, float px, out float grain){
  vec3 p = vec3(L.y + .16 + sd * .3, L.z + (sd - .5) * .5, L.x + sd * 9.);            // tahta, gövde merkezinden kaçık kesilir; damar = z
  float ctr = clamp(length(p.xy), 0., 1.) * 1.08;                                     // woodCenter
  vec2 w = siWarp(siWarp(p.xy, p.z, ctr, .4, .5, ctr), p.z, .05, 4., .5, ctr);          // spaceWarp × 2 (büyük, küçük)
  float d = length(w); d += (texture2D(uNoise, vec2(d * .9, sd)).r - .5) * .03;       // ringSizeVariance
  float r = fract(d * 33.), sharp = min(smoothstep(0., .1, r), 1. - smoothstep(.1, 1., r)); // woodRings
  float blur = clamp(px * 33. * 1.6, 0., 1.); float rings = mix(sharp, .42, blur);
  float cells = texture2D(uNoise, vec2(p.z * .35, (w.x + w.y) * 5.)).b;               // cellStructure (uzamış gözenek)
  float det = texture2D(uNoise, vec2(p.z * .22, d * 1.7 + sd)).r;                     // woodDetail
  grain = rings; float lm = smoothstep(.12, .42, dot(col, vec3(.33))); vec3 base = mix(col * mix(.5, .8, lm), col * mix(1.18, 1.05, lm), rings);
  return siSoftLight(.7, siSoftLight(.4, base, vec3(smoothstep(.12, .45, cells) * (1. - .3 * lm) + .3 * lm)), vec3(det * mix(1.15, .8, lm) + .25 * lm));
}`;

const FRAG_PARS = /* glsl */`
varying vec4 vLoc; flat varying vec4 vTex; varying vec2 vInst; varying float vPaint; varying vec3 vLn; uniform sampler2D uAtlas;
float siMed(vec3 e){ return max(min(e.x, e.y), min(max(e.x, e.y), e.z)); }
vec4 siAtlas(vec3 L, vec3 H, float cell){ // en ince eksen atılır; uzun eksen = desen boyu
  vec2 a = H.y <= min(H.x, H.z) ? vec2(L.z / H.z, L.x / H.x) : H.x <= H.z ? -vec2(L.z / H.z, L.y / H.y) : vec2(L.x / H.x, L.y / H.y);
  vec2 s = H.y <= min(H.x, H.z) ? H.zx : H.x <= H.z ? H.zy : H.xy; if (s.y > s.x) a = a.yx;
  vec2 u = clamp(a * .5 + .5, .006, .994); float c = floor(cell * 8.); return texture2D(uAtlas, (vec2(mod(c, 2.), floor(c * .5)) + u * vec2(1., 1.)) * vec2(.5, .25)); }
${WOOD}`;

const FRAG = /* glsl */`
{
  int ty = int(vTex.x + .5); vec3 L = vLoc.xyz, H = vTex.yzw; float sd = vLoc.w, is = vInst.y; vec3 col = diffuseColor.rgb; float px = length(fwidth(vWfx)) * .7;
  float ed = max(siMed(H - abs(L)), 0.), up = smoothstep(.6, .9, vWn.y);
  vec2 q = up > .5 ? vWfx.xz : vec2(vWfx.x + vWfx.z, vWfx.y); vec4 nA = texture2D(uNoise, q * .37 + is), nB = texture2D(uNoise, q * 1.9 + is * 3.);
  float wear = exp(-ed / (.007 + px * .35)), dust = .5; vec3 rust = mix(vec3(.085, .034, .017), vec3(.19, .085, .036), nB.g);
  if (ty == 1) { float gr; vec3 w = siWood(L, sd, col, px, gr);
    if (vPaint > .5) { float fl = smoothstep(.57, .64, nA.r * .55 + nB.r * .45 + wear * .13); col = mix(col * (.86 + .2 * nB.r) * (.94 + .06 * gr), siWood(L, sd, vec3(.2, .135, .08), px, gr), fl); } // boyalı ahşap: pul pul dökülmüş
    else col = mix(w, w * 1.45 + .015, wear * .55);
    siRough = clamp(siRough - gr * .08 + nA.g * .12, .1, 1.);
    float ring = abs(length(fract(vWfx.xz * .9 + is) - .5) - .07); col *= 1. - .3 * up * (1. - smoothstep(.004, .012 + px, ring)) * step(.55, nA.r); } // bardak izi
  else if (ty == 2) { float low = 1. - smoothstep(0., .5, vWfx.y); float v = nA.r * .6 + nB.r * .4; float chip = smoothstep(.635, .665, v + wear * .16 + low * .035 + is * .05); float halo = smoothstep(.53, .68, v + wear * .16 + low * .06 + is * .05);
    float drip = texture2D(uNoise, vec2((vWfx.x + vWfx.z) * 1.3 + is, vWfx.y * .05)).g; col *= 1. - vec3(.1, .2, .3) * smoothstep(.55, .85, drip) * (1. - up) * .8; // sızıntı izi
    col = mix(col, col * vec3(.74, .55, .38), halo * .55); col = mix(col, rust, chip); siRough = mix(siRough, .95, chip); siMetal *= 1. - chip; col = mix(col, col * 1.12 + .01, wear * (1. - chip) * .5); }
  else if (ty == 3) { float rs = smoothstep(.5, .68, nA.r * .5 + nB.r * .5 + (is - .5) * .1); float br = texture2D(uNoise, vec2(L.x * .4 + L.z * .4 + sd, L.y * 9.)).g; col *= .82 + .36 * br; col = mix(col, rust, rs * .8); siRough = mix(siRough, .95, rs); siMetal *= 1. - rs * .85; col = mix(col, col * 1.5 + .02, wear * (1. - rs) * .6); }
  else if (ty == 4) { // dokuma: çözgü/atkı üst-alt geçişi, tüylenme, solma (bu proje için)
    vec2 t = (abs(vWn.y) > .6 ? L.xz : abs(vLn.x) > abs(vLn.z) ? L.zy : L.xy) * 125.; vec2 c = floor(t), f = fract(t) - .5; float ov = mod(c.x + c.y, 2.); float th = ov > .5 ? cos(f.y * 3.1) * (.75 + .25 * cos(f.x * 3.1)) : cos(f.x * 3.1) * (.75 + .25 * cos(f.y * 3.1));
    col *= mix(.62 + .55 * th + .1 * ov, .97, clamp(px * 90., 0., 1.)); col *= .8 + .42 * nA.r; col = mix(col, vec3(dot(col, vec3(.35))) * vec3(1.1, 1.02, .9), up * .25 * nA.g); float stn = smoothstep(.62, .66, nA.r * .75 + nB.r * .25 + is * .03); col *= 1. - vec3(.35, .42, .5) * stn; dust = .25; siRough = .97; }
  else if (ty == 5) { vec4 a = siAtlas(L, H, sd); if (sd > .74 && sd < .87 && a.a < .45) discard; col *= a.rgb; col *= .74 + .5 * nA.r; col = mix(col, vec3(dot(col, vec3(.33))) * vec3(1.12, 1., .84), .25 * nB.r); float stn = smoothstep(.63, .67, nA.r * .8 + nB.g * .2); if (sd < .85) col *= 1. - vec3(.3, .38, .45) * stn; dust = .2; }
  else if (ty == 6) { float tape = max(step(abs(L.z), .03) * step(.02, H.z - .06), 0.); float seam = up * (1. - smoothstep(.002, .004 + px, abs(L.x))); float damp = smoothstep(.12, .0, vWfx.y + (nB.r - .5) * .16);
    col *= .9 + .12 * sin(L.y * 420.) * clamp(1. - px * 260., 0., 1.); col *= .82 + .35 * nA.r; col = mix(col, col * 1.35 + .03, tape * .6 * step(.12, H.y)); siRough = mix(siRough, .35, tape * .6 * step(.12, H.y)); col *= 1. - .5 * seam; col *= 1. - vec3(.35, .4, .45) * damp; col = mix(col, col * 1.3, wear * .35); }
  else if (ty == 7) { float dr = texture2D(uNoise, vec2((L.x + L.z) * 1.6 + is, vWfx.y * .09)).g; float gr2 = smoothstep(.5, .8, nA.r * .6 + dr * .5) ; col *= 1. - vec3(.22, .36, .55) * gr2; col *= 1. - vec3(.3, .4, .5) * smoothstep(.3, 0., vWfx.y + (nB.r - .5) * .2) * .6; float cr = abs(nA.r - .52); col *= 1. - .5 * (1. - smoothstep(.0, .004 + px * .3, cr)) * step(.6, nB.b); siRough = mix(siRough, .8, gr2); }
  else if (ty == 8) { vec2 b = up > .5 ? L.xz : vec2(abs(vLn.x) > abs(vLn.z) ? L.z : L.x, L.y); b /= vec2(.24, .085); b.x += .5 * mod(floor(b.y), 2.); vec2 c = floor(b), f = abs(fract(b) - .5); float n = texture2D(uNoise, c * .137 + .05).a; float mo = smoothstep(.44, .47, f.x + (nB.g - .5) * .05) + smoothstep(.40, .46, f.y + (nB.g - .5) * .05); col *= .72 + .55 * n; col = mix(col, vec3(.21, .19, .165) * (.7 + .6 * nB.r), clamp(mo, 0., 1.) * clamp(1.3 - px * 14., .2, 1.)); col *= .8 + .4 * nA.r; }
  else if (ty == 9) { float s = texture2D(uNoise, vec2(L.x * .7 + sd, (L.y + L.z) * 7.)).g, s2 = texture2D(uNoise, vec2(L.y * 5. + L.z * 6., L.x * .9 + sd)).r; col *= .45 + .95 * s * s2 * 1.6; }
  else if (ty == 10) { // markasız ambalaj: renk bandı, açık etiket, sahte yazı satırları
    float bV = L.y / max(H.y, .01), bH = (abs(vLn.x) > abs(vLn.z) ? L.z / max(H.z, .01) : L.x / max(H.x, .01)); if (H.x < .001) bH = 0.; float k = fract(sd * 7.3), side = 1. - up; vec3 alt = mix(vec3(.62, .58, .48), col.gbr * .8, step(.55, k)); float aa = px / max(H.y, .02);
    float band = smoothstep(-aa, aa, bV - mix(-.1, .35, k)) * smoothstep(-aa, aa, mix(.55, .82, k) - bV); col = mix(col, alt, band * side * .85); float tx = step(.45, fract(bH * 4.3 + sd * 9.)) * step(abs(bH), .7) * step(.5, fract(bV * 4.)) * step(bV, -.15) * step(-.8, bV); col = mix(col, alt, tx * side * .55 * clamp(1. - aa * 5., 0., 1.)); col *= .84 + .3 * nB.r; }
  else if (ty == 11) { vec2 b = up > .5 ? L.xz : vec2(abs(vLn.x) > abs(vLn.z) ? L.z : L.x, L.y); b /= .11; vec2 f = abs(fract(b) - .5); float n = texture2D(uNoise, floor(b) * .173 + .03).a; float g = smoothstep(.45, .47 + px * 3., max(f.x, f.y)); col *= .86 + .2 * n; col *= n > .94 ? .6 : 1.; col = mix(col, vec3(.16, .14, .115), g * .75); col *= 1. - vec3(.2, .3, .42) * smoothstep(.48, .75, nA.r); siRough = mix(siRough, .9, g); }
  else if (ty == 12) { col *= .75 + .5 * nB.r; col = mix(col, vec3(.16, .13, .1), .35 * nA.r); }
  else col = mix(col, col * 1.15, wear * .5);
  col = mix(col, vec3(.235, .215, .18), up * dust * smoothstep(.36, .7, nA.r * .55 + nB.r * .45) * .58); siRough = mix(siRough, .95, up * dust * .6); // toz
  diffuseColor = vec4(col, 1.); siEmis *= vInst.x;
}`;

/* Saydam ağ: cam, alev, kor, ekran, su, buhar. Karıncalanma için random(): lygia generative/random.glsl 'RANDOM_SINLESS' dalı (P. Gonzalez Vivo, David Hoskins, Inigo Quilez — MIT, © 2014 David Hoskins). */
const FX_VERT = /* glsl */`${VERT}
if (vInst.x < .5 && vTex.x > .5 && vTex.x < 5.5 && abs(vTex.x - 4.) > .5) transformed = vec3(0.);
`;
const FX_PARS = /* glsl */`
varying vec4 vLoc; flat varying vec4 vTex; varying vec2 vInst; varying float vPaint;
float siRandom(vec2 st){ vec3 p3 = fract(vec3(st.xyx) * vec4(443.897, 441.423, .0973, .1099).xyz); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`;
const FX_FRAG = /* glsl */`
{
  int ty = int(vTex.x + .5); vec3 L = vLoc.xyz, H = max(vTex.yzw, vec3(.001)); float is = vInst.y, t = uTime + is * 40. + vLoc.w * 9.; vec3 col = diffuseColor.rgb; float a = 1.;
  if (ty == 0) { float n = texture2D(uNoise, vec2(vWfx.x + vWfx.z, vWfx.y) * .5 + is).r; float stp = smoothstep(.02, .0, abs(fract((L.x + L.z + L.y * .6) * 1.1 + is) - .5) - .07); a = .05 + .13 * smoothstep(.5, .8, n) + .07 * stp; col = mix(vec3(.24, .28, .28), vec3(.25, .22, .18), n); siRough = .12 + n * .4; }
  else if (ty == 1) { vec2 u = L.xy / H.xy * .5 + vec2(.5, .5); float n = texture2D(uNoise, vec2(u.x * .16 + vLoc.w, u.y * .13 - t * .55)).r * .6 + texture2D(uNoise, vec2(u.x * .4, u.y * .3 - t * 1.1)).g * .4; float w = (1. - u.y) * (.5 + .5 * sin(u.x * 3.14159)); float f = smoothstep(.0, .35, w * 1.35 - (1. - n) * .85 - abs(u.x - .5) * .5); a = f; col = mix(mix(vec3(.75, .12, .015), vec3(1., .42, .06), smoothstep(.15, .6, f)), vec3(1., .82, .4), smoothstep(.65, 1., f)); if (vPaint > .5) col = mix(vec3(.05, .16, .75), vec3(.35, .6, 1.), f); siEmis = 1.; }
  else if (ty == 2) { float n = texture2D(uNoise, vWfx.xz * 1.7 + vWfx.y + vec2(t * .02, 0.)).r; col *= .35 + 1.5 * smoothstep(.3, .75, n) * (.8 + .2 * sin(t * 5. + n * 9.)); siEmis = .8; }
  else if (ty == 3) { vec2 u = L.zy / H.zy; if (H.x > H.z) u = L.xy / H.xy; float n = siRandom(floor(u * vec2(150., 110.)) + floor(t * 24.)); float bar = smoothstep(.25, .0, abs(fract(u.y * .5 - t * .23) - .5)); n = mix(n, .5, clamp(length(fwidth(u)) * 9. - .35, 0., .55)); float e = length(max(abs(u) - .72, 0.)); float txt = step(.5, fract(u.y * 7.)) * step(siRandom(vec2(floor(u.y * 7.), 3.)), .8) * step(u.x, siRandom(vec2(floor(u.y * 7.), 1.)) * 1.2 - .3) * step(-.8, u.x); if (vPaint > .5) col = vec3(.05, .28, .12) * .3 + vec3(.2, .8, .35) * txt * step(.3, fract(u.x * 11.)); else col = vec3(.62, .72, .85) * (.12 + n * .75 + bar * .22); col *= 1. - smoothstep(.1, .3, e) * .8; siEmis = .3 * (.9 + .1 * sin(t * 31.)); }
  else if (ty == 4) { float n = texture2D(uNoise, vWfx.xz * .6 + t * .006).r; a = .72; col *= .8 + .5 * n; siRough = .06; }
  else { vec2 u = L.xy / H.xy; float n = texture2D(uNoise, vec2(u.x * .12, u.y * .1 - t * .16) + vLoc.w).r; a = smoothstep(.45, .8, n) * (1. - dot(u, u)) * .5; a = max(a, 0.); col = vec3(.6); }
  diffuseColor = vec4(col, clamp(a, 0., 1.));
}`;

export function solidMaterial(atlas: THREE.Texture): THREE.MeshStandardMaterial {
  return uberMaterial({ grime: .45, weather: false, cut: 1.2, key: 'interior', uniforms: { uAtlas: { value: atlas } }, vertPars: VERT_PARS, vertMain: VERT, fragPars: FRAG_PARS, fragColor: FRAG });
}
export function fxMaterial(): THREE.MeshStandardMaterial {
  return uberMaterial({ grime: 0, weather: false, cloud: false, cut: 1.2, key: 'interiorFx', vertPars: VERT_PARS, vertMain: FX_VERT, fragPars: FX_PARS, fragColor: FX_FRAG, params: { transparent: true, depthWrite: false, side: THREE.DoubleSide } });
}
