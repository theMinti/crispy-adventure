// Kaplama: gövdeyi saran krema/fondan/ayna. Yan yüz + kenar yayı + üst yüz tek ızgara; spatula ve tarak izleri geometriyle.
import type { Coat } from '../../core/types';
import type { FoodKind } from '../contracts';
import { clamp, lerp, smooth } from '../../core/rng';
import { Buf, creamTint, mix3, noise, ratio, wob } from './geomkit';
import type { Area } from './surface';
export const coatThick = (c?: Coat) => (!c ? 0 : c.kind === 'naked' ? 0.0026 : c.kind === 'mirror' ? 0.0034 : c.kind === 'ganache' ? 0.004 : c.style === 'rustic' ? 0.0056 : 0.0048);
export const coatKind = (c: Coat): FoodKind => (c.kind === 'whipped' ? 'cream' : c.kind === 'naked' ? 'buttercream' : c.kind);
/** spatula hamlesi kesiti: yumuşak yükselip keskin düşen sırt (0..1) */
const swoosh = (q: number) => { const f = q - Math.floor(q); return f < 0.78 ? (f / 0.78) ** 1.8 : 1 - ((f - 0.78) / 0.22) ** 0.6; };
export function buildCoat(a: Area, c: Coat, seed: number): Buf {
  const t = coatThick(c), soft = c.kind === 'fondant' || c.kind === 'mirror', style = soft ? 'smooth' : c.style, rust = style === 'rustic', rid = style === 'ridged', omb = style === 'ombre' || (soft && c.style === 'ombre'), naked = c.kind === 'naked';
  const H = a.top + t, b = Math.min(soft ? 0.0095 : rust ? 0.0045 : c.kind === 'ganache' ? 0.005 : 0.0028, H * 0.4), buf = new Buf(naked ? 4 : 3), tint = creamTint(c.color), to = ratio(c.color2 ?? '#fff6ea', c.color);
  const nu = rust ? 112 : 88, side = rust ? 30 : rid ? Math.max(12, Math.round(H / 0.0052) * 4) : omb || naked ? 14 : 7, arc = soft ? 7 : 5, topN = rust ? 20 : rid ? 14 : 8, nv = side + arc + topN, P = new Float32Array(nu * nv * 3), D = new Float32Array(nu * nv), per = a.peri(t);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u = i / nu, th = u * Math.PI * 2, cu = Math.cos(th), su = Math.sin(th); let x: number, y: number, z: number, d = 0;
    if (j < side) {
      y = 0.0004 + (j / side) * (H - b - 0.0004); const yy = y / 0.0125;
      if (rust) { const q = yy + 0.55 * wob(cu * 2.2 + 9, su * 2.2, seed) + 0.9 * wob(cu * 0.9, su * 0.9, seed + 5), s = swoosh(q), amp = 0.35 + 0.65 * noise(cu * 3 + Math.floor(q) * 3.7, su * 3, seed + 2); d = (s * amp - 0.28) * 0.0034 + wob(cu * 14, su * 14, y * 260) * 0.00035; }
      else if (rid) { const q = y / 0.0052, f = Math.abs(Math.sin(Math.PI * q)) ** 0.75; d = (f - 0.75) * 0.0019 + wob(cu * 5, su * 5, seed) * 0.0002; }
      else if (!soft) d = wob(cu * 3, su * 3, y * 120 + seed) * 0.0003; if (c.kind === 'mirror') d += 0.0013 * smooth(0.006, 0, y) * (0.6 + 0.7 * noise(cu * 5, su * 5, seed)); if (rust) y += 0;
      const p = a.out(u, t + d); x = p.x; z = p.z;
    } else {
      const k = j < side + arc ? 0 : (j - side - arc + 1) / topN, ang = ((j - side) / arc) * (Math.PI / 2), inArc = j < side + arc, off = inArc ? t - b + Math.cos(ang) * b : t - b, p = a.out(u, off), s = inArc ? 1 : (1 - k) ** (rust ? 1 : 0.9); x = p.x * s; z = p.z * s; const g = a.y(x, z), flat = Math.max(a.top, g) + t; y = inArc ? H - b + Math.sin(ang) * b : flat;
      const rho = Math.hypot(x, z);
      if (rust) { const q = rho / 0.0135 + u + 0.35 * wob(x * 45, z * 45, seed), e = inArc ? Math.sin(ang) : 1; d = ((swoosh(q) - 0.35) * 0.0026 * smooth(0, 0.012, rho) + wob(x * 160, z * 160, seed) * 0.0003) * e; y += d; if (inArc) y += Math.sin(ang) * 0.0022 * (noise(cu * 6, su * 6, seed + 8) - 0.3); }
      else if (rid) { const q = rho / 0.0062 + u, f = Math.abs(Math.sin(Math.PI * q)) ** 0.75; d = inArc ? 0 : (f - 0.7) * 0.0012 * smooth(0, 0.01, rho); y += d; } else if (!soft && !inArc) { d = wob(x * 40, z * 40 + u * 2, seed) * 0.00028; y += d; }
    }
    const m = (i * nv + j) * 3; P[m] = x; P[m + 1] = y; P[m + 2] = z; D[i * nv + j] = d;
  }
  // nv sonu: merkez kutup (u boyunca aynı nokta)
  let cy = 0; for (let i = 0; i < nu; i++) cy += P[(i * nv + nv - 1) * 3 + 1] / nu; for (let i = 0; i < nu; i++) { const m = (i * nv + nv - 1) * 3; P[m] = P[m + 2] = 0; P[m + 1] = cy; }
  buf.grid(nu, nv, P, (i, j, o) => {
    const k = (i * nv + j) * 3, x = P[k], y = P[k + 1], z = P[k + 2], d = D[i * nv + j], u = (i / nu) * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
    tint(rust ? clamp(0.35 - d * 230) : rid ? clamp(-d * 560) : 0, o, 0.75); if (!soft && j < side) { const f = smooth(0.007, 0, y) * 0.22; o[0] *= 1 - f; o[1] *= 1 - f * 1.1; o[2] *= 1 - f * 1.25; }
    if (omb) { const v = clamp((y / H + 0.09 * wob(cu * 2.4, su * 2.4, Math.floor(y / 0.007) * 1.3 + seed)) * 1.05), st = Math.floor(v * 5) / 4, m = lerp(st, v, 0.55); const q = [1, 1, 1]; mix3(q, to, clamp(m)); o[0] *= q[0]; o[1] *= q[1]; o[2] *= q[2]; }
    else if (c.color2 && (c.kind === 'mirror' || c.kind === 'fondant' || rust)) { const v = 0.5 + 0.5 * Math.sin(x * 55 + 5 * wob(x * 22, z * 22, seed) + z * 30 + y * 25), q = [1, 1, 1]; mix3(q, to, smooth(0.62, 0.95, v)); o[0] *= q[0]; o[1] *= q[1]; o[2] *= q[2]; }
    if (naked) { const streak = noise(cu * 5 + 3, su * 5, y * 210 + seed) * 0.62 + noise(cu * 17, su * 17, y * 420) * 0.38; o[3] = j < side ? clamp(smooth(0.34, 0.68, streak) * 0.9 + 0.1 + smooth(H * 0.82, H, y) * 0.6) : 1; }
  }, { wrapU: true, skip: undefined });
  return buf.drop(a.void);
}
