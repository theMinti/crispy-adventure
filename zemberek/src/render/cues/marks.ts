import * as THREE from 'three';
import { U } from '../shared/stage';
import { MARK_FRAG, MARK_VERT } from './marks.glsl';
const STRIDE = 20, MAX = 56;
/** Ön çarpımlı alfa: aynı çizimde hem koyu hale hem eklemeli ışık */
export const PREMUL = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;
/** Bütün düz işaretler tek çizim çağrısında; `put` sırası = çizim sırası. */
export class Marks {
  readonly mesh: THREE.Mesh; private a = new Float32Array(STRIDE * MAX); private n = 0; private buf: THREE.InstancedInterleavedBuffer; private g = new THREE.InstancedBufferGeometry();
  constructor(atlas: THREE.Texture) {
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD', 'iE'].forEach((k, i) => this.g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, uniforms: { ...U, uAtlas: { value: atlas } }, ...PREMUL }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 920;
  }
  begin() { this.n = 0; }
  put(k: number, x: number, y: number, hx: number, hy: number, alpha: number, c: THREE.Color, gain: number, p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, p6 = 0, rot = 0, p7 = 0, p8 = 0, p9 = 0) {
    if (this.n >= MAX || alpha < .004) return; const a = this.a; let o = this.n++ * STRIDE;
    a[o++] = x; a[o++] = y; a[o++] = hx; a[o++] = hy; a[o++] = k; a[o++] = alpha; a[o++] = p0; a[o++] = p1; a[o++] = c.r * gain; a[o++] = c.g * gain; a[o++] = c.b * gain; a[o++] = p2; a[o++] = p3; a[o++] = p4; a[o++] = p5; a[o++] = p6; a[o++] = rot; a[o++] = p7; a[o++] = p8; a[o++] = p9;
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; } }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
