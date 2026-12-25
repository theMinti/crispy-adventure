// GPU geçişleri: (1) ışık ızgarası birleştirme (titreşim + duvara saygılı büyütme + zamansal yumuşatma), (2) görüş maskesi. Bu proje için yazıldı.
import * as THREE from 'three';
import { env } from '../shared/env';
import type { Occluders } from './occl';
import type { LightGrid } from './grid';

const TRI = new THREE.BufferGeometry(); TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const CAM = new THREE.Camera();
const VS = 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }';
class Quad { scene = new THREE.Scene(); mesh: THREE.Mesh; constructor(public mat: THREE.ShaderMaterial) { this.mesh = new THREE.Mesh(TRI, mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; } }
const shader = (fs: string, uniforms: Record<string, THREE.IUniform>, o: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });

/** Işık ızgarası → env.uLight (dünya boyu, 4 teksel/m). */
export class LightCompose {
  readonly rt: THREE.WebGLRenderTarget; private q: Quad; private edge: THREE.DataTexture; private ed: Uint8Array; private first = true; readonly S: number;
  constructor(private grid: LightGrid, private occ: Occluders) {
    const N = occ.N; this.S = Math.min(2048, N * 4); this.rt = new THREE.WebGLRenderTarget(this.S, this.S, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    this.ed = new Uint8Array(N * N * 2); this.edge = new THREE.DataTexture(this.ed as Uint8Array<ArrayBuffer>, N, N, THREE.RGFormat, THREE.UnsignedByteType); this.edge.unpackAlignment = 1; this.edges();
    this.q = new Quad(shader(/* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tS, tF, tE; uniform float uT, uK, uM;
/* Titreşim: iki sönümsüz sinüs + ani düşüş; faz tekselde saklı, böylece her alev kendi ritminde. */
float flick(float s){ float p = s * 91.7, t = uT; if (s < .003) return 1.;
  float f = .86 + .09 * sin(t * 9.1 + p) + .07 * sin(t * 15.7 + p * 2.3) + .06 * sin(t * 27.3 + p * 4.1);
  return f - .16 * smoothstep(.93, 1., sin(t * 2.3 + p * 1.7) * sin(t * 3.7 + p)); }
vec4 at(ivec2 q){ q = clamp(q, ivec2(0), ivec2(int(uM) - 1)); vec4 a = texelFetch(tS, q, 0), f = texelFetch(tF, q, 0); a.rgb += f.rgb * flick(f.a); return a; }
void main(){
  vec2 p = vUv * uM - .5; ivec2 b = ivec2(floor(p)); vec2 f = fract(p); ivec2 c = ivec2(floor(vUv * uM)); ivec2 o = ivec2(c.x == b.x ? 1 : -1, c.y == b.y ? 1 : -1);
  vec2 w = abs(p - vec2(c)); /* yatay/düşey komşunun ağırlığı */
  /* arada duvar varsa komşuyu sayma: 2B ızgarada doğrusal süzgeç ışığı duvarın öte yanına sızdırırdı */
  ivec2 t = c >> 1; bool bx = false, by = false;
  if (((c.x + o.x) >> 1) != t.x) bx = texelFetch(tE, ivec2(max(c.x, c.x + o.x) >> 1, t.y), 0).g > .5;
  if (((c.y + o.y) >> 1) != t.y) by = texelFetch(tE, ivec2(t.x, max(c.y, c.y + o.y) >> 1), 0).r > .5;
  if (bx) w.x = 0.; if (by) w.y = 0.;
  vec4 a = at(c); vec4 r = a * (1. - w.x) * (1. - w.y);
  if (w.x > 0.) r += at(c + ivec2(o.x, 0)) * w.x * (1. - w.y);
  if (w.y > 0.) r += at(c + ivec2(0, o.y)) * w.y * (1. - w.x);
  if (w.x * w.y > 0.) r += at(c + o) * w.x * w.y;
  gl_FragColor = r; }`, { tS: { value: grid.tex }, tF: { value: grid.flickTex }, tE: { value: this.edge }, uT: { value: 0 }, uK: { value: 1 }, uM: { value: grid.M } },
      { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: 1 }));
  }
  edges(): void { const { n, w } = this.occ, d = this.ed; for (let i = 0; i < n.length; i++) { d[i * 2] = n[i] * 255; d[i * 2 + 1] = w[i] * 255; } this.edge.needsUpdate = true; }
  reset(): void { this.first = true; }
  /** Yalnız görünen bölge işlenir; dt ile yumuşak geçiş (lamba açılınca ışık "yayılır"). */
  render(r: THREE.WebGLRenderer, x: number, z: number, half: number, dt: number, t: number): void {
    const S = this.S, k = S / this.occ.N, u = this.q.mat; u.uniforms.uT.value = t % 3600; (u as any).blendAlpha = this.first ? 1 : 1 - Math.exp(-dt * 16);
    const a = this.first ? 0 : Math.max(0, Math.floor((x - half) * k)), b = this.first ? 0 : Math.max(0, Math.floor((z - half) * k)), c = this.first ? S : Math.min(S, Math.ceil((x + half) * k)), d = this.first ? S : Math.min(S, Math.ceil((z + half) * k)); if (c <= a || d <= b) return;
    this.rt.scissor.set(a, b, c - a, d - b); this.rt.scissorTest = !this.first; r.setRenderTarget(this.rt); r.render(this.q.scene, CAM); this.first = false; this.grid.wholeV = false;
  }
  dispose(): void { this.rt.dispose(); this.edge.dispose(); this.q.mat.dispose(); }
}

/** Görüş maskesi → env.uVis / uVisRect. */
export class VisMask {
  readonly size = 88; private pts = new Float32Array(16384); private geo = new THREE.BufferGeometry(); private attr: THREE.BufferAttribute; private fan: Quad; private bh: Quad; private bv: Quad; private a!: THREE.WebGLRenderTarget; private b!: THREE.WebGLRenderTarget; out!: THREE.WebGLRenderTarget; private px = 0;
  private lx = 1e9; private lz = 1e9; private n = 0; stale = true;
  readonly u = { uP: { value: new THREE.Vector4() /*x,z,yön cos,sin*/ }, uCone: { value: new THREE.Vector4(-0.42, -0.05, 0.3, 3) /*cos dış, cos iç, arka, yakın m*/ }, uRange: { value: new THREE.Vector4(9, 60, 0.1, 0) /*karanlık m, aydınlık m, gök aydınlığı, panik*/ }, uTorch: { value: new THREE.Vector4(1, 0, 0, 24) /*yön, açık 0..1, menzil*/ } };
  private rect = { value: new THREE.Vector4() };
  constructor(private occ: Occluders) {
    this.attr = new THREE.BufferAttribute(this.pts, 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute; this.geo.setAttribute('position', this.attr); this.geo.boundingSphere = new THREE.Sphere();
    const nI = this.pts.length / 2 - 2, idx = new Uint16Array(nI * 3); for (let i = 0; i < nI; i++) { idx[i * 3 + 1] = i + 1; idx[i * 3 + 2] = i + 2; } this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const fm = new THREE.ShaderMaterial({ vertexShader: 'uniform vec4 uR; void main(){ gl_Position = vec4((position.xy - uR.xy) / uR.z * 2. - 1., 0., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', uniforms: { uR: this.rect }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
    this.fan = new Quad(fm); this.fan.mesh.geometry = this.geo; this.fan.scene.background = new THREE.Color(0);
    // Yarıgölge: bulanıklık yarıçapı oyuncudan uzaklaştıkça büyür (nokta değil, "baş" genişliğinde göz)
    const blur = (dir: string, tail: string) => /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec4 uR, uP;
${tail ? 'uniform vec4 uCone, uRange, uTorch; uniform sampler2D uLight; uniform float uN;' : ''}
void main(){ vec2 w = uR.xy + vUv * uR.z; vec2 dv = w - uP.xy; float d = length(dv); vec2 st = ${dir} * (.085 + .0095 * d) / uR.z;
  float m = texture2D(tA, vUv).r * .2042; m += (texture2D(tA, vUv + st * .7).r + texture2D(tA, vUv - st * .7).r) * .1802; m += (texture2D(tA, vUv + st * 1.45).r + texture2D(tA, vUv - st * 1.45).r) * .1238;
  m += (texture2D(tA, vUv + st * 2.2).r + texture2D(tA, vUv - st * 2.2).r) * .0663; m += (texture2D(tA, vUv + st * 3.).r + texture2D(tA, vUv - st * 3.).r) * .0276; ${tail} gl_FragColor = vec4(m, m, m, 1.); }`;
    this.bh = new Quad(shader(blur('vec2(1.,0.)', ''), { tA: { value: null }, uR: this.rect, uP: this.u.uP }));
    this.bv = new Quad(shader(blur('vec2(0.,1.)', /* glsl */`
  float c = dot(dv, uP.zw) / max(d, 1e-3); float near = 1. - smoothstep(uCone.w * .75, uCone.w * 1.5, d);
  m *= mix(uCone.z, 1., max(smoothstep(uCone.x, uCone.y, c), near));
  /* menzil o noktanın aydınlığına bağlı: karanlıkta birkaç metre, lamba altındaki yer uzaktan seçilir */
  vec4 l = texture2D(uLight, w / uN); float tc = uTorch.z * smoothstep(.8, .93, dot(dv, uTorch.xy) / max(d, 1e-3)) * (1. - smoothstep(uTorch.w * .7, uTorch.w * 1.1, d));
  float br = clamp(dot(l.rgb, vec3(.5, .8, .3)) * 1.5 + l.a * uRange.z + tc, 0., 1.);
  float R = mix(uRange.x, uRange.y, sqrt(br)); m *= 1. - smoothstep(R * .62, R * 1.12, d);`), { tA: { value: null }, uR: this.rect, ...this.u, uLight: env.uLight, uN: env.uN }));
    this.setPixels(1024);
  }
  setPixels(px: number): void { if (px === this.px) return; this.px = px; this.a?.dispose(); this.b?.dispose(); this.out?.dispose(); const o = { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } as const; this.a = new THREE.WebGLRenderTarget(px, px, { ...o, samples: px > 700 ? 4 : 0 }); this.b = new THREE.WebGLRenderTarget(px, px, o); this.out = new THREE.WebGLRenderTarget(px, px, o); this.stale = true; }
  /** CPU: çokgeni gerekiyorsa yenile. */
  update(x: number, z: number): void {
    const S = this.size, t = S / this.px; this.rect.value.set(Math.round((x - S / 2) / t) * t, Math.round((z - S / 2) / t) * t, S, 1); // teksele oturt: durağan kenar kaynamaz
    if (!this.stale && Math.abs(x - this.lx) + Math.abs(z - this.lz) < 0.004) return; this.stale = false; this.lx = x; this.lz = z;
    this.n = this.occ.polygon(x, z, S / 2, 0.36, this.pts); this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, this.n * 2); this.attr.needsUpdate = true; this.geo.setDrawRange(0, (this.n - 2) * 3);
  }
  get verts(): number { return this.n; }
  render(r: THREE.WebGLRenderer): void {
    r.setRenderTarget(this.a); r.render(this.fan.scene, CAM); this.bh.mat.uniforms.tA.value = this.a.texture; r.setRenderTarget(this.b); r.render(this.bh.scene, CAM); this.bv.mat.uniforms.tA.value = this.b.texture; r.setRenderTarget(this.out); r.render(this.bv.scene, CAM);
  }
  publish(): void { env.uVis.value = this.out.texture; env.uVisRect.value.copy(this.rect.value); }
  dispose(): void { this.a.dispose(); this.b.dispose(); this.out.dispose(); this.geo.dispose(); for (const q of [this.fan, this.bh, this.bv]) q.mat.dispose(); }
}
