// Tahkimat BatchedMesh malzemesi: tek çizimde inşa / hasar / çöküş / stok / dönen parça / dikenli tel / kamuflaj ağı / tünel ağzı.
// Kaynaklar:
//  - aastep(): lygia/math/aastep.glsl — Matt DesLauriers (glsl-aastep, MIT). https://github.com/glslify/glsl-aastep
//  - "iç mekân haritalama" (kuKuyu) fikri: Joost van Dongen, "Interior Mapping" (2008) tekniği; kod burada sıfırdan yazıldı.
//  - Kalanı bu proje için yazıldı.
import * as THREE from 'three';
import { env } from '../shared/env';
import { uberMaterial } from '../shared/worldfx';

export const TEXELS = 5; // örnek başına texel: [built,damage,collapse,seed] [h0..h3] [h5..h8] [accent rgb, charge] [gunYaw, kick, halfW, halfD]
export const fortUniforms = { uFort: { value: null as THREE.DataTexture | null }, uPx: { value: 0.0006 } };

const VERT_PARS = /* glsl */`
attribute vec4 aPart; attribute vec4 aPiv;
uniform highp sampler2D uFort; uniform float uPx;
flat varying vec4 vFa; varying vec4 vFb; flat varying vec3 vFc; varying vec3 vVd;
vec3 gP, gN;
float kuRel(vec2 q, vec4 a, vec4 b){ // 3×3 göreli zemin yüksekliği (orta = 0), iki doğrusal
  vec2 g = clamp(q, -1., 1.) + 1., i = min(floor(g), vec2(1.)), f = g - i; float h[9];
  h[0]=a.x; h[1]=a.y; h[2]=a.z; h[3]=a.w; h[4]=0.; h[5]=b.x; h[6]=b.y; h[7]=b.z; h[8]=b.w;
  int k = int(i.x) + 3 * int(i.y);
  return mix(mix(h[k], h[k+1], f.x), mix(h[k+3], h[k+4], f.x), f.y);
}
mat2 kuRot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void kuFort(float id, vec3 P, vec3 N, mat4 bm, float shadow){
  int row = int(id + .5);
  vec4 f0 = texelFetch(uFort, ivec2(0, row), 0), h1 = texelFetch(uFort, ivec2(1, row), 0), h2 = texelFetch(uFort, ivec2(2, row), 0), f3 = texelFetch(uFort, ivec2(3, row), 0), f4 = texelFetch(uFort, ivec2(4, row), 0);
  float k = aPart.w, b = f0.x, dmg = f0.y, col = f0.z, rnd = fract(aPiv.w), ph = floor(aPiv.w) / 20., ap = 1., show = 1.;
  vec3 p = P, n = N, piv = aPiv.xyz; vec3 rv = fract(vec3(rnd * 7.13, rnd * 13.7, rnd * 29.3)) - .5;
  if (k > 4.5 && k < 5.5) { // iskele
    ap = smoothstep(.0, .1, b) * (1. - smoothstep(.9, .985, b)); show = step(.01, ap) * step(col, 0.); p.y *= ap;
  } else if (k > 5.5 && k < 6.5) { // moloz
    ap = smoothstep(.2, .9, col) * (1. - smoothstep(14., 18., col)); show = step(.01, ap); p.y = p.y * ap - (1. - ap) * .12;
  } else {
    if (aPart.z >= 0. && f3.w <= aPart.z + .001) show = 0.;
    ap = b > .999 ? 1. : clamp((b * 1.07 - aPart.x) / .11, 0., 1.);
    float br = smoothstep(aPart.y - .05, aPart.y + .01, dmg);
    if (br > 0.) { p = piv + (p - piv) * (1. - .5 * br); p.xy = piv.xy + kuRot(br * rv.x * 3.) * (p.xy - piv.xy); p.y -= br * piv.y * .9; p.xz += rv.xz * br; if (br > .98) show = 0.; }
    if (ap > .001 && ap < 1.) { float e = 1. - ap; p = piv + (p - piv) * (1. - .25 * e * e); p.y += e * e * .45; }
    if (k > 2.5 && k < 3.5) { mat2 r = kuRot(uTime * (.7 + rnd * .5) * step(.99, b) * step(col, 0.)); p.xz = piv.xz + r * (p.xz - piv.xz); n.xz = r * n.xz; }
    else if (k > 3.5 && k < 4.5) { p.x -= f4.y * .09; mat2 r = kuRot(f4.x); p.xz = piv.xz + r * (p.xz - piv.xz); n.xz = r * n.xz; }
    else if ((k > 1.5 && k < 2.5) || (k > 7.5 && k < 8.5)) { float w = (.4 + uWind.z) * .045; p.y += sin(uTime * 1.9 + P.x * 1.7 + P.z * 1.3 + f0.w * 40.) * w; p.x += sin(uTime * 1.3 + P.z * 2.1) * w * .5; }
    if (col > 0.) { // çöküş
      float c = smoothstep(0., 1., col * (.85 + rnd * .5)); vec2 q = p.xy - piv.xy; p.xy = piv.xy + kuRot(c * rv.x * 2.2) * q; q = p.zy - piv.zy; p.zy = piv.zy + kuRot(c * rv.y * 2.2) * q;
      p.xz += (normalize(piv.xz + rv.xz + .001) * .7 + rv.xz) * c; p.y = p.y * (1. - .88 * c) + sin(c * 3.14) * .35 * rnd - c * c * .3; if (col > 1.25) show = 0.; ap = 1.;
    }
  }
  vec4 wp = bm * vec4(p, 1.);
  if (k > .5 && k < 1.5) { float r = shadow > .5 ? .012 : max(0., uPx * distance(wp.xyz, cameraPosition) * .62 - .011); p += N * r; }
  float rel = kuRel(P.xz / max(f4.zw, vec2(.1)), h1, h2); p.y += rel;
  if (show < .5 || (shadow > .5 && ap < .02)) p = vec3(0., -20., 0.);
  vFa = vec4(k, aPart.x, f0.w, rnd); vFb = vec4(ap, P.y - piv.y - ph * ap * 1.15, dmg, col); vFc = f3.rgb;
  vVd = P - (transpose(mat3(bm)) * (cameraPosition - bm[3].xyz) - vec3(0., rel, 0.));
  gP = p; gN = n;
}`;

const NET = /* glsl */`
float kuNet(vec3 o, float sd){ vec2 q = o.xz * .062 + sd * 3.; return texture2D(uNoise, q).g * .7 + texture2D(uNoise, q * 2.7 + .4).g * .3; }`;

const FRAG_PARS = /* glsl */`
uniform float uPx;
flat varying vec4 vFa; varying vec4 vFb; flat varying vec3 vFc; varying vec3 vVd; vec3 gLit; float gLitOn;
${NET}
float kuAa(float th, float v){ float w = .7 * length(vec2(dFdx(v), dFdy(v))); return smoothstep(th - w, th + w, v); } // aastep — Matt DesLauriers (MIT)
/** Tünel ağzı: düz yüzeyde ışın-kutu kesişimiyle sahte kuyu; kütük kaplama, merdiven, dipte sıcak ışık. */
vec3 kuKuyu(vec3 ro, vec3 rd, float s, float D){
  vec3 inv = 1. / rd; float tx = (sign(rd.x) * s - ro.x) * inv.x, tz = (sign(rd.z) * s - ro.z) * inv.z, ty = -D * inv.y, t = min(min(tx, tz), ty);
  vec3 h = ro + rd * t; float dep = -h.y; vec3 c; float n = texture2D(uNoise, vec2(h.x + h.z, h.y) * .35).r;
  if (ty <= t + 1e-4) c = vec3(.30, .20, .11) * (.7 + n * .6);
  else { float lg = abs(fract(dep * 3.3) - .5) * 2.; c = mix(vec3(.17, .115, .066), vec3(.05, .035, .022), smoothstep(.62, 1., lg)) * (.6 + n * .8); }
  float day = exp(-dep * 1.05), warm = smoothstep(.3, 1., dep / D) * (1. - .5 * smoothstep(0., s * 1.5, length(h.xz)));
  vec3 L = uSunColor * day * .9 + uSkyColor * day * .7 + vec3(1., .55, .2) * warm * 1.7;
  float px = -s + .2, tl = (px - ro.x) * inv.x; vec3 q = ro + rd * tl;
  if (rd.x < 0. && tl > 0. && tl < t) { float ra = step(abs(abs(q.z) - .27), .045), ru = step(abs(fract(-q.y * 2.9) - .5), .15) * step(abs(q.z), .27); if (ra + ru > .5) { float d2 = -q.y; return vec3(.46, .33, .19) * (uSunColor * exp(-d2 * .9) + vec3(1., .55, .2) * smoothstep(.3, 1., d2 / D) * 1.2 + .03); } }
  return c * L;
}`;

const FRAG_COLOR = /* glsl */`
gLitOn = 0.; float fk = vFa.x;
bool isScaf = fk > 4.5 && fk < 6.5;
diffuseColor.rgb = mix(diffuseColor.rgb, vFc * (.75 + .25 * kulRough), vMat.w);
if (fk > 1.5 && fk < 2.5) { float nn = kuNet(vObj, vFa.z); if (nn < .455) discard; diffuseColor.rgb *= .72 + smoothstep(.45, .62, nn) * .55; }
if (!isScaf) {
  if (vFb.x < .999 && (vFb.x < .02 || vFb.y > 0.)) { // henüz yerleşmemiş: ip/tel çerçeve izi
    vec3 gq = vObj * 2.5, gw = fwidth(gq) * .6 + .008, gl = smoothstep(gw, vec3(0.), .5 - abs(fract(gq) - .5)) * step(abs(normalize(cross(dFdx(vObj), dFdy(vObj)))), vec3(.8));
    float ln = max(gl.x, max(gl.y, gl.z)); if (ln < .4 || mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) > .5) discard;
    diffuseColor.rgb = mix(vec3(.72, .62, .44), vFc, .35); kulEmis = .12; kulRough = 1.; kulMetal = 0.;
  }
  float bn = texture2D(uNoise, vWfx.xz * .21 + vWfx.y * .17).r + (texture2D(uNoise, vWfx.zy * .6).g - .5) * .3;
  float scorch = smoothstep(.62, .95, bn * .75 + vFb.z * .62 + min(vFb.w, 1.) * .25) * smoothstep(.04, .25, vFb.z + vFb.w);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .024, .021), scorch * .86); kulRough = mix(kulRough, .97, scorch); kulEmis *= 1. - step(.001, vFb.w);
}
if (fk > 6.5 && fk < 7.5) { float bl = smoothstep(.72, .78, fract(uTime * .8 + vFa.z)) * (1. - smoothstep(.93, .99, fract(uTime * .8 + vFa.z))); kulEmis *= .08 + bl * 1.6; diffuseColor.rgb *= .4 + .6 * bl; }
if (fk > 9.5) kulEmis *= .8 + .2 * sin(uTime * 7. + vFa.w * 40.) * sin(uTime * 3.1 + vFa.z * 9.);
if (fk > 8.5 && fk < 9.5 && vFb.x > .98) { gLitOn = 1.; gLit = kuKuyu(vObj - vec3(0., .44, 0.), normalize(vVd), .86, 3.3); }
`;

export function fortMaterial(): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const mat = uberMaterial({ grime: 0.75, key: 'forts-main', vertPars: VERT_PARS, vertMain: 'transformed = gP;', fragPars: FRAG_PARS, fragColor: FRAG_COLOR, fragLit: 'if (gLitOn > .5) outgoingLight = gLit;', uniforms: fortUniforms });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { base.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'kuFort(getIndirectIndex(gl_DrawID), position, normal, batchingMatrix, 0.);\n#include <beginnormal_vertex>\nobjectNormal = gN;'); };
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fortUniforms, { uTime: env.uTime, uWind: env.uWind, uNoise: env.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWind; varying vec3 vObj;\n${VERT_PARS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nkuFort(getIndirectIndex(gl_DrawID), position, normal, batchingMatrix, 1.); transformed = gP; vObj = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uNoise; varying vec3 vObj; flat varying vec4 vFa; varying vec4 vFb;\n${NET}`).replace('#include <map_fragment>', '#include <map_fragment>\nif (vFa.x > 1.5 && vFa.x < 2.5 && kuNet(vObj, vFa.z) < .455) discard; if (vFb.x < .999 && vFb.y > 0. && (vFa.x < 4.5 || vFa.x > 6.5)) discard;');
  };
  depth.customProgramCacheKey = () => 'kul-forts-depth';
  return { mat, depth };
}

/** Karıştırıcı halkası: direk tepesinde yayılan, titrek, soluk dalga. (özgün) */
export function haloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: env.uTime, uNoise: env.uNoise },
    vertexShader: /* glsl */`attribute vec4 aTint; varying vec2 vP; varying vec4 vT; uniform float uTime;
      void main(){ vP = position.xz; vT = aTint; vec3 p = position; float r = length(p.xz); p.y += sin(r * 9. - uTime * 5.) * .02 * r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */`varying vec2 vP; varying vec4 vT; uniform float uTime; uniform sampler2D uNoise;
      void main(){ float r = length(vP), a = atan(vP.y, vP.x); if (r > 1.) discard;
        float n = texture2D(uNoise, vec2(a * .32 + vT.w, r * .5 - uTime * .12)).r;
        float w = r * 3.2 - uTime * .9 + vT.w * 5. + (n - .5) * .5, ring = smoothstep(.80, .93, fract(w)) * (1. - smoothstep(.94, 1., fract(w)));
        float brk = smoothstep(.38, .6, texture2D(uNoise, vec2(a * .8, floor(w) * .37 + uTime * .05)).r); // kopuk halka parçaları
        float f = smoothstep(1., .35, r) * smoothstep(.04, .2, r), jit = .75 + .25 * sin(uTime * 23. + r * 30.);
        gl_FragColor = vec4(mix(vT.rgb, vec3(.8, .95, 1.), .35), 1.) * (ring * brk * f * .26 * jit + f * .008); 
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
