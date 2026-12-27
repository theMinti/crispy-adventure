// Birleştirme: tek tam çözünürlük geçişinde bükülme → damla → keskinlik/bulanıklık → hava → bloom → derece → AgX → durum örtüleri → vinyet → gren.
import { COMMON } from './common';

/** ½ (low: ¼) çözünürlük parlaklık ön süzgeci: Karis ağırlıklı 4 örnek (ateşböceği titremesini keser), yumuşak eşik. Eski oyunumuz KÜL HATTI'ndan. */
export const PREFILTER_FRAG = COMMON + /* glsl */`
varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uTexel; uniform float uThr, uExposure;
void main(){
  vec3 s = vec3(0.), c[4]; float w = 0., m1 = 0., m2 = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.) * uTexel; c[i] = min(max(texture2D(tScene, vUv + o).rgb, 0.) * uExposure, vec3(40.)); float l = lumi(c[i]); if (l > m1) { m2 = m1; m1 = l; } else m2 = max(m2, l); }
  float cap = m2 * 3. + .15; for (int i = 0; i < 4; i++) { float l = lumi(c[i]); c[i] *= min(1., cap / max(l, 1e-4)); float k = 1. / (1. + lumi(c[i])); s += c[i] * k; w += k; }   // tek örnekli HDR MSAA kıvılcımı atılır
  s /= w; float l = max(s.r, max(s.g, s.b)), kn = uThr * .4, q = clamp(l - uThr + kn, 0., 2. * kn); q = q * q / (4. * kn + 1e-4);
  gl_FragColor = vec4(s * max(q, l - uThr) / max(l, 1e-4), 1.);
}`;

const TONE = /* glsl */`
#ifdef ACES
// ACES (karşılaştırma için). Kaynak: three.js tonemapping_pars_fragment 'ACESFilmicToneMapping' (Stephen Hill eğrisi, selfshadow/ltc_code) — MIT
vec3 tone(vec3 c, vec3 slope, float offset, float power, float satu){
  c /= .6; c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  c = sat(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c); c = pow(c, vec3(1. / 2.2)); c = pow(max(c * slope + offset, 0.), vec3(mix(1., power, .3))); float l = lumi(c); return sat(l + satu * (c - l));
}
#else
// AgX + ASC-CDL "look". Kaynak: glsl-tone-map 2.3.1 agx.glsl (Damien Seguin, MIT) ← Benjamin Wrensch "Minimal AgX Implementation", three.js (MIT), Google Filament (Apache-2.0).
// Uyarlama (KÜL HATTI'ndan taşındı): çıkış ekran-gama uzayında; slope/offset/power/doygunluk uniform.
const mat3 R2020_TO_SRGB = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187);
const mat3 SRGB_TO_R2020 = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956);
const mat3 AGX_IN = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859);
const mat3 AGX_OUT = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405);
vec3 tone(vec3 c, vec3 slope, float offset, float power, float satu){
  c = AGX_IN * (SRGB_TO_R2020 * c); c = log2(max(c, 1e-10)); c = sat((c + 12.47393) / 16.5);
  vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  c = pow(max(c * slope + offset, 0.), vec3(power)); float l = lumi(c); c = l + satu * (c - l);
  c = AGX_OUT * c; c = pow(max(c, 0.), vec3(2.2)); c = max(R2020_TO_SRGB * c, 0.); return pow(min(c, 1.), vec3(1. / 2.2));
}
#endif
`;

/** Kamera camındaki yağmur: yalnız şiddetli yağmurda, çok hafif. */
const LENS = /* glsl */`
// Kaynak: @earthkit/weather 0.1.0-beta.6 'lensDropletsNodes' (duran damla katmanları: hücre başına bir damla, ömür döngüsü, dalgalı kontur; akan damla: kolon, tutunup kayma, arkasında kuruyan boncuk izi)
// https://github.com/Romainlg29/earthkit — Romain Le Gall, MIT. TSL'den GLSL'e çevrildi ve sadeleştirildi (2 duran katman, 1 akan katman, film yok).
// Damla içinden kırılma ve parlak nokta: raindrop-fx 'compose.glsl' https://github.com/SardineFish/raindrop-fx — SardineFish, MIT (normal → uv kayması, Blinn parıltısı).
void keepDrop(inout vec3 f, vec2 q, float share){ float c = (1. - smoothstep(.72, 1., length(q))) * share; if (c > f.z) f = vec3(q, c); }
vec2 wetOutline(vec2 q, vec2 ph){ ph *= 6.283; vec2 w = (sin(q.yx * 2.1 + ph) - sin(ph)) * .16; return (q + w) * (1.12 + clamp(q.y, -1.5, 1.5) * .13); }
void resting(inout vec3 f, vec2 p, float R, float dens, float life, float k){
  float cs = R * 4.4; vec2 cell = floor(p / cs), h = hash22(cell + k * 37.); float cyc = uT / ((h.x * .6 + .7) * life) + h.y, age = fract(cyc); vec2 id = cell + floor(cyc) * 7.13 + k * 91., a = hash22(id), b = hash22(id + 3.7);
  if (a.x > uLens * dens) return; float s = b.x * b.x, r = R * mix(.35, 1., s) * smoothstep(0., .012, age) * (1. - smoothstep(.55, 1., age)); if (r < 1e-5) return;
  vec2 q = (p - (cell + .25 + .5 * hash22(id + 9.1)) * cs) / r; if (dot(q, q) < 2.25) keepDrop(f, wetOutline(q, a), 1.);
}
vec3 lensDrops(vec2 uv){
  vec2 p = (uv - .5) * vec2(uAspect, 1.); vec3 f = vec3(0.); const float R = .0125;
  resting(f, p, R, .13, 16., 0.); resting(f, p, R * .5, .10, 22., 1.);
  float cw = R * 9., col = floor(p.x / cw); vec2 cs = hash22(vec2(col, 11.)), al; float along = -p.y;                       // akan damla
  float st = uT * .12 * (cs.x * .9 + .55) + cs.y * 8., run = st + sin(st * 17.) * .055, ix = floor((along - run - R * 1.6) / 1.7) + 1.; vec2 sd = hash22(vec2(col * 3.1, ix));
  if (sd.x < uLens * .30) { float r = R * (sd.y * .45 + .5), da = run + ix * 1.7, behind = da - along, wander = sin(along * 9. + sd.y * 6.3) + .4 * sin(along * 23. + sd.x * 30.), side = p.x - (col + .5 + wander * .17) * cw;
    if (abs(side) < r * 1.1) { float sp = r * 1.15, bd = floor(along / sp), ba = (bd + .5) * sp, bh = da - ba, u = hash12(vec2(bd, col)), br = r * (u * u * .36 + .12) * smoothstep(0., r * 3., bh) * (1. - smoothstep(.2, .7, bh)); if (br > 1e-5) keepDrop(f, vec2(side - (u - .5) * r * .5, ba - along) / br, 1.);
      float ah = -behind / r; keepDrop(f, vec2(side / r * (1. + .42 * clamp(-ah, 0., 1.5)), -max(ah, ah / 1.5)), 1.); } }
  return f;
}
`;

export const COMPOSITE_FRAG = COMMON + /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tAir, tDepth, tVein; uniform vec2 uTexel, uAirTexel, uNF; uniform float uAspect, uT;
uniform float uExposure, uOffset, uPower, uSat, uSplit, uBlack, uNight, uVignette, uBloom, uGrain, uSharp, uFlash, uLens; uniform vec3 uWb, uSlope, uShadowTint, uHighTint;
/* oyuncu durumu, 0..1 */ uniform float uHurt, uBeat, uBleed, uPanic, uTired, uLid, uWoozy, uInfect, uPain, uDead, uCrit, uPale;
${TONE}${LENS}
float vz(float d){ return mix(uNF.x, uNF.y, d); } // paralel izdüşüm: derinlik doğrusal
/* düşük çözünürlüklü havayı derinliğe duyarlı büyüt (birleşik bilateral, 4 örnek) */
vec4 airAt(vec2 uv){
  float c = vz(texture2D(tDepth, uv).r); vec2 g = uv / uAirTexel - .5, i = floor(g), q = g - i; vec4 s = vec4(0.); float w = 0.;
  for (int k = 0; k < 4; k++) { vec2 o = vec2(float(k & 1), float(k >> 1)), u = (i + o + .5) * uAirTexel; float b = (o.x > .5 ? q.x : 1. - q.x) * (o.y > .5 ? q.y : 1. - q.y), e = (b + .002) * exp(-abs(vz(texture2D(tDepth, u).r) - c) * 1.5) + 1e-5; s += texture2D(tAir, u) * e; w += e; }
  return s / w;
}
vec3 S(vec2 uv){ return max(texture2D(tScene, uv).rgb, 0.); }
#ifdef SHARPEN
// Kontrasta uyarlı keskinleştirme. Kaynak: lygia filter/sharpen/contrastAdaptive.glsl https://lygia.xyz (deus0ww; kökü AMD FidelityFX CAS, MIT). lygia: Prosperity 3.0, yalnız ticari olmayan.
// Uyarlama (KÜL HATTI'ndan taşındı): 5 örnek, HDR için c/(1+c) uzayı.
vec3 sharp(vec2 uv, vec3 col){
  vec3 b = S(uv - vec2(0., uTexel.y)), d = S(uv - vec2(uTexel.x, 0.)), g = S(uv + vec2(uTexel.x, 0.)), h = S(uv + vec2(0., uTexel.y)); col = min(col, max(max(b, d), max(g, h)) * 2. + .08); vec3 e = col / (1. + col); b /= 1. + b; d /= 1. + d; g /= 1. + g; h /= 1. + h;
  vec3 mn = min(min(min(d, e), min(g, b)), h), mx = max(max(max(d, e), max(g, b)), h), w = sqrt(sat(min(mn, 1. - mx) / max(mx, 1e-4))) * (-1. / mix(9., 5., uSharp)), o = sat(((b + d + g + h) * w + e) / (1. + 4. * w)); return min(o / max(1. - o, 1e-3), mx / max(1. - mx, 1e-3) * 1.15);
}
#endif
void main(){
  vec2 uv = vUv, c = uv - .5; float r = length(c * vec2(uAspect, 1.)) / length(vec2(uAspect, 1.) * .5);
  // --- mercek: sarhoş/hasta salınımı, acı sarsıntısı, camdaki damla
  if (uWoozy > .001) { uv = .5 + c * (1. - .034 * uWoozy); uv += uWoozy * .0085 * vec2(sin(c.y * 3.4 + uT * .71) + .5 * sin(c.y * 7.9 - uT * 1.13), cos(c.x * 2.9 + uT * .53) + .5 * cos(c.x * 6.7 + uT * .91)); }
  uv -= c * uPain * .022 * r * r; vec3 dr = vec3(0.); if (uLens > .01) { dr = lensDrops(vUv); uv -= dr.xy * dr.z * .021; }
  // --- örnekleme: netken keskin, bulanıkken disk; kenarda renk sapması
  float bl = sat(uTired * (.08 + .40 * smoothstep(.15, .9, r)) + uPanic * .9 * smoothstep(.42, 1., r) + uPain * .5 * r + uDead * .8 + uWoozy * .25 * smoothstep(.3, 1., r)); vec3 col = S(uv);
  if (bl > .02) { float k = 1.; vec2 a = vec2(.0085 * bl, 0.); for (int i = 1; i <= 10; i++) { a = mat2(-.7373688, .6754902, -.6754902, -.7373688) * a; vec2 o = a * sqrt((float(i) - .35) / 10.); col += min(S(uv + vec2(o.x / uAspect, o.y)), vec3(12.)); k += 1.; } col /= k; }
#ifdef SHARPEN
  else col = sharp(uv, col);
#endif
  if (uWoozy > .001) { vec2 o = vec2(.0075 * sin(uT * .47), .003 * cos(uT * .39)) * uWoozy; col = mix(col, S(uv + o), .38 * uWoozy); }
  // Kenar renk sapması. Kaynak: lygia distort/chromaAB.glsl (Patricio Gonzalez Vivo, Johan Ismael; Prosperity 3.0 / Patron): merkez uzaklığı karesiyle artan kanal kayması. Uyarlama: yalnız durum varken örnekler.
  float ab = uPanic * .55 + uPain * .9 + uWoozy * .35 + uCrit * .5; if (ab > .01) { vec2 o = c * dot(c, c) * .034 * ab; col.r = mix(col.r, S(uv + o).r, .85); col.b = mix(col.b, S(uv - o).b, .85); }
#ifdef AIR
  { vec4 a = airAt(uv); col = col * a.a + a.rgb; }
#endif
  col *= uExposure; vec3 bloom = texture2D(tBloom, uv).rgb; col += bloom * uBloom; col *= 1. + uFlash * vec3(1.5, 1.7, 2.1);
  if (dr.z > 0.) { vec3 nn = normalize(vec3(dr.xy, .8)); col *= 1. - .30 * dr.z * smoothstep(.5, 1., length(dr.xy)); col += dr.z * (pow(max(dot(nn, normalize(vec3(-.35, .75, .8))), 0.), 40.) * .35 + .02) * (uNight > .5 ? .25 : 1.); }
  // --- derece (sahne-doğrusal)
  col *= uWb; float l = lumi(col); col = mix(col, l * vec3(.66, .86, 1.20), uNight * (1. - smoothstep(.01, .20, l)) * (1. - .75 * sat((col.r - col.b) / max(l, 1e-4) - .1)));   // Purkinje: karanlıkta göz mavileşir
  col += uNight * vec3(.0030, .0042, .0062) * (1. - smoothstep(0., .06, l));                                             // siyahı çamurlaştırmadan silueti okutan taban
  float ds = sat(.48 * uHurt * (.55 + .45 * r) + .45 * uPale + .35 * uCrit + .92 * uDead + .30 * uPanic * smoothstep(.3, 1., r) + .30 * uInfect); col = mix(col, vec3(lumi(col)) * vec3(1.02, 1., .98), ds);
  col = tone(col, uSlope, uOffset, uPower, uSat);
  // --- ton ayrımı: gölge soğuk, ışık sıcak; parlaklık korunur
  l = lumi(col); float sh = (1. - l) * (1. - l) * smoothstep(0., .14, l), hi = l * l * (1. - .4 * l); col += (uShadowTint - lumi(uShadowTint)) * sh * uSplit + (uHighTint - lumi(uHighTint)) * hi * uSplit; col = (col - uBlack) / (1. - uBlack);
  // --- vinyet
  col *= 1. - uVignette * smoothstep(.45, 1.12, r);
  // --- durum örtüleri (damar dokusu tek örnek)
  float st = uHurt + uInfect + uBleed + uPain; if (st > .004) {
    vec4 V = texture2D(tVein, vUv); float e = V.b, h = uHurt * (.92 + .08 * uBeat), m = smoothstep(1.04 - h * .62, 1.28 - h * .42, e + .10 * uBeat * uHurt);
    col *= mix(vec3(1.), vec3(.68, .37, .33), m * (.75 + .25 * uBeat) * (1. - .45 * uNight)); float v = max(V.r, V.g * .6) * smoothstep(1.02 - h * .66, 1.16 - h * .46, e + .04 * uBeat); col = mix(col, vec3(.085, .008, .009) + col * .22, sat(v * .84));
    float g = uInfect, iv = max(V.a, V.g * .35) * smoothstep(1.02 - g * .64, 1.16 - g * .44, e + .03 * sin(uT * .8)); l = lumi(col); col = mix(col, vec3(l) * vec3(.90, 1.02, .80), g * .45 * smoothstep(.1, 1., e)); col = mix(col, vec3(.125, .135, .095) + col * .30, sat(iv * .66));   // yeşil-gri enfeksiyon ağı
    float red = sat(uBleed * .55 * (.75 + .25 * uBeat) + uPain * .75) * smoothstep(.55, 1.1, e + .15 * V.g); col = mix(col, col * vec3(.62, .19, .17) + vec3(.035, .0, .0), red); }
  col *= 1. - uPanic * (.70 + .14 * uBeat) * smoothstep(.34, 1.0, r); col *= 1. - uCrit * .35 * smoothstep(.2, 1., r);
  if (uLid > .002) { float open = (.62 - uLid * .62) * (1. - .42 * c.x * c.x * 4. * min(1., uLid * 1.8)), d = abs(c.y + .02) - open; col *= 1. - smoothstep(-.05 - .12 * uLid, .035, d) * .86 * min(1., uLid * 5.); }      // göz kapağı
  if (uDead > .001) col *= 1. - sat(uDead * 1.05) * smoothstep(1.05 - uDead * .95, 1.25 - uDead * .55, r + .18) * .94;
  // --- film greni. Parlaklık tepkisi: glsl-film-grain https://github.com/mattdesl/glsl-film-grain (Matt DesLauriers, MIT) örneğindeki "parlakta azalan gren"; gürültü olarak simplex yerine iki ölçekli hash.
  l = lumi(sat(col)); float fr = floor(uT * 24.), n = hash12(gl_FragCoord.xy + fr * 13.7) * .62 + hash12(floor(gl_FragCoord.xy * .5) + fr * 7.3) * .38 - .5, resp = smoothstep(.05, .7, l); col += n * (uGrain * (1. - .72 * resp * resp) * (.35 + .65 * smoothstep(0., .12, l)) + .004);
#ifdef PIXEL
  // boyanmış karo duygusu: kanal başına 56 basamak, 4×4 Bayer düzeniyle dağıtılmış
  { ivec2 b = ivec2(gl_FragCoord.xy) & 3; int m = b.x ^ b.y; float th = (float(((m & 1) << 3) | ((b.y & 1) << 2) | (m & 2) | ((b.y >> 1) & 1)) + .5) / 16.; col = floor(sat(col) * 56. + th) / 56.; }
#endif
  gl_FragColor = vec4(sat(col), 1.);
}`;
