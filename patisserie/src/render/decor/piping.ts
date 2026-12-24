// Krema torbası desenleri: swirl, rosettes, shells, ring, dots, ruffle. Duy kesiti yol boyunca süpürülür; basınç dalgası, burgu ve kıvrık uç eklenir.
import type { Piping, Tip } from '../../core/types';
import type { FoodKind } from '../contracts';
import { clamp, lerp, mulberry, smooth } from '../../core/rng';
import { Buf, V, creamTint, leafTip, mix3, noise, petalTip, ratio, roundTip, starProfile, sweep, wob, type Profile, type Ring, type Shade } from './geomkit';
import type { Area } from './surface';
export const pipeKind = (m: Piping['material']): FoodKind => (m === 'whipped' ? 'cream' : m);
export const tipProfile = (t: Tip, per = 4): Profile => (t === 'star' ? starProfile(6, 0.38, per) : t === 'petal' ? petalTip() : t === 'leaf' ? leafTip() : roundTip(t === 'fine' ? 8 : 12));
/** Süsün oturacağı tepe */
export interface Seat { x: number; y: number; z: number; r: number }
export interface Piped { buf: Buf; seats: Seat[]; /** tek büyük swirl */ peak?: { x: number; z: number; y: number; r: number }; /** iç boş alan: kenardan bu kadar içeride krema biter */ band: number }
const TORCH = '#b5662a';
export function buildPiping(a: Area, p: Piping, seed: number, Y: (x: number, z: number) => number, want: number, base?: { off: number; y0: number }): Piped {
  const buf = new Buf(), R = mulberry(seed * 131 + 11), prof = tipProfile(p.tip), lite = tipProfile(p.tip, 3), deepStar = starProfile(5, 0.46, 4), bigStar = starProfile(7, 0.42, 4, 0.8), tint = creamTint(p.color), mer = p.material === 'meringue', torch = ratio(TORCH, p.color), dark = ratio('#6b3413', p.color), seats: Seat[] = [], TAU = Math.PI * 2;
  /** gölge: yiv + tabana yakınlık; bezede sırt ve uçlar pürmüzlü */
  const shade = (y0: number, h: number): Shade => (ao, r, i, j, o, y) => { const low = smooth(h * 0.34, 0, y - y0) * 0.45; tint(Math.max(ao * 0.95, low, r.ao ?? 0), o, 0.9); if (mer) { const n = noise(r.p.x * 260 + j * 0.35, y * 200, r.p.z * 260 + seed), k = smooth(0.42, 1.0, (y - y0) / h) * smooth(0.18, 0.75, n + ((y - y0) / h) * 0.35 - ao * 0.3); mix3(o, torch, k * 0.8); mix3(o, dark, smooth(0.8, 1.05, k * (0.7 + n * 0.5)) * 0.6); } };
  /** duy yukarı çekilerek bırakılan öpücük: yıldızda burgulu */
  const kiss = (x: number, z: number, r: number, h: number, prf = lite, spin = 1.1) => { const y0 = Y(x, z) - r * 0.06, cl = R() * TAU, c = Math.cos(cl), s = Math.sin(cl), a0 = R() * TAU, K = [[0, 0.72], [0.1, 0.97], [0.26, 1], [0.44, 0.8], [0.62, 0.53], [0.79, 0.27], [0.91, 0.11], [1, 0]], hh = h * lerp(0.9, 1.1, R()); const rg: Ring[] = K.map(([t, q]) => { const b = smooth(0.55, 1, t) ** 2 * r * 0.36; return { p: V(x + c * b, y0 + hh * (t - 0.06 * smooth(0.9, 1, t)), z + s * b), r: Math.max(q * r, 1e-5), twist: a0 + (p.tip === 'star' ? spin * t : 0) }; }); sweep(buf, rg, prf, shade(y0, hh), { up0: V(1, 0, 0) }); return y0 + hh * 0.8; };
  /** sarmal tepe: dıştan içe tırmanan, sonu sivri ve kıvrık. h: toplam yükseklik */
  const swirl = (x: number, z: number, rad: number, h: number, turns: number, seg: number, prf = prof) => {
    if (turns > 2 && p.tip === 'star') prf = bigStar; const t0 = rad * (turns > 2 ? 0.37 : 0.44), r0 = rad - t0 * 0.97, n = Math.round(turns * seg), rg: Ring[] = [], a0 = R() * TAU, y0 = Y(x, z), body = h - t0 * 2.1; let twist = 0, last = 0;
    for (let i = 0; i <= n; i++) { const t = i / n, th = a0 + t * turns * TAU, rr = r0 * (1 - t) ** 0.82 * (1 + 0.02 * wob(i * 0.4, seed)), tr = t0 * lerp(1, 0.66, t) * (1 + 0.05 * wob(i * 0.23, seed + 3)) * smooth(-0.3, 5, i), px = x + Math.cos(th) * rr, pz = z - Math.sin(th) * rr, turn = clamp(t * turns, 0, 1), ys = lerp(Y(px, pz), y0, smooth(0.15, 0.6, t)); twist += p.tip === 'star' ? 0.1 : 0; rg.push({ p: V(px, ys + tr * 0.74 + (body - t0 * 0.1) * t ** 1.12, pz), r: Math.max(tr, 1e-5), twist, up: V(0, 1, 0), ao: 0.0 * turn }); last = th; }
    const e = rg[rg.length - 1], er = e.r, cx = Math.cos(last + 1.2), cz = -Math.sin(last + 1.2); for (let i = 1; i <= 7; i++) { const t = i / 7, b = Math.sin(t * 2.3) * er * 0.4 + smooth(0.6, 1, t) * er * 0.35; rg.push({ p: V(e.p.x * (1 - t) + x * t + cx * b, e.p.y + er * 2.1 * t ** 0.9 - smooth(0.85, 1, t) * er * 0.18, e.p.z * (1 - t) + z * t + cz * b), r: Math.max(er * (1 - t) ** 0.72, 1e-5), twist: twist + t * 0.9 }); }
    sweep(buf, rg, prf, shade(y0, h)); return y0 + h;
  };
  /** yassı gül: içten dışa sarmal, kuyruğu yere iner */
  const rosette = (x: number, z: number, rad: number, dir: number) => { const tr = rad * 0.46, n = 24, turns = 1.45, a0 = R() * TAU, y0 = Y(x, z), rg: Ring[] = []; for (let i = 0; i <= n; i++) { const t = i / n, th = a0 + dir * t * turns * TAU, rr = (rad - tr) * smooth(-0.12, 0.62, t), q = tr * Math.min(1, 0.25 + i * 0.3) * (1 - smooth(0.86, 1, t) * 0.93) * (1 + 0.05 * wob(i * 0.3, seed + x * 99)); rg.push({ p: V(x + Math.cos(th) * rr, y0 + tr * (0.72 + 0.2 * (1 - smooth(0.05, 0.55, t))) - smooth(0.84, 1, t) * tr * 0.45, z - Math.sin(th) * rr), r: q, twist: t * 1.6, up: V(0, 1, 0) }); } sweep(buf, rg, p.tip === 'star' ? deepStar : lite, shade(y0, tr * 2.4)); seats.push({ x, y: y0 + tr * 1.55, z, r: rad }); };
  const ring = (inset: number, pitch: number, min = 3) => { const L = a.peri(-inset), n = Math.max(min, Math.round(L / pitch)); return Array.from({ length: n }, (_, i) => ({ ...a.out((i + 0.5) / n, -inset), t: (i + 0.5) / n })); };
  /** tepeye sığmayan dar gövdede orta çizgi */
  const line = (pitch: number, r: number) => { const lx = a.hx >= a.hz, L = Math.max(a.hx, a.hz) - r, n = Math.max(1, Math.round((2 * L) / pitch)); return Array.from({ length: n }, (_, i) => { const u = n < 2 ? 0 : ((i / (n - 1)) * 2 - 1) * L; return { x: lx ? u : 0, z: lx ? 0 : u, nx: lx ? 0 : 1, nz: lx ? 1 : 0, t: i / n }; }); };
  let band = 0; const big = !a.small;
  switch (p.pattern) {
    case 'swirl': {
      if (!big && !a.narrow) { const rad = a.min * (a.s.shape === 'round' ? 1.04 : 1.02), h = rad * (rad < 0.03 ? 1.35 : 1.42), y = swirl(0, 0, rad, h, 2.5, 34); return { buf: buf.drop(a.void), seats, peak: { x: 0, z: 0, y, r: rad }, band: a.min }; }
      const r = big ? Math.min(0.0155, a.min * 0.2) : a.min * 0.8, at = big ? ring(r * 1.12, r * 2.55) : line(r * 2.2, r); for (const q of at) { const y = swirl(q.x, q.z, r, r * 1.9, 1.7, 17, lite); seats.push({ x: q.x, y, z: q.z, r }); } band = r * 2.2; break;
    }
    case 'rosettes': { const n = want >= 6 && want <= 16 ? want : 0; let r = big ? Math.min(0.0165, a.min * 0.22) : a.min * 0.42; if (big && n) for (let k = 0; k < 4; k++) r = clamp(a.peri(-r * 1.08) / n / 2.06, 0.011, 0.0195); const at = big ? ring(r * 1.08, r * 2.06) : a.narrow ? line(r * 2, r) : ring(r * 1.05, r * 2.05); at.forEach((q, i) => rosette(q.x, q.z, r, i % 2 ? 1 : 1)); band = r * 2.15; break; }
    case 'shells': {
      const shells = (inset: number, r: number, yf: (x: number, z: number) => number, lean: number) => { for (const q of ring(inset, r * 1.55)) { const tx = -q.nz, tz = q.nx, dx = -tx, dz = -tz, y0 = yf(q.x, q.z), K = [[-0.75, 0.12, 0.7], [-0.62, 0.62, 0.92], [-0.3, 0.98, 1.08], [0.1, 1, 0.98], [0.55, 0.78, 0.66], [1.05, 0.46, 0.36], [1.5, 0.12, 0.12]]; sweep(buf, K.map(([s, k, h]) => ({ p: V(q.x + dx * s * r + q.nx * lean * r * 0.0, y0 + h * r * 0.72, q.z + dz * s * r), r: r * k * (1 + 0.06 * wob(q.t * 90, s, seed)), up: V(0, 1, 0), twist: 0.26 })), lite, shade(y0, r * 1.7)); } };
      const r = big ? Math.min(0.0085, a.min * 0.12) : Math.min(0.006, a.min * 0.26); shells(r * 1.0, r, Y, 0); if (base && base.y0 > 0.03) shells(-base.off - r * 0.45, r * 0.95, () => 0, 1); band = r * 2.1; break;
    }
    case 'ring': {
      if (p.tip === 'star') { const r = big ? Math.min(0.0085, a.min * 0.13) : a.min * 0.2, L = a.peri(-r * 1.1), n = Math.round(L / (r * 0.62)), rg: Ring[] = []; for (let i = 0; i < n; i++) { const q = a.out(i / n, -r * 1.1); rg.push({ p: V(q.x, Y(q.x, q.z) + r * 0.72, q.z), r: r * (1 + 0.1 * Math.sin((i / n) * TAU * Math.round(L / (r * 2.2)))), twist: ((i / n) * TAU * Math.round((L / (r * 7)) * 1)), up: V(0, 1, 0) }); } sweep(buf, rg, prof, shade(a.top, r * 1.8), { closed: true }); band = r * 2.2; break; }
      // düz duy: iç içe "e" halkaları
      const r = big ? Math.min(0.0082, a.min * 0.11) : a.min * 0.2, A = r * 1.15, ins = A + r * 0.95, L = a.peri(-ins), loops = Math.max(5, Math.round(L / (r * 2.35))), per = 12, n = loops * per, rg: Ring[] = []; for (let i = 0; i < n; i++) { const f = (i / per) * TAU, q = a.out(i / n, -ins), tx = q.nz, tz = -q.nx, c = Math.cos(f) * A, s = Math.sin(f) * A * 0.95, x = q.x + q.nx * c - tx * s, z = q.z + q.nz * c - tz * s, k = Math.floor(i / per); rg.push({ p: V(x, Y(x, z) + r * (0.8 + 0.55 * (0.5 + 0.5 * Math.sin(f + 0.6))) * (0.94 + 0.16 * noise(k * 3.3, seed)), z), r: r * (0.92 + 0.16 * noise(i * 0.21, seed)), up: V(0, 1, 0) }); } sweep(buf, rg, roundTip(10, 0.94), shade(a.top, r * 2.6), { closed: true }); band = ins + A + r; break;
    }
    case 'dots': {
      const r = big ? Math.min(0.0098, a.min * 0.13) : Math.min(0.0068, a.min * 0.3), h = r * (p.tip === 'star' ? 2.05 : 2.2), dot = p.tip === 'star' ? lite : roundTip(12); let ins = r * 1.05; const rows = big ? (mer ? 3 : 2) : 1; for (let k = 0; k < rows; k++) { const q = k ? r * (0.78 - 0.1 * (k - 1)) : r; for (const c of ring(ins, q * 2.06)) { const y = kiss(c.x, c.z, q * lerp(0.94, 1.04, R()), h * (q / r), dot); if (!k) seats.push({ x: c.x, y, z: c.z, r: q }); } ins += q + r * (0.78 - 0.1 * k); } band = ins; break;
    }
    case 'ruffle': {
      const h = big ? 0.0135 : a.min * 0.42, rows = big ? 3 : 2; for (let k = 0; k < rows; k++) {
        const ins = h * (0.42 + k * 0.72), L = a.peri(-ins), w = Math.max(6, Math.round(L / (h * 1.25))), n = w * 13, X = [[1, 0], [0.75, 0.45], [0.42, 0.85], [0.1, 1], [-0.25, 0.85], [-0.6, 0.45], [-0.9, 0]], P = new Float32Array(n * 7 * 3), ph = R() * TAU;
        for (let i = 0; i < n; i++) { const u = i / n, f = u * TAU * w + ph + 1.1 * wob(u * w * 0.45, k, seed), q = a.out(u + (0.0016 / L) * Math.sin(f * 2), -ins), y0 = Y(q.x, q.z) - 0.0004, hh = h * (0.86 + 0.16 * Math.sin(f * 0.5 + 1) + 0.1 * wob(u * 40, seed)); for (let j = 0; j < 7; j++) { const [s, v] = X[j], off = Math.sin(f) * h * 0.27 * v ** 1.25 + h * 0.34 * v * v + s * 0.0017 * (1 - v * 0.55), m = (i * 7 + j) * 3; P[m] = q.x + q.nx * off; P[m + 1] = y0 + v * hh; P[m + 2] = q.z + q.nz * off; } }
        buf.grid(n, 7, P, (i, j, o) => { tint((1 - X[j][1]) * 0.85 + (j > 3 ? 0.12 : 0), o, 0.95); if (mer) mix3(o, torch, X[j][1] ** 4 * 0.7); }, { wrapU: true });
      } band = h * (0.9 + rows * 0.72); break;
    }
  }
  return { buf: buf.drop(a.void), seats, band };
}
