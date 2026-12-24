// Akıtma: büyük pastada kenardan inen damlalar (boyunlu, ucu dolgun), küçük üründe üste yayılmış, kenardan parmak parmak taşan glaze.
import type { Drip } from '../../core/types';
import type { FoodKind } from '../contracts';
import { clamp, lerp, mulberry, smooth } from '../../core/rng';
import { Buf, V, noise, roundTip, spline, sweep, wob, type Ring } from './geomkit';
import type { Area } from './surface';
export const dripKind = (d: Drip): FoodKind => (d.kind === 'chocolate' ? 'ganache' : d.kind === 'caramel' ? 'caramel' : d.kind === 'berry' ? 'jam' : 'icing');
export function buildDrip(a: Area, d: Drip, seed: number, body: { off: number; H: number; b: number; y(x: number, z: number): number }): Buf {
  const R = mulberry(seed * 77 + 5), buf = new Buf(), am = clamp(d.amount), one = (_: number, __: number, o: number[]) => { o[0] = o[1] = o[2] = 1; };
  if (a.small) {
    // yayılmış glaze
    const nu = 96, nv = 12, P = new Float32Array(nu * nv * 3), T = d.kind === 'icing' ? 0.0017 : 0.0024, per = a.peri(), nf = Math.max(5, Math.round(per / 0.017)), fin = Array.from({ length: nf }, (_, i) => ({ c: (i + 0.5 + (R() - 0.5) * 0.7) / nf, w: (0.0026 + R() * 0.0026) / per, l: (0.1 + R() * R() * 0.75) * lerp(0.25, 1, am) }));
    const edge = (u: number) => { let k = lerp(0.72, 0.9, am) + 0.075 * wob(Math.cos(u * 6.283) * 2.3 + seed, Math.sin(u * 6.283) * 2.3); for (const f of fin) { let x = Math.abs(u - f.c); x = Math.min(x, 1 - x) / f.w; k += f.l * 0.55 * Math.exp(-x * x * 0.8); } return Math.min(k, 1.4); };
    for (let i = 0; i < nu; i++) { const u = i / nu, K = edge(u); for (let j = 0; j < nv; j++) { const q = 1 - (j / (nv - 1)) ** 1.5, k = K * q, th = T * Math.sqrt(Math.max(0, 1 - q ** 9)) * (1 + 0.55 * Math.exp(-(((q - 0.93) / 0.06) ** 2))) * (0.9 + 0.2 * noise(u * 9, q * 4, seed)); const lim = 0.955, p = a.out(u, 0), kk = Math.min(k, lim), over = Math.max(0, k - lim) * a.min, m = (i * nv + j) * 3, e = Math.max(0.0012, a.min * 0.06), y = body.y(p.x * kk, p.z * kk), yi = body.y(p.x * (kk - 0.04), p.z * (kk - 0.04)), sl = clamp((yi - y) / (0.04 * a.min) / 1.4), side = clamp(over / e) * 0.6 + sl * 0.4;
      P[m] = p.x * kk + p.nx * (th * side + Math.min(over, a.min * 0.045 + 0.0005)); P[m + 2] = p.z * kk + p.nz * (th * side + Math.min(over, a.min * 0.045 + 0.0005)); P[m + 1] = Math.max(0.0005, y + th * (1 - side * 0.6) - Math.max(0, over - a.min * 0.02)) - (j ? 0 : 0.0003); } }
    let cy = 0; for (let i = 0; i < nu; i++) cy += P[(i * nv + nv - 1) * 3 + 1] / nu; for (let i = 0; i < nu; i++) P[(i * nv + nv - 1) * 3 + 1] = cy;
    buf.grid(nu, nv, P, one, { wrapU: true });
    if (d.kind === 'icing') { // üstüne kaşıkla gezdirilmiş zikzak
      const n = Math.round(4 + am * 3), pts = []; for (let i = 0; i <= n; i++) { const z = ((i / n) * 2 - 1) * a.hz * 0.8, s = i % 2 ? 1 : -1, w = a.hx * Math.sqrt(Math.max(0.05, 1 - (a.round ? (z / a.hz) ** 2 : 0))) * (0.86 + R() * 0.16); pts.push(V(s * w, 0, z + (R() - 0.5) * 0.002), V(s * w * 0.94, 0, z + a.hz * 0.11)); }
      const sp = spline(pts, 0.0028), rg: Ring[] = sp.map((p, i) => { const c = a.clamp(p.x, p.z, a.min * 0.05), t = i / (sp.length - 1); return { p: V(c[0], body.y(c[0], c[1]) + T + 0.0006, c[1]), r: 0.0018 * (0.8 + 0.5 * noise(i * 0.22, seed)) * Math.min(1, t * 14, (1 - t) * 14) + 0.0001, up: V(0, 1, 0) }; }); sweep(buf, rg, roundTip(8, 0.72), (_, __, ___, ____, o) => one(0, 0, o)); }
    return buf.drop(a.void);
  }
  const { off, H, b } = body, per = a.peri(off), n = Math.max(6, Math.round(per / lerp(0.03, 0.021, am))), maxL = H * 0.9 - b, L0 = 0.0026, T0 = 0.0021, T1 = 0.0033;
  interface Col { s: number; x: number; w: number; L: number; c: number }
  const cols: Col[] = []; const xs = [-1.6, -1.25, -1.07, -1, -0.82, -0.45, 0, 0.45, 0.82, 1, 1.07, 1.25, 1.6]; const dr = Array.from({ length: n }, (_, i) => ({ c: ((i + 0.5 + (R() - 0.5) * 0.5) / n) * per, w: lerp(0.0034, 0.0056, R()), L: Math.min(maxL, lerp(0.01, 0.05, am) * lerp(0.3, 1, i % 2 ? R() : 0.55 + 0.45 * R())) }));
  dr.forEach((q, i) => { const Li = Math.max(q.L, q.w * 1.6 + L0); for (const x of xs) { const ax = Math.abs(x), L = ax <= 1 ? Li - q.w * (1 - Math.sqrt(1 - ax * ax)) : L0 + (Li - q.w - L0) * (1 - (ax - 1) / 0.6) ** 5; cols.push({ s: q.c + x * q.w, x, w: q.w, L, c: ax < 1 ? Math.sqrt(1 - ax * ax) : 0 }); } const nx = dr[(i + 1) % n].c + (i === n - 1 ? per : 0), s0 = q.c + 1.6 * q.w, s1 = nx - 1.6 * dr[(i + 1) % n].w, m = Math.floor((s1 - s0) / 0.0045); for (let k = 1; k <= m; k++) { const s = s0 + ((s1 - s0) * k) / (m + 1); cols.push({ s, x: 9, w: q.w, L: L0 * (0.8 + 0.5 * noise(s * 160, seed)), c: 0 }); } });
  cols.sort((p, q) => p.s - q.s); const sideN = 11, arc = 4, topN = 6, nv = sideN + arc + topN, nu = cols.length, P = new Float32Array(nu * nv * 3);
  cols.forEach((c, i) => {
    for (let j = 0; j < nv; j++) {
      let x: number, y: number, z: number;
      if (j < sideN) { const v = 1 - j / sideN, dd = c.L * (1 - (1 - v) ** 1.7), e = Math.min(c.L * 0.6, 0.0034), end = Math.sqrt(Math.max(0, 1 - clamp((dd - c.L + e) / e) ** 2)), inD = Math.abs(c.x) <= 1, tip = c.L, bl = inD ? Math.exp(-(((dd - tip + 0.95 * c.w) / (0.95 * c.w)) ** 2)) : 0, top = smooth(0.001, 0.006, dd); const th = 0.0001 + lerp(T0, T1 * c.c * (1 + 0.5 * bl), top) * end; let s = c.s; if (inD) s += c.x * c.w * top * (0.24 * bl - 0.14 * (1 - bl)); const p = a.out(s / per, off + th); x = p.x; z = p.z; y = H - b - dd; }
      else if (j < sideN + arc) { const g = ((j - sideN) / arc) * (Math.PI / 2), p = a.out(c.s / per, off - b + Math.cos(g) * (b + T0)); x = p.x; z = p.z; y = H - b + Math.sin(g) * (b + T0); }
      else { const k = (j - sideN - arc) / (topN - 1), p = a.out(c.s / per, off - b), s = 1 - k; x = p.x * s; z = p.z * s; y = body.y(x, z) + T0 + (k > 0 && k < 1 ? wob(x * 60, z * 60, seed) * 0.0002 : 0); }
      const m = (i * nv + j) * 3; P[m] = x; P[m + 1] = y; P[m + 2] = z;
    }
  });
  return buf.grid(nu, nv, P, one, { wrapU: true }).drop(a.void);
}
