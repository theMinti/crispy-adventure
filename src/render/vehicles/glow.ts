// Toplamalı (additive) ışıma yığını: motor alevi, art yakıcı, iz mermisi çizgisi, kanat ucu izi, far hüzmesi. Tek çizim çağrısı.
import * as THREE from 'three';
import { env } from '../shared/env';

export const GLOW = { flame: 0, streak: 1, beam: 2, jet: 3 } as const;
const VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; attribute float aKind;
uniform float uTime; varying vec4 vC; varying vec4 vP; varying vec3 vN, vV; varying float vKind;
void main(){
  float t = position.x, mode = iD.x, fl = .85 + .15 * sin(uTime * 61. + iD.y * 40.) * sin(uTime * 37. + iD.y * 17.);
  vec3 A = iB.xyz, U = abs(A.y) > .95 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), S = normalize(cross(A, U)); U = cross(S, A);
  float L = iA.w * (mode < .5 || mode > 2.5 ? fl : 1.), R = iB.w, r; vec4 mv;
  if (aKind < .5) {
    if (mode < .5) r = R * mix(1., .08, t * t) * (1. + .55 * sin(3.14159 * min(1., t * 1.5)));
    else if (mode < 1.5) r = R * (1. - t * .9);
    else if (mode < 2.5) r = R * mix(.07, 1., t);
    else r = R * mix(1., .25, t) * (1. + .08 * sin(t * 26.));
    vec3 q = S * position.z + U * position.y; vec3 p = iA.xyz + A * t * L + q * r; vN = normalize(q); mv = viewMatrix * vec4(p, 1.); vV = normalize(cameraPosition - p);
  } else { mv = viewMatrix * vec4(iA.xyz + A * L * .12, 1.); mv.xy += position.yz * iD.z; vN = vec3(0.); vV = vec3(0.); }
  vC = iC; vP = vec4(t, position.yz, mode); vKind = aKind; if (aKind > .5 && iD.z <= 0.) mv = vec4(0., 0., 10., 1.);
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform float uTime; uniform sampler2D uNoise; varying vec4 vC; varying vec4 vP; varying vec3 vN, vV; varying float vKind;
void main(){
  float a; vec3 c = vC.rgb; float t = vP.x, mode = vP.w;
  if (vKind > .5) { float d = length(vP.yz); a = pow(max(0., 1. - d), 3.2) * .3; }
  else {
    float f = abs(dot(normalize(vN), normalize(vV)));
    if (mode < .5) { float n = texture2D(uNoise, vec2(t * .5 - uTime * 2.4, atan(vP.y, vP.z) * .16)).g; a = pow(f, 1.4) * smoothstep(1., .25, t + (n - .5) * .6); c = mix(c, vec3(1., .88, .62) * max(c.r, c.b), smoothstep(.3, .0, t) * f * .8); }
    else if (mode < 1.5) { a = f * pow(1. - t, 1.6); c = mix(c, vec3(max(c.r, c.b)), smoothstep(.14, 0., t) * .5); }
    else if (mode < 2.5) { a = pow(f, 2.2) * pow(1. - t, 1.7) * smoothstep(0., .03, t); }
    else { float dia = .55 + .45 * pow(.5 + .5 * cos(t * 34.), 3.) * (1. - t); a = pow(f, 1.6) * pow(1. - t, 1.3) * dia * 1.5; c = mix(c, vec3(1., .72, .42) * max(c.r, c.b), smoothstep(.12, .75, t)); }   // şok elmasları (kendi yazımı: eksen boyunca kosinüs)
  }
  gl_FragColor = vec4(c * a * vC.a, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class GlowBatch {
  mesh: THREE.Mesh; private d: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private geo: THREE.InstancedBufferGeometry; private n = 0; private cap: number;
  constructor(cap = 256) {
    this.cap = cap; const RS = 10, LS = 9, P: number[] = [], K: number[] = [], I: number[] = [];
    for (let j = 0; j <= LS; j++) for (let i = 0; i <= RS; i++) { const a = i / RS * Math.PI * 2; P.push(j / LS, Math.cos(a), Math.sin(a)); K.push(0); }
    for (let j = 0; j < LS; j++) for (let i = 0; i < RS; i++) { const a = j * (RS + 1) + i, b = a + RS + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const o = K.length; for (const [y, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(0, y, z); K.push(1); } I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
    this.d = new Float32Array(cap * 16); this.buf = new THREE.InstancedInterleavedBuffer(this.d, 16, 1); this.buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uTime: env.uTime, uNoise: env.uNoise }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.name = 'veh-glow';
  }
  begin(): void { this.n = 0; }
  /** (x,y,z) başlangıç, (dx,dy,dz) birim yön; L uzunluk, R yarıçap; renk*şiddet (HDR); halo: kameraya dönük hare yarıçapı */
  add(mode: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, L: number, R: number, r: number, g: number, b: number, I: number, seed = 0, halo = 0): void {
    if (this.n >= this.cap) return; const d = this.d, o = this.n++ * 16; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = L; d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = R; d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = I; d[o + 12] = mode; d[o + 13] = seed; d[o + 14] = halo;
  }
  end(): void { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.buf.needsUpdate = true; }
  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
