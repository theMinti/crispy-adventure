// Piyade malzemeleri: kemik dokusundan iki kemik skinning, parça maskeleme, giysi tonu/kamuflaj, kumaş parıltısı, kenar ışığı, ceset solması.
import * as THREE from 'three';
import { uberMaterial } from '../shared/worldfx';
import { NB } from './rig';

export const TEX_W = NB * 2 + 3; // kemik başına (dördey, konum) + 3 parametre

const SKIN_PARS = /* glsl */`
attribute float aSlot; attribute vec4 aSkin; uniform highp sampler2D uBones;
vec3 infQRot(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
bool infShown(float m, vec4 a){ // maske grubu: 1 baş, 2 alet, 3 gövde çeşidi, 4 kıdem, 5 bit açıkken gizli, 6 bit açıkken görünür
  float g = floor(m / 16.), k = m - g * 16.;
  if (g < .5) return true;
  if (g < 1.5) return abs(mod(a.x, 8.) - k) < .5;
  if (g < 2.5) return abs(a.y - k) < .5;
  if (g < 3.5) return abs(floor(a.x / 8.) - k) < .5;
  if (g < 4.5) return a.w >= k - .5;
  float on = mod(floor(a.z / exp2(k) + .01), 2.);
  return g < 5.5 ? on < .5 : on > .5;
}`;
const SKIN_MAIN = /* glsl */`
int infS = int(aSlot + .5); vec4 infA = texelFetch(uBones, ivec2(${NB * 2}, infS), 0);
vec3 sknP, sknN;
if (infShown(aSkin.w, infA)) {
  int b0 = int(aSkin.x + .5) * 2; vec4 q0 = texelFetch(uBones, ivec2(b0, infS), 0); vec3 t0 = texelFetch(uBones, ivec2(b0 + 1, infS), 0).xyz;
  sknP = infQRot(q0, position) + t0; sknN = infQRot(q0, normal);
  if (aSkin.z > .001) { int b1 = int(aSkin.y + .5) * 2; vec4 q1 = texelFetch(uBones, ivec2(b1, infS), 0); vec3 t1 = texelFetch(uBones, ivec2(b1 + 1, infS), 0).xyz;
    sknP = mix(sknP, infQRot(q1, position) + t1, aSkin.z); sknN = normalize(mix(sknN, infQRot(q1, normal), aSkin.z)); }
} else { sknP = vec3(0., -900., 0.); sknN = vec3(0., 1., 0.); }
`;

export function bodyMaterial(bones: THREE.DataTexture): THREE.MeshStandardMaterial {
  const mat = uberMaterial({
    objectNoise: true, grime: 0.42, key: 'infantry2', uniforms: { uBones: { value: bones }, uRim: { value: 1 } }, vertPars: SKIN_PARS + '\nvarying vec4 vInf;',
    vertMain: /* glsl */`
{ vec4 tp = texelFetch(uBones, ivec2(${NB * 2 + 1}, infS), 0), pn = texelFetch(uBones, ivec2(${NB * 2 + 2}, infS), 0); float pc = aMat.w;
  vInf = vec4(pc < .1 ? vec3(1.) : pc < .3 ? mix(vec3(.3, .235, .2), vec3(1.12, 1.06, 1.02), pn.w) : pc < .55 ? tp.rgb : pn.rgb, tp.w); }`,
    fragPars: /* glsl */`
varying vec4 vInf; uniform float uRim;
// Charlie kumaş dağılımı — lygia/lighting/common/charlie.glsl (Patricio Gonzalez Vivo, Prosperity License 3.0, ticari olmayan);
// kuram: Estevez & Kulla 2017, "Production Friendly Microfacet Sheen BRDF". https://github.com/patriciogonzalezvivo/lygia
float infCharlie(const in float NoH, const in float rough){ float ia = 1. / rough, c2 = NoH * NoH, s2 = max(1. - c2, .0078125); return (2. + ia) * pow(s2, ia * .5) / 6.2831853; }
// Interleaved gradient noise — lygia/color/dither/interleavedGradientNoise.glsl'den uyarlandı (aynı yazar/lisans); kuram: Jimenez 2014.
float infIgn(vec2 st){ st = floor(st); return fract(52.982919 * fract(dot(vec2(.06711, .00584), st))); }`,
    fragColor: /* glsl */`
{ float pc = vMat.w; diffuseColor.rgb *= vInf.rgb;
  if ((pc > .45 && pc < .55) || pc > .65) { // lekeli kamuflaj: iki ölçek, ~15-20 cm benek
    float a = texture2D(uNoise, vObj.xy * .66 + vObj.z * .43).r, b = texture2D(uNoise, vObj.zy * .92 + vObj.x * .57 + .37).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.56, .56, .5), smoothstep(.5, .53, a)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.32, 1.27, 1.16), smoothstep(.58, .61, b)); }
  diffuseColor.rgb *= mix(vec3(.72, .66, .58), vec3(1.), smoothstep(.02, .55, vObj.y + (n2.r - .5) * .35 + step(1.9, abs(vMat.x)))); // dizden aşağısı tozlu/çamurlu
  float fd = vInf.a; if (fd > 0.) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .068, .036), min(.85, fd * 1.1)); kulEmis *= 1. - fd; if (fd > .55 && infIgn(gl_FragCoord.xy) < (fd - .55) / .45) discard; }
}`.replace('n2.r', 'texture2D(uNoise, vObj.xz * 1.7 + vObj.y).r'),
    fragLit: /* glsl */`
{ vec3 V = normalize(cameraPosition - vWfx), N = normalize(vWn); float nv = clamp(dot(N, V), 0., 1.), rm = pow(1. - nv, 2.6), nl = dot(N, uSunDir), alive = 1. - vInf.a;
  float pc = vMat.w, far = smoothstep(35., 95., distance(cameraPosition, vWfx)); // uzakta kenar ışığı ve bant güçlenir: siluet zeminden ayrılsın
  if (vMat.z > .1) outgoingLight += diffuseColor.rgb * far * alive * .55;
  if (pc > .35) outgoingLight += diffuseColor.rgb * uSunColor * infCharlie(clamp(dot(N, normalize(V + uSunDir)), 0., 1.), .55) * clamp(nl, 0., 1.) * .55 * (1. - uWet * .8);
  outgoingLight += (uSkyColor * .2 + uSunColor * .34 * clamp(nl * .7 + .35, 0., 1.)) * rm * (.4 + .6 * clamp(N.y * .5 + .6, 0., 1.)) * uRim * (1. + far * 1.3) * alive * mix(vec3(1.), diffuseColor.rgb * 3., .55); }`,
  });
  const inner = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    inner.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', SKIN_MAIN + 'vec3 objectNormal = sknN;').replace('#include <begin_vertex>', 'vec3 transformed = sknP;').replace('vec3 wn = normal;', 'vec3 wn = sknN;');
  };
  return mat;
}
export function depthMaterial(bones: THREE.DataTexture): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = sh => { sh.uniforms.uBones = { value: bones }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_PARS).replace('#include <begin_vertex>', SKIN_MAIN + 'vec3 transformed = sknP;'); };
  m.customProgramCacheKey = () => 'infantryDepth1'; return m;
}

/** Ayak altı temas gölgesi + yaralı/ceset altında koyu leke. Tek örneklenmiş dörtgen çağrısı. */
export function blobMaterial(noise: THREE.IUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { uNoise: noise },
    vertexShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aP, aS; attribute vec2 aN; varying vec2 vU; varying vec4 vS; varying vec2 vW;
void main(){ vec2 q = position.xz * aS.xy; float c = cos(aP.w), s = sin(aP.w); vec2 w = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 p = aP.xyz + vec3(w.x, .035 + dot(w, aN), w.y); vU = position.xz; vS = aS; vW = p.xz; vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; varying vec2 vU; varying vec4 vS; varying vec2 vW;
void main(){
#include <logdepthbuf_fragment>
  float r = length(vU), a = smoothstep(1., .12, r); a *= a * vS.z; float n = texture2D(uNoise, vW * .45).r, st = vS.w * smoothstep(.62, .3, r + (n - .5) * .9);
  float al = 1. - (1. - a) * (1. - st * .62); if (al < .004) discard; gl_FragColor = vec4(mix(vec3(.012, .013, .018), vec3(.075, .018, .012), st * .8), al);
}`,
  });
}
