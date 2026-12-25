// Malzemeler: birleşik kabuk (duvar/çatı/cephe), örnekli açıklıklar, cam ve eşleşen gölge malzemeleri.
import * as THREE from 'three';
import { env } from '../shared/env';
import { applyWorldFx } from '../shared/worldfx';
import { CUT_VERT, SHELL_VERT, SHELL_VERT_PARS, SURF_FRAG_PARS } from './glsl';
import { SIGNS } from './signs';

export const MAXB = 1024;
/** Bütün bina malzemelerinin ortak uniform'ları. uFadeT: bina id → 0 kapalı..1 çatısı kalkmış */
export const bu = { uFadeT: { value: null as THREE.DataTexture | null }, uBT: { value: 0 }, uPower: { value: 1 }, uSign: { value: null as THREE.Texture | null } };
export function fadeTexture(): THREE.DataTexture { const t = new THREE.DataTexture(new Uint8Array(MAXB), MAXB, 1, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; }

type Patch = (sh: { vertexShader: string; fragmentShader: string }) => void;
/** applyWorldFx sonrasına ek değişiklik (sözleşme dosyasına dokunmadan) */
function wrap<T extends THREE.Material>(m: T, f: Patch): T { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); f(sh as any); }; return m; }
const must = (s: string, a: string, b: string): string => { if (!s.includes(a)) console.warn('[buildings] gölgelendirici parçası bulunamadı:', a.slice(0, 40)); return s.replace(a, b); };

export function shellMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.shadowSide = THREE.DoubleSide; bu.uSign.value = SIGNS.texture();
  applyWorldFx(m, {
    grime: .45, key: 'bld-shell', uniforms: { uFadeT: bu.uFadeT, uSign: bu.uSign, uPower: bu.uPower }, vertPars: SHELL_VERT_PARS, vertMain: SHELL_VERT, fragPars: SURF_FRAG_PARS,
    fragColor: /* glsl */`
float dz = siDither(gl_FragCoord.xy);
if (vF.x > 0. && vF.x > dz) discard;
if (siCut(vWfx, 1.1) * (1. - vF.z) > dz) discard;
if (vS.x > 39.5 && vS.x < 41.5 && bDiscard(vWfx, normalize(vWn), dz)) discard;
siEmis = bEmis;`,
    fragLit: /* glsl */`outgoingLight += bAdd; outgoingLight = mix(outgoingLight, vec3(.0125, .0115, .0105) * (1. - .5 * uNight), clamp(vF.y, 0., 1.));`,
  });
  return wrap(m, sh => {
    sh.fragmentShader = must(sh.fragmentShader, 'siRough = roughness; siMetal = metalness; siEmis = 0.;', 'bSurface(); diffuseColor.rgb = bCol; siRough = bRough; siMetal = bMetal; siEmis = 0.;');
    sh.fragmentShader = must(sh.fragmentShader, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(bBump(normalize(vWn), vWfx, bH, 1.), 0.)).xyz);');
  });
}
export function shellDepth(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uFadeT: bu.uFadeT, uCut: env.uCut, uPlayer: env.uPlayer, uTime: env.uTime, uWind: env.uWind, uNoise: env.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n#define B_DEPTH\nuniform float uTime; uniform vec3 uWind; varying vec3 vWfx;\n${SHELL_VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHELL_VERT.replace(/normal\.y/g, '0.')}\nvWfx = position;`);
    // parmaklık/tel gölgesi: seyrek geçir
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec3 vS; varying vec3 vWfx;').replace('#include <map_fragment>', '#include <map_fragment>\nif (vS.x > 39.5 && vS.x < 41.5) { float u = vWfx.x + vWfx.z; if (vS.x < 40.5 ? abs(fract(u / .13) - .5) > .16 : fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584)))) > .22) discard; }');
  };
  m.customProgramCacheKey = () => 'si-bld-shell-depth'; return m;
}

// ---------- örnekli parçalar ----------
/** aP: (parça biti, hareket 0 sabit | 1 menteşe | 2 yukarı sarılır, taban y, rastgele). iA: (idN, idP, eksen, parça maskesi). iB: (openT, açık 0/1, hitT, hasar 0..1). iC: boya rengi. */
const INST_PARS = /* glsl */`
attribute vec4 aP, iA, iB; attribute vec3 iC; uniform float uBT; varying float vOpen, vHid;
${CUT_VERT}
mat2 bRot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void bMove(inout vec3 p, inout vec3 n){
  float k = clamp((uBT - iB.x) / .42, 0., 1.); k = k * k * (3. - 2. * k); float op = iB.y > .5 ? k : 1. - k, ht = max(uBT - iB.z, 0.), sh = ht < 1. ? exp(-ht * 8.) * sin(ht * 62.) : 0.;
  if (aP.y > .5 && aP.y < 1.5) { float over = iB.y > .5 ? 1. + .07 * sin(min(max(uBT - iB.x, 0.), 2.) * 9.) * exp(-max(uBT - iB.x, 0.) * 3.) : 1., a = -1.72 * op * over + sh * .05; mat2 r = bRot(a); p.xz -= vec2(-.45, 0.); p.xz = r * p.xz; p.xz += vec2(-.45, 0.); n.xz = r * n.xz; }
  else if (aP.y > 1.5) p.y = min(p.y + op * 2.12, 2.42);
  float dm = iB.w * 1.25 - aP.w; if (aP.w > 0. && dm > 0.) { float t = min(dm * 1.6, 1.); p.xz *= 1. - .0 * t; p.y += t * (aP.w - .5) * .5 * p.x; if (dm > .55) p = vec3(0., -60., 0.); }
  p.z += sh * .035 * (.4 + p.y * .4); p.x += sh * .012; }
bool bOn(){ int b = int(aP.x + .5), m = int(iA.w + .5); return ((m >> b) & 1) == 1; }`;
const INST_NORMAL = 'vec3 bDummy = position; bMove(bDummy, objectNormal);';
const INST_MAIN = (depth: boolean) => /* glsl */`
{ vec3 dn = vec3(0.); bMove(transformed, dn); vHid = 0.; vOpen = 0.;
${depth ? 'if (!bOn()) transformed = vec3(0., -60., 0.);' : `vec2 ct = bCut(iA.xy, iA.z, instanceMatrix[3].xz); float cy = bCutY(ct.x) - .012; vOpen = ct.y; if (!bOn() || aP.z >= cy) transformed = vec3(0., -60., 0.); else { vHid = step(cy, transformed.y) * smoothstep(0., .2, ct.x); transformed.y = min(transformed.y, cy); }`} }`;

export function instMaterial(o: { side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide }); m.shadowSide = THREE.DoubleSide;
  applyWorldFx(m, {
    uber: true, grime: .8, key: 'bld-inst', uniforms: { uFadeT: bu.uFadeT, uBT: bu.uBT }, vertPars: INST_PARS, vertMain: INST_MAIN(false) + '\nvColor.rgb = mix(vColor.rgb, vColor.rgb * iC, aMat.w);', fragPars: 'varying float vOpen, vHid;',
    fragColor: `if (siCut(vWfx, 1.1) * (1. - vOpen) > siDither(gl_FragCoord.xy)) discard;
{ vec3 q = vObj; float w = smoothstep(.76, .8, siRough) * (1. - siMetal); vec4 g = texture2D(uNoise, vec2(q.x + q.z, q.y) * vec2(.35, .35) + .1), h = texture2D(uNoise, vec2(q.x * .5 + q.z, q.y * .5) * 1.7); diffuseColor.rgb *= 1. + ((g.r - .5) * .9 + (h.g - .5) * .5) * w; diffuseColor.rgb *= 1. - .3 * (1. - smoothstep(0., .5, vWfx.y)); }`,
    fragLit: 'outgoingLight = mix(outgoingLight, vec3(.0125, .0115, .0105), step(.999, vHid));',
  });
  return wrap(m, sh => { sh.vertexShader = must(sh.vertexShader, '#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${INST_NORMAL}`); sh.vertexShader = must(sh.vertexShader, 'vec3 wn = normal;', 'vec3 wn = objectNormal;'); });
}
export function instDepth(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uFadeT: bu.uFadeT, uBT: bu.uBT, uCut: env.uCut, uPlayer: env.uPlayer }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${INST_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${INST_MAIN(true)}`); };
  m.customProgramCacheKey = () => 'si-bld-inst-depth'; return m;
}
/** Zemin kat camı: yarı saydam, koyu gök yansıması + Fresnel, içeride ışık varsa sıcak parlama. */
export function glassMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c1012, vertexColors: true, roughness: .1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  applyWorldFx(m, {
    uber: true, grime: 0, weather: false, key: 'bld-glass', uniforms: { uFadeT: bu.uFadeT, uBT: bu.uBT }, vertPars: INST_PARS, vertMain: INST_MAIN(false), fragPars: 'varying float vOpen, vHid;',
    fragColor: 'if (siCut(vWfx, 1.1) * (1. - vOpen) > siDither(gl_FragCoord.xy)) discard;',
    fragLit: /* glsl */`{ vec3 V = normalize(cameraPosition - vWfx), N = normalize(vWn); if (dot(N, V) < 0.) N = -N; float f = .05 + .95 * pow(1. - clamp(dot(N, V), 0., 1.), 4.), cl = texture2D(uNoise, vWfx.xz * .03 + V.xz * .4).r, d = texture2D(uNoise, vec2(vWfx.x + vWfx.z, vWfx.y) * .4).r;
  vec3 R = reflect(-V, N); vec3 sky = mix(mix(uGroundColor, uHazeColor, .3) * .5, uSkyColor, clamp(R.y + .45, 0., 1.)) * (.3 + .9 * cl) * (1. - uNight * .85); vec4 li = max(texture2D(uLight, (vWfx.xz + N.xz * .7) / uN), texture2D(uLight, (vWfx.xz - N.xz * .7) / uN)); float dirt = smoothstep(.45, .8, d);
  vec3 warm = li.rgb * uLightK * uNight * (1. - .8 * vOpen); outgoingLight = outgoingLight * .5 + sky * (f * 1.2 + .1) + vec3(.09, .08, .065) * dirt * (uSkyColor + .05) + warm * vec3(1.1, .85, .6) * .5; diffuseColor.a = clamp(mix(.62, .3, vOpen) + f * .5 + dirt * .2, 0., .95); }`,
  });
  return wrap(m, sh => { sh.vertexShader = must(sh.vertexShader, '#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${INST_NORMAL}`); sh.vertexShader = must(sh.vertexShader, 'vec3 wn = normal;', 'vec3 wn = objectNormal;'); });
}
