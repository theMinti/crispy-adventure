// Yağış ve havada asılı parçacıklar: yağmur çizgisi, sıçrama, kar tanesi, zerre, kül, toz/pus örtüsü — TEK çizim çağrısı.
// Konumlar dünya uzayında sabit bir kafesten gelir, odağın çevresindeki kutuya vertex shader'da sarılır. (Özgün kod.)
import * as THREE from 'three';
import { env, type FrameCtx, type Quality } from '../shared/env';
import { Rng } from '../../core/rng';
import type { SimView } from '../../core/types';
import type { Look } from './presets';

const VERT = /* glsl */`
attribute vec4 aSeed; attribute float aKind;
uniform float uTime, uPx, uMapSize, uFowOn, uUg, uBaseY; uniform vec3 uFocus, uBox, uWind; uniform sampler2D uFow, uHeight;
uniform vec3 uCam;
varying vec2 vQ; varying float vA, vK, vS;
float h1(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec3 wrap(vec3 p, vec3 b, vec3 c){ return mod(p - c + b * .5, b) + c - b * .5; }
void main(){
  vec2 q = position.xy; vQ = q * 2.; vK = aKind; vS = aSeed.w; vA = 1.;
  vec3 W = vec3(uWind.x, 0., uWind.y); float ws = uWind.z, T = uTime; vec3 p, wp;
  vec3 ctr = vec3(uFocus.x, uBaseY + uBox.y * .5, uFocus.z);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (aKind < .5) {                                    // yağmur çizgisi
    vec3 dir = normalize(W * ws * .34 + vec3(0., -1., 0.)); float sp = 19. + 8. * aSeed.w;
    p = wrap(aSeed.xyz * uBox + dir * sp * T, uBox, ctr);
    float L = max(.9 + .9 * aSeed.w, uPx * 13.), wd = max(.016, uPx * 1.1);
    vec3 side = normalize(cross(dir, uCam - p)); wp = p + dir * q.y * L + side * q.x * wd; vA = .55 + .45 * aSeed.x;
  } else if (aKind < 1.5) {                            // zeminde sıçrama halkası (her çevrimde yeni yer)
    float rt = 2.1 + aSeed.w * 1.3, c = T * rt + aSeed.y * 7., id = floor(c), t = c - id;
    vec2 r = vec2(h1(aSeed.xz + id * .137), h1(aSeed.zx + id * .271 + .5)); p = wrap(vec3(r.x, 0., r.y) * uBox, uBox, ctr);
    p.y = texture2D(uHeight, p.xz / uMapSize).r + .05; float rad = max(.09 + .24 * t, uPx * (1.4 + 3. * t)); wp = p + vec3(q.x, 0., q.y) * rad * 2.; vA = (1. - t) * (1. - t); vS = t;
    if (min(p.x, p.z) < 0. || max(p.x, p.z) > uMapSize) vA = 0.;
  } else if (aKind < 2.5) {                            // kar
    float s = 1.1 + aSeed.w * 1.1; vec3 v = vec3(0., -s, 0.) + W * ws * 2.6; p = aSeed.xyz * uBox + v * T; p.x += sin(T * .9 + aSeed.w * 40.) * .45; p.z += cos(T * .7 + aSeed.x * 40.) * .45;
    p = wrap(p, uBox, ctr); float r = max(.035 + .04 * aSeed.w, uPx * (.8 + .9 * aSeed.w)); wp = p + (R * q.x + U * q.y) * r * 2.; vA = .65 + .35 * aSeed.x;
  } else if (aKind < 3.5) {                            // ışıkta yüzen zerre
    p = aSeed.xyz * uBox + W * T * (.35 + ws * ws * 5.) * (.6 + .8 * aSeed.w); p += vec3(sin(T * .43 + aSeed.x * 50.), sin(T * .31 + aSeed.y * 50.) * .7, cos(T * .37 + aSeed.z * 50.)) * .8;
    p = wrap(p, uBox, ctr); float r = max(.022, uPx * (.75 + .8 * aSeed.w)), st = 1. + 2.6 * smoothstep(.6, 1., ws); vec3 a = normalize(W + 1e-4); vec3 s = normalize(cross(a, uCam - p)); wp = p + a * q.x * r * 2. * st + s * q.y * r * 2.;
    float tw = sin(T * (.8 + aSeed.w * 1.7) + aSeed.x * 60.) * .5 + .5; vA = mix(tw * tw * tw, .7, smoothstep(.6, 1., ws)) * (.35 + .65 * aSeed.y);
  } else if (aKind < 4.5) {                            // kül pulu: yavaş düşer, takla atar
    float s = .35 + aSeed.w * .4; p = aSeed.xyz * uBox + (vec3(0., -s, 0.) + W * (.4 + ws * 1.6)) * T; p += vec3(sin(T * .8 + aSeed.x * 44.), 0., cos(T * .66 + aSeed.z * 44.)) * .7; p = wrap(p, uBox, ctr);
    float r = max(.04 + .035 * aSeed.w, uPx * (1. + .7 * aSeed.w)), an = T * (1.2 + aSeed.w * 2.) + aSeed.y * 30., tb = .35 + .65 * abs(sin(T * 1.7 + aSeed.x * 31.)); vec2 e = vec2(q.x * cos(an) - q.y * sin(an) * tb, q.x * sin(an) + q.y * cos(an) * tb); wp = p + (R * e.x + U * e.y) * r * 2.; vA = .8;
  } else {                                             // yere yakın pus/toz örtüsü
    vec3 b = vec3(uBox.x * 1.25, uBox.y, uBox.z * 1.25); p = wrap(aSeed.xyz * b + W * T * (.6 + 7. * ws * ws) * (.8 + .4 * aSeed.w), b, ctr);
    p.y = texture2D(uHeight, clamp(p.xz / uMapSize, 0., 1.)).r + .9 + aSeed.y * aSeed.y * 6.5; float L = 13. + 13. * aSeed.w, w = 5. + 5. * aSeed.x; vec3 a = normalize(W + 1e-4), s = vec3(-a.z, 0., a.x); wp = p + a * q.x * L * 2. + s * q.y * w * 2.;
    vA = 1.; vec2 e = smoothstep(vec2(.5), vec2(.36), abs(p.xz - ctr.xz) / b.xz); vA *= e.x * e.y; vec2 m = p.xz / uMapSize; vA *= smoothstep(-.02, .06, min(min(m.x, m.y), min(1. - m.x, 1. - m.y)));
  }
  if (aKind < 4.5) { vec2 e = smoothstep(vec2(.5), vec2(.42), abs(p.xz - ctr.xz) / uBox.xz); vA *= e.x * e.y; }
  vec2 f = texture2D(uFow, clamp(wp.xz / uMapSize, 0., 1.)).rg; vA *= mix(1., mix(.12, 1., f.r) * mix(.4, 1., f.g), uFowOn) * (1. - uUg);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); if (vA < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAG = /* glsl */`
precision highp float; varying vec2 vQ; varying float vA, vK, vS;
uniform vec3 uRainC, uSnowC, uMoteC, uAshC, uSheetC; uniform float uSheetA, uTime; uniform sampler2D uNoise;
void main(){
  float r = length(vQ), a = 0., add = 0.; vec3 c;
  if (vK < .5) { float e = 1. - abs(vQ.x); a = e * smoothstep(1., .2, abs(vQ.y)) * vA * .55; c = uRainC; add = .7; }
  else if (vK < 1.5) { float w = .28; a = smoothstep(w, 0., abs(r - .7)) * vA * .7; c = uRainC * 1.15; add = .6; }
  else if (vK < 2.5) { a = smoothstep(1., .25, r) * vA * .85; c = uSnowC; }
  else if (vK < 3.5) { a = smoothstep(1., .0, r) * vA * .75; c = uMoteC; add = .85; }
  else if (vK < 4.5) { a = smoothstep(1., .55, r + (vS - .5) * .3) * vA; c = uAshC * (.55 + .9 * vS); }
  else { float n = texture2D(uNoise, vQ * vec2(.20, .13) + vS * 7. + vec2(-uTime * .012, 0.)).r, m = texture2D(uNoise, vQ * vec2(.37, .27) + vS * 3. - uTime * .010).r; a = smoothstep(1., .15, r) * smoothstep(.40, .68, n * .62 + m * .38) * vA * uSheetA; c = uSheetC; add = .15; }
  if (a < .002) discard;
  gl_FragColor = vec4(c * a, a * (1. - add));
}`;

const COUNT: Record<Quality, number> = { low: 0.4, medium: 0.7, high: 1, ultra: 1.5 };

export class WeatherField {
  /** çizim yüksekliği farklıysa (tezgâh paftası) buradan verilir; 0 → innerHeight */
  static viewH = 0;
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private u: Record<string, THREE.IUniform>; private hTex: THREE.DataTexture; private hData: Uint16Array; private n: number; private dirty = false; private L: Look; private q: Quality | null = null; private scene: THREE.Scene;

  constructor(scene: THREE.Scene, sim: SimView, L: Look) {
    this.scene = scene; this.L = L; const n = this.n = sim.map.size; this.hData = new Uint16Array(n * n); this.heights(sim, 0, 0, n - 1, n - 1);
    this.hTex = new THREE.DataTexture(this.hData, n, n, THREE.RedFormat, THREE.HalfFloatType); this.hTex.magFilter = this.hTex.minFilter = THREE.LinearFilter; this.hTex.unpackAlignment = 2; this.hTex.needsUpdate = true;
    const lit = L.sun.clone().multiplyScalar(L.sunI / 3.2), amb = L.sky.clone().multiplyScalar(L.skyI / 1.7);
    this.u = {
      uTime: env.uTime, uMapSize: env.uMapSize, uFowOn: env.uFowOn, uFow: env.uFow, uWind: { value: env.uWind.value.clone().setZ(L.windS) } /* sabit: dalgalanırsa konumlar sıçrar */, uNoise: env.uNoise, uUg: env.uUnderground, uHeight: { value: this.hTex },
      uFocus: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(60, 18, 60) }, uCam: { value: new THREE.Vector3() }, uPx: { value: 0.05 }, uBaseY: { value: 0 },
      uRainC: { value: amb.clone().multiplyScalar(0.85).addScalar(0.10) }, uSnowC: { value: new THREE.Color(0.9, 0.93, 1).multiply(amb.clone().multiplyScalar(0.9).add(lit.clone().multiplyScalar(0.45))) },
      uMoteC: { value: L.mote.clone().multiplyScalar(0.35 + 0.75 * L.sunI / 3.2) }, uAshC: { value: new THREE.Color(0.24, 0.23, 0.22).multiply(amb.clone().add(lit.clone().multiplyScalar(0.5))) },
      uSheetC: { value: L.sheet.clone().multiply(amb.clone().multiplyScalar(0.55).add(lit.clone().multiplyScalar(0.6)).addScalar(0.14)) }, uSheetA: { value: L.sheetA },
    };
  }
  private heights(sim: SimView, x0: number, z0: number, x1: number, z1: number): void { const n = this.n, t = sim.terrain; for (let z = Math.max(0, z0); z <= Math.min(n - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) this.hData[z * n + x] = THREE.DataUtils.toHalfFloat(t.heightAt(x + 0.5, z + 0.5)); }
  terrainChanged(sim: SimView, x0: number, z0: number, x1: number, z1: number): void { if (this.L.rain <= 0 && this.L.sheets <= 0) return; this.heights(sim, Math.floor(x0), Math.floor(z0), Math.ceil(x1), Math.ceil(z1)); this.dirty = true; }
  setQuality(q: Quality): void {
    if (q === this.q) return; this.q = q; this.clear(); const L = this.L, k = COUNT[q];
    const n = [L.rain * 3200, L.rain * 1300, L.flakes * 3600, L.motes * 520, L.ash * 260, L.sheets * 22 * (q === 'low' ? 0.6 : 1) / k].map(v => Math.round(v * k)), tot = n.reduce((a, b) => a + b, 0); if (!tot) return;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(tot * 4), kind = new Float32Array(tot), r = new Rng(77); let o = 0;
    // örtüler önce (altta), taneler üstte
    for (const ki of [5, 1, 4, 3, 2, 0]) for (let i = 0; i < n[ki]; i++, o++) { kind[o] = ki; for (let c = 0; c < 4; c++) seed[o * 4 + c] = r.next(); }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1)); g.instanceCount = tot;
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.name = 'post:weather'; this.scene.add(this.mesh);
  }
  update(ctx: FrameCtx): void {
    const m = this.mesh; if (!m) return; m.visible = env.uUnderground.value < 0.97; if (!m.visible) return;
    if (this.dirty) { this.dirty = false; this.hTex.needsUpdate = true; }
    const d = ctx.camera.position.distanceTo(ctx.focus), S = Math.max(26, Math.min(170, ctx.viewRadius * 2.35)); (this.u.uFocus.value as THREE.Vector3).copy(ctx.focus); (this.u.uCam.value as THREE.Vector3).copy(ctx.camera.position);
    // kutu boyutu basamaklı: yakınlaşırken tanelerin yer değiştirmesi seyrek olsun
    const st = Math.pow(1.35, Math.ceil(Math.log(S) / Math.log(1.35))); (this.u.uBox.value as THREE.Vector3).set(st, Math.max(10, Math.min(24, d * 0.2)), st); this.u.uBaseY.value = ctx.focus.y - 1.5;
    this.u.uPx.value = 2 * Math.tan(ctx.camera.fov * Math.PI / 360) * d / Math.max(400, WeatherField.viewH || innerHeight);
  }
  private clear(): void { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } }
  dispose(): void { this.clear(); this.hTex.dispose(); }
}
