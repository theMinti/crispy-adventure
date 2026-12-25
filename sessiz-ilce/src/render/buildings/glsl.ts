// Binaların GLSL parçaları: kesit (tepe noktasında kırpma), prosedürel yüzeyler, sahte iç mekân.

/** Kesit: her binanın kaybolma değeri uFadeT dokusunda (x = bina id). Duvar, arkasında kalan (kameradan uzak) karo açık binadaysa alçalır. */
export const CUT_VERT = /* glsl */`
uniform sampler2D uFadeT; uniform vec4 uCut; uniform vec3 uPlayer;
float bFade(float id){ return id < .5 ? 0. : texelFetch(uFadeT, ivec2(int(id + .5), 0), 0).r; }
/* ids: (-yan, +yan) bina; axis 0: duvar x boyunca (normal z), 1: z boyunca (normal x). x: alçalma 0..1, y: bina açıklığı 0..1 */
vec2 bCut(vec2 ids, float axis, vec2 pxz){
  float c = axis < .5 ? uCut.y : uCut.x, fn = bFade(ids.x), fp = bFade(ids.y), f = mix(fp, fn, smoothstep(-.12, .12, c));
  if (abs(ids.x - ids.y) < .5) { float d = axis < .5 ? pxz.y - uPlayer.z : pxz.x - uPlayer.x; f *= smoothstep(-.3, .4, c > 0. ? d : -d); }
  return vec2(f, max(fn, fp));
}
float bCutY(float f){ return mix(4.6, 1., f); }`;

export const SHELL_VERT_PARS = /* glsl */`
attribute vec4 aC, aS, aCol, aCol2; attribute vec2 aU;
flat varying vec3 vS; varying vec4 vF; varying vec2 vPu; varying vec3 vC1, vC2; varying vec3 vMv;
${CUT_VERT}`;
/** vF: x üst kabuk kaybolması, y kesit kapağı, z bina açıklığı, w güneşte sallanma payı */
export const SHELL_VERT = /* glsl */`
vS = vec3(aS.x, aS.y, aS.z / 255.); vPu = aU; vC1 = pow(aCol.rgb, vec3(2.2)); vC2 = pow(aCol2.rgb, vec3(2.2)); vF = vec4(0.); vMv = vec3(0.);
if (aC.z < .5) { vec2 ct = bCut(aC.xy, aC.w, position.xz); float cy = bCutY(ct.x), by = aS.w / 40.; vF.z = ct.y;
  vF.y = step(.5, normal.y) * step(min(2.3, cy - .001), position.y) * smoothstep(0., .15, ct.y);
  #ifndef B_DEPTH
  if (by >= cy) transformed = vec3(0., -60., 0.); else transformed.y = min(transformed.y, cy);
  #endif
} else if (aC.z < 1.5) { float fd = bFade(aC.x); vF.x = fd; vF.z = fd;
  #ifndef B_DEPTH
  if (fd > .995) transformed = vec3(0., -60., 0.);
  #endif
}
if (aS.x > 34.5 && aS.x < 35.5) { float sw = aU.x > .9 ? .015 : aU.y * .09; float ph = uTime * (1.7 + aS.y * .004) + dot(position.xz, vec2(1.7, 1.3)) + aS.y; transformed.xz += uWind.xy * uWind.z * sw * (sin(ph) + .6 * sin(ph * 2.3 + 1.)) ; }`;

export const SURF_FRAG_PARS = /* glsl */`
uniform sampler2D uSign; uniform float uPower;
flat varying vec3 vS; varying vec4 vF; varying vec2 vPu; varying vec3 vC1, vC2;
vec3 bCol; float bRough, bMetal, bEmis, bH; vec3 bAdd;
/* Hash without Sine — David Hoskins 2014, MIT (https://www.shadertoy.com/view/4djSRW); lygia generative/random.glsl üzerinden */
float bh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
/* lygia space/brickTile.glsl + sqTile.glsl — (c) 2021 Patricio Gonzalez Vivo, Prosperity 3.0.0 (ticari olmayan). Uyarlama: kaydırma sıra başına rastgelelik alır. xy: tuğla içi, zw: tuğla kimliği */
vec4 bBrick(vec2 st, float shift){ vec4 t = vec4(fract(st), floor(st)); t.x += mod(t.w, 2.) * shift; t.z = floor(t.z + t.x); t.x = fract(t.x); return t; }
/* 2x2 pencereli hücresel gürültü (F1,F2) — glsl-worley, Eric Arnebäck, MIT (https://github.com/Erkaman/glsl-worley). Uyarlama: Manhattan seçeneği atıldı */
vec2 bWorley(vec2 P){ const float K = .142857142857, K2 = .0714285714285; vec2 Pi = mod(floor(P), 289.), Pf = fract(P); vec4 fx = Pf.x + vec4(-.5, -1.5, -.5, -1.5), fy = Pf.y + vec4(-.5, -.5, -1.5, -1.5);
  vec4 q = Pi.x + vec4(0., 1., 0., 1.); q = mod((34. * q + 1.) * q, 289.); q += Pi.y + vec4(0., 0., 1., 1.); q = mod((34. * q + 1.) * q, 289.);
  vec4 dx = fx + .9 * (mod(q, 7.) * K + K2), dy = fy + .9 * (mod(floor(q * K), 7.) * K + K2), d = dx * dx + dy * dy;
  d.xy = d.x < d.y ? d.xy : d.yx; d.xz = d.x < d.z ? d.xz : d.zx; d.xw = d.x < d.w ? d.xw : d.wx; d.y = min(d.y, d.z); d.y = min(d.y, d.w); return sqrt(d.xy); }
/* imHash, imWindowEmissive ve oda kutusu ışın kesişimi — three-fenestra 0.3.0 src/shader/chunks.ts, (c) 2026 Edgar Perez, MIT (https://github.com/codedgar/three-fenestra); teknik: Joost van Dongen, "Interior Mapping", 2008.
   Uyarlama: oda fotoğrafı atlası yerine çarpılan yüze göre prosedürel duvar/zemin/eşya boyanır (bRoom). */
float imHash(vec3 p, float seed){ p = fract(p * .3183099 + vec3(.1, .2, .3) + seed); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 imWindowEmissive(vec3 id, float lit, vec3 warm, vec3 cool, float coolP, vec2 bright, vec3 dim){ if (imHash(id, 3.71) >= lit) return dim; return mix(warm, cool, step(1. - coolP, imHash(id, 9.27))) * (bright.x + bright.y * imHash(id, 5.43)); }
vec3 imRoomHit(vec3 cam, vec2 xy, float depth, out vec3 face){ vec3 o = vec3(xy, 0.), dir = normalize(o - cam), inv = 1. / dir, tn = (vec3(-.5, -.5, -depth) - o) * inv, tf = (vec3(.5, .5, 0.) - o) * inv, tm = max(tn, tf); float t = min(min(tm.x, tm.y), tm.z); face = step(tm, vec3(t)) * sign(dir); return o + dir * t; }
vec3 bRoom(vec3 h, vec3 f, vec3 id, float depth){
  vec3 wall = mix(vec3(.36, .3, .2), vec3(.22, .28, .27), imHash(id, 1.3)); wall = mix(wall, vec3(.38, .24, .17), step(.72, imHash(id, 2.7)));
  float z = clamp(-h.z / depth, 0., 1.), ao = mix(1., .42, z); vec3 c;
  if (abs(f.y) > .5) c = f.y < 0. ? mix(vec3(.16, .1, .06), vec3(.24, .09, .07), step(abs(h.x), .32) * step(.25, z)) : vec3(.44, .42, .37);
  else { c = wall * (h.y < -.28 ? .72 : 1.);
    if (abs(f.z) > .5) { float k = imHash(id, 4.1); vec2 q = h.xy; if (k < .45) { float d = step(abs(q.x - (k - .22)), .17) * step(q.y, .22); c = mix(c, vec3(.13, .075, .04) * (.7 + .3 * step(.006, abs(q.x - (k - .22)))), d); } else { vec2 e = abs(q - vec2(.12 * sign(k - .7), .12)); c = mix(c, vec3(.06), step(max(e.x - .13, e.y - .09), 0.)); c = mix(c, vec3(.3, .33, .28), step(max(e.x - .11, e.y - .07), 0.)); } c = mix(c, vec3(.2, .13, .1), step(q.y, -.2) * step(abs(q.x + .12), .27)); }
    else { float d = step(abs(z - .55), .16) * step(h.y, .18) * step(.5, imHash(id, 6.6)); c = mix(c, vec3(.1, .06, .035), d); } }
  return c * ao * (.75 + .25 * smoothstep(-.5, .5, h.y)); }
/* d uzaklığında, w yarı kalınlığında çizginin piksel kaplaması */
float bLine(float d, float w, float px){ return clamp((w - d) / max(px, 1e-4) + .5, 0., 1.) * min(1., 2. * w / max(px, 1e-4) + .25); }
float bAA(float t, float v){ float w = max(fwidth(v), 1e-4) * .7; return smoothstep(t - w, t + w, v); } /* glsl-aastep (MIT) biçiminde */

void bBricks(vec2 uv, vec3 tint, float seed, out vec3 c, out float h){
  vec2 sz = vec2(.27, .09); vec4 t = bBrick(uv / sz, .5); float r = bh(t.zw + seed), lod = smoothstep(.25, .8, fwidth(uv.y) / sz.y); vec2 d = min(t.xy, 1. - t.xy) * sz; float m = mix(smoothstep(.004, .013, min(d.x, d.y)), .82, lod);
  c = mix(vec3(.3, .27, .22), tint * (.68 + .62 * r) * mix(vec3(1.), vec3(1.12, .93, .85), bh(t.zw + 7.)), m); c = mix(c, vec3(.12, .1, .09), step(.965, r) * m * .7); h = m * .012 * (.7 + r * .5); }
/* sıva: yama, rutubet, yağmur izi, is, çatlak, dökülme → altından tuğla */
void bPlaster(vec3 base, vec2 uv, float y, float seed, float wear, bool ext){
  vec2 o = vec2(seed * .137, seed * .071); vec4 a = texture2D(uNoise, uv * .1 + o), b = texture2D(uNoise, uv * .39 + o.yx), d = texture2D(uNoise, uv * 1.9 + o);
  vec3 c = base * (1. + (a.r - .5) * .75 + (b.g - .5) * .16 + (d.g - .5) * .12); c = mix(c, base * vec3(1.12, 1.1, 1.05), .7 * bAA(.63, texture2D(uNoise, uv * .06 + o * 3.).r) * step(.3, wear)); bH = d.g * .003;
  if (ext) {
    float st = texture2D(uNoise, vec2(uv.x * .47, y * .021) + o).g * .6 + texture2D(uNoise, vec2(uv.x * 1.6, y * .05) + o).g * .4; c *= 1. - .5 * wear * smoothstep(.52, .8, st) * (.35 + .65 * smoothstep(0., 2.4, mod(y, 2.8)));
    float so = smoothstep(.56, .72, texture2D(uNoise, uv * vec2(.05, .035) + o * 5.).r) * wear; c = mix(c, c * vec3(.5, .47, .44), so * .8);
  }
  float dy = y + (b.r - .5) * 1.8 + (d.g - .5) * .3, damp = 1. - smoothstep(.1, ext ? 1.25 : .7, dy); c = mix(c, c * vec3(.5, .52, .42), damp * (.45 + .45 * wear)); bRough = .93 - damp * .1;
  vec2 wo = bWorley(uv * .9 + (b.rg - .5) * .8 + o * 9.); float cr = (1. - smoothstep(.0, .022, wo.y - wo.x)) * smoothstep(.5, .66, a.r + wear * .12); c *= 1. - .55 * cr; bH -= cr * .006;
  float pe = a.r * .62 + b.r * .5 + (d.g - .5) * .1 + damp * .07, th = mix(.86, ext ? .62 : .68, wear), pm = bAA(th, pe), rim = smoothstep(th - .035, th, pe) * (1. - pm);
  if (pm > .001) { vec3 bc; float hh; bBricks(uv, vec3(.3, .125, .07), seed, bc, hh); bc = mix(bc, vec3(.36, .33, .28) * (.8 + .4 * d.g), smoothstep(.09, .0, pe - th) * .85); c = mix(c, bc * .85, pm); bH = mix(bH, hh - .025, pm); }
  c *= 1. + .16 * rim; bCol = c; }
void bPlanks(vec2 uv, vec3 base, float seed, float wear, float wd){ float k = floor(uv.y / wd), f = fract(uv.y / wd), r = bh(vec2(k, seed)), jx = floor(uv.x / 2.6 + r * 5.), r2 = bh(vec2(k + jx * 17., seed + 3.)); float gr = texture2D(uNoise, vec2(uv.x * .12 + r2 * 3., uv.y * 2.6)).g, e = min(f, 1. - f) * wd, lod = smoothstep(.3, .9, fwidth(uv.y) / wd);
  float gap = mix(smoothstep(.003, .014, e), .85, lod) * mix(smoothstep(.002, .012, abs(fract(uv.x / 2.6 + r * 5.) - .5 + .5) * 2.6), 1., .0); bCol = base * (.62 + .55 * r2) * (.72 + .56 * gr); bCol = mix(bCol, vec3(dot(bCol, vec3(.33))) * 1.15, wear * .55 * smoothstep(.35, .7, texture2D(uNoise, uv * .17 + seed).r)); bCol *= mix(.28, 1., gap); bH = gap * .014 * (.7 + .3 * r2) + f * .012; bRough = .9; }
void bRust(vec2 uv, float seed, float wear, float seam){ vec4 a = texture2D(uNoise, uv * .16 + seed * .1), b = texture2D(uNoise, (abs(vWn.y) > .7 ? uv * .4 : vec2(uv.x * 1.1, uv.y * .11)) + seed * .2); float r = a.r * .6 + b.g * .45 + seam * .13 + wear * .16, m = bAA(.72, r); bCol = mix(bCol, vec3(.118, .057, .032) * (.6 + 1. * texture2D(uNoise, uv * 1.3).g), m * .92); bCol = mix(bCol, bCol * vec3(.8, .6, .45), smoothstep(.55, .72, r) * (1. - m) * .8); bRough = mix(bRough, .95, m); bMetal *= 1. - m; }
void bPane(vec3 p, vec3 n){ // sahte iç mekânlı pencere. vPu: cam uv; vC1 perde, vC2 doğrama
  vec2 q = vPu; float sd = vS.y, balc = 0.; vec3 id = vec3(sd, floor(p.y * .4), floor(vS.z * 97.)); vec2 asp = vec2(1.24, 1.35); if (abs(dFdx(p.y)) + abs(dFdy(p.y)) > 0.) { float hgt = (abs(dFdx(p.y)) + abs(dFdy(p.y))) / max(abs(dFdx(q.y)) + abs(dFdy(q.y)), 1e-5); asp = hgt > 1.9 ? vec2(1.6, 2.09) : hgt < .8 ? vec2(.7, .6) : asp; }
  vec3 T = vec3(n.z, 0., -n.x), v = cameraPosition - p; vec3 cam = vec3(q - .5, 0.) + vec3(dot(v, T) / asp.x, v.y / asp.y, dot(v, n) / max(asp.x, asp.y)); vec3 f, hit = imRoomHit(cam, q - .5, 1.5, f);
  vec3 room = bRoom(hit, f, id, 1.5); vec3 lamp = imWindowEmissive(id, .16 * uPower * uNight, vec3(1., .56, .22), vec3(.5, .66, .8), .15, vec2(.9, .9), vec3(0.)); float day = 1. - uNight;
  vec3 c = room * (uSkyColor * .3 + .02) * mix(.35, 1., day); vec3 em = room * lamp * 2.2;
  float k = imHash(id, 7.7), fold = .75 + .25 * sin(q.x * 62. + sin(q.y * 7.) * 1.5), cur = k < .3 ? 1. : k < .72 ? bAA(k < .5 ? .27 : .36, abs(q.x - .5)) : 0.; if (k > .84 && k < .94) cur = bAA(imHash(id, 8.8) * .5 + .3, q.y); vec3 cc = vC1 * fold * .62; c = mix(c, cc * (uSkyColor * .55 + .06) * mix(.3, 1., day), cur); em = mix(em, cc * lamp * 1.3, cur);
  float gl = bh(vec2(sd, 5.)); vec2 g = vec2(balc + 2., asp.y > 2. ? 1. : 1.); vec2 e = min(q, 1. - q) * asp; float bar = min(min(e.x, e.y), abs(q.x - .5) * asp.x); if (sd < 110.) bar = min(bar, abs(q.y - .7) * asp.y + step(.5, q.x) * 9.);
  float fr = 1. - bAA(.042, bar); vec3 V = normalize(v); float fre = .05 + .8 * pow(1. - clamp(dot(V, n), 0., 1.), 4.); float cloudy = texture2D(uNoise, p.xz * .02 + p.y * .05 + V.xz * .3).r;
  float broke = step(.9, gl), hole = broke * bAA(.5, 1. - length((q - vec2(.3, .6)) * vec2(1.5, 1.)) + (texture2D(uNoise, q * .35 + sd * .1).b - .3) * .9); vec3 refl = mix(mix(uGroundColor, uSkyColor, .45), uHazeColor, .2) * (.3 + cloudy * .8) * (1. - uNight * .75);
  c = mix(c * .8 + refl * fre * 1.1 + vec3(.012, .015, .016), c * .35, hole); c *= 1. - .35 * texture2D(uNoise, q * .3 + sd * .07).r * (1. - hole);
  bAdd = mix(c + em, vec3(0.), fr); bCol = mix(vec3(0.), vC2 * (.8 + .3 * texture2D(uNoise, p.xy + p.zz).g), fr); bRough = mix(.12, .75, fr); bH = fr * .02; if (vPu.y > .0 && vS.x < 0.) bAdd = vec3(0.); }

bool bDiscard(vec3 p, vec3 n, float dz){ // demir parmaklık ve tel örgü
  vec2 uv = abs(n.x) > abs(n.z) ? p.zy : p.xy; float px = fwidth(uv.x) + fwidth(uv.y);
  if (vS.x < 40.5) { float d = abs(fract(uv.x / .13) - .5) * .13, w = .014; float cov = clamp((w - d) / max(px, .002) + .5, 0., 1.) ; if (px > .06) cov = .24; cov = max(cov, 1. - smoothstep(.012, .02, abs(length(vec2(d, abs(fract(uv.y) - .62) )) - .045))); return cov < max(dz, .08); }
  vec2 r = vec2(uv.x + uv.y, uv.x - uv.y) / .1; vec2 e = abs(fract(r) - .5) * .1; float d = min(e.x, e.y), cov = clamp((.005 - d) / max(px, .001) + .5, 0., 1.); cov = mix(cov, .2, smoothstep(.02, .05, px)); vec4 nz = texture2D(uNoise, uv * .07); if (nz.r > .72 && uv.y < 1.1) return true; return cov < max(dz, .06); }

void bSurface(){
  vec3 p = vWfx, n = normalize(vWn), an = abs(n); float sid = floor(vS.x + .5), sd = vS.y, wear = vS.z; bCol = vC1; bRough = .85; bMetal = 0.; bEmis = 0.; bH = 0.; bAdd = vec3(0.);
  vec2 uv = an.y > .7 && sid < 19.5 ? p.xz : (an.x > an.z ? p.zy : p.xy); float y = p.y;
  if (sid < 1.5) { vec3 b = vC1; if (vPu.x > .5 && y < 2.8) { float hb = 1.15; b = mix(vC2, vC1, bAA(hb, y)); b *= 1. - .35 * (1. - smoothstep(.0, .025, abs(y - hb))); } bPlaster(b, uv, y, sd, wear, true); }
  else if (sid < 2.5) { float h; bBricks(uv, vC1, sd, bCol, h); vec4 a = texture2D(uNoise, uv * .12 + sd * .1); bCol *= .72 + .6 * a.r; float ef = smoothstep(.6, .75, texture2D(uNoise, uv * .2 + sd * .3).r); bCol = mix(bCol, vec3(.42, .4, .36), ef * .35); float damp = 1. - smoothstep(.0, 1.2, y + (a.r - .5) * 1.6); bCol *= 1. - .45 * damp; bH = h; bRough = .92; }
  else if (sid < 3.5) { vec2 q = uv * vec2(2.1, 3.1); q += (texture2D(uNoise, uv * .3).rg - .5) * .5; vec2 w = bWorley(q + sd); float e = w.y - w.x, m = smoothstep(.03, .13, e), id = texture2D(uNoise, floor(q * 1.3) * .037 + sd * .1).a; vec4 a = texture2D(uNoise, uv * .7), b = texture2D(uNoise, uv * .1 + sd * .1); bCol = mix(vC1 * .5, vC1 * (.7 + .5 * id) * (.75 + .5 * a.g), m); bCol *= .75 + .5 * b.r; bCol = mix(bCol, vec3(.07, .08, .04), (1. - smoothstep(.0, .9, y + (b.r - .5) * 2.)) * .6); bH = m * .03 + a.g * .008; bRough = .93; }
  else if (sid < 4.5) { bPlanks(uv, vC1, sd, wear, .17); bCol *= 1. - .4 * (1. - smoothstep(0., .8, y + (texture2D(uNoise, uv * .4).r - .5))); }
  else if (sid < 5.5) { float k = floor(uv.x / .9), s = bh(vec2(k, floor(uv.y / 1.95) + sd)); bCol = vC1 * (.74 + .42 * s); bRough = .55; bMetal = .35; float c = sin(uv.x * 41.9) * .5 + .5, lod = smoothstep(.04, .1, fwidth(uv.x)); bH = mix(c, .5, lod) * .018; bCol *= mix(.78 + .3 * c, .93, lod); float seam = 1. - smoothstep(.0, .05, abs(fract(uv.x / .9) - .5 + .5) * .9); seam = max(1. - smoothstep(0., .06, fract(uv.x / .9) * .9), 1. - smoothstep(0., .08, fract(uv.y / 1.95) * 1.95)); bCol *= 1. - .3 * seam; bRust(uv, sd, wear + .35 * (1. - smoothstep(0., .9, y)), seam); }
  else if (sid < 6.5) { vec2 g = uv / vec2(1.9, 1.4); vec2 e = min(fract(g), 1. - fract(g)) * vec2(1.9, 1.4); float j = smoothstep(.008, .03, min(e.x, e.y)); vec3 b = vPu.x > .5 && y < 1. ? vC2 : vC1; bPlaster(b * (.85 + .22 * bh(floor(g) + sd)), uv, y, sd, wear * .7, true); bCol *= mix(.4, 1., j); bH += j * .012; }
  else if (sid < 10.5) { vec3 b = vC1; float hb = 1.12 + .3 * step(.6, vPu.x); float low = 1. - bAA(hb, y); b = mix(vC1, vC2, low); b = mix(b, vC2 * .55, 1. - smoothstep(.012, .024, abs(y - hb))); bPlaster(b, uv, y, sd, wear, false); bRough = mix(bRough, .5, low); bCol *= mix(1., .55, 1. - smoothstep(.085, .1, y)); }
  else if (sid < 11.5) { vec2 q = uv; float pt; if (vPu.x < .4) pt = bAA(.5, abs(fract(q.x / .26) - .5) * 2.) * .8; else if (vPu.x < .75) { vec4 t = bBrick(q / vec2(.3, .3), .5); vec2 e = t.xy - .5; float r = length(e), a = atan(e.y, e.x); pt = 1. - bAA(.19 + .07 * cos(a * 5.), r); pt = max(pt, .35 * (1. - bAA(.03, abs(r - .42)))); } else { vec2 e = abs(fract(vec2(q.x + q.y, q.x - q.y) / .42) - .5); pt = 1. - bAA(.045, min(e.x, e.y)); } vec3 b = mix(vC1, mix(vC1, vC2, .55), pt); bPlaster(b, uv, y, sd, wear * .75, false); bCol *= mix(1., .4, 1. - smoothstep(.1, .115, y)); float tr = texture2D(uNoise, vec2(q.x * .8, q.y * .12) + sd * .1).r; bCol = mix(bCol, bCol * vec3(.72, .62, .46), smoothstep(.55, .7, tr) * smoothstep(1.4, 2.8, y)); }
  else if (sid < 12.5) { float top = vPu.x < .55 ? 1.52 : 2.12; if (y < top) { vec2 g = uv / .2, i = floor(g), e = min(fract(g), 1. - fract(g)) * .2; float r = bh(i + sd), px = max(fwidth(uv.x), fwidth(uv.y)), j = 1. - .8 * bLine(min(e.x, e.y), .0055, px); bCol = vC2 * (.86 + .24 * r); float band = step(abs(y - top + .1), .1); bCol = mix(bCol, vC2 * vec3(.5, .55, .6), band * .75); bCol = mix(vec3(.13, .115, .09), bCol, j); bRough = mix(.9, .22, j); bH = j * .006 * (1. - smoothstep(.006, .014, px)); float ms = step(1. - .05 * wear, r) * step(.4, y); bCol = mix(bCol, vec3(.3, .28, .24) * (.7 + .5 * texture2D(uNoise, uv).g), ms); bH -= ms * .01; float dt = texture2D(uNoise, uv * .3 + sd * .1).r; bCol *= mix(vec3(1.), vec3(.66, .6, .48), smoothstep(.5, .75, dt) * wear + (1. - smoothstep(0., .5, y)) * .5); } else bPlaster(vC1, uv, y, sd, wear, false); }
  else if (sid < 13.5) { bPlaster(vC1, uv, y, sd, wear, false); if (y < .5 && vPu.x > .5) bCol *= .8; }
  else if (sid < 22.5) { // çatılar: eğim boyunca koordinat
    vec2 dh = length(n.xz) > .02 ? normalize(n.xz) : vec2(0., 1.), sv = vec2(dot(p.xz, vec2(-dh.y, dh.x)), dot(p.xz, dh) / max(n.y, .3)); vec4 a = texture2D(uNoise, sv * .085 + sd * .1), b = texture2D(uNoise, sv * .37 + sd * .2);
    if (sid < 20.5) { vec2 sz = vec2(.27, .4), g = sv / sz; vec2 i = floor(g), f = fract(g); float r = bh(i + sd), r2 = bh(i * 1.7 + 9.), lod = smoothstep(.07, .2, fwidth(sv.x) + fwidth(sv.y) * .5), pr = sin(f.x * 3.14159); bH = mix(pr * .055 + f.y * .035 + (r - .5) * .02, .03, lod); bCol = mix(vec3(dot(vC1, vec3(.3, .5, .2))) * vec3(1.12, 1., .9), vC1, .62) * (.58 + .5 * r) * mix(vec3(1.), vec3(1.1, .96, .86), r2); float sh = smoothstep(0., .22, f.x) * smoothstep(1., .78, f.x) * smoothstep(0., .13, f.y); bCol *= mix(.34 + .72 * sh, .86, lod);
      float mg = step(1. - .018 * (.4 + wear), bh(i * 3.1 + sd * 2.)); bCol = mix(bCol, vec3(.035, .027, .02), mg); bH -= mg * .05; bCol = mix(bCol, vC1 * vec3(1.6, 1.55, 1.45), step(.965, r2) * (1. - mg) * .6);
      float mo = smoothstep(.54, .7, a.r + (b.r - .5) * .4 + (n.z < 0. ? .05 : -.02)); bCol = mix(bCol, vec3(.1, .105, .045) * (.7 + .7 * b.g), mo * .72 * (.5 + .5 * wear)); bCol *= .82 + .36 * b.r; bRough = .88; }
    else if (sid < 21.5) { vec2 g = p.xz / vec2(5., 1.); bCol = vC1 * (.7 + .6 * a.r) * (.85 + .3 * b.g); float sm = bLine(abs(fract(g.y) - .5), .02, fwidth(g.y)); bCol *= 1. - .35 * sm; bCol = mix(bCol, vC2 * .8, smoothstep(.52, .68, b.r) * .5); float pd = smoothstep(.57, .66, texture2D(uNoise, p.xz * .06 + sd * .17).r); bCol = mix(bCol, vec3(.045, .045, .04), pd * .75); bRough = mix(.93, .35, pd); bH = 0.; bCol = mix(bCol, vec3(.09, .095, .04), smoothstep(.62, .75, texture2D(uNoise, p.xz * .21 + 2.).r) * .7); }
    else { float k = floor(sv.x / 1.), s = bh(vec2(k, floor(sv.y / 2.6) + sd)); bCol = vC1 * (.72 + .45 * s); bRough = .5; bMetal = .4; float c = sin(sv.x * 34.9) * .5 + .5, lod = smoothstep(.05, .12, fwidth(sv.x)); bH = mix(c, .5, lod) * .03; bCol *= mix(.7 + .4 * c, .9, lod); float seam = max(1. - smoothstep(0., .07, fract(sv.x) ), 1. - smoothstep(0., .1, fract(sv.y / 2.6) * 2.6)); bCol *= 1. - .35 * seam; bRust(sv, sd, wear, seam); float sk = step(.86, bh(vec2(k, 3. + sd))); bCol = mix(bCol, vec3(.3, .33, .3), sk * .55); } }
  else if (sid < 30.5) { vec4 a = texture2D(uNoise, uv * .5 + sd * .1); bCol *= .8 + .4 * a.r + .1 * (a.g - .5); bCol = mix(bCol, bCol * .5, wear * smoothstep(.5, .75, an.y > .7 ? a.r : texture2D(uNoise, vec2(uv.x * 1.3, uv.y * .1)).g)); bRough = .9; }
  else if (sid < 31.5) { bRough = .5; bMetal = .45; bRust(uv * 1.7, sd, wear, 0.); }
  else if (sid < 33.5) bPane(p, n);
  else if (sid < 34.5) { bCol = texture2D(uSign, vPu).rgb * mix(.9, .62, wear); bRough = .55; bEmis = uNight * uPower * .05; }
  else if (sid < 35.5) { if (vPu.x > .9) { float s = step(.5, fract(uv.x / .56)); if (an.y > .3) s = step(.5, fract((an.x > an.z ? p.z : p.x) / .56)); bCol = mix(vC1, vC2, s); float d = texture2D(uNoise, p.xz * .3).r; bCol = mix(bCol, bCol * vec3(.42, .4, .33), clamp(smoothstep(.38, .7, d) * wear + .22, 0., 1.)); } bCol *= .85 + .3 * texture2D(uNoise, uv * .8).r; bRough = .95; }
  else if (sid < 40.5) { bRough = .6; bMetal = .4; bRust(uv * 1.3, sd, wear, 0.); }
  else if (sid < 41.5) { bRough = .6; bMetal = .5; bRust(uv * .6, sd, wear * .8, 0.); }
  else { vec4 a = texture2D(uNoise, (uv + p.xz * .3) * 1.1), b = texture2D(uNoise, p.xz * .15 + p.y * .1); vec4 d = texture2D(uNoise, uv * 2.3 + p.xz); bCol = mix(vC1, vC2, smoothstep(.45, .7, b.r) * .7) * (.35 + 1.1 * a.b * .7 + .5 * d.g); bCol *= .45 + .6 * smoothstep(0., 1.3, y); bH = a.b * .09 + d.g * .04; bRough = .95; }
}
/* yükseklikten normal (ekran türevleri; Mikkelsen 2010 yöntemi, bu proje için yazıldı) */
vec3 bBump(vec3 N, vec3 p, float h, float k){ vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * k; float l = length(g) / max(abs(det), 1e-6); g *= min(1., 1.1 / max(l, 1e-4)); return normalize(abs(det) * N - g); }`;
