// Yeraltı galerisi malzemeleri. Sahne ışıklarından bağımsız: ampul/gün ışığı, tünel boyunca (duvardan sızmadan) yayılan bir ışık haritasından okunur.
// Kaynaklar:
//  - kuVoro(): lygia/generative/voronoi.glsl'den uyarlandı — Patricio Gonzalez Vivo, Prosperity Public License 3.0.0 (yalnız ticari olmayan).
//      Contributor: Patricio Gonzalez Vivo (patriciogonzalezvivo.com) · Source Code: https://github.com/patriciogonzalezvivo/lygia
//      Değişiklik: zaman kaldırıldı, hücre kimliği de döndürülüyor. Lisans metni: docs/credits/LICENSE-lygia.md
//  - kuR2(): lygia/generative/random.glsl random2 — David Hoskins, MIT (2014).
//  - Işık haritası, kesit yüksekliği, toprak dokusu, huzme ve hâleler bu proje için yazıldı.
import * as THREE from 'three';
import { env } from '../shared/env';

export const tunnelUniforms = {
  uTL: { value: null as THREE.DataTexture | null },  // hücre başına R: sıcak ışık /2, G: ampul fazı, B: gün ışığı, A: tünel maskesi
  uTV: { value: null as THREE.DataTexture | null },  // yeraltı görünürlüğü: R şimdi görünen, G keşfedilmiş, B kafa feneri
  uAway: { value: new THREE.Vector2(0, -1) },        // kameradan uzağa yatay yön
  uFade: { value: 0 }, uPxT: { value: 0.0006 },
};
export function tunnelU(): Record<string, THREE.IUniform> { return { ...tunnelUniforms, uTime: env.uTime, uNoise: env.uNoise, uFowOn: env.uFowOn, uMapSize: env.uMapSize, uSunColor: env.uSunColor }; }

const COMMON = /* glsl */`
uniform sampler2D uTL, uTV, uNoise; uniform float uTime, uMapSize, uFowOn, uFade; uniform vec3 uSunColor;
vec3 kuTLit(vec3 p, vec3 N, vec2 sp, float h, float ao){ // p: dünya, sp: ışık örnek noktası, h: zeminden yükseklik
  vec4 l = texture2D(uTL, sp / uMapSize); float e = .7;
  vec2 g = vec2(texture2D(uTL, (sp + vec2(e, 0.)) / uMapSize).r - texture2D(uTL, (sp - vec2(e, 0.)) / uMapSize).r, texture2D(uTL, (sp + vec2(0., e)) / uMapSize).r - texture2D(uTL, (sp - vec2(0., e)) / uMapSize).r);
  vec3 L = normalize(vec3(g.x * 3.2, (1.95 - h) * .42 + .1, g.y * 3.2)); float nl = clamp(dot(N, L) * .62 + .38, 0., 1.);
  float fl = 1. - .07 * (.5 + .5 * sin(uTime * 13. + l.g * 60.)) * step(.35, fract(uTime * .23 + l.g * 7.)), w = l.r * 2. * fl;
  vec3 warm = mix(vec3(1., .36, .10), vec3(1., .60, .27), smoothstep(.1, 1.1, w)) * w * (nl * nl * 1.25 + .10);
  vec3 day = mix(vec3(.55, .72, 1.), uSunColor, .35) * l.b * (max(N.y, 0.) * .85 + .2);
  float hl = texture2D(uTV, sp / uMapSize).b; vec3 head = vec3(1., .90, .74) * hl * (.35 + .65 * clamp(dot(N, normalize(vec3(0., .7, 0.) + (cameraPosition - p) * .004)), 0., 1.));
  return (warm * 2.5 + day * 1.5 + head * .75 + vec3(.040, .052, .078) * (.55 + .45 * N.y)) * ao;
}
vec3 kuTFow(vec3 c, vec2 sp){ vec2 f = mix(vec2(1.), texture2D(uTV, sp / uMapSize).rg, uFowOn); float l = dot(c, vec3(.3, .59, .11)); vec3 hid = mix(vec3(l), c, .7) * .55; return mix(mix(vec3(0.), hid, f.g), c, f.r) * uFade; }
/** Hiç görülmemiş kesimi çizme: düşman ağının planı sızmasın. */
void kuTHide(vec2 sp){ if (uFowOn > .5 && texture2D(uTV, sp / uMapSize).g < .02) discard; }`;

/** Tünel gövdesi: aT = (dikey oran 0..1, duvara uzaklık (kapakta) ya da maske değeri (zeminde), dışa yön xz), aK = 0 zemin / 1 duvar / 2 kapak. */
export function tunnelMaterial(H: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: tunnelU(), side: THREE.DoubleSide,
    vertexShader: /* glsl */`
attribute vec4 aT; attribute float aK; uniform sampler2D uTL, uNoise; uniform float uMapSize; uniform vec2 uAway; varying vec3 vW; varying vec4 vT; varying float vK; varying float vH;
/** Kesit yüksekliği: kameraya yakın duvar, arkasındaki zemini kapatmayacak kadar alçalır. */
float capH(vec2 q){ float h = ${H.toFixed(2)}; for (int i = 0; i < 7; i++) { float d = .2 + float(i) * .42, m = texture2D(uTL, (q + uAway * d) / uMapSize).a; h = min(h, mix(${H.toFixed(2)}, .30 + d * .92, smoothstep(.25, .6, m))); } return h; }
void main(){
  vec3 p = position; float n = texture2D(uNoise, vec2(p.x + p.z * .37, p.z - p.x * .21) * .19 + aT.x * .43).r - .5, off;
  if (aK > 1.5) off = .16 * (1. - clamp(aT.y, 0., 1.)); else off = .16 * aT.x + n * .85 * sin(aT.x * 3.14159) * step(.5, aK);
  vH = aT.x * capH(p.xz); p.y += vH; p.xz += aT.zw * off; vW = p; vT = aT; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
varying vec3 vW; varying vec4 vT; varying float vK; varying float vH; ${COMMON}
vec2 kuR2(vec2 p){ vec3 q = fract(p.xyx * vec3(443.897, 441.423, .0973)); q += dot(q, q.yzx + 19.19); return fract((q.xx + q.yz) * q.zy); } // David Hoskins, MIT
vec4 kuVoro(vec2 uv){ vec2 i = floor(uv), f = fract(uv); vec4 r = vec4(0., 0., 0., 10.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), q = kuR2(i + o), d = o + q * .8 + .1 - f; float l = length(d); if (l < r.w) r = vec4(d, q.x, l); } return r; }
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, cameraPosition - vW) < 0.) N = -N;
  vec2 o = vT.zw; float n1 = texture2D(uNoise, vW.xz * .11).r, n2 = texture2D(uNoise, vW.xz * .63 + .2).g, ao = 1.; vec3 c; vec2 sp = vW.xz;
  vec3 dry = vec3(.235, .150, .082), wet = vec3(.098, .063, .036), clay = vec3(.30, .165, .085);
  if (vK < .5) { // zemin: çiğnenmiş toprak, çakıl, nemli leke
    vec4 v = kuVoro(vW.xz * 3.1); c = mix(wet, dry, smoothstep(.32, .66, n1 * .7 + n2 * .35)); c *= .80 + .4 * n2;
    if (v.z > .88 && v.w < .27) { c = mix(vec3(.13, .115, .098), vec3(.21, .185, .155), v.z * 8. - 7.) * (1.15 - v.w * 1.6); N = normalize(N + vec3(v.x, 0., v.y) * -1.6); }
    N = normalize(N + vec3(n1 - .5, 0., n2 - .5) * .55); ao = mix(.30, 1., smoothstep(.40, .92, vT.y));
  } else if (vK < 1.5) { // duvar: katman çizgileri + kazma izleri
    vec2 tn = vec2(-o.y, o.x); float s = abs(o.x) > abs(o.y) * 1.35 ? vW.z : vW.x, y = vH, yy = vW.y; vec2 q = vec2(s * 1.0 + y * .75, y * 1.15 - s * .32) * vec2(3.4, 1.7); vec4 v = kuVoro(q + n1);
    float st = yy * 2.3 + (texture2D(uNoise, vec2(s * .06, .3)).r - .5) * 2.2, band = smoothstep(.2, .8, texture2D(uNoise, vec2(floor(st) * .37, .5)).g); c = mix(mix(wet, dry, .35 + .5 * n2), clay, band * .45 * smoothstep(.5, .3, abs(fract(st) - .5)));
    c *= .62 + .75 * smoothstep(.62, .10, v.w); N = normalize(N + vec3(tn.x * v.x, v.y * .8, tn.y * v.x) * -1.15);
    if (v.z > .93 && v.w < .33) c = vec3(.20, .185, .165);
    sp -= o * .55; ao = mix(.38, 1., smoothstep(.0, .55, y)); 
  } else { // kesit kapağı: koyu düz toprak, tünele bakan kenarda ince ışık
    float edge = 1.75 + (n2 - .5) * 1.1 + (n1 - .5) * 1.4; if (vT.y > edge) discard; vec4 v = kuVoro(vW.xz * 2.2);
    c = mix(wet, dry, .15 + .3 * n1) * .42 * (.8 + .4 * n2); if (v.z > .86 && v.w < .26) c = vec3(.085, .08, .072); c *= mix(1., .12, smoothstep(.15, edge, vT.y)); c *= 1. + 1.8 * smoothstep(.13, .02, vT.y);
    sp -= o * .35; N = normalize(N + vec3(v.x, 0., v.y) * -.3);
  }
  vec3 L = kuTLit(vW, N, sp, vH, ao); kuTHide(sp); gl_FragColor = vec4(kuTFow(c * L, sp), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** Ahşap/eşya/kablo: köşe renkli geometri, aynı ışık haritası. BatchedMesh ve düz Mesh ile çalışır. */
export function tunnelPropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: tunnelU(), vertexColors: true,
    vertexShader: /* glsl */`
#include <batching_pars_vertex>
attribute vec4 aMat; varying vec3 vW, vN, vC; varying vec4 vM; varying float vH;
void main(){
  mat4 m = modelMatrix; float base = position.y;
  #ifdef USE_BATCHING
  m = m * getBatchingMatrix(getIndirectIndex(gl_DrawID));
  #else
  base = 2.05;
  #endif
  vec4 w = m * vec4(position, 1.); vW = w.xyz; vN = mat3(m) * normal; vC = color; vM = aMat; vH = base; gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */`
varying vec3 vW, vN, vC; varying vec4 vM; varying float vH; ${COMMON}
void main(){
  vec3 N = normalize(vN); vec3 an = abs(N); vec2 q = an.y > .6 ? vW.xz : an.x > an.z ? vW.zy : vW.xy; float n = texture2D(uNoise, q * .5).g, m = texture2D(uNoise, q * .11).r; vec3 c = vC * (.72 + .56 * n) * (.8 + .4 * m);
  vec3 L = kuTLit(vW, N, vW.xz, vH, mix(.55, 1., smoothstep(0., .5, vH))); vec3 V = normalize(cameraPosition - vW); float sp = pow(max(dot(reflect(-V, N), normalize(vec3(.1, .9, .1))), 0.), 18.) * (1. - vM.x) * 2.;
  float fade = 1. - smoothstep(3.4, 5.3, vH) * .75; vec3 e = vC * vM.z * 7. * (.94 + .06 * sin(uTime * 13. + texture2D(uTL, vW.xz / uMapSize).g * 60.));
  kuTHide(vW.xz); gl_FragColor = vec4(kuTFow(c * L * (1. + sp) * fade + e, vW.xz), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** Ampul hâlesi + altındaki tozlu ışık konisi (kameraya dönük kare). */
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: tunnelU(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`varying vec2 vP; varying vec3 vW; varying float vS; void main(){ vec3 c = instanceMatrix[3].xyz; vS = instanceMatrix[0].x; vP = position.xy; vec3 r = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), u = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y); vW = c; gl_Position = projectionMatrix * viewMatrix * vec4(c + (r * position.x + u * position.y) * 1.9, 1.); gl_Position.z -= .0004 * gl_Position.w; }`,
    fragmentShader: /* glsl */`varying vec2 vP; varying vec3 vW; varying float vS; ${COMMON}
void main(){ float r = length(vP); if (r > 1.) discard; float a = exp(-r * r * 110.) * .55 + exp(-r * 6.5) * .17;
  float y = -vP.y, cone = smoothstep(.0, .12, y) * smoothstep(.12 + y * .75, y * .2, abs(vP.x)) * smoothstep(1., .1, r), du = texture2D(uNoise, vec2(vP.x * .3 + vS, vP.y * .3 - uTime * .012)).r; a += cone * (.03 + .11 * du * du);
  float fl = 1. - .07 * (.5 + .5 * sin(uTime * 13. + vS * 60.)); gl_FragColor = vec4(kuTFow(vec3(1., .56, .22) * a * fl * smoothstep(1., .7, r) * 1.15, vW.xz), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** Girişten inen gün ışığı huzmesi. */
export function shaftMaterial(h: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: tunnelU(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`varying vec3 vO, vW, vN; void main(){ vO = position; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`varying vec3 vO, vW, vN; ${COMMON}
void main(){ vec3 V = normalize(cameraPosition - vW); float f = abs(dot(normalize(vec3(vN.x, 0., vN.z)), normalize(vec3(V.x, 0., V.z)))), y = vO.y / ${h.toFixed(2)}, a = atan(vO.z, vO.x);
  float st = texture2D(uNoise, vec2(a * .35 + .1, y * .05 + uTime * .006)).r, du = texture2D(uNoise, vec2(a * .5 + uTime * .01, y * 1.4 + uTime * .02)).g;
  float k = pow(f, 1.6) * smoothstep(1.02, .72, y) * (.35 + .65 * smoothstep(-.05, .5, y)) * (.35 + 1.1 * st) + pow(du, 7.) * f * .5;
  gl_FragColor = vec4(kuTFow(mix(vec3(.62, .78, 1.), uSunColor, .5) * k * .13, vW.xz), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
