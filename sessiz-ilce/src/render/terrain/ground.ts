// Ana zemin malzemesi: tek çağrı, splat + iç zemin + hava. MeshStandardMaterial + applyWorldFx.
import * as THREE from 'three';
import { applyWorldFx } from '../shared/worldfx';
import { C, HASH_GLSL, HEX_GLSL, WEATHER_GLSL } from './glsl';
import { INDOOR_GLSL } from './indoor';
import { OUTDOOR_GLSL } from './outdoor';

const PARS = /* glsl */`
#define Q_LEVEL __Q__
precision highp sampler2DArray;
uniform sampler2DArray uMatA, uMatB, uMap; uniform sampler2D uTile, uRoad;
/* fragman geneli birikim: renk, normal sapması, pürüz, oyuk, yükseklik, ağırlık, su/kar tutma */
vec3 gC, gN; vec2 gD, gDx, gDy, gFaceN; float gR, gK, gH, gW, gAb, gHold, gPx, gShade, gDark, gSh, gFace, gRefl, gSpark, gAO; vec4 n0, n1, n2, n3, n4;
${HASH_GLSL}
${HEX_GLSL}
${WEATHER_GLSL}
${OUTDOOR_GLSL}
${INDOOR_GLSL}`;

const COLOR = /* glsl */`{
  vec2 p = vWfx.xz; gDx = dFdx(p); gDy = dFdy(p); gPx = max(length(gDx), length(gDy)) * .8; p = clamp(p, vec2(.02), vec2(uN - .02)) + (p - clamp(p, vec2(0.), vec2(uN))) * vec2(.0); vec2 pw = vWfx.xz;
  gC = vec3(0.); gD = gFaceN = vec2(0.); gR = gK = gH = gAb = gHold = 0.; gW = 1e-5; gShade = 1.; gDark = gSh = gFace = gRefl = gSpark = 0.;
  n0 = texture2D(uNoise, pw * .0071); n1 = texture2D(uNoise, pw * .0193 + .21); n2 = texture2D(uNoise, pw * .058 + .43); n3 = texture2D(uNoise, pw * .213 + .11); n4 = texture2D(uNoise, pw * .83 + .67);
  ivec2 ci = ivec2(floor(p)); vec4 T = texelFetch(uTile, ci, 0); bool in_ = T.r > .001; float dry = in_ && T.a > .5 ? 0. : 1.;
  if (in_) indoor(p, T); else { outdoor(p, ci, T); float iw = 1. / gW; gC *= iw; gD *= iw; gR *= iw; gK *= iw; gH *= iw; gAb *= iw; gHold *= iw; }
  gC *= mix(.80, 1.12, gK); gC *= 1. - gDark;
  float sky = texture2D(uLight, p / uN).a * dry, ao = mix(.62, 1.12, gK) * gShade, out_ = smoothstep(0., 26., max(max(-pw.x, pw.x - uN), max(-pw.y, pw.y - uN))); gC *= 1. - .75 * out_;
  // kar: önce erimiş ıslak kenar, sonra örtü
  float snow = 0., slush = 0.; if (uSnow * sky > .01) { float hold = gHold * uSnow - gFace * .5 - (1. - gShade) * .35; snow = tSnow(n2, n3, gH, hold) * sky; slush = clamp(tSnow(n2, n3, gH, hold + .30) * sky - snow, 0., 1.); }
  // ıslaklık ve birikinti
  float wet = max(uWet * sky, slush * .9), under = smoothstep(-.10, -.2, vWfx.y); wet = max(wet, under); if (wet > .005) {
    float pud = tPuddle(n1, n2, gH, gAb, gPx) * sky * (1. - snow) * (1. - gFace) * (1. - under), edge = tPuddle(n1, n2, gH, gAb + .28, gPx) * sky; float damp = clamp(wet * (.62 + .38 * (1. - gH)) + edge * .3, 0., 1.) * (1. - snow);
    float por = clamp(gAb * .5 + .35, .3, .8); gC *= mix(1., mix(.66, .46, por), damp); gC = mix(gC, gC * gC * 2.2 + gC * .35, damp * .25); gR = mix(gR, max(.26, gR * .5), damp * .85);
    vec3 mur = mix(gC * .55, ${C(0x3a3226, .5)}, .35 + .25 * (1. - min(gAb, 1.))); gC = mix(gC, mur, pud * .85); gR = mix(gR, .10, pud); vec2 rp = vec2(0.);
    #if Q_LEVEL >= 1
    if (sky > .1 && !in_) rp = tRain(pw, gPx) * .30;
    #endif
    vec2 wv = (texture2D(uNoise, pw * .31 + uWind.xy * uTime * .06).gb - .5) * .05 * (.4 + uWind.z); gD = mix(gD * mix(1., .72, damp), rp + wv, pud); gRefl = clamp(pud + damp * .10 * (1. - under), 0., 1.); ao = mix(ao, max(ao, .85), pud);
  }
  if (snow > 0.) { vec2 dr = (vec2(texture2D(uNoise, pw * .19 + vec2(.012, 0.)).r, texture2D(uNoise, pw * .19 + vec2(0., .012)).r) - texture2D(uNoise, pw * .19).r) * 2.6; vec3 sc = mix(${C(0xb9c1cb)}, ${C(0xe2e5e8)}, smoothstep(.3, .65, n3.r)); gC = mix(gC, sc, snow * .97); gD = mix(gD, -dr + (n4.gr - .5) * .16, snow); gR = mix(gR, .8, snow); ao = mix(ao, mix(1., gShade, .8), snow); gSpark = snow; }
  gN = normalize(vec3(-dFdx(vWfx.y) * 0., 1., 0.) + vec3(gD.x, 0., gD.y)); if (vWn.y < .9995) gN = normalize(vWn + vec3(gD.x, 0., gD.y)); if (gFace > .01) gN = normalize(mix(gN, normalize(vec3(gFaceN.x, .35, gFaceN.y)), gFace * (1. - snow)));
  gAO = clamp(ao, 0., 1.15); diffuseColor.rgb = max(gC, 0.); siRough = clamp(gR, .05, 1.); siMetal = 0.; siEmis = 0.;
}`;

const LIT = /* glsl */`if (gRefl > .003) { vec3 V = normalize(cameraPosition - vWfx), R = reflect(-V, normalize(mix(vec3(0., 1., 0.), gN, .8))); float fr = .04 + .96 * pow(1. - max(dot(V, gN), 0.), 5.); outgoingLight = mix(outgoingLight, tSky(vWfx, R, 2.5), clamp(gRefl * (fr * 2.4 + .16), 0., .85)); }
if (gSpark > .1) { vec3 V = normalize(cameraPosition - vWfx); outgoingLight += uSunColor * gSpark * pow(fract(th(floor(vWfx.xz * 34.)) + dot(V, vec3(3.1, 5.3, 2.7))), 26.) * .55 * (1. - uNight) * (1. - smoothstep(.02, .05, gPx)); }`;

export function groundMaterial(u: Record<string, THREE.IUniform>, q: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  applyWorldFx(m, { grime: 0, weather: false, uniforms: u, key: `terrain${q}`, fragPars: PARS.replace('__Q__', String(q)), fragColor: COLOR, fragLit: LIT });
  const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO; float dsh = mix(1., gAO, .45) * (1. - .75 * gSh); reflectedLight.directDiffuse *= dsh; reflectedLight.directSpecular *= dsh;');
  };
  return m;
}
