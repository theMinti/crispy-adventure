// Dış zemin katmanları (GLSL). Renkler doğrusal; palet docs/BRIEF.md. Bu proje için yazıldı.
import { C } from './glsl';
import { L } from './bake';

export const OUTDOOR_GLSL = /* glsl */`
/** Yükseklik-tabanlı harman: w ağırlık, h yükseklik (üstel yumuşak-maks). ab: su tutma, sh: kar tutma */
void tMix(float w, vec3 c, vec2 n, float r, float cav, float h, float ab, float sh){ float e = w * w * exp(8. * (h - .5)); gC += c * e; gD += n * e; gR += r * e; gK += cav * e; gH += h * e; gAb += ab * e; gHold += sh * e; gW += e; }
float tLine(float d, float w, float px){ return (1. - smoothstep(w - px * .5, w + px, d)) * min(1., w * 2. / max(px, 1e-4)); }
vec2 tN(vec4 b){ return b.xy * 2. - 1.; }

void tGrass(float w, vec2 p, float wear){
  vec4 a, b; tTile(${L.grass}, p, a, b); float dry = clamp(.5 + (n0.r - .5) * 2.0 + (n2.r - .5) * 1.3 + wear * .4, 0., 1.), cl = smoothstep(.36, .60, n2.r * .5 + n3.r * .5);
  vec3 gr = mix(${C(0x474d30)}, ${C(0x66643c)}, dry), st = mix(${C(0x7d7349)}, ${C(0x94835a)}, dry), so = ${C(0x43382a)};
  vec3 c = mix(so, mix(gr, st, a.y * mix(.55, 1., dry)), smoothstep(.12, .62, a.x)); c = mix(c, so * mix(.9, 1.35, a.x), clamp((1. - cl) * .38 + wear * .75, 0., .9)); c *= mix(.80, 1.14, n1.r);
  tMix(w, c, tN(b) * 1.1, .95, a.z, a.w * .8 + .1 + (cl - .5) * .16, .42, .06);
}
void tDirt(float w, vec2 p, float wet){
  vec4 a, b; tTile(${L.soil}, p, a, b); vec3 c = mix(${C(0x43372a)}, ${C(0x6b5840)}, a.x); c = mix(c, ${C(0x8a7f6b)}, a.y * .7); c *= mix(.82, 1.16, n2.r) * mix(1., .72, wet); c = mix(c, ${C(0x55543a)}, smoothstep(.56, .70, n3.r * .6 + n1.b * .3 + n2.g * .2) * .35);
  float rut = n2.g * .6 + n3.r * .4; tMix(w, c, tN(b), b.z, a.z, a.w + (rut - .5) * .3, 1.12, -.18);
}
void tField(float w, vec2 p, ivec2 ci){
  vec4 f = texelFetch(uRoad, ci, 0); vec2 q = f.b > .5 ? p.yx : p; float ph = q.y * 9.0 + (n2.r - .5) * 3. + (n3.r - .5) * 1.2, fd = 1. - smoothstep(.10, .3, gPx), co = cos(ph) * fd; vec4 a, b; tTile(${L.soil}, p * 1.15, a, b);
  vec3 c = mix(${C(0x3b2f23)}, ${C(0x5e4c37)}, a.x) * (.86 + .22 * co) * mix(.85, 1.12, n1.r); float hk = co * .2; int s = int(f.r * 255. / 60. + .5);
  if (s == 2) { float st = smoothstep(.55, .95, co + (n3.g - .5) * .9) * smoothstep(.25, .6, a.w + .1); c = mix(c, ${C(0x9a8757)}, st * .75); }
  if (s == 3) { float gr = smoothstep(.42, .60, n3.r * .5 + n2.r * .5 + co * .05); c = mix(c, ${C(0x565637)}, gr * .6 * smoothstep(.2, .6, a.w + .1)); }
  vec2 nn = vec2(0., sin(ph) * .75 * fd); if (f.b > .5) nn = nn.yx; tMix(w, c, tN(b) + nn, .95, a.z, a.w * .7 + .15 + hk, 1.05, -.05 + hk * .5);
}
/** Taş döşeme (küp parke): şaşırtmalı sıralar, taş başına eğim ve ton. */
void tCobble(float w, vec2 p){
  vec2 q = p / vec2(.25, .1667); float row = floor(q.y); q.x += mod(row, 2.) * .5 + (th(vec2(row, 3.)) - .5) * .14; vec2 id = vec2(floor(q.x), row), f = fract(q), h2 = th2(id); float h = h2.x;
  vec2 e = (.5 - abs(f - .5)) * vec2(.25, .1667); float d = min(e.x, e.y) - .012 * smoothstep(.05, .0, max(e.x, e.y)) + (n4.g - .5) * .012, jn = tLine(d, .010, gPx), lost = step(.993, th(id + 17.)); vec4 a, b; tTile(${L.concrete}, p * 1.7 + id * .13, a, b);
  vec3 c = mix(${C(0x5b5a56)}, ${C(0x84807a)}, a.x * .5 + h * .55) * mix(.84, 1.1, n2.r); c = mix(c, ${C(0x7c6558)}, step(.8, h2.y) * .45); vec3 so = mix(${C(0x3a3125)}, ${C(0x4e5232)}, smoothstep(.48, .62, n3.r));
  c = mix(c, so, max(jn * .9, lost)); vec2 dome = (f - .5) * vec2(.7, .8) * smoothstep(.06, .0, d) * (1. - jn); tMix(w, c, tN(b) * .6 + dome * (1. - smoothstep(.02, .06, gPx)) + (h2 - .5) * .12, .82, a.z * (1. - jn * .45), .62 - jn * .4 - lost * .3 + (h - .5) * .1, .82, -.28 - jn * .5);
}
/** Kaldırım: 50 cm karo, bordür taşı, kırık/eksik karolar, derzde ot. rd: asfalta uzaklık (m), gd: asfalta doğru yön */
void tSidewalk(float w, vec2 p, float rd, vec2 gd){
  vec2 q = p * 2., id = floor(q), f = fract(q), h2 = th2(id + 31.); float h = h2.x; vec2 e = (.5 - abs(f - .5)) * .5; float d = min(e.x, e.y) + (n4.g - .5) * .014, jn = tLine(d, .009, gPx);
  vec4 a, b; tTile(${L.concrete}, p + id * .37, a, b); vec4 ck = textureGrad(uMatA, vec3((p + id * 1.7) * T_INV[${L.crack}], ${L.crack}.), gDx * T_INV[${L.crack}], gDy * T_INV[${L.crack}]);
  float brk = step(.80, h2.y), cr = brk * (1. - smoothstep(.03, .05 + gPx * 1.5, ck.r)), lost = step(.985, th(id + 7.)) * smoothstep(.02, .06, d + (n4.r - .5) * .06);
  // karo yüzünde dört dilimli kabartma (yakından okunur)
  float rib = (1. - smoothstep(.012, .03, gPx)) * smoothstep(.02, .05, d) * (.5 + .5 * cos((h > .5 ? f.x : f.y) * 25.13));
  vec3 c = mix(${C(0x6a675f)}, ${C(0x918c80)}, a.x * .7 + h * .4) * mix(.80, 1.1, n1.r) * mix(.88, 1.06, n2.g); c = mix(c, ${C(0x8d6f5f)}, step(.93, h) * .3); c *= 1. - .10 * rib; c = mix(c, ${C(0x4a463c)}, clamp(a.y * .4 + smoothstep(.56, .70, n2.r * .5 + n3.r * .5) * .5, 0., 1.));
  vec3 so = mix(${C(0x352c21)}, ${C(0x565a33)}, smoothstep(.47, .60, n3.r)); c = mix(c, so, max(max(jn * .85, cr * .85), lost)); vec2 nn = tN(b) * .7 + (h2 - .5) * .10 * (1. + brk) + vec2(e.x < e.y ? sign(f.x - .5) : 0., e.x < e.y ? 0. : sign(f.y - .5)) * smoothstep(.03, .0, d) * .3; float hh = .60 - jn * .35 - cr * .2 - lost * .35 + (h - .5) * .06, rr = .84;
  // bordür: asfalta 16 cm kala ayrı taş; üst yüz + kameraya bakan alın
  float cb = 1. - smoothstep(.150, .165, rd); if (cb > 0.) {
    vec2 t = vec2(-gd.y, gd.x); float s = dot(p, t), k = floor(s / .8), kh = th(vec2(k, floor(dot(p, gd) * .5) + 5.)), kd = abs(fract(s / .8) - .5) * .8; float kj = tLine(.4 - kd, .010, gPx) + tLine(abs(rd - .155), .007, gPx); float chip = smoothstep(.52, .66, n4.r * .6 + n3.g * .4) * smoothstep(.12, .02, rd);
    vec3 kc = mix(${C(0x827e74)}, ${C(0xa19c8e)}, a.x * .6 + kh * .4) * mix(.86, 1.08, n2.r); vec3 V = normalize(cameraPosition - vec3(p.x, 0., p.y)); float face = smoothstep(.10, .25, dot(gd, V.xz)) * (1. - smoothstep(.055, .07, rd + (n4.g - .5) * .012));
    kc = mix(kc, ${C(0x3d382f)}, clamp(kj * .8 + chip * .6 + a.y * .35, 0., 1.)); kc = mix(kc, kc * mix(.62, .42, smoothstep(.07, .0, rd)), face); gFace = face * w * cb; gFaceN = gd; c = mix(c, kc, cb); nn = mix(nn, tN(b) * .5 + gd * smoothstep(.10, .04, rd) * .35, cb); hh = mix(hh, .68 - kj * .3 - chip * .2, cb);
  }
  tMix(w, c, nn, rr, a.z * (1. - jn * .3), hh, .72 - cb * .4, -.24 - jn * .5 - cb * .2);
}
void tConcrete(float w, vec2 p){
  vec2 q = p / 3., id = floor(q), f = fract(q); vec2 e = (.5 - abs(f - .5)) * 3.; float h = th(id + 3.), d = min(e.x, e.y), jn = tLine(d + (n4.g - .5) * .02, .016, gPx); vec4 a, b; tTile(${L.concrete}, p + id * 3.7, a, b); vec4 ck = textureGrad(uMatA, vec3((p + id) * T_INV[${L.crack}] * .8, ${L.crack}.), gDx * T_INV[${L.crack}] * .8, gDy * T_INV[${L.crack}] * .8);
  float cr = (1. - smoothstep(.012, .03 + gPx, ck.r)) * smoothstep(.48, .56, n2.r + (h - .5) * .2); vec3 c = mix(${C(0x65635c)}, ${C(0x8b887f)}, a.x) * (.86 + h * .22) * mix(.84, 1.08, n1.r); float oil = smoothstep(.60, .72, n2.r * .5 + n3.r * .5); c = mix(c, ${C(0x36322b)}, clamp(oil * .55 + a.y * .3 + smoothstep(.3, .0, d) * .15, 0., 1.)); c = mix(c, mix(${C(0x3a3024)}, ${C(0x51552f)}, step(.55, n3.r)), max(jn, cr) * .85);
  tMix(w, c, tN(b) * .7, .84 - oil * .2, a.z * (1. - jn * .3), .6 - jn * .3 - cr * .15, .95, -.35 - jn * .4);
}
/** Asfalt: yama, çatlak ağı, timsah sırtı, tekerlek izi, yağ, solmuş şerit. sw: kaldırıma uzaklık, ed: yumuşak kenara uzaklık */
void tAsphalt(float w, vec2 p, ivec2 ci, float sw, float ed){
  vec4 a, b; tTile(${L.asphalt}, p, a, b); float ti = T_INV[${L.crack}]; vec4 k1 = textureGrad(uMatA, vec3(p * ti * .62, ${L.crack}.), gDx * ti * .62, gDy * ti * .62), k2 = textureGrad(uMatA, vec3(p.yx * ti * 1.05 + .37, ${L.crack}.), gDy.yx * ti, gDx.yx * ti);
  float old = smoothstep(.36, .64, n1.r); vec3 c = mix(${C(0x303132)}, ${C(0x4d4c49)}, a.x * .55 + old * .45); c = mix(c, ${C(0x83807a)}, a.y * .55); vec2 nn = tN(b) * mix(.7, 1.1, old); float rr = b.z, hh = a.w * .4 + .38, cav = a.z;
  // yol ekseni
  vec4 r = texelFetch(uRoad, ci, 0); bool X = r.b < .5; float has = step(.2, r.b), wd = r.g * 25.5, lat = 0., trk = 0., s = X ? p.x : p.y; if (has > .5) lat = (X ? float(ci.y) : float(ci.x)) + .5 + (r.r * 255. - 128.) / 8. - (X ? p.y : p.x);
  // yama
  { vec2 q = p / vec2(6.3, 5.1), id = floor(q); vec2 h2 = th2(id + 91.), h3 = th2(id + 12.); if (h2.x < .42) { vec2 hs = mix(vec2(.5, .4), vec2(1.7, 1.3), h3), o = (fract(q) - .5) * vec2(6.3, 5.1) - (h2.yx - .5) * 1.6; vec2 dd = hs - abs(o) + (n4.g - .5) * .05; float d = min(dd.x, dd.y); float in_ = smoothstep(-gPx, gPx, d); vec3 pc = mix(${C(0x28292a)}, ${C(0x3d3d3c)}, a.x * .6 + h3.x * .5); c = mix(c, pc, in_ * .88); old *= 1. - in_ * .8; float seal = tLine(abs(d - .015), .028, gPx); c = mix(c, ${C(0x1b1b1c)}, seal * .85); rr = mix(rr, .6, seal * .6); hh += in_ * .04; } }
  // tekerlek izleri: şerit ortasına ±0.78 m
  if (has > .5) { float ln = abs(abs(lat) - wd * .25), tr = exp(-pow((ln - .78) / .24, 2.)); trk = tr; float g = tr * (.5 + n2.r * .5); c *= 1. - .20 * g; rr -= .10 * g; hh -= .06 * g; float oilc = exp(-pow(ln / .22, 2.)) * smoothstep(.45, .62, n3.r); c *= 1. - .22 * oilc; }
  // çatlaklar
  float m1 = smoothstep(.40, .55, n1.b * .35 + n2.r * .65), cr = (1. - smoothstep(.010, .022 + gPx * .8, k1.r)) * m1; float al = smoothstep(.56, .64, n2.r * .6 + n1.r * .45 - .02) * old, ac = (1. - smoothstep(.05, .13 + gPx * 2., k2.g)) * al; float seal = step(.55, th(floor(p / 9.))) * cr; vec3 weed = mix(${C(0x2a241c)}, ${C(0x565b31)}, smoothstep(.50, .60, n3.r));
  c = mix(c, mix(weed, ${C(0x17181a)}, seal), min(1., cr * 1.) * .92); c = mix(c, ${C(0x1f1d1a)}, ac * .8); c = mix(c, c * vec3(1.12, 1.08, 1.) , al * .4 * (1. - ac)); hh -= max(cr, ac) * .25; cav *= 1. - .4 * max(cr, ac);
  // şerit çizgileri
  if (has > .5 && wd > 4.9) { float jd = r.a * 25.5, on = step(3.2, jd), wr = smoothstep(.30, .58, n3.r * .55 + a.x * .35 + n4.g * .12) * (1. - ac) * (1. - cr) * mix(1., .42, old); float dash = smoothstep(.0, .06, .5 - abs(fract(s / 5.) - .5) - .2), mk = tLine(abs(lat), .065, gPx) * dash * on; if (wd > 6.4) mk = max(mk, tLine(abs(abs(lat) - wd * .5 + .32), .055, gPx) * on * .8);
    c = mix(c, ${C(0xa8a394)}, mk * wr * .82); rr = mix(rr, .7, mk * wr); hh += mk * wr * .05; }
  // yağ lekesi, kenar tozu ve yaprak çamuru
  float oil = smoothstep(.63, .70, n3.r * .6 + n2.b * .25 + n4.r * .15); c = mix(c, c * .45, oil * .7); rr -= oil * .25; float gut = smoothstep(.55, .0, sw + (n3.r - .5) * .7) , du = clamp(gut * .75 + smoothstep(.9, .0, ed + (n2.r - .5) * 1.4) * .7 + smoothstep(.55, .70, n2.r) * .22, 0., 1.);
  vec3 duc = mix(${C(0x574a38)}, ${C(0x6e6047)}, a.x); c = mix(c, duc, du * .62 * smoothstep(.75, .3, a.w * .6 + n4.g * .3)); c *= 1. - .45 * smoothstep(.10, .0, sw);
  tMix(w, c, nn, rr, cav, hh, 1. + gut * .28, -.62 - trk * .6 + gut * .35);
}

void outdoor(vec2 p, ivec2 ci, vec4 T){
  vec2 uv = p / uN; float px = gPx; vec4 sd = (texture(uMap, vec3(uv, 0.)) - .498) * 4., ax = texture(uMap, vec3(uv, 3.)); vec2 wp = (n3.rg - .5) * 1.5 + (n4.gr - .5) * .35 + (n2.rb - .5) * .9; vec2 uw = (p + wp * vec2(1., .9)) / uN; vec4 s0 = texture(uMap, vec3(uw, 1.)), s1 = texture(uMap, vec3(uw, 2.)), s1b = texture(uMap, vec3(uv, 2.));
  float hard2 = max(sd.y, max(sd.z, sd.w)), nearH = smoothstep(-.7, -.25, hard2), crumb = (n3.r - .5) * .95 + (n4.g - .5) * .3 - .06;
  float A = sd.x + mix(crumb, (n4.g - .5) * .015, nearH), nearA = smoothstep(-.7, -.25, sd.x), B = sd.y + (n4.g - .5) * .10 * (1. - nearA), Cc = sd.z + (n4.g - .5) * .16 * (1. - nearA), D = sd.w + (n4.g - .5) * .2 * (1. - nearA);
  float e = max(px * .6, .012); float wa = smoothstep(-e, e, A), ws = smoothstep(-e, e, B), wc = smoothstep(-e, e, Cc), wk = smoothstep(-e, e, D);
  // asfaltla komşu keskin sınıf arasında ot sızmasın: aradaki pay komşuya
  if (sd.x > -.22 && hard2 > -.22) { float o = 1. - wa; if (sd.y >= hard2) ws = o; else if (sd.z >= hard2) wc = o; else wk = o; }
  float hard = clamp(wa + ws + wc + wk, 0., 1.), soft = 1. - hard;
  if (soft > .01) {
    float wear = clamp(ax.g * 1.3 - .25 + (n3.r - .5) * .6 * step(.02, ax.g), 0., 1.) * .95, foot = smoothstep(.55, 1., ax.r + (n3.r - .5) * .35); float lit = clamp(ax.b * 1.25 + (n3.r - .5) * .7 * step(.02, ax.b), 0., 1.);
    float wd = s0.r + wear * .8 * (s1.b + s0.b) + foot * .5 + smoothstep(-.35, .0, A) * .5, wg = s0.g, wf = s0.b * (1. - wear), wl = s0.a, wsn = s1.r, wgr = s1.b * (1. - wear * .7) * (1. - foot * .4); float bed = smoothstep(-.02, -.22, vWfx.y); wd += bed * .4; wg += bed * .8; wgr *= 1. - bed; wf *= 1. - bed;
    wf = max(wf, lit * .72 * (1. - wl)); wgr *= 1. - lit * .35; float tot = max(wd + wg + wf + wl + wsn + wgr, .001);
    if (wd + wgr + wf + wl + wsn + wg < .05) { wd = 1.; tot = 1.; } float k = soft / max(tot, .6);
    if (wgr * k > .03) tGrass(wgr * k, p, wear); if (wd * k > .03) tDirt(wd * k, p, bed); if (wl * k > .03) tField(wl * k, p, ci);
    vec4 a, b; if (wg * k > .03) { tTile(${L.gravel}, p, a, b); vec3 c = mix(${C(0x4f4a42)}, ${C(0x8f897d)}, a.x); c = mix(c, c * vec3(1.12, .98, .84), a.y); c *= mix(.8, 1.1, n2.r) * mix(1., .55, bed); c = mix(c, ${C(0x5b4e3a)}, smoothstep(.5, .66, n3.r) * .35); tMix(wg * k, c, tN(b), .85, a.z, a.w * 1.05, .62, -.12); }
    if (wf * k > .03) { tTile(${L.litter}, p, a, b); vec3 c = mix(${C(0x2f271c)}, ${C(0x6e5234)}, a.x); vec3 lf = mix(${C(0x6b4526)}, ${C(0x9a7a3c)}, smoothstep(.35, .9, a.y + (n3.b - .4) * .5)); c = mix(c, lf * mix(.7, 1.1, a.x), smoothstep(.1, .3, a.y) * mix(.45, .9, lit)); c = mix(c, ${C(0x3f4727)}, smoothstep(.57, .68, n3.r * .6 + n2.b * .3) * .5 * s0.b); c *= mix(.78, 1.12, n1.r); tMix(wf * k, c, tN(b), b.z, a.z, a.w + .05, .45, .02); }
    if (wsn * k > .03) { tTile(${L.sand}, p, a, b); vec3 c = mix(${C(0x857353)}, ${C(0xa99673)}, a.x) * mix(.88, 1.08, n2.r); tMix(wsn * k, c, tN(b) * .8, .94, a.z, a.w, .3, .0); }
  }
  vec2 gd = vec2(0.); if (ws > .01 && sd.x > -.6) { vec2 u1 = vec2(.5 / uN, 0.); gd = vec2(texture(uMap, vec3(uv + u1.xy, 0.)).r - texture(uMap, vec3(uv - u1.xy, 0.)).r, texture(uMap, vec3(uv + u1.yx, 0.)).r - texture(uMap, vec3(uv - u1.yx, 0.)).r); gd /= max(length(gd), 1e-4); }
  if (wa > .01) tAsphalt(wa, p, ci, -sd.y, max(-hard2, .0) + max(sd.x, 0.) + (nearH > .5 ? 9. : 0.));
  if (ws > .01) tSidewalk(ws, p, -sd.x, gd);
  if (wc > .01) tConcrete(wc, p); if (wk > .01) tCobble(wk, p);
  // bordürün yola düşen kısa gölgesi: güneş yönünde 12 cm yükseklik
  if (sd.x > -.05 && sd.y > -.6) { vec2 o = uSunDir.xz / max(uSunDir.y, .25) * .13; float o1 = (texture(uMap, vec3((p + o) / uN, 0.)).g - .498) * 4.; gSh = smoothstep(-.01, .04, o1) * wa * (1. - uNight); }
  // ekili karo: koyu, kabartılmış, nemli yatak
  if (T.b > .1) { vec2 f = fract(p) - .5; float d = .47 - max(abs(f.x), abs(f.y)) - .06 * smoothstep(.3, .5, min(abs(f.x), abs(f.y))) + (n4.g - .5) * .09, in_ = smoothstep(-.01, .03, d); float ph = f.y * 18.85, co = cos(ph), m = (T.b - .15) / .85; vec4 a, b; tTile(${L.soil}, p * 1.3, a, b); vec3 c = mix(${C(0x3a2d20)}, ${C(0x5b4833)}, a.x) * (.8 + .25 * co) * mix(1.08, .62, m); float iw = 1. / gW, k = in_;
    gC = mix(gC * iw, c, k); gD = mix(gD * iw, tN(b) * 1.1 + vec2(0., sin(ph) * .8), k); gR = mix(gR * iw, mix(.95, .6, m), k); gK = mix(gK * iw, a.z * mix(.6, 1.05, .5 + .5 * co), k); gH = mix(gH * iw, .5 + .2 * co, k); gAb = mix(gAb * iw, .8, k); gHold = mix(gHold * iw, 0., k); gW = 1.; }
  // duvar dibi rutubeti, prop oturma gölgesi, kapı önü çamuru
  gShade = 1. - .45 * smoothstep(.72, 1., ax.r) - .52 * s1b.a; gDark = smoothstep(.35, 1., ax.r + (n3.r - .5) * .5) * .22;
}`;
