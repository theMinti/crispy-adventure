// Taktik işaret gölgelendiricileri: araziyi izleyen şerit (ribbon), zemine yapışan SDF yaması (patch), ekran boyutlu pano (board).
// Kaynaklar (ayrıntı: docs/credits/overlay.md):
//  - kSeg(): lygia 1.4.1 sdf/lineSDF.glsl uyarlaması. Katkıcı: Inigo Quilez; paket: Patricio Gonzalez Vivo, Prosperity 3.0.0 (ticari olmayan).
//  - pxw(): glsl-aastep'teki türev ifadesi, Matt DesLauriers, MIT. Eşik css pikseline çevrildi.
//  Kalan şekiller, çizgi/hale/kalem dokusu, dizilim ve arazi izleme bu proje için yazıldı.

/** Şerit biçemleri */
export enum Rib { Solid = 0, Dash = 1, Ticks = 2, Hatch = 3, Trench = 4, Fade = 5, Tunnel = 6, Front = 7 }
/** Yama şekilleri */
export enum Sh {
  Unit = 1, Vehicle = 2, Move = 3, Attack = 4, Garrison = 5, Build = 6, Tunnel = 7, Rally = 8, Fpv = 9, Area = 10,
  Grid = 11, Arrow = 12, Mark = 13, Mine = 14, Lock = 15, Bleed = 16, Corridor = 17, Clock = 18,
}
/** Pano türleri */
export enum Bd { Bar = 0, Dot = 1, Icon = 2, Glyph = 3 }

const GROUND_VERT = /* glsl */`
uniform sampler2D uHgt; uniform vec4 uHgtInfo; // x: harita boyu (m), y: örnek/m, z: 1/doku eni, w: 0 yüzey, 1 tünel tabanı
uniform vec4 uVp;                                // xy: görüş alanı (piksel), z: css piksel → aygıt pikseli
float kHgt(vec2 p){ vec2 h = textureLod(uHgt, (clamp(p, 0., uHgtInfo.x) * uHgtInfo.y + .5) * uHgtInfo.z, 0.).rg; return mix(h.r, h.g, uHgtInfo.w); }
float kMpp(vec3 w){ return -(viewMatrix * vec4(w, 1.)).z * 2. / (projectionMatrix[1][1] * uVp.y) * uVp.z; } // css pikseli başına metre
// derinliği kameraya doğru 'bias' metre çek (polygonOffset'in metre cinsinden, açıdan bağımsız hali)
vec4 kProj(vec3 w, float bias){
  vec4 v = viewMatrix * vec4(w, 1.), c = projectionMatrix * v; v.xyz *= 1. - bias / max(length(v.xyz), 1.);
  vec4 b = projectionMatrix * v; c.z = b.z / b.w * c.w; return c;
}`;

const INK = /* glsl */`
uniform float uT, uPass, uGain; uniform vec4 uVp; uniform sampler2D uNoise;
float core = 0., halo = 0., wash = 0.;
float pxw(float d){ return max(length(vec2(dFdx(d), dFdy(d))), 1e-5) * uVp.z; }
void inkPx(float q, float px, float m){ // q: çizgiye uzaklık, css pikseli
  core = max(core, m * (1. - smoothstep(px * .5 - .5, px * .5 + .6, q)));
  halo = max(halo, m * (1. - smoothstep(px * .5 + .2, px * .5 + 2.4, q)));
}
void ink(float d, float px, float m){ inkPx(abs(d) / pxw(d), px, m); }
void blot(float d, float m){ float q = d / pxw(d); core = max(core, m * (1. - smoothstep(-.5, .6, q))); halo = max(halo, m * (1. - smoothstep(.2, 2.4, q))); }
float kSeg(vec2 p, vec2 a, vec2 b){ vec2 ba = b - a, pa = p - a; return length(pa - clamp(dot(pa, ba) / dot(ba, ba), 0., 1.) * ba); }
float dashM(float s, float duty, float aa){ float f = abs(fract(s) - .5) * 2.; return 1. - smoothstep(duty - aa, duty + aa, f); }
void put(vec3 c, float a, vec2 w){
  float g = texture2D(uNoise, w * .13).g, pencil = mix(.7, 1., smoothstep(.28, .6, g)); // kurşun kalem dokusu
  wash *= step(.5, uPass); // arkada kalan geçişte dolgu yok: gövdeleri boyamasın
  float k = core * pencil, al = max(max(k, wash * mix(.75, 1.1, g)), halo * .42 * (1. - .4 * core));
  if (al * a < .004) discard;
  vec3 ink3 = vec3(.012, .013, .015);
  gl_FragColor = vec4(mix(ink3, c, clamp(max(k, wash * 1.2) / max(al, 1e-4), 0., 1.)) * uGain, clamp(al * a * uPass, 0., 1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- şerit
export const RIBBON_VERT = /* glsl */`
attribute vec4 iP, iQ, iC, iD, iN;
// iQ: x 0 doğru / 1 yay, y biçem, z genişlik (>0 css piksel, <0 metre), w derinlik payı (m)
// iD: x dönem (m), y doluluk, z başlangıç mesafesi (m), w hız ya da ek değer ; iN: doğru → iki uç gönye normali, yay → x süpürme açısı
varying float vS, vA; varying vec2 vWp; flat varying vec4 fQ, fC, fD; flat varying float fH;
${GROUND_VERT}
void main(){
  float t = position.x, v = position.y; vec2 c, n; float len;
  if (iQ.x < .5) { c = mix(iP.xy, iP.zw, t); n = mix(iN.xy, iN.zw, t); len = distance(iP.xy, iP.zw); }
  else { float a = iP.w + iN.x * t; n = vec2(cos(a), sin(a)); c = iP.xy + n * iP.z; len = abs(iN.x) * iP.z; }
  float mpp = kMpp(vec3(c.x, kHgt(c), c.y));
  float h = iQ.z > 0. ? (iQ.z * .5 + 3.2) * mpp * 1.4 : -iQ.z * .5 + 2.6 * mpp;
  vec2 w = c + n * v * h; vS = iD.z + len * t; vA = v * h; vWp = w; fQ = iQ; fC = iC; fD = iD; fH = -iQ.z * .5;
  gl_Position = kProj(vec3(w.x, kHgt(w) + .04, w.y), iQ.w);
}`;
export const RIBBON_FRAG = /* glsl */`
varying float vS, vA; varying vec2 vWp; flat varying vec4 fQ, fC, fD; flat varying float fH;
${INK}
void dashes(float s, float across, float per, float duty, float px, float m){
  float ws = pxw(s), al = (abs(mod(s, per) - .5 * per) - .5 * duty * per) / ws + px * .5;
  inkPx(length(vec2(max(al, 0.), across / pxw(across))), px, m);
}
void main(){
  int st = int(fQ.y + .5); float s = vS, a = vA, per = fD.x, H = fH; vec3 col = fC.rgb;
  if (st == 0) ink(a, fQ.z, 1.);
  else if (st == 1) dashes(s - uT * fD.w, a, per, fD.y, fQ.z, 1.);
  else if (st == 2) { // iletki: dış kenarda ince çizgi, içe doğru çentikler; her fD.w'ncisi uzun
    ink(a - H, 1.5, 1.);
    float k = floor(s / per + .5), big = step(abs(mod(k + .5, fD.w) - .5), .1), d = s - k * per, dep = (H - a) / (2. * H);
    float ws = pxw(s); inkPx(abs(d) / ws, big > .5 ? 1.5 : 1.1, step(0., H - a) * (1. - smoothstep(big > .5 ? .92 : .42, big > .5 ? 1. : .5, dep)) * .85);
    halo *= .8; wash = .1 * fD.y * smoothstep(1., 0., dep) * step(0., dep);
  }
  else if (st == 3) { // yasak bölge: kenar çizgisi + içe sönen tarama
    ink(a - H, 1.9, 1.); float dep = clamp((H - a) / (2. * H), 0., 1.), q = s + a * 1.1;
    float hq = (abs(mod(q, per) - .5 * per)) / pxw(q); inkPx(hq, 1.4, (1. - dep * dep) * step(a, H) * .85); halo *= .6; wash = .1 * (1. - dep) * step(a, H);
  }
  else if (st == 4) { // siper şeridi: iki kenar, metre çentikleri, 5 m'de tam çizgi
    float e = abs(a) - H; ink(e, 1.8, 1.); float in1 = step(abs(a), H);
    float k = floor(s + .5), big = step(abs(mod(k + .5, 5.) - .5), .1); float d = abs(s - k) / pxw(s);
    inkPx(d, big > .5 ? 1.6 : 1., in1 * (big > .5 ? .95 : smoothstep(H * .62, H * .68, abs(a)) * .8));
    float q = s + a; wash = in1 * (.13 + .1 * step(.5, fract(q * .9)) * fD.y); halo *= .75;
  }
  else if (st == 5) { float dep = clamp((H - a) / (2. * H), 0., 1.); wash = (1. - dep) * (1. - dep) * step(abs(a), H); }
  else if (st == 6) { // tünel hattı: kesik iki kenar, içte akan şevronlar
    dashes(s, abs(a) - H, 1.2, .55, 1.8, 1.); float q = s - uT * 1.6 + abs(a) * .9; float d = abs(mod(q, 2.4) - 1.2) / pxw(q);
    inkPx(d, 1.5, .8 * (1. - smoothstep(H * .45, H * .55, abs(a)))); wash = .12 * step(abs(a), H); halo *= .75;
  }
  else { // cephe: kalın kesik + düşmana bakan dişler (a > 0 tarafı)
    float k = mod(s, per) - .5 * per, L = per * fD.y * .5; float ws = pxw(s), wa = pxw(a);
    float al = max(abs(k) - L, 0.) / ws; inkPx(length(vec2(al, (a + H * .3) / wa)), 3.4, 1.);
    vec2 t = vec2(abs(k), a + H * .3); float tri = max(t.x * .80 + t.y * .6 - H * .55, -t.y); blot(tri, step(abs(k), per * .25) * .95);
  }
  put(col, fC.a, vWp);
}`;

// ---------------------------------------------------------------- yama
export const PATCH_VERT = /* glsl */`
attribute vec4 iP, iT, iS, iC, iD; // iP: merkez xz, cos, sin ; iT: karo merkezi + yarı boy (yerel m) ; iS: şekil, p0..p2 ; iD: p3..p6
varying vec2 vL, vWp; flat varying vec4 fS, fC, fD; flat varying float fM;
${GROUND_VERT}
void main(){
  vec2 l = iT.xy + position.xy * iT.zw; vec2 w = iP.xy + vec2(l.x * iP.z - l.y * iP.w, l.x * iP.w + l.y * iP.z);
  vL = l; vWp = w; fS = iS; fC = iC; fD = iD; fM = kMpp(vec3(iP.x, kHgt(iP.xy), iP.y));
  gl_Position = kProj(vec3(w.x, kHgt(w) + .04, w.y), iS.x > 9.5 ? .35 : .16);
}`;
export const PATCH_FRAG = /* glsl */`
varying vec2 vL, vWp; flat varying vec4 fS, fC, fD; flat varying float fM;
${INK}
#define TAU 6.2831853
vec2 fold4(vec2 p){ p = abs(p.x) > abs(p.y) ? vec2(p.x, p.y) : vec2(p.y, -p.x); return p.x < 0. ? -p : p; }
float box(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void chev(vec2 p, float tip, float arm, float px, float m){ ink(kSeg(vec2(p.x, abs(p.y)), vec2(tip, 0.), vec2(tip + arm, abs(arm))), px, m); }
void main(){
  vec2 p = vL; float r = length(p), A = fC.a; int sh = int(fS.x + .5); float p0 = fS.y, p1 = fS.z, p2 = fS.w; vec3 col = fC.rgb;
  float mpp = fM;
  if (sh == 1) { // asker halkası. p1: 0 seçili, 1 üzerinde, 2 düşman
    float ang = atan(p.y, p.x) / TAU;
    if (p1 < .5) { ink(r - p0, 1.7, 1.); wash = .2 * smoothstep(p0, p0 * .2, r) + .1 * step(r, p0); vec2 q = p - vec2(p0 + 2.4 * mpp, 0.); blot(max(q.x * .75 + abs(q.y) * .66 - 2.6 * mpp, -q.x - 1. * mpp), 1.); }
    else { float n = p1 > 1.5 ? 4. : 8.; ink(r - p0, 1.7, dashM(ang * n + uT * .12 * (p1 > 1.5 ? 0. : 1.), p1 > 1.5 ? .72 : .58, mpp * n / (TAU * p0)));
      if (p1 > 1.5) { vec2 q = fold4(p); ink(kSeg(q, vec2(p0 * 1.02, 0.), vec2(p0 * 1.02 + 5. * mpp, 0.)), 1.8, 1.); wash = .12 * step(r, p0); } }
  }
  else if (sh == 2) { // araç/yapı köşebendi. p0,p1 yarı boy ; p2: 0 seçili 1 üzerinde 2 düşman ; fD.x ön ok
    vec2 h = vec2(p0, p1); float d = box(p, h, .28), cd = max(h.x - abs(p.x), h.y - abs(p.y)), L = min(min(h.x, h.y) * .62, 2.2);
    float m = 1. - smoothstep(L - mpp, L + mpp, cd); if (p2 > .5 && p2 < 1.5) m *= dashM(cd / (L * .5), .62, mpp / L * 2.);
    ink(d, p2 < .5 ? 2. : 1.7, m); if (p2 < .5) ink(d, 1., .28); wash = (p2 < .5 ? .075 : .04) * step(d, 0.);
    if (fD.x > .5) chev(p, h.x + .75, -.42, 1.8, 1.);
  }
  else if (sh == 3) { // hareket: içe kapanan şevronlar. p0 yaş 0..1, p1 boy
    float e = 1. - pow(1. - p0, 3.), R = mix(p1, p1 * .3, e); vec2 q = fold4(vec2(p.x + p.y, p.y - p.x) * .7071);
    chev(q, R, p1 * .3, 2., 1.); chev(q, R + p1 * .22, p1 * .3, 1.4, .55 * (1. - e)); blot(r - 1.7 * mpp, 1.);
    ink(r - p1 * mix(.2, .95, e), 1.1, .5 * (1. - p0));
  }
  else if (sh == 4) { // saldırı: köşeli nişan
    float R = p1 * mix(1.1, .68, 1. - pow(1. - min(p0 * 2.5, 1.), 3.)); float d = box(p, vec2(R), .02), cd = max(R - abs(p.x), R - abs(p.y));
    ink(d, 2.2, 1. - smoothstep(R * .5 - mpp, R * .5 + mpp, cd)); vec2 q = fold4(p); ink(kSeg(q, vec2(R * .34, 0.), vec2(R * .8, 0.)), 1.7, 1.); blot(r - 1.7 * mpp, 1.);
  }
  else if (sh == 5) { // garnizon: çatı + içeri ok
    float R = p1 * .8, y = -p.y; vec2 q = vec2(abs(p.x), y); ink(min(kSeg(q, vec2(0., R), vec2(R, R * .25)), min(kSeg(q, vec2(R * .74, R * .3), vec2(R * .74, -R * .8)), kSeg(q, vec2(R * .74, -R * .8), vec2(R * .34, -R * .8)))), 2., 1.);
    float o = -R * .55 * (1. - fract(uT * .9)); float d = min(kSeg(q, vec2(0., -R * .75 + o * .3), vec2(0., R * .2 + o * .3)), kSeg(q, vec2(0., R * .2 + o * .3), vec2(R * .26, -R * .1 + o * .3))); ink(d, 1.9, 1.);
  }
  else if (sh == 6) { // inşa: kesik kare + artı
    float R = p1 * .72, d = box(p, vec2(R), .1); vec2 q = abs(p); float s = (q.x > q.y ? p.y : p.x) / (R * .5); ink(d, 1.9, dashM(s + .5, .6, mpp / R * 2.));
    float k = R * .42; ink(min(kSeg(p, vec2(-k, 0.), vec2(k, 0.)), kSeg(p, vec2(0., -k), vec2(0., k))), 2., 1.);
  }
  else if (sh == 7) { // tünel: kemer + aşağı şevronlar
    float R = p1 * .72, y = -p.y; vec2 q = vec2(abs(p.x), y); float d = y > 0. ? abs(length(q) - R) : kSeg(q, vec2(R, 0.), vec2(R, -R * .8)); ink(d, 2.1, 1.); ink(kSeg(q, vec2(0., -R * .8), vec2(R * 1.25, -R * .8)), 1.6, 1.);
    float o = fract(uT * .9) * R * .4; for (int i = 0; i < 2; i++) { float yy = R * .5 - float(i) * R * .4 - o; ink(kSeg(q, vec2(0., yy - R * .22), vec2(R * .34, yy)), 1.8, smoothstep(-R * .75, -R * .4, yy) * smoothstep(R * .5, R * .3, yy)); }
  }
  else if (sh == 8) { // toplanma: flama
    float R = p1; vec2 q = vec2(p.x, -p.y); ink(kSeg(q, vec2(0.), vec2(0., R * 1.25)), 2., 1.); float w = sin(uT * 4. - q.x / R * 5.) * .05 * R * q.x / R;
    vec2 f = q - vec2(0., R * .95 + w); blot(max(max(-f.x, f.x * .42 + abs(f.y) - R * .32), 0.) - .0, step(0., f.x) * .95); ink(r - R * .42, 1.5, dashM(atan(p.y, p.x) / TAU * 6., .62, .06)); 
  }
  else if (sh == 9) { // fpv: dört pervane + dönen halka
    float R = p1 * .5; vec2 q = abs(p); ink(kSeg(q, vec2(0.), vec2(R * .62)), 2., 1.); ink(length(q - vec2(R * .74)) - R * .3, 1.7, 1.); blot(r - R * .2, 1.);
    ink(r - p1 * mix(1.05, .95, sin(uT * 3.) * .5 + .5), 1.5, dashM(atan(p.y, p.x) / TAU * 4. + uT * .35, .5, .03));
  }
  else if (sh == 10) { // alan dolgusu. p0 yarıçap, p1 tarama aralığı, p2 tür (0 tarama, 1 nokta, 2 çift tarama)
    if (r > p0) discard; float e = smoothstep(.1, 1., r / p0), q = dot(vWp, vec2(.94, .342)), q2 = dot(vWp, vec2(-.342, .94)); wash = mix(.03, .12, e * e);
    if (p2 > .5 && p2 < 1.5) { vec2 g = (fract(vWp / p1) - .5) * p1; blot(length(g) - 1.3 * mpp, .7 * e); }
    else { inkPx(abs(mod(q, p1) - .5 * p1) / pxw(q), 1.1, .5 * e); if (p2 > 1.5) inkPx(abs(mod(q2, p1) - .5 * p1) / pxw(q2), 1.1, .5 * e); }
    halo *= .45;
  }
  else if (sh == 11) { // ayak izi ızgarası. p0,p1 yarı boy, p2 geçerli mi, fD.x pay
    vec2 h = vec2(p0, p1); float d = box(p, h, .04), fade = 1. - smoothstep(0., fD.x, max(d, 0.)); vec2 g = abs(fract(p - h) - .5); g = (.5 - g);
    inkPx(min(g.x / pxw(p.x), g.y / pxw(p.y)), 1., .42 * fade * fade); halo *= .5; ink(d, 2., 1.); wash = .1 * step(d, 0.);
    wash *= .6; if (p2 < .5) { float q = p.x + p.y; inkPx(abs(mod(q, .7) - .35) / pxw(q), 1.4, .8 * step(d, 0.)); }
  }
  else if (sh == 12) { // yön oku. p0 boy, p1 başlangıç, p2 baş boyu
    float w = kSeg(p, vec2(p1, 0.), vec2(p0, 0.)); ink(w, 2., dashM((p.x - uT * 2.2) / 1.3, .6, mpp / 1.3)); vec2 q = vec2(p.x, abs(p.y)); ink(kSeg(q, vec2(p0, 0.), vec2(p0 - p2, p2 * .62)), 2.4, 1.);
  }
  else if (sh == 13) { // nokta işaretleri. p0 yarıçap, p1: 0 çarpı 1 dolu 2 boş 3 artı
    if (p1 < .5) { vec2 q = abs(p); ink(kSeg(q, vec2(0.), vec2(p0 * .7)), 1.9, 1.); }
    else if (p1 < 1.5) blot(r - p0, 1.); else if (p1 < 2.5) ink(r - p0, 1.6, 1.); else ink(kSeg(fold4(p), vec2(0.), vec2(p0, 0.)), 1.8, 1.);
  }
  else if (sh == 14) { // mayın/eyp üçgeni. p0 boy, p1 tür (0 mayın, 1 eyp)
    vec2 q = vec2(abs(p.x), -p.y); float d = max(q.x * .866 + q.y * .5, -q.y) - p0 * .5; ink(d, 1.8, 1.); wash = .26 * step(d, 0.);
    if (p1 < .5) blot(length(q - vec2(0., -.02 * p0)) - p0 * .13, 1.); else { ink(kSeg(q, vec2(0., p0 * .42), vec2(0., p0 * .02)), 2., 1.); blot(length(q - vec2(0., -p0 * .26)) - 1.1 * mpp, 1.); }
  }
  else if (sh == 15) { // kilitli bölge: soluk çapraz + ortada asma kilit boşluğu
    vec2 q = abs(p); float k = p0 * .7071; ink(kSeg(q, vec2(1.5), vec2(k)), 1.5, dashM(q.x / 1.6, .7, .04));
    float b = box(p - vec2(0., .28), vec2(.62, .46), .1); blot(b, 1.); vec2 u = vec2(p.x, -p.y - .16); ink(u.y > 0. ? abs(length(u) - .4) : 9., 2.2, 1.);
  }
  else if (sh == 16) { // kanama halkası. p1 kalan 0..1
    float a = fract(atan(p.x, -p.y) / TAU + 1.), k = .5 + .5 * sin(uT * 6.); ink(r - p0, 1.1, .4); ink(r - p0, 3., step(a, p1)); float R2 = p0 * (1. + .55 * fract(uT * .9)); ink(r - R2, 1.3, .6 * (1. - fract(uT * .9))); wash = (.1 + .12 * k) * step(r, p0);
  }
  else if (sh == 17) { // koridor: p0 yarı boy, p1 yarı en, akan şevron
    vec2 h = vec2(p0, p1); float d = box(p, h, .3); float s = abs(p.y) > p1 - .8 ? p.x : p.y; ink(d, 1.9, dashM(s / 2.2, .66, mpp / 2.2)); float q = p.x + abs(p.y) * .7 - uT * p2;
    float m = step(d, -.4) * smoothstep(p1 * .72, p1 * .5, abs(p.y)); inkPx(abs(mod(q, 6.) - 3.) / pxw(q), 1.7, .75 * m); wash = .1 * step(d, 0.) * mix(.6, 1.4, smoothstep(-p0, p0, p.x)); halo *= .7;
  }
  else if (sh == 18) { // geri sayım dilimi. p1 kalan 0..1
    if (r > p0) discard; float a = fract(atan(p.x, -p.y) / TAU + 1.); wash = step(a, p1) * mix(.03, .13, r / p0); ink(kSeg(p, vec2(0.), vec2(sin(p1 * TAU), -cos(p1 * TAU)) * p0), 1.6, .8);
  }
  put(col, A, vWp);
}`;

// ---------------------------------------------------------------- pano (can çubuğu, simge, rakam)
export const BOARD_VERT = /* glsl */`
attribute vec4 iP, iA, iC, iB; uniform vec4 uVp;
// iP: dünya xyz, css piksel düşey pay ; iA: tür, a, b, c ; iB: d, e, f, g
varying vec2 vPx; flat varying vec4 fA, fC, fB;
void main(){
  int k = int(iA.x + .5); vec2 h, o = vec2(0.);
  if (k == 0) { h = vec2(iB.z * .5 + 13., 19.); o = vec2(0., 10.); } else if (k == 1) h = vec2(iA.y + 3.); else if (k == 2) h = vec2(iA.z * .5 + 5.); else { h = vec2(iA.z * .5 + 1.); o.x = iA.w; }
  vPx = position.xy * h + (k == 0 ? o : vec2(0.)); fA = iA; fC = iC; fB = iB;
  vec4 c = projectionMatrix * (viewMatrix * vec4(iP.xyz, 1.)); if (c.w < .1) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 s = floor((c.xy / c.w * .5 + .5) * uVp.xy) + (position.xy * h + o + vec2(0., iP.w)) * uVp.z;
  gl_Position = vec4(s / uVp.xy * 2. - 1., 0., 1.);
}`;
export const BOARD_FRAG = /* glsl */`
varying vec2 vPx; flat varying vec4 fA, fC, fB; uniform sampler2D uAtlas; uniform float uT, uGain; uniform vec4 uVp; 
const vec3 INKC = vec3(.012, .013, .015), PAPER = vec3(.80, .76, .66), WARN = vec3(.95, .42, .06), RED = vec3(.92, .10, .05), OKC = vec3(.34, .66, .22);
vec4 o = vec4(0.);
void over(vec3 c, float a){ o.rgb = mix(o.rgb, c, a / max(a + o.a * (1. - a), 1e-4)); o.a = a + o.a * (1. - a); }
float bx(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float cv(float d){ return clamp(.5 - d * uVp.z, 0., 1.); }
float glyph(float i, vec2 u){ if (max(abs(u.x), abs(u.y)) > .5) return 0.; vec2 c = vec2(mod(i, 8.), floor(i / 8.)); return texture2D(uAtlas, (c + vec2(u.x + .5, .5 - u.y)) / vec2(8., 4.)).r; }
vec3 tone(float t){ return t < .5 ? PAPER : t < 1.5 ? WARN : t < 2.5 ? RED : OKC; }
void icon(vec2 p, float i, float sz, float t, float bg){ float d = length(p) - sz * .5 - 2.; if (bg > .5) { over(INKC, cv(d) * .72); over(tone(t), cv(abs(d + .7) - .55) * .85); } over(tone(t), glyph(i, p / sz)); }
void main(){
  int k = int(fA.x + .5); vec2 p = vPx;
  if (k == 0) {
    float W = fB.z * .5, hp = clamp(fA.y, 0., 1.), H = W > 15. ? 2.2 : 1.7; vec3 c = fC.rgb;
    over(INKC, cv(bx(p, vec2(W + 1.2, H + 1.2), 1.)) * .74);
    float x = (p.x + W) / (2. * W); if (hp < .34) c = mix(RED, WARN, .5 + .5 * sin(uT * 7.));
    float inb = cv(bx(p, vec2(W, H), .3)); over(vec3(.10, .10, .095), inb * .8); over(c * (.86 + .22 * smoothstep(-H, H, p.y)), inb * clamp((hp - x) * 2. * W * uVp.z + .5, 0., 1.));
    float seg = abs(fract(x * 4. + .5) - .5) / 4. * 2. * W; over(INKC, inb * clamp(1. - seg * 1.6, 0., 1.) * .6);
    if (fA.z >= 0.) { vec2 q = p - vec2(0., -H - 2.6); float b = cv(bx(q, vec2(W, .75), .2)); over(INKC, cv(bx(q, vec2(W + 1., 1.7), .6)) * .6); over(fA.z < .2 ? WARN : PAPER, b * clamp((fA.z - x) * 2. * W + .5, 0., 1.)); }
    if (fA.w > .04) { vec2 q = p - vec2(0., H + 2.6); over(INKC, cv(bx(q, vec2(W * fA.w + 1., 1.7), .6)) * .6); over(mix(WARN, RED, smoothstep(.5, .95, fA.w)), cv(bx(q, vec2(W * fA.w, .8), .2))); }
    for (int i = 0; i < 3; i++) if (float(i) < fB.x - .5) { vec2 q = vec2(abs(p.x + W + 6.5), p.y + 2.6 - float(i) * 3.1); float d = abs(q.y + q.x * .75 - 1.4) * .8; float m = step(q.x, 4.); over(INKC, m * clamp(2. - d, 0., 1.) * .55); over(PAPER, m * clamp(1.35 - d, 0., 1.)); }
    if (fB.y >= 0.) icon(p - vec2(0., 15.5), fB.y, 14., fB.w, 1.);
  } else if (k == 1) { // garnizon mevzisi: b dolu mu, c çatı mı
    float d = fA.w > .5 ? (abs(p.x) + abs(p.y)) * .75 - fA.y : length(p) - fA.y; over(INKC, cv(d - 1.6) * .6); if (fA.z > .5) over(fC.rgb, cv(d)); else over(fC.rgb, cv(abs(d + .7) - .6));
  } else if (k == 2) { float s = fB.x > .5 ? 1. + .12 * sin(uT * 6.) : 1.; icon(p / s, fA.y, fA.z, fB.y, fA.w); }
  else { float g = glyph(fA.y, p / fA.z); float g2 = 0.; for (int i = 0; i < 4; i++) { vec2 e = i == 0 ? vec2(1.3, 0.) : i == 1 ? vec2(-1.3, 0.) : i == 2 ? vec2(0., 1.3) : vec2(0., -1.3); g2 = max(g2, glyph(fA.y, (p + e) / fA.z)); } over(INKC, g2 * .7); over(fC.rgb, g); }
  o.a *= fC.a; if (o.a < .004) discard; gl_FragColor = vec4(o.rgb * uGain, o.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- hayalet yapı
export const GHOST_VERT = /* glsl */`
varying vec3 vN, vV, vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
export const GHOST_FRAG = /* glsl */`
varying vec3 vN, vV, vP; uniform vec3 uCol; uniform float uT, uAlpha, uGain;
void main(){
  // gövde koyu ve saydam, yüzeyler ışığa göre belirgin ayrılır, kenarda parlak rim: post kontrastında leke olmasın
  vec3 n = normalize(vN); float f = pow(1. - abs(dot(n, normalize(vV))), 1.6), l = clamp(dot(n, normalize(vec3(-.7, .62, -.25))), 0., 1.) + .22 * max(n.y, 0.);
  float q = vP.y * 7., s = smoothstep(.2, .8, abs(fract(q) - .5) * 2.); s = mix(s, .5, smoothstep(.2, .6, fwidth(q))); float sweep = exp(-pow((fract(vP.y * .22 - uT * .4) - .5) * 9., 2.));
  vec3 c = mix(vec3(dot(uCol, vec3(.3, .5, .2))), uCol, .8);
  gl_FragColor = vec4(c * (.10 + .62 * l * l + .5 * f + .3 * sweep) * uGain, uAlpha * (.40 + .16 * s + .3 * f + .14 * sweep));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
