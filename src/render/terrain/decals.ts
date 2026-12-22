// Tek dokuda biriken zemin lekeleri. R: yanık, G: palet/ayak izi, B: kan/yağ, A: saçılmış taze toprak. MAX karışım, yavaş sönümlenme.
import * as THREE from 'three';
import { env } from '../shared/env';
import { withTarget } from './bake';

export const DK = { Scorch: 0, Track: 1, Blood: 2, Foot: 3, Ejecta: 4, Wheel: 5 } as const;
const CAP = 2048, BATCH = 512;
const VS = /* glsl */`attribute vec4 iA, iB; uniform float uN; varying vec2 q; varying vec4 vB; varying vec2 vH;
void main(){ q = position.xy; vB = iB; vH = iA.zw; float c = cos(iB.x), s = sin(iB.x); vec2 l = q * iA.zw; vec2 p = iA.xy + vec2(l.x * c - l.y * s, l.x * s + l.y * c); gl_Position = vec4(p / uN * 2. - 1., 0., 1.); }`;
const FS = /* glsl */`uniform sampler2D uNoise; varying vec2 q; varying vec4 vB; varying vec2 vH;
void main(){ float r = length(q); vec2 d = q / max(r, 1e-3); float k = vB.y, st = vB.z, sd = vB.w; vec4 o = vec4(0.); vec4 n = texture2D(uNoise, q * vH.x * .09 + sd * 3.7);
  if (k < .5) { float a = texture2D(uNoise, d * .11 + sd * 5.).r, b = texture2D(uNoise, d * .31 + sd * 9.).r; float R = .42 + .62 * (a * .5 + b * .5); float m = 1. - smoothstep(R * .30, R, r + (n.r - .5) * .22); m = max(m, smoothstep(.62, .75, b + (n.g - .5) * .3) * (1. - smoothstep(.35, .98, r)) * .55); o.r = m * st; o.a = o.r * .25; }
  else if (k < 1.5) { float e = smoothstep(1., .72, abs(q.y)), f = smoothstep(1., .8, abs(q.x)); float u = q.x * vH.x + sd; float bar = smoothstep(.15, .45, abs(fract(u / .42) - .5) * 2.); o.g = e * f * st * (.62 + .38 * bar) * (.8 + .4 * n.g); }
  else if (k < 2.5) { float R = .35 + .55 * texture2D(uNoise, d * .19 + sd * 7.).r; o.b = st * max(1. - smoothstep(R * .5, R, r), smoothstep(.66, .72, texture2D(uNoise, q * .16 + sd).b) * (1. - smoothstep(.5, 1., r)) * .7); }
  else if (k < 3.5) { o.g = st * (1. - smoothstep(.4, 1., r)); }
  else if (k < 4.5) { float s = texture2D(uNoise, d * .42 + sd * 4.).r * .6 + texture2D(uNoise, d * .9 + sd).g * .4; float L = .38 + .75 * smoothstep(.38, .66, s); o.a = st * (1. - smoothstep(L * .45, L, r)) * (.72 + .5 * n.r); }
  else { float e = smoothstep(1., .55, abs(q.y)), f = smoothstep(1., .8, abs(q.x)); o.g = e * f * st * (.75 + .5 * n.g); }
  gl_FragColor = o; }`;

export class DecalLayer {
  rt: THREE.WebGLRenderTarget; private q = new Float32Array(CAP * 8); private head = 0; private count = 0; private cleared = false; private fadeT = 0; private step = 0;
  private a = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4); private b = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4);
  private g = new THREE.InstancedBufferGeometry(); private m: THREE.ShaderMaterial; private fm: THREE.ShaderMaterial; private sc = new THREE.Scene(); private fs = new THREE.Scene(); private cam = new THREE.Camera(); private fg = new THREE.BufferGeometry();
  constructor(N: number, size: number) {
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('iA', this.a); this.g.setAttribute('iB', this.b);
    this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uNoise: env.uNoise, uN: { value: N } }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.fm = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec4 c; void main(){ gl_FragColor = c; }', uniforms: { c: { value: new THREE.Vector4() } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const s = new THREE.Mesh(this.g, this.m), f = new THREE.Mesh(this.fg, this.fm); s.frustumCulled = f.frustumCulled = false; this.sc.add(s); this.fs.add(f);
  }
  stamp(kind: number, x: number, z: number, hx: number, hz: number, rot: number, str: number, seed: number): void {
    if (this.count >= CAP) return; const i = ((this.head + this.count++) % CAP) * 8, q = this.q; q[i] = x; q[i + 1] = z; q[i + 2] = hx; q[i + 3] = hz; q[i + 4] = rot; q[i + 5] = kind; q[i + 6] = str; q[i + 7] = seed;
  }
  tick(dt: number): void { this.fadeT += dt; }
  flush(r: THREE.WebGLRenderer): void {
    const fade = this.fadeT > 1.6; if (!this.count && !fade && this.cleared) return;
    withTarget(r, () => {
      r.setRenderTarget(this.rt); if (!this.cleared) { this.cleared = true; const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.setClearColor(c, a); }
      if (fade) { this.fadeT = 0; const s = this.step++; this.fm.uniforms.c.value.set(s % 5 ? 0 : 1 / 255, s % 2 ? 0 : 1 / 255, s % 2 ? 0 : 1 / 255, s % 6 ? 0 : 1 / 255); r.render(this.fs, this.cam); }
      while (this.count) {
        const n = Math.min(BATCH, this.count), a = this.a.array as Float32Array, b = this.b.array as Float32Array; for (let i = 0; i < n; i++) { const s = ((this.head + i) % CAP) * 8, k = i * 4; a[k] = this.q[s]; a[k + 1] = this.q[s + 1]; a[k + 2] = this.q[s + 2]; a[k + 3] = this.q[s + 3]; b[k] = this.q[s + 4]; b[k + 1] = this.q[s + 5]; b[k + 2] = this.q[s + 6]; b[k + 3] = this.q[s + 7]; }
        this.head = (this.head + n) % CAP; this.count -= n; this.g.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = true; r.render(this.sc, this.cam);
      }
    });
  }
  dispose(): void { this.rt.dispose(); this.g.dispose(); this.fg.dispose(); this.m.dispose(); this.fm.dispose(); }
}
