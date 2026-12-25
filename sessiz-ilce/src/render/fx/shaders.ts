// Parçacık shader'ları: aydınlatılan duman/toz/kan sisi (PUFF), additif parıltı/kıvılcım/iz (GLOW), sürekli alev (FLAME).
// PUFF ve GLOW iskeleti KÜL HATTI oyunumuzdan taşındı; ışık ızgarası, görüş maskesi ve düz zemine uyarlandı.
import { WORLD_PARS_GLSL } from '../shared/worldfx';
import { ATLAS_COLS, ATLAS_ROWS } from './bake';
import { PER_ROW, TPP } from './pool';

/** Karacisim: lygia/color/space/k2rgb.glsl — Patricio Gonzalez Vivo, Prosperity 3.0 (yalnız ticari olmayan). Bkz. LICENSE-lygia.md. Uyarlama: yalnız <6500 K dalı, ekran→doğrusal üs. */
export const BLACKBODY = /* glsl */`
vec3 k2rgb(float t){
  float p = pow(t, -1.5), l = log(t);
  vec3 c = clamp(vec3(220000. * p + .5804, .3923 * l - 2.4431, .7615 * l - 5.681), 0., 1.);
  return pow(c, vec3(2.05));
}
vec3 fireCol(float T){ T = clamp(T, 0., 1.6); return k2rgb(1000. + 1500. * T) * (T * T * T * (1.2 + 4.6 * T)); }`;

/** önçarpımlı çıktı + ton eşleme (hedef ekransa) */
const OUT_PM = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= k;`;

const CAM = /* glsl */`vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), Z = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);`;

const COMMON_VERT = /* glsl */`
precision highp sampler2D;
attribute float aIdx;
uniform sampler2D uData; uniform float uT, uPx;
uniform vec3 uSunI, uSkyI, uGndI;
${WORLD_PARS_GLSL}
vec4 D(int i, int k){ return texelFetch(uData, ivec2((i % ${PER_ROW}) * ${TPP} + k, i / ${PER_ROW}), 0); }
void kill(){ gl_Position = vec4(2., 2., 2., 1.); }`;
/** İç mekânda rüzgâr yok: gökyüzü erişimiyle kısılır. */
const WIND = /* glsl */`vec3 windV(vec3 p){ return vec3(uWind.x, 0., uWind.y) * (.12 + uWind.z) * 2.2 * texture2D(uLight, p.xz / uN).a; }`;

/** Hem aydınlatılan duman hem kendinden ışıklı ateş: önçarpımlı alfa ile tek çizimde. */
export const PUFF_VERT = /* glsl */`
${COMMON_VERT}
${WIND}
uniform vec4 uPL[3]; uniform vec3 uPLc[3];
varying vec2 vP; varying vec3 vW;
flat varying vec3 vC0, vC1, vC2, vC3, vC4, vC5; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vF; flat varying vec3 vHaze;
void main(){
  int i = int(aIdx + .5); vec4 a = D(i, 0), b = D(i, 1);
  float t = uT - a.w, u = t / b.w; if (t < 0. || u >= 1.) { kill(); return; }
  vec4 c = D(i, 2), col = D(i, 3), d = D(i, 4), ax = D(i, 5), w = D(i, 6), g = D(i, 7);
  int fl = int(w.w + .5); float var = float((fl >> 4) & 7); bool loop = (fl & 128) != 0; float leak = float((fl >> 8) & 1);
  float k = max(c.z, .01), e = (1. - exp(-k * t)) / k; vec3 wd = windV(a.xyz) * w.x;
  vec3 p = a.xyz + b.xyz * e + (wd + vec3(0., c.w, 0.)) * (t - e);
  p.xz += wd.xz * max(0., p.y - a.y) * .05 * min(t, 6.);
  float seed = fract(a.w * 7.13 + aIdx * .377);
  if (w.y > 0.) { vec3 n1 = texture2D(uNoise, p.xz * .07 + vec2(seed, t * .035)).rgb - .5, n2 = texture2D(uNoise, vec2(p.y * .1 - t * .03, seed)).rgb - .5; p += vec3(n1.r + n2.g * .6, (n2.r + n1.g) * .45, n1.g - n1.r * .4 + n2.r * .7) * w.y * min(1., t * 1.4) * (1. + .25 * t); }
  float s = mix(c.x, c.y, 1. - exp(-t / max(g.x, .01)));
  p.y = max(p.y, s * .22);
  ${CAM}
  vec2 up; float st = 1.;
  if (ax.w > 0.) { vec3 av = ax.xyz + vec3(0., c.w * .1 * t, 0.); vec2 q = vec2(dot(av, R), dot(av, U)); float l = length(q); up = l > .02 ? q / l : vec2(0., 1.); st = 1. + ax.w * min(l, 1.); }
  else { float r = d.x + d.y * (1. - exp(-t * .8)) * 1.25; up = vec2(-sin(r), cos(r)); }
  vec3 Tu = R * up.x + U * up.y, Tr = R * up.y - U * up.x; vec2 q = position.xy;
  vec3 wp = p + Tr * q.x * s + Tu * q.y * s * st;
  vP = q; vW = wp;
  // ortam küpü: 6 yönden gelen ışık. lg.a = gökyüzü erişimi, lg.rgb = lamba ızgarası
  vec4 lg = siLight(p, vec3(0.)); float sky = lg.a;
  float cl = siCloud(p) * smoothstep(.2, .9, sky), sh = w.z; vec3 sunC = uSunI * cl * sh, skyI = uSkyI * mix(.25, 1., sky);
  #define AXIS(L, C) { vec3 l = vec3(dot(L, Tr), dot(L, Tu), dot(L, Z)); vec3 l2 = l * l; vec3 cc = C; if (l.x > 0.) vC0 += cc * l2.x; else vC3 += cc * l2.x; if (l.y > 0.) vC1 += cc * l2.y; else vC4 += cc * l2.y; if (l.z > 0.) vC2 += cc * l2.z; else vC5 += cc * l2.z; }
  vec3 amb = (skyI * .75 + uGndI * .25) * .34 * (.45 + .55 * sh) + lg.rgb * uLightK * .3 * exp(-max(p.y - 2.6, 0.) * .45); vC0 = vC1 = vC2 = vC3 = vC4 = vC5 = amb;
  AXIS(uSunDir, sunC) AXIS(vec3(0., 1., 0.), skyI * .62 * (.4 + .6 * sh)) AXIS(vec3(0., -1., 0.), uGndI * .5 * sky)
  for (int j = 0; j < 3; j++) if (uPL[j].w > 0.) { vec3 dl = uPL[j].xyz - p; float d2 = dot(dl, dl), rr = uPL[j].w * uPL[j].w; if (d2 < rr) { float fall = 1. - d2 / rr; vec3 L = dl / sqrt(d2 + .01); vec3 pc = uPLc[j] * fall * fall / (d2 + s * s * .7 + 1.); AXIS(L, pc) vC0 += pc * .12; vC1 += pc * .12; vC2 += pc * .12; } }
  float vis = smoothstep(.1, .7, siVis(p));
  float fade = smoothstep(0., max(g.y, .001), t) * (1. - smoothstep(loop ? .82 : .45, 1., u));
  float frame = loop ? 2.6 + 1.7 * sin(t * .42 + seed * 6.28) + 2.2 * smoothstep(.8, 1., u) : ${ATLAS_ROWS - 1}. * pow(u, .72);
  vA = vec4(col.rgb, col.a * fade * mix(leak * .5, 1., vis)); vB = vec4(d.z * exp(-t / max(d.w, .01)) * mix(leak * .4, 1., vis), s, u, seed); vF = vec4(var, frame, 0., loop ? smoothstep(.75, 1., u) * .7 : u * u * .55);
  vHaze.y = floor(g.z) * .1; vHaze.z = min(st, 2.5); vHaze.x = clamp((1. - exp(-uHaze.x * max(0., distance(p, cameraPosition) - 20.))) * exp(-max(p.y, 0.) * uHaze.y), 0., .85);
  if (vA.a < .003 && vB.x < .02) { kill(); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  vec4 o = projectionMatrix * viewMatrix * vec4(wp + normalize(cameraPosition - p) * (s * .6 + .1), 1.); gl_Position.z = o.z / o.w * gl_Position.w; // hacmin ön yüzüne kaydır
}`;

export const PUFF_FRAG = /* glsl */`
precision highp sampler2D;
uniform sampler2D uA, uB, uNoise; uniform float uT, uBlend; uniform vec3 uHazeColor;
varying vec2 vP; varying vec3 vW;
flat varying vec3 vC0, vC1, vC2, vC3, vC4, vC5; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vF; flat varying vec3 vHaze;
${BLACKBODY}
void main(){
  float r2 = dot(vP, vP); if (r2 > 1.) discard;
  // küresel tahta: ışının zemine (y=0) kadar puf içinde aldığı yol; derinlik dokusu gerektirmez (teknik: Umenhoffer ve ark., "Spherical Billboards", 2006; kod bize ait)
  float h = sqrt(1. - r2) * vB.y; vec3 ray = normalize(vW - cameraPosition);
  float part = clamp((vW.y / max(-ray.y, .2) + h) / (2. * h + .04), 0., 1.);
  vec2 uv = (vP / 1.04 * .5 + .5); float f0 = floor(vF.y), f1 = min(f0 + 1., ${ATLAS_ROWS - 1}.), ff = vF.y - f0; vec2 inv = vec2(1. / ${ATLAS_COLS}., 1. / ${ATLAS_ROWS}.); float vr = mod(vF.x, ${ATLAS_COLS}.);
  if (vF.x > ${ATLAS_COLS - 1}.5) uv.x = 1. - uv.x;
  vec4 A = texture2D(uA, (uv + vec2(vr, f0)) * inv), B = texture2D(uB, (uv + vec2(vr, f0)) * inv);
  if (uBlend > .5) { vec2 u1 = (uv + vec2(vr, f1)) * inv; A = mix(A, texture2D(uA, u1), ff); B = mix(B, texture2D(uB, u1), ff); }
  if (vF.x > ${ATLAS_COLS - 1}.5) { float s = A.r; A.r = B.r; B.r = s; }
  vec4 n = texture2D(uNoise, vP * vec2(1., vHaze.z) * .16 * (.6 + .12 * vB.y) + vB.w * vec2(3.1, 7.7) + vec2(0., -uT * .012));
  float er = vF.w; float a0 = A.a * (.66 + .68 * n.r) - (vHaze.z - 1.) * .32 * smoothstep(-.2, 1., vP.y) * n.b; float al = clamp((a0 - er * .9) / vHaze.y, 0., 1.); al = al * al * (3. - 2. * al) * vA.a;
  al = pow(max(al, 0.), mix(1., 1.4, 1. - part)) * part;
  vec3 lit = A.r * vC0 + A.g * vC1 + A.b * vC2 + B.r * vC3 + B.g * vC4 + B.b * vC5, em = vec3(0.);
  lit *= vA.rgb * (.86 + .28 * n.g);
  if (vB.x > .02) { float hm = smoothstep(.3, .98, B.a + (n.r - .5) * .5 + (n.g - .5) * .25); float T = vB.x * (.3 + 1.05 * hm) - (1. - hm) * .16 - r2 * .1; T = max(T, 0.); em = fireCol(T) * 2.6 * smoothstep(.05, .6, A.a) * mix(.35, 1., part); lit *= 1. - .6 * min(1., T); }
  lit = mix(lit, uHazeColor * .9, vHaze.x); em *= 1. - vHaze.x * .6;
  vec3 c = lit * al + em; float k = max(al, clamp(max(c.r, max(c.g, c.b)), 0., 1.)); if (k < .004) discard;
  gl_FragColor = vec4(c / k, al);
  ${OUT_PM}
}`;

/** Additif: 0 parıltı, 1 kıvılcım, 2 mermi izi, 3 namlu yıldızı, 4 yönlü alev, 5 kor. */
export const GLOW_VERT = /* glsl */`
${COMMON_VERT}
${WIND}
varying vec2 vP; flat varying vec4 vA; flat varying vec4 vB;
void main(){
  int i = int(aIdx + .5); vec4 a = D(i, 0), b = D(i, 1); float t = uT - a.w, u = t / b.w; if (t < 0. || u >= 1.) { kill(); return; }
  vec4 c = D(i, 2), col = D(i, 3), d = D(i, 4), ax = D(i, 5), w = D(i, 6), g = D(i, 7); int fl = int(w.w + .5), kind = fl & 15; float leak = float((fl >> 8) & 1);
  ${CAM}
  float seed = fract(a.w * 7.13 + aIdx * .377), I = col.a, W = c.x; vec3 p, wp; vec2 q = position.xy;
  float px = uPx * distance(cameraPosition, a.xyz);
  if (kind == 1 || kind == 2 || kind == 4) { // iki uçlu şerit
    vec3 A, B;
    if (kind == 1) { float k = max(c.z, .01), t2 = max(0., t - c.y), e = (1. - exp(-k * t)) / k, e2 = (1. - exp(-k * t2)) / k; vec3 vt = vec3(0., c.w, 0.) + windV(a.xyz) * w.x; A = a.xyz + b.xyz * e + vt * (t - e); B = a.xyz + b.xyz * e2 + vt * (t2 - e2); if (A.y < .04) { A.y = .04 + (.04 - A.y) * .25; B.y = max(B.y, .04); } I *= 1. - u * u; }
    else if (kind == 2) { float L = length(ax.xyz), h = min(t * c.z, L), tl = max(0., t * c.z - c.y); vec3 dr = ax.xyz / max(L, .01); if (tl >= L) { kill(); return; } A = a.xyz + dr * h; B = a.xyz + dr * tl; }
    else { float grow = .6 + .4 * smoothstep(0., .35, u); A = a.xyz + ax.xyz * grow; B = a.xyz - ax.xyz * .06; W *= 1. - .4 * u; I *= 1. - u * u; }
    float wmin = px * (kind == 4 ? 1. : .8); float ww = max(W, wmin); I *= mix(1., W / ww, .7);
    vec3 m = (A + B) * .5; vec3 vd = normalize(cameraPosition - m), dr = A - B; float dl = length(dr); dr = dl > .001 ? dr / dl : U; vec3 sd = cross(dr, vd); float sl = length(sd); sd = sl > .05 ? sd / sl : R;
    wp = mix(B, A, q.y * .5 + .5) + sd * q.x * ww + dr * q.y * ww * .5; p = A;
  } else {
    float k = max(c.z, .01), e = (1. - exp(-k * t)) / k; p = a.xyz + b.xyz * e + (vec3(0., c.w, 0.) + windV(a.xyz) * w.x) * (t - e);
    if (w.y > 0.) { vec3 n1 = texture2D(uNoise, vec2(seed, t * .11)).rgb - .5; vec3 n2 = texture2D(uNoise, vec2(t * .09, seed)).rgb - .5; p += vec3(n1.r, n1.g, n2.r) * w.y * t * 2.; }
    float s = kind == 5 ? W : mix(W, c.y, 1. - exp(-t / max(g.x, .01))); if (kind == 5) { s = max(W, px * .8); I *= W / s * (.55 + .45 * sin(t * 30. + seed * 40.)); }
    I *= kind == 3 ? 1. - u * u : (1. - u) * (kind == 5 ? 1. : (1. - u));
    float cr = cos(d.x), sr = sin(d.x); vec3 o = R * (q.x * cr - q.y * sr) + U * (q.x * sr + q.y * cr); wp = p + o * s;
  }
  float vis = smoothstep(.1, .7, siVis(kind == 2 ? wp : p)); I *= mix(leak * .5, 1., vis); if (I < .004) { kill(); return; }
  vP = q; vA = vec4(col.rgb, I); vB = vec4(float(kind), seed, u, d.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  if (kind == 0 || kind >= 3) { vec4 o = projectionMatrix * viewMatrix * vec4(wp + normalize(cameraPosition - p) * (W * .7 + .1), 1.); gl_Position.z = o.z / o.w * gl_Position.w; }
}`;
export const GLOW_FRAG = /* glsl */`
uniform sampler2D uNoise; varying vec2 vP; flat varying vec4 vA; flat varying vec4 vB;
void main(){
  float I = 0., core = 0.; int kd = int(vB.x + .5); float r = length(vP);
  if (kd == 0) { float g = max(0., 1. - r); I = g * g * (.55 + 2.2 * g * g * g); core = g * g * g * g; }
  else if (kd == 1) { float y = vP.y * .5 + .5; I = (1. - abs(vP.x)) * y * y; I *= smoothstep(1., .85, abs(vP.y)) * 1.4; core = I * y * .8; }
  else if (kd == 2) { float y = vP.y * .5 + .5, x = 1. - abs(vP.x); I = x * (.05 + y * y * 1.1) * smoothstep(1., .94, y); core = x * x * smoothstep(.7, .97, y) * .5; }
  else if (kd == 3) { // yıldız biçimli namlu parlaması
    float a = atan(vP.y, vP.x), nn = vB.w; float ray = pow(abs(cos(a * nn * .5 + vB.y * 6.28)), 9.) * (.55 + .7 * texture2D(uNoise, vec2(floor(a * nn / 6.283 + .5) * .37, vB.y)).a);
    float g = max(0., 1. - r); I = smoothstep(1., 0., r / (.16 + .84 * ray)) * 1.1 + g * g * g * 1.8; core = pow(g, 5.) * 2.; }
  else if (kd == 4) { // yönlü alev: gövde genişler, ucu yırtılır
    float y = vP.y * .5 + .5; float n = texture2D(uNoise, vec2(vP.x * .12 + vB.y * 9., y * .3 - vB.z * .5 + vB.y)).r; float w = mix(.28, .95, smoothstep(0., .45, y)) * pow(max(0., 1. - y), .55) + .03; float f = 1. - abs(vP.x) / w; f = clamp(f * 1.2 + (n - .5) * 2.4 * y, 0., 1.); I = f * (1.5 - y); core = f * f * (1. - y) * 1.2; }
  else { float g = max(0., 1. - r); I = g * g * 2.; core = g * g; }
  vec3 c = (vA.rgb * I + vec3(1., .9, .7) * core * dot(vA.rgb, vec3(.4))) * vA.a; float m = max(c.r, max(c.g, c.b)), k = clamp(m, 0., 1.); if (m < .004) discard;
  gl_FragColor = vec4(c / k, 1.);
  ${OUT_PM} gl_FragColor.a = 0.;
}`;

/**
 * Sürekli alev (her karede CPU'dan yazılan örnekler). kind: 0 açık alev, 1 köz yatağı, 2 sinek bulutu, 3 ocak gazı.
 * Bu proje için yazıldı. Yöntem: yukarı kayan iki gürültüyle alan bükme (I. Quilez, "domain warping" yazısının tekniği) + yükseldikçe
 * büyüyen aşındırma; renk LYGIA karacisim rampası. Silindirik tahta: dünya düşeyi ile kamera üstü arasında, rüzgârla eğilir.
 */
export const FLAME_VERT = /* glsl */`
attribute vec4 aA, aB, aC; uniform float uT, uPx;
${WORLD_PARS_GLSL}
varying vec2 vP; varying float vY; flat varying vec4 vI; flat varying float vW;
void main(){
  float kind = aB.w; ${CAM}
  vec4 lg = texture2D(uLight, aA.xz / uN); float vis = mix(kind == 2. ? 0. : .3, 1., smoothstep(.1, .7, siVis(vec3(aA.x, 0., aA.z)))); vI = vec4(aB.y, aB.z * vis, kind, aA.w); vW = aB.x;
  if (vI.y < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 wp; vec2 q = position.xy;
  if (kind == 2.) { wp = aA.xyz + (R * q.x + U * q.y) * aB.x; vP = q; }
  else {
    float y = q.y * .56 + .44; vec3 upv = normalize(mix(vec3(0., 1., 0.), U, .5)); float h = aA.w, y1 = max(y, 0.);
    vec2 lean = uWind.xy * (.05 + uWind.z * .5) * lg.a + aC.xy;
    wp = aA.xyz + R * q.x * aB.x + upv * y * h + vec3(lean.x, 0., lean.y) * y1 * y1 * h; vP = vec2(q.x, y);
  }
  vY = wp.y; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  vec4 o = projectionMatrix * viewMatrix * vec4(wp + normalize(cameraPosition - aA.xyz) * (aB.x * .5 + .08 + aC.z), 1.); gl_Position.z = o.z / o.w * gl_Position.w;
}`;
export const FLAME_FRAG = /* glsl */`
uniform sampler2D uNoise; uniform float uT, uPx, uNight; varying vec2 vP; varying float vY; flat varying vec4 vI; flat varying float vW;
${BLACKBODY}
void main(){
  vec3 em = vec3(0.); float al = 0., sd = vI.x;
  if (vI.z > 1.5 && vI.z < 2.5) { // sinekler
    float px = fwidth(vP.x);
    for (int i = 0; i < 9; i++) { float f = float(i) + sd * 17., w = 2.2 + fract(f * .618) * 3.1; vec2 c = vec2(sin(uT * w + f * 2.4) * .5 + sin(uT * w * 2.3 + f) * .32, cos(uT * w * 1.3 + f * 1.7) * .42 + sin(uT * w * 3.1 + f * 3.) * .2); al = max(al, 1. - smoothstep(.4, 1.1, length(vP - c) / max(px * .85, .014))); }
    al *= vI.y * .85; if (al < .02) discard; em = vec3(.012) * al;
  } else {
    float y = vP.y, x = vP.x, hs = clamp(vI.w, .25, 2.2);
    vec2 q = vec2(x * .34 * vW + sd * 3.7, y * .2 * hs - uT * .34 / sqrt(hs));
    vec4 w1 = texture2D(uNoise, q * .55 + sd); vec2 wp = (w1.rg - .5);
    vec4 n1 = texture2D(uNoise, q * vec2(1.25, 1.) + wp * .16), n2 = texture2D(uNoise, q * vec2(3.1, 2.4) - vec2(sd, uT * .16) + wp * .1);
    float n = n1.r * .72 + n2.r * .38, crown = .42 + 1.15 * texture2D(uNoise, vec2(x * vW * .3 + sd * 5.3, sd * 2.1 + uT * .09)).r, yy = max(y, 0.) / min(crown, 1.);
    if (vI.z < .5) {
      float xx = x + wp.x * 1.9 * yy + sin(uT * 3.1 + sd * 40. + y * 4.) * .09 * yy;
      float wid = .8 * pow(max(1. - yy, 0.), .62) * smoothstep(-.12, .2, y) + .015;
      float f = 1. - abs(xx) / wid;                                          // gövde
      f = f * .95 + (n - .5) * (1.5 + 3.1 * yy) - yy * .34 + .1;             // yukarıda dillere ayrılır
      f *= smoothstep(1., .78, abs(x)) * smoothstep(1., .86, y) * smoothstep(-.1, .06, y); f = clamp(f, 0., 1.);
      float core = smoothstep(.25, 1., f) * smoothstep(.7, .05, yy); // iç: sarı, dış ve uç: turuncu-kızıl
      float T = (.43 + .15 * f + .23 * core - yy * .16 + (n2.g - .5) * .2) * sqrt(vI.y);
      em = fireCol(T) * smoothstep(.04, .2, f) * 1.5; 
      al = smoothstep(.12, .75, f) * .5 * min(1., vI.y);
    } else if (vI.z < 1.5) { // köz yatağı
      float r = length(vec2(x, (y - .44) * 1.8)), g = smoothstep(1., .1, r + (n1.r - .5) * .5), p = .65 + .35 * sin(uT * 1.7 + n1.g * 9. + sd * 9.);
      em = fireCol(g * (.3 + .32 * smoothstep(.45, .7, n2.g)) * p) * 1.1 * vI.y; al = 0.;
    } else { // gaz halkası
      float f = smoothstep(1., .5, abs(x)) * smoothstep(-.05, .1, y) * smoothstep(.75, .1, y + (n - .5) * .5); em = vec3(.06, .22, 1.) * f * 1.6 * vI.y + vec3(.5, .2, .05) * smoothstep(.25, .6, y) * f * .5; al = 0.;
    }
    float part = smoothstep(-.03, .07, vY); em *= part; al *= part;
  }
  vec3 c = em; float k = max(al, clamp(max(c.r, max(c.g, c.b)), 0., 1.)); if (k < .004) discard;
  gl_FragColor = vec4(c / k, al);
  ${OUT_PM}
}`;
