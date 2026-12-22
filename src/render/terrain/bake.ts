// Döşenebilir prosedürel malzeme dizisi: ilk çizimde GPU'da bir kez pişirilir (12 katman).
// A: ton, ikincil maske, oyuk (kavite), yükseklik   B: teğet normal xy, pürüzlülük, boş
// Gürültü, voronoi, ot sapı, çatlak ve bel izi fonksiyonları bu proje için yazıldı.
import * as THREE from 'three';

export const L = { Grass: 0, Dirt: 1, Mud: 2, Asphalt: 3, Concrete: 4, Sand: 5, Gravel: 6, Field: 7, Rubble: 8, Clay: 9, Plank: 10, Snow: 11 } as const;
export const LAYERS = 12;
/** Katman başına: döşeme boyu (m), kabartma genliği (m, abartılı) */
export const TILE = [5.5, 6.5, 7, 6, 7, 6.5, 4.5, 6, 6, 3, 3.6, 8];
const AMP = [0.085, 0.10, 0.09, 0.03, 0.016, 0.055, 0.085, 0.12, 0.24, 0.10, 0.05, 0.10];

const NOISE = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; out vec4 o; uniform int uL; uniform vec2 uPx; uniform float uAmp;
uint hu(uvec2 q){ uint h = q.x * 374761393u + q.y * 668265263u; h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u; h *= 2246822519u; return h ^ (h >> 13u); }
float h1(vec2 p, float s){ return float(hu(uvec2(ivec2(p) + ivec2(1000 + int(s) * 131, 1000 + int(s) * 57))) >> 8u) / 16777216.; }
vec4 h4(vec2 p, float s){ return vec4(h1(p, s), h1(p, s + 11.), h1(p, s + 23.), h1(p, s + 37.)); }
float vn(vec2 p, vec2 per, float s){ vec2 i = floor(p), f = p - i; f = f*f*f*(f*(f*6.-15.)+10.); vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h1(a, s), h1(vec2(b.x, a.y), s), f.x), mix(h1(vec2(a.x, b.y), s), h1(b, s), f.x), f.y); }
float fb2(vec2 uv, vec2 per, int oct, float s){ float v = 0., a = .5, n = 0.; for (int i = 0; i < oct; i++) { v += a * vn(uv * per, per, s + float(i) * 3.); n += a; per *= 2.; a *= .5; } return v / n; }
float fb(vec2 uv, float per, int oct, float s){ return fb2(uv, vec2(per), oct, s); }
struct V { float d; float e; vec2 r; vec4 id; };
/** periyodik voronoi: d = merkeze uzaklık, e = kenara uzaklık, r = merkeze vektör */
V vor(vec2 uv, float per, float s){ vec2 p = uv * per, i = floor(p), f = p - i; V v; v.d = 9.; vec2 mg = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec4 h = h4(mod(i + g, per), s); vec2 r = g + .1 + h.xy * .8 - f; float d = dot(r, r); if (d < v.d) { v.d = d; v.r = r; v.id = h.zwxy; mg = g; } }
  v.e = 9.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(x, y); vec4 h = h4(mod(i + g, per), s); vec2 r = g + .1 + h.xy * .8 - f; vec2 q = r - v.r; if (dot(q, q) > 1e-5) v.e = min(v.e, dot(.5 * (v.r + r), normalize(q))); }
  v.d = sqrt(v.d); return v; }
/** saçılmış saplar: x = yükseklik, y = ton, z = kuruluk */
vec3 blades(vec2 uv, float per, float s, float dens, float len, float wid, float align){ vec2 p = uv * per, i = floor(p), f = p - i; vec3 b = vec3(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per); vec4 h = h4(c, s), k = h4(c, s + 50.); if (k.x > dens) continue;
    float a = mix(h.z, vn(c / per * 5., vec2(5.), s + 9.), align) * 6.2832, l = len * (.55 + .45 * h.w); vec2 d = f - g - h.xy; d = vec2(d.x * cos(a) + d.y * sin(a), -d.x * sin(a) + d.y * cos(a));
    float t = d.x / l; if (abs(t) > 1.) continue; float w = wid * (1. - t * t * .85), m = smoothstep(w, w * .35, abs(d.y + (k.y - .5) * .5 * t * t * l)); float q = m * (.35 + .65 * k.z) * (1. - .35 * t * t); if (q > b.x) b = vec3(q, k.w, fract(k.z * 7.13)); }
  return b; }
float stones(V v, float lo, float hi){ float r = mix(lo, hi, v.id.x); float a = atan(v.r.y, v.r.x); r *= 1. + .16 * sin(a * 3. + v.id.y * 6.3) + .08 * sin(a * 5. + v.id.x * 9.); return smoothstep(r, r * .45, v.d); }
/** ton, maske, pürüzlülük, yükseklik */
vec4 layer(vec2 uv){
  if (uL == 0) { // çim dokusu
    float g = fb(uv, 6., 4, 1.); vec3 b = vec3(0.); for (int k = 0; k < 5; k++) { vec3 c = blades(uv, 24. + float(k) * 5., float(k) * 71. + 5., .95, .95, .125, .45); c.x *= .55 + .45 * float(k) / 4.; if (c.x > b.x) b = c; }
    float cl = fb(uv + .37, 13., 3, 2.); return vec4(clamp(.06 + b.x * .5 + b.y * .26 * b.x + (g - .5) * .35 + (cl - .5) * .75, 0., 1.), step(.78, b.z) * smoothstep(.2, .5, b.x) * .8, .95, clamp(g * .2 + cl * .3 + b.x * .55, 0., 1.)); }
  if (uL == 1) { // toprak: kesek + çakıl
    vec2 w = uv + (vec2(fb(uv, 9., 3, 40.), fb(uv, 9., 3, 44.)) - .5) * .05; float g = fb(uv, 5., 5, 3.); V a = vor(w, 17., 4.), b = vor(w, 38., 6.), c = vor(uv, 34., 8.);
    float cl = a.id.x > .45 ? smoothstep(.55, .05, a.d) * a.id.y : 0., c2 = b.id.x > .35 ? smoothstep(.5, .1, b.d) * b.id.y : 0., st = c.id.y > .985 - .34 * smoothstep(.45, .7, fb(uv + .6, 4., 3, 9.)) ? stones(c, .13, .40) : 0.;
    return vec4(clamp(g * .85 + cl * .22 + c2 * .14 - .08, 0., 1.), st * (.35 + .5 * c.id.z), .95, clamp(g * .42 + cl * .3 + c2 * .16 + st * .3, 0., 1.)); }
  if (uL == 2) { // çamur: yoğrulmuş, içi su tutan çukurlar
    vec2 w = uv + (vec2(fb(uv, 4., 3, 50.), fb(uv, 4., 3, 54.)) - .5) * .16; float a = fb(w, 5., 4, 12.), r = 1. - abs(2. * fb(w + .3, 7., 3, 14.) - 1.); V v = vor(w, 11., 15.); float l = smoothstep(.6, .1, v.d) * v.id.x;
    float h = a * .5 + r * r * .28 + l * .22; return vec4(clamp(h * .9 + fb(uv, 40., 2, 17.) * .2 - .1, 0., 1.), 1. - smoothstep(.36, .5, h), .7, h); }
  if (uL == 3) { // asfalt: agrega, çatlak, yama
    float g = fb(uv, 5., 4, 20.), f = vn(uv * 150., vec2(150.), 21.) * .5 + vn(uv * 260., vec2(260.), 22.) * .5; vec2 w = uv + (vec2(fb(uv, 12., 4, 60.), fb(uv, 12., 4, 64.)) - .5) * .11; V a = vor(w, 4., 23.), b = vor(w, 19., 24.);
    float big = smoothstep(.026, .006, a.e) * smoothstep(.42, .58, fb(uv + .2, 4., 3, 25.)), al = smoothstep(.085, .02, b.e) * smoothstep(.56, .68, fb(uv, 5., 2, 26.)); float ck = max(big, al * .85);
    V p = vor(uv + (w - uv) * .2, 3., 27.); float patchy = p.id.x > .62 ? 1. : 0., seam = p.id.x > .62 ? smoothstep(.03, .012, p.e) : 0.;
    return vec4(clamp(.3 + g * .42 + (f - .5) * .5 - patchy * .2 - seam * .22, 0., 1.), ck, .9 - patchy * .1, clamp(.62 + (f - .5) * .34 + patchy * .1 - ck * .62 - smoothstep(.66, .8, g) * .3, 0., 1.)); }
  if (uL == 4) { // beton: leke, gözenek, kılcal çatlak
    float g = fb(uv, 4., 5, 30.), f = vn(uv * 190., vec2(190.), 31.); vec2 w = uv + (vec2(fb(uv, 10., 4, 70.), fb(uv, 10., 4, 74.)) - .5) * .13; V a = vor(w, 3., 33.), pt = vor(uv, 44., 34.); float ck = smoothstep(.022, .006, a.e) * smoothstep(.42, .55, fb(uv, 3., 2, 35.)); float pit = pt.id.x > .8 ? smoothstep(.2, .1, pt.d) : 0.;
    return vec4(clamp(.25 + g * .5 + (f - .5) * .22 - pit * .3, 0., 1.), clamp(ck + smoothstep(.55, .78, fb(uv + .4, 5., 4, 36.)) * .45, 0., 1.), .82, clamp(.7 + (f - .5) * .2 + (g - .5) * .2 - ck * .6 - pit * .45, 0., 1.)); }
  if (uL == 5) { // kum: rüzgâr dalgacığı
    float w = fb(uv, 3., 4, 41.), a = smoothstep(.26, .54, fb(uv + .5, 4., 3, 42.)); float ph = uv.y * 21. + uv.x * 4. + (w - .5) * 7.; float q = fract(ph); float r = q < .68 ? q / .68 : (1. - q) / .32; r = r * r * (3. - 2. * r); float g = vn(uv * 230., vec2(230.), 43.);
    return vec4(clamp(.36 + w * .3 + r * a * .24 + (g - .5) * .24, 0., 1.), step(.86, g) * .7, .92, clamp(.3 + r * a * .5 + (w - .5) * .3 + (g - .5) * .1, 0., 1.)); }
  if (uL == 6) { // çakıl
    V a = vor(uv, 19., 45.), b = vor(uv, 34., 46.); float s = stones(a, .3, .58), t = stones(b, .3, .55) * .6; float h = max(s, t), id = s > t ? a.id.y : b.id.y; return vec4(clamp(h * .35 + id * .65 * step(.05, h), 0., 1.), step(.8, fract(id * 5.3)) * step(.1, h), .85, h); }
  if (uL == 7) { // sürülmüş toprak + anız
    float g = fb(uv, 7., 4, 80.); V a = vor(uv + (g - .5) * .06, 20., 81.), b = vor(uv, 42., 82.); float cl = smoothstep(.62, .08, a.d) * (.35 + .65 * a.id.x), c2 = smoothstep(.55, .1, b.d) * b.id.x; vec3 s = blades(uv, 26., 83., .5, .85, .055, .2);
    float h = g * .25 + cl * .5 + c2 * .22; return vec4(clamp(.1 + h * .8 + (g - .5) * .3, 0., 1.), smoothstep(.3, .6, s.x) * (1. - .5 * s.y), .96, clamp(max(h, s.x * .75), 0., 1.)); }
  if (uL == 8) { // moloz: eğik düzlemli kırık parçalar
    vec2 w = uv + (vec2(fb(uv, 14., 2, 90.), fb(uv, 14., 2, 91.)) - .5) * .03; V a = vor(w, 13., 92.), b = vor(w, 27., 93.), c = vor(uv, 60., 94.); float du = fb(uv, 6., 4, 95.);
    float ha = a.id.x > .42 ? smoothstep(.03, .09, a.e) * clamp(.35 + a.id.x * .5 + dot(a.r, a.id.yz - .5) * .9, 0., 1.) : 0., hb = b.id.x > .3 ? smoothstep(.04, .12, b.e) * clamp(.15 + b.id.x * .35 + dot(b.r, b.id.yz - .5) * .6, 0., 1.) : 0., hc = smoothstep(.45, .1, c.d) * .16;
    float h = max(max(ha, hb), hc + du * .12), id = ha >= hb ? a.id.y : b.id.y; float on = step(.18, h); return vec4(clamp(mix(du * .6, .25 + id * .6, on) + h * .15, 0., 1.), on * step(.80, fract(id * 7.7 + a.id.z)), .9, h); }
  if (uL == 9) { // siper duvarı: bel izleri (u yatay, v düşey)
    float g = fb(uv, 6., 4, 100.); vec2 p = vec2(uv.x * 14. + (vn(uv * vec2(7., 14.), vec2(7., 14.), 101.) - .5) * .5, uv.y * 5.); float col = floor(p.x); p.y += h1(vec2(mod(col, 14.), 3.), 102.); vec2 c = vec2(mod(col, 14.), mod(floor(p.y), 5.)); vec4 k = h4(c, 103.); vec2 f = fract(p);
    float sc = 4. * f.x * (1. - f.x); sc = 1. - .75 * sc * (.5 + .5 * k.x); float lip = smoothstep(.86, 1., f.y) * .3; V s = vor(uv, 17., 104.); float st = s.id.x > .90 ? stones(s, .12, .34) : 0.; float ly = fb2(uv, vec2(2., 13.), 3, 105.);
    vec3 rt = blades(uv, 9., 106., .22, .9, .03, 0.); float h = clamp(sc * .55 + g * .28 + lip + st * .35 + rt.x * .2, 0., 1.); return vec4(clamp(.12 + ly * .55 + g * .3 + sc * .12 - lip * .3 + (k.y - .5) * .16, 0., 1.), max(st * .55, rt.x * .4), .92, h); }
  if (uL == 10) { // ızgara tahta (u = siper boyunca, tahtalar v boyunca)
    float n = 18.; float x = uv.x * n, i = floor(x), f = x - i; vec4 k = h4(vec2(mod(i, n), 1.), 110.); float gap = smoothstep(.0, .05, f) * smoothstep(.86, .81, f); float br = k.w > .84 ? smoothstep(.02, .0, abs(uv.y - k.x) - .12 * k.y - .02 * vn(vec2(f * 6., i), vec2(64.), 5.)) : 0.; gap *= 1. - br;
    float gr = fb2(vec2(uv.x, uv.y), vec2(n * 5., 5.), 3, 112.); float nail = smoothstep(.09, .05, length(vec2(f - .42, (fract(uv.y * 4. + .5) - .5) * 5.))); return vec4(clamp(.15 + k.x * .45 + (gr - .5) * .55 - nail * .4, 0., 1.), 1. - gap, .85, clamp(gap * (.7 + k.z * .2 + (gr - .5) * .25), 0., 1.)); }
  // kar: rüzgâr kabuğu
  float a = fb2(uv, vec2(3., 7.), 4, 120.), r = 1. - abs(2. * fb2(uv + a * .08, vec2(4., 11.), 3, 121.) - 1.), g = vn(uv * 240., vec2(240.), 122.); return vec4(clamp(.5 + (a - .5) * .5 + (g - .5) * .3, 0., 1.), step(.93, g), .75, clamp(a * .6 + r * r * .4, 0., 1.));
}`;
const FS_EVAL = NOISE + `void main(){ o = layer(fract(vUv)); }`;
const FS_OUT = /* glsl */`precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform float uAmp; uniform int uPass, uSz;
float H(ivec2 p){ return texelFetch(uT, (p + uSz) % uSz, 0).w; }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec4 e = texelFetch(uT, p, 0);
  if (uPass == 0) { int r = max(3, uSz / 90); float a = 0.; for (int i = 0; i < 12; i++) { float t = float(i) * .5236; vec2 d = vec2(cos(t), sin(t)); a += H(p + ivec2(d * float(r))) + H(p + ivec2(d * float(r) * 2.4)); } o = vec4(e.xy, clamp(.62 + (e.w - a / 24.) * 1.7, 0., 1.), e.w); }
  else { vec2 g = vec2(H(p + ivec2(1, 0)) - H(p - ivec2(1, 0)), H(p + ivec2(0, 1)) - H(p - ivec2(0, 1))) * uAmp * float(uSz) * .5; vec3 n = normalize(vec3(-g, 1.)); o = vec4(n.xy * .5 + .5, e.z, 1.); } }`;
const VS = /* glsl */`in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

export class MaterialBake {
  A: THREE.WebGLArrayRenderTarget; B: THREE.WebGLArrayRenderTarget; done = false;
  constructor(readonly size = 512) {
    const mk = () => { const r = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); r.texture.mipmapsAutoUpdate = false; return r; };
    this.A = mk(); this.B = mk();
  }
  /** Çizim sırasında (onBeforeRender) bir kez çağrılır. */
  run(r: THREE.WebGLRenderer): void {
    if (this.done) return; this.done = true; const n = this.size;
    const tmp = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const M = (fs: string, u: Record<string, THREE.IUniform>) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const e = M(FS_EVAL, { uL: { value: 0 }, uPx: { value: new THREE.Vector2() }, uAmp: { value: 1 } }), o = M(FS_OUT, { uT: { value: tmp.texture }, uAmp: { value: 1 }, uPass: { value: 0 }, uSz: { value: n } });
    const mesh = new THREE.Mesh(g, e); mesh.frustumCulled = false; const sc = new THREE.Scene(); sc.add(mesh); const cam = new THREE.Camera();
    withTarget(r, () => {
      for (let l = 0; l < LAYERS; l++) {
        e.uniforms.uL.value = l; o.uniforms.uAmp.value = AMP[l] / TILE[l]; mesh.material = e; r.setRenderTarget(tmp); r.render(sc, cam); mesh.material = o;
        for (let p = 0; p < 2; p++) { const t = p ? this.B : this.A; t.texture.mipmapsAutoUpdate = l === LAYERS - 1; o.uniforms.uPass.value = p; r.setRenderTarget(t, l); r.render(sc, cam); }
      }
    });
    g.dispose(); e.dispose(); o.dispose(); tmp.dispose();
  }
  dispose(): void { this.A.dispose(); this.B.dispose(); }
}
/** Çizim ortasında başka hedefe güvenli çizim (three Reflector örneğindeki sıra). */
export function withTarget(r: THREE.WebGLRenderer, fn: () => void): void {
  const t = r.getRenderTarget(), f = r.getActiveCubeFace(), m = r.getActiveMipmapLevel(), xr = r.xr.enabled, sh = r.shadowMap.autoUpdate, ac = r.autoClear, tm = r.toneMapping; r.xr.enabled = false; r.shadowMap.autoUpdate = false; r.autoClear = false; r.toneMapping = THREE.NoToneMapping;
  fn(); r.xr.enabled = xr; r.shadowMap.autoUpdate = sh; r.autoClear = ac; r.toneMapping = tm; r.setRenderTarget(t, f, m);
}
