import { WORLD_PARS_GLSL } from '../shared/worldfx';
import { ATLAS_COLS, ATLAS_ROWS } from './bake';
import { PER_ROW, TPP } from './pool';

/** Karacisim: lygia/color/space/k2rgb.glsl — Patricio Gonzalez Vivo, Prosperity 3.0 (yalnız ticari olmayan). Bkz. LICENSE-lygia.md. Uyarlama: yalnız <6500 K dalı, ekran→doğrusal üs. */
const BLACKBODY = /* glsl */`
vec3 k2rgb(float t){
  float p = pow(t, -1.5), l = log(t);
  vec3 c = clamp(vec3(220000. * p + .5804, .3923 * l - 2.4431, .7615 * l - 5.681), 0., 1.);
  return pow(c, vec3(2.05));
}
vec3 fireCol(float T){ T = clamp(T, 0., 1.6); return k2rgb(1000. + 1500. * T) * (T * T * T * (1.2 + 4.6 * T)); }`;

const COMMON_VERT = /* glsl */`
precision highp sampler2D;
attribute float aIdx;
uniform sampler2D uData, uHgt; uniform float uT, uPx;
uniform vec3 uSunI, uSkyI, uGndI;
${WORLD_PARS_GLSL}
vec4 D(int i, int k){ return texelFetch(uData, ivec2((i % ${PER_ROW}) * ${TPP} + k, i / ${PER_ROW}), 0); }
vec3 windV(){ return vec3(uWind.x, 0., uWind.y) * (.35 + uWind.z) * 2.6; }
float gnd(vec2 p){ return texture2D(uHgt, (p + .5) / (uMapSize + 1.)).r; }
float fowAt(vec3 p){ return mix(1., texture2D(uFow, p.xz / uMapSize).r, uFowOn); }
void kill(){ gl_Position = vec4(2., 2., 2., 1.); }`;

/** Hem aydınlatılan duman hem kendinden ışıklı ateş: önçarpımlı alfa ile tek çizimde. */
export const PUFF_VERT = /* glsl */`
${COMMON_VERT}
uniform vec4 uPL[8]; uniform vec3 uPLc[8];
varying vec2 vP; varying vec3 vW;
flat varying vec3 vC0, vC1, vC2, vC3, vC4, vC5; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vF; flat varying vec3 vHaze;
void main(){
  int i = int(aIdx + .5); vec4 a = D(i, 0), b = D(i, 1);
  float t = uT - a.w, u = t / b.w; if (t < 0. || u >= 1.) { kill(); return; }
  vec4 c = D(i, 2), col = D(i, 3), d = D(i, 4), ax = D(i, 5), w = D(i, 6), g = D(i, 7);
  int fl = int(w.w + .5), kind = fl & 15; float var = float((fl >> 4) & 7); bool loop = (fl & 128) != 0; float leak = float((fl >> 8) & 1);
  float k = max(c.z, .01), e = (1. - exp(-k * t)) / k; vec3 wd = windV() * w.x;
  vec3 p = a.xyz + b.xyz * e + (wd + vec3(0., c.w, 0.)) * (t - e);
  p.xz += wd.xz * max(0., p.y - a.y) * .05 * min(t, 6.);
  float seed = fract(a.w * 7.13 + aIdx * .377);
  if (w.y > 0.) { vec3 n1 = texture2D(uNoise, p.xz * .035 + vec2(seed, t * .035)).rgb - .5, n2 = texture2D(uNoise, vec2(p.y * .05 - t * .03, seed)).rgb - .5; p += vec3(n1.r + n2.g * .6, (n2.r + n1.g) * .45, n1.g - n1.r * .4 + n2.r * .7) * w.y * min(1., t * 1.4) * (1. + .25 * t); }
  float s = mix(c.x, c.y, 1. - exp(-t / max(g.x, .01)));
  float gr = gnd(p.xz); if (kind == 0 && uUnderground < .5) p.y = max(p.y, gr + s * .22);
  // tahta tabanı
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), Z = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec2 up; float st = 1.;
  if (ax.w > 0.) { vec2 q = vec2(dot(ax.xyz, R), dot(ax.xyz, U)); float l = length(q); up = l > .02 ? q / l : vec2(0., 1.); st = 1. + ax.w * l; }
  else { float r = d.x + d.y * (1. - exp(-t * .8)) * 1.25; up = vec2(-sin(r), cos(r)); }
  vec3 Tu = R * up.x + U * up.y, Tr = R * up.y - U * up.x; vec2 q = position.xy;
  if (kind == 1) { p += Tu * s * st * .72; }
  vec3 wp = p + Tr * q.x * s + Tu * q.y * s * st;
  vP = q; vW = wp;
  // ortam küpü: 6 yönden gelen ışık
  float cl = kulCloud(p), sh = w.z; vec3 sunC = uSunI * cl * sh;
  #define AXIS(L, C) { vec3 l = vec3(dot(L, Tr), dot(L, Tu), dot(L, Z)); vec3 l2 = l * l; vec3 cc = C; if (l.x > 0.) vC0 += cc * l2.x; else vC3 += cc * l2.x; if (l.y > 0.) vC1 += cc * l2.y; else vC4 += cc * l2.y; if (l.z > 0.) vC2 += cc * l2.z; else vC5 += cc * l2.z; }
  vec3 amb = (uSkyI * .75 + uGndI * .25) * .34 * (.45 + .55 * sh); vC0 = vC1 = vC2 = vC3 = vC4 = vC5 = amb;
  AXIS(uSunDir, sunC) AXIS(vec3(0., 1., 0.), uSkyI * .62 * (.4 + .6 * sh)) AXIS(vec3(0., -1., 0.), uGndI * .5)
  for (int j = 0; j < 8; j++) if (uPL[j].w > 0.) { vec3 dl = uPL[j].xyz - p; float d2 = dot(dl, dl), rr = uPL[j].w * uPL[j].w; if (d2 < rr) { float fall = 1. - d2 / rr; vec3 L = dl / sqrt(d2 + .01); vec3 pc = uPLc[j] * fall * fall / (d2 + s * s * .7 + 1.); AXIS(L, pc) vC0 += pc * .12; vC1 += pc * .12; vC2 += pc * .12; } }
  float fow = fowAt(p), vis = smoothstep(.12, .7, fow);
  float fade = smoothstep(0., max(g.y, .001), t) * (1. - smoothstep(loop ? .82 : .5, 1., u));
  float frame = loop ? 2.6 + 1.7 * sin(t * .42 + seed * 6.28) + 2.2 * smoothstep(.8, 1., u) : ${ATLAS_ROWS - 1}. * pow(u, .72);
  vA = vec4(col.rgb, col.a * fade * vis); vB = vec4(d.z * exp(-t / max(d.w, .01)) * mix(leak * .3 * (1. - smoothstep(.03, .22, u)), 1., vis), s, u, seed); vF = vec4(var, frame, float(kind), loop ? smoothstep(.75, 1., u) * .7 : u * u * .55);
  vHaze.y = floor(g.z) * .1; vHaze.z = min(st, 2.5); vHaze.x = clamp((1. - exp(-uHaze.x * max(0., distance(p, cameraPosition) - 40.))) * exp(-max(p.y, 0.) * uHaze.y), 0., .85);
  if (vA.a < .003 && vB.x < .02) { kill(); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  vec4 o = projectionMatrix * viewMatrix * vec4(wp + normalize(cameraPosition - p) * s * .6, 1.); gl_Position.z = o.z / o.w * gl_Position.w; // hacmin ön yüzüne kaydır
}`;

export const PUFF_FRAG = /* glsl */`
precision highp sampler2D;
uniform sampler2D uA, uB, uHgt, uNoise, uDepth; uniform float uMapSize, uT, uUnderground, uSoftOn, uBlend; uniform vec2 uNF, uRes; uniform vec3 uHazeColor;
varying vec2 vP; varying vec3 vW;
flat varying vec3 vC0, vC1, vC2, vC3, vC4, vC5; flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vF; flat varying vec3 vHaze;
${BLACKBODY}
void main(){
  float r2 = dot(vP, vP); if (r2 > 1.) discard;
  vec3 em = vec3(0.), lit; float al;
  // küresel tahta: ışının zemine kadar puf içinde aldığı yol (teknik: Umenhoffer ve ark., "Spherical Billboards", 2006; kod bize ait)
  float h = sqrt(1. - r2) * vB.y; vec3 ray = normalize(vW - cameraPosition); float part = 1.;
  if (uUnderground < .5) { float g = texture2D(uHgt, (vW.xz + .5) / (uMapSize + 1.)).r; part = clamp(((vW.y - g) / max(-ray.y, .2) + h) / (2. * h + .04), 0., 1.); }
  if (uSoftOn > .5) { float z = texture2D(uDepth, gl_FragCoord.xy / uRes).r; float vz = uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); float fz = gl_FragCoord.w > 0. ? 1. / gl_FragCoord.w : 0.; part = min(part, clamp((vz - fz + h) / (2. * h + .04), 0., 1.)); }
  if (vF.z < .5) {
    vec2 uv = (vP / 1.04 * .5 + .5); float f0 = floor(vF.y), f1 = min(f0 + 1., ${ATLAS_ROWS - 1}.), ff = vF.y - f0; vec2 inv = vec2(1. / ${ATLAS_COLS}., 1. / ${ATLAS_ROWS}.);
    vec4 A = texture2D(uA, (uv + vec2(vF.x, f0)) * inv), B = texture2D(uB, (uv + vec2(vF.x, f0)) * inv);
    if (uBlend > .5) { vec2 u1 = (uv + vec2(vF.x, f1)) * inv; A = mix(A, texture2D(uA, u1), ff); B = mix(B, texture2D(uB, u1), ff); }
    vec4 n = texture2D(uNoise, vP * vec2(1., vHaze.z) * .16 * (.6 + .12 * vB.y) + vB.w * vec2(3.1, 7.7) + vec2(0., -uT * .012));
    float er = vF.w; float a0 = A.a * (.66 + .68 * n.r) - (vHaze.z - 1.) * .32 * smoothstep(-.2, 1., vP.y) * n.b; al = clamp((a0 - er * .9) / vHaze.y, 0., 1.); al = al * al * (3. - 2. * al) * vA.a;
    al = pow(max(al, 0.), mix(1., 1.4, 1. - part)) * part;
    lit = A.r * vC0 + A.g * vC1 + A.b * vC2 + B.r * vC3 + B.g * vC4 + B.b * vC5;
    lit *= vA.rgb * (.86 + .28 * n.g);
    if (vB.x > .02) { float hm = smoothstep(.3, .98, B.a + (n.r - .5) * .5 + (n.g - .5) * .25); float T = vB.x * (.3 + 1.05 * hm) - (1. - hm) * .16 - r2 * .1; T = max(T, 0.); em = fireCol(T) * 2.6 * smoothstep(.05, .6, A.a) * mix(.35, 1., part); lit *= 1. - .6 * min(1., T); }
  } else {
    // alev dili: kayan gürültüyle yırtılan damla (kod bize ait)
    float y = vP.y * .5 + .5; float sd = vB.w * 13.; float sc = .22; vec2 q = vec2(vP.x * sc, y * sc * 1.5 - uT * .62);
    vec2 wq = texture2D(uNoise, q * .8 + sd).rg - .5; float n = texture2D(uNoise, q * 1.3 + sd + wq * .22).r * .75 + texture2D(uNoise, q * 3.1 - sd + wq * .1).g * .35;
    float x = vP.x + wq.x * 1.1 * y; float wid = .62 * pow(max(1. - y, 0.), .75) * smoothstep(-.02, .22, y) + .02;
    float f = (1. - abs(x) / wid) * .95 + (n - .56) * 2.3 - y * .42 ; f *= smoothstep(1., .8, abs(vP.x)) ; f = clamp(f, 0., 1.);
    float T = (.36 + .62 * f - y * .16) * vB.x; em = fireCol(T) * 1.5 * smoothstep(0., .22, f); al = smoothstep(.02, .5, f) * .45 * vA.a; lit = vec3(.02); em *= vA.a * part; al *= part;
  }
  lit = mix(lit, uHazeColor * .9, vHaze.x); em *= 1. - vHaze.x * .6;
  vec3 c = lit * al + em; float k = max(al, clamp(max(c.r, max(c.g, c.b)), 0., 1.)); if (k < .004) discard;
  gl_FragColor = vec4(c / k, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= k;
}`;

/** Additif: parıltı, kıvılcım, izli mermi, namlu alevi. */
export const GLOW_VERT = /* glsl */`
${COMMON_VERT}
varying vec2 vP; flat varying vec4 vA; flat varying vec4 vB;
void main(){
  int i = int(aIdx + .5); vec4 a = D(i, 0), b = D(i, 1); float t = uT - a.w, u = t / b.w; if (t < 0. || u >= 1.) { kill(); return; }
  vec4 c = D(i, 2), col = D(i, 3), d = D(i, 4), ax = D(i, 5), w = D(i, 6), g = D(i, 7); int fl = int(w.w + .5), kind = fl & 15; float leak = float((fl >> 8) & 1);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float seed = fract(a.w * 7.13 + aIdx * .377), I = col.a, W = c.x; vec3 p, wp; vec2 q = position.xy;
  float px = uPx * distance(cameraPosition, a.xyz);
  if (kind == 1 || kind == 2 || kind == 4) { // iki uçlu şerit
    vec3 A, B;
    if (kind == 1) { float k = max(c.z, .01), t2 = max(0., t - c.y), e = (1. - exp(-k * t)) / k, e2 = (1. - exp(-k * t2)) / k; vec3 vt = vec3(0., c.w, 0.) + windV() * w.x; A = a.xyz + b.xyz * e + vt * (t - e); B = a.xyz + b.xyz * e2 + vt * (t2 - e2); float gr = gnd(A.xz) + .04; if (uUnderground < .5 && A.y < gr) { A.y = gr + (gr - A.y) * .25; B.y = max(B.y, gr); } I *= 1. - u * u; }
    else if (kind == 2) { float L = length(ax.xyz), h = min(t * c.z, L), tl = max(0., t * c.z - c.y); vec3 dr = ax.xyz / max(L, .01); if (tl >= L) { kill(); return; } A = a.xyz + dr * h; B = a.xyz + dr * tl; }
    else { float grow = .55 + .45 * smoothstep(0., .35, u); A = a.xyz + ax.xyz * grow; B = a.xyz - ax.xyz * .06; W *= 1. - .4 * u; I *= 1. - u * u; }
    float wmin = px * (kind == 4 ? 1. : .85); float ww = max(W, wmin); I *= mix(1., W / ww, .7);
    vec3 m = (A + B) * .5; vec3 vd = normalize(cameraPosition - m), dr = A - B; float dl = length(dr); dr = dl > .001 ? dr / dl : U; vec3 sd = cross(dr, vd); float sl = length(sd); sd = sl > .05 ? sd / sl : R;
    wp = mix(B, A, q.y * .5 + .5) + sd * q.x * ww + dr * q.y * ww * .5; p = A;
  } else {
    float k = max(c.z, .01), e = (1. - exp(-k * t)) / k; p = a.xyz + b.xyz * e + (vec3(0., c.w, 0.) + windV() * w.x) * (t - e);
    if (w.y > 0.) { vec3 n1 = texture2D(uNoise, vec2(seed, t * .11)).rgb - .5; vec3 n2 = texture2D(uNoise, vec2(t * .09, seed)).rgb - .5; p += vec3(n1.r, n1.g, n2.r) * w.y * t * 2.; }
    float s = kind == 5 ? W : mix(W, c.y, 1. - exp(-t / max(g.x, .01))); if (kind == 5) { s = max(W, px * .9); I *= W / s * (.55 + .45 * sin(t * 30. + seed * 40.)); }
    I *= kind == 3 ? 1. - u * u : (1. - u) * (kind == 5 ? 1. : (1. - u));
    float cr = cos(d.x), sr = sin(d.x); vec2 q2 = kind == 3 ? q : q; vec3 o = R * (q2.x * cr - q2.y * sr) + U * (q2.x * sr + q2.y * cr); wp = p + o * s;
  }
  float vis = smoothstep(.12, .7, fowAt(kind == 2 ? wp : p)); vis = mix(leak * .35, 1., vis); I *= vis; if (I < .004) { kill(); return; }
  vP = q; vA = vec4(col.rgb, I); vB = vec4(float(kind), seed, u, d.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  if (kind == 0 || kind == 3) { vec4 o = projectionMatrix * viewMatrix * vec4(wp + normalize(cameraPosition - p) * W * .7, 1.); gl_Position.z = o.z / o.w * gl_Position.w; }
}`;
export const GLOW_FRAG = /* glsl */`
uniform sampler2D uNoise; varying vec2 vP; flat varying vec4 vA; flat varying vec4 vB;
void main(){
  float I = 0., core = 0.; int k = int(vB.x + .5); float r = length(vP);
  if (k == 0) { float g = max(0., 1. - r); I = g * g * (.55 + 2.2 * g * g * g); core = g * g * g * g; }
  else if (k == 1) { float y = vP.y * .5 + .5; I = (1. - abs(vP.x)) * y * y; I *= smoothstep(1., .85, abs(vP.y)) * 1.4; core = I * y * .8; }
  else if (k == 2) { float y = vP.y * .5 + .5, x = 1. - abs(vP.x); I = x * (.05 + y * y * 1.1) * smoothstep(1., .94, y); core = x * x * smoothstep(.7, .97, y) * .5; }
  else if (k == 3) { // yıldız biçimli namlu parlaması
    float a = atan(vP.y, vP.x), n = texture2D(uNoise, vec2(a * .16 + vB.y * 5., vB.y)).a, nn = vB.w; float ray = pow(abs(cos(a * nn * .5 + vB.y * 6.28)), 9.) * (.55 + .7 * texture2D(uNoise, vec2(floor(a * nn / 6.283 + .5) * .37, vB.y)).a);
    float g = max(0., 1. - r); I = smoothstep(1., 0., r / (.16 + .84 * ray)) * 1.1 + g * g * g * 1.8; core = pow(g, 5.) * 2.; }
  else if (k == 4) { // yönlü alev: gövde genişler, ucu yırtılır
    float y = vP.y * .5 + .5; float n = texture2D(uNoise, vec2(vP.x * .12 + vB.y * 9., y * .3 - vB.z * .5 + vB.y)).r; float w = mix(.28, .95, smoothstep(0., .45, y)) * pow(max(0., 1. - y), .55) + .03; float f = 1. - abs(vP.x) / w; f = clamp(f * 1.2 + (n - .5) * 2.4 * y, 0., 1.); I = f * (1.5 - y); core = f * f * (1. - y) * 1.2; }
  else { float g = max(0., 1. - r); I = g * g * 2.; core = g * g; }
  vec3 c = (vA.rgb * I + vec3(1., .9, .7) * core * dot(vA.rgb, vec3(.4))) * vA.a; float m = max(c.r, max(c.g, c.b)), q = clamp(m, 0., 1.); if (m < .004) discard;
  gl_FragColor = vec4(c / q, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= q; gl_FragColor.a = 0.;
}`;

/** Zemine yatan halka/parıltı/toz tabakası; arazi yüksekliğini dokudan izler. */
export const DECAL_VERT = /* glsl */`
${COMMON_VERT}
varying vec2 vP; varying vec3 vW; flat varying vec4 vA; flat varying vec4 vB;
void main(){
  int i = int(aIdx + .5); vec4 a = D(i, 0), b = D(i, 1); float t = uT - a.w, u = t / b.w; if (t < 0. || u >= 1.) { kill(); return; }
  vec4 c = D(i, 2), col = D(i, 3), w = D(i, 6), g = D(i, 7); int fl = int(w.w + .5), kind = fl & 15; float leak = float((fl >> 8) & 1);
  float s = mix(c.x, c.y, 1. - exp(-t / max(g.x, .01))); vec3 wp = vec3(a.x + position.x * s, 0., a.z + position.y * s); wp.y = (g.w > .5 ? a.y : gnd(wp.xz)) + .1; if (kind == 0) wp.y += .25 * smoothstep(.6, .9, length(position.xy));
  float vis = mix(leak * .35, 1., smoothstep(.12, .7, fowAt(a.xyz))); vP = position.xy; vW = wp;
  float cl = kulCloud(wp); vec3 L = uSunI * cl * max(uSunDir.y, .1) + uSkyI; vA = vec4(kind == 1 ? col.rgb : col.rgb * L, col.a * vis * (kind == 1 ? (1. - u) * (1. - u) : 1. - u)); vB = vec4(float(kind), fract(a.w * 7.13), u, s);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); gl_Position.z -= .0006 * gl_Position.w;
}`;
export const DECAL_FRAG = /* glsl */`
uniform sampler2D uNoise; varying vec2 vP; varying vec3 vW; flat varying vec4 vA; flat varying vec4 vB;
void main(){
  float r = length(vP); if (r > 1.) discard; float al = 0.; vec3 c = vA.rgb; float add = 0.;
  if (vB.x < .5) { float n = texture2D(uNoise, vW.xz * .05 + vB.y).r, n2 = texture2D(uNoise, vec2(atan(vP.y, vP.x) * .32, vB.y + r * .12)).r; float e = .86 + (n2 - .5) * .1; float ring = smoothstep(e - mix(.5, .16, vB.z), e, r) * smoothstep(e + .07, e, r); al = ring * (.35 + 1.1 * n * n2 * 1.6) * vA.a; }
  else if (vB.x < 1.5) { float g = 1. - r; g = g * g * (3. - 2. * g); add = g * g * vA.a; }
  else { float n = texture2D(uNoise, vW.xz * .04 + vB.y).r * .65 + texture2D(uNoise, vW.xz * .13 - vB.y).r * .35; al = smoothstep(.1, .85, (1. - r) * 1.3 * (.4 + 1.1 * n)) * vA.a; }
  vec3 o = c * al + c * add; float k = max(al, clamp(max(o.r, max(o.g, o.b)), 0., 1.)); if (k < .004) discard; gl_FragColor = vec4(o / k, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= k;
}`;

/** Enkaz/toprak parçası: balistik + tek sekme + durma, tümü kapalı biçimde. T5 = (zemin y, varış süresi, sekme süresi, çarpma hızı) */
export const CHUNK_VERT = /* glsl */`
${COMMON_VERT}
varying vec3 vN, vW; flat varying vec4 vA; flat varying float vHeat;
void main(){
  int i = int(aIdx + .5); vec4 a = D(i, 0), b = D(i, 1); float t = uT - a.w, u = t / b.w; if (t < 0. || u >= 1.) { kill(); return; }
  vec4 c = D(i, 2), col = D(i, 3), d = D(i, 4), e = D(i, 5); float T1 = e.y, T2 = e.z; vec3 p = a.xyz + vec3(b.x, 0., b.z) * min(t, T1);
  if (t < T1) p.y += b.y * t - 4.9 * t * t; else { float s = min(t - T1, T2); p.xz += b.xz * .32 * s; p.y = e.x + e.w * s - 4.9 * s * s; if (t > T1 + T2) p.y = e.x; }
  float ta = min(t, T1) + min(max(t - T1, 0.), T2) * .6, an = d.x + d.y * ta, seed = fract(aIdx * .618 + a.w); vec3 k = normalize(vec3(sin(seed * 40.), cos(seed * 71.), sin(seed * 93.) + .1));
  float cs = cos(an), sn = sin(an); mat3 m = mat3(cs + k.x * k.x * (1. - cs), k.y * k.x * (1. - cs) + k.z * sn, k.z * k.x * (1. - cs) - k.y * sn, k.x * k.y * (1. - cs) - k.z * sn, cs + k.y * k.y * (1. - cs), k.z * k.y * (1. - cs) + k.x * sn, k.x * k.z * (1. - cs) + k.y * sn, k.y * k.z * (1. - cs) - k.x * sn, cs + k.z * k.z * (1. - cs));
  vec3 sc = c.xyz * (1. - smoothstep(.75, 1., u)); vec3 wp = p + m * (position * sc); vN = normalize(m * (normal / c.xyz)); vW = wp; vA = vec4(col.rgb, fowAt(p)); vHeat = d.z * exp(-t / max(d.w, .01)); if (vA.a < .2) { kill(); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
}`;
export const CHUNK_FRAG = /* glsl */`
uniform vec3 uSunI, uSkyI, uGndI; ${WORLD_PARS_GLSL}
varying vec3 vN, vW; flat varying vec4 vA; flat varying float vHeat;
${BLACKBODY}
void main(){
  vec3 n = normalize(vN); vec3 L = uSunI * max(dot(n, uSunDir), 0.) * kulCloud(vW) + mix(uGndI, uSkyI, n.y * .5 + .5); vec3 c = vA.rgb * L + fireCol(vHeat) * 1.5;
  gl_FragColor = vec4(kulFow(kulHaze(c, vW, cameraPosition), vW), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
