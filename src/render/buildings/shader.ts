// Bina malzemesi: tek BatchedMesh, instance başına veri dokusu (uBD). Hasar = SDF ısırıkları + gürültü eşiği; cutaway = yükseklik kesiti + Bayer dither.
import * as THREE from 'three';
import { applyWorldFx } from '../shared/worldfx';
import { env } from '../shared/env';

/** Veri dokusu düzeni (texel): 0 damage,cutY,cut,collapse · 1 ruin,seed,lit,open · 2 hw,hd,roofY,vis · 3 nBite,nReveal,ghost,hover · 4..9 palet · 10..21 ısırık xyz r · 22..29 reveal xyz r */
export const ROW = 32, T_PAL = 4, T_BITE = 10, MAX_BITE = 12, T_REV = 22, MAX_REV = 8;

const COMMON = /* glsl */`
uniform highp sampler2D uBD;
vec4 bd(int r, int i){ return texelFetch(uBD, ivec2(i, r), 0); }
float bh1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float bh2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float bh3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

const VERT = /* glsl */`
${COMMON}
attribute vec3 aPiv; attribute vec4 aFx;
flat varying vec4 vD0; flat varying vec4 vD1; flat varying vec4 vD2; flat varying vec4 vD3; flat varying int vRow; flat varying vec4 vFx; varying vec3 vLn;
mat3 gRot; vec3 gPos;
mat3 bRot(vec3 a, float t){ float s = sin(t), c = cos(t), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
void bldSetup(float inst, vec3 pos, vec3 nor, float slotRaw){
  int iid = int(inst + .5), row = (iid / 3) * 2 + (iid % 3 == 2 ? 1 : 0); vRow = row; vD0 = bd(row, 0); vD1 = bd(row, 1); vD2 = bd(row, 2); vD3 = bd(row, 3);
  float kind = floor(aFx.w * 255. + .5), r = aFx.z, dm = vD0.x, c = vD0.w; vFx = vec4(kind, r, floor(slotRaw * 255. / 32. + .5), 0.); vLn = nor;
  bool ruin = vD1.x > .5; vec3 p = pos; gRot = mat3(1.);
  bool hide = !ruin && ((aFx.x > .002 && dm < aFx.x) || (aFx.y < .998 && dm > aFx.y));
  if (!ruin && vD1.w > .5 && (kind == 6. || kind == 14.) && pos.y < vD2.z) hide = true;           // garnizon: cam/tahta sökülür
  if (!ruin && (kind == 0. || kind == 17.) && vD3.x > .5) {                                      // eşya: dayandığı yüzey koptuysa gider
    int n = int(vD3.x); for (int i = 0; i < n; i++) { vec4 b = bd(row, ${T_BITE} + i); if (distance(aPiv, b.xyz) < b.w + .15) hide = true; }
  }
  if (ruin) { if (aFx.x > .002) p.y = mix(p.y * .15 - 1.4, p.y, smoothstep(aFx.x * .6, 1., c)); }
  else {
    if ((kind == 3. || kind == 5. || kind == 16.) && p.y > vD2.z - .3 && nor.y > -2.) {             // çatı bel verir
      vec2 q = p.xz / vD2.xy; float s = smoothstep(.4, .9, dm) * max(0., 1. - q.x * q.x) * max(0., 1. - q.y * q.y);
      p.y -= s * (1.1 + .5 * sin(p.x * 1.3 + vD1.y * 40.)); }
    if (kind == 8.) { float w = sin(uTime * 2.3 + aPiv.x * 3. + pos.y * 2.); p.xz += vec2(.3, 1.) * w * .05 * (.4 + uWind.z); }
    if (c > 0.) {
      float t = clamp((c * 1.36 - r * .2 - .12 * clamp(aPiv.y / max(vD2.z, 1.), 0., 1.3)) / 1.0, 0., 1.), e = t * t; vec3 off = p - aPiv;
      vec3 ax = normalize(vec3(bh1(r * 91.) - .5, .35 * (bh1(r * 37.) - .5), bh1(r * 53. + .1) - .5) + 1e-3);
      gRot = bRot(ax, e * (r - .5) * 3.2); vec3 q = aPiv; q.y = mix(q.y, -.2 + aPiv.y * .1 + r * .55, e);
      q.xz += aPiv.xz / max(length(aPiv.xz), .6) * e * (r * r * 2.6 + max(aPiv.y, 0.) * .06);
      if (r > .9) q.y += sin(min(t * 1.15, 1.) * 3.14159) * 2.2 * (r - .9) * 10. * .5;
      p = q + gRot * off * (1. - .4 * e * r); if (c > .995) hide = true;
    }
  }
  if (hide) p = vec3(0., -6., 0.);
  gPos = p;
}`;

// ---- Kaynak 1: 8x8 Bayer eşik tablosu — glsl-dither 1.0.1, Hugh Kennedy (hughsk), MIT, https://github.com/hughsk/glsl-dither
//      (if zinciri sabit diziye çevrildi)
// ---- Kaynak 2: snoise(vec3) — webgl-noise / glsl-noise, Ian McEwan & Ashima Arts, MIT, https://github.com/hughsk/glsl-noise (https://github.com/ashima/webgl-noise)
//      Copyright (C) 2011 Ashima Arts. (yardımcı adları önek aldı)
// ---- Kaynak 3: worley(vec2) — glsl-worley 1.0.2, Eric Arnebäck (Erkaman), MIT, https://github.com/Erkaman/glsl-worley
//      (Manhattan seçeneği çıkarıldı)
const SRC = /* glsl */`
const float BAYER8[64] = float[64](
 .015625,.515625,.140625,.640625,.046875,.546875,.171875,.671875, .765625,.265625,.890625,.390625,.796875,.296875,.921875,.421875,
 .203125,.703125,.078125,.578125,.234375,.734375,.109375,.609375, .953125,.453125,.828125,.328125,.984375,.484375,.859375,.359375,
 .0625,.5625,.1875,.6875,.03125,.53125,.15625,.65625, .8125,.3125,.9375,.4375,.78125,.28125,.90625,.40625,
 .25,.75,.125,.625,.21875,.71875,.09375,.59375, 1.,.5,.875,.375,.96875,.46875,.84375,.34375);
float bayer8(vec2 q){ ivec2 i = ivec2(q) & 7; return BAYER8[i.x + i.y * 8]; }

vec3 sn289(vec3 x){ return x - floor(x * (1. / 289.)) * 289.; } vec4 sn289(vec4 x){ return x - floor(x * (1. / 289.)) * 289.; }
vec4 snPerm(vec4 x){ return sn289(((x * 34.) + 1.) * x); }
float snoise(vec3 v){
  const vec2 C = vec2(1. / 6., 1. / 3.); const vec4 D = vec4(0., .5, 1., 2.);
  vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx), g = step(x0.yzx, x0.xyz), l = 1. - g, i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - D.yyy; i = sn289(i);
  vec4 p = snPerm(snPerm(snPerm(i.z + vec4(0., i1.z, i2.z, 1.)) + i.y + vec4(0., i1.y, i2.y, 1.)) + i.x + vec4(0., i1.x, i2.x, 1.));
  float n_ = .142857142857; vec3 ns = n_ * D.wyz - D.xzx; vec4 j = p - 49. * floor(p * ns.z * ns.z), x_ = floor(j * ns.z), y_ = floor(j - 7. * x_);
  vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1. - abs(x) - abs(y), b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2. + 1., s1 = floor(b1) * 2. + 1., sh = -step(h, vec4(0.)), a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
  vec4 nr = 1.79284291400159 - .85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)); p0 *= nr.x; p1 *= nr.y; p2 *= nr.z; p3 *= nr.w;
  vec4 m = max(.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.); m = m * m;
  return 42. * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
vec3 wPerm(vec3 x){ return mod((34. * x + 1.) * x, 289.); }
vec2 worley(vec2 P, float jitter){
  float K = .142857142857, Ko = .428571428571; vec2 Pi = mod(floor(P), 289.), Pf = fract(P); vec3 oi = vec3(-1., 0., 1.), of = vec3(-.5, .5, 1.5), px = wPerm(Pi.x + oi);
  vec3 p = wPerm(px.x + Pi.y + oi), ox = fract(p * K) - Ko, oy = mod(floor(p * K), 7.) * K - Ko, dx = Pf.x + .5 + jitter * ox, dy = Pf.y - of + jitter * oy, d1 = dx * dx + dy * dy;
  p = wPerm(px.y + Pi.y + oi); ox = fract(p * K) - Ko; oy = mod(floor(p * K), 7.) * K - Ko; dx = Pf.x - .5 + jitter * ox; dy = Pf.y - of + jitter * oy; vec3 d2 = dx * dx + dy * dy;
  p = wPerm(px.z + Pi.y + oi); ox = fract(p * K) - Ko; oy = mod(floor(p * K), 7.) * K - Ko; dx = Pf.x - 1.5 + jitter * ox; dy = Pf.y - of + jitter * oy; vec3 d3 = dx * dx + dy * dy;
  vec3 d1a = min(d1, d2); d2 = max(d1, d2); d2 = min(d2, d3); d1 = min(d1a, d2); d2 = max(d1a, d2);
  d1.xy = (d1.x < d1.y) ? d1.xy : d1.yx; d1.xz = (d1.x < d1.z) ? d1.xz : d1.zx; d1.yz = min(d1.yz, d2.yz); d1.y = min(d1.y, d1.z); d1.y = min(d1.y, d2.x); return sqrt(d1.xy);
}`;

/** Kesit + ısırık atma. Gölge geçişiyle ortak. */
const CLIP = /* glsl */`
${COMMON}
flat varying vec4 vD0; flat varying vec4 vD1; flat varying vec4 vD2; flat varying vec4 vD3; flat varying int vRow; flat varying vec4 vFx;
${SRC}
float gBite;
float biteField(vec3 p){
  int n = int(vD3.x); float d = 9.; if (n == 0) return d;
  for (int i = 0; i < n; i++) { vec4 b = bd(vRow, ${T_BITE} + i); vec3 q = p - b.xyz; float h = bh1(b.x * 3.1 + b.z * 1.7); q.xz *= vec2(.78 + .44 * h, 1.22 - .44 * h); d = min(d, length(q) - b.w * (1. + .3 * snoise(p * .33 + b.xyz))); }
  if (d > 1.6) return d * .8;
  float cell = bh3(floor(p * vec3(2.4, 4.6, 2.4) + vec3(.5 * floor(mod(p.y * 4.6, 2.)), 0., .5 * floor(mod(p.y * 4.6, 2.))) + 40.) );   // tuğla basamaklı kenar
  return d + (cell - .5) * .34 + snoise(p * .85 + vD1.y * 17.) * .32;
}
void bldClip(vec3 p, bool color){
  float by = bayer8(gl_FragCoord.xy), kind = vFx.x; if (vD1.x > .5) { gBite = 9.; }
  if (vD0.z > .001 && p.y > vD0.y + (by - .5) * 1.4 * (1. - vD0.z) && by > vD3.z) discard;
  if (vD1.x < .5) {
    gBite = biteField(p);
    float off = kind == 11. ? .55 + vFx.y * .8 : kind == 16. ? .35 + vFx.y * .9 : (kind == 10. || kind == 15.) ? .3 : kind == 13. ? .12 : (kind == 18. || kind == 12. || kind == 17. || kind == 0.) ? 99. : 0.;
    if (gBite + off < 0.) discard;
    if (vD0.w > 0. && kind != 18.) { if (snoise(p * .9) * .5 + .5 < (vD0.w - .66) * 2.4) discard; }   // çökerken ufalanma
  }
}`;

const FRAG = /* glsl */`
${CLIP}
varying vec3 vLn; vec2 kTilt; vec3 gEm; float gCap, gIn, gAO, gSnowMask; uniform float uBSnow, uNight;
void bldReveal(vec3 w){   // kamera–birim hattındaki yüzeyleri ekran-uzayı dither ile incelt
  int n = int(vD3.y); if (n == 0) return; float keep = 1.;
  for (int i = 0; i < n; i++) { vec4 R = bd(vRow, ${T_REV} + i); vec3 d = R.xyz - cameraPosition; float L2 = dot(d, d), t = dot(w - cameraPosition, d) / L2; if (t < 1. - .55 / sqrt(L2)) keep = min(keep, smoothstep(R.w * .6, R.w * 1.05, distance(w, cameraPosition + d * t))); }
  if (bayer8(gl_FragCoord.xy) > mix(.13, 1., keep)) discard;
}
float bPulse(float x, float w, float fw){ x = abs(fract(x - .5) - .5); return 1. - smoothstep(w, w + fw, x); }   // yumuşatılmış çizgi
void surf(inout vec3 col, inout float rough, inout float metal){
  vec3 p = vObj, ln = normalize(vLn), an = abs(ln); int kind = int(vFx.x + .5); float rnd = vFx.y, dm = vD0.x, seed = vD1.y; bool ruin = vD1.x > .5, back = !gl_FrontFacing;
  vec2 uv; float sg = 1.; bool slope = (kind == 3 || kind == 5) && an.y > .25, flatS = an.y > .75 && !slope;
  if (flatS) uv = p.xz; else if (an.x > an.z) { sg = -sign(ln.x); uv = vec2(p.z, slope ? -p.x * sign(ln.x) / max(an.y, .2) : p.y); } else { sg = sign(ln.z); uv = vec2(p.x, slope ? -p.z * sign(ln.z) / max(an.y, .2) : p.y); }
  vec2 fw = max(fwidth(uv), vec2(1e-4)); float px = max(fw.x, fw.y);
  float n1 = texture2D(uNoise, uv * .085 + seed * 3.1).r, n2 = texture2D(uNoise, uv * .43 + .2).g, n3 = texture2D(uNoise, uv * vec2(.33, .035) + seed).r;
  float inq = min(vD2.x - .16 - abs(p.x), vD2.y - .16 - abs(p.z)); gIn = (!ruin && inq > 0. && p.y > .02 && p.y < vD2.z - .02) ? 1. : 0.;
  bool under = !ruin && p.y >= vD2.z - .02 && ln.y < -.15 && inq > -.4; float bf = ruin ? 9. : gBite; float raw = 0.;
  gCap = 0.; gEm = vec3(0.); gAO = 1.; kTilt = vec2(0.); gSnowMask = 1. - gIn;
  bool wallK = kind == 1 || kind == 2 || kind == 9 || kind == 3 || kind == 4 || kind == 7;
  if (back && kind != 6 && kind != 8 && kind != 11 && kind != 18) {   // duvar içi: kesit kapağı ya da kırık yüzey
    col = mix(vec3(.30, .235, .18), vec3(.34, .33, .30), step(1.5, float(kind)) * step(float(kind), 2.5) + step(12.5, float(kind)) * step(float(kind), 13.5)) * (.75 + .5 * n2); rough = 1.; metal = 0.; col *= .34 + .3 * smoothstep(.0, 1., bf); gAO = .75; gCap = vD0.z; gSnowMask = 0.; return;
  }
  // iç boya: pencereli duvarların iç yüzü
  if (gIn > .5 && !flatS && (kind == 1 || kind == 2 || kind == 9)) { vec3 pc = bh1(floor(p.y / 3.) + seed * 9.) > .5 ? vec3(.56, .53, .44) : vec3(.42, .50, .47); col = mix(vec3(.62, .60, .54), pc, .8) * (.86 + .28 * n1); float loss = smoothstep(.0, .06, dm * .8 + n1 * .9 + n2 * .3 - .95); col = mix(col, vec3(.36, .22, .15), loss * .8); }
  else if (kind == 3) {        // oluklu sac
    float pitch = .3, a = uv.x / pitch * 6.2832, f = 1. - smoothstep(.22, .5, fw.x / pitch); kTilt.x = -sin(a) * .55 * f * sg; col *= 1. + .17 * cos(a) * f;
    float sh = floor(uv.x / 1.2 + .03), rowv = floor(uv.y / 2.4 + sh * .37); float h = bh2(vec2(sh, rowv) + seed * 50.); col *= .84 + .3 * h;
    col *= 1. - .3 * bPulse(uv.x / 1.2 + .53, .012, fw.x / 1.2) - .3 * bPulse(uv.y / 2.4 + sh * .37 + .5, .008, fw.y / 2.4);
    float rust = smoothstep(.52, .74, n1 * .75 + n3 * .35 + (h > .86 ? .22 : 0.) + dm * .22); col = mix(col, vec3(.21, .085, .04) * (.7 + .8 * n2), rust * .85); rough = mix(.5, .92, rust); metal = mix(.35, .05, rust);
  } else if (kind == 5) {      // kiremit
    float ph = .42, pw = .34, v = uv.y / ph, row = floor(v), fv = fract(v), u = uv.x / pw + .5 * mod(row, 2.), f = 1. - smoothstep(.25, .6, px / pw); float h = bh2(vec2(floor(u), row) + 7.);
    kTilt.x = sg * -sin(fract(u) * 6.2832) * .5 * f; kTilt.y = -.2 * f; col *= mix(1., (.8 + .32 * h) * (1. - .42 * smoothstep(.2, .0, fv)) * (1. - .25 * smoothstep(.16, .0, abs(fract(u) - .5) * -1. + .5)), f); col *= .82 + .4 * n1;
    float big = bh2(floor(uv / vec2(1.02, .84)) + seed * 90.); col *= .9 + .2 * big; if (h > .992 - dm * .13) { col *= mix(1., .3, f); }
    col = mix(col, vec3(.12, .13, .07), smoothstep(.62, .8, n1 + n2 * .15) * .55); rough = .88;
  } else if (kind == 4 || kind == 14) {   // ahşap kaplama
    float w = .26, u = (kind == 14 ? uv.y : uv.x) / w, id = floor(u), f = 1. - smoothstep(.3, .7, px / w), h = bh2(vec2(id, 3.) + (kind == 14 ? rnd * 40. : 0.)); vec2 gu = kind == 14 ? uv.yx : uv;
    col *= .68 + .55 * h; col *= .8 + .4 * texture2D(uNoise, gu * vec2(1.9, .12) + h).r; col *= 1. - .65 * bPulse(u + .5, .05, px / w) * f; kTilt.x = (fract(u) - .5) * .3 * f;
    col = mix(col, vec3(.20, .19, .175), smoothstep(.45, .8, n3 + .2 * n1) * .45); if (kind == 4) col *= .72 + .28 * smoothstep(.0, 1.1, p.y + n2 * .5);
  } else if (kind == 1 || kind == 2 || kind == 9 || kind == 7) {
    float L = 2. * (an.x > an.z ? vD2.y : vD2.x), nw = max(1., floor((L - 1.2) / 2.6)), st = L / nw, wq = (uv.x + L * .5) / st, wi = floor(wq), wx = (fract(wq) - .5) * st, fl = floor(p.y / 3.), fy = p.y - fl * 3.;
    float bump = 0.; vec3 under2;
    { vec2 b = uv / vec2(.44, .19); b.x += .5 * mod(floor(b.y), 2.); float f = 1. - smoothstep(.25, .6, px / .19), h = bh2(floor(b) + 11.); float mort = max(bPulse(b.x + .5, .035, fw.x / .44), bPulse(b.y + .5, .08, fw.y / .19));
      vec3 bc = kind == 9 ? vec3(.40, .28, .17) : vec3(.33, .145, .085); under2 = mix(bc * mix(1., .62 + .75 * h, f), kind == 9 ? vec3(.27, .19, .12) : vec3(.42, .38, .32), mort * f * .75); }
    if (kind == 2) under2 = vec3(.27, .255, .235) * (.65 + .7 * texture2D(uNoise, uv * 1.7).g);
    if (kind == 7) { vec3 k = col; col = under2 / vec3(.33, .145, .085) * k * .95; }
    else if (kind == 1) { col *= .86 + .3 * n1; bump = n2; }
    else if (kind == 9) { col *= .78 + .42 * n1; kTilt = (vec2(n2, texture2D(uNoise, uv * .43 + .7).g) - .5) * .55; float straw = step(.93, texture2D(uNoise, uv * vec2(.5, 1.1)).a); col *= 1. + .12 * straw * (1. - smoothstep(.02, .06, px)); }
    else { float h = bh2(vec2(wi + (an.x > an.z ? 31. : 0.) * sign(ln.x + ln.z), fl) + seed * 77.); col *= .87 + .2 * h; col *= .9 + .22 * n1;   // panel derzleri
      float sx = abs(fract(wq + .5) - .5) * st, sy = min(fy, 3. - fy), seam = min(sx, sy); float fwS = px * .8; col *= 1. - .62 * (1. - smoothstep(.035, .035 + fwS + .01, seam)); col *= 1. - .22 * (1. - smoothstep(.0, .22, seam)) * (.4 + n2); }
    if (!ruin) {
      col *= 1. - .2 * smoothstep(.75, .1, abs(wx)) * smoothstep(1.06, .9, fy) * smoothstep(.0, .9, fy) * n3 * 1.7;           // denizlik altı akıntı
      col = mix(col, col * vec3(.55, .5, .44), smoothstep(1.3, .0, p.y + n2 * .7 - .15) * .75);                               // alt kir
      gAO *= 1. - .3 * smoothstep(.55, .0, vD2.z - p.y) * step(p.y, vD2.z);                                                  // saçak altı
    }
    float ex = dm * dm * .62 - .1 + smoothstep(1.3, .0, bf) * .85 + (ruin ? .1 : 0.), ln0 = (n1 - .5) * 1.35 + (n2 - .5) * .5 + ex - .42;
    float loss = smoothstep(0., .035 + px * .3, ln0), rim = smoothstep(-.05, 0., ln0) * (1. - loss);
    if (kind != 7) { col = mix(col, under2 * (.8 + .4 * n2), loss); col *= 1. - .45 * rim; kTilt.y -= rim * .5; }
    if (dm > .08 || ruin) {
      vec2 wo = worley(uv * vec2(.62, .5) + (n2 - .5) * .35 + seed * 20., 1.); float cr = 1. - smoothstep(.0, .035 + px * .6, wo.y - wo.x); col *= 1. - .6 * cr * smoothstep(.1, .6, dm) * step(.38, n1);
      // mermi delikleri
      if (!flatS) for (int k = 0; k < 2; k++) { vec2 q = uv / (k == 0 ? .62 : .36) + float(k) * 13.7, c = floor(q), o = vec2(bh2(c + 3.), bh2(c + 19.)) * .56 + .22; float pr = smoothstep(.02, .7, dm) * (k == 0 ? .42 : .4) * smoothstep(.5, .68, texture2D(uNoise, c * .021 + seed * 5. + float(k) * .3).r + dm * .07);
        if (bh2(c + 41.) < pr) { float R = .1 + .12 * bh2(c + 7.), d = length(fract(q) - o); col = mix(col, under2 * 1.15, smoothstep(R * 1.5, R * 1.2, d)); col *= 1. - .85 * smoothstep(R, R * .55, d); } }
    }
    if (!ruin) { float wid = bh2(vec2(wi, fl) + vec2(an.x > an.z ? 9. : 0., ln.x + ln.z + 5.) + seed * 33.); if (wid < smoothstep(.22, .95, dm) * .8) { float pl = smoothstep(1.15 + n2 * .4, .2, abs(wx)) * smoothstep(1.7, 2.35, fy) + smoothstep(1.0, .15, abs(wx)) * smoothstep(1.5, .0, fy) * step(1., fl) * .8; col = mix(col, vec3(.02, .018, .016), clamp(pl * (.55 + .7 * n1), 0., .93)); } }
  } else if (kind == 10) { float w = .3, f = 1. - smoothstep(.3, .8, px / w); vec2 q = vec2(uv.y / w, uv.x); float h = bh2(vec2(floor(q.x), floor(q.y * .4 + bh1(floor(q.x)) * 3.))); col *= mix(1., .72 + .5 * h, f); col *= 1. - .55 * bPulse(q.x + .5, .05, px / w) * f; col *= .8 + .35 * n1; }
  else if (kind == 15) { float f = 1. - smoothstep(.2, .6, px / .5); vec2 q = uv / .5; float ck = mod(floor(q.x) + floor(q.y), 2.); col *= mix(1., mix(.72, 1.12, ck), f); col *= (.78 + .4 * n1); }
  else if (kind == 12) { float h = bh1(rnd * 13.); col *= .62 + .7 * n2 + .25 * (h - .5); vec2 b = uv / vec2(.44, .19); col *= .85 + .3 * bh2(floor(b)); kTilt = (vec2(n2, n1) - .5) * .8; }
  else if (kind == 13) { col *= .8 + .4 * n1; col = mix(col, col * .55, smoothstep(.55, .75, n1 * .7 + n2 * .35) * .6); if (flatS && an.y > .9 && p.y > vD2.z) { float sm = max(bPulse(uv.x / 2.2, .012, fw.x / 2.2), bPulse(uv.y / 3.1, .009, fw.y / 3.1)); col *= 1. - .35 * sm; col *= .82 + .3 * bh2(floor(uv / vec2(2.2, 3.1) + .5)); } }
  else if (kind == 6) {        // cam: kirli, gökyüzü yansıması, gece ışığı
    vec3 V = normalize(cameraPosition - vWfx), N = normalize(vWn) * (back ? -1. : 1.); vec3 R = reflect(-V, N); float F0 = .1 + .75 * pow(1. - max(dot(V, N), 0.), 3.); float cur = step(.45, rnd);
    vec3 inner = mix(vec3(.018, .022, .025), vec3(.30, .28, .24) * (.6 + .4 * sin(uv.x * 38.)), cur * step(.12, abs(fract(rnd * 7.3) - .5)) * .5); col = inner * (.8 + .5 * n2); rough = .16 + .3 * n2;
    gEm = mix(uGroundColor * .5, uSkyColor, smoothstep(-.35, .5, R.y)) * F0 * (.35 + .3 * (1. - uNight)) * (1. - .5 * dm);
    float lit = step(bh1(rnd * 77. + seed), vD1.z); if (lit > .5) { float g = .55 + .45 * smoothstep(.95, 2.3, mod(p.y, 3.)); vec3 w = mix(vec3(1., .42, .1), vec3(1., .62, .26), bh1(rnd * 11.)); gEm += w * g * (.85 + .35 * sin(uv.x * 26.) * cur) * .8; col *= .2; }
    gSnowMask = 0.;
  } else if (kind == 8) { col *= .8 + .35 * n1; gEm = col * .05; }
  else if (kind == 11 || kind == 18) { col = vec3(.2, .085, .045); rough = .8; metal = .3; }
  else if (kind == 16) { col *= .7 + .5 * n3; }
  else col *= .85 + .3 * n1;
  if (ruin) { float du = smoothstep(.1, .8, ln.y) * .4 + .14; vec3 dc = mix(vec3(.215, .19, .155), bd(vRow, 5).rgb * .6, .35) * (.75 + .5 * n2); col = mix(col, dc, kind == 12 ? du + .12 : du * .55); }
  if (kind == 12 || ruin) col = mix(col, vec3(.035, .03, .027), smoothstep(.55, .78, n1 + n2 * .2) * .6);
  // kurum: ısırık çevresi + genel
  float soot = smoothstep(1.7, .05, bf + (n1 - .5) * 1.4) * .72; soot = max(soot, smoothstep(.55, 1., dm) * smoothstep(.45, .7, n1 + n2 * .25) * .55); if (kind != 6) col = mix(col, vec3(.028, .024, .021), soot * (gIn > .5 ? .8 : 1.));
  // iç mekân karanlığı: pencerelere yakın yer aydınlık; kesitte açık kat aydınlanır
  if (gIn > .5 || under) {
    float open = vD0.z * smoothstep(vD0.y - 2.2, vD0.y - 1.0, p.y + .0), hole = smoothstep(1.4, -.2, bf) * .5 + smoothstep(.6, .9, dm) * .3 * smoothstep(vD2.z - 3.2, vD2.z - 2.9, p.y), near = exp(-max(inq, 0.) * .9) * .16;
    gAO = clamp(.2 + near + open + hole, 0., 1.); if (open > .3) gAO *= 1. - .35 * exp(-max(inq - .1, 0.) * 3.5) - .12 * smoothstep(.5, 0., mod(p.y - .1, 3.));
    float roomLit = step(bh3(vec3(floor(p.xz / 4.), fl2(p.y)) + seed * 60.), vD1.z * 1.1); gEm += roomLit * col * vec3(1., .5, .2) * .95 * (.4 + .6 * smoothstep(0., 2., mod(p.y, 3.)));
  }
}`.replace('fl2(p.y)', 'floor(p.y / 3.)');

export interface BldUniforms { uBD: { value: THREE.DataTexture }; uBSnow: { value: number }; uNight: { value: number } }

export function buildingMaterials(u: BldUniforms): { main: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const setup = 'bldSetup(getIndirectIndex(gl_DrawID), position, normal, ';
  const main = applyWorldFx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), {
    uber: true, weather: false, fow: false, haze: false, grime: 0.35, key: 'bld', uniforms: u as any,
    vertPars: VERT,
    vertMain: `transformed = gPos; { float sl = vFx.z; if (sl > .5) vColor.rgb *= bd(vRow, ${T_PAL} + int(sl)).rgb; }`,
    fragPars: FRAG,
    fragColor: /* glsl */`bldClip(vObj, true); bldReveal(vWfx); { float mt = kulMetal, rg = kulRough; surf(diffuseColor.rgb, rg, mt); kulRough = rg; kulMetal = mt;
  float wy = vWn.y * (gl_FrontFacing ? 1. : -1.), up = smoothstep(.45, .85, wy) * gSnowMask, nz = texture2D(uNoise, vWfx.xz * .3).r, nz2 = texture2D(uNoise, vWfx.xz * .06).r;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .5, .36), max(uDust, .0) * up * smoothstep(.35, .7, nz2 + nz * .3) * .6);
  diffuseColor.rgb *= 1. - .32 * uWet * (.5 + .5 * up) * gSnowMask; kulRough = mix(kulRough, kulRough * .4, uWet * (.3 + .7 * up) * gSnowMask);
  float sn = max(uSnow, uBSnow) * smoothstep(.32, .6, wy + (nz - .5) * .45) * gSnowMask * smoothstep(-.35, .45, gBite) * mix(.35, 1., smoothstep(.3, .5, nz2 * .7 + nz * .4)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .87, .93), sn); kulRough = mix(kulRough, .85, sn); kulMetal *= 1. - sn; kTilt *= 1. - sn * .85; }`,
    fragLit: /* glsl */`outgoingLight += gEm;
if (gCap > .001) outgoingLight = mix(outgoingLight, vec3(.030, .027, .026) * (uSkyColor * .8 + uSunColor * .5) , gCap);
outgoingLight *= 1. + .16 * vD3.w; outgoingLight = kulHaze(outgoingLight, vWfx, cameraPosition);
{ vec2 fp = (vWfx.xz + vWn.xz * 1.6) / uMapSize; vec2 f = mix(vec2(1.), texture2D(uFow, fp).rg, uFowOn); f = max(f, vec2(vD2.w) * vec2(1., 1.)); float l = dot(outgoingLight, vec3(.299, .587, .114)); vec3 hid = mix(vec3(l), outgoingLight, .35) * vec3(.34, .38, .46); outgoingLight = mix(mix(vec3(.018, .022, .028) + hid * .05, hid, f.g), outgoingLight, f.r); }`,
  });
  const base = main.onBeforeCompile;
  main.onBeforeCompile = (sh, r) => {
    base.call(main, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `${setup}aMat.w);\n#include <beginnormal_vertex>\nobjectNormal = gRot * objectNormal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 Nw = normalize(vWn) * faceDirection; if (abs(Nw.y) < .97 && dot(kTilt, kTilt) > 0.) { vec3 Tu = normalize(cross(vec3(0., 1., 0.), Nw)), Tv = cross(Nw, Tu); normal = normalize(normal - (viewMatrix * vec4(Tu * kTilt.x + Tv * kTilt.y, 0.)).xyz); } }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gAO; reflectedLight.directDiffuse *= mix(gAO, 1., .55); reflectedLight.indirectSpecular *= gAO; reflectedLight.directSpecular *= gAO;');
  };
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.uniforms.uTime = env.uTime; sh.uniforms.uWind = env.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWind; varying vec3 vObj;\n${VERT}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${setup}0.); transformed = gPos; vObj = position;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj;\n${CLIP}`).replace('#include <map_fragment>', 'bldClip(vObj, false);\n#include <map_fragment>');
  };
  depth.customProgramCacheKey = () => 'bld-depth';
  return { main, depth };
}
