// Parça parça (32 m) saçılan küçük şeyler: ot tutamı ve yerdeki yaprak. Görünen parçalar tek instanced arabelleğe derlenir → tür başına 1 çağrı.
import * as THREE from 'three';
import type { FrameCtx } from '../shared/env';

export const CHUNK = 32;
/** Örnek: P = (x, z, yön, boy) float; Q = 4 bayt (0..1), anlamı malzemeye bağlı. */
export class ScatterData {
  readonly nc: number; private p: number[][] = []; private q: number[][] = []; total = 0;
  constructor(readonly N: number) { this.nc = Math.ceil(N / CHUNK); for (let i = 0; i < this.nc * this.nc; i++) { this.p.push([]); this.q.push([]); } }
  add(x: number, z: number, rot: number, size: number, a: number, b: number, c: number, d: number): void {
    const k = Math.min(this.nc - 1, (z / CHUNK) | 0) * this.nc + Math.min(this.nc - 1, (x / CHUNK) | 0); this.p[k].push(x, z, rot, size); const s = (v: number) => (v < 0 ? 0 : v > 1 ? 255 : v * 255) | 0; this.q[k].push(s(a), s(b), s(c), s(d)); this.total++;
  }
  /** parça içi sırayı karıştır: kalite oranı örnek sayısını kestiğinde seyrelme eşit olsun */
  freeze(): { P: Float32Array; Q: Uint8Array; n: number }[] {
    return this.p.map((p, k) => { const q = this.q[k], n = p.length / 4, P = new Float32Array(p.length), Q = new Uint8Array(q.length); let st = 1; while (st < n * 0.618 || gcd(st, Math.max(n, 1)) !== 1) { st++; if (st > n) break; } for (let i = 0; i < n; i++) { const j = (i * st) % n; for (let c = 0; c < 4; c++) { P[i * 4 + c] = p[j * 4 + c]; Q[i * 4 + c] = q[j * 4 + c]; } } return { P, Q, n }; });
  }
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _b = new THREE.Box3();

export class Scatter {
  readonly mesh: THREE.Mesh; private geo: THREE.InstancedBufferGeometry; private P: THREE.InstancedBufferAttribute; private Q: THREE.InstancedBufferAttribute;
  private chunks: { P: Float32Array; Q: Uint8Array; n: number }[]; private vis: Uint8Array; private next: Uint8Array; private nc: number; private cap: number; private dirty = true;
  constructor(data: ScatterData, base: THREE.BufferGeometry, mat: THREE.Material, public fraction = 1, private height = 1) {
    this.nc = data.nc; this.chunks = data.freeze(); this.vis = new Uint8Array(this.nc * this.nc); this.next = new Uint8Array(this.nc * this.nc); this.cap = Math.max(1, Math.min(data.total, 110000));
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    this.P = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); this.Q = new THREE.InstancedBufferAttribute(new Uint8Array(this.cap * 4), 4, true); this.P.setUsage(THREE.DynamicDrawUsage); this.Q.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.P); g.setAttribute('aQ', this.Q); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  setFraction(f: number): void { this.fraction = f; this.dirty = true; }
  update(ctx: FrameCtx): void {
    ctx.camera.updateMatrixWorld(); _f.setFromProjectionMatrix(_m.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse)); const R = ctx.viewRadius + 6; let ch = this.dirty;
    for (let k = 0; k < this.next.length; k++) { const x = (k % this.nc) * CHUNK, z = ((k / this.nc) | 0) * CHUNK; let v = 0; if (this.chunks[k].n) { const dx = Math.max(x - ctx.focus.x, 0, ctx.focus.x - x - CHUNK), dz = Math.max(z - ctx.focus.z, 0, ctx.focus.z - z - CHUNK); if (dx * dx + dz * dz < R * R) { _b.min.set(x - 1, 0, z - 1); _b.max.set(x + CHUNK + 1, this.height, z + CHUNK + 1); if (_f.intersectsBox(_b)) v = 1; } } this.next[k] = v; if (v !== this.vis[k]) ch = true; }
    if (!ch) return; this.dirty = false; this.vis.set(this.next); let o = 0; const P = this.P.array as Float32Array, Q = this.Q.array as Uint8Array;
    for (let k = 0; k < this.vis.length; k++) if (this.vis[k]) { const c = this.chunks[k], n = Math.min(Math.floor(c.n * this.fraction), this.cap - o); if (n <= 0) continue; P.set(n === c.n ? c.P : c.P.subarray(0, n * 4), o * 4); Q.set(n === c.n ? c.Q : c.Q.subarray(0, n * 4), o * 4); o += n; }
    this.geo.instanceCount = o; this.mesh.visible = o > 0; for (const a of [this.P, this.Q]) { a.clearUpdateRanges(); a.addUpdateRange(0, o * 4); a.needsUpdate = true; }
  }
  dispose(): void { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
