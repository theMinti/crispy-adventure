// Yağış alanı: yağmur çizgisi, zeminde sıçrama, kar tanesi — hepsi vertex shader'da, odağın çevresine sarılan kutuda. Tür başına tek çizim çağrısı.
import * as THREE from 'three';
import { HALF_K, env, type FrameCtx, type Quality } from '../shared/env';
import { Rng } from '../../core/rng';

// Kaynak: @earthkit/weather 0.1.0-beta.6 'precipitationDrops' https://github.com/Romainlg29/earthkit — Romain Le Gall, MIT.
// Oradan uyarlananlar (TSL'den GLSL'e, ekran-uzayı kabuklar yerine örneklenmiş çizgilere): çoğu küçük damla boyu dağılımı (spread²), küçük damlanın kısa ve yavaş çizgisi (.6s+.4),
// çizgilerin birbirinden hafif sapması (TURBULENCE_SHARE), yağışın yerden yere sıklaşıp seyrelmesi (iki dalga, UNEVENNESS), piksel altı damlada genişlik/opaklık dengesi (dropRadius/radius), yumuşayan uçlar.
// Sarmalı kutu ve zemin halkası KÜL HATTI'ndaki kendi alanımızdan.
const VERT = /* glsl */`
attribute vec4 aSeed; attribute float aNear;
uniform float uPx, uN, uLightK, uUneven, uNight, uTk, uOut; uniform vec3 uFocus, uBox, uCamP, uFwd, uAmb, uSun; uniform vec2 uMove, uSlant; uniform sampler2D uLight, uVis, uIn; uniform vec4 uVisRect;
varying vec2 vQ; varying float vA, vS; varying vec3 vC;
float h1(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec3 wrap(vec3 p, vec3 b, vec3 c){ return mod(p - c + b * .5, b) + c - b * .5; }
float vis(vec2 xz){ vec2 u = (xz - uVisRect.xy) / uVisRect.z; vec2 e = step(vec2(0.), u) * step(u, vec2(1.)); return mix(1., texture2D(uVis, u).r * e.x * e.y, uVisRect.w); }
float uneven(vec2 p){ return 1. + uUneven * .5 * (sin(dot(p, vec2(.31, -.42)) + uTk * .9) + sin(dot(p, vec2(-.64, .18)) + uTk * .6)); }
void main(){
  vec2 q = position.xy; vQ = q * 2.; float sz = mix(.35, 1., aSeed.w * aSeed.w); vS = sz; vA = 1.; vec3 p, wp;
  vec3 b = uBox, ctr = vec3(uFocus.x, uBox.y * .5 - .2, uFocus.z); if (aNear > .5) { b = vec3(9., 9., 9.); ctr = uFocus + vec3(0., 3., 0.) - uFwd * 60.; }
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
#if KIND == 0   /* yağmur çizgisi */
  float fall = .7 + .3 * sz; vec3 dir = normalize(vec3(uSlant.x, -1., uSlant.y) + vec3(aSeed.y - .5, 0., aSeed.z - .5) * .14);
  p = wrap(aSeed.xyz * b + vec3(uMove.x, 0., uMove.y) + vec3(0., -uTk * 21., 0.) * (floor(fall * 8.) / 8.), b, ctr);
  float px = aNear > .5 ? uPx * .28 : uPx, L = (.45 + .85 * sz) * (aNear > .5 ? .55 : 1.), rad = .006 + .010 * sz, wd = max(rad, px * .62); if (aNear > .5) wd = .011;
  vec3 side = normalize(cross(dir, uCamP - p)); wp = p + dir * q.y * L + side * q.x * wd * 2.; vA = (aNear > .5 ? .10 : clamp(rad / wd, .3, 1.) * (.45 + .55 * sz));
#elif KIND == 1 /* zeminde sıçrama: halka + küçük taç; her çevrimde yeni yer */
  float rt = 2.3 + aSeed.w * 1.4, c = uTk * rt + aSeed.y * 7., id = floor(c), t = c - id; vec2 r = vec2(h1(aSeed.xz + fract(id * .137)), h1(aSeed.zx + fract(id * .271) + .5)); p = wrap(vec3(r.x, 0., r.y) * b, b, ctr); p.y = .035;
  vS = t; if (aSeed.x < .42) { float rad = max(.04 + .13 * t * sz, uPx * (.9 + 1.5 * t)); wp = p + vec3(q.x, 0., q.y) * rad * 2.; vA = (1. - t) * (1. - t) * .55; }
  else { float k = min(t * 2.4, 1.), hgt = (.10 + .13 * sz) * 4. * k * (1. - k) + uPx; wp = p + R * q.x * max(.10 * sz + .05 * k, uPx * 1.6) + vec3(0., (q.y + .5) * hgt * 1.4, 0.); vA = (1. - k) * .9; vS = 2.; }
#else           /* kar tanesi */
  float s = .75 + .65 * sz; p = aSeed.xyz * b + vec3(uMove.x, 0., uMove.y) * (.75 + .25 * floor(sz * 4.) / 4.) + vec3(0., -uTk * s, 0.); p.x += sin(uTk * 1.7 * .6 + aSeed.w * 40.) * .38; p.z += cos(uTk * 1.3 * .6 + aSeed.x * 40.) * .38; p = wrap(p, b, ctr);
  float rad = aNear > .5 ? .030 + .035 * sz : .018 + .034 * sz * sz, wr = aNear > .5 ? rad * 1.5 : max(rad, uPx * (.8 + .5 * sz)); wp = p + (R * q.x + U * q.y) * wr * 2.; vA = aNear > .5 ? .30 : clamp(rad / wr * 1.15, .25, 1.);
#endif
  vec2 xz = p.xz; if (aNear < .5) { vec2 e = smoothstep(vec2(.5), vec2(.40), abs(xz - ctr.xz) / b.xz); vA *= e.x * e.y * smoothstep(0., .8, b.y - p.y);
    vA *= step(h1(aSeed.zy + .31), uneven(xz)); vec4 lg = texture2D(uLight, xz / uN);
    // kapalı mekân: oyuncunun içinde olduğu binanın çatısı kesik çizilir, oraya yağmasın; sıçrama ayrıca her örtünün altında durur
    vA *= 1. - smoothstep(.35, .65, texture2D(uIn, xz / uN).r);
#if KIND == 1
    vA *= smoothstep(.45, .75, lg.a); if (min(xz.x, xz.y) < 0. || max(xz.x, xz.y) > uN) vA = 0.;
#endif
    vC = uAmb + uSun + lg.rgb * uLightK * exp(-max(p.y - 4., 0.) * .5) * .55; float v = vis(xz); vC *= mix(.42, 1., v);
  } else { vC = uAmb + uSun; vA *= uOut; }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); if (vA < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAG = /* glsl */`
precision highp float; varying vec2 vQ; varying float vA, vS; varying vec3 vC; uniform float uOp;
void main(){
  float a, add;
#if KIND == 0
  a = (1. - vQ.x * vQ.x) * smoothstep(1., .25, abs(vQ.y)) * .36; add = .75;
#elif KIND == 1
  float r = length(vQ); a = vS > 1.5 ? smoothstep(1., .1, abs(vQ.x)) * (1. - smoothstep(-.6, 1., vQ.y)) * .6 : smoothstep(.30, .0, abs(r - .68)) * .55; add = .6;
#else
  a = smoothstep(1., .15, length(vQ)) * .92; add = .1;
#endif
  a *= vA * uOp; if (a < .003) discard; gl_FragColor = vec4(vC * a, a * (1. - add));
}`;
const MAX: Record<Quality, [number, number, number]> = { low: [1700, 450, 1800], medium: [3200, 900, 3400], high: [5400, 1500, 5600], ultra: [8000, 2400, 9000] };
const NEAR = [70, 0, 90];

export class PrecipField {
  private mesh: (THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null)[] = [null, null, null]; private max: [number, number, number] = [0, 0, 0]; private mask: THREE.DataTexture; private maskBld = -1; private u: Record<string, THREE.IUniform>; private move = new THREE.Vector2(); private snowMove = new THREE.Vector2();
  constructor(private scene: THREE.Scene, private N: number) {
    this.mask = new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat); this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter; this.mask.unpackAlignment = 1; this.mask.needsUpdate = true; const v = () => ({ value: new THREE.Vector3() });
    this.u = { uN: env.uN, uLight: env.uLight, uLightK: env.uLightK, uVis: env.uVis, uVisRect: env.uVisRect, uNight: env.uNight, uIn: { value: this.mask }, uPx: { value: .03 }, uOut: { value: 1 }, uUneven: { value: .45 }, uTk: { value: 0 }, uFocus: v(), uBox: { value: new THREE.Vector3(48, 15, 48) }, uCamP: v(), uFwd: v(), uAmb: v(), uSun: v() };
  }
  setQuality(q: Quality): void {
    this.clear(); this.max = [...MAX[q]]; for (const k of [0, 1, 2]) {
      const near = 0 * NEAR[k] /* paralel izdüşümde merceğe yakın damla olmaz */, n = this.max[k] + near, g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4), nr = new Float32Array(n), r = new Rng(77 + k); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      for (let i = 0; i < n; i++) { for (let c = 0; c < 4; c++) s[i * 4 + c] = r.f(); nr[i] = near && i % Math.floor(n / near) === 0 ? 1 : 0; }   // yakın taneler araya serpilir: yağış azalınca oranları korunur
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aNear', new THREE.InstancedBufferAttribute(nr, 1)); g.instanceCount = 0; this.max[k] = n;
      const m = new THREE.ShaderMaterial({ uniforms: { ...this.u, uMove: { value: k === 2 ? this.snowMove : this.move }, uSlant: { value: new THREE.Vector2() }, uOp: { value: 1 } }, defines: { KIND: k }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      const o = this.mesh[k] = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 40 + k; o.visible = false; o.name = 'weather:' + ['rain', 'splash', 'snow'][k]; this.scene.add(o);
    }
  }
  private setMask(bld: number, ids: Uint16Array): void { if (bld === this.maskBld) return; this.maskBld = bld; const d = this.mask.image.data as Uint8Array; d.fill(0); if (bld > 0) for (let i = 0; i < d.length; i++) if (ids[i] === bld) d[i] = 255; this.mask.needsUpdate = true; }
  update(ctx: FrameCtx, rain: number, snow: number): void {
    const n = [rain > .01 ? .12 + .88 * rain : 0, rain > .03 ? rain : 0, snow > .01 ? .15 + .85 * snow : 0], w = env.uWind.value, u = this.u, dt = ctx.simDt; let any = false; for (const k of [0, 1, 2]) { const m = this.mesh[k]; if (!m) return; m.geometry.instanceCount = Math.round(this.max[k] * Math.min(1, n[k])); m.visible = m.geometry.instanceCount > 0; any ||= m.visible; } if (!any) return;
    const cam = ctx.camera, d = ctx.dist; u.uTk.value = ctx.time % 4096; u.uOut.value = ctx.sim.player.inBld > 0 ? 0 : 1; const sl = .06 + w.z * .42; this.move.x += w.x * sl * 18 * dt; this.move.y += w.y * sl * 18 * dt; this.snowMove.x += w.x * (.25 + w.z * 4.2) * dt; this.snowMove.y += w.y * (.25 + w.z * 4.2) * dt;
    (this.mesh[0]!.material.uniforms.uSlant.value as THREE.Vector2).set(w.x, w.y).multiplyScalar(sl); this.setMask(ctx.sim.player.inBld, ctx.sim.world.bld);
    // kutu basamaklı büyür: yakınlaşırken taneler her karede yer değiştirmesin
    const S = clampStep(d * 1.45); (u.uBox.value as THREE.Vector3).set(S, 15, S); (u.uFocus.value as THREE.Vector3).copy(ctx.focus); (u.uCamP.value as THREE.Vector3).copy(cam.position); cam.getWorldDirection(u.uFwd.value as THREE.Vector3); u.uPx.value = 2 * HALF_K * d / Math.max(360, innerHeight);
    const sky = env.uSkyColor.value, sun = env.uSunColor.value, nt = env.uNight.value, g = .85 * (1 - nt) + .06; (u.uAmb.value as THREE.Vector3).set(sky.r + .12 * (1 - nt), sky.g + .12 * (1 - nt), sky.b + .12 * (1 - nt)).multiplyScalar(g + .25 * nt); (u.uSun.value as THREE.Vector3).set(sun.r, sun.g, sun.b).multiplyScalar(.10 * (1 - nt));
    this.mesh[0]!.material.uniforms.uOp.value = .75 + .25 * rain;
  }
  private clear(): void { for (const k of [0, 1, 2]) { const m = this.mesh[k]; if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); this.mesh[k] = null; } } }
  dispose(): void { this.clear(); this.mask.dispose(); }
}
const clampStep = (x: number) => Math.min(130, Math.max(22, Math.pow(1.35, Math.ceil(Math.log(x) / Math.log(1.35)))));
