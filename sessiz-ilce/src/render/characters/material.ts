// Karakter malzemesi: kemik dokusundan iki kemik skinning + kişi parametreleri; ten (alt yüzey saçılımı), kumaş (kıvrım, dokuma, parıltı), kan, yara, çürüme, yanık, erime.
import * as THREE from 'three';
import { applyWorldFx } from '../shared/worldfx';
import { BIND, NB } from './rig';

/** Kişi satırı: kemikler (dördey, öteleme) + BASE'ten sonra parametreler */
export const BASE = NB * 2, TINT = BASE + 8, TEX_W = BASE + 20;
/** Satır yerleşimi: +0 kök(x,y,z,yaw) +1 (ölçek, görünürlük, yanık, gore biti) +2 (dişi, gövde kalınlığı, uzuv kalınlığı, göbek) +3 (çürüme, tohum, kan, kir)
 *  +4 (saç, şapka, üst, bitler) +5 (alt, göz açıklığı, sakal gölgesi, oyuncu) +6/+7 yara küreleri (x,y,z,r) +TINT+k sınıf rengi (rgb, kan) */
export const GORE = { head: 1, lArm: 2, rArm: 4, rShin: 8, lShin: 16 } as const;

const f1 = (v: number) => v.toFixed(4), rest = Array.from({ length: NB }, (_, i) => `vec3(${f1(BIND[i * 3])},${f1(BIND[i * 3 + 1])},${f1(BIND[i * 3 + 2])})`).join(',');
const PARS = /* glsl */`
attribute float aSlot; attribute vec4 aSkin; BONE_U const vec3 chRest[${NB}] = vec3[${NB}](${rest});
vec3 chQ(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
bool chShown(float m, vec4 a, float leg){ float g = floor(m / 16.), k = m - g * 16.;
  if (g < .5) return true; if (g < 1.5) return abs(a.x - k) < .5; if (g < 2.5) return abs(a.y - k) < .5; if (g < 3.5) return abs(a.z - k) < .5; if (g < 4.5) return abs(leg - k) < .5;
  float on = mod(floor(a.w / exp2(k) + .01), 2.); return g < 5.5 ? on > .5 : on < .5; }
/* vücut biçimi: her giysi katmanı aynı bağlama konumundan aynı kaymayı alır, katlar ayrışmaz */
vec3 chMorph(vec3 p, int b, vec4 sh){
  if (b <= 3 || b == ${20}) { float y = p.y, f = sh.x, g = mix(sh.y, 1., smoothstep(1.44, 1.5, y)); p.z *= g * (1. - f * (.15 * smoothstep(1.2, 1.4, y) * (1. - smoothstep(1.45, 1.5, y)) + .15 * exp(-pow((y - 1.1) / .09, 2.)) - .09 * exp(-pow((y - .93) / .09, 2.))));
    p.x *= mix(1., g, .8); float fr = smoothstep(0., .09, p.x); p.x += fr * (f * .034 * exp(-pow((y - 1.285) / .055, 2.)) * (1. - .35 * exp(-pow(p.z / .025, 2.))) + sh.w * .11 * exp(-pow((y - 1.06) / .12, 2.))); return p; }
  /* baş: oyun mesafesinde okunsun diye biraz büyük; dişide çene ve boyun ince */
  if (b == 4 || b == 5) { float f = sh.x, k = 1.055 - .02 * f; p = vec3(0., 1.53, 0.) + (p - vec3(0., 1.53, 0.)) * k; float j = f * smoothstep(1.62, 1.54, p.y) * step(p.y, 1.7); p.z *= 1. - .1 * j; p.x -= .004 * j * step(.03, p.x); return p; }
  if (b >= 6 && b <= 19) { vec3 c = chRest[b]; float hand = b == 8 || b == 9 || b == 12 || b == 13 || b == 16 || b == 19 ? .45 : 1.; float g = mix(1., sh.z * (1. - .15 * sh.x), hand); p.xz = c.xz + (p.xz - c.xz) * g; }
  return p; }
BONE_FN`;
const MAIN = /* glsl */`
int chS = int(aSlot + .5); vec4 chR = chT(${BASE}, chS), chG = chT(${BASE + 1}, chS), chM = chT(${BASE + 4}, chS); float chLg = chT(${BASE + 5}, chS).x; vec3 sknP, sknN; float chCut = 0.;
if (chShown(aSkin.w, chM, chLg)) {
  int b0 = int(aSkin.x + .5); vec4 sh = chT(${BASE + 2}, chS); vec3 bp = chMorph(position, b0, sh); int gb = int(chG.w + .5);
  /* kopan uzuv: köşeler eklem ucunda toplanır */
  int cj = -1; if ((gb & 1) != 0 && (b0 == 4 || b0 == 5)) cj = 4; if ((gb & 2) != 0 && b0 >= 11 && b0 <= 13) cj = 11; if ((gb & 4) != 0 && b0 >= 7 && b0 <= 9) cj = 7; if ((gb & 8) != 0 && (b0 == 15 || b0 == 16)) cj = 15; if ((gb & 16) != 0 && (b0 == 18 || b0 == 19)) cj = 18;
  if (cj >= 0) { vec3 c = chRest[cj]; bp = c + vec3((bp.xz - c.xz) * .3, 0.).xzy + vec3(0., cj == 4 ? .012 * sin(position.x * 90.) : -.02 - .02 * sin(position.x * 80. + position.z * 60.), 0.); b0 = cj; chCut = 1.; }
  vec4 q0 = chT(b0 * 2, chS); vec3 t0 = chT(b0 * 2 + 1, chS).xyz; sknP = chQ(q0, bp) + t0; sknN = chQ(q0, normal);
  if (aSkin.z > .001 && cj < 0) { int b1 = int(aSkin.y + .5); vec4 q1 = chT(b1 * 2, chS); vec3 t1 = chT(b1 * 2 + 1, chS).xyz; sknP = mix(sknP, chQ(q1, bp) + t1, aSkin.z); sknN = normalize(mix(sknN, chQ(q1, normal), aSkin.z)); }
  float cy = cos(chR.w), sy = sin(chR.w); sknP *= chG.x; sknP = vec3(sknP.x * cy - sknP.z * sy, sknP.y, sknP.x * sy + sknP.z * cy) + chR.xyz; sknN = vec3(sknN.x * cy - sknN.z * sy, sknN.y, sknN.x * sy + sknN.z * cy);
} else { sknP = vec3(0., -900., 0.); sknN = vec3(0., 1., 0.); }`;

const FRAG = /* glsl */`
flat varying int vSl; varying float vCutG; BONE_U uniform float uRim;
BONE_FN1
vec4 gMisc, gSurf, gFace; vec3 gN; int gCls; float gBlood, gSkin, gCloth, gWetB;
// Charlie kumaş dağılımı — lygia/lighting/common/charlie.glsl (Patricio Gonzalez Vivo, Prosperity License 3.0, ticari olmayan);
// kuram: Estevez & Kulla 2017, "Production Friendly Microfacet Sheen BRDF". https://github.com/patriciogonzalezvivo/lygia
float chCharlie(const in float NoH, const in float rough){ float ia = 1. / rough, c2 = NoH * NoH, s2 = max(1. - c2, .0078125); return (2. + ia) * pow(s2, ia * .5) / 6.2831853; }
// Ön tümlevli ten saçılımı yaklaşımı — lygia/lighting/common/penner.glsl (MIT, Copyright 2017 Inigo Quilez, https://www.shadertoy.com/view/llXBWn; kuram: Penner, Siggraph 2011).
vec3 chPenner(float NoL, float ir){ float p = clamp(NoL, 0., 1.), n = clamp(-NoL, 0., 1.); return vec3(p) + vec3(1., .2, .05) * .25 * (1. - p) * (1. - p) * pow(1. - n, 3. / (ir + .001)) * clamp(ir - .04, 0., 1.); }
float chN(vec2 u){ return texture2D(uNoise, u).r; }
float chE(vec2 p, vec2 c, vec2 r){ p = (p - c) / r; return dot(p, p); }
/* yüzey yüksekliği: kumaş kıvrımı (eklemlerde yoğun), deri gözeneği */
float chH(vec3 p, float cloth, float soft){ float a = atan(p.z, p.x + .02); float jn = exp(-pow((p.y - 1.14) / .09, 2.)) * step(.14, abs(p.z)) + exp(-pow((p.y - .5) / .1, 2.)) + .8 * smoothstep(.26, .1, p.y) + .5 * exp(-pow((p.y - 1.0) / .07, 2.));
  float n = texture2D(uNoise, vec2(p.x + p.z * .8, p.y * 1.9) * 1.15).r, m = texture2D(uNoise, vec2(p.z - p.x * .7, p.y * 2.6 + p.x) * 2.1 + .4).r; return cloth * ((n - .5) * .012 + (m - .5) * .009 * (.35 + jn) + .001 * jn * sin(p.y * 150. + m * 14. + a * 2.)) * soft; }`;
const COLOR = /* glsl */`
{ gMisc = chT(${BASE + 1}); gSurf = chT(${BASE + 3}); gFace = chT(${BASE + 5}); gCls = int(vMat.w * 255. / 20. + .5); float zom = 1. - gFace.w; vec3 p = vObj; float sd = gSurf.y;
  if (gMisc.y < .985 && gMisc.y < siDither(gl_FragCoord.xy) * .97 + .015) discard;
  float n1_ = chN(vec2(p.x + p.z, p.y) * 1.3 + sd * 7.1), n2_ = texture2D(uNoise, vec2(p.z - p.x, p.y) * 3.7 + sd * 3.3).g, vo = texture2D(uNoise, vec2(p.x + p.z * 1.3, p.y) * .9 + sd).b;
  vec4 tn = gCls > 0 ? chT(${TINT} + gCls) : vec4(1., 1., 1., gSurf.z * .5); gSkin = gCls == 1 ? 1. : 0.; gCloth = gCls >= 3 && siRough > .5 ? 1. : 0.;
  vec3 skin = chT(${TINT + 1}).rgb, hc = chT(${TINT + 2}).rgb; float rot = gSurf.x;
  /* yırtık giysi: altından ten görünür */
  if (zom > .5 && gCls >= 3 && gCls != 8 && gCls != 7) { float tr = n1_ * .62 + texture2D(uNoise, vec2(p.z - p.x, p.y) * 2.1 + sd * 1.7).r * .38, th = mix(.735, .665, rot) + (gCls == 5 ? .04 : 0.);
    /* etek uçları lime lime: yere yakın kumaş parça parça eksik */
    float hem = gCls == 5 || gCls == 6 ? smoothstep(.92, .56, p.y) : gCls == 3 && abs(p.z) < .2 ? smoothstep(.86, .6, p.y) : gCls == 4 && gFace.x > .5 && gFace.x < 1.5 ? smoothstep(.72, .4, p.y) : 0.;
    if (hem > .02) { float st = texture2D(uNoise, vec2(atan(p.z, p.x) * .55 + sd, p.y * .22 + sd)).r * .7 + n2_ * .3; if (st > mix(.86, .4, hem)) discard; diffuseColor.rgb *= 1. - .35 * hem; }
    if (tr > th && hem < .3) { gSkin = 1.; gCloth = 0.; tn = vec4(skin, tn.a + .3); diffuseColor.rgb = vec3(.55) * smoothstep(th - .01, th + .06, tr); siRough = .6; } else diffuseColor.rgb *= 1. - .6 * smoothstep(th - .07, th, tr); }
  diffuseColor.rgb *= tn.rgb;
  if (gSkin > .5) {
    float hd = smoothstep(1.49, 1.51, p.y) * step(abs(p.z), .1); vec3 c = diffuseColor.rgb;
    c *= mix(vec3(1.), vec3(1.12, .9, .86), smoothstep(.45, .75, n2_) * .35 * (1. - rot)); c = mix(c, c * vec3(1.14, .82, .78), hd * .4 * (1. - rot) * (exp(-chE(vec2(abs(p.z), p.y), vec2(.045, 1.6), vec2(.022, .017))) + exp(-chE(p.zy, vec2(0., 1.596), vec2(.014, .012)))));
    /* çürük: gri yeşil leke, mor damar */
    vec3 dead = mix(vec3(.30, .325, .235), vec3(.36, .30, .27), n1_) * (.55 + .9 * dot(skin, vec3(.3, .5, .2))); c = mix(c, dead, rot * .88); c *= mix(1., .62 + .6 * n2_, rot); float vein = smoothstep(.1, .0, abs(vo - .46)); c = mix(c, vec3(.13, .075, .12), rot * .38 * vein * smoothstep(.35, .7, n1_));
    if (hd > .5) { float fr = smoothstep(.02, .05, p.x), az = abs(p.z); vec2 q = vec2(az, p.y);
      /* saç altı ve kirli sakal */
      float cap = smoothstep(-.008, .01, p.y - mix(mix(1.708, 1.64, smoothstep(.05, .075, az)), 1.575, smoothstep(.02, -.045, p.x))); c = mix(c, hc * .8, cap * .72);
      float brd = smoothstep(1.618, 1.56, p.y + az * -.25) * smoothstep(-.03, .015, p.x) * smoothstep(1.505, 1.515, p.y); c = mix(c, mix(c * .5, hc, .5), clamp(gFace.z, 0., 1.) * brd * (.3 + .5 * n2_) * smoothstep(.8, 1.4, chE(p.zy, vec2(0., 1.5665), vec2(.026, .009)) + .2));
      /* göz: akı, iris, kapak çizgisi, çukur gölgesi */
      float sock = exp(-chE(q, vec2(.031, 1.636), vec2(.021, .0135)) * .8) * fr; c *= 1. - sock * mix(.22, .68, rot);
      float op = gFace.y; vec2 ec = vec2(.0315, 1.6365); float ey = chE(q, ec, vec2(.0142, .0066 * max(op, .06))), aa = max(fwidth(ey), .02); float lid = smoothstep(2.3, 1.1, ey) * fr; c *= 1. - .45 * lid;
      if (fr > .3) { vec2 ip = vec2(az - ec.x + .001 * sign(p.z), p.y - ec.y - .0012); float ir = length(ip); vec3 sc = mix(vec3(.56, .52, .48), vec3(.33, .30, .19), zom), ic = mix(vec3(.13, .078, .042), vec3(.42, .43, .36), zom); sc = mix(sc, vec3(.45, .12, .08), zom * .35 * n2_); vec3 e = mix(sc, ic, smoothstep(.0066, .0058, ir)); e = mix(e, vec3(.012), smoothstep(.0031, .0024, ir) * mix(1., .55, zom)); e *= .4 + .6 * smoothstep(.0048, -.001, ip.y); float in_ = smoothstep(1. + aa, 1. - aa, ey) * step(.12, op); c = mix(c, e, in_); if (in_ > .5) siRough = .12; }
      /* kaş */ float bw = chE(vec2(az, p.y - (az - .032) * .12 + .9 * pow(max(az - .04, 0.), 1.4)), vec2(.032, 1.6555), vec2(.0195, .0042)); c = mix(c, hc * .7, smoothstep(1.35, .5, bw + (n2_ - .5) * .7) * fr * .85 * (1. - .5 * rot));
      /* dudak, ağız içi, diş */ float lip = chE(p.zy, vec2(0., 1.5665 - .7 * az * az), vec2(.0245, .0088)); c = mix(c, c * mix(vec3(.92, .56, .52), vec3(.5, .4, .42), rot), smoothstep(1.25, .6, lip) * fr * .75);
      float mo = smoothstep(.0021, .0014, abs(p.y - 1.5665)) * smoothstep(.0225, .02, az) * step(.04, p.x); float tooth = step(.00105, abs(p.y - 1.5665)) * smoothstep(.12, .3, fract(az * 170.)); c = mix(c, mix(vec3(.045, .008, .008), mix(vec3(.62, .57, .46), vec3(.42, .34, .2), zom), tooth * step(az, .0185)), mo);
      c *= 1. - .5 * exp(-chE(q, vec2(.0085, 1.5865), vec2(.0042, .003))) * fr; }
    if (p.y < .82 && p.y > .69 && abs(p.z) > .14) c *= .86 + .2 * n2_; /* el */
    diffuseColor.rgb = c;
  } else if (gCls == 2) { float st = texture2D(uNoise, vec2(atan(p.z, p.x + .02) * 1.9 + p.y * .8, p.y * .55)).g; diffuseColor.rgb *= .62 + .85 * st; siRough = mix(siRough, .85, rot); }
  if (gCloth > .5) { /* dokuma: yalnız yakında */ vec2 w = vec2(atan(p.z, p.x + .02) * 62., p.y * 1150.); w.x *= 2.7; if (abs(p.z) > .13) w.x = (p.x + p.z) * 1150.; float fw = max(fwidth(w.x), fwidth(w.y)), vis = 1. - smoothstep(1.2, 3., fw), tw = sin(w.x + w.y) * .5 + .5; diffuseColor.rgb *= 1. + (tw - .5) * .16 * vis; diffuseColor.rgb *= mix(.84 + .34 * n1_, (.5 + .75 * n1_) * (.8 + .4 * n2_), zom); }
  /* desen: kamuflaj sınıf renginin alfasında değil, negatif kanla işaretlenir */
  float bl = tn.a; if (bl < 0.) { bl = -bl - 1.; float a = chN(p.xy * .8 + p.z * .5), b = chN(p.zy * 1.05 + p.x * .6 + .37); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.5, .5, .42), smoothstep(.5, .525, a)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.3, 1.05), smoothstep(.56, .585, b)); }
  /* kir ve çamur: dizden aşağı, dirsek, etek */
  float mud = gSurf.w * (smoothstep(.62, .04, p.y + (n1_ - .5) * .5) * .8 + .35 * smoothstep(.52, .68, n1_)); if (gCls != 2) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .078, .052) * (.7 + .6 * n2_), clamp(mud, 0., .82));
  /* zombi: oyun mesafesinde okunan iri çamur/küf lekeleri */
  float n3 = chN(vec2(p.x + p.z, p.y * .8) * .52 + sd * 2.3), n4 = chN(vec2(p.z - p.x, p.y * .6) * .6 + sd * 4.1); if (zom > .5) { if (gCls == 0) diffuseColor.rgb *= .5; if (gCls != 2) { float bt = smoothstep(.47, .58, n3 + (n2_ - .5) * .16) * gSurf.w * (gSkin > .5 ? .4 : .78); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.062, .05, .036) * (.7 + .6 * n2_), bt); } }
  /* kan: giysi kanı + yara küreleri + akıntı */
  float bn = n1_ * .55 + n2_ * .3 + chN(vec2(p.x + p.z, p.y * .28) * 2.6 + sd * 5.) * .25, bw_ = bl; if (zom > .5) { bw_ += .5 * exp(-chE(vec2(p.x, p.y), vec2(.12, 1.42), vec2(.1, .2))) * step(.0, p.x) * gSurf.z; bw_ += .45 * step(.13, abs(p.z)) * smoothstep(1.08, .86, p.y) * gSurf.z; bw_ += .5 * smoothstep(.5, .62, n4) * gSurf.z; }
  float bm = smoothstep(.0, .13, bn - 1.02 + bw_ * .82), fl = 0.; for (int i = 6; i < 8; i++) { vec4 w = chT(${BASE} + i); if (w.w <= 0.) continue; vec3 d = p - w.xyz; float r = length(d) / w.w + (n2_ - .5) * .7; fl = max(fl, smoothstep(1., .75, r)); d.y = d.y < 0. ? d.y * .28 : d.y; bm = max(bm, smoothstep(1.9, 1.15, length(d) / w.w + (bn - .5) * 1.6)); }
  if (vCutG > .02) { fl = max(fl, smoothstep(.55, .95, vCutG)); bm = max(bm, smoothstep(.05, .5, vCutG)); }
  gBlood = bm * (1. - .75 * smoothstep(.3, 1., gMisc.z)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * .25, mix(vec3(.105, .009, .007), vec3(.04, .007, .005), n1_), .82), gBlood * .92); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.13, .014, .012), vec3(.022, .004, .004), smoothstep(.35, .65, n2_)), fl); if (zom > .5 && fl > .3 && abs(p.z) < .17 && p.y > 1.04 && p.y < 1.4) { float rb = smoothstep(.15, .6, sin(p.y * 165. + abs(p.z) * 26. + n2_)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .34, .23) * (.6 + .5 * n2_), rb * smoothstep(.5, .95, fl) * .85); }
  siRough = mix(siRough, .3, max(gBlood * (.3 + .4 * zom * (1. - rot)), fl * .8));
  /* yanık: kömürleşme ve kor */
  float bu = gMisc.z; if (bu > 0.) { float ch = smoothstep(0., .25, bu * 1.25 - n1_ * .5 - .1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .011, .01) * (1. + 2. * n2_), ch * .96); siRough = mix(siRough, .95, ch); gBlood *= 1. - ch; siEmis = max(siEmis, 0.); }
  siMetal *= 1. - gBlood; }`;
const LIT = /* glsl */`
{ vec3 V = normalize(cameraPosition - vWfx), N = normalize(vWn); float nv = clamp(dot(N, V), 0., 1.), rm = pow(1. - nv, 2.7), nl = dot(N, uSunDir), sky = texture2D(uLight, vWfx.xz / uN).a, day = 1. - uNight * .75;
  if (gSkin > .5) { vec3 ss_ = chPenner(nl, .55) - vec3(clamp(nl, 0., 1.)); outgoingLight += diffuseColor.rgb * ss_ * uSunColor * 2.2 * sky * day * (1. - gSurf.x * .6); }
  if (gCloth > .5) outgoingLight += diffuseColor.rgb * uSunColor * chCharlie(clamp(dot(N, normalize(V + uSunDir)), 0., 1.), .5) * clamp(nl, 0., 1.) * .5 * sky * day * (1. - uWet * .8) * (1. - gBlood);
  /* okunurluk: gök renkli kenar ışığı + koyu zeminde küçük taban aydınlığı */
  vec3 rl = uSkyColor * .2 + uSunColor * .13 * clamp(nl * .6 + .4, 0., 1.) * day * sky; outgoingLight += rl * rm * (.45 + .55 * clamp(N.y * .5 + .6, 0., 1.)) * uRim * mix(.55, 1.35, gFace.w) * mix(vec3(1.), diffuseColor.rgb * 3., .5) * mix(.5, 1., sky); outgoingLight += (diffuseColor.rgb * .055 + .0016) * mix(.6, 1.7, gFace.w) * uRim * vec3(.85, .95, 1.1); }`;

/** Kemik kaynağı: kalabalık için doku ya da tek kişi için uniform dizisi (satırın kendisi). Oyuncu hep uniform kullanır:
 *  yeri ve duruşu her karede kesin gider; doku yenilemesini geciktiren ya da atlayan sürücülerde gövde donup kalmaz. */
export type Bones = THREE.Texture | THREE.IUniform<THREE.Texture> | Float32Array;
const isRow = (b: Bones): b is Float32Array => b instanceof Float32Array, bu = (b: Bones): THREE.IUniform => isRow(b) || (b as THREE.Texture).isTexture ? { value: b } : b as THREE.IUniform;
const src = (s: string, row: boolean): string => s.replace('BONE_U', row ? `uniform highp vec4 uBones[${TEX_W}];` : 'uniform highp sampler2D uBones;').replace('BONE_FN1', row ? 'vec4 chT(int x){ return uBones[x]; }' : 'vec4 chT(int x){ return texelFetch(uBones, ivec2(x, vSl), 0); }').replace('BONE_FN', row ? 'vec4 chT(int x, int s){ return uBones[x]; }' : 'vec4 chT(int x, int s){ return texelFetch(uBones, ivec2(x, s), 0); }');
export function bodyMaterial(bones: Bones, rim: THREE.IUniform = { value: 1 }): THREE.MeshStandardMaterial {
  const row = isRow(bones);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  applyWorldFx(mat, { uber: true, objectNoise: true, grime: 0.22, key: row ? 'char1u' : 'char1', uniforms: { uBones: bu(bones), uRim: rim }, vertPars: src(PARS, row) + '\nflat varying int vSl; varying float vCutG;', vertMain: 'vSl = chS; vCutG = chCut;', fragPars: src(FRAG, row), fragColor: COLOR, fragLit: LIT });
  const inner = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    inner.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', MAIN + '\nvec3 objectNormal = sknN;').replace('#include <begin_vertex>', 'vec3 transformed = sknP;').replace('vec3 wn = normal;', 'vec3 wn = sknN;');
    // kıvrım kabartması: yükseklik ekran türeviyle normale işlenir (Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU"; three.js bumpmap parçasının kurgusu, MIT)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
{ float px = length(fwidth(vObj)), h = chH(vObj, gCloth > .5 ? 1. : gSkin > .5 ? .22 + .5 * gSurf.x : .4, 1. - smoothstep(.012, .05, px)) + gBlood * .0012; vec3 sp = -vViewPosition, dx = dFdx(sp), dy = dFdy(sp), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); vec3 nn = abs(det) * normal - gr; if (dot(nn, nn) > 1e-20) normal = normalize(nn); }`);
  };
  return mat;
}
export function depthMaterial(bones: Bones): THREE.MeshDepthMaterial {
  const row = isRow(bones), ub = bu(bones);
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = sh => { sh.uniforms.uBones = ub; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + src(PARS, row) + '\nvarying float vSn;').replace('#include <begin_vertex>', MAIN + '\nvSn = chG.y; vec3 transformed = sknP;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSn;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vSn < .985 && vSn < fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))))) discard;'); };
  m.customProgramCacheKey = () => row ? 'charDepth1u' : 'charDepth1'; return m;
}
/** Ayak altı temas gölgesi: tek örneklenmiş dörtgen çağrısı. aP: x,z,yaw,güç  aS: yarı boylar */
export function blobMaterial(vis: { uVis: THREE.IUniform; uVisRect: THREE.IUniform }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { ...vis },
    vertexShader: 'attribute vec4 aP; attribute vec3 aS; varying vec2 vU; varying float vK; void main(){ vec2 q = position.xz * aS.xy; float c = cos(aP.z), s = sin(aP.z); vU = position.xz; vK = aP.w; gl_Position = projectionMatrix * viewMatrix * vec4(aP.x + q.x * c - q.y * s, aS.z + .025, aP.y + q.x * s + q.y * c, 1.); }',
    fragmentShader: 'varying vec2 vU; varying float vK; void main(){ float a = smoothstep(1., .1, length(vU)); a *= a * vK; if (a < .004) discard; gl_FragColor = vec4(vec3(.01, .011, .016), a); }' });
}
