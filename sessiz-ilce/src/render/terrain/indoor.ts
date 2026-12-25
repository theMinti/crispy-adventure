// İç zeminler (GLSL): ahşap, karo, halı, beton, linolyum, mermer. h: oda karması. Bu proje için yazıldı.
import { C } from './glsl';
import { L } from './bake';

export const INDOOR_GLSL = /* glsl */`
void iWood(vec2 p, float h, bool built){
  bool turn = fract(h * 7.3) > .5; vec2 q = turn ? p.yx : p; float pw = built ? .167 : mix(.105, .145, fract(h * 13.7)), row = floor(q.y / pw), off = th(vec2(row, h * 91.)) * 1.9, ln = built ? 1. : 1.7, col = floor((q.x + (built ? 0. : off)) / ln); vec2 id = vec2(col, row); float hs = th(id + h * 37.);
  float gy = (.5 - abs(fract(q.y / pw) - .5)) * pw, gx = (.5 - abs(fract((q.x + (built ? 0. : off)) / ln) - .5)) * ln, gap = max(tLine(gy, built ? .008 : .0035, gPx), tLine(gx, .004, gPx)); vec4 a, b; tFlat(${L.wood}, vec2(q.x + hs * 7., q.y + hs * 3.), vec2(1., 1.), a, b);
  float tone = built ? .55 : fract(h * 3.1); vec3 d0 = mix(${C(0x3c2a1c)}, ${C(0x55402a)}, tone), d1 = mix(${C(0x6d4f34)}, ${C(0x94764f)}, tone); vec3 c = mix(d0, d1, a.x) * (.72 + .52 * hs); c = mix(c, d0 * .5, a.y * .6);
  // cila yıpranması: yürüme yollarında soluk ve mat, çizikli
  float wr = smoothstep(.44, .62, n2.r * .55 + n3.r * .45) * .8, scr = smoothstep(.72, .80, texture2D(uNoise, p * vec2(.9, 7.) + h).g) * .5; c = mix(c, mix(c, ${C(0x82725c)}, .55), wr); c = mix(c, ${C(0x8a7a63)}, scr * .25); c = mix(c, ${C(0x140f0b)}, gap * .85);
  vec2 nn = tN(b) * .7 + vec2(0., (hs - .5) * .14); if (turn) nn = nn.yx; float lift = step(.94, th(id + 5.)); gC = c * (1. - lift * .12); gD = nn + lift * vec2(.10, .06); gR = mix(.58, .82, wr) + gap * .2 + (built ? .25 : 0.); gK = a.z * (1. - gap * .5); gH = .55 - gap * .4;
}
void iTile(vec2 p, float h){
  float sz = fract(h * 5.7) > .5 ? .3333 : .25; vec2 q = p / sz, id = floor(q), f = fract(q), h2 = th2(id + h * 51.); vec2 e = (.5 - abs(f - .5)) * sz; float d = min(e.x, e.y), gr = tLine(d, .005, gPx); int st = int(h * 3.99); float ck = mod(id.x + id.y, 2.);
  vec3 c = st == 0 ? mix(${C(0xa39c8a)}, ${C(0x5c6a66)}, ck) : st == 1 ? ${C(0xaaa596)} : st == 2 ? mix(${C(0x8d6a54)}, ${C(0xa07d63)}, ck) : mix(${C(0x9aa39c)}, ${C(0xb0ac9b)}, ck);
  if (st == 1) { vec2 g = abs(f - .5); float m = smoothstep(.02 + gPx, .0, abs(g.x + g.y - .34) - .025) + smoothstep(.02 + gPx, 0., length(g) - .07); c = mix(c, ${C(0x56707a)}, clamp(m, 0., 1.) * .7); }
  c *= .84 + .24 * h2.x; vec4 k = textureGrad(uMatA, vec3((p + id * .7) * T_INV[${L.crack}], ${L.crack}.), gDx * T_INV[${L.crack}], gDy * T_INV[${L.crack}]); float cr = step(.84, h2.y) * (1. - smoothstep(.02, .035 + gPx * 1.2, k.r)), lost = step(.972, th(id + h * 9.)); c = mix(c, ${C(0x2f2a24)}, max(gr * .8, cr * .8)); vec4 a, b; tFlat(${L.concrete}, p, vec2(1.), a, b); c = mix(c, mix(${C(0x5d584e)}, ${C(0x7d776a)}, a.x), lost);
  gC = c; gD = tN(b) * mix(.12, .8, lost) + (h2 - .5) * .07 * (1. - gr); gR = mix(.42, .9, max(gr, lost)) + a.x * .12; gK = mix(.85, a.z, .4) * (1. - gr * .3); gH = .6 - gr * .3 - lost * .3;
}
void iCarpet(vec2 p, float h){
  vec4 a, b; tTile(${L.fabric}, p, a, b); int st = int(fract(h * 11.) * 3.99); vec3 c0 = st == 0 ? ${C(0x5b2f2a)} : st == 1 ? ${C(0x4b5147)} : st == 2 ? ${C(0x6b5a45)} : ${C(0x3f4a59)}, c1 = c0 * 1.7;
  vec2 q = p / 1., f = abs(fract(q) - .5); float dm = f.x + f.y, pt = smoothstep(.03 + gPx, .0, abs(dm - .36) - .02) * .6 + smoothstep(.03 + gPx, 0., dm - .12) * .5; vec3 c = mix(c0, c1, a.x * .7 + .1); c = mix(c, ${C(0x8d7a58)}, pt * .34 * (.6 + .4 * a.x)); float wr = smoothstep(.46, .66, n2.r * .5 + n3.r * .5); c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.15, 1.05, .9), wr * .5);
  float st1 = smoothstep(.62, .68, n3.r * .6 + n2.b * .3 + n4.r * .1); c = mix(c, c * .45, st1 * .7); gC = c; gD = tN(b) * .8; gR = 1.; gK = a.z; gH = .5 + a.w * .2;
}
void iConcrete(vec2 p, float h){
  vec4 a, b; tTile(${L.concrete}, p + h * 40., a, b); float ti = T_INV[${L.crack}] * .55; vec4 k = textureGrad(uMatA, vec3(p * ti + h, ${L.crack}.), gDx * ti, gDy * ti); float cr = (1. - smoothstep(.008, .02 + gPx, k.r)) * smoothstep(.46, .56, n2.r); vec3 c = mix(${C(0x5a5851)}, ${C(0x85817a)}, a.x) * mix(.82, 1.1, n1.r); float oil = smoothstep(.56, .66, n2.r * .4 + n3.r * .6); c = mix(c, ${C(0x2b2723)}, oil * .6); c = mix(c, ${C(0x24211d)}, cr * .8); gC = c; gD = tN(b) * .6; gR = .82 - oil * .35; gK = a.z; gH = .5 - cr * .2;
}
void iLino(vec2 p, float h){
  vec2 q = p / .5, id = floor(q), f = fract(q); vec2 e = (.5 - abs(f - .5)) * .5; float d = min(e.x, e.y), jn = tLine(d, .003, gPx), ck = mod(id.x + id.y, 2.), hs = th(id + h * 21.); vec4 a, b; tFlat(${L.asphalt}, p, vec2(1.3), a, b); int st = int(fract(h * 17.) * 2.99); vec3 c0 = st == 0 ? ${C(0x8b8672)} : st == 1 ? ${C(0x6f7a70)} : ${C(0x8a7763)}, c1 = st == 0 ? ${C(0x6a5a48)} : st == 1 ? ${C(0x93957f)} : ${C(0xa39880)};
  vec3 c = mix(c0, c1, ck) * (.9 + .16 * hs) * (.92 + .16 * a.x); c = mix(c, ${C(0xb5b0a0)}, a.y * .25); float wr = smoothstep(.45, .62, n2.r * .5 + n3.r * .5), lift = step(.955, hs); c = mix(c, ${C(0x6b665a)}, wr * .38); c = mix(c, ${C(0x2a261f)}, max(jn * .7, lift * smoothstep(.05, .0, d) * .8)); gC = c; gD = tN(b) * .10 + lift * (f - .5) * .5; gR = mix(.40, .75, wr); gK = .9; gH = .5;
}
void iMarble(vec2 p, float h){
  vec2 q = p / .5, id = floor(q), f = fract(q), h2 = th2(id + h * 77.); vec2 e = (.5 - abs(f - .5)) * .5; float jn = tLine(min(e.x, e.y), .003, gPx); vec2 v = (h2.x > .5 ? p : p.yx * vec2(-1., 1.)) + h2 * 9.; vec4 m = texture2D(uNoise, v * .21), m2 = texture2D(uNoise, v * .7 + m.rg * .5); float vn = 1. - smoothstep(.0, .055, abs(m.r + (m2.r - .5) * .3 - .5)), v2 = 1. - smoothstep(.0, .03, abs(m2.r - .5)); vec3 c = mix(${C(0xa9a499)}, ${C(0x8f8d86)}, m2.r) * (.9 + .16 * h2.y); c = mix(c, ${C(0x5c5b59)}, vn * .55 + v2 * .18); c = mix(c, ${C(0x35322c)}, jn * .8); float wr = smoothstep(.46, .64, n2.r * .5 + n3.r * .5); c = mix(c, ${C(0x7a7566)}, wr * .3); gC = c; gD = (h2 - .5) * .03; gR = mix(.32, .65, wr); gK = .95; gH = .55 - jn * .2;
}
void indoor(vec2 p, vec4 T){
  int f = int(T.r * 255. + .5); float h = T.g; bool built = T.a < .5; vec4 ax = texture(uMap, vec3(p / uN, 3.)); float pr = texture(uMap, vec3(p / uN, 2.)).a;
  if (f == 1 || f > 6) iWood(p, h, built); else if (f == 2) iTile(p, h); else if (f == 3) iCarpet(p, h); else if (f == 4) iConcrete(p, h); else if (f == 5) iLino(p, h); else iMarble(p, h);
  // toz, moloz kırıntısı, dışarıdan taşınmış çamur, duvar dibi kiri
  vec4 s, sb; tTile(${L.soil}, p * 1.4, s, sb); float wall = smoothstep(.45, 1., ax.r), dust = clamp(smoothstep(.50, .70, n2.r * .45 + n3.r * .55 + wall * .16) * .55 + wall * .22, 0., .8), mud = smoothstep(.35, .95, ax.g + (n3.r - .5) * .9 + (n4.g - .5) * .3) * step(.02, ax.g); float deb = smoothstep(.55, .8, s.y) * smoothstep(.47, .6, n3.r * .6 + wall * .3);
  gC = mix(gC, mix(${C(0x5b5140)}, ${C(0x82765f)}, s.x), dust * .52); gC = mix(gC, ${C(0x44372a)} * (.7 + .6 * s.x), mud * .72); gC = mix(gC, ${C(0x8f8672)}, deb * .7); gR = mix(gR, .92, clamp(dust * .8 + mud + deb, 0., 1.)); gD = mix(gD, tN(sb) * .6, clamp(mud * .6 + deb, 0., 1.));
  gShade = 1. - .5 * smoothstep(.70, 1., ax.r) - .45 * pr; gDark = 0.; gAb = 0.; gHold = -9.;
  if (built) { vec2 g = .5 - abs(fract(p) - .5); gC *= mix(.55, 1., smoothstep(.0, .035, min(g.x, g.y))); gAb = .35; gHold = .05; }
}`;
