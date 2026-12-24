// Süslenen yüzeyin geometrisi: dış hat (daire, yuvarlak köşeli dikdörtgen, kapsül tek formülle), yükseklik alanı, oturma düzlemi.
import * as THREE from 'three';
import type { DecorSurface } from '../contracts';
import type { Buf } from './geomkit';
export interface OutPt { x: number; z: number; nx: number; nz: number }
/** Bütün şekiller köşe yarıçaplı dikdörtgendir: daire = hx=hz=rc */
export class Area {
  hx: number; hz: number; rc: number; min: number; top: number; round: boolean; small: boolean; narrow: boolean; void: ((x: number, z: number) => boolean) | null = null;
  constructor(public s: DecorSurface) {
    const w = s.w ?? s.r * 2, d = s.d ?? s.r * 2, rect = s.shape === 'rect' || (s.shape === 'dome' && !!s.w && !!s.d && Math.abs(w - d) > 0.1 * w); this.round = !rect; this.hx = rect ? w / 2 : s.r; this.hz = rect ? d / 2 : s.r; this.min = Math.min(this.hx, this.hz); this.top = s.top;
    this.rc = !rect ? s.r : s.shape === 'dome' || s.bevel > this.min * 0.7 ? this.min : Math.min(this.min, Math.max(s.bevel, 0.005)); this.small = Math.max(this.hx, this.hz) < 0.06 || this.min < 0.03; this.narrow = this.min < 0.6 * Math.max(this.hx, this.hz);
    const gap = (s as DecorSurface & { gap?: [number, number] }).gap; let holes = false; for (let i = -6; i <= 6 && !holes; i++) for (let j = -6; j <= 6; j++) { const x = (i / 6) * this.hx * 0.9, z = (j / 6) * this.hz * 0.9; if (this.sd(x, z) < -this.min * 0.12 && s.heightAt(x, z) <= 1e-5) { holes = true; break; } }
    if (gap || holes) this.void = (x, z) => { if (gap) { let a = Math.atan2(z, x); while (a < gap[0]) a += Math.PI * 2; if (a < gap[1]) return true; } if (!holes) return false; const c = this.clamp(x, z, this.min * 0.1); return s.heightAt(c[0], c[1]) <= 1e-5; };
  }
  /** dış hatta işaretli uzaklık (içeride eksi) */
  sd(x: number, z: number) { const qx = Math.abs(x) - (this.hx - this.rc), qz = Math.abs(z) - (this.hz - this.rc); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - this.rc; }
  /** noktayı kenardan m kadar içeride tutar */
  clamp(x: number, z: number, m = 0): [number, number] { if (this.sd(x, z) <= -m) return [x, z]; const rc = Math.max(this.rc, m * 1.0001), cx = this.hx - rc, cz = this.hz - rc; let qx = Math.min(Math.max(Math.abs(x) - cx, 0), 1), qz = Math.min(Math.max(Math.abs(z) - cz, 0), 1); const l = Math.hypot(qx, qz), R = rc - m; if (l > R) { qx *= R / l; qz *= R / l; } return [Math.sign(x) * (Math.min(Math.abs(x), cx) + qx), Math.sign(z) * (Math.min(Math.abs(z), cz) + qz)]; }
  peri(off = 0) { const r = Math.max(this.rc + off, 0), cx = this.hx - this.rc, cz = this.hz - this.rc; return 4 * (Math.max(cx + Math.min(this.rc + off, 0), 0) + Math.max(cz + Math.min(this.rc + off, 0), 0)) + 2 * Math.PI * r; }
  /** dış hat üstünde t∈[0,1): yukarıdan bakınca saat yönünün tersi; off dışa kaydırma (eksi: içeri) */
  out(t: number, off = 0): OutPt {
    const r = Math.max(this.rc + off, 1e-5), k = Math.min(this.rc + off, 0), cx = Math.max(this.hx - this.rc + k, 0), cz = Math.max(this.hz - this.rc + k, 0), A = (Math.PI / 2) * r; let s = (((t % 1) + 1) % 1) * (4 * (cx + cz) + 4 * A);
    const arc = (x: number, z: number, a0: number, l: number): OutPt => { const a = a0 + l / r, c = Math.cos(a), n = -Math.sin(a); return { x: x + c * r, z: z + n * r, nx: c, nz: n }; };
    if (s < 2 * cz) return { x: cx + r, z: cz - s, nx: 1, nz: 0 }; s -= 2 * cz; if (s < A) return arc(cx, -cz, 0, s); s -= A; if (s < 2 * cx) return { x: cx - s, z: -cz - r, nx: 0, nz: -1 }; s -= 2 * cx; if (s < A) return arc(-cx, -cz, Math.PI / 2, s); s -= A;
    if (s < 2 * cz) return { x: -cx - r, z: -cz + s, nx: -1, nz: 0 }; s -= 2 * cz; if (s < A) return arc(-cx, cz, Math.PI, s); s -= A; if (s < 2 * cx) return { x: -cx + s, z: cz + r, nx: 0, nz: 1 }; s -= 2 * cx; return arc(cx, cz, Math.PI * 1.5, Math.min(s, A));
  }
  /** çıplak gövde yüksekliği; dışarıda kenar değeri */
  y(x: number, z: number) { const c = this.clamp(x, z, this.min * 0.04); return this.s.heightAt(c[0], c[1]); }
}
/** Gövde + kaplama + sos + krema üst yüzeyi (ızgara, üçgen taraması) */
export class Field {
  n = 120; sx: number; sz: number; h: Float32Array;
  constructor(public a: Area, base: (x: number, z: number) => number) { this.sx = a.hx * 1.25 + 0.004; this.sz = a.hz * 1.25 + 0.004; const n = this.n; this.h = new Float32Array(n * n); const m = 48, g = new Float32Array(m * m); for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) g[i * m + j] = base(((i / (m - 1)) * 2 - 1) * this.sx, ((j / (m - 1)) * 2 - 1) * this.sz); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = (i / (n - 1)) * (m - 1), v = (j / (n - 1)) * (m - 1), p = Math.min(m - 2, Math.floor(u)), q = Math.min(m - 2, Math.floor(v)), a1 = u - p, b1 = v - q; this.h[i * n + j] = (g[p * m + q] * (1 - a1) + g[(p + 1) * m + q] * a1) * (1 - b1) + (g[p * m + q + 1] * (1 - a1) + g[(p + 1) * m + q + 1] * a1) * b1; } }
  /** kopya üstüne yeni parça */
  over(b: Buf) { const f = Object.create(Field.prototype) as Field; Object.assign(f, this); f.h = this.h.slice(); return f.add(b); }
  add(b: Buf) {
    const n = this.n, p = b.pos, gx = (v: number) => ((v / this.sx + 1) / 2) * (n - 1), gz = (v: number) => ((v / this.sz + 1) / 2) * (n - 1);
    for (let t = 0; t < b.idx.length; t += 3) {
      const a = b.idx[t] * 3, c = b.idx[t + 1] * 3, d = b.idx[t + 2] * 3, x0 = gx(p[a]), z0 = gz(p[a + 2]), x1 = gx(p[c]), z1 = gz(p[c + 2]), x2 = gx(p[d]), z2 = gz(p[d + 2]), D = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0); if (Math.abs(D) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), i1 = Math.min(n - 1, Math.floor(Math.max(x0, x1, x2))), j0 = Math.max(0, Math.ceil(Math.min(z0, z1, z2))), j1 = Math.min(n - 1, Math.floor(Math.max(z0, z1, z2)));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const u = ((i - x0) * (z2 - z0) - (x2 - x0) * (j - z0)) / D, v = ((x1 - x0) * (j - z0) - (i - x0) * (z1 - z0)) / D; if (u < 0 || v < 0 || u + v > 1) continue; const y = p[a + 1] + u * (p[c + 1] - p[a + 1]) + v * (p[d + 1] - p[a + 1]); if (y > this.h[i * n + j]) this.h[i * n + j] = y; }
    } return this;
  }
  at(x: number, z: number) { const n = this.n, u = Math.min(n - 1.001, Math.max(0, ((x / this.sx + 1) / 2) * (n - 1))), v = Math.min(n - 1.001, Math.max(0, ((z / this.sz + 1) / 2) * (n - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = this.h; return (h[i * n + j] * (1 - a) + h[(i + 1) * n + j] * a) * (1 - b) + (h[i * n + j + 1] * (1 - a) + h[(i + 1) * n + j + 1] * a) * b; }
  /** ayak izi rad olan bir nesne için oturma: yükseklik ve yumuşatılmış normal */
  sit(x: number, z: number, rad: number, out: THREE.Vector3) { const e = Math.max(rad * 0.7, 0.0012), c = this.at(x, z), l = this.at(x - e, z), r = this.at(x + e, z), b = this.at(x, z - e), f = this.at(x, z + e); out.set((l - r) / (2 * e), 1, (b - f) / (2 * e)); const m = Math.hypot(out.x, out.z); if (m > 2.2) { out.x *= 2.2 / m; out.z *= 2.2 / m; } out.normalize(); return m > 0.9 ? c : Math.max(c, (l + r + b + f) / 4); }
}
