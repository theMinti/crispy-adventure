// Işık ızgarası: her kaynağın katkısı (yama) bir kez hesaplanır, sabit noktalı toplama eklenir/çıkarılır (tamsayı → birikme hatası yok).
// Yanıp sönenler ayrı kanalda durur; titreşim GPU'daki birleştirme geçişinde çarpılır (CPU'ya yük değil). Bu proje için yazıldı.
// Yayılım: duvarda duran düz ışın (karo DDA) + kapı/köşe dönen taşma (BFS); "flood fill + görüş hattı" fikri için bkz. künye.
import * as THREE from 'three';
import type { Occluders } from './occl';
import type { World } from '../../core/types';

export const RES = 2;              // karo başına teksel
const FX = 1024, MAXR = 24;        // sabit nokta ölçeği, en büyük yarıçap (m)
export interface Source { x: number; z: number; y: number; r: number; cr: number; cg: number; cb: number; flick: number /*0..1*/; seed: number; sky: 0 | 1 | 2 /*0 lamba, 1 pencere/kapı gökyüzü payı, 2 yumuşak dolgu*/; nx: number; nz: number; on: boolean;
  /* iç durum */ patch: Uint16Array | null; x0: number; z0: number; w: number; h: number; stale: boolean; queued: boolean; dead: boolean; baked: { cr: number; cg: number; cb: number; flick: number } | null }

export function source(x: number, z: number, y: number, r: number, col: THREE.Color, k: number, o: Partial<Source> = {}): Source {
  return { x, z, y, r: Math.min(MAXR, r), cr: col.r * k, cg: col.g * k, cb: col.b * k, flick: 0, seed: ((x * 12.9898 + z * 78.233) % 1 + 1) % 1, sky: 0, nx: 0, nz: 0, on: true, patch: null, x0: 0, z0: 0, w: 0, h: 0, stale: true, queued: false, dead: false, baked: null, ...o };
}

const half = new Uint16Array(FX * 12 + 1); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(i / FX);
const HMAX = half.length - 1, h16 = (v: number) => half[v < 0 ? 0 : v > HMAX ? HMAX : v], ONE = THREE.DataUtils.toHalfFloat(1);

export class LightGrid {
  readonly M: number; private A: Int32Array /*sabit rgb + gök*/; private F: Int32Array /*titrek rgb*/; private Fs: Uint8Array /*faz*/;
  readonly tex: THREE.DataTexture; readonly flickTex: THREE.DataTexture; private d: Uint16Array; private fd: Uint16Array; private indoor: Uint8Array;
  private queue: Source[] = []; bakes = 0;
  private rects: number[] = []; /* x0,z0,x1,z1,titrek? */
  constructor(private occ: Occluders, private world: World) {
    const M = this.M = world.N * RES; this.A = new Int32Array(M * M * 4); this.F = new Int32Array(M * M * 3); this.Fs = new Uint8Array(M * M); this.indoor = new Uint8Array(world.N * world.N);
    for (let i = 0; i < this.indoor.length; i++) this.indoor[i] = world.bld[i] ? 1 : 0;
    this.d = new Uint16Array(M * M * 4); this.fd = new Uint16Array(M * M * 4);
    const mk = (d: Uint16Array) => { const t = new THREE.DataTexture(d as unknown as Uint16Array<ArrayBuffer>, M, M, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    this.tex = mk(this.d); this.flickTex = mk(this.fd); this.mark(0, 0, M - 1, M - 1, 1);
  }
  /** Kirli bölge listesi: uzak kaynakların birleşimi tüm haritayı kapsamasın; yalnız kazançlıysa sonuncuyla birleştir. */
  private mark(x0: number, z0: number, x1: number, z1: number, f = 0): void {
    if (x1 < x0 || z1 < z0) return; const R = this.rects, l = R.length - 5; if (l >= 0) { const a = Math.min(x0, R[l]), b = Math.min(z0, R[l + 1]), c = Math.max(x1, R[l + 2]), d = Math.max(z1, R[l + 3]); if ((c - a + 1) * (d - b + 1) <= 1.15 * ((x1 - x0 + 1) * (z1 - z0 + 1) + (R[l + 2] - R[l] + 1) * (R[l + 3] - R[l + 1] + 1))) { R[l] = a; R[l + 1] = b; R[l + 2] = c; R[l + 3] = d; R[l + 4] |= f; return; } }
    R.push(x0, z0, x1, z1, f); if (R.length > 5 * 260) { const M = this.M - 1; R.length = 0; R.push(0, 0, M, M, 1); }
  }
  /** Kaynağın durumunu ister; hesap kuyruğa girer. */
  touch(s: Source, first = false): void { if (s.queued) return; s.queued = true; if (first) this.queue.unshift(s); else this.queue.push(s); }
  get pending(): number { return this.queue.length; }
  /** Yakındakiler önce: kuyruğu odağa göre sırala. */
  sortQueue(x: number, z: number): void { this.queue.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - (b.x - x) ** 2 - (b.z - z) ** 2); }
  /** En çok ms kadar iş yap. */
  work(ms: number, min = 1): void { if (!this.queue.length) return; const t = performance.now(); let n = 0, q = 0; while (q < this.queue.length && (n < min || performance.now() - t < ms)) { const s = this.queue[q++]; s.queued = false; this.apply(s); n++; } if (q === this.queue.length) this.queue.length = 0; else this.queue.splice(0, q); }

  private apply(s: Source): void {
    if (s.baked && s.patch) this.add(s, -1); s.baked = null;
    if (!s.on || s.dead) return;
    if (s.stale || !s.patch) { this.bake(s); s.stale = false; }
    s.baked = { cr: s.cr, cg: s.cg, cb: s.cb, flick: s.flick }; this.add(s, 1);
  }
  private add(s: Source, sign: 1 | -1): void {
    const { A, F, Fs, M } = this, P = s.patch!, b = s.baked!; const fl = b.flick > 0 && !s.sky, r = Math.round(b.cr * 256), g = Math.round(b.cg * 256), l = Math.round(b.cb * 256), sd = 1 + ((s.seed * 254) | 0);
    for (let j = 0, p = 0; j < s.h; j++) { let k = (s.z0 + j) * M + s.x0; for (let i = 0; i < s.w; i++, p++, k++) { const v = P[p]; if (!v) continue;
      if (s.sky === 1) A[k * 4 + 3] += sign * v; else if (fl) { F[k * 3] += sign * ((v * r) >> 8); F[k * 3 + 1] += sign * ((v * g) >> 8); F[k * 3 + 2] += sign * ((v * l) >> 8); if (sign > 0) Fs[k] = sd; } else { A[k * 4] += sign * ((v * r) >> 8); A[k * 4 + 1] += sign * ((v * g) >> 8); A[k * 4 + 2] += sign * ((v * l) >> 8); } } }
    this.mark(s.x0, s.z0, s.x0 + s.w - 1, s.z0 + s.h - 1, fl ? 1 : 0);
  }

  private bfsD = new Float32Array((2 * MAXR + 3) ** 2); private bfsQ = new Int32Array((2 * MAXR + 3) ** 2); private tmp = new Uint16Array((2 * MAXR * RES + 4) ** 2);
  private bake(s: Source): void {
    this.bakes++; const { occ, M } = this, N = occ.N, r = s.r, x0 = Math.max(0, Math.floor((s.x - r) * RES)), z0 = Math.max(0, Math.floor((s.z - r) * RES)), x1 = Math.min(M, Math.ceil((s.x + r) * RES)), z1 = Math.min(M, Math.ceil((s.z + r) * RES)), w = Math.max(0, x1 - x0), h = Math.max(0, z1 - z0);
    s.x0 = x0; s.z0 = z0; s.w = w; s.h = h; if (!s.patch || s.patch.length !== w * h) s.patch = new Uint16Array(w * h); const P = s.patch; P.fill(0); if (!w || !h) return;
    const T = Math.ceil(r) + 1, W = 2 * T + 1, tx0 = Math.floor(s.x) - T, tz0 = Math.floor(s.z) - T, D = this.bfsD, Q = this.bfsQ; const lamp = s.sky !== 1, useBlk = lamp && s.y < 2;
    if (lamp) { // köşe dönen dolaylı ışık: karo üzerinde en kısa yol
      D.fill(1e9, 0, W * W); let qh = 0, qt = 0; D[T * W + T] = 0; Q[qt++] = T * W + T;
      while (qh < qt) { const c = Q[qh++], lx = c % W, lz = (c / W) | 0, gx = tx0 + lx, gz = tz0 + lz, d = D[c] + 1, i = gz * N + gx; if (d > r) continue;
        if (gx > 0 && lx > 0 && D[c - 1] > 1e8 && !occ.w[i]) { D[c - 1] = d; Q[qt++] = c - 1; } if (gx < N - 1 && lx < W - 1 && D[c + 1] > 1e8 && !occ.w[i + 1]) { D[c + 1] = d; Q[qt++] = c + 1; }
        if (gz > 0 && lz > 0 && D[c - W] > 1e8 && !occ.n[i]) { D[c - W] = d; Q[qt++] = c - W; } if (gz < N - 1 && lz < W - 1 && D[c + W] > 1e8 && !occ.n[i + N]) { D[c + W] = d; Q[qt++] = c + W; } }
    }
    const h2 = s.y * s.y * 0.55 + 1.4, r2 = r * r, ox = s.x, oz = s.z, soft = s.sky === 2;
    for (let j = 0, p = 0; j < h; j++) { const pz = (z0 + j + 0.5) / RES, tz = Math.floor(pz); for (let i = 0; i < w; i++, p++) {
      const px = (x0 + i + 0.5) / RES, dx = px - ox, dz = pz - oz, d2 = dx * dx + dz * dz; if (d2 >= r2) continue; const tx = Math.floor(px), win = (1 - d2 / r2) ** 2;
      if (!lamp) { if (!this.indoor[tz * N + tx]) continue; const c = dx * s.nx + dz * s.nz; if (c <= 0) continue; if (occ.clear(ox, oz, px, pz, false)) P[p] = FX * 0.34 * win * Math.sqrt(c / Math.sqrt(d2 + 0.01)) / (1 + d2 * 0.3); continue; }
      const sp = D[(tz - tz0) * W + tx - tx0]; if (sp > 1e8) continue; // yolu yoksa ışık da yok
      const path = Math.max(Math.sqrt(d2), sp * 0.86); let v = 0.2 * Math.max(0, 1 - path / r) ** 2; if (soft) v *= 4; else if (occ.clear(ox, oz, px, pz, useBlk)) v += 0.86 * win * h2 / (h2 + d2);
      P[p] = v * FX; } }
    this.blur(s); this.blur(s);
  }
  /** Duvara saygılı 3×3 yumuşatma: arada opak kenar varsa komşu sayılmaz. */
  private blur(s: Source): void {
    const { w, h, x0, z0 } = s, P = s.patch!, T = this.tmp, { n: eN, w: eW, N } = this.occ;
    for (let ax = 0; ax < 2; ax++) { T.set(P); const st = ax ? w : 1;
      for (let j = 0, p = 0; j < h; j++) { const gz = z0 + j, tz = gz >> 1; for (let i = 0; i < w; i++, p++) { const gx = x0 + i, k = tz * N + (gx >> 1), c = T[p], g = ax ? gz : gx, m = ax ? j : i, L = ax ? h : w; let a = c, b = c;
        if (m > 0 && ((g & 1) || !(ax ? eN[k] : eW[k]))) a = T[p - st]; if (m < L - 1 && (!(g & 1) || !(ax ? eN[k + N] : eW[k + 1]))) b = T[p + st]; P[p] = (c * 2 + a + b + 2) >> 2; } } }
  }

  /** Değişen bölgeyi dokulara yaz. Dönen: bir şey değişti mi. */
  flush(): boolean {
    const { M, A, F, Fs, d, fd, indoor, rects: R, tex, flickTex } = this, N = M / RES; if (!R.length) return false; let rows = 0, any = false; for (let r = 0; r < R.length; r += 5) rows += R[r + 3] - R[r + 1] + 1; const whole = rows > 500 || tex.version === 0;
    for (let r = 0; r < R.length; r += 5) { const x0 = R[r], x1 = R[r + 2], f = R[r + 4] > 0; any ||= f;
      for (let z = R[r + 1]; z <= R[r + 3]; z++) { for (let x = x0, k = z * M + x0; x <= x1; x++, k++) { const q = k * 4; d[q] = h16(A[q]); d[q + 1] = h16(A[q + 1]); d[q + 2] = h16(A[q + 2]); d[q + 3] = indoor[(z >> 1) * N + (x >> 1)] ? h16(Math.min(FX * 0.42, FX * 0.05 + A[q + 3])) : ONE; }
        if (f) for (let x = x0, k = z * M + x0; x <= x1; x++, k++) { const q = k * 4, e = k * 3; fd[q] = h16(F[e]); fd[q + 1] = h16(F[e + 1]); fd[q + 2] = h16(F[e + 2]); fd[q + 3] = half[Math.round(Fs[k] / 255 * FX)]; }
        if (!whole) { tex.addUpdateRange((z * M + x0) * 4, (x1 - x0 + 1) * 4); if (f) flickTex.addUpdateRange((z * M + x0) * 4, (x1 - x0 + 1) * 4); } } }
    /* çizilmeden biriken bir "tümü" yüklemesi parçaya düşmesin */ if (whole) this.wholeV = true; if (this.wholeV) { tex.clearUpdateRanges(); flickTex.clearUpdateRanges(); }
    tex.needsUpdate = true; if (any || this.wholeV) flickTex.needsUpdate = true; R.length = 0; return true;
  }
  /** true: bekleyen tam yükleme var (LightCompose çizince sıfırlar) */ wholeV = false;
  /** CPU okuması: yapay ışık parlaklığı (0..~1.5) */
  lumAt(x: number, z: number): number { const M = this.M, i = Math.floor(z * RES) * M + Math.floor(x * RES); if (x < 0 || z < 0 || x * RES >= M || z * RES >= M) return 0; const { A, F } = this, q = i * 4, f = i * 3; return ((A[q] + F[f]) * 0.3 + (A[q + 1] + F[f + 1]) * 0.55 + (A[q + 2] + F[f + 2]) * 0.15) / FX; }
  skyAt(x: number, z: number): number { const N = this.occ.N; if (x < 0 || z < 0 || x >= N || z >= N) return 1; return this.indoor[(z | 0) * N + (x | 0)] ? Math.min(0.42, 0.05 + this.A[(Math.floor(z * RES) * this.M + Math.floor(x * RES)) * 4 + 3] / FX) : 1; }
  dispose(): void { this.tex.dispose(); this.flickTex.dispose(); }
}
