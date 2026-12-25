// (KÜL HATTI oyunumuzdan taşındı; katman alanı çıkarıldı)
import * as THREE from 'three';

export const TPP = 8, PER_ROW = 64, F = TPP * 4; // parçacık başına 8 RGBA32F teksel

/**
 * Parçacık havuzu. Doğum verisi bir RGBA32F dokuda durur (yalnız kirlenen satırlar yüklenir); hareket tümüyle vertex shader'da.
 * CPU her karede yalnız canlıları ayıklar, kırpar ve (istenirse) arkadan öne sıralı indeks listesi yazar.
 */
export class Pool {
  data: Float32Array; tex: THREE.DataTexture; idx: THREE.InstancedBufferAttribute; geo: THREE.InstancedBufferGeometry;
  live: Uint16Array; n = 0; drawn = 0; private free: Uint16Array; private nf: number; private death: Float32Array; private rows: number; private dirty: Uint8Array; private nd = 0;
  private key: Uint16Array; private vis: Uint16Array; private cnt = new Uint32Array(1025);
  constructor(public cap: number, base: THREE.BufferGeometry) {
    this.rows = Math.ceil(cap / PER_ROW); this.data = new Float32Array(this.rows * PER_ROW * F);
    this.tex = new THREE.DataTexture(this.data, PER_ROW * TPP, this.rows, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.live = new Uint16Array(cap); this.free = new Uint16Array(cap); this.nf = cap; for (let i = 0; i < cap; i++) this.free[i] = cap - 1 - i;
    this.death = new Float32Array(cap); this.dirty = new Uint8Array(this.rows); this.key = new Uint16Array(cap); this.vis = new Uint16Array(cap);
    this.idx = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); this.idx.setUsage(THREE.DynamicDrawUsage);
    this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = base.index; for (const k in base.attributes) this.geo.setAttribute(k, base.attributes[k]); this.geo.setAttribute('aIdx', this.idx); this.geo.instanceCount = 0;
  }
  get fill(): number { return this.n / this.cap; }
  /** Yer ayır; veri ofsetini döndürür ya da -1. */
  alloc(t0: number, life: number): number {
    if (this.nf === 0) return -1; const i = this.free[--this.nf]; this.live[this.n++] = i; this.death[i] = t0 + life; const r = (i / PER_ROW) | 0; if (!this.dirty[r]) { this.dirty[r] = 1; this.nd++; } return i * F;
  }
  clear(): void { while (this.n > 0) this.free[this.nf++] = this.live[--this.n]; this.geo.instanceCount = 0; }
  /** Ölüleri geri al, görünenleri yaz. sort: kamera ileri vektörü boyunca arkadan öne. */
  collect(now: number, fx: number, fz: number, rad: number, sort: boolean, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, near: number, far: number, wx: number, wz: number): void {
    const { live, death, data, vis, key, cnt } = this; let m = 0; const out = this.idx.array as Float32Array, scale = 1023 / (far - near); if (sort) cnt.fill(0);
    for (let q = 0; q < this.n; q++) {
      const i = live[q]; if (now >= death[i]) { this.free[this.nf++] = i; live[q] = live[--this.n]; q--; continue; }
      const o = i * F, t = now - data[o + 3]; if (t < 0) continue;
      const k = data[o + 10], e = k > 0.01 ? (1 - Math.exp(-k * t)) / k : t, w = data[o + 24] * (t - e), s = Math.max(data[o + 8], data[o + 9]);
      const x = data[o] + data[o + 4] * e + wx * w, z = data[o + 2] + data[o + 6] * e + wz * w, ex = x - fx, ez = z - fz, R = rad + s * 2; if (ex * ex + ez * ez > R * R) continue;
      if (sort) { const y = data[o + 1] + data[o + 5] * e, bi = data[o + 30]; let kk = ((x - cx) * dx + (y - cy) * dy + (z - cz) * dz - s * (bi - Math.floor(bi)) - near) * scale; kk = kk < 0 ? 0 : kk > 1023 ? 1023 : kk; key[m] = 1023 - kk | 0; cnt[key[m] + 1]++; }
      vis[m++] = i;
    }
    if (sort) { for (let b = 0; b < 1024; b++) cnt[b + 1] += cnt[b]; for (let a = 0; a < m; a++) out[cnt[key[a]]++] = vis[a]; } else for (let a = 0; a < m; a++) out[a] = vis[a];
    this.drawn = this.geo.instanceCount = m; if (m) { this.idx.clearUpdateRanges(); this.idx.addUpdateRange(0, m); this.idx.needsUpdate = true; }
    if (this.nd) { if (this.nd < this.rows * 0.6) for (let r = 0; r < this.rows; r++) if (this.dirty[r]) this.tex.addUpdateRange(r * PER_ROW * F, PER_ROW * F); this.tex.needsUpdate = true; this.dirty.fill(0); this.nd = 0; }
  }
  dispose(): void { this.tex.dispose(); this.geo.dispose(); }
}
