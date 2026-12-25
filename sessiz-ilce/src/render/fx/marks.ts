// Kalıcı yüzey izleri: kan, mermi deliği, is. Tek örneklenmiş çizim, sabit halka tampon (en eskinin üstüne yazar).
// Atlas açılışta GPU'da bir kez pişirilir: R = işaretli mesafe (0.5 kenar), G = kalınlık / ikincil maske, B = yüzey pürüzü. Tümü bu proje için yazıldı.
import * as THREE from 'three';
import { env } from '../shared/env';
import { applyWorldFx } from '../shared/worldfx';

export const MARK_CAP = 1536; const COLS = 8, ROWS = 4, TILE = 160;
export const T = { splat: 0, spray: 8, pool: 16, drop: 19, smear: 22, run: 24, plaster: 26, wood: 28, metal: 29, glass: 30, scorch: 31 } as const; // atlas karosu
export const enum MK { blood, plaster, wood, metal, glass, scorch }

const BAKE = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uNoise;
float h(float n){ return fract(sin(n * 91.345 + 1.37) * 47453.5453); }
float smin(float a, float b, float k){ float q = max(k - abs(a - b), 0.) / k; return min(a, b) - q * q * k * .25; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
/* dir yönünde uzamış damla: kuyruk geriye doğru incelir */
float drop(vec2 p, vec2 c, float a, float r, float st){ vec2 q = rot(a) * (p - c); float b = length(q) - r; if (st > 1.3) { float L = r * st * 1.6, t = clamp(-q.x / L, 0., 1.); b = min(b, length(q + vec2(t * L, 0.)) - r * (.8 - .72 * t)); } return b; }
void main(){
  vec2 g = vUv * vec2(${COLS}., ${ROWS}.), id = floor(g), p = (fract(g) * 2. - 1.) * 1.06; float t = id.x + id.y * ${COLS}., s = t * 37.7 + 5.;
  vec4 n = texture(uNoise, p * .11 + t * .137), m = texture(uNoise, p * .43 + t * .271); vec2 w = (n.rg - .5) * .16 + (m.rg - .5) * .05;
  float d = 9., th = 0.; vec2 q = p + w;
  if (t < 8.) { // ışınsal sıçrama: loblu gövde + çevreye saçılan yuvarlak damlalar
    q = p + (n.rg - .5) * .34 + (m.rg - .5) * .1; for (int i = 0; i < 5; i++) { float k = s + float(i) * 9.1, a = h(k) * 6.283; d = smin(d, length(q - vec2(cos(a), sin(a)) * .2 * h(k + 1.)) - (.08 + .13 * h(k + 2.)), .12); }
    for (int i = 0; i < 64; i++) { float k = s + float(i) * 3.1, a = h(k) * 6.283, l = .2 + .72 * pow(h(k + .7), 1.5), r = (.007 + .05 * pow(h(k + 1.3), 3.2)) * (1.2 - .7 * l); d = smin(d, drop(p + w * .3, vec2(cos(a), sin(a)) * l, a, r, h(k + 1.9) < .45 ? 1. + 2.6 * h(k + 2.3) : 1.), .035); } th = .4;
  } else if (t < 16.) { // +x yönlü püskürme: yoğun kök, uzaklaştıkça seyrek ve ince
    q = p + (n.rg - .5) * .26 + (m.rg - .5) * .1; for (int i = 0; i < 4; i++) { float k = s + float(i) * 9.1; d = smin(d, length((q - vec2(-.66 + .3 * h(k), (h(k + 1.) - .5) * .2)) * vec2(.7, 1.2)) - (.05 + .09 * h(k + 2.)), .1); }
    for (int i = 0; i < 84; i++) { float k = s + float(i) * 2.7, a = (h(k) + h(k + .3) + h(k + .5) - 1.5) * (.5 + .35 * h(s)), l = .1 + pow(h(k + .7), 1.15) * 1.55, r = (.007 + .05 * pow(h(k + 1.3), 2.8)) * (1.2 - .45 * l); vec2 c = vec2(-.8, 0.) + vec2(cos(a), sin(a)) * l; if (abs(c.y) > .92 || c.x > .93) continue; d = smin(d, drop(p + w * .3, c, a, r, h(k + 1.9) < .7 ? 1. + 3.6 * h(k + 2.3) : 1.), .035); }
  } else if (t < 19.) { // göl: loblar
    q = p + (n.rg - .5) * .5 + (m.rg - .5) * .09; for (int i = 0; i < 7; i++) { float k = s + float(i) * 5.3, a = float(i) * .8976 + h(k) * .7; d = smin(d, length(q - vec2(cos(a), sin(a)) * (.16 + .26 * h(k + 1.))) - (.2 + .15 * h(k + 2.)), .22); } th = 1.;
  } else if (t < 22.) { // tek damla + uydular
    d = length(p + w * .5) - .42; float a0 = atan(p.y, p.x); d += .035 * sin(a0 * 7. + s) * sin(a0 * 3. + s * 2.); for (int i = 0; i < 9; i++) { float k = s + float(i) * 4.1, a = h(k) * 6.283, l = .52 + .36 * h(k + .7); d = min(d, drop(p, vec2(cos(a), sin(a)) * l, a, .025 + .05 * h(k + 2.), 1.6)); }
  } else if (t < 24.) { // sürüklenme
    float st = texture(uNoise, vec2(p.x * .05 + s, p.y * .55)).r; d = max(abs(p.y + w.y) - .34 + .1 * n.r, abs(p.x) - .84); d += (st - .46) * .9 * (.35 + .65 * smoothstep(-.8, .8, p.x)); th = -.35;
  } else if (t < 26.) { // duvarda akan: üstte sıçrama, altta süzülen çizgiler (−y aşağı)
    vec2 c0 = vec2(0., .5); d = length((q - c0) * vec2(.8, 1.1)) - .16; for (int i = 0; i < 30; i++) { float k = s + float(i) * 3.3, a = h(k) * 6.283, l = .08 + .4 * h(k + .7); d = smin(d, drop(p + w * .4, c0 + vec2(cos(a) * 1.5, sin(a)) * l, a, .014 + .045 * pow(h(k + 1.3), 2.), 1.5), .05); }
    for (int i = 0; i < 8; i++) { float k = s + float(i) * 7.7, x = (h(k) - .5) * .9, y0 = .5 + (h(k + 1.) - .5) * .3, L = (.3 + 1. * pow(h(k + 2.), 1.4)) * (1. - abs(x)), r = .013 + .016 * h(k + 3.); vec2 q2 = p - vec2(x + (texture(uNoise, vec2(p.y * .12, k)).r - .5) * .06, y0); float yy = clamp(q2.y, -L, 0.); d = smin(d, length(q2 - vec2(0., yy)) - r * (1. + .9 * smoothstep(-L + .12, -L, yy)), .03); }
  } else if (t < 28.) { // sıva deliği: köşeli kırık + çatlak
    float a0 = atan(p.y, p.x), r = length(p), f = (floor(a0 * 7. / 6.283 + h(s)) + .5) * 6.283 / 7.; d = r * (.86 + .2 * cos(a0 - f)) - (.42 + .24 * h(floor(a0 * 7. / 6.283) + s)) + (m.g - .5) * .2; th = smoothstep(.17, .11, r + (m.r - .5) * .06);
    for (int i = 0; i < 4; i++) { float a = h(s + float(i) * 3.) * 6.283; vec2 q2 = rot(a) * p; float c = abs(q2.y + (n.r - .5) * .22 * q2.x) - .016 * (1. - q2.x); if (q2.x > 0.) d = min(d, max(c, q2.x - .6 - .3 * h(s + float(i)))); }
  } else if (t < 29.) { // tahta: lif boyunca (x) yırtık
    float fb = texture(uNoise, vec2(p.x * .04 + .2, p.y * 1.1)).g, side = h(floor(p.y * 9.) + s); d = max(abs(p.y + w.y) - .2 - .1 * n.r, abs(p.x) - .16 - .62 * side * side) + (fb - .5) * .16; th = smoothstep(.17, .1, length(p * vec2(.75, 1.)) + (m.r - .5) * .16);
  } else if (t < 30.) { d = length(p) - .4 + (m.g - .5) * .16; th = smoothstep(.2, .15, length(p)); }
  else if (t < 31.) { // cam: yıldız çatlak
    float a0 = atan(p.y, p.x), r = length(p); d = r - .09; for (int i = 0; i < 9; i++) { float a = float(i) * .698 + h(s + float(i)) * .5; vec2 q2 = rot(a) * p; float c = abs(q2.y + (n.g - .5) * .12 * q2.x) - .011; if (q2.x > 0.) d = min(d, max(c, q2.x - .45 - .45 * h(s + float(i) * 2.))); } float sg = r * (.94 + .08 * cos(a0 * 9.)); d = min(d, abs(sg - .3) - .009); th = smoothstep(.1, .07, r); }
  else { d = (length(p) - .62 + (n.r - .5) * .9 + (m.r - .5) * .25) * .3; th = n.r; }
  d = max(d, length(max(abs(p) - .97, 0.)) + max(abs(p.x), abs(p.y)) - .985);
  o = vec4(clamp(.5 - d * 2.6, 0., 1.), t < 26. ? clamp(.5 + th * .5 + (n.r - .5) * .9, 0., 1.) : th, clamp(n.r * .55 + m.g * .45, 0., 1.), 1.);
}`;

const VERT_PARS = /* glsl */`attribute vec4 aD0, aD1; flat varying vec4 vD0; flat varying vec4 vD1; flat varying float vAge; uniform float uT;`;
const VERT_MAIN = /* glsl */`
vD0 = aD0; vD1 = aD1; vAge = uT - aD0.z; { float gr = aD0.w > 0. ? 1. - exp(-max(vAge, 0.) / aD0.w * 2.6) : 1.; float s = vAge < 0. ? 0. : mix(aD1.x, 1., gr); transformed.xy *= aD0.y == 0. && aD0.x >= ${T.run}. ? step(0., vAge) : s; }`;
const FRAG_PARS = /* glsl */`
flat varying vec4 vD0; flat varying vec4 vD1; flat varying float vAge; uniform sampler2D uMark; uniform float uWash; float mkWet, mkTh; vec2 mkG;
vec4 mk(vec2 q){ vec2 id = vec2(mod(vD0.x, ${COLS}.), floor(vD0.x / ${COLS}.)); return texture2D(uMark, (id + clamp(q * .5 + .5, .01, .99)) / vec2(${COLS}., ${ROWS}.)); }`;
/* vObj.xy: karo içi -1..1 */
const FRAG_COLOR = /* glsl */`
if (siCut(vWfx, 1.1) > siDither(gl_FragCoord.xy)) discard;
{ vec2 q = vObj.xy; vec4 m = mk(q); float sky = texture2D(uLight, vWfx.xz / uN).a, e = .012 + fwidth(m.r) * .9, kd = vD0.y, a = 0.; vec3 c = vec3(.5); mkWet = 0.; mkTh = 0.; mkG = vec2(0.);
  float up = smoothstep(.5, .8, vWn.y), sn = uSnow * sky * up;
  if (kd < .5) { // kan: kenar önce kurur, ortası uzun süre ıslak kalır
    float ed = .5; if (vD0.x >= ${T.run}.) ed = .5 + .5 * smoothstep(0., .22, (.5 - q.y * .5) - (.3 + vAge * .055 + m.b * .1)); // duvarda akma ilerler
    float th = clamp((m.r - ed) * 2.6, 0., 1.) * (.55 + .6 * m.g), dryT = vD0.x >= ${T.pool}. && vD0.x < ${T.drop}. ? 240. : 70.;
    a = smoothstep(ed - e, ed + e, m.r); float dry = clamp(vAge / dryT * 1.5 - th * 1.1 + (m.b - .5) * .3, 0., 1.) * (1. - .8 * uRain * sky);
    vec3 thin = vec3(.118, .0085, .0065), deep = vec3(.05, .0042, .0038), old = vec3(.036, .013, .009);
    c = mix(thin, deep, smoothstep(.05, .75, th)); c = mix(c, old, dry * .8); float ring = smoothstep(ed + .1, ed + .01, m.r); c *= 1. - .4 * ring * dry;
    a *= mix(.8, .97, smoothstep(0., .4, th)); mkTh = th; mkWet = (1. - dry) * smoothstep(.02, .3, th);
    c = mix(c, vec3(.42, .02, .014) * (1. - .6 * th), sn * .8); a = mix(a, max(a * .95, smoothstep(.3, .62, m.r + m.b * .12) * .55), sn); mkWet *= 1. - sn; // karda yayılır, parlak kalır
    vec2 dx = vec2(.02, 0.); mkG = vec2(mk(q + dx).r - mk(q - dx).r, mk(q + dx.yx).r - mk(q - dx.yx).r) * (1. - dry * .7) + (m.rb - .5) * .12;
    siRough = mix(.62, .13 + .1 * m.b, mkWet); a *= exp(-max(uWash - vD1.w, 0.) * .022 * sky);
  } else if (kd < 1.5) { a = smoothstep(.5 - e, .5 + e, m.r); float rim = smoothstep(.5, .72, m.r); c = mix(vec3(.13, .115, .1), vec3(.46, .42, .36) * (.7 + .6 * m.b), rim); c = mix(c, vec3(.012), m.g); a *= .92; siRough = 1.; }
  else if (kd < 2.5) { a = smoothstep(.5 - e, .5 + e, m.r); c = mix(vec3(.34, .22, .12) * (.55 + .9 * m.b), vec3(.012, .009, .006), m.g); siRough = .95; }
  else if (kd < 3.5) { a = smoothstep(.5 - e, .5 + e, m.r); c = mix(vec3(.42, .41, .4), vec3(.008), m.g); siRough = .32; siMetal = .8 * (1. - m.g); mkG = q * .7; }
  else if (kd < 4.5) { a = smoothstep(.5 - e, .5 + e, m.r) * .8; c = mix(vec3(.72, .78, .8), vec3(.02), m.g); siRough = .3; }
  else { a = smoothstep(.15, .85, m.r) * .88; c = vec3(.011, .01, .009) + .02 * m.b; siRough = 1.; a *= 1. - .5 * sn; }
  diffuseColor = vec4(c, a * vD1.y); if (diffuseColor.a < .01) discard; }`;
/* ıslak kanda gökyüzü yansıması: sahte Fresnel + pürüz normali; güneş parlaması standart BRDF'ten gelir */
const FRAG_LIT = /* glsl */`
if (mkWet > .01) { vec3 vd = normalize(cameraPosition - vWfx), wn2 = normalize(vWn + (vec3(mkG.x, 0., -mkG.y)) * 1.1); vec4 l2 = siLight(vWfx, vWn); float fr = .018 + .4 * pow(1. - clamp(dot(wn2, vd), 0., 1.), 4.);
  vec3 rf = reflect(-vd, wn2); float gl = smoothstep(.68, .88, texture2D(uNoise, rf.xz * .35 + vWfx.xz * .13).r + rf.y * .14);
  outgoingLight += (mix(uSkyColor, vec3(dot(uSkyColor, vec3(.333))), .6) * mix(.2, 1., l2.a) * (.1 + 1.3 * gl) + l2.rgb * uLightK * .5) * fr * mkWet * (1. + .7 * uWet * l2.a); }`;

export class Marks {
  mesh: THREE.InstancedMesh; private d0: THREE.InstancedBufferAttribute; private d1: THREE.InstancedBufferAttribute; private head = 0; private lo = 1e9; private hi = -1; private rt: THREE.WebGLRenderTarget; baked = false; count = 0;
  U = { uMark: { value: null as THREE.Texture | null }, uT: { value: 0 }, uWash: { value: 0 } };
  constructor(scene: THREE.Scene, uT: { value: number }) {
    this.U.uT = uT; this.rt = new THREE.WebGLRenderTarget(COLS * TILE, ROWS * TILE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); this.rt.texture.anisotropy = 4; this.U.uMark.value = this.rt.texture;
    const g = new THREE.PlaneGeometry(2, 2); this.d0 = new THREE.InstancedBufferAttribute(new Float32Array(MARK_CAP * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; this.d1 = new THREE.InstancedBufferAttribute(new Float32Array(MARK_CAP * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute('aD0', this.d0); g.setAttribute('aD1', this.d1);
    const mat = applyWorldFx(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: 0, transparent: true, depthWrite: false }), { weather: false, grime: 0, vertPars: VERT_PARS, vertMain: VERT_MAIN, fragPars: FRAG_PARS, fragColor: FRAG_COLOR, fragLit: FRAG_LIT, uniforms: this.U as unknown as Record<string, THREE.IUniform>, key: 'fxmark' });
    const base = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { base.call(mat, sh, r);
      // yüzeye yapışsın: derinliği kameraya doğru aD1.z metre çek (kaldırım/duvar payı)
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = mvPosition; q.xyz *= 1. - aD1.z / length(q.xyz); vec4 c = projectionMatrix * q; gl_Position.z = c.z / c.w * gl_Position.w; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - (viewMatrix * vec4(mkG.x, 0., -mkG.y, 0.)).xyz * .8);'); };
    this.mesh = new THREE.InstancedMesh(g, mat, MARK_CAP); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 4; this.mesh.name = 'fx-marks'; this.mesh.matrixAutoUpdate = false;
    this.mesh.onBeforeRender = r => { if (!this.baked) this.bake(r as THREE.WebGLRenderer); }; scene.add(this.mesh);
  }
  bake(r: THREE.WebGLRenderer): void {
    if (this.baked) return; this.baked = true;
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uNoise: env.uNoise }, vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; const sc = new THREE.Scene(), cam = new THREE.Camera(); sc.add(q);
    const prev = r.getRenderTarget(), face = r.getActiveCubeFace(), lvl = r.getActiveMipmapLevel(), sh = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = false;
    r.setRenderTarget(this.rt); r.render(sc, cam); r.setRenderTarget(prev, face, lvl); r.shadowMap.autoUpdate = sh; r.autoClear = ac; m.dispose(); q.geometry.dispose();
  }
  /** nx=nz=0 → zemin (rot: +x ekseninin yaw'ı), aksi halde duvar normali (rot: düzlem içi). size: yarı kenar, m. s0: başlangıç oranı, grow: büyüme süresi sn. bias: derinlik payı m */
  add(kind: MK, tile: number, x: number, y: number, z: number, nx: number, nz: number, rot: number, size: number, t0: number, s0 = 1, grow = 0, alpha = 1, bias = .1, aspect = 1): number {
    const i = this.head; this.head = (this.head + 1) % MARK_CAP; if (this.count < MARK_CAP) this.count++; const m = this.mesh.instanceMatrix.array as Float32Array, o = i * 16, c = Math.cos(rot), s = Math.sin(rot), b = size * aspect;
    if (nx === 0 && nz === 0) { m[o] = c * size; m[o + 1] = 0; m[o + 2] = s * size; m[o + 4] = s * b; m[o + 5] = 0; m[o + 6] = -c * b; m[o + 8] = 0; m[o + 9] = 1; m[o + 10] = 0; }
    else { const rx = nz, rz = -nx; m[o] = rx * c * size; m[o + 1] = s * size; m[o + 2] = rz * c * size; m[o + 4] = -rx * s * b; m[o + 5] = c * b; m[o + 6] = -rz * s * b; m[o + 8] = nx; m[o + 9] = 0; m[o + 10] = nz; }
    m[o + 3] = m[o + 7] = m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    const a = this.d0.array as Float32Array, e = this.d1.array as Float32Array, q = i * 4; a[q] = tile; a[q + 1] = kind; a[q + 2] = t0; a[q + 3] = grow; e[q] = s0; e[q + 1] = alpha; e[q + 2] = bias; e[q + 3] = this.U.uWash.value;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; return i;
  }
  clear(): void { this.count = this.head = this.mesh.count = 0; this.lo = 1e9; this.hi = -1; }
  flush(): void {
    this.mesh.count = this.count; if (this.hi < 0) return; const lo = this.lo, n = this.hi - lo + 1; const f = (a: THREE.InstancedBufferAttribute, w: number) => { a.clearUpdateRanges(); a.addUpdateRange(lo * w, n * w); a.needsUpdate = true; }; f(this.mesh.instanceMatrix, 16); f(this.d0, 4); f(this.d1, 4); this.lo = 1e9; this.hi = -1;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.rt.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
