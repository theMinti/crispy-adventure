// Engel ızgarası + 2B görünürlük çokgeni. Bu proje için yazıldı.
// Teknik: "yalnız engel uçlarına bak" açı taraması — Red Blob Games "2D Visibility" (Amit Patel) ve Byron Knoll'un visibility-polygon'uyla
// (npm visibility-polygon, MIT; kaynağı okundu) bilinen yöntem. Buradaki uygulama farklı: parçalar karo ızgarasında olduğu için yığın (heap)
// yerine uç açılarının ±ε'una DDA ışını atılır; karedeki maliyet ≈ uç × ışın boyu, ayırma yok.
import { edgeOpaque } from '../../core/grid';
import type { World } from '../../core/types';

export class Occluders {
  readonly N: number; readonly n: Uint8Array; readonly w: Uint8Array; readonly blk: Uint8Array;
  private cand: Uint8Array; private known: number[] = []; private knownSet = new Set<number>();
  /** son değişen kenarların [x0,z0,x1,z1] listesi (karo) */ changed: number[] = [];
  constructor(private world: World) {
    const N = this.N = world.N; this.n = new Uint8Array(N * N); this.w = new Uint8Array(N * N); this.blk = new Uint8Array(N * N); this.cand = new Uint8Array((N + 1) * (N + 1));
    for (let i = 0; i < N * N; i++) { if (world.edgeN[i]) this.n[i] = +edgeOpaque(world, i * 2); if (world.edgeW[i]) this.w[i] = +edgeOpaque(world, i * 2 + 1); if (world.block[i] === 2) this.blk[i] = 1; }
    for (const k of world.edges.keys()) this.know(k);
    for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) this.corner(x, z);
  }
  private know(k: number): void { if (!this.knownSet.has(k)) { this.knownSet.add(k); this.known.push(k); } }
  private eN(x: number, z: number): number { const N = this.N; if (x < 0 || x >= N || z < 0 || z >= N) return 0; const i = z * N + x; return this.n[i] | (z > 0 && this.blk[i] !== this.blk[i - N] ? 1 : 0); }
  private eW(x: number, z: number): number { const N = this.N; if (x < 0 || x >= N || z < 0 || z >= N) return 0; const i = z * N + x; return this.w[i] | (x > 0 && this.blk[i] !== this.blk[i - 1] ? 1 : 0); }
  private corner(x: number, z: number): void {
    const W = this.eN(x - 1, z), E = this.eN(x, z), U = this.eW(x, z - 1), D = this.eW(x, z);
    this.cand[z * (this.N + 1) + x] = (W | E | U | D) && !(W && E && !U && !D) && !(U && D && !W && !E) ? 1 : 0;
  }
  /** Durumlu kenarları tara (kapı, pencere, oyuncu duvarı). dirtyEdges'e bel bağlamaz: bir karede birkaç tik geçebilir. */
  syncEdges(): boolean {
    const w = this.world; this.changed.length = 0; if (w.edges.size > this.known.length || w.edges.size) for (const k of w.edges.keys()) this.know(k);
    for (let q = 0; q < this.known.length; q++) { const k = this.known[q], i = k >> 1, A = k & 1 ? this.w : this.n, v = +edgeOpaque(w, k); if (A[i] === v) continue; A[i] = v; const x = i % this.N, z = (i / this.N) | 0; this.corner(x, z); this.corner(k & 1 ? x : x + 1, k & 1 ? z + 1 : z); this.changed.push(k); }
    return this.changed.length > 0;
  }
  syncBlock(): boolean {
    const N = this.N, b = this.world.block, B = this.blk; let any = false;
    for (let i = 0; i < b.length; i++) { const v = b[i] === 2 ? 1 : 0; if (v === B[i]) continue; B[i] = v; any = true; const x = i % N, z = (i / N) | 0; this.corner(x, z); this.corner(x + 1, z); this.corner(x, z + 1); this.corner(x + 1, z + 1); }
    return any;
  }

  /** Işının ulaştığı mesafe; `cosHit` çarpılan yüzle geliş açısı (0: çarpmadı). Yüksek eşyanın ARKA yüzünde durur ki eşyanın kendisi görünsün. */
  cosHit = 0;
  ray(ox: number, oz: number, dx: number, dz: number, max: number): number {
    const N = this.N, eN = this.n, eW = this.w, blk = this.blk; let x = Math.floor(ox), z = Math.floor(oz); this.cosHit = 0; if (x < 0 || z < 0 || x >= N || z >= N) return max;
    const ix = Math.abs(1 / (dx || 1e-12)), iz = Math.abs(1 / (dz || 1e-12)); let tx = (dx > 0 ? x + 1 - ox : ox - x) * ix, tz = (dz > 0 ? z + 1 - oz : oz - z) * iz, i = z * N + x, inb = 0;
    for (;;) {
      let t: number, op: number, ax: number;
      if (tx < tz) { t = tx; if (t >= max) return max; tx += ix; ax = 1; if (dx > 0) { if (++x >= N) return Math.min(max, t); i++; op = eW[i]; } else { if (x === 0) return Math.min(max, t); op = eW[i]; x--; i--; } }
      else { t = tz; if (t >= max) return max; tz += iz; ax = 0; if (dz > 0) { if (++z >= N) return Math.min(max, t); i += N; op = eN[i]; } else { if (z === 0) return Math.min(max, t); op = eN[i]; z--; i -= N; } }
      const b = blk[i]; if (op || (inb && !b)) { this.cosHit = Math.abs(ax ? dx : dz); return t; } inb = b;
    }
  }
  /** (x0,z0)→(x1,z1) açık mı (ışık). useBlk: yüksek eşya da keser. */
  clear(x0: number, z0: number, x1: number, z1: number, useBlk: boolean): boolean {
    const N = this.N, eN = this.n, eW = this.w, blk = this.blk; let x = Math.floor(x0), z = Math.floor(z0); const X = Math.floor(x1), Z = Math.floor(z1); if (x === X && z === Z) return true;
    const dx = x1 - x0, dz = z1 - z0, ix = Math.abs(1 / (dx || 1e-12)), iz = Math.abs(1 / (dz || 1e-12)); let tx = (dx > 0 ? x + 1 - x0 : x0 - x) * ix, tz = (dz > 0 ? z + 1 - z0 : z0 - z) * iz, i = z * N + x, inb = 0;
    for (let g = 0; g < 160; g++) {
      if (tx < tz) { if (tx >= 1) return true; tx += ix; if (dx > 0) { if (++x >= N) return false; if (eW[++i]) return false; } else { if (eW[i]) return false; if (--x < 0) return false; i--; } }
      else { if (tz >= 1) return true; tz += iz; if (dz > 0) { if (++z >= N) return false; i += N; if (eN[i]) return false; } else { if (eN[i]) return false; if (--z < 0) return false; i -= N; } }
      if (useBlk) { const b = blk[i]; if (inb && !b) return false; inb = b; }
      if (x === X && z === Z) return true;
    }
    return true;
  }

  private ang = new Float64Array(8192);
  /** Görünürlük çokgeni: out = [x,z]*; ilk nokta merkez. Dönen: nokta sayısı. ext: duvar payı (m, yüze dik). */
  polygon(ox: number, oz: number, half: number, ext: number, out: Float32Array): number {
    const N = this.N, A = this.ang, C = this.cand, M = N + 1; let na = 0; const R = half * 1.4143 + 3, cap = Math.min(A.length, (out.length / 2 - 4) >> 1);
    for (let k = 0; k < 72; k++) A[na++] = -Math.PI + (k + 0.31) * (Math.PI / 36);
    const x0 = Math.max(0, Math.ceil(ox - half)), x1 = Math.min(N, Math.floor(ox + half)), z0 = Math.max(0, Math.ceil(oz - half)), z1 = Math.min(N, Math.floor(oz + half));
    for (let z = z0; z <= z1; z++) for (let k = z * M + x0, x = x0; x <= x1; x++, k++) if (C[k] && na < cap) A[na++] = Math.atan2(z - oz, x - ox);
    const S = A.subarray(0, na).sort(); let p = 2, prev = -9; out[0] = ox; out[1] = oz; const E = 1.5e-4;
    for (let k = 0; k < na; k++) {
      const a = S[k]; if (a - prev < 1e-6) continue; prev = a;
      for (let s = -1; s <= 1; s += 2) { const c = Math.cos(a + s * E), q = Math.sin(a + s * E); let t = this.ray(ox, oz, c, q, R); if (this.cosHit > 0) t += (ext + t * 0.006) / Math.max(this.cosHit, 0.28); out[p++] = ox + c * t; out[p++] = oz + q * t; }
    }
    out[p++] = out[2]; out[p++] = out[3]; return p >> 1;
  }
}
