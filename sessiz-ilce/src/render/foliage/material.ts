// Bitki malzemesi: tek gölgelendirici, kabuk + yaprak + meyve. Renk ve gölge geçişi aynı rüzgârı paylaşır.
import * as THREE from 'three';
import { bindEnv, applyWorldFx, WORLD_PARS_GLSL } from '../shared/worldfx';
import { ALPHA_CUT, leafAtlas } from './atlas';

/** Yaprak başına üç renk: diri, dönen, kuru. Sıra = build.ts LEAF */
const PALETTE: [number, number, number][] = [[0xffffff, 0xffffff, 0xffffff],
  [0x2c3826, 0x3b472d, 0x5e4c2e], [0x4a4d2a, 0x745a2c, 0x5a3524], [0x666238, 0x87713f, 0x69502f], [0x4a5644, 0x66705a, 0x414a30], [0x464c2a, 0x745026, 0x5c3022], [0x3f4629, 0x5f5230, 0x523527], [0x5a5249, 0x4e453c, 0x40382f],
  [0x86764a, 0x74603a, 0x584630], [0x55472f, 0x443626, 0x30261d], [0x435226, 0x575c2b, 0x604b2a], [0x3d5029, 0x535a2f, 0x6c5a30], [0x3b5226, 0x505b2c, 0x6a562d], [0x647856, 0x7a8b66, 0x877f56], [0x4c653b, 0x66723e, 0x847342], [0x323f33, 0x44513f, 0x585033]];

export const uniforms = {
  uLeafTex: { value: null as THREE.Texture | null },
  uPal: { value: PALETTE.flat().map(h => new THREE.Color(h)) },
};

/**
 * Rüzgâr: gövde (h² ile artan, boyu koruyan eğilme) + dal (ağırlık × faz) + yaprak titreşimi — üç katman ayrımı GPU Gems 3 böl. 16
 * (T. Sousa, "Vegetation Procedural Animation and Shading in Crysis") tekniğinden; sayfaya erişilemedi, kod buradan alınmadı.
 * Salınımın üç oktavlı sinüsü (0.5/0.3/0.2 genlik, 1/2/5 frekans, 1/1.3/1.5 faz) ve gürültüden faz: ez-tree `src/lib/tree.js`
 *   — Daniel Greenheck — MIT — https://github.com/dgreenheck/ez-tree. Bora dalgası, dal ve titreşim terimleri bu proje için yazıldı.
 * aSway: x dal ağırlığı (m), y dal fazı, z titreşim (m), w gövde esnekliği (m/m²). aInst: x tohum, y sonbahar, z yaprak yoğunluğu, w >0 sarsıntı / <0 erime
 */
const WIND = /* glsl */`
attribute vec4 aLeaf; attribute vec4 aSway; attribute vec4 aInst;
vec3 siSway(vec3 b, vec3 lp, float upk){
  vec2 dir = normalize(uWind.xy + 1e-4), sd = vec2(-dir.y, dir.x); float st = uWind.z;
  float gust = smoothstep(.3, .7, textureLod(uNoise, (b.xz + lp.xz * .6 - dir * uTime * (2.5 + 6. * st)) * .0061, 0.).r);
  float ph = 6.2832 * textureLod(uNoise, b.xz * .013 + .21, 0.).g + aInst.x * 6.28, f = .85 + st * .8, t = uTime * f;
  float s = .5 * sin(t + ph) + .3 * sin(2. * t + 1.3 * ph) + .2 * sin(5. * t + 1.5 * ph);
  float h = max(lp.y, 0.), A = aSway.w * h * h * (.08 + .95 * st) * (.3 + gust + .5 * s) * upk;
  vec3 o; o.xz = dir * A + sd * A * .3 * sin(t * .73 + ph * 2.); o.y = -dot(o.xz, o.xz) / (2. * max(h, .4));
  float bp = aSway.y + ph, B = aSway.x * (.12 + 1.2 * st) * (.45 + gust);
  o.y += B * (.7 * sin(uTime * (1.5 + st) + bp) + .3 * sin(uTime * 3.3 + bp * 1.7)); o.xz += dir * B * .7 * sin(uTime * (1.2 + st) + bp * 1.3) ;
  float fl = aSway.z * (.15 + st * (.6 + 1.1 * gust)) + step(.5, aLeaf.x) * max(aInst.w, 0.) * .13; vec3 q = lp * vec3(3.7, 2.9, 4.3) + aSway.y;
  o += fl * vec3(sin(uTime * 7.3 + q.x + q.y), .8 * sin(uTime * 9.1 + q.z + q.x), sin(uTime * 6.1 + q.y + q.z));
  return o;
}`;
const COLLAPSE = 'transformed = vec3(0., -.5, 0.);';
/** transformed (yerel) üstüne rüzgâr. Örnek matrisi düzgün ölçekli kabul edilir. */
const TREE_VERT = /* glsl */`
#ifdef SI_CROP
siCropShape(transformed);
#else
#ifdef SI_KIND
if (abs(aKind - aInst.z) > .25) { ${COLLAPSE} }
#endif
#ifndef SI_KIND
if (aLeaf.x > .5 && aLeaf.w > aInst.z + .001) { ${COLLAPSE} }
#endif
#endif
#ifdef USE_INSTANCING
if (transformed.y > -.4) { mat3 im = mat3(instanceMatrix); float k = max(dot(im[0], im[0]), 1e-4), sc = sqrt(k); vec3 bp = instanceMatrix[3].xyz; vec3 o = siSway(bp, transformed * sc, clamp(im[1].y / sc, 0., 1.));
#ifdef SI_PUSH
  { vec3 wp = bp + im * transformed; vec2 d = wp.xz - uPlayer.xz; float L = length(d); o.xz += d / max(L, .05) * (1. - smoothstep(.25, .95, L)) * .42 * smoothstep(.05, .7, wp.y); o.y -= (1. - smoothstep(.25, .95, L)) * .22 * smoothstep(.1, .9, wp.y); }
#endif
  transformed += (o * im) / k; }
#endif
`;
/** aCrop: x tür, y büyüme, z su, w sağlık */
const CROP_PARS = /* glsl */`
attribute float aKind; attribute vec4 aCrop; varying vec4 vCrop;
void siCropShape(inout vec3 p){
  if (abs(aKind - aCrop.x) > .25 || aLeaf.w > aCrop.y + .06) { p = vec3(0., -.5, 0.); return; }
  bool still = aLeaf.x < -9.5 || (aLeaf.x < -7.5 && aLeaf.x > -8.5); if (still) return;
  float g = mix(.22, 1., smoothstep(0., .9, aCrop.y)), born = smoothstep(aLeaf.w - .06, aLeaf.w + .16, aCrop.y);
  vec2 c = aKind < .5 ? vec2(p.x < 0. ? -.24 : .24, 0.) : (aKind > 3.5 ? floor(p.xz / .3 + .5) * .3 : vec2(p.x < 0. ? -.25 : .25, p.z < 0. ? -.24 : .25));
  vec2 r = p.xz - c; p.xz = c + r * mix(.4, 1., g) * (aLeaf.x > 0. ? mix(.5, 1., born) : 1.); p.y *= g;
  float dry = 1. - smoothstep(.05, .45, aCrop.z), d = length(r); /* susuz: yaprak uçları sarkar, gövdeye yapışır */
  if (aLeaf.x > .5) { p.y -= dry * min(d * 1.1 + .1 * p.y, p.y * .72); p.xz = mix(p.xz, c + r * .72, dry * .6); }
}`;
type Mode = 'tree' | 'low' | 'crop' | 'litter' | 'free';
const DEF: Record<Mode, string> = { tree: '', low: '#define SI_PUSH\n#define SI_KIND\n', crop: '#define SI_CROP\n#define SI_PUSH\n', litter: '#define SI_KIND\n#define SI_LITTER\n', free: '' };
const pars = (m: Mode) => `${DEF[m]}${WIND}\n${m === 'crop' ? CROP_PARS : m === 'low' || m === 'litter' ? 'attribute float aKind;' : ''}`;

export function plantMaterial(mode: Mode = 'tree', extra?: { vertPars: string; vertMain: string }): THREE.MeshStandardMaterial {
  uniforms.uLeafTex.value ??= leafAtlas(); const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0, side: THREE.DoubleSide });
  applyWorldFx(m, {
    grime: .3, weather: false, key: 'foliage-' + mode + (extra ? extra.vertMain.length : ''), uniforms: uniforms as any,
    vertPars: /* glsl */`varying vec4 vLeaf; varying vec2 vUvF; varying vec3 vI; uniform vec3 uPlayer, uSunDir;\n${pars(mode)}\n${extra?.vertPars ?? ''}`,
    vertMain: /* glsl */`vLeaf = aLeaf; vUvF = uv; vI = aInst.xyw;
${mode === 'crop' ? 'vCrop = aCrop;' : ''}${mode === 'litter' ? 'vLeaf.x = aInst.w; vI.z = 0.;' : ''}
${extra?.vertMain ?? TREE_VERT}`,
    fragPars: /* glsl */`${DEF[mode]}varying vec4 vLeaf; varying vec2 vUvF; varying vec3 vI; uniform sampler2D uLeafTex; uniform vec3 uPal[${PALETTE.length * 3}]; float siThin;
${mode === 'crop' ? 'varying vec4 vCrop;' : ''}
/* Taç erimesi: parça, kamera–oyuncu ışınının önünde ve yakınındaysa. Duvar kesitinden geniş yarıçap; yalnız renk geçişinde. */
float siCrown(vec3 p){ vec3 d = uPlayer + vec3(0., 1., 0.) - cameraPosition; float L = length(d); d /= L; vec3 q = p - cameraPosition; float t = dot(q, d), r = uCut.z * 1.15;
  return uCut.w * step(t, L - .35) * (1. - smoothstep(r * .75, r, length(q - d * t))) * smoothstep(1.2, 1.9, p.y); }
vec3 siBark(vec3 c, float id, vec2 u, vec3 p){
  vec4 a = texture2D(uNoise, vec2(u.x, u.y * .16)), b = texture2D(uNoise, vec2(u.x * 2., u.y * .5 + .3)), w = texture2D(uNoise, p.xz * .11 + p.y * .07);
  if (id > -1.5) { float cr = 1. - smoothstep(.36, .66, a.b + (b.g - .5) * .3); c = mix(c * .4, c * mix(vec3(1.08, 1.02, .96), vec3(1.3, .98, .74), smoothstep(2.5, 7., p.y)), cr) * (.8 + .4 * b.g); } /* çam: levha levha, üstte kızıl */
  else if (id > -2.5) { float cr = smoothstep(.3, .62, texture2D(uNoise, vec2(u.x * 2., u.y * .09)).r * .6 + b.g * .4); c *= mix(.5, 1.22, cr); } /* meşe: boyuna çatlak */
  else if (id > -3.5) { float l = smoothstep(.66, .74, texture2D(uNoise, vec2(u.x, u.y * 1.4)).g); c = mix(c * (1.02 + .2 * b.r), c * .35, l * .8); c *= mix(.62, 1., smoothstep(.1, 1.8, p.y + a.r)); } /* kavak: soluk, benekli */
  else if (id > -4.5) { c *= .55 + .85 * smoothstep(.28, .7, texture2D(uNoise, vec2(u.x + u.y * .18, u.y * .12)).r * .7 + b.g * .3); } /* zeytin: burgulu */
  else if (id > -5.5) c *= .75 + .5 * b.g;
  else if (id > -6.5) c *= .6 + .7 * smoothstep(.3, .65, texture2D(uNoise, vec2(u.x * 2., u.y * .06)).r); /* kuru: soyulmuş damar */
  if (id > -4.5) { float ms = smoothstep(.1, .8, -vWn.z * .7 + .2) * smoothstep(1.8, .1, p.y) * smoothstep(.45, .65, w.r); c = mix(c, vec3(.13, .15, .07), ms * .7); } /* kuzey yüzde yosun */
  if (id < -10.5) c *= .75 + .5 * sin(length(vObj.xz) * 42.) * .35 + .1;
  return c;
}`,
    fragColor: /* glsl */`
siThin = 0.; float skyA = texture2D(uLight, vWfx.xz / uN).a; vec4 nz = texture2D(uNoise, vWfx.xz * .31 + vWfx.y * .17);
if (vLeaf.x > .5) {
  vec4 tx = texture2D(uLeafTex, vUvF);
#ifndef SI_LITTER
  { vec3 fn = normalize(cross(dFdx(vWfx), dFdy(vWfx))); tx.a *= smoothstep(.04, .3, abs(dot(fn, normalize(cameraPosition - vWfx)))); } /* yandan görünen kart çizgi olmasın */
#endif
  if (tx.a < ${ALPHA_CUT}) discard;
#ifdef SI_LITTER
  if (skyA < .6 || uSnow > .25 + nz.r * .75) discard; /* kar altında kalır; kapalı mekâna sızmaz */
#endif
  int id = int(vLeaf.x + .5) * 3; float h = clamp(tx.g * .5 + vLeaf.y * .5 + (vI.y - .5) * 1.5, 0., 1.);
  vec3 pc = h < .5 ? mix(uPal[id], uPal[id + 1], h * 2.) : mix(uPal[id + 1], uPal[id + 2], h * 2. - 1.);
  float ao = vLeaf.z; diffuseColor.rgb *= pc * mix(.28, 1.75, tx.r * tx.r * .7 + tx.r * .3) * mix(.2, 1.12, ao * ao * .5 + ao * .5) * (.78 + .44 * fract(vLeaf.y * 7.3));
  siThin = (1. - tx.b) * (.35 + .65 * ao); siRough = .92;
#ifdef SI_CROP
  { float sick = 1. - smoothstep(.15, .7, vCrop.w), sp = smoothstep(.62 - sick * .5, .75 - sick * .45, texture2D(uNoise, vObj.xz * 1.7 + vObj.y).r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .028, .018), sick * mix(.35, .95, sp)); siThin *= 1. - sick;
    float dry = 1. - smoothstep(.05, .45, vCrop.z); diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.4, .5, .1)) * vec3(1.5, 1.2, .62), dry * .65); }
#endif
  diffuseColor.rgb *= 1. - .28 * uWet * skyA; siRough = mix(siRough, .5, uWet * skyA * .6);
  float sn = ${mode === 'free' ? '0.' : 'uSnow'} * skyA * smoothstep(.3, .85, vWn.y * .75 + ao * .35 + (nz.g - .5) * .9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .9), sn * mix(.6, .92, tx.r)); siThin *= 1. - sn;
} else {
  if (vLeaf.x < -8.5 && vLeaf.x > -9.5) { siRough = .45; diffuseColor.rgb *= .8 + .4 * nz.g; } else { diffuseColor.rgb = siBark(diffuseColor.rgb, vLeaf.x, vUvF, vWfx) * vLeaf.z; siRough = .92; }
#ifdef SI_CROP
  if (vLeaf.x > -9.5) diffuseColor.rgb *= mix(vec3(.25, .2, .16), vec3(1.), smoothstep(.15, .7, vCrop.w)); else diffuseColor.rgb *= mix(1.25, .7, smoothstep(.1, .6, vCrop.z));
#endif
  float up = smoothstep(.3, .75, vWn.y + (nz.g - .5) * .5 + .12 * max(0., uWind.z)); diffuseColor.rgb *= 1. - .38 * uWet * skyA; siRough = mix(siRough, .45, uWet * skyA * .7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .92), uSnow * skyA * up);
}
if (vI.z < 0. && -vI.z > siDither(gl_FragCoord.xy + 17.)) discard;
#ifndef SI_LITTER
{ float ct = siCrown(vWfx); if (ct * (vLeaf.x > .5 ? .93 : .72) > siDither(gl_FragCoord.xy)) discard; }
#endif`,
  });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    // Öz gölge yumuşatma: yaprağın gölge sorgusu güneşe doğru kaydırılır; taç kendi kartlarıyla benek benek kararmaz.
    sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', `#ifdef USE_SHADOWMAP\nif (aLeaf.x > .5) worldPosition.xyz += uSunDir * ${mode === 'tree' ? '.75' : '.12'};\n#endif\n#include <shadowmap_vertex>`);
    /* Yaprak saydamlığı: ışık yönü normal ile bükülür, göz ters yöndeyse parlar.
     * Uyarlandı: three.js `examples/jsm/shaders/SubsurfaceScatteringShader.js` RE_Direct_Scattering — three.js yazarları — MIT — https://github.com/mrdoob/three.js
     *   (dayanağı: Barré-Brisebois & Bouchard, GDC 2011). İzometrik kamera için ışık/göz dikey bileşeni bastırıldı, arka yüz dağınık terimi eklendi. */
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vLeaf.x > .5) normal = normalize(vNormal);')
      .replace('#include <lights_physical_pars_fragment>', /* glsl */`#include <lights_physical_pars_fragment>
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  if (siThin > .01) { vec3 U = viewMatrix[1].xyz, L = normalize(directLight.direction - U * dot(directLight.direction, U) * .75), V = normalize(geometryViewDir - U * dot(geometryViewDir, U) * .75);
    float d = pow(saturate(dot(V, -normalize(L + geometryNormal * .35))), 2.) * 1.5, w = saturate((.45 - dot(geometryNormal, directLight.direction)) / 1.45);
    reflectedLight.directDiffuse += (d + w * .8) * siThin * material.diffuseColor * vec3(1.2, 1.1, .68) * directLight.color * RECIPROCAL_PI; }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`);
  };
  return m;
}
/** Gölge geçişi: aynı rüzgâr, aynı alfa kesim. */
export function plantDepth(mode: Mode = 'tree'): THREE.MeshDepthMaterial {
  uniforms.uLeafTex.value ??= leafAtlas(); const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    bindEnv(sh); Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vD; varying float vDis; uniform float uTime; uniform vec3 uWind, uPlayer; uniform sampler2D uNoise;\n${pars(mode)}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvD = vec3(uv, aLeaf.x); vDis = aInst.w; ${mode === 'crop' ? 'vCrop = aCrop;' : ''}\n${TREE_VERT}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying float vDis; uniform sampler2D uLeafTex;').replace('#include <map_fragment>', `if (vD.z > .5 && texture2D(uLeafTex, vD.xy).a < ${ALPHA_CUT}) discard;\nif (vDis < 0. && -vDis > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))))) discard;`);
  };
  m.customProgramCacheKey = () => 'foliage-depth-' + mode; return m;
}
void WORLD_PARS_GLSL;
