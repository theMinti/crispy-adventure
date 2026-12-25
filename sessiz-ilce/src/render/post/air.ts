// "Hava" geçişi (düşük çözünürlük): alçak sis katmanı + güneş huzmesi + sisin içinde yanan lambalar, tek ışın yürüyüşünde.
// Çıkış: rgb = saçılan ışık, a = geçirgenlik. Birleştirme derinliğe duyarlı büyütür.
import { COMMON } from './common';

export const AIR_FRAG = COMMON + /* glsl */`
varying vec2 vUv; uniform sampler2D tDepth, uNoise, uLight, uVis; uniform mat4 uInvVP; uniform vec3 uCam, uSunDir, uSunL, uAmbL; uniform vec4 uMist /* alçak yoğunluk, yaygın yoğunluk, alçak düşüş, tepe m */, uVisRect; uniform vec2 uDrift; uniform float uN, uLightK, uT, uPhaseG, uPatch;
#ifdef SHAFTS
uniform highp sampler2DShadow tShadow; uniform mat4 uShadowM;
float lit(vec3 p){ vec4 s = uShadowM * vec4(p, 1.); s.xyz /= s.w; vec2 e = step(vec2(0.), s.xy) * step(s.xy, vec2(1.)); return e.x * e.y < .5 || s.z > 1. ? 1. : texture(tShadow, s.xyz); }
#else
float lit(vec3 p){ return 1.; }
#endif
// Üstel yükseklik yoğunluğunun ışın boyunca kapalı çözümü. Kaynak: Inigo Quilez, "Better fog" https://iquilezles.org/articles/fog/
// (formül lygia lighting/raymarch/fog.glsl 'raymarchHeightFog' üzerinden okundu). Uyarlama: bütün ışın yerine adım aralığına uygulanır, böylece araya gürültü ve gölge girebilir.
float heightOD(float y0, float dy, float t, float k){ float a = dy * k; return exp(-max(y0, 0.) * k) * (abs(a * t) < 1e-3 ? t : (1. - exp(-t * a)) / a); }
float vis(vec2 xz){ vec2 u = (xz - uVisRect.xy) / uVisRect.z; vec2 e = step(vec2(0.), u) * step(u, vec2(1.)); return mix(1., texture2D(uVis, u).r * e.x * e.y, uVisRect.w); }
/* sokaktan akan parçalı sis: iki ölçek, rüzgârla kayan, yükseklikte yana yatan */
float wisps(vec3 p){
  vec2 q = p.xz + p.y * vec2(1.7, -1.1); float a = texture2D(uNoise, (q - uDrift) * .013).r, b = texture2D(uNoise, (q - uDrift * 1.6) * .041 + a * .11).r, c = texture2D(uNoise, (q - uDrift * 2.3) * .12 + b * .2).g;
  float n = a * .55 + b * .32 + c * .13; return mix(1., pow(smoothstep(.38, .64, n), 1.4) * 2.6, uPatch);
}
void main(){
  float d = texture2D(tDepth, vUv).r; vec4 w = uInvVP * vec4(vec3(vUv, d) * 2. - 1., 1.); vec3 wp = w.xyz / w.w, rd = wp - uCam; float t1 = length(rd); rd /= t1;
  float down = -rd.y, t0 = down > 1e-3 ? (uCam.y - uMist.w) / down : 0.; t0 = max(t0, t1 - 60.);
  if (t1 <= t0 || uMist.x + uMist.y < 1e-5) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  float dt = (t1 - t0) / float(STEPS), T = 1.; vec3 S = vec3(0.); float j = ign(gl_FragCoord.xy);
  // Henyey–Greenstein; eğik bakışta huzme kaybolmasın diye tabanlı
  float mu = dot(rd, uSunDir), g = uPhaseG, ph = .45 + .9 * (1. - g * g) / pow(max(1. + g * g - 2. * g * mu, .02), 1.5);
  for (int i = 0; i < STEPS; i++) {
    float a = t0 + dt * float(i); vec3 p0 = uCam + rd * a, p = p0 + rd * dt * j; p.y = max(p.y, .02);
    vec4 L = texture2D(uLight, p.xz / uN); float open = smoothstep(.12, .7, L.a);
    float od = (uMist.x > 0. ? uMist.x * wisps(p) * heightOD(p0.y, rd.y, dt, uMist.z) : 0.) + uMist.y * heightOD(p0.y, rd.y, dt, .11); od *= mix(.06, 1., open);
    if (od < 1e-5) continue;
    vec3 E = uAmbL * mix(.35, 1., open) + uSunL * ph * lit(p) * open + L.rgb * uLightK * 1.15 * exp(-max(p.y - 3., 0.) * .4);
    float v = vis(p.xz); E = mix(mix(vec3(lumi(E)), E, .4) * vec3(.36, .4, .47), E, v);        // görüş dışında sis de solar
    float k = exp(-od); S += T * (1. - k) * E; T *= k;
  }
  gl_FragColor = vec4(S, T);
}`;

/** 3×3 derinliğe duyarlı yumuşatma: yürüyüşteki titreme desenini siler, bina kenarından taşırmaz. (Bu proje için yazıldı.) */
export const AIR_BLUR_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tAir, tDepth; uniform vec2 uTexel, uNF;
float z(vec2 u){ float d = texture2D(tDepth, u).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
void main(){ float c = z(vUv); vec4 s = vec4(0.); float w = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = vUv + vec2(float(x), float(y)) * uTexel * 1.35; float k = exp(-abs(z(u) - c) * 1.2) + 1e-4; s += texture2D(tAir, u) * k; w += k; } gl_FragColor = s / w; }`;
