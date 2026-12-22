// Araç gölgelendiricisi: parça hareketi (kule/namlu/teker/palet) köşe aşamasında; kamuflaj, kenar aşınması, çamur, yanık ve kor piksel aşamasında.
import * as THREE from 'three';
import { env } from '../shared/env';
import { applyWorldFx } from '../shared/worldfx';
import { FACTION } from '../../core/defs';
import { FACTIONS, type MapData } from '../../core/types';
import { LINK } from './kit';

const col = (h: string) => new THREE.Color(h);
/** grup başına 3 kamuflaj tonu (açık, orta, koyu) */
const PAL = [['#99926b', '#6f6c4a', '#474631'], ['#56614a', '#3b4431', '#252a20'], ['#8a6f4b', '#6b5a41', '#3d3a36']];

export const vehUniforms = {
  uPal: { value: PAL.flat().map(col) },
  uBand: { value: FACTIONS.map(f => col(FACTION[f].color)) },
  uMud: { value: col('#5b4a35') },
  uWinter: { value: 0 },
};
/** Harita iklimine göre çamur rengi, kış badanası. */
export function setVehicleBiome(map: MapData): void {
  const b = map.biome; vehUniforms.uMud.value.set(b === 'desert' ? '#a58a5e' : b === 'winter' ? '#77756f' : b === 'urban' ? '#5d564b' : '#5b4a35');
  vehUniforms.uWinter.value = b === 'winter' ? 1 : 0;
  const w = vehUniforms.uPal.value; PAL.flat().forEach((h, i) => { w[i].set(h); if (b === 'desert' && i < 3) w[i].lerp(new THREE.Color('#b39a6c'), 0.35); });
}

const ART_PARS = /* glsl */`
attribute vec4 aPart; attribute vec4 aEdge;
attribute vec4 iTurQ; attribute vec4 iTurP; attribute vec4 iArt; attribute vec4 iState; attribute vec4 iSus;
vec3 kulQ(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 kulRZ(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
vec3 kulRY(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }
vec3 kulRX(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
void kulArt(inout vec3 p, inout vec3 n){
  float tag = floor((aPart.x + .01) / 10.), pf = aPart.x - tag * 10., part = floor(pf + .01), flex = fract(pf + .01) - .01, rad = floor(aEdge.w) * .01, wk = smoothstep(0., 1., iState.z);
  if (tag > 7.5 && tag < 8.5 && wk > .02) { p = aPart.yzw; }                       // nişancı enkazda yok
  if (tag > 9.5 && tag < 10.5 && wk > 0.) { p.y = mix(p.y, .5 + (p.y - .5) * .38 + .12 * sin(p.x * 3.) , wk); p.x += wk * .25 * (p.y - .3); } // kafes ezildi
  if (part > 1.5 && part < 3.5) {                                                  // teker
    vec3 q = p - aPart.yzw; float roll = aPart.w < 0. ? iArt.y : iArt.z;
    if (tag > 6.5 && tag < 7.5) q.xy *= mix(1., .7, wk);                           // lastik yandı
    float a = -roll / rad; q = kulRZ(q, a); n = kulRZ(n, a);
    if (part > 2.5) { q = kulRY(q, -iArt.w); n = kulRY(n, -iArt.w); }
    p = q + aPart.yzw;
  } else if (part > 4.5) {                                                         // namlu: geri tepme + yükseliş
    vec3 q = p - aPart.yzw; q.x -= iTurP.w * rad; p = kulRZ(q, iArt.x) + aPart.yzw; n = kulRZ(n, iArt.x);
  }
  if (part > 3.5) { p = kulQ(iTurQ, p) + iTurP.xyz; n = kulQ(iTurQ, n); }          // kule
  if (flex > 0.) { float f = flex * flex; p.x += f * (iSus.x * 3.2 + sin(uTime * 2.3 + iState.w * 40.) * .05 * (1. + uWind.z * 2.)); p.z += f * (iSus.y * -3.2 + cos(uTime * 1.9 + iState.w * 23.) * .05 * (1. + uWind.z * 2.)); }
  if (part < .5 || part > 3.5) { vec3 c = vec3(0., .6, 0.); p = kulRX(kulRZ(p - c, iSus.x), iSus.y) + c; p.y += iSus.z; n = kulRX(kulRZ(n, iSus.x), iSus.y); } // yaylı kütle
}`;

const FRAG_PARS = /* glsl */`
varying vec3 vEdge; varying vec4 vA; flat varying vec4 vSt; flat varying float vLamp;
uniform vec3 uPal[9]; uniform vec3 uBand[3]; uniform vec3 uMud; uniform float uWinter;
vec3 kulGlow; float kulRoughAdd, kulSoot;

// --- 3B simplex gürültü: Ian McEwan / Ashima Arts (webgl-noise, npm glsl-noise). MIT. https://github.com/ashima/webgl-noise
vec3 kv289(vec3 x){ return x - floor(x * (1. / 289.)) * 289.; } vec4 kv289(vec4 x){ return x - floor(x * (1. / 289.)) * 289.; }
vec4 kvPerm(vec4 x){ return kv289(((x * 34.) + 1.) * x); }
float kvNoise(vec3 v){
  const vec2 C = vec2(1. / 6., 1. / 3.); const vec4 D = vec4(0., .5, 1., 2.);
  vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx), g = step(x0.yzx, x0.xyz), l = 1. - g, i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - D.yyy; i = kv289(i);
  vec4 p = kvPerm(kvPerm(kvPerm(i.z + vec4(0., i1.z, i2.z, 1.)) + i.y + vec4(0., i1.y, i2.y, 1.)) + i.x + vec4(0., i1.x, i2.x, 1.));
  float n_ = .142857142857; vec3 ns = n_ * D.wyz - D.xzx; vec4 j = p - 49. * floor(p * ns.z * ns.z), x_ = floor(j * ns.z), y_ = floor(j - 7. * x_);
  vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1. - abs(x) - abs(y), b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw), s0 = floor(b0) * 2. + 1., s1 = floor(b1) * 2. + 1., sh = -step(h, vec4(0.));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww; vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
  vec4 nm = 1.79284291400159 - .85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)); p0 *= nm.x; p1 *= nm.y; p2 *= nm.z; p3 *= nm.w;
  vec4 m = max(.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.); m = m * m; return 42. * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
// --- Worley F1/F2: LYGIA generative/worley.glsl (Patricio Gonzalez Vivo, Prosperity 3.0.0 — ticari olmayan), kısaltıldı; karma: David Hoskins (MIT)
vec3 kvRnd3(vec3 p){ p = fract(p * vec3(443.897, 441.423, .0973)); p += dot(p, p.yzx + 19.19); return fract((p.xxy + p.yzz) * p.zyx); }
vec2 kvWorley(vec3 p){ vec3 n = floor(p), f = fract(p); float a = 1., b = 1.; for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 g = vec3(i, j, k); float d = distance(g + kvRnd3(n + g), f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b); }
// --- Kara cisim rengi: LYGIA color/space/k2rgb.glsl (Patricio Gonzalez Vivo, Prosperity 3.0.0 — ticari olmayan), t<6500K dalı
vec3 kvBlackbody(float t){ float p = pow(t, -1.5), l = log(t); vec3 c = clamp(vec3(220000. * p + .5804, .3923 * l - 2.4431, .7615 * l - 5.681), 0., 1.); return t < 1000. ? c * t / 1000. : c; }

vec3 kulCamo(vec3 p, float fac, float seed){
  vec3 q = p + seed * 37.;
  if (fac < .5) {                                                                  // Meridyen: basamaklı iri blok
    vec3 b = floor(q / .24 + .001) * .24; float n = kvNoise(b * vec3(.52, .8, .62)), m = kvNoise(b * vec3(.8, 1., .9) + 9.);
    vec3 c = uPal[0]; c = mix(c, uPal[1], step(.05, n)); return mix(c, uPal[2], step(.46, m));
  }
  if (fac < 1.5) {                                                                 // Voskar: iri yumuşak dalga, koyu kontur
    vec3 w = q * vec3(.42, .6, .42); float n = kvNoise(w + .35 * kvNoise(w * 1.7)), m = kvNoise(w * 1.1 + 21.); float d = max(fwidth(n), .03);
    vec3 c = mix(uPal[4], uPal[3], smoothstep(-.02 - d, -.02 + d, n)); return mix(c, uPal[5], smoothstep(.34 - d, .34 + d, m));
  }
  float s = fract(seed * 7.31); vec3 base = s < .3 ? vec3(.36, .31, .22) : s < .55 ? vec3(.2, .15, .09) : s < .78 ? vec3(.13, .16, .155) : vec3(.23, .1, .06); // Kül Ağı: solmuş sivil boya, elle sürülmüş çamur, pas
  float n = kvNoise(q * vec3(.6, 1.1, .7)), m = kvNoise(q * vec3(1.1, 2.6, 1.4) + 5.);
  vec3 c = mix(base, uPal[7] * .8, smoothstep(-.1, .45, n + m * .35) * .8); return mix(c, vec3(.15, .07, .036), smoothstep(.45, .75, m) * .75);
}`;

// color_fragment'tan hemen sonra, dünya kiri/ıslaklıktan önce
const FRAG_BASE = /* glsl */`
kulGlow = vec3(0.); kulRoughAdd = 0.; kulSoot = 0.;
{ float fac = floor(vSt.w), seed = fract(vSt.w), tag = vA.x, wk = vSt.z; vec3 c = diffuseColor.rgb, an = abs(vWn);
  if (vMat.w > .01) { vec3 cm = kulCamo(vObj, fac, seed); float ws = uWinter * (1. - step(1.5, fac) * .6) * smoothstep(-.35, .15, kvNoise(vObj * 1.3 + 40.)); cm = mix(cm, vec3(.56, .58, .58), ws * .5); c = mix(c, c * cm, vMat.w); }
  bool band = (tag > 2.5 && tag < 3.5) || (tag > 10.5 && tag < 11.5), cloth = (tag > 8.5 && tag < 9.5) || (tag > 10.5 && tag < 11.5);
  if (band) c = uBand[int(fac)] * (.8 + .2 * texture2D(uNoise, vObj.xz * .9 + vObj.y).g);
  if (tag > 3.5 && tag < 4.5) { vec3 V = normalize(cameraPosition - vWfx); float fr = pow(1. - clamp(dot(vWn, V), 0., 1.), 3.); c = vec3(.012, .02, .025); kulRoughAdd = -.72; kulGlow = uSkyColor * (.035 + .3 * fr) * (1. - wk); } // cam: koyu, gök yansıması
  float ed = min(min(vEdge.x, vEdge.y), vEdge.z), px = max(fwidth(ed), 1e-4), wn = texture2D(uNoise, vObj.xy * .7 + vObj.z * .31).g, wb = texture2D(uNoise, vObj.xz * .23 + vObj.y * .17).r;
  bool hard = tag < .5 || band || (tag > 9.5 && tag < 10.5);
  if (hard) {
    float soft = smoothstep(.16, .0, ed); c *= 1. + soft * (.1 + .24 * max(vWn.y, 0.));                                       // maket boyacısı kenar ışığı
    float w = .006 + .045 * smoothstep(.5, .85, wn) * smoothstep(.35, .65, wb), chip = (1. - smoothstep(w, w + px, ed)) * min(1., w / px * 1.6);
    vec3 metalC = fac > 1.5 ? vec3(.17, .08, .042) : mix(vec3(.26, .24, .215), c * 1.9 + .035, .55); c = mix(c, metalC, chip * vMat.w * .55); kulRoughAdd -= chip * .25;
    float streak = texture2D(uNoise, vec2((vObj.x + vObj.z) * .8, vObj.y * .12)).g; c *= 1. - .3 * smoothstep(.52, .8, streak) * (1. - an.y);           // akıntı izi
  }
  if (tag > 5.5 && tag < 6.5) {                                                                                                // palet baklaları: s, bakla biriminde
    float s = vA.z, f = fract(s), dw = fwidth(s), k = 1. - smoothstep(.35, .8, dw);
    float gap = smoothstep(0., .14, f) * smoothstep(1., .84, f), rib = smoothstep(.3, .42, f) * smoothstep(.72, .6, f);
    c *= mix(.62, .22 + .55 * gap + .75 * rib, k); kulRoughAdd -= .15 * rib * k;
  }
  float mud = vA.w; if (mud > 0. && wk < .99) { float sp = texture2D(uNoise, vObj.xy * .42 + vObj.z * .27).r * .75 + wn * .35; float m = smoothstep(.4, .9, mud * 1.05 + (sp - .5) * .95); c = mix(c, uMud * (.75 + .5 * wn), m * .85); kulRoughAdd += m * .2; }
  float dmg = vSt.x; if (dmg > .25 || wk > 0.) {                                                                                // is / yanık
    float n = kvNoise(vObj * .55 + seed * 9.) * .5 + .5, n2 = kvNoise(vObj * 1.9 + 3.) * .5 + .5; float so = smoothstep(1.12 - dmg * .85, 1.34 - dmg * .85, n * .75 + n2 * .4);
    float burnt = smoothstep(0., .25, wk * 1.3 - n * .3 - n2 * .1); so = max(so * .85, burnt);
    float ru = smoothstep(.52, 1.02, n * .8 + wn * .35) * .7, up = max(vWn.y, 0.);
    vec3 ash = mix(vec3(.017, .016, .0155), vec3(.105, .052, .028), ru); ash = mix(ash, vec3(.17, .16, .15), smoothstep(.5, .95, n2 * .5 + wb * .6) * up * .6); ash *= .82 + .5 * smoothstep(.14, 0., ed) * (.4 + up); // pas, kül, kenar okunurluğu
    float keep = band ? .07 : .05; c = mix(c, ash + c * keep, so * mix(.8, 1., wk)); kulSoot = so; kulRoughAdd += so * .3;
    if (cloth && wk > 0. && wk * 1.05 > n * .8 + .12) discard;                                                                 // branda yandı
    if (vSt.y > 0.) { float zone = smoothstep(.56, .8, kvNoise(vObj * vec3(.6, .9, .7) + seed * 31.) * .5 + .5), fl = .65 + .35 * sin(uTime * 5. + n2 * 20.) * sin(uTime * 3.1 + n * 14.); // yer yer kor
      vec2 wo = kvWorley(vObj * 4.6 + vec3(0., -uTime * .04, 0.)); float heat = vSt.y * so * zone * (smoothstep(.13, .0, wo.y - wo.x) * .6 + .4 * smoothstep(.42, .05, wo.x)) * fl;
      if (tag > 11.5) heat = vSt.y * fl * (.25 + .75 * smoothstep(.35, .05, wo.x) + .3 * smoothstep(.12, 0., wo.y - wo.x)); kulGlow = kvBlackbody(780. + 620. * heat) * heat * heat * 3.2; }
    if (tag > 11.5) c = vec3(.006);                                                                                            // taret boşluğu
  }
  diffuseColor.rgb = c;
}`;
// dünya kirinden sonra: hava durumu (araçlarda hafif), lamba ışıması
const FRAG_COLOR = /* glsl */`
kulRough = clamp(kulRough + kulRoughAdd, .08, 1.); kulMetal *= 1. - kulSoot * .8; kulEmis *= 1. - vSt.z;
{ float tag = vA.x, up = smoothstep(.5, .9, vWn.y), nn = texture2D(uNoise, vObj.xz * .31 + vObj.y * .2).r;
  if (tag > .5 && tag < 2.5) kulEmis = vLamp * (tag < 1.5 ? 1.6 : .7) * (1. - vSt.z);
  if (tag > 4.5 && tag < 5.5) { kulEmis = step(.8, fract(uTime * 1.4 + vSt.w * 3.7)) * 3. * (1. - vSt.z) + .05; diffuseColor.rgb = mix(uBand[int(floor(vSt.w))], vec3(1.), .15); }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.6, .49, .35), uDust * up * .4 * smoothstep(.3, .7, nn));
  diffuseColor.rgb *= 1. - .25 * uWet; kulRough = mix(kulRough, kulRough * .45, uWet * (.4 + .6 * up));
  // kar yalnız üstte ve öbek öbek: grup bandı temiz kalır, enkaz siyahı okunur
  bool bnd = (tag > 2.5 && tag < 3.5) || tag > 10.5; float sn = bnd ? 0. : uSnow * up * smoothstep(.5, .66, nn) * mix(.8, .45, vSt.z) * (1. - vSt.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .83, .88), sn); kulRough = mix(kulRough, .9, sn);
}`;

/** Tüm araç ve dronların paylaştığı tek malzeme + gölge malzemesi. */
export function vehicleMaterials(): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  applyWorldFx(mat, { uber: true, objectNoise: true, weather: false, grime: 0.55, key: 'vehicles', uniforms: vehUniforms, fragPars: FRAG_PARS, fragColor: FRAG_COLOR,
    vertPars: `${ART_PARS}\nvarying vec3 vEdge; varying vec4 vA; flat varying vec4 vSt; flat varying float vLamp;`,
    vertMain: `transformed = kulP; vEdge = aEdge.xyz; vA = vec4(floor((aPart.x + .01) / 10.), 0., 0., fract(aEdge.w) * 1.02); if (vA.x > 5.5 && vA.x < 6.5) vA.z = aPart.y + (position.z < 0. ? iArt.y : iArt.z) / ${LINK.toFixed(3)}; vSt = iState; vLamp = iSus.w;` });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 kulP = position; kulArt(kulP, objectNormal);').replace('vec3 wn = normal;', 'vec3 wn = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_BASE}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kulGlow;');
  };
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = sh => {
    sh.uniforms.uTime = env.uTime; sh.uniforms.uWind = env.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWind;\n${ART_PARS}`).replace('#include <begin_vertex>', 'vec3 transformed = position; { vec3 kn = vec3(0., 1., 0.); kulArt(transformed, kn); }');
  };
  depth.customProgramCacheKey = () => 'kul|vehdepth';
  return { mat, depth };
}
