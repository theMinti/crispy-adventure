// Son-işlem GLSL'leri. Kaynaklar docs/credits/post.md içinde; uyarlanan her parçanın üstünde ayrıca yazılı.
export const FS_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }';

const COMMON = /* glsl */`
#define sat(x) clamp(x, 0., 1.)
float lumi(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
`;

/** ½ çözünürlük parlaklık ön süzgeci: 4 örnek, Karis ağırlığı (ateşböceği titremesini keser), yumuşak eşik. (Özgün; Karis ağırlığı genel teknik.) */
export const PREFILTER_FRAG = COMMON + /* glsl */`
varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uTexel; uniform float uThr, uExposure;
void main(){
  vec3 s = vec3(0.); float w = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.) * uTexel; vec3 c = min(texture2D(tScene, vUv + o).rgb * uExposure, vec3(60.)); float k = 1. / (1. + lumi(c)); s += c * k; w += k; }
  s /= w; float l = max(s.r, max(s.g, s.b)), kn = uThr * .45, q = clamp(l - uThr + kn, 0., 2. * kn); q = q * q / (4. * kn + 1e-4);
  gl_FragColor = vec4(s * max(q, l - uThr) / max(l, 1e-4), 1.);
}`;

/** Bulanıklık çapı: ekranın üst/alt kenarı × odak uzaklığından sapma + baskı altında kenarlar. */
const COC = /* glsl */`
uniform float uTilt, uSuppress, uFocus, uNear, uFar; uniform sampler2D tDepth;
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).r; return uNear * uFar / (uFar - d * (uFar - uNear)); }
float coc(vec2 uv){
  float e = smoothstep(.70, 1.10, abs(uv.y - .5) * 2.) * uTilt; if (e > 0.) e *= .30 + .70 * sat(abs(viewZ(uv) - uFocus) / uFocus * 3.);
  float s = uSuppress * smoothstep(.30, .80, length(uv - .5)); return sat(max(e, s));
}
`;
/** ½ çözünürlük, altın açı diskiyle değişken yarıçaplı bulanıklık. (Özgün; altın açı örneklemesi genel teknik.) */
export const TILT_FRAG = COMMON + COC + /* glsl */`
varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uTexel; uniform float uRadius;
void main(){
  float r = coc(vUv); vec3 c = min(texture2D(tScene, vUv).rgb, vec3(24.)); if (r < .01) { gl_FragColor = vec4(c, 1.); return; }
  float w = 1.; vec2 a = vec2(uRadius * r, 0.) , px = vec2(uTexel.x / uTexel.y, 1.);
  for (int i = 1; i <= 14; i++) { a = mat2(-.7373688, .6754902, -.6754902, -.7373688) * a; vec3 s = min(texture2D(tScene, vUv + a * px * sqrt(float(i) / 14.)).rgb, vec3(24.)); float k = 1. + .35 * lumi(s) / (1. + lumi(s)); c += s * k; w += k; }
  gl_FragColor = vec4(c / w, 1.);
}`;

/** Ana birleştirme: şok dalgası → keskinleştirme → odak → bloom → derecelendirme+AgX → ton ayrımı → vinyet/gren. FPV ve termal ayrı dallar. */
export const COMPOSITE_FRAG = COMMON + COC + /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene, tBloom, tBlur, uNoise; uniform vec2 uRes, uTexel; uniform float uAspect, uT;
uniform vec4 uShock[4]; uniform float uCA;
uniform float uExposure, uOffset, uPower, uSat, uSplit, uBlack, uWhite, uNight, uVignette, uBloom, uGrain, uSharp;
uniform vec3 uWb, uSlope, uShadowTint, uHighTint;
uniform float uFlash, uUg, uPaused, uDrone, uThermal, uSignal;
uniform vec4 uHeat[24]; uniform int uHeatN; uniform mat4 uInvVP;

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }  // hash12 biçimi: Dave Hoskins, "Hash without Sine", MIT

// ---- AgX + ASC-CDL. Kaynak: glsl-tone-map 2.3.1 agx.glsl (Damien Seguin, MIT) ← Benjamin Wrensch "Minimal AgX", three.js (MIT), Filament (Apache-2.0).
// Uyarlama: çıkış doğrusal değil ekran-gama (2.2) uzayında bırakıldı; look katsayıları uniform; gamut taşması sıfırda kırpılıyor.
const mat3 R2020_TO_SRGB = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187);
const mat3 SRGB_TO_R2020 = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956);
const mat3 AGX_IN = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859);
const mat3 AGX_OUT = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405);
vec3 agxGrade(vec3 c, vec3 slope, float offset, float power, float satu){
  c = AGX_IN * (SRGB_TO_R2020 * c); c = log2(max(c, 1e-10)); c = sat((c + 12.47393) / 16.5);
  vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  c = pow(max(c * slope + offset, 0.), vec3(power)); float l = lumi(c); c = l + satu * (c - l);
  c = AGX_OUT * c; c = pow(max(c, 0.), vec3(2.2)); c = max(R2020_TO_SRGB * c, 0.); return pow(min(c, 1.), vec3(1. / 2.2));
}
// ---- YIQ dönüşümleri: glsl-ntsc-video 2.0.2 (James Halliday, BSD)
vec3 toYIQ(vec3 c){ float y = .30 * c.x + .59 * c.y + .11 * c.z; return vec3(y, -.27 * (c.z - y) + .74 * (c.x - y), .41 * (c.z - y) + .48 * (c.x - y)); }
vec3 toRGB(vec3 q){ return vec3(q.x + .9469 * q.y + .6236 * q.z, q.x - .2748 * q.y - .6357 * q.z, q.x - 1.1 * q.y + 1.7 * q.z); }

// ---- Beyaz-sıcak termal. Işınım tahmini: parlaklık + eşik üstü yayılım + bilinen ısı kaynakları (setHeat). (Özgün.)
float heatAt(vec2 uv){
  vec3 c = texture2D(tScene, uv).rgb * uExposure; float l = lumi(c), m = max(c.r, max(c.g, c.b));
  float t = .20 + .44 * pow(l / (l + .40), .75) + smoothstep(1.3, 5., m) * .7;
  if (uHeatN > 0) { float d = texture2D(tDepth, uv).r; vec4 w = uInvVP * vec4(vec3(uv, d) * 2. - 1., 1.); w /= w.w; float h = 0.;
    for (int i = 0; i < 24; i++) { if (i >= uHeatN) break; vec3 e = w.xyz - uHeat[i].xyz; float R = uHeat[i].w; h = max(h, (1. - smoothstep(.6, 1., dot(e.xz, e.xz) / (R * R))) * smoothstep(.10, .22, e.y) * (1. - smoothstep(1.9 + R * .3, 2.3 + R * .4, e.y))); } t = mix(t, max(t, .84 + .20 * l), h); }
  return t;
}
vec3 thermalPic(vec2 uv){
  vec2 px = vec2(1.6) * uTexel; float c = heatAt(uv), n = heatAt(uv + vec2(px.x, 0.)) + heatAt(uv - vec2(px.x, 0.)) + heatAt(uv + vec2(0., px.y)) + heatAt(uv - vec2(0., px.y));
  c = c + (c - n * .25) * .9; c += lumi(texture2D(tBloom, uv).rgb) * .25;                    // sensör halesi
  c += (hash(floor(uv * uRes * .5) + fract(uT * 13.7) * 91.) - .5) * .06 + (hash(vec2(floor(uv.x * uRes.x * .5), 3.)) - .5) * .018;
  c = sat((c - .10) / .78); c = mix(c, c * c * (3. - 2. * c), .45); return vec3(c) * vec3(.95, 1., 1.03);
}
// ---- Analog FPV görüntüsü: fıçı bozulması, satır titremesi, kroma sürünmesi, hayalet, nokta kayması, tarama çizgisi, sinyal karı. (Özgün.)
vec3 camCurve(vec3 c){ return pow(1. - exp(-c * uExposure * 1.5), vec3(1. / 2.2)); }
vec3 fpvSrc(vec2 uv){ vec3 c = camCurve(texture2D(tScene, uv).rgb + texture2D(tBloom, uv).rgb * .35 / max(uExposure, .1)); return uThermal > .5 ? thermalPic(uv) : c; }
vec3 fpvPic(vec2 vuv){
  vec2 c = vuv - .5; float r2 = dot(c * vec2(uAspect, 1.) / uAspect, c * vec2(uAspect, 1.) / uAspect); vec2 uv = .5 + c * (.80 + .62 * r2 + .5 * r2 * r2);
  float loss = 1. - uSignal, fr = floor(uT * 30.), ln = floor(vuv.y * 288.), g = hash(vec2(fr, 7.));
  float band = smoothstep(.10, .0, abs(fract(vuv.y * .9 - uT * .23) - .5)) , burst = step(.86 - loss * .55, hash(vec2(floor(uT * 9.), 3.)));     // yürüyen bant ve ani kopma
  float jit = (hash(vec2(ln, fr)) - .5) * (.0012 + .010 * loss * loss) + band * (hash(vec2(ln * .5, fr)) - .5) * .02 * loss + burst * loss * .06 * (hash(vec2(floor(vuv.y * 14.), fr)) - .5);
  uv.x += jit; uv.y += (g - .5) * .0015 + step(.985 - loss * .1, g) * loss * .05;
  float dx = 1. / 480.; vec3 s0 = fpvSrc(uv), s1 = fpvSrc(uv - vec2(dx * .9, 0.)); float Y = toYIQ(s0).x * .62 + toYIQ(s1).x * .38; Y += (toYIQ(s0).x - toYIQ(s1).x) * .55; // ucuz merceğin kenar vurgusu
  vec2 iq = vec2(0.); for (int i = 0; i < 4; i++) iq += toYIQ(camCurve(texture2D(tScene, uv - vec2(dx * (1.5 + float(i) * 3.2), 0.)).rgb)).yz; iq *= .25 * (1. - uThermal);
  Y += toYIQ(camCurve(texture2D(tScene, uv - vec2(.021, 0.)).rgb)).x * .07 * (1. - uThermal) - .03;
  float ph = vuv.x * 480. * 1.35 + ln * 3.14159 + uT * 40.; Y += sin(ph) * length(iq) * .16; iq = mat2(cos(jit * 60.), sin(jit * 60.), -sin(jit * 60.), cos(jit * 60.)) * iq;
  iq *= 1.15 * (1. - smoothstep(.45, .9, loss)); float n = hash(vec2(floor(vuv.x * 420.), ln) + fr * 17.31), n2 = hash(vec2(floor(vuv.x * mix(50., 170., hash(vec2(ln, 9.))) + hash(vec2(ln, fr)) * 60.), ln + fr * 3.));
  Y += (n - .5) * (.07 + .42 * loss * loss); Y = mix(Y, n, smoothstep(.5, 1., loss) * .85); Y += step(1. - .012 * loss * loss - band * .05 * loss - burst * loss * .06, n2) * (.25 + .5 * hash(vec2(ln, fr + 5.))); Y += band * .035;
  vec3 col = toRGB(vec3(Y, iq)); col = (col - .5) * 1.14 + .5; col *= .86 + .14 * sin(vuv.y * 288. * 6.28318) ; col *= vec3(.98, 1.02, .97);
  float edge = max(abs(uv.x - .5), abs(uv.y - .5)); col *= smoothstep(.505, .49, edge); col *= 1. - .75 * smoothstep(.16, .52, dot(c, c) * 1.7); return sat(col);
}

void main(){
  vec2 uv = vUv, c = uv - .5;
  if (uDrone > .5) { gl_FragColor = vec4(mix(fpvPic(uv), vec3(1.), sat(uFlash)), 1.); return; }
  // --- şok dalgaları: halka boyunca mercek kayması (en çok 4)
  vec2 off = vec2(0.); float rim = 0.;
  for (int i = 0; i < 4; i++) { vec4 s = uShock[i]; if (s.w <= 0.) continue; vec2 d = (uv - s.xy) * vec2(uAspect, 1.); float r = length(d) + 1e-5, x = (r - s.z) / (.018 + s.z * .24), b = exp(-x * x * 2.2); off -= d / r * x * b * s.w / vec2(uAspect, 1.); rim += b * s.w; }
  uv += off;
  vec3 col = texture2D(tScene, uv).rgb;
  if (uCA + rim > .0004) { vec2 a = c * (uCA + rim * .22) * dot(c, c) * 4. + off * .18; col.r = texture2D(tScene, uv + a).r; col.b = texture2D(tScene, uv - a).b; }
#ifdef SHARPEN
  { // Kontrasta uyarlı keskinleştirme. Kaynak: lygia filter/sharpen/contrastAdaptive.glsl (deus0ww; kökü AMD FidelityFX CAS). lygia: Prosperity 3.0, yalnız ticari olmayan. Uyarlama: 5 örnek, HDR için c/(1+c) uzayı.
    vec3 e = col / (1. + col), b = texture2D(tScene, uv + vec2(0., -uTexel.y)).rgb, d = texture2D(tScene, uv + vec2(-uTexel.x, 0.)).rgb, f = texture2D(tScene, uv + vec2(uTexel.x, 0.)).rgb, h = texture2D(tScene, uv + vec2(0., uTexel.y)).rgb;
    b /= 1. + b; d /= 1. + d; f /= 1. + f; h /= 1. + h; vec3 mn = min(min(min(d, e), min(f, b)), h), mx = max(max(max(d, e), max(f, b)), h);
    vec3 w = sqrt(sat(min(mn, 1. - mx) / max(mx, 1e-4))) * (-1. / mix(8., 5., uSharp)); vec3 o = sat(((b + d + f + h) * w + e) / (1. + 4. * w)); col = o / max(1. - o, 1e-3);
  }
#endif
#ifdef TILT
  float k = coc(uv); if (k > .01) col = mix(col, texture2D(tBlur, uv).rgb, smoothstep(.02, .30, k));
#endif
  if (uThermal > .001) { vec3 th = thermalPic(uv); if (uThermal > .995) { gl_FragColor = vec4(mix(th, vec3(1.), sat(uFlash)) * (1. - .5 * dot(c, c) * 2.), 1.); return; } col = mix(col, pow(th, vec3(2.2)) * 1.4, uThermal); }
  col *= uExposure * (1. + rim * 1.6); col += texture2D(tBloom, uv).rgb * uBloom;
  // --- derecelendirme (sahne-doğrusal)
  col *= mix(uWb, vec3(1.03, 1., .93), uUg); float l = lumi(col);
  col = mix(col, l * vec3(.62, .84, 1.25), uNight * (1. - uUg) * (1. - smoothstep(.02, .55, l)));      // Purkinje: karanlıkta çubuk hücre mavisi
  col = mix(col, vec3(l) * vec3(1.02, 1., .97), .55 * uSuppress * smoothstep(.10, .75, length(c)) + .30 * uPaused);
  col += uFlash * uFlash * vec3(3.4, 3.0, 2.5) * (.6 + .4 * (1. - dot(c, c))) + col * uFlash * 4.;
  col = agxGrade(col, mix(uSlope, vec3(1.02, 1., .97), uUg), uOffset, uPower, uSat);
  // --- ton ayrımı: gölgeye soğuk, ışığa sıcak (parlaklık korunur)
  l = lumi(col); vec3 st = mix(uShadowTint, vec3(-.004, -.004, .004), uUg), ht = mix(uHighTint, vec3(.030, .010, -.020), uUg); float sh = (1. - l) * (1. - l) * smoothstep(0., .14, l), hi = l * l * (1. - .4 * l);
  col += (st - lumi(st)) * sh * uSplit * 1.25 + (ht - lumi(ht)) * hi * uSplit * 1.6;
  col = (col - uBlack) / (uWhite - uBlack);
  // --- vinyet, baskı nabzı, gren
  float r = length(c * vec2(mix(1., uAspect, .55), 1.)), v = smoothstep(.34, 1.02, r); col *= 1. - v * min(.92, uVignette + .22 * uUg + .12 * uPaused);
  col *= 1. - uSuppress * (.62 + .10 * sin(uT * 7.)) * smoothstep(.22, .74, r); col *= 1. - .12 * uPaused;
  l = lumi(sat(col)); float n = hash(gl_FragCoord.xy + fract(uT * 7.13) * 311.) + hash(gl_FragCoord.xy * .5 + fract(uT * 5.37) * 173.) - 1.; col += n * (uGrain * (.35 + 1.3 * (1. - l) * smoothstep(0., .25, l)) + .0022);
  gl_FragColor = vec4(sat(col), 1.);
}`;
