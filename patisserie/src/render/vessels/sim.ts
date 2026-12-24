// Karışımın küçük GPU benzetimi: iki dokulu (MRT) ping-pong. A = rgb boya + kuruluk, B = yükseklik, hız, —, gövde (0 sıvı … 1 şeklini tutar).
// Yükseklik dalgası: Evan Wallace "WebGL Water" water.js uyarlaması, http://madebyevan.com/webgl-water/ , (c) 2011, MIT.
// Yarı-Lagrange taşıma (advection) fikri: Pavel Dobryakov "WebGL Fluid Simulation", https://github.com/PavelDoGreat/WebGL-Fluid-Simulation , (c) 2017, MIT.
// Karıştırıcı akışı (sıkışmaz çift-kutup), kaşık/tel izi, malzeme dökümü ve gövde modeli bu proje için yazıldı.
import * as THREE from 'three';
import { NOISE } from './noise';
export const DEPS = 6, SEGS = 3;
export interface Deposit { x: number; z: number; a: number; h: number; color: THREE.Color | null; dry: number; body: number }
export interface Seg { ax: number; az: number; bx: number; bz: number; w: number; /** 0 düz kaşık, 1 tel çırpıcı */ wires: number; f: number }
const FRAG = /* glsl */ `precision highp float; precision highp int;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; in vec2 vUv;
uniform sampler2D tA, tB; uniform float uD, uRad, uTexel, uK, uStiff, uFollow, uCalm; uniform vec3 uMix;
uniform vec4 uSeg[${SEGS}]; uniform vec4 uSegP[${SEGS}]; uniform vec4 uDep[${DEPS}]; uniform vec4 uDepC[${DEPS}]; uniform vec2 uDepB[${DEPS}];
${NOISE}
void main(){
  vec2 p = (vUv - 0.5) * 2.0 * uD, disp = vec2(0.0); float R = uRad, wall = 1.0 - smoothstep(0.82, 1.0, length(p) / R);
  for (int i = 0; i < ${SEGS}; i++) { vec4 P = uSegP[i]; if (P.z <= 0.0) continue; vec2 a = uSeg[i].xy, V = uSeg[i].zw - a, m = a + V * 0.5, d = p - m; float s = P.x * 1.5 + 0.006, g = exp(-dot(d, d) / (s * s)); float c = V.x * d.y - V.y * d.x;
    disp += (V * g + vec2(-c * 2.0 * d.y, c * 2.0 * d.x) / (s * s) * g) * 0.85 * P.z;               // ψ = (V×d)·e^(-d²/s²)
    float spin = (m.x * V.y - m.y * V.x) / max(dot(m, m), 1e-5); disp += vec2(-p.y, p.x) * clamp(spin, -0.4, 0.4) * 0.16 * P.z; }
  float bd = texture(tB, vUv).a; vec2 q = p - disp * wall * (1.0 - 0.72 * bd); float ql = length(q); if (ql > R * 0.985) q *= R * 0.985 / ql;
  vec2 uv = q / (2.0 * uD) + 0.5; vec4 A = texture(tA, uv), B = texture(tB, uv); vec2 t = vec2(uTexel, 0.0);
  float l = texture(tB, uv - t.xy).r, r = texture(tB, uv + t.xy).r, u = texture(tB, uv - t.yx).r, d = texture(tB, uv + t.yx).r, avg = (l + r + u + d) * 0.25, h = B.r, v = B.g, body = clamp(B.a, 0.0, 1.0), liq = (1.0 - body) * (1.0 - body);
  v += (avg - h) * 1.7 * liq; v *= mix(0.965, 0.6, sqrt(body)); h += v * step(0.02, liq);
  float px = 2.0 * uD * uTexel, steep = abs(avg - h) / px;                                          // durulma + yığın açısı
  h = mix(h, avg, clamp(0.06 * liq + 0.3 * smoothstep(0.5, 1.2, steep) + 0.004, 0.0, 0.6)); h *= 1.0 - 0.05 * liq;
  float n = vmix_sn2(p * 260.0, 0.0), n2 = vmix_sn2(p * 60.0 + 7.0, 0.0);
  for (int i = 0; i < ${SEGS}; i++) { vec4 P = uSegP[i]; if (P.z <= 0.0) continue; vec2 a = uSeg[i].xy, V = uSeg[i].zw - a; float L2 = dot(V, V), k = L2 > 1e-10 ? clamp(dot(p - a, V) / L2, 0.0, 1.0) : 0.0; vec2 e = p - a - V * k; float ds = length(e), w = P.x, hold = 0.12 + 0.88 * body;
    float side = L2 > 1e-10 ? (V.x * e.y - V.y * e.x) / sqrt(L2) : ds; float groove, mask;
    if (P.y > 0.5) { mask = exp(-pow(ds / w, 4.0)); groove = (cos(side * 6.2832 / 0.0105 + n2 * 1.3) * 0.0024 + (ds * ds / (w * w) - 0.4) * 0.0040) * hold * (1.0 + n2 * 0.25); }
    else { mask = exp(-pow(ds / (w * 1.9), 4.0)); groove = (-exp(-ds * ds / (w * w)) + 0.62 * exp(-pow((ds - 1.45 * w) / (0.5 * w), 2.0))) * 0.0062 * hold * (1.0 + n2 * 0.3); }
    float m = mask * P.z; h = mix(h, groove + h * mix(0.35, 0.82, B.a * (1.0 - uFollow)), m * mix(0.25, 0.8, body)); v -= mask * liq * 0.0005 * P.z; }
  // homojenleşme: boya karışım rengine, kuruluk sıfıra, gövde karışımın kıvamına gider
  float kk = clamp(max(uK, uFollow * 0.16), 0.0, 1.0); A.rgb = mix(A.rgb, uMix, kk); A.a *= 1.0 - kk; h *= 1.0 - kk * A.a * 0.8 - uK * (1.0 - uStiff) * 0.06; body = mix(body, uStiff, clamp(max(uK * 1.2, uFollow * 0.12), 0.0, 1.0));
  for (int i = 0; i < ${DEPS}; i++) { vec4 D = uDep[i]; if (D.z <= 0.0) continue; vec2 e = p - D.xy; float dd = length(e) * (1.0 + 0.10 * n2 + 0.03 * n), g = exp(-dd * dd / (D.z * D.z)); if (uDepC[i].a > 0.5) g = max(0.0, mix(g, 1.05 - dd / (D.z * 1.55), 0.55));
    float add = D.w * g; h += add; if (uDepC[i].a < 0.0) continue; float c = 1.0 - exp(-abs(add) / 0.00045 * (uDepC[i].a > 0.5 ? 1.0 : 2.5)); c *= smoothstep(1.9, 1.5, dd / D.z); A = mix(A, uDepC[i], c); body = mix(body, uDepB[i].x, c); }
  float out1 = smoothstep(R * 1.02, R, length(p)); oA = vec4(clamp(A.rgb, 0.0, 1.0), clamp(A.a, 0.0, 1.0)); oB = vec4(clamp(h, -0.05, 0.09), clamp(v * uCalm, -0.02, 0.02) * out1, 0.0, body);
}`;
const VERT = /* glsl */ `out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
let quad: { scene: THREE.Scene; cam: THREE.Camera; mesh: THREE.Mesh; mat: THREE.ShaderMaterial } | null = null;
const v4 = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());
function shared() {
  if (quad) return quad; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tA: { value: null }, tB: { value: null }, uD: { value: 0.1 }, uRad: { value: 0.1 }, uTexel: { value: 0 }, uK: { value: 0 }, uStiff: { value: 0 }, uFollow: { value: 0 }, uCalm: { value: 1 }, uMix: { value: new THREE.Color() }, uSeg: { value: v4(SEGS) }, uSegP: { value: v4(SEGS) }, uDep: { value: v4(DEPS) }, uDepC: { value: v4(DEPS) }, uDepB: { value: Array.from({ length: DEPS }, () => new THREE.Vector2()) } } });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; scene.add(mesh); return (quad = { scene, cam: new THREE.Camera(), mesh, mat });
}
export interface StepOpts { rad: number; k: number; stiff: number; follow: number; mix: THREE.Color }
export class MixSim {
  private a: THREE.WebGLRenderTarget | null = null; private b: THREE.WebGLRenderTarget | null = null; private fresh = true;
  readonly tA = { value: null as THREE.Texture | null }; readonly tB = { value: null as THREE.Texture | null }; readonly deps: Deposit[] = []; readonly segs: Seg[] = [];
  constructor(readonly domain: number, readonly size: number) {}
  reset() { this.fresh = true; this.deps.length = 0; this.segs.length = 0; }
  private alloc() { const o = { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false } as const; return new THREE.WebGLRenderTarget(this.size, this.size, o); }
  /** n adım; her adım sıradan en çok SEGS iz ve DEPS döküm tüketir */
  run(renderer: THREE.WebGLRenderer, n: number, o: StepOpts) {
    if (!this.a) { this.a = this.alloc(); this.b = this.alloc(); this.fresh = true; }
    const S = shared(), U = S.mat.uniforms, prev = renderer.getRenderTarget(), ac = renderer.autoClear, xr = renderer.xr.enabled, sh = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    if (this.fresh) { const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); for (const t of [this.a!, this.b!]) { renderer.setRenderTarget(t); renderer.clear(true, false, false); } renderer.setClearColor(cc, ca); this.fresh = false; }
    U.uD.value = this.domain; U.uRad.value = o.rad; U.uTexel.value = 1 / this.size; U.uK.value = o.k; U.uStiff.value = o.stiff; U.uFollow.value = o.follow; (U.uMix.value as THREE.Color).copy(o.mix);
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < SEGS; i++) { const g = this.segs[i], P = U.uSegP.value[i] as THREE.Vector4; if (!g) { P.z = 0; continue; } (U.uSeg.value[i] as THREE.Vector4).set(g.ax, g.az, g.bx, g.bz); P.set(g.w, g.wires, g.f, 0); } this.segs.splice(0, SEGS);
      for (let i = 0; i < DEPS; i++) { const d = this.deps[i], D = U.uDep.value[i] as THREE.Vector4; if (!d) { D.z = 0; continue; } D.set(d.x, d.z, d.a, d.h); const c = U.uDepC.value[i] as THREE.Vector4; if (d.color) c.set(d.color.r, d.color.g, d.color.b, d.dry); else c.set(0, 0, 0, -1); (U.uDepB.value[i] as THREE.Vector2).set(d.body, 0); } this.deps.splice(0, DEPS);
      U.tA.value = this.a!.textures[0]; U.tB.value = this.a!.textures[1]; renderer.setRenderTarget(this.b); renderer.render(S.scene, S.cam); const t = this.a; this.a = this.b; this.b = t;
    }
    U.tA.value = U.tB.value = null; this.tA.value = this.a!.textures[0]; this.tB.value = this.a!.textures[1]; renderer.setRenderTarget(prev); renderer.autoClear = ac; renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = sh;
  }
  dispose() { this.a?.dispose(); this.b?.dispose(); this.a = this.b = null; }
}
