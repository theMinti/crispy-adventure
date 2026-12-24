// Halka tamponlu instanced parçacık havuzu. Hareket tümüyle vertex shader'da kapalı formda; CPU yalnız doğum anında 16 sayı yazar.
import * as THREE from 'three';
export const STRIDE = 16;
let s = 0x2f6e2b1;
/** Tahsissiz hızlı rastgele 0..1 (görsel amaçlı; oyunun rng'sine dokunmaz) */
export const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
export const rr = (a: number, b: number) => a + (b - a) * rnd();
export class Pool {
  readonly mesh: THREE.Mesh; private a: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private i = 0; private until = -1;
  constructor(base: THREE.BufferGeometry, mat: THREE.Material, readonly cap: number, order: number, name: string) {
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) if (base.attributes[k]) g.setAttribute(k, base.attributes[k]);
    this.a = new Float32Array(cap * STRIDE); for (let i = 0; i < cap; i++) { this.a[i * STRIDE + 3] = -1e6; this.a[i * STRIDE + 7] = 0.001; }
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, STRIDE); this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iV', 'iC', 'iS'].forEach((k, j) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, j * 4)));
    g.instanceCount = cap; this.mesh = new THREE.Mesh(g, mat); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.raycast = () => {};
  }
  emit(x: number, y: number, z: number, birth: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, size: number, seed: number, p1 = 0, p2 = 0, p3 = 0) {
    const a = this.a, o = this.i * STRIDE; this.i = (this.i + 1) % this.cap;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = birth; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = c.r; a[o + 9] = c.g; a[o + 10] = c.b; a[o + 11] = size; a[o + 12] = seed; a[o + 13] = p1; a[o + 14] = p2; a[o + 15] = p3;
    this.buf.needsUpdate = true; if (birth + life > this.until) this.until = birth + life;
  }
  /** Canlı parçacık yoksa hiç çizilmez */
  tick(now: number) { this.mesh.visible = now < this.until; }
}
