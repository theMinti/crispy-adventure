// Son-işlem GLSL'leri.
export const FS_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }';
const COMMON = /* glsl */`
#define sat1(x) clamp(x, 0., 1.)
varying vec2 vUv;
float lumi(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }   // Jorge Jimenez, "interleaved gradient noise" (genel teknik; three.js shadowmap chunk'ında da var, MIT)
`;
export const COPY_FRAG = 'varying vec2 vUv; uniform sampler2D tMap; void main(){ gl_FragColor = texture2D(tMap, vUv); }';

/** ½ çöz. parlaklık süzgeci: 4 örnek + Karis ağırlığı + yumuşak eşik. (Özgün; Karis ağırlığı genel teknik.) */
export const BRIGHT_FRAG = COMMON + /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThr, uExposure;
void main(){ vec3 s = vec3(0.); float w = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.) * uTexel; vec3 c = min(texture2D(tMap, vUv + o).rgb * uExposure, vec3(24.)); float k = 1. / (1. + lumi(c)); s += c * k; w += k; }
  s /= w; float l = max(s.r, max(s.g, s.b)), kn = uThr * .5, q = clamp(l - uThr + kn, 0., 2. * kn); q = q * q / (4. * kn + 1e-4); gl_FragColor = vec4(s * max(q, l - uThr) / max(l, 1e-4), 1.); }`;

// ── Alan derinliği ── ince mercek dairesi; odak çevresinde (uRange) ürün boydan boya net. Sonuç ½ çöz. piksel, işaret: + arkada, − önde.
const COC = /* glsl */`
uniform sampler2D tDepth; uniform float uNear, uFar, uFocus, uRange, uGain, uMaxR;
float viewZ(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
float cocOf(float z){ float a = uFocus + uRange, b = max(uFocus - uRange, uFocus * .45); float c = z > a ? (z - a) / z : z < b ? (z - b) / z * .8 : 0.; return clamp(c * uGain, -uMaxR * .6, uMaxR); }
`;
/** ½ çöz. renk + CoC (alfa): dört derinlik örneğinden en arkadakini seçer, ona benzemeyenleri renge katmaz → ürün kenarı arka plana sızmaz. (Özgün.) */
export const DOF_PRE_FRAG = COMMON + COC + /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel;
void main(){ vec4 c; vec2 o[4]; o[0] = vec2(-.5); o[1] = vec2(.5, -.5); o[2] = vec2(-.5, .5); o[3] = vec2(.5); float best = -1e3;
  for (int i = 0; i < 4; i++) { c[i] = cocOf(viewZ(texture2D(tDepth, vUv + o[i] * uTexel).r)); best = max(best, c[i]); }
  vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec3 x = min(texture2D(tMap, vUv + o[i] * uTexel).rgb, vec3(14.)); float k = (1. - smoothstep(.4, 1.6, abs(c[i] - best))) / (1. + lumi(x) * .35) + 1e-4; s += x * k; w += k; }
  gl_FragColor = vec4(s / w, best); }`;
/** 8 piksellik karolarda en büyük |CoC|; ikinci kullanımda 5×5 komşuya yayar (örnekleme yarıçapını yalnız gereken yerde büyütmek için). (Özgün uygulama; karo-maksimum genel teknik.) */
export const DOF_TILE_FRAG = COMMON + /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel;
void main(){ float m = 0.;
#ifdef DILATE
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float v = texture2D(tMap, vUv + vec2(x, y) * uTexel).r; m = max(m, abs(x) + abs(y) > 3 ? v * .5 : v); }
#else
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) m = max(m, abs(texture2D(tMap, vUv + (vec2(x, y) * 2. - 3.) * uTexel).a));
#endif
  gl_FragColor = vec4(m); }`;
/** Altın açı diskiyle toplama.
 * Temel: Dennis Gustafsson, "Bokeh depth of field in a single pass" (tuxedolabs blog, 2018); lygia sample/dof.glsl uyarlaması (Prosperity 3.0, yalnız ticari olmayan).
 * Değişenler: ½ çöz. + karo yarıçapı, eş alanlı sarmal, net pikselde "arka planı içeri uzatma" (halesiz büyütme), ayrı ön-plan katmanı (alfa). */
export const DOF_GATHER_FRAG = COMMON + /* glsl */`
uniform sampler2D tMap, tTile; uniform vec2 uTexel;
void main(){ vec4 c0 = texture2D(tMap, vUv); float R = texture2D(tTile, vUv).r; if (R < .35) { gl_FragColor = vec4(c0.rgb, 0.); return; } R += .75;
  bool inF = abs(c0.a) < .5; vec3 bg = c0.rgb * (inF ? .002 : 1.), fg = vec3(0.); float wb = inF ? .002 : 1., wf = 0.; if (c0.a < -.5) { fg = c0.rgb; wf = 1.; }
  float ph = ign(gl_FragCoord.xy) * 6.2831853; vec2 a = vec2(cos(ph), sin(ph));
  for (int i = 0; i < SAMPLES; i++) { a = mat2(-.7373688, .6754902, -.6754902, -.7373688) * a; float d = sqrt((float(i) + .5) / float(SAMPLES)) * R; vec4 s = textureLod(tMap, vUv + a * d * uTexel, 0.);
    if (s.a < -.35) { float k = smoothstep(d - .75, d + .75, -s.a); fg += s.rgb * k; wf += k; }
    else { float r = s.a; if (!inF && s.a > c0.a) r = min(r, max(c0.a, 0.) * 2.); float k = smoothstep(d - .75, d + .75, r); bg += s.rgb * k; wb += k; } }
  float fa = sat1(wf / float(SAMPLES) * 2.6) * step(.01, wf); if (c0.a < -.5) fa = 1.; bg /= wb; fg /= max(wf, 1e-3); gl_FragColor = vec4(inF && fa > 0. ? mix(fg, bg, sat1(1. - fa) * step(.01, wb - .002) * .5) : mix(bg, fg, fa), fa); }`;
/** Dönen örnek gürültüsünü siler: 3×3, yalnız bulanık piksellerde. */
export const DOF_FILL_FRAG = COMMON + /* glsl */`
uniform sampler2D tMap, tTile; uniform vec2 uTexel;
void main(){ vec4 s = texture2D(tMap, vUv) * 4.; float k = smoothstep(.5, 2.5, texture2D(tTile, vUv).r); vec4 e = s * .25;
  s += (texture2D(tMap, vUv + vec2(uTexel.x, 0.)) + texture2D(tMap, vUv - vec2(uTexel.x, 0.)) + texture2D(tMap, vUv + vec2(0., uTexel.y)) + texture2D(tMap, vUv - vec2(0., uTexel.y))) * 2.;
  s += texture2D(tMap, vUv + uTexel) + texture2D(tMap, vUv - uTexel) + texture2D(tMap, vUv + vec2(uTexel.x, -uTexel.y)) + texture2D(tMap, vUv + vec2(-uTexel.x, uTexel.y)); gl_FragColor = mix(e, s / 16., k); }`;
/** Tam çöz. birleştirme: arka plan payı pikselin kendi derinliğinden (keskin silüet), ön plan payı yayılmış alfadan. */
export const DOF_MIX_FRAG = COMMON + COC + /* glsl */`
uniform sampler2D tMap, tBlur;
void main(){ vec4 c = texture2D(tMap, vUv), b = texture2D(tBlur, vUv); float k = cocOf(viewZ(texture2D(tDepth, vUv).r)); gl_FragColor = vec4(mix(c.rgb, b.rgb, max(smoothstep(.25, 1.3, abs(k)), b.a)), 1.); }`;

/** Bloom + pozlama + ton eşleme + renk derecesi + vinyet + gren → ekran-sRGB (RGBA8). */
export const FINAL_FRAG = COMMON + /* glsl */`
uniform sampler2D tMap, tBloom; uniform float uBloom, uExposure, uSat, uCon, uVig, uGrain, uTime, uAspect; uniform vec3 uWb, uShT, uHiT; uniform vec2 uTexel;
// ACES (Narkowicz/Hill uyarlaması), AgX ve Khronos Neutral: three.js tonemapping_pars_fragment (MIT; kaynakları chunk içinde yazılı).
#include <tonemapping_pars_fragment>
vec3 film(vec3 c){
#if TM == 0
  return ACESFilmicToneMapping(c);
#elif TM == 1
  return AgXToneMapping(c * 1.25);
#elif TM == 2
  return NeutralToneMapping(c);
#else
  // Yemek karışımı: ACES'in doygun orta tonu + AgX'in yanmayan, renk kaydırmayan parlakları. (Özgün karışım.)
  vec3 a = ACESFilmicToneMapping(c * .92), b = AgXToneMapping(c * 1.5); float l = lumi(c); return mix(a, b, .30 + .35 * smoothstep(.45, 1.8, l));
#endif
}
vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){
  vec3 c = texture2D(tMap, vUv).rgb;
#ifdef SHARP
  { vec3 n = texture2D(tMap, vUv + vec2(uTexel.x, 0.)).rgb + texture2D(tMap, vUv - vec2(uTexel.x, 0.)).rgb + texture2D(tMap, vUv + vec2(0., uTexel.y)).rgb + texture2D(tMap, vUv - vec2(0., uTexel.y)).rgb; vec3 e = c / (1. + c), m = n * .25 / (1. + n * .25), o = clamp(e + (e - m) * .28, min(e, m) * .92, max(e, m) * 1.04); c = max(o / max(1. - o, .02), 0.); }
#endif
  c = c * uExposure + texture2D(tBloom, vUv).rgb * uBloom; vec2 q = (vUv - .5) * vec2(mix(1., uAspect, .5), 1.); c *= uWb * (1. - uVig * smoothstep(.30, 1.05, length(q)));
  c = enc(sat1(film(c)));
  float l = lumi(c); c = mix(c, c * c * (3. - 2. * c), uCon - 1. + .0); l = lumi(c); float ch = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = l + (c - l) * (1. + (uSat - 1.) * (1.6 - ch));   // canlılık: soluk renge daha çok
  float sh = (1. - l) * (1. - l) * smoothstep(0., .12, l), hi = l * l; c += uShT * sh + uHiT * hi;
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.13) * 311., vec2(12.9898, 78.233))) * 43758.5453) + ign(gl_FragCoord.xy + fract(uTime * 3.7) * 97.) - 1.; c += n * (uGrain * (1.15 - l) + .0018); gl_FragColor = vec4(sat1(c), 1.);
}`;
