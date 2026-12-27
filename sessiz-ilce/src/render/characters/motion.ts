// Hareketin ağırlığı: ivmeden doğan yaylı yatma ve dururken yere basan ayakların adım adım toparlanması.
import { angDiff, clamp } from '../../core/math';

/** İvme → gövde yatması. Yay az sönümlü: durunca beden bir an ileri gidip geri gelir. */
export class Lean {
  f = 0; s = 0; lag = 0; private vf = 0; private vs = 0; private vl = 0; private sx = 0; private sz = 0; private init = false;
  constructor(private k: number, private c: number, private gain: number, private max: number) { }
  reset(): void { this.f = this.s = this.lag = this.vf = this.vs = this.vl = 0; this.init = false; }
  /** vx, vz: dünya hızı; yaw: gövde yönü; turn: dönüş hızı */
  step(vx: number, vz: number, yaw: number, turn: number, dt: number): void {
    if (dt <= 0) return; if (!this.init) { this.sx = vx; this.sz = vz; this.init = true; } const e = 1 - Math.exp(-dt * 16), ax = (vx - this.sx) * 16, az = (vz - this.sz) * 16; this.sx += (vx - this.sx) * e; this.sz += (vz - this.sz) * e;
    const c = Math.cos(yaw), s = Math.sin(yaw), g = this.gain, m = this.max, tf = clamp((ax * c + az * s) * g, -m, m), ts = clamp((az * c - ax * s) * g, -m, m), tl = clamp(turn * 0.06, -0.3, 0.3); let h = Math.min(dt, 0.1); for (; h > 1e-5; h -= 0.02) { const q = Math.min(h, 0.02); this.vf += (this.k * (tf - this.f) - this.c * this.vf) * q; this.f += this.vf * q; this.vs += (this.k * (ts - this.s) - this.c * this.vs) * q; this.s += this.vs * q; this.vl += (this.k * (tl - this.lag) - this.c * this.vl) * q; this.lag += this.vl * q; }
  }
}

interface Foot { x: number; z: number; y: number; w: number; t: number; x0: number; z0: number; y0: number; w0: number }
const foot = (): Foot => ({ x: 0, z: 0, y: 0, w: 0, t: -1, x0: 0, z0: 0, y0: 0, w0: 0 });
/** Dururken ayaklar dünyaya çivilidir; gövde uzaklaşınca ya da dönünce sırayla adım atarlar. 0 sağ, 1 sol. Çıktı: model uzayı. */
export class Feet {
  readonly out = [{ x: 0, z: 0, y: 0, w: 0 }, { x: 0, z: 0, y: 0, w: 0 }]; /** basan ayağa ağırlık kayması -1..1 */ shift = 0; private f = [foot(), foot()]; private ok = false; private X = 0; private Z = 0; private c = 1; private s = 0; private w = 0; private k = 1;
  reset(): void { this.ok = false; }
  root(x: number, z: number, yaw: number, scale: number): void { this.X = x; this.Z = z; this.w = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.k = scale; }
  /** Yürürken: ayakların o anki yerini belle ki durunca oradan devam etsin */
  capture(i: number, x: number, z: number, y: number, w: number): void { const f = this.f[i], k = this.k; f.x = this.X + (this.c * x - this.s * z) * k; f.z = this.Z + (this.s * x + this.c * z) * k; f.y = Math.max(0, y); f.w = this.w + w; f.t = -1; this.ok = true; }
  /** Duruş hedefleri (model uzayı): sağ ve sol ayak */
  stand(rx: number, rz: number, rw: number, lx: number, lz: number, lw: number, dt: number, hurry: number): void {
    const T = [rx, rz, rw, lx, lz, lw], E = [0, 0], k = this.k; for (let i = 0; i < 2; i++) { const f = this.f[i], a = T[i * 3], b = T[i * 3 + 1], X = this.X + (this.c * a - this.s * b) * k, Z = this.Z + (this.s * a + this.c * b) * k, W = this.w + T[i * 3 + 2]; if (!this.ok || Math.hypot(X - f.x, Z - f.z) > 0.75) { f.x = X; f.z = Z; f.y = 0; f.w = W; f.t = -1; } const d = Math.hypot(X - f.x, Z - f.z); E[i] = d + Math.abs(angDiff(f.w, W)) * 0.22 + (f.y > 0.008 ? 0.5 + f.y : 0);
      if (f.t >= 0) { f.t = Math.min(1, f.t + dt / (0.26 - 0.1 * hurry)); const e = f.t * f.t * (3 - 2 * f.t); f.x = f.x0 + (X - f.x0) * e; f.z = f.z0 + (Z - f.z0) * e; f.w = f.w0 + angDiff(f.w0, W) * e; f.y = f.y0 * (1 - e) + Math.sin(Math.PI * f.t) * 0.075; if (f.t >= 1) { f.t = -1; f.y = 0; } } }
    this.ok = true; const i = E[0] > E[1] ? 0 : 1, f = this.f[i], o = this.f[1 - i]; if (f.t < 0 && E[i] > 0.12 && (o.t < 0 || o.t > 0.8) || f.t < 0 && f.y > 0.008) { f.t = 0; f.x0 = f.x; f.z0 = f.z; f.y0 = f.y; f.w0 = f.w; }
    this.shift = 0; for (let j = 0; j < 2; j++) { const g = this.f[j], q = this.out[j], dx = (g.x - this.X) / k, dz = (g.z - this.Z) / k; q.x = clamp(this.c * dx + this.s * dz, -0.75, 0.75); q.z = clamp(this.c * dz - this.s * dx, -0.6, 0.6); q.y = g.y; q.w = angDiff(this.w, g.w); if (g.t >= 0) this.shift += (j ? 1 : -1) * Math.sin(Math.PI * g.t); }
  }
}
