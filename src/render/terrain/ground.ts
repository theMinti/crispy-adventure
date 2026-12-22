// Ana zemin malzemesi (MeshStandardMaterial + enjeksiyon). Katman dokuları bake.ts'den, altıgen döşemeyle tekrarsız örneklenir.
import * as THREE from 'three';
import { applyWorldFx } from '../shared/worldfx';
import { HEIGHT_GLSL, SPLAT_GLSL } from './glsl';
import { TILE } from './bake';

/** N, 8'in katı değilse taşan parçalar sınıra kıstırılır; y<0 işareti etek (harita sınırında etek yok: kesit duvarıyla çakışırdı). */
const VPOS = '{ vec2 kp = clamp(position.xz + instanceMatrix[3].xz, 0., uN); transformed = vec3(kp.x - instanceMatrix[3].x, kHeight(kp) + position.y * .35 * step(.01, min(min(kp.x, kp.y), min(uN - kp.x, uN - kp.y))), kp.y - instanceMatrix[3].z); }';
const PARS = /* glsl */`
#define Q_LEVEL __Q__
precision highp sampler2DArray;
${HEIGHT_GLSL}
${SPLAT_GLSL}
uniform sampler2DArray uMatA, uMatB; uniform sampler2D uSlope, uRoad, uDecal; uniform vec3 uPal[36]; uniform float uITile[12]; uniform float uRain;
vec3 gC, gN, gSky; vec2 gD; float gR, gH, gK, gW, gAO, gRefl, gSpark;
// Karma: 'Hash without Sine' uyarlaması, https://www.shadertoy.com/view/4djSRW, (c) 2014 David Hoskins, MIT
float kh(vec2 p){ p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.77); }
/*
 * Altıgen (hex) stokastik döşeme. Uyarlama: three-hex-tiling 0.1.5 / textureNoTileNeyret
 * https://github.com/Ameobea/three-hex-tiling — (c) 2023-2024 Casey Primozic and others — MIT License
 * (kökeni: Fabrice Neyret'in doku döşeme çalışması). Değişiklikler: sampler2DArray, iki dizi aynı ağırlıkla, sRGB/kontrast düzeltmesi yok.
 */
vec2 kRnd22(vec2 p){ return fract(sin(p * mat2(127.1, 311.7, 269.5, 183.3)) * 43758.5453); }
void kTile(int l, vec2 p, vec2 dx, vec2 dy, out vec4 a, out vec4 b){
  float it = uITile[l]; vec2 uv = p * it; dx *= it; dy *= it; float z = float(l);
#if Q_LEVEL == 0
  a = textureGrad(uMatA, vec3(uv, z), dx, dy); b = textureGrad(uMatB, vec3(uv, z), dx, dy);
#else
  vec2 U = uv * 2.3, V = vec2(U.x - U.y * .57735, U.y * 1.154701), I = floor(V); vec3 F = vec3(V - I, 0.), W; F.z = 1. - F.x - F.y; vec2 i0, i1, i2;
  if (F.z > 0.) { W = vec3(F.z, F.y, F.x); i0 = I; i1 = I + vec2(0., 1.); i2 = I + vec2(1., 0.); } else { W = vec3(-F.z, 1. - F.y, 1. - F.x); i0 = I + 1.; i1 = I + vec2(1., 0.); i2 = I + vec2(0., 1.); }
  W *= W; W *= W; W *= W; W /= W.x + W.y + W.z; W *= step(.05, W); W /= W.x + W.y + W.z; a = vec4(0.); b = vec4(0.);
  if (W.x > 0.) { vec3 q = vec3(uv - kRnd22(i0), z); a += textureGrad(uMatA, q, dx, dy) * W.x; b += textureGrad(uMatB, q, dx, dy) * W.x; }
  if (W.y > 0.) { vec3 q = vec3(uv - kRnd22(i1), z); a += textureGrad(uMatA, q, dx, dy) * W.y; b += textureGrad(uMatB, q, dx, dy) * W.y; }
  if (W.z > 0.) { vec3 q = vec3(uv - kRnd22(i2), z); a += textureGrad(uMatA, q, dx, dy) * W.z; b += textureGrad(uMatB, q, dx, dy) * W.z; }
#endif
}
/** yükseklik-tabanlı harman (üstel yumuşak-maks): w ağırlık, hb yükseklik payı */
void kMix(float w, vec3 c, vec2 n, float r, float k, float h){ float e = w * w * exp(9. * (h - .5)); gC += c * e; gD += n * e; gR += r * e; gK += k * e; gH += h * e; gW += e; }
void kLayer(float w, int l, vec2 p, vec2 dx, vec2 dy, vec3 c0, vec3 c1, vec3 c2, float hb, vec2 nAdd, float ns){
  vec4 a, b; kTile(l, p, dx, dy, a, b); kMix(w, mix(mix(c0, c1, a.x), c2, a.y), (b.xy * 2. - 1.) * ns + nAdd, b.z, a.z, clamp(a.w + hb, 0., 1.4)); }
#define PAL(l) uPal[(l)*3], uPal[(l)*3+1], uPal[(l)*3+2]
/** kraterin ikinci derece B-spline gradyanı: bilineer parçaların köşe kırıkları ışıkta görünmesin */
vec2 kCraterGrad(vec2 p){ ivec2 i = ivec2(floor(p)), m = ivec2(uN) - 1; vec2 f = fract(p); vec3 wx = vec3(.5 * (1. - f.x) * (1. - f.x), .75 - (f.x - .5) * (f.x - .5), .5 * f.x * f.x), wy = vec3(.5 * (1. - f.y) * (1. - f.y), .75 - (f.y - .5) * (f.y - .5), .5 * f.y * f.y), dx = vec3(f.x - 1., 1. - 2. * f.x, f.x), dy = vec3(f.y - 1., 1. - 2. * f.y, f.y);
  vec2 r = vec2(0.); for (int b = 0; b < 3; b++) for (int a = 0; a < 3; a++) { float v = texelFetch(uDyn, clamp(i + ivec2(a - 1, b - 1), ivec2(0), m), 0).g; r += v * vec2(dx[a] * wy[b], wx[a] * dy[b]); } return r; }
/** yağmur halkaları: hücre başına zamanla açılan tek dalga */
vec2 kRipple(vec2 p, float t){ vec2 i = floor(p), f = fract(p) - .5; float h = kh(i), q = fract(t * .9 + h * 7.); vec2 o = (vec2(kh(i + 3.1), kh(i + 7.7)) - .5) * .5; vec2 d = f - o; float r = length(d), w = r - q * .42; return d / max(r, 1e-3) * sin(w * 46.) * smoothstep(.09, .0, abs(w)) * (1. - q) * step(.15, h); }
`;

const COLOR = /* glsl */`
{
  // geçiş taraması: interleaved gradient noise (J. Jimenez, 2014); üç satırlık hâli three.js shadowmap_pars_fragment'te (MIT)
  if (uUnderground > .001) { float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (ign < uUnderground * 1.02) discard; }
  vec2 wp = vWfx.xz, uvN = wp / uN, dx = dFdx(wp), dy = dFdy(wp); float px = max(length(dx), length(dy)); float dYx = dFdx(vWfx.y), dYy = dFdy(vWfx.y);
  gC = vec3(0.); gD = vec2(0.); gR = gH = gK = 0.; gW = 1e-5; gRefl = 0.; gSpark = 0.;
  Splat s = kSplat(wp); vec4 sl = texture2D(uSlope, (wp + .5) / (uN + 1.)); vec4 mc = texture2D(uMisc, uvN); float pad = mc.a;
  vec4 g; vec2 dc = kDyn(wp, g); float t = dc.x, c = dc.y, P = kulDigProfile(t), dP = kDigSlope(t); if (abs(c) + abs(g.z) + abs(g.w) > .002) g.zw = kCraterGrad(wp); vec2 S = sl.xy + g.xy * dP - g.zw; float steep = length(g.xy) * abs(dP);
  vec4 D = texture2D(uDecal, uvN); float nMix = s.n3.r * .6 + s.n1.r * .4;
  #if Q_LEVEL >= 2
  { float e = .11; vec2 dg = vec2(texture2D(uDecal, (wp + vec2(e, 0.)) / uN).g, texture2D(uDecal, (wp + vec2(0., e)) / uN).g) - D.g; S -= dg * 1.05 * (1. - s.road * .9) * (1. - s.conc * .9); }
  #endif
  // --- siper bölgeleri
  float digOn = smoothstep(.30, .40, t), wall = smoothstep(.55, 1.25, steep) * digOn, flo = digOn * (1. - wall), spoil = smoothstep(.004, .10, t + (s.n3.r - .5) * .10 + (s.n3.b - .5) * .05) * (1. - digOn);
  float cr = smoothstep(.05, .28, c + (s.n3.r - .5) * .1), rim = smoothstep(.015, .09, -c), fresh = clamp(max(max(spoil, cr), max(rim * .9, D.a * smoothstep(.25, .6, D.a + s.n3.g * .5 - .1))), 0., 1.);
  float trk = smoothstep(.08, .58, D.g + (s.n3.g - .5) * .22 * step(.03, D.g)), sc = D.r;
  float soft = 1. - clamp(s.road + s.conc + s.flr, 0., 1.);
  // taze toprak ve palet izi örtüyü siler
  float kill = clamp(max(fresh, trk * .92), 0., 1.) * (1. - digOn); float moved = (s.grass + s.sand * .0 + s.field * .8) * kill; s.grass *= 1. - kill; s.field *= 1. - kill * .8; s.dirt += moved; s.dirt += fresh * .5 * (1. - soft) * (1. - digOn); s.mud += trk * .35 * s.dirt * uWet;
  float und = 1. - digOn;
  // --- makro ton değişimi (oyun kamerasından tekdüzeliği kırar)
  float m1 = s.n4.r, m2 = s.n2.r, dry = clamp(.5 + (m1 - .5) * 1.9 + (m2 - .5) * 1.1 + (uBiome.w - .5) * .5, 0., 1.);
  if (s.grass * und > .02) {
    vec3 q0 = mix(uPal[0] * vec3(.86, .98, .78), uPal[0] * vec3(1.35, 1.2, 1.), dry), q1 = mix(uPal[1] * vec3(.72, .9, .62), mix(uPal[1], uPal[2], .35), dry);
    float cl = smoothstep(.30, .62, s.n3.r * .6 + s.n2.b * .5 + (s.n1.r - .5) * .4); q0 *= mix(1.12, .72, cl); q1 *= mix(1.08, .86, cl); kLayer(s.grass * und, 0, wp, dx, dy, q0, q1, uPal[2] * mix(.75, 1., dry), .10 + (s.n3.r - .5) * .5, vec2(0.), 1.);
  }
  if (s.dirt * und > .02) { float fr = fresh * .42; vec3 tn = vec3(1. - fr) * mix(.86, 1.14, m2); kLayer(s.dirt * und, 1, wp, dx, dy, uPal[3] * tn, mix(uPal[4], uPal[3], fr * .7) * tn, uPal[5] * tn, (s.n1.b - .4) * .2 + fresh * .12, vec2(0.), 1. + fresh * .7); }
  if (s.mud * und > .02) kLayer(s.mud * und, 2, wp, dx, dy, PAL(2), 0., vec2(0.), 1.);
  if (s.sand * und > .02) kLayer(s.sand * und, 5, mat2(.93, .37, -.37, .93) * wp, mat2(.93, .37, -.37, .93) * dx, mat2(.93, .37, -.37, .93) * dy, uPal[15] * mix(.9, 1.1, m2), uPal[16] * mix(.92, 1.08, m2), uPal[17], .0, vec2(0.), .55 + uBiome.z * .6);
  if ((s.water + s.gravel) * und > .02) { float wb = s.water / max(s.water + s.gravel, 1e-3); vec3 k = mix(vec3(1.), vec3(.55, .56, .5), wb); kLayer(max(s.water, s.gravel) * und, 6, wp, dx, dy, uPal[18] * k, uPal[19] * k, uPal[20] * k, -.12, vec2(0.), 1.); }
  if (s.field * und > .02) {
    vec4 f = texelFetch(uMisc, ivec2(clamp(wp + s.warp * .12, 0., uN - 1.)), 0); vec2 d = normalize(f.xy * 2. - 1.), n = vec2(-d.y, d.x); float ph = dot(wp, n) * 7.2 + (s.n3.r - .5) * 1.5 + (s.n1.r - .5) * 3., fd = 1. - smoothstep(.16, .42, px), co = cos(ph);
    vec3 a0 = uPal[21], a1 = uPal[22], a2 = uPal[23]; float ridge = smoothstep(.1, .8, co + (s.n3.g - .5)); if (f.b > .62) { a0 = mix(a0, a2 * .55, .3 + .4 * ridge); a1 = mix(a1, a2, .25 + .5 * ridge); } else if (f.b < .3) { vec3 gr = uPal[0] * 1.5; a0 = mix(a0, gr, ridge * .55); a1 = mix(a1, uPal[1] * vec3(.62, .85, .5), ridge * .6 * smoothstep(.35, .55, s.n3.r + .1)); }
    a0 *= mix(.72, 1., .5 + .5 * co * fd); kLayer(s.field * und, 7, wp, dx, dy, a0, a1 * mix(.8, 1.05, .5 + .5 * co * fd), a2, co * .16 * fd, n * sin(ph) * .5 * fd, .8);
  }
  if (s.rubble * und > .02) { float ds = smoothstep(.40, .66, s.n1.r * .5 + s.n3.r * .5); vec3 dst = mix(uPal[4], uPal[25], .35) * .8; kLayer(s.rubble * und, 8, wp, dx, dy, mix(uPal[24], dst * .6, ds * .7), mix(uPal[25], dst, ds * .75), mix(uPal[26], dst * .9, .25 + ds * .6), .05, vec2(0.), 1.); }
  if (s.road * und > .01) {
    vec4 rv = texture2D(uRoad, uvN); float lat = length(rv.xy), aa = max(px, .02); float worn = smoothstep(.36, .6, s.n3.r * .55 + s.n1.r * .45 + .02);
    float st = smoothstep(.085 + aa, .085 - aa * .4, lat) * smoothstep(-.25, .1, rv.z) * rv.w * worn; float wh = exp(-pow((lat - .85) / .3, 2.)) + exp(-pow((lat - 2.35) / .34, 2.)); wh *= rv.w;
    float dusty = clamp((1. - s.road) + smoothstep(.5, .72, s.n1.r * .5 + s.n2.r * .5) * .55 + uDust * .3 + trk * .25, 0., 1.);
    vec4 a, b; kTile(3, wp, dx, dy, a, b); vec3 col = mix(uPal[9], uPal[10], a.x) * mix(.86, 1.12, m1) * (1. - wh * .13); col = mix(col, uPal[12] * 1.1 * vec3(1.18, 1.12, .98), st * .8 * smoothstep(.2, .5, a.x + .15)); col = mix(col, uPal[4] * .9, dusty * .42 * (1. - a.w * .5)); col = mix(col, uPal[11], a.y * .62);
    kMix(s.road * und, col, b.xy * 2. - 1., b.z - wh * .12, a.z, a.w + .12);
  }
  if (s.conc * und > .01) {
    vec2 q = wp / 3.2, fq = fract(q), iq = floor(q); vec2 e2 = (.5 - abs(fq - .5)) * 3.2; float jd = min(e2.x, e2.y), h = kh(iq + 5.), jn = (1. - smoothstep(.018, .042 + px, jd + (s.n3.g - .5) * .03)) * min(1., .05 / max(px, .035)), chip = smoothstep(.16, .05, jd) * smoothstep(.62, .75, s.n3.r);
    vec4 a, b; kTile(4, wp + iq * 3.7, dx, dy, a, b); float gr = smoothstep(.55, .0, jd) * .35 + smoothstep(.45, .7, s.n1.r) * .3; vec3 col = mix(uPal[12], uPal[13], a.x) * (.86 + h * .24); col = mix(col, uPal[14], clamp(a.y * mix(.18, .8, step(.58, kh(iq + 11.))) + gr * .5, 0., 1.)); col = mix(col, uPal[3] * .8, jn * .72); col = mix(col, uPal[1] * vec3(.6, .75, .45), jn * step(.62, s.n3.b) * .8); col = mix(col, uPal[4] * .85, chip * .7);
    kMix(s.conc * und, col, (b.xy * 2. - 1.) * 1. + (vec2(kh(iq), kh(iq + 9.)) - .5) * .05 + (e2.x < e2.y ? vec2(sign(fq.x - .5), 0.) : vec2(0., sign(fq.y - .5))) * smoothstep(.09, .03, jd) * .35, b.z, a.z * (1. - jn * .4), a.w - jn * .45 - chip * .3 + .1);
  }
  if (s.flr * und > .01) {
    vec2 q = wp / 1.25, fq = fract(q), iq = floor(q); vec2 e2 = (.5 - abs(fq - .5)) * 1.25; float jn = (1. - smoothstep(.012, .03 + px, min(e2.x, e2.y))) * min(1., .035 / max(px, .03)), h = kh(iq + 2.); vec4 a, b; kTile(4, wp + iq * 1.7, dx, dy, a, b); vec3 col = mix(uPal[12], uPal[13], a.x) * vec3(.80, .76, .70) * (.82 + h * .28); col = mix(col, uPal[14] * .7, clamp(a.y * .8 + jn * .8 + smoothstep(.5, .72, s.n1.r) * .55, 0., 1.)); col = mix(col, uPal[4], smoothstep(.52, .7, s.n3.r * .6 + s.n2.r * .4) * .55);
    kMix(s.flr * und, col, (b.xy * 2. - 1.) + (vec2(h, kh(iq)) - .5) * .06, .7, a.z, a.w - jn * .3 + .1);
  }
  // --- siper içi
  vec3 wDet = vec3(0.);
  if (digOn > .01) {
    float dep = clamp(-P / 1.45, 0., 1.);
    if (wall > .01) { bool xz = abs(g.x) > abs(g.y); vec4 a, b; kTile(9, vec2(xz ? wp.y : wp.x, vWfx.y), vec2(xz ? dx.y : dx.x, dYx), vec2(xz ? dy.y : dy.x, dYy), a, b); vec3 col = mix(mix(uPal[27], uPal[28], a.x), uPal[29], a.y); col = mix(col, uPal[3] * .7, smoothstep(.35, .0, dep) * .75 * smoothstep(.3, .6, nMix)); col *= mix(1.02, .74, dep);
      vec2 bn = b.xy * 2. - 1.; vec3 T = xz ? vec3(0., 0., 1.) : vec3(1., 0., 0.); wDet = (T * bn.x + vec3(0., 1., 0.) * bn.y) * wall * 1.3; kMix(wall, col, vec2(0.), b.z, a.z, a.w); }
    if (flo > .01) { ivec2 ci = ivec2(clamp(wp, 0., uN - 1.)); vec4 dv = texelFetch(uDyn, ci, 0); float th = dv.b * 3.14159265; vec2 d = vec2(cos(th), sin(th)), n = vec2(-d.y, d.x);
      kLayer(flo * .9, 2, wp, dx, dy, uPal[6] * .95, mix(uPal[7], uPal[3], .3) * .95, uPal[8], -.05, vec2(0.), 1.); vec2 q = vec2(dot(wp, d), dot(wp, n)); float it = uITile[10]; vec2 gx = vec2(dot(dx, d), dot(dx, n)) * it, gy = vec2(dot(dy, d), dot(dy, n)) * it; vec4 a = textureGrad(uMatA, vec3(q * it, 10.), gx, gy), b = textureGrad(uMatB, vec3(q * it, 10.), gx, gy);
      float seg = kh(floor(vec2(q.x / 2.2, 3.)) + 1.7), bd = smoothstep(.84, .90, t) * smoothstep(.9, .97, dv.r) * step(.14, seg) * (1. - a.y) * smoothstep(.28, .36, s.n3.r); vec2 bn = b.xy * 2. - 1.; vec3 col = mix(uPal[30], uPal[31], a.x); col = mix(col, uPal[7], smoothstep(.45, .7, s.n3.r) * .5); kMix(bd * 1.4, col, d * bn.x + n * bn.y, b.z, a.z, a.w + .25); }
  }
  float iw = 1. / gW; vec3 C = gC * iw; gD *= iw; gR *= iw; gK *= iw; float hb = gH * iw;
  // --- lekeler
  C = mix(C, uPal[3] * .55, trk * .52 * mix(.4, 1., soft)); 
  float scn = smoothstep(.06, .75, sc + (s.n3.r - .5) * .35 * step(.02, sc)); C = mix(C, mix(vec3(.022, .018, .015), C * .22, .4), scn * mix(.9, .72, cr)); C = mix(C, vec3(.085, .078, .07), smoothstep(.7, 1., sc) * smoothstep(.48, .66, s.n3.r) * .45); gR = mix(gR, .95, scn);
  C = mix(C, vec3(.055, .012, .009), smoothstep(.12, .7, D.b) * .72); gR = mix(gR, .55, D.b * .6);
  // --- ortam kapanması
  float ao = mix(1., .42, smoothstep(.0, 1.35, -P)) * mix(1., .72, smoothstep(.1, 1.1, c)) * mix(.66, 1.16, gK) * (1. - .3 * smoothstep(.35, .95, pad)); ao *= 1. - .10 * smoothstep(.0, .5, -sl.z); C *= mix(.78, 1.12, gK);
  // --- toz
  float du = uDust * smoothstep(.36, .66, s.n1.r * .6 + s.n3.r * .4 + .08) * (1. - .7 * digOn) * (1. - .62 * clamp(s.road + s.conc + s.flr, 0., 1.)); C = mix(C, uPal[16] * .92, du * .55);
  // --- su birikintisi, ıslaklık, kar
  vec3 N = normalize(vec3(-S.x, 1., -S.y)); float flat_ = smoothstep(.86, .985, N.y);
  float snow = 0.; if (uSnow > .003) {
    float hold = uSnow * 1.02 - .95 * hb - .55 * (1. - smoothstep(.62, .95, N.y)) + (s.n1.r - .5) * 1.5 + (s.n2.r - .5) * .7 + (s.n3.r - .5) * .55 - s.road * .30 - s.conc * .10 - s.mud * .22 - s.gravel * .3 - s.field * .06 - flo * .32 - wall * .5 - trk * .8 - scn * .75 - fresh * .55 - .3 * pad - s.water * .6; snow = smoothstep(.06, .50, hold);
    vec4 a, b; kTile(11, wp, dx, dy, a, b); vec3 sc3 = mix(uPal[33], uPal[34], a.x) * mix(.93, 1., m2); C = mix(C, sc3, snow * .97); gD = mix(gD, (b.xy * 2. - 1.) * 1.1, snow * .9); gR = mix(gR, .72, snow); ao = mix(ao, mix(1., ao, .6), snow); gSpark = snow * a.y;
  }
  if (uWet > .003 || s.mud > .05) {
    float lvl = uWet * (.06 + .80 * smoothstep(.53, .72, s.n1.r * .55 + s.n2.r * .45)) + s.mud * (.42 + .08 * uWet) + sl.z * .8 * uWet + flo * .17 * uWet + smoothstep(.45, 1.1, c) * .45 * uWet + trk * .22 * uWet - s.sand * .5 - s.grass * .22 - s.flr * .3 - s.field * .05;
    float pud = smoothstep(-px * .9, .10 + px * .9, lvl - mix(hb, .42, smoothstep(.05, .16, px) * .6) * .62 - .20) * flat_ * (1. - snow) * (1. - wall); float damp = clamp(max(uWet * .85, smoothstep(-.30, .02, lvl - hb * .62 - .2) * .75 * max(uWet, s.mud)), 0., 1.) * (1. - snow * .8);
    C *= mix(1., .56, damp); gR = mix(gR, gR * .5, damp * (.4 + .6 * uWet)); gR = clamp(gR, .3, 1.);
    vec3 mur = mix(C * .45, uPal[6] * .5, .5); C = mix(C, mur, pud * .85); gR = mix(gR, .16, pud); vec2 rp = vec2(0.);
    #if Q_LEVEL >= 1
    if (uRain > .01 && px < .12) rp = (kRipple(wp * 2.6, uTime) + kRipple(wp * 4.1 + 7.3, uTime * 1.13)) * .14 * uRain * (1. - smoothstep(.05, .12, px));
    #endif
    vec2 wv = (texture2D(uNoise, wp * .33 + uWind.xy * uTime * .05).gb - .5) * .05; gD = mix(gD, rp + wv, pud); S *= 1. - pud; gRefl = pud + damp * .10 * uWet;
  }
  vec3 wn = normalize(vec3(-S.x, 1., -S.y) + vec3(gD.x, 0., gD.y) * (1. - wall) + wDet); gN = wn; gAO = clamp(ao, 0., 1.15);
  diffuseColor.rgb = C; kulRough = clamp(gR, .05, 1.); kulMetal = 0.; kulEmis = 0.;
}
`;
const LIT = /* glsl */`
{ vec3 V = normalize(cameraPosition - vWfx); vec3 R = reflect(-V, gN); float fr = .05 + .95 * pow(1. - max(dot(V, gN), 0.), 5.); float cl = textureLod(uNoise, vWfx.xz * .020 + R.xz * .16 + uWind.xy * uTime * .003, 3.5).r;
  vec3 sky = mix(uGroundColor * .6, uSkyColor * (.40 + .75 * smoothstep(.36, .66, cl)), smoothstep(-.1, .35, R.y)) + uSunColor * pow(max(dot(R, uSunDir), 0.), 24.) * .5; outgoingLight = mix(outgoingLight, sky, clamp(gRefl * (fr * 2. + .07), 0., .8));
  outgoingLight += uSunColor * gSpark * pow(max(0., fract(dot(floor(vWfx.xz * 40.), vec2(.754877, .569840)) + dot(V, vec3(3.1, 5.3, 2.7)))), 18.) * .9 * max(dot(gN, uSunDir), 0.); }
`;

export function groundUniforms(): Record<string, THREE.IUniform> {
  return { uITile: { value: TILE.map(t => 1 / t) } };
}
export function groundMaterial(u: Record<string, THREE.IUniform>, q: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  applyWorldFx(m, { grime: 0, weather: false, uniforms: u, key: `terrain${q}`, vertPars: HEIGHT_GLSL, vertMain: VPOS, fragPars: PARS.replace('__Q__', String(q)), fragColor: COLOR, fragLit: LIT });
  const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO; reflectedLight.directDiffuse *= mix(1., gAO, .35);');
  };
  return m;
}
/** Gölge geçişi için aynı yer değiştirme. */
export function groundDepth(u: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEIGHT_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VPOS); }; m.customProgramCacheKey = () => 'kul-terrain-depth'; return m;
}

/** Yeraltı kipi: soğuk topografik harita. Opak listede en önce çizilir, derinlik yazmaz. */
export function topoMaterial(u: Record<string, THREE.IUniform>, envU: Record<string, THREE.IUniform>, tunnelY: number, tunnelH: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...envU, ...u }, depthWrite: false, depthTest: false,
    vertexShader: /* glsl */`precision highp sampler2D; ${HEIGHT_GLSL}
varying vec3 vP; varying float vB; void main(){ vec2 p = clamp(position.xz + instanceMatrix[3].xz, 0., uN); vB = kBase(p); vP = vec3(p.x, vB, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, vB, p.y, 1.); }`,
    fragmentShader: /* glsl */`precision highp sampler2D; ${HEIGHT_GLSL}
uniform sampler2D uSlope, uSplat0, uSplat1, uSplat2, uMisc, uFow, uNoise; uniform float uUnderground, uFowOn, uTime; varying vec3 vP; varying float vB;
float tun(vec2 p){ p = clamp(p - .5, 0., uN - 1.001); ivec2 i = ivec2(p); vec2 f = p - vec2(i); return mix(mix(texelFetch(uDyn, i, 0).a, texelFetch(uDyn, i + ivec2(1, 0), 0).a, f.x), mix(texelFetch(uDyn, i + ivec2(0, 1), 0).a, texelFetch(uDyn, i + ivec2(1, 1), 0).a, f.x), f.y); }
/** eş yükseltiler 1 m'lik üçgenlerde kırılmasın: köşe yüksekliğinin ikinci derece B-spline'ı */
float smoothH(vec2 p){ ivec2 i = ivec2(floor(p + .5)), m = ivec2(uN); vec2 f = p + .5 - vec2(i); vec3 wx = vec3(.5 * (1. - f.x) * (1. - f.x), .75 - (f.x - .5) * (f.x - .5), .5 * f.x * f.x), wy = vec3(.5 * (1. - f.y) * (1. - f.y), .75 - (f.y - .5) * (f.y - .5), .5 * f.y * f.y); float r = 0.; for (int b = 0; b < 3; b++) for (int a = 0; a < 3; a++) r += texelFetch(uHeight, clamp(i + ivec2(a - 1, b - 1), ivec2(0), m), 0).r * wx[a] * wy[b]; return r; }
float ln(float h, float st, float w){ float q = h / st, f = abs(fract(q - .5) - .5) / max(fwidth(q), 1e-4); return 1. - smoothstep(w - .5, w + .7, f); }
void main(){
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (ign > uUnderground * 1.02) discard;
  vec3 V = normalize(vP - cameraPosition); float dn = ${(-tunnelY - tunnelH * 0.45).toFixed(2)}; vec2 Q = vP.xz + V.xz * dn / max(-V.y, .2), Q2 = vP.xz + V.xz * ${(-tunnelY).toFixed(2)} / max(-V.y, .2); float tn = max(tun(Q), tun(Q2));
  vec4 sl = texture2D(uSlope, (vP.xz + .5) / (uN + 1.)); vec2 uv = vP.xz / uN; vec4 a = texture2D(uSplat0, uv), b = texture2D(uSplat1, uv); vec4 g; vec2 dc = kDyn(vP.xz, g); float pad = texture2D(uMisc, uv).a;
  float hs = .5 + dot(normalize(vec3(-sl.x, 1., -sl.y)), normalize(vec3(-.7, .5, -.35))) * .5; vec3 c = mix(vec3(.012, .021, .030), vec3(.046, .074, .093), smoothstep(.45, .95, hs));
  c = mix(c, c * vec3(1.5, 1.45, 1.35), smoothstep(.45, .55, a.a) * .8); c = mix(c, c * vec3(1.35), smoothstep(.45, .55, b.r) * .7); c = mix(c, vec3(.008, .030, .050), smoothstep(.45, .55, b.b)); 
  float sH = smoothH(vP.xz), mn = ln(sH, .25, .45), mj = ln(sH, 1.25, 1.); c += vec3(.075, .135, .15) * mn * .5 + vec3(.16, .29, .31) * mj * .62;
  float te = smoothstep(.12, .0, abs(dc.x - .5)) * smoothstep(.0, .2, length(g.xy)); c = mix(c, c * .72, smoothstep(.45, .55, dc.x)); c += vec3(.16, .15, .11) * te * .28;
  float gr = max(ln(vP.x, 16., .5), ln(vP.z, 16., .5)); c += vec3(.04, .06, .07) * gr * .45; c += vec3(.10, .12, .12) * smoothstep(.06, .0, abs(pad - .84)) * .35;
  float gl = smoothstep(.02, .5, tn); c += vec3(.30, .19, .08) * gl * .30; c = mix(c, vec3(.004, .005, .007), smoothstep(.44, .56, tn));
  vec2 f = mix(vec2(1.), texture2D(uFow, uv).rg, uFowOn); c *= mix(.35, 1., max(f.g * .7, f.r)); 
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
