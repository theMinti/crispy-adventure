// Arazi verisinden GPU dokuları: yükseklik, canlı kazı/krater, yüzey ağırlıkları, yol ekseni, sürüm yönü, su seviyesi, bina yakınlığı.
import * as THREE from 'three';
import { Surface, type MapData, type SimView } from '../../core/types';
import { hash2 } from '../../core/rng';

const NEAR = THREE.NearestFilter, LIN = THREE.LinearFilter;
function tex(d: Float32Array | Uint8Array | Uint16Array, w: number, h: number, f: THREE.PixelFormat, t: THREE.TextureDataType, filter: THREE.MagnificationTextureFilter): THREE.DataTexture {
  const x = new THREE.DataTexture(d as any, w, h, f, t); x.minFilter = x.magFilter = filter; x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; x.generateMipmaps = false; x.colorSpace = THREE.NoColorSpace; x.needsUpdate = true; x.onUpdate = () => { x.userData.up = true; }; return x;
}
/** Kısmi yükleme; ilk tam yüklemeden önce aralık eklenmez (three ilk yüklemede yalnız aralığı yollar). */
function part(t: THREE.DataTexture, start: number, count: number): void { if (t.userData.up) t.addUpdateRange(start, count); }
const half = THREE.DataUtils.toHalfFloat;
const KERN = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
const b8 = (v: number) => v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
/** Zeminde iz bırakan (görünür taban lekesi olan) yapılar; gizli düşman yapılarını ele vermemek için mayın/EYP/tünel/zula yok. */
const PAD = new Set(['hq', 'bunker', 'mgnest', 'dronehub', 'ammo', 'jammer']);

export class GroundMaps {
  readonly N: number; readonly W: number;
  /** R32F köşe yüksekliği */ height: THREE.DataTexture;
  /** RGBA16F: eğim x, eğim z, eğrilik, su seviyesi (köşe) */ slope: THREE.DataTexture;
  /** RGBA32F: dig (yumuşatılmış), krater, siper yönü (0..1 → 0..PI), tünel (hücre) */ dyn: THREE.DataTexture;
  /** RGBA8 ×3: yüzey ağırlıkları */ splat: THREE.DataTexture[] = [];
  /** RGBA16F: yol ekseninden sapma x,z; kesik çizgi fazı; şerit maskesi */ road: THREE.DataTexture;
  /** RGBA8: sürüm yönü cos,sin; parsel karması; yapı yakınlığı */ misc: THREE.DataTexture;
  waterY: Float32Array; flow: Float32Array; hasWater = false; minH = Infinity; maxH = -Infinity;
  private d: Float32Array; private sp: Uint8Array[]; private mi: Uint8Array; private active = new Map<number, number>(); private sig = -1; private rows = new Set<number>();
  private weights = new Float32Array(10);

  constructor(private map: MapData, private sim: SimView) {
    const N = this.N = map.size, W = this.W = N + 1, h = map.height;
    for (let i = 0; i < h.length; i++) { if (h[i] < this.minH) this.minH = h[i]; if (h[i] > this.maxH) this.maxH = h[i]; }
    this.height = tex(new Float32Array(h), W, W, THREE.RedFormat, THREE.FloatType, NEAR);
    this.waterY = new Float32Array(W * W); this.flow = new Float32Array(W * W * 2); this.solveWater();
    const s = new Uint16Array(W * W * 4), H = (i: number, j: number) => h[Math.min(N, Math.max(0, j)) * W + Math.min(N, Math.max(0, i))];
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4, c = H(i, j);
      const sx = (H(i + 1, j) - H(i - 1, j)) / (Math.min(N, i + 1) - Math.max(0, i - 1)), sz = (H(i, j + 1) - H(i, j - 1)) / (Math.min(N, j + 1) - Math.max(0, j - 1));
      const cur = (H(i + 2, j) + H(i - 2, j) + H(i, j + 2) + H(i, j - 2)) / 4 - c; // + çukur, - tepe
      s[k] = half(sx); s[k + 1] = half(sz); s[k + 2] = half(cur); s[k + 3] = half(this.waterY[j * W + i]);
    }
    this.slope = tex(s, W, W, THREE.RGBAFormat, THREE.HalfFloatType, LIN);
    this.d = new Float32Array(N * N * 4); const T = sim.terrain;
    for (let k = 0; k < N * N; k++) { this.d[k * 4] = T.dig[k]; this.d[k * 4 + 1] = T.crater[k]; this.d[k * 4 + 3] = T.tunnel[k] ? 1 : 0; }
    this.dyn = tex(this.d, N, N, THREE.RGBAFormat, THREE.FloatType, NEAR); this.trenchDir(0, 0, N - 1, N - 1);
    this.sp = [0, 1, 2].map(() => new Uint8Array(N * N * 4)); this.splatRect(0, 0, N - 1, N - 1);
    this.mi = new Uint8Array(N * N * 4); this.fields();
    this.splat = this.sp.map(a => tex(a, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, LIN));
    this.misc = tex(this.mi, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, LIN); this.structures();
    this.road = tex(this.roads(), N, N, THREE.RGBAFormat, THREE.HalfFloatType, LIN);
  }

  // ---------------------------------------------------------------- yüzey ağırlıkları (5x5 binom bulanıklık → merdiven basamağı görünmez)
  private splatRect(x0: number, z0: number, x1: number, z1: number): void {
    const N = this.N, S = this.sim.terrain.surface, w = this.weights;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      w.fill(0);
      for (let b = -2; b <= 2; b++) { const jj = Math.min(N - 1, Math.max(0, j + b)) * N, kb = KERN[b + 2]; for (let a = -2; a <= 2; a++) w[S[jj + Math.min(N - 1, Math.max(0, i + a))]] += kb * KERN[a + 2]; }
      const k = (j * N + i) * 4, [A, B, C] = this.sp;
      A[k] = b8(w[Surface.Grass]); A[k + 1] = b8(w[Surface.Dirt]); A[k + 2] = b8(w[Surface.Mud]); A[k + 3] = b8(w[Surface.Road]);
      B[k] = b8(w[Surface.Concrete]); B[k + 1] = b8(w[Surface.Sand]); B[k + 2] = b8(w[Surface.Water]); B[k + 3] = b8(w[Surface.Field]);
      C[k] = b8(w[Surface.Rubble]); C[k + 1] = b8(w[Surface.Floor]); C[k + 3] = 255;
    }
  }
  /** Her siper hücresine yerel siper doğrultusu (PCA, 16 yöne yuvarlanmış) */
  private trenchDir(x0: number, z0: number, x1: number, z1: number): void {
    const N = this.N, D = this.sim.terrain.dig, R = 3; x0 = Math.max(0, x0 - R); z0 = Math.max(0, z0 - R); x1 = Math.min(N - 1, x1 + R); z1 = Math.min(N - 1, z1 + R);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      if (D[j * N + i] < 0.3) continue; let n = 0, mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
      for (let b = Math.max(0, j - R); b <= Math.min(N - 1, j + R); b++) for (let a = Math.max(0, i - R); a <= Math.min(N - 1, i + R); a++) if (D[b * N + a] > 0.3) { n++; mx += a; mz += b; xx += a * a; zz += b * b; xz += a * b; }
      mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz;
      let th = 0.5 * Math.atan2(2 * xz, xx - zz); if (th < 0) th += Math.PI; this.d[(j * N + i) * 4 + 2] = (Math.round(th / Math.PI * 8) % 8) / 8;
    }
  }
  // ---------------------------------------------------------------- yol ekseni
  private roads(): Uint16Array {
    const N = this.N, S = this.map.surface, out = new Uint16Array(N * N * 4), R = 9, isR = (k: number) => S[k] === Surface.Road;
    const along = new Float32Array(N * N).fill(-1), q: number[] = [];
    const flood = (src: number, mark: Float32Array): number => { q.length = 0; q.push(src); mark[src] = 0; let last = src; for (let p = 0; p < q.length; p++) { const k = last = q[p], x = k % N, z = (k / N) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = x + a, j = z + b; if (i < 0 || j < 0 || i >= N || j >= N) continue; const e = j * N + i, w = mark[k] + (a && b ? 1.414 : 1); if (isR(e) && (mark[e] < 0 || w < mark[e] - 0.05)) { mark[e] = w; if (q.length < N * N * 6) q.push(e); } } } return last; };
    const tmp = new Float32Array(N * N).fill(-1); for (let k = 0; k < N * N; k++) if (isR(k) && along[k] < 0) { const far = flood(k, tmp); flood(far, along); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i; let near = isR(k), al = along[k];
      if (!near) for (let b = -1; b <= 1 && !near; b++) for (let a = -1; a <= 1; a++) { const e = Math.min(N - 1, Math.max(0, j + b)) * N + Math.min(N - 1, Math.max(0, i + a)); if (isR(e)) { near = true; al = along[e]; break; } }
      if (!near) continue; let n = 0, mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
      for (let b = Math.max(-R, -j); b <= Math.min(R, N - 1 - j); b++) for (let a = Math.max(-R, -i); a <= Math.min(R, N - 1 - i); a++) if (a * a + b * b <= R * R && isR(k + b * N + a)) { n++; mx += a; mz += b; xx += a * a; zz += b * b; xz += a * b; }
      mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz;
      const tr = xx + zz, df = Math.sqrt((xx - zz) ** 2 + 4 * xz * xz), an = df / Math.max(tr, 1e-3), th = 0.5 * Math.atan2(2 * xz, xx - zz), nx = -Math.sin(th), nz = Math.cos(th);
      const l = -(mx * nx + mz * nz); // eksene dik sapma; vektör olarak saklanır (işaret belirsizliği yok)
      out[k * 4] = half(l * nx); out[k * 4 + 1] = half(l * nz); out[k * 4 + 2] = half(Math.cos(al * Math.PI * 2 / 7)); out[k * 4 + 3] = half(Math.min(1, Math.max(0, (an - 0.34) / 0.16)));
    }
    return out;
  }
  // ---------------------------------------------------------------- tarla parselleri
  private fields(): void {
    const N = this.N, S = this.map.surface, seen = new Uint8Array(N * N), M = this.mi, q: number[] = []; for (let k = 0; k < N * N; k++) { M[k * 4] = 255; M[k * 4 + 1] = 128; }
    for (let s = 0; s < N * N; s++) {
      if (S[s] !== Surface.Field || seen[s]) continue; q.length = 0; q.push(s); seen[s] = 1; let mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
      for (let p = 0; p < q.length; p++) { const k = q[p], x = k % N, z = (k / N) | 0; mx += x; mz += z; xx += x * x; zz += z * z; xz += x * z; if (x > 0 && !seen[k - 1] && S[k - 1] === Surface.Field) { seen[k - 1] = 1; q.push(k - 1); } if (x < N - 1 && !seen[k + 1] && S[k + 1] === Surface.Field) { seen[k + 1] = 1; q.push(k + 1); } if (z > 0 && !seen[k - N] && S[k - N] === Surface.Field) { seen[k - N] = 1; q.push(k - N); } if (z < N - 1 && !seen[k + N] && S[k + N] === Surface.Field) { seen[k + N] = 1; q.push(k + N); } }
      const n = q.length; mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz; let th = Math.abs(xx - zz) + Math.abs(xz) < 0.2 * (xx + zz) ? 0 : 0.5 * Math.atan2(2 * xz, xx - zz); th = Math.round(th / (Math.PI / 12)) * Math.PI / 12;
      const c = Math.cos(th), si = Math.sin(th);
      for (const k of q) { const x = k % N - mx, z = ((k / N) | 0) - mz, u = Math.floor((x * c + z * si) / 30), v = Math.floor((-x * si + z * c) / 19), hsh = hash2(u + s, v, 5), t2 = hsh > 0.72 ? th + Math.PI / 2 : th; M[k * 4] = b8(Math.cos(t2) * 0.5 + 0.5); M[k * 4 + 1] = b8(Math.sin(t2) * 0.5 + 0.5); M[k * 4 + 2] = b8(hash2(u, v + s, 9)); }
    }
    // komşu hücrelere taşır (warp'lı örneklemede kenar bozulmasın)
    for (let it = 0; it < 3; it++) { const src = seen.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (src[k]) continue; for (const e of [k - 1, k + 1, k - N, k + N]) if (src[e]) { seen[k] = 1; M[k * 4] = M[e * 4]; M[k * 4 + 1] = M[e * 4 + 1]; M[k * 4 + 2] = M[e * 4 + 2]; break; } } }
  }
  // ---------------------------------------------------------------- su seviyesi
  private solveWater(): void {
    const N = this.N, W = this.W, S = this.map.surface, h = this.map.height, Y = this.waterY, seen = new Uint8Array(N * N); Y.set(h); const q: number[] = [], vert = new Int32Array(W * W).fill(-1); let comp = 0;
    for (let s = 0; s < N * N; s++) {
      if (S[s] !== Surface.Water || seen[s]) continue; this.hasWater = true; comp++; q.length = 0; q.push(s); seen[s] = 1; const V: number[] = []; let mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
      for (let p = 0; p < q.length; p++) { const k = q[p], x = k % N, z = (k / N) | 0; mx += x; mz += z; xx += x * x; zz += z * z; xz += x * z; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = (z + b) * W + x + a; if (vert[v] !== comp) { vert[v] = comp; V.push(v); } } for (const e of [x > 0 ? k - 1 : -1, x < N - 1 ? k + 1 : -1, z > 0 ? k - N : -1, z < N - 1 ? k + N : -1]) if (e >= 0 && !seen[e] && S[e] === Surface.Water) { seen[e] = 1; q.push(e); } }
      const n = q.length; mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz; const th = 0.5 * Math.atan2(2 * xz, xx - zz), ax = Math.cos(th), az = Math.sin(th);
      const wet = (i: number, j: number) => i >= 0 && j >= 0 && i < N && j < N && S[j * N + i] === Surface.Water; const rim: number[] = [], inner: number[] = [];
      for (const v of V) { const x = v % W, z = (v / W) | 0; (wet(x - 1, z - 1) && wet(x, z - 1) && wet(x - 1, z) && wet(x, z) ? inner : rim).push(v); }
      const rh = rim.map(v => h[v]).sort((a, b) => a - b), qa = (t: number) => rh.length ? rh[Math.min(rh.length - 1, Math.floor(t * rh.length))] : 0; const lo = qa(0.2), hi = qa(0.8);
      if (hi - lo < 0.9) { for (const v of V) Y[v] = lo - 0.12; }
      else { // eğimli ırmak: kıyıdan içeri Laplace
        for (const v of rim) Y[v] = h[v] - 0.1; for (const v of inner) Y[v] = (lo + hi) / 2;
        for (let it = 0; it < 90; it++) for (const v of inner) Y[v] += ((Y[v - 1] + Y[v + 1] + Y[v - W] + Y[v + W]) / 4 - Y[v]) * 1.7;
      }
      for (const v of V) Y[v] = Math.max(Y[v], h[v] + 0.05);
      const pond = hi - lo < 0.9 && Math.sqrt((xx - zz) ** 2 + 4 * xz * xz) / Math.max(1e-3, xx + zz) < 0.6;
      for (const v of V) { // akış: yerel su şeridinin doğrultusu
        const x = v % W, z = (v / W) | 0; let c = 0, sx = 0, sz = 0, a = 0, b = 0, d = 0; for (let j = -6; j < 6; j++) for (let i = -6; i < 6; i++) if (wet(x + i, z + j)) { c++; sx += i; sz += j; a += i * i; b += j * j; d += i * j; }
        sx /= c; sz /= c; a = a / c - sx * sx; b = b / c - sz * sz; d = d / c - sx * sz; const t2 = 0.5 * Math.atan2(2 * d, a - b), an = Math.sqrt((a - b) ** 2 + 4 * d * d) / Math.max(1e-3, a + b); let fx = Math.cos(t2), fz = Math.sin(t2); if (fx * ax + fz * az < 0) { fx = -fx; fz = -fz; } const st = pond ? 0 : 0.35 + an * 0.65; this.flow[v * 2] = fx * st; this.flow[v * 2 + 1] = fz * st;
      }
    }
  }
  // ---------------------------------------------------------------- yapı ayak izleri
  private static pads(s: SimView['structures'][number]): boolean { return s.isBuilding || (s.alive && s.built > 0.05 && PAD.has(s.type)); }
  /** Yapı kümesi değiştiyse yakınlık kanalını yeniden yazar. */
  structures(): boolean {
    let sig = 7; for (const s of this.sim.structures) if (GroundMaps.pads(s)) sig = (Math.imul(sig, 31) + s.id * 7 + (s.alive ? 1 : 2)) | 0;
    if (sig === this.sig) return false; this.sig = sig; const N = this.N, M = this.mi; for (let k = 0; k < N * N; k++) M[k * 4 + 3] = 0;
    for (const s of this.sim.structures) {
      if (!GroundMaps.pads(s)) continue; const R = Math.hypot(s.w, s.d) / 2 + 2.5, c = Math.cos(s.yaw), n = Math.sin(s.yaw), pit = s.isBuilding ? 1 : 0.8;
      for (let j = Math.max(0, Math.floor(s.z - R)); j <= Math.min(N - 1, s.z + R); j++) for (let i = Math.max(0, Math.floor(s.x - R)); i <= Math.min(N - 1, s.x + R); i++) {
        const dx = i + 0.5 - s.x, dz = j + 0.5 - s.z, u = Math.abs(dx * c + dz * n) - s.w / 2, v = Math.abs(-dx * n + dz * c) - s.d / 2, d = Math.max(u, v) > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v);
        const t = Math.min(1, Math.max(0, 1 - (d + 0.3) / 2.1)) * pit, k = (j * N + i) * 4 + 3; if (t * 255 > M[k]) M[k] = b8(t);
      }
    }
    this.misc.needsUpdate = true; return true;
  }
  // ---------------------------------------------------------------- canlı güncelleme
  /** Hücre dikdörtgeni değişti (kazı/krater/yüzey/tünel). */
  touch(x0: number, z0: number, x1: number, z1: number): void {
    const N = this.N, T = this.sim.terrain, d = this.d; x0 = Math.max(0, x0 | 0); z0 = Math.max(0, z0 | 0); x1 = Math.min(N - 1, x1 | 0); z1 = Math.min(N - 1, z1 | 0); if (x1 < x0 || z1 < z0) return;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const k = j * N + i, e = k * 4; if (d[e] !== T.dig[k] || d[e + 1] !== T.crater[k]) this.active.set(k, 1); const t = T.tunnel[k] ? 1 : 0; if (d[e + 3] !== t) { d[e + 3] = t; this.rows.add(j); } }
    this.trenchDir(x0, z0, x1, z1); for (let j = Math.max(0, z0 - 3); j <= Math.min(N - 1, z1 + 3); j++) this.rows.add(j);
    const a0 = Math.max(0, x0 - 2), b0 = Math.max(0, z0 - 2), a1 = Math.min(N - 1, x1 + 2), b1 = Math.min(N - 1, z1 + 2); this.splatRect(a0, b0, a1, b1);
    for (const t of this.splat) { for (let j = b0; j <= b1; j++) part(t, (j * N + a0) * 4, (a1 - a0 + 1) * 4); t.needsUpdate = true; }
  }
  /** Kazı/krater değerlerini hedefe yumuşakça yaklaştırır. Değişen hücre varsa true. */
  tick(dt: number): boolean {
    const N = this.N, T = this.sim.terrain, d = this.d; let ch = false;
    if (this.active.size) {
      const f = 1 - Math.exp(-dt * 9); ch = true;
      for (const k of this.active.keys()) { const e = k * 4; let done = true; for (let c = 0; c < 2; c++) { const tg = c ? T.crater[k] : T.dig[k], v = d[e + c] + (tg - d[e + c]) * (c ? Math.min(1, f * 2.5) : f); if (Math.abs(tg - v) < 0.004) d[e + c] = tg; else { d[e + c] = v; done = false; } } this.rows.add((k / N) | 0); if (done) this.active.delete(k); }
    }
    if (this.rows.size) { for (const j of this.rows) part(this.dyn, j * N * 4, N * 4); this.dyn.needsUpdate = true; this.rows.clear(); }
    return ch;
  }
  /** 0: düz, 1: krater, 2: siper → ızgara sıklığı. [x0,x1) hücre aralığı (1 hücre payla). */
  detail(x0: number, z0: number, x1: number, z1: number): number {
    const N = this.N, T = this.sim.terrain, d = this.d; let r = 0; x0 = Math.max(0, x0 - 1); z0 = Math.max(0, z0 - 1); x1 = Math.min(N, x1 + 1); z1 = Math.min(N, z1 + 1);
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const k = j * N + i; if (T.dig[k] > 0 || d[k * 4] > 0) return 2; if (T.crater[k] !== 0 || d[k * 4 + 1] !== 0) r = 1; } return r;
  }
  dispose(): void { for (const t of [this.height, this.slope, this.dyn, this.road, this.misc, ...this.splat]) t.dispose(); }
}
