// (KÜL HATTI oyunumuzdan taşındı: ../../../../src/render/fx/bake.ts)
// Duman/ateş topu flipbook atlası: açılışta GPU'da bir kez hacimsel (raymarch) olarak pişirilir.
//  - Şekil: birkaç kürenin yumuşak birleşimi + "piroklastik" |gürültü| yer değiştirmesi (karnabahar kabarcıkları).
//    Teknik: J. Tessendorf, "Volume Modeling and Rendering" / M. Wrenninge, "Production Volume Rendering". Kod bize ait.
//  - Alan bükme (domain warping): teknik Inigo Quilez, iquilezles.org/articles/warp. Kod bize ait.
//  - Işık: 6 yönlü ışık haritası (six-way lighting); teknik: Unity VFX Graph blogu / R. Geslin. Kod bize ait.
// Çıktı A = (sağdan, üstten, önden ışık, yoğunluk)  B = (soldan, alttan, arkadan ışık, sıcak çatlak maskesi)
import * as THREE from 'three';

export const ATLAS_COLS = 4, ATLAS_ROWS = 8; // sütun = varyant, satır = kare

/** Döşenebilir klasik Perlin (tek oktav, periyot p). Algoritma: Ken Perlin 1985/2002; kod bize ait. */
function perlin(p: number, seed: number): (x: number, y: number, z: number) => number {
  const g = new Float32Array(p * p * p * 3); let s = (seed * 7919 + 17) >>> 0; const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < g.length; i += 3) { const z = r() * 2 - 1, a = r() * 6.2831853, q = Math.sqrt(1 - z * z); g[i] = Math.cos(a) * q; g[i + 1] = Math.sin(a) * q; g[i + 2] = z; }
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z; let v = 0;
    const u0 = f(a), v0 = f(b), w0 = f(c);
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const q = ((((Z + k) % p + p) % p) * p + ((Y + j) % p + p) % p) * p + ((X + i) % p + p) % p, o = q * 3;
      v += (i ? u0 : 1 - u0) * (j ? v0 : 1 - v0) * (k ? w0 : 1 - w0) * (g[o] * (a - i) + g[o + 1] * (b - j) + g[o + 2] * (c - k));
    }
    return v;
  };
}
function tex3(d: Uint8Array, n: number): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(d as Uint8Array<ArrayBuffer>, n, n, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
/** RGB: Perlin periyot 4/8/16, A: periyot 5 */
function noiseVolume(n = 64): THREE.Data3DTexture {
  const d = new Uint8Array(n * n * n * 4), o = [perlin(4, 1), perlin(8, 2), perlin(16, 3), perlin(5, 4)], P = [4, 8, 16, 5];
  for (let c = 0; c < 4; c++) { const f = o[c], s = P[c] / n; let q = c; for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, q += 4) d[q] = Math.max(0, Math.min(255, 127.5 + 127.5 * 1.35 * f(x * s + 0.5 * s, y * s, z * s))); }
  return tex3(d, n);
}
/**
 * Diverjanssız akış alanı. Sonlu fark kurulumu şuradan TS'ye taşındı:
 * glsl-curl-noise/curl.glsl — Isaac Cohen (cabbibo), BSD — https://github.com/cabbibo/glsl-curl-noise
 * (simplex yerine periyodik Perlin, 3 ayrı potansiyel.)
 */
function curlVolume(n = 24): THREE.Data3DTexture {
  const a = perlin(3, 11), b = perlin(3, 12), c = perlin(3, 13), d = new Uint8Array(n * n * n * 4), e = 0.1, s = 3 / n; let q = 0;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, q += 4) {
    const x = i * s, y = j * s, z = k * s;
    let u = (c(x, y + e, z) - c(x, y - e, z)) - (b(x, y, z + e) - b(x, y, z - e));
    let v = (a(x, y, z + e) - a(x, y, z - e)) - (c(x + e, y, z) - c(x - e, y, z));
    let w = (b(x + e, y, z) - b(x - e, y, z)) - (a(x, y + e, z) - a(x, y - e, z));
    const m = 1 / (2 * e) * 0.35; u *= m; v *= m; w *= m;
    d[q] = Math.max(0, Math.min(255, 127.5 + 127.5 * u)); d[q + 1] = Math.max(0, Math.min(255, 127.5 + 127.5 * v)); d[q + 2] = Math.max(0, Math.min(255, 127.5 + 127.5 * w)); d[q + 3] = 255;
  }
  return tex3(d, n);
}

const FRAG = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 vUv; layout(location = 0) out vec4 oA; layout(location = 1) out vec4 oB;
uniform sampler3D uVol, uCurl;
const float SC = .77; vec3 gO; float gF; vec4 L[7]; float gDisp;
float h1(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float dens(vec3 p){
  vec3 cu = texture(uCurl, p * .42 + gO.zxy).xyz * 2. - 1.;
  p += cu * (.05 + .2 * gF);
  float d = 9.; for (int i = 0; i < 7; i++) d = smin(d, length(p - L[i].xyz) - L[i].w, .16);
  if (d > .3) { gDisp = 1.; return 0.; }
  vec3 q = p * .42 + gO; q.y -= gF * .16;
  vec4 n = texture(uVol, q) * 2. - 1.;
  vec4 m = texture(uVol, q * 2.7 + cu * .03) * 2. - 1.;
  // piroklastik kabarcık: |n| → yuvarlak tepeler, keskin yarıklar
  float disp = abs(n.x) * .62 + abs(n.y) * .34 + abs(n.z) * .2 + abs(m.y) * .09;
  gDisp = disp;
  d -= (disp - .22) * mix(.62, .5, gF);
  float e = smoothstep(0., mix(.09, .34, gF), -d);
  float er = .5 + .5 * n.w * .8 + m.x * .35 + m.z * .16;           // ilerleyen karelerde dumanı oyar
  return e * mix(1., smoothstep(gF * .62 - .12, gF * .62 + .42, er), smoothstep(.1, .6, gF));
}
void main(){
  vec2 g = vUv * vec2(${ATLAS_COLS}., ${ATLAS_ROWS}.); vec2 id = floor(g); vec2 p = (fract(g) * 2. - 1.) * 1.04 * SC;
  float v = id.x; gF = id.y / ${ATLAS_ROWS - 1}.; oA = vec4(.5, .6, .5, 0.); oB = vec4(.5, .4, .4, 0.);
  if (dot(p, p) > .98 * SC * SC) return;
  gO = vec3(h1(v), h1(v + 9.), h1(v + 19.));
  L[0] = vec4(0., -.04, 0., .36);
  for (int i = 1; i < 7; i++) { float s = v * 13. + float(i); float a = (float(i) + h1(s) * .8) * 1.0472, z = h1(s + .3) * 1.5 - .75, r = sqrt(max(0., 1. - z * z)); L[i] = vec4(vec3(cos(a) * r, sin(a) * r * .9, z) * (.24 + .16 * h1(s + .7)), .17 + .14 * h1(s + .5)); }
  float spread = mix(.86, 1.16, gF); for (int i = 0; i < 7; i++) L[i] = vec4(L[i].xyz * spread, L[i].w * mix(.92, 1.08, gF));
  float hz = sqrt(SC * SC - dot(p, p)), sig = mix(15., 6.5, gF); const int N = 40; float st = 2. * hz / float(N); st = max(st, .022);
  float T = 1., hot = 0., W = 0.; vec3 la = vec3(0.), lb = vec3(0.); float z = hz - st * .5;
  for (int i = 0; i < N; i++) {
    if (z < -hz || T < .015) break; vec3 q = vec3(p, z); z -= st;
    float d = dens(q); if (d < .01) continue; float crease = gDisp;
    float a = 1. - exp(-d * sig * st); vec3 A, B;
    #define SH(dir) (dens(q + dir * .07) * .1 + dens(q + dir * .22) * .22)
    A = vec3(SH(vec3(1., 0., 0.)), SH(vec3(0., 1., 0.)), SH(vec3(0., 0., 1.)));
    B = vec3(SH(vec3(-1., 0., 0.)), SH(vec3(0., -1., 0.)), SH(vec3(0., 0., -1.)));
    float s1 = sig * .82; A = exp(-A * s1) * .78 + exp(-A * s1 * .22) * .22; B = exp(-B * s1) * .78 + exp(-B * s1 * .22) * .22;
    float w = T * a; la += A * w; lb += B * w; W += w;
    hot += w * (1. - smoothstep(.1, .62, crease)); T *= 1. - a;
  }
  if (W > .001) { la /= W; lb /= W; hot /= W; float edge = smoothstep(0., .06, W); oA = vec4(mix(vec3(.6), la, edge), 1. - T); oB = vec4(mix(vec3(.6), lb, edge), hot); }
  float rim = smoothstep(1., .84, length(p) / SC); oA.a *= rim;
}`;

export class PuffAtlas {
  rt: THREE.WebGLRenderTarget; baked = false; private vol: THREE.Data3DTexture | null; private curl: THREE.Data3DTexture | null;
  constructor(public tile = 128) {
    this.rt = new THREE.WebGLRenderTarget(ATLAS_COLS * tile, ATLAS_ROWS * tile, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType });
    this.vol = noiseVolume(); this.curl = curlVolume();
  }
  get a(): THREE.Texture { return this.rt.textures[0]; }
  get b(): THREE.Texture { return this.rt.textures[1]; }
  /** Bir çizimin onBeforeRender'ı içinden de güvenle çağrılabilir. */
  bake(r: THREE.WebGLRenderer): void {
    if (this.baked || !this.vol || !this.curl) return; this.baked = true;
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uVol: { value: this.vol }, uCurl: { value: this.curl } }, vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; const sc = new THREE.Scene(), cam = new THREE.Camera(); sc.add(q);
    const prev = r.getRenderTarget(), face = r.getActiveCubeFace(), lvl = r.getActiveMipmapLevel(), sh = r.shadowMap.autoUpdate, xr = r.xr.enabled, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.xr.enabled = false; r.autoClear = false;
    r.setRenderTarget(this.rt); r.render(sc, cam); r.setRenderTarget(prev, face, lvl); r.shadowMap.autoUpdate = sh; r.xr.enabled = xr; r.autoClear = ac;
    m.dispose(); q.geometry.dispose(); this.vol.dispose(); this.curl.dispose(); this.vol = this.curl = null;
  }
  dispose(): void { this.rt.dispose(); this.vol?.dispose(); this.curl?.dispose(); }
}
