import * as THREE from 'three';
import { env } from '../shared/env';
import { applyWorldFx, uberMaterial } from '../shared/worldfx';

export const MAX_REVEAL = 12;
/** Ana oyunun doldurduğu "ilgi noktaları" (dünya x,y,z + yarıçap). Bütün yapraklı malzemeler aynı nesneyi okur. */
export const reveal = {
  uRev: { value: Array.from({ length: MAX_REVEAL }, () => new THREE.Vector4(0, -999, 0, 0.001)) },
  uRevN: { value: 0 },
};

/**
 * Rüzgâr. Üç oktavlı sinüs toplamı (0.5/0.3/0.2 genlik, 1/2/5 frekans, faz 1/1.3/1.5) ve gürültüden faz kaydırma fikri:
 *   ez-tree `src/lib/tree.js` — Daniel Greenheck — MIT — https://github.com/dgreenheck/ez-tree
 * Uyarlama: simplex yerine paylaşılan uNoise dokusu; rüzgâr yönünde ilerleyen bora dalgası, gövdeden uca artan ağırlık, yaprak titremesi
 * ve instanceMatrix içinde dünya→yerel dönüşüm bu modül için yazıldı.
 * aSway: x = tam rüzgârda tepe sapması (m, gövde→uç ağırlıklı), y = yaprak titremesi (m), z = faz, w = küme kenarı 0..1
 * aInst: x = tohum, y = parlaklık, z = sallanma çarpanı, w = yaprak kalınlığı (0 → sık)
 */
const WIND_GLSL = /* glsl */`
vec3 kulWind(vec3 b, vec4 sw, vec4 inst){
  vec2 dir = normalize(uWind.xy + 1e-4); float st = uWind.z;
  float gust = textureLod(uNoise, (b.xz - dir * uTime * (2.5 + 5. * st)) * .0065, 0.).r;
  float ph = 6.2832 * textureLod(uNoise, b.xz * .013 + .21, 0.).g + inst.x * 3.;
  float f = .95 + st * .7;
  float s = .5 * sin(uTime * f + ph) + .3 * sin(2. * uTime * f + 1.3 * ph) + .2 * sin(5. * uTime * f + 1.5 * ph);
  float a = sw.x * inst.z * (.12 + st);
  vec3 o; o.xz = dir * a * (.25 + 1.5 * smoothstep(.3, .75, gust) + .5 * s) + vec2(-dir.y, dir.x) * a * .28 * sin(uTime * f * .73 + ph * 2.);
  o.y = -dot(o.xz, o.xz) * .12;
  float fl = sw.y * (.25 + st) * (.6 + gust) * min(inst.z, 1.2);
  o += fl * vec3(sin(uTime * 6.7 + sw.z + b.x), .8 * sin(uTime * 8.3 + sw.z * 1.7), cos(uTime * 5.9 + sw.z * 1.3));
  return o;
}`;
const WIND_APPLY = /* glsl */`
#ifdef USE_INSTANCING
{ mat3 im = mat3(instanceMatrix); transformed += (kulWind(instanceMatrix[3].xyz, aSway, aInst) * im) / max(dot(im[0], im[0]), 1e-4); }
#endif
`;

/** Jimenez 2014 aralıklı gradyan gürültüsü; sabitler lygia `color/dither/interleavedGradientNoise.glsl` (P. Gonzalez Vivo, Prosperity/ticari olmayan) dosyasından. */
const IGN_GLSL = /* glsl */`float kulIgn(vec2 p){ return fract(52.982919 * fract(dot(vec2(.06711, .00584), floor(p)))); }`;

export function foliageMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  applyWorldFx(m, {
    uber: true, grime: 0.35, weather: false, key: 'props-fol', uniforms: reveal as any,
    vertPars: /* glsl */`
attribute vec4 aSway; attribute vec2 aLeafUv; attribute vec4 aInst; attribute vec3 aTint;
varying vec4 vLeaf; varying float vRev;
uniform vec4 uRev[${MAX_REVEAL}]; uniform int uRevN;
${WIND_GLSL}`,
    vertMain: /* glsl */`
vLeaf = vec4(aLeafUv, aSway.w, aMat.w);
vColor.rgb *= mix(vec3(1.), aTint * aInst.y, step(.01, aMat.w));
${WIND_APPLY}
vRev = 0.;
#ifdef USE_INSTANCING
if (uRevN > 0 && aMat.w > .01) {
  vec3 q = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz - cameraPosition;
  for (int i = 0; i < ${MAX_REVEAL}; i++) { if (i >= uRevN) break;
    vec3 d = uRev[i].xyz - cameraPosition; float L = length(d); d /= L; float t = dot(q, d);
    if (t < L - .2) vRev = max(vRev, 1. - smoothstep(uRev[i].w * .7, uRev[i].w * 1.35, length(q - d * t)));
  }
}
#endif`,
    fragPars: /* glsl */`varying vec4 vLeaf; varying float vRev; ${IGN_GLSL}`,
    fragColor: /* glsl */`
{ 
  float cell = texture2D(uNoise, vLeaf.xy).b;
  if (vLeaf.w > .01) { if (vLeaf.z + cell * .85 > 1.08) discard; diffuseColor.rgb *= mix(1.22, .66, smoothstep(.12, .62, cell)); }
  // Ortak hava katmanının yapraklara özel hali: kar dalın sırtında birikir, uçlar yeşil kalır
  float lf = step(.01, vLeaf.w), up = smoothstep(.3, .8, vWn.y), nz = texture2D(uNoise, vWfx.xz * .31 + vWfx.y * .17).g, ns = texture2D(uNoise, vWfx.xz * .05).r;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .5, .36), uDust * up * smoothstep(.35, .7, ns + nz * .3) * .5);
  diffuseColor.rgb *= 1. - .25 * uWet; kulRough = mix(kulRough, .5, uWet * .5);
  float snL = smoothstep(.8, .3, vLeaf.z + (nz - .5) * 1.1) * up * .85, snB = smoothstep(.38, .62, vWn.y + (nz - .5) * .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .87, .92), uSnow * mix(snB, snL, lf));
  if (vRev > .01 && kulIgn(gl_FragCoord.xy) < vRev * .88) discard;
}`,
    // Yaprak ışık geçirgenliği: three.js örneklerindeki SubsurfaceScatteringShader (MIT) — Barré-Brisebois & Bouchard, GDC 2011 yaklaşımı.
    // İzometrik kamerada güneş ve göz hep yukarıda olduğundan ışık ve bakış vektörleri yataya yaklaştırıldı (bu modüle özgü).
    fragLit: /* glsl */`
if (vLeaf.w > .01) {
  vec3 tV = normalize((cameraPosition - vWfx) * vec3(1., .3, 1.)), tL = normalize(uSunDir * vec3(1., .3, 1.));
  vec3 tH = normalize(tL + vWn * .3);
  float tr = pow(clamp(dot(tV, -tH), 0., 1.), 2.) * .75 + .16 * clamp(-dot(vWn, uSunDir) + .3, 0., 1.);
  outgoingLight += diffuseColor.rgb * uSunColor * vec3(1.12, 1.08, .62) * tr * vLeaf.w * (.35 + .9 * vLeaf.z) * kulCloud(vWfx);
}`,
  });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { // çift yüzlü yapraklarda taç normalini koru (arka yüzde ters çevirme)
    base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  return m;
}

/** Gölge geçişi: aynı rüzgâr, kenar kesmesi yok (ucuz). */
export function foliageDepthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = env.uTime; sh.uniforms.uWind = env.uWind; sh.uniforms.uNoise = env.uNoise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aSway; attribute vec4 aInst; uniform float uTime; uniform vec3 uWind; uniform sampler2D uNoise;
${WIND_GLSL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_APPLY}`);
  };
  m.customProgramCacheKey = () => 'props-fol-depth'; return m;
}

/** Sert nesneler: aMat.w = boya maskesi → örnek rengi (aTint). */
export function solidMaterial(): THREE.MeshStandardMaterial {
  return uberMaterial({ grime: 0.85, key: 'props-solid', vertPars: 'attribute vec3 aTint;', vertMain: 'vColor.rgb *= mix(vec3(1.), aTint, aMat.w);' });
}

const MESH_GLSL = /* glsl */`
bool kulMeshHole(vec2 o, vec2 px){ vec2 p = vec2(o.x + o.y, o.x - o.y) / .15; vec2 a = abs(fract(p) - .5); float w = fwidth(p.x) + fwidth(p.y);
  float c = mix(step(min(a.x, a.y), .1 + w * .12), .42, smoothstep(.35, .8, w)); return c < kulIgn(px); }`;
/** Kafes tel: aMat.w > .5 olan panellerde baklava deseni; uzakta sabit kaplamalı dither'a döner (kendi yazımımız). */
export function meshFenceMaterial(): THREE.MeshStandardMaterial {
  return uberMaterial({ grime: 0.6, key: 'props-mesh', params: { side: THREE.DoubleSide }, vertPars: 'attribute vec3 aTint;', fragPars: IGN_GLSL + MESH_GLSL, fragColor: '{ bool h = kulMeshHole(vec2(vObj.x, vObj.y + vObj.z), gl_FragCoord.xy); if (vMat.w > .5 && h) discard; }' });
}
export function meshFenceDepthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying float vP; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aMat.w; vO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vP; varying vec3 vO; ${IGN_GLSL}`).replace('#include <map_fragment>', '#include <map_fragment>\nif (vP > .5 && kulIgn(gl_FragCoord.xy) > .4) discard;');
  };
  m.customProgramCacheKey = () => 'props-mesh-depth'; return m;
}

/** Elektrik telleri: LineSegments; aW = (sallanma ağırlığı, faz). */
export function wireMaterial(): THREE.LineBasicMaterial {
  return applyWorldFx(new THREE.LineBasicMaterial({ color: 0x1b1a19 }), {
    uber: true, weather: false, cloud: false, grime: 0, key: 'props-wire', vertPars: 'attribute vec2 aW;',
    vertMain: `{ vec2 d = normalize(uWind.xy + 1e-4); float s = sin(uTime * 1.7 + aW.y) * .6 + sin(uTime * 2.9 + aW.y * 1.7) * .4; transformed.xz += d * aW.x * uWind.z * (.35 + s) * .3; transformed.y += aW.x * uWind.z * .06 * s; }`,
  });
}
