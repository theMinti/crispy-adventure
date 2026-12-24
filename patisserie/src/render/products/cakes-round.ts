// Yuvarlak gövdeler: yaş pasta, San Sebastian, cupcake, tart, sufle, tiramisu.
import type { FoodMaterial, ProductLook } from '../contracts'; import { clamp, lerp, mulberry, smooth } from '../../core/rng';
import { GB, TAU, bevelDrop, fbm, gauss, lump, noise, ringsFor, roundFaces, roundSkin, sweep, type P, type RGB, type Round } from './cakes-geo';
import { KIND, crumb, crust, filling, glass, mixc, plain, type Form } from './cakes-mat';
export type Arc = [number, number] | null;
const polar = (x: number, z: number, R: number): [number, number] => [Math.min(1, Math.hypot(x, z) / R), Math.atan2(z, x)];
/** Çevrede dikişsiz gürültü */
const ring = (a: number, k: number, y: number, s: number) => noise(Math.cos(a) * k + s, y, Math.sin(a) * k - s * 0.7);

export function roundCake(l: ProductLook, arc: Arc, berries = false): Form {
  const s = (l.seed % 97) * 1.37, R0 = 0.09, b = 0.004;
  if (l.stage === 'raw' || !l.filling) { // tek kalıp sünger: hamurdan kubbeye
    const R = (a: number, t: number) => R0 - 0.0002 - (1 - t) * 0.0014 + ring(a, 3, t * 2, s) * 0.0004;
    const o = (p: P): Round => ({ arc, nT: 96, rings: ringsFor(R0, 0.006, 20), side: 8, R, H: (f, a) => H(p, f, a), col: (f, a, t, top) => { const d = clamp(p.rise), n = fbm(f * Math.cos(a) * 6 + s, f * Math.sin(a) * 6) * 0.1; return 1 + d * (top ? n - 0.1 * smooth(0.75, 1, f) : -0.06 + 0.08 * t + n * 0.5); }, faceCol: (f, t) => (f > 0.975 || t > 0.95 || t < 0.04 ? 0.72 : 1), faceBump: (f, t) => noise(f * 45, t * 26, s) * 0.0005 });
    const H = (p: P, f: number, a: number) => { const x = f * Math.cos(a), z = f * Math.sin(a), n = fbm(x * 5 + s, z * 5), cr = Math.abs(noise(x * 2.3 + s, z * 2.3 - s) + f * 0.1); return 0.032 + p.rise * (0.023 + 0.015 * (1 - Math.pow(f, 2.4)) + n * 0.0012) - p.sink * 0.028 * gauss(f, 0.55) + p.crack * (0.0015 * gauss(cr - 0.13, 0.05) - 0.006 * gauss(cr, 0.05)) * smooth(0.92, 0.5, f) + n * 0.0003 - (0.3 + 0.7 * p.rise) * bevelDrop((1 - f) * R0, 0.006); };
    const parts: Form['parts'] = [{ skin: crust(l, KIND[l.base] ?? 'sponge'), make: p => { const g = new GB(); roundSkin(g, o(p)); return g.build(); } }];
    if (arc) parts.push({ skin: crumb(l), make: p => { const g = new GB(); roundFaces(g, o(p)); return g.build(); } });
    return { parts, height: (p, x, z) => H(p, ...polar(x, z, R0)), shape: 'round', r: () => R0, top: p => H(p, 0, 0), bevel: 0.006, coatable: true };
  }
  // katlar: 3 sünger, 2 dolgu
  const L = 3, fh = 0.0075, th = (p: P) => 0.0105 + 0.0105 * p.rise, wob = (k: number, f: number, a: number) => fbm(f * Math.cos(a) * 3.5 + k * 9 + s, f * Math.sin(a) * 3.5) * 0.0011;
  const top = (p: P, f: number, a: number) => { const x = Math.cos(a) * f, z = Math.sin(a) * f; return L * th(p) + (L - 1) * fh + fbm(x * 4 + s, z * 4) * 0.0009 - p.sink * 0.009 * gauss(f, 0.6) - p.crack * 0.0025 * gauss(noise(x * 2.3 + s, z * 2.3), 0.07) - bevelDrop((1 - f) * R0, b); };
  const y0 = (p: P, k: number, f: number, a: number) => (k ? k * (th(p) + fh) + wob(k * 2, f, a) - p.sink * 0.003 * gauss(f, 0.6) * k : 0), y1 = (p: P, k: number, f: number, a: number) => (k < L - 1 ? k * (th(p) + fh) + th(p) + wob(k * 2 + 1, f, a) - p.sink * 0.003 * gauss(f, 0.6) * (k + 1) : top(p, f, a));
  const sp = (p: P, k: number): Round => ({ arc, nT: 112, rings: ringsFor(R0, b, 16), side: 5, R: (a, t) => R0 - 0.0016 + 0.0016 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 4)) + ring(a, 9, t * 3 + k * 5, s) * 0.0006, B: (f, a) => y0(p, k, f, a), H: (f, a) => y1(p, k, f, a), col: (f, a, t, tp) => (tp ? 1.06 + ring(a, 5, f * 6, s) * 0.08 : 0.86 + 0.16 * Math.sin(t * Math.PI) + ring(a, 14, t * 4, s) * 0.1), faceCol: (f, t) => (f > 0.98 ? 0.7 : t < 0.1 ? 0.8 : 1 + noise(f * 14, t * 3, s + k) * 0.05), faceBump: (f, t) => noise(f * 60, t * 12, s + k) * 0.0005 });
  const fl = (p: P, k: number): Round => ({ arc, nT: 112, rings: [1, 0], side: 4, R: (a, t) => R0 - 0.0008 + (0.0017 + ring(a, 7, k * 3, s + 4) * 0.0016) * Math.sin(Math.PI * (0.06 + 0.88 * t)), B: (f, a) => y1(p, k, f, a) - 0.0004, H: (f, a) => y0(p, k + 1, f, a) + 0.0004, faceBump: (f, t) => (0.0009 + noise(f * 24, k, s) * 0.0008) * Math.sin(t * Math.PI) });
  const parts: Form['parts'] = [
    { skin: crust(l, KIND[l.base] ?? 'sponge', {}, null), make: p => { const g = new GB(); for (let k = 0; k < L; k++) roundSkin(g, sp(p, k), k === L - 1); return g.build(); } },
    { skin: filling(l, 'cream', '#fffaf0'), make: p => { const g = new GB(); for (let k = 0; k < L - 1; k++) { roundSkin(g, fl(p, k), false); roundFaces(g, fl(p, k), 30, 5); } return g.build(); } }];
  if (arc) parts.push({ skin: crumb(l), make: p => { const g = new GB(); for (let k = 0; k < L; k++) roundFaces(g, sp(p, k), 30, 6); return g.build(); } });
  if (arc && berries) parts.push({ skin: plain('strawberry', { seed: l.seed }), make: p => { // kesitte dilimlenmiş çilekler
    const g = new GB(), r = mulberry(l.seed + 5); arc.forEach((a, e) => { for (let k = 0; k < L - 1; k++) for (let q = 0; q < 4; q++) { if (q === 1 + k && r() < 0.6) continue; const f = 0.2 + q * 0.2 + (r() - 0.5) * 0.1, y = (y1(p, k, f, a) + y0(p, k + 1, f, a)) / 2 + (r() - 0.5) * 0.001, sd = e ? 1 : -1, d = 0.0002; berryCut(g, f * R0 * Math.cos(a) - Math.sin(a) * sd * d, y, f * R0 * Math.sin(a) + Math.cos(a) * sd * d, a, sd, 0.007 + r() * 0.0045, 0.003 + r() * 0.0008, r); } }); return g.build(); } });
  return { parts, height: (p, x, z) => top(p, ...polar(x, z, R0)), shape: 'round', r: () => R0, top: p => top(p, 0, 0), bevel: b, coatable: true };
}
/** Kesit yüzeyinde bombeli çilek dilimi: dışı kırmızı, ortası açık */
function berryCut(g: GB, x: number, y: number, z: number, a: number, sd: number, w: number, h: number, r: () => number) {
  const n = 16, tilt = (r() - 0.5) * 0.5, tx = -Math.sin(a) * sd, tz = Math.cos(a) * sd, V = (u: number, v: number, o: number, c: RGB) => g.v(x + Math.cos(a) * u + tx * o, y + v, z + Math.sin(a) * u + tz * o, c), mid = V(0, 0, 0.0016, [1.7, 2.6, 2.4]); let pr: number[] | null = null;
  for (const [k, o, c] of [[0.45, 0.0015, [1.45, 1.9, 1.8]], [0.85, 0.0011, [1.1, 1, 1]], [1, -0.0004, [0.9, 0.7, 0.7]]] as [number, number, RGB][]) { const row = Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, u = Math.cos(t) * w * k * (1 - 0.18 * Math.cos(t)), v = Math.sin(t) * h * k * (1 - 0.25 * Math.cos(t)); return V(u * Math.cos(tilt) - v * Math.sin(tilt), v * Math.cos(tilt) + u * Math.sin(tilt) * 0.4, o, c); }); for (let i = 0; i < n; i++) { const q = (i + 1) % n; if (!pr) { if (sd > 0) g.tri(mid, row[i], row[q]); else g.tri(mid, row[q], row[i]); } else g.quad(pr[i], row[i], row[q], pr[q], sd < 0); } pr = row; }
}

export function cheesecake(l: ProductLook, arc: Arc, paper = true): Form {
  const s = (l.seed % 89) * 1.71, R0 = 0.095, b = 0.007;
  // kâğıt kıvrımlarının keke bıraktığı oluklar: kek ve kâğıt aynı kıvrım işlevini kullanır
  const fold = (a: number) => { const u = ring(a, 4.2, 0, s), v = ring(a, 9, 3, s); return 1 - Math.abs(u) * 1.7 + (1 - Math.abs(v) * 2) * 0.35; };
  const R = (a: number, t: number) => R0 - 0.0045 + fold(a) * 0.0034 * (0.55 + 0.45 * t) + 0.0012 * Math.sin(t * Math.PI) + ring(a, 6, t * 3, s) * 0.0005;
  const H = (p: P, f: number, a: number) => { const x = f * Math.cos(a), z = f * Math.sin(a), n = noise(x * 1.7 + s, z * 1.7); return 0.043 + p.rise * (0.0145 + 0.0035 * smooth(0.5, 0.9, f) - 0.0075 * (1 - f * f) + n * 0.0011) - p.sink * 0.016 * gauss(f, 0.62) - p.crack * 0.0045 * gauss(noise(x * 1.8 - s, z * 1.8) + f * 0.12, 0.035) * smooth(1, 0.6, f) + n * 0.0002 - (0.35 + 0.65 * p.rise) * bevelDrop((1 - f) * R0, b); };
  const o = (p: P): Round => ({ arc, nT: 132, rings: ringsFor(R0, b, 22), side: 9, R, H: (f, a) => H(p, f, a), faceBump: (f, t) => 0.0024 * smooth(0.75, 0.1, f) * Math.sin(Math.PI * Math.pow(t, 0.75)) + noise(f * 16, t * 7, s) * 0.0004,
    col: (f, a, t, top) => { const x = f * Math.cos(a), z = f * Math.sin(a), k = clamp(p.rise), n = noise(x * 1.5 + s, z * 1.5); if (top) { const d = 1 + k * (0.22 * smooth(0.78, 1, f) - 0.2 * smooth(0.9, 0.35, f) + n * 0.07); return [d, d * (1 + 0.15 * k * smooth(0.8, 1, f)), d]; } const e = k * (1 - t * t); return [1 + e * 1.3, 1 + e * 2, 1 + e * 2.2]; },
    faceCol: (f, t) => { const g = smooth(0.8, 0.15, f) * smooth(0, 0.25, t) * smooth(0.97, 0.75, t), rim = f > 0.985 || t > 0.985 ? 0.62 : t > 0.93 ? 0.88 : 1; return [rim * (1 + g * 0.02), rim * (1 - g * 0.06), rim * (1 - g * 0.18)]; } });
  const top = crust(l, 'cheesecake', { scale: 3.2, gloss: 0.78, crack: 0 }); // yüksek ısı: lekesiz karamel tepe rengini gövde rengi taşır (bake .5'te sabit), kömür yalnız gerçekten yanınca
  top.bake = b => (top.baked as FoodMaterial).food.set({ bake: b < 0.4 ? b * 1.2 : b < 0.84 ? 0.48 : lerp(0.48, 1, (b - 0.84) / 0.16), color: mixc(mixc(l.color, '#9c5c22', smooth(0.12, 0.45, b)), '#4f2a10', smooth(0.42, 0.85, b)) });
  const parts: Form['parts'] = [{ skin: top, make: p => { const g = new GB(); roundSkin(g, o(p)); return g.build(); } }];
  if (arc) parts.push({ skin: plain('cheesecake', { color: mixc(l.color, '#ffdf9c', 0.4), scale: 2.4, gloss: 0.6, sss: 0.6, seed: l.seed }), make: p => { const g = new GB(); roundFaces(g, o(p), 30, 12); return g.build(); } });
  if (paper) { // kare yaprak kalıba bastırılmış: 4 köşesi yükselir, kenarı yırtık; y<0.07'de kalıbın (r 0.101) içinde kalır
    const nk = 13, hp = (a: number) => 0.076 + 0.014 * Math.pow(Math.abs(Math.sin(2 * a + s)), 3) + ring(a, 11, 1, s) * 0.004;
    const pt = (a: number, k: number): [number, number] => { if (!k) return [R0 * 0.55, 0.0006]; if (k === 1) return [R(a, 0) + 0.0004, 0.0004]; const t = (k - 1) / (nk - 2), y = hp(a) * t, u = y / 0.058, z = noise(Math.cos(a) * 7 + s, t * 5, Math.sin(a) * 7) * 0.5 + (1 - 2 * Math.abs(noise(Math.cos(a) * 13, t * 9 + s, Math.sin(a) * 13))) * 0.5; return [R(a, Math.min(1, u)) + 0.001 + (0.001 + 0.004 * smooth(1.15, 1.4, u)) * (z + 1) * 0.7 + Math.max(0, u - 1.18) * (0.03 + 0.025 * fold(a)), y + (k > 3 ? z * 0.0012 : 0)]; };
    const sk = plain('paper', { color: '#efdcb8', seed: l.seed }); sk.baked.side = 2; sk.baked.shadowSide = 2;
    parts.push({ skin: sk, make: p => { const g = new GB(), k0 = clamp(p.rise); sweep(g, arc, 150, nk, pt, (a, k) => { const t = Math.max(0, (k - 1) / (nk - 2)), e = smooth(0.62, 1, t + ring(a, 6, 2, s) * 0.12) * k0; return [1 - e * 0.38, 1 - e * 0.56, 1 - e * 0.72]; }); if (arc) { const n = 14, c = g.v(0, 0.0005, 0, 0.94); let q = -1; for (let i = 0; i <= n; i++) { const a = arc[1] + ((arc[0] + TAU - arc[1]) * i) / n, rr = R0 * (1.03 + ring(a, 9, 5, s) * 0.03), v = g.v(rr * Math.cos(a), 0.0005 + 0.002 * (i % 2), rr * Math.sin(a), 0.9); if (i) g.tri(c, v, q); q = v; } } return g.buildFlat(0.35); } });
  }
  return { parts, height: (p, x, z) => H(p, ...polar(x, z, R0)), shape: 'round', r: () => R0 - 0.003, top: p => H(p, 0, 0), bevel: b, coatable: false };
}

export function cupcake(l: ProductLook, arc: Arc): Form {
  const s = (l.seed % 83) * 1.9, hb = 0.04, cup = (y: number) => 0.0255 + 0.0085 * (y / hb), E = (p: P) => 0.025 + 0.0155 * p.rise, Rt = (p: P) => cup(0.025) - 0.0006 + p.rise * (0.0355 - cup(0.025) + 0.0006);
  const H = (p: P, f: number, a: number) => { const x = f * Math.cos(a), z = f * Math.sin(a), n = fbm(x * 2.4 + s, z * 2.4), cr = noise(x * 1.7 + s, z * 1.7 - s); return E(p) + p.rise * (0.0145 * (1 - Math.pow(f, 2.3)) + n * 0.0011) - p.sink * 0.014 * gauss(f, 0.6) - p.crack * 0.0045 * gauss(cr, 0.09) * smooth(0.95, 0.5, f) + p.crack * 0.0012 * gauss(Math.abs(cr) - 0.2, 0.09) - (0.2 + 0.8 * p.rise) * bevelDrop((1 - f) * 0.035, 0.0045); };
  const o = (p: P): Round => ({ arc, nT: 72, rings: ringsFor(0.035, 0.0045, 11), side: 9, H: (f, a) => H(p, f, a), R: (a, t) => { const y = t * E(p), c = cup(Math.min(hb, y)) - 0.0008, u = smooth(0.86, 1, t); return lerp(c, Rt(p) + ring(a, 2.2, 1, s) * 0.0007 * p.rise, u); }, col: (f, a, t, top) => { const k = clamp(p.rise); return top ? 1 + k * (0.05 - 0.2 * smooth(0.6, 1, f) + ring(a, 3, f * 4, s) * 0.08) : 1 - 0.14 * k * t; }, faceCol: (f, t) => (f > 0.97 || t > 0.96 ? 0.74 : 1), faceBump: (f, t) => noise(f * 16, t * 16, s) * 0.0006 });
  const sk = plain('paper', { color: '#fdf7ea', seed: l.seed }, 0.15), n = 40, pleat = (a: number) => Math.abs((((((a * n) / TAU) % 1) + 1) % 1) - 0.5) * 2; sk.baked.side = 2;
  const parts: Form['parts'] = [{ skin: crust(l, KIND[l.base] ?? 'sponge'), make: p => { const g = new GB(); roundSkin(g, o(p)); return g.build(); } },
    { skin: sk, make: () => { const g = new GB(); sweep(g, arc, n * 4, 6, (a, k) => { if (!k) return [0.012, 0.0004]; const t = (k - 1) / 4; return [cup(t * hb) + 0.0002 + pleat(a) * 0.0021 * (0.45 + 0.55 * t), 0.0003 + t * (hb + ring(a, 2, 0, s) * 0.0006)]; }, (a, k) => 0.8 + 0.2 * pleat(a) - (k < 2 ? 0.08 : 0)); return g.build(); } }];
  if (arc) parts.push({ skin: crumb(l), make: p => { const g = new GB(); roundFaces(g, o(p), 16, 14); return g.build(); } });
  if (arc && l.filling) parts.push({ skin: filling(l, 'jam', '#b11d2b'), make: p => { const g = new GB(); lump(g, 0, E(p) * 0.62, -0.0005, [0.009, 0.0085, 0.0014], 0, s, 0.12, 22, 10, () => 1); return g.build(); } }); // z=0 kesitinden taşan iç dolgu
  return { parts, height: (p, x, z) => H(p, ...polar(x, z, Rt(p))), shape: 'dome', r: p => Rt(p) - 0.0015, top: p => H(p, 0, 0), bevel: 0.0045, coatable: false };
}

export function tart(l: ProductLook, arc: Arc): Form {
  const s = (l.seed % 79) * 2.1, N = 36, fl = 0.0035, hh = (p: P) => 0.0265 - 0.0022 * p.rise, sc = (a: number) => Math.abs(Math.sin((a * N) / 2)), Ro = (a: number, y: number) => 0.1 + 0.0085 * (y / 0.026) + 0.0028 * Math.pow(sc(a), 0.7) * smooth(-0.004, 0.006, y), Ri = (a: number, y: number) => 0.0935 + 0.0085 * (y / 0.026) + 0.0008 * sc(a) + ring(a, 5, y * 60, s) * 0.0004, full = l.stage === 'baked' && !!l.filling;
  const floor = (p: P, f: number, a: number) => fl + p.rise * 0.0012 * (1 - f * f) + fbm(Math.cos(a) * 5 * f, Math.sin(a) * 5 * f, s) * 0.0006;
  // dıştan içe profil
  const pt = (p: P) => (a: number, k: number): [number, number] => { const h = hh(p) + ring(a, 8, 0, s) * 0.0007 + 0.0005 * sc(a), n = 0.0002 * noise(Math.cos(a) * 20, k, Math.sin(a) * 20 + s); switch (k) { case 0: return [0.094, 0]; case 1: return [Ro(a, 0) - 0.0012, 0.0004]; case 2: return [Ro(a, 0.003) + n, 0.003]; case 3: return [Ro(a, 0.009) + n, 0.009]; case 4: return [Ro(a, 0.016) + n, 0.016]; case 5: return [Ro(a, h - 0.0024), h - 0.0024]; case 6: return [Ro(a, h) - 0.0011, h - 0.0005]; case 7: return [(Ro(a, h) + Ri(a, h)) / 2, h + 0.0003]; case 8: return [Ri(a, h) + 0.0008, h - 0.0006]; case 9: return [Ri(a, h - 0.003), h - 0.003]; case 10: return [Ri(a, 0.012), 0.012]; case 11: return [Ri(a, 0.0075), 0.0075]; case 12: return [Ri(a, 0.005) - 0.0012, fl + 0.0014]; default: { const f = 1 - (k - 13) / 5; return [f * 0.089, floor(p, f, a)]; } } };
  const Hf = (f: number, a: number) => 0.0205 + 0.0016 * Math.pow(f, 26) + fbm(f * Math.cos(a) * 2.2 + s, f * Math.sin(a) * 2.2) * 0.0005, cu: Round = { arc, nT: 132, rings: [1, 0.99, 0.975, 0.95, 0.9, 0.8, 0.65, 0.5, 0.35, 0.18, 0], side: 2, R: a => Ri(a, 0.0205) + 0.0004, H: Hf, B: () => fl + 0.0006, faceBump: (_f, t) => 0.0011 * Math.sin(Math.PI * Math.min(1, t * 1.1)), faceCol: (_f, t) => 0.94 + 0.06 * t };
  const parts: Form['parts'] = [{ skin: crust(l, 'shortcrust', {}, { gloss: 0.15 }, 'dough'), make: p => { const g = new GB(); sweep(g, arc, N * 7, 19, pt(p), (a, k) => { const r = clamp(p.rise), n = ring(a, 12, k, s) * 0.06; return 1 + r * (n + (k >= 5 && k <= 8 ? -0.2 : k < 5 ? 0.02 - 0.12 * (1 - sc(a)) - 0.05 * (k < 3 ? 1 : 0) : 0.05)); });
    if (!full) { const rr = mulberry(l.seed + 2); for (let i = 0; i < 46; i++) { const f = Math.sqrt((i + 0.5) / 46) * 0.93, a = i * 2.39996 + rr() * 0.2, y = floor(p, f, a) + 0.0003, x = f * 0.089 * Math.cos(a), z = f * 0.089 * Math.sin(a); if (arc && (((a - arc[0]) % TAU) + TAU) % TAU > arc[1] - arc[0]) continue; const c = g.v(x, y, z, 0.3), o = Array.from({ length: 7 }, (_, j) => g.v(x + 0.0012 * Math.cos((j * TAU) / 7), y, z + 0.0012 * Math.sin((j * TAU) / 7), 0.42)); for (let j = 0; j < 7; j++) g.tri(c, o[(j + 1) % 7], o[j]); } } return g.build(); } }]; // çatal delikleri
  if (full) parts.push({ skin: filling(l, 'curd', '#f7d22d', { gloss: 0.92, sss: 0.5 }), make: () => { const g = new GB(); roundSkin(g, cu); roundFaces(g, cu, 24, 6); return g.build(); } });
  if (arc) parts.push({ skin: plain('crumb', { color: mixc(l.color, '#fff0c8', 0.3), scale: 1.6, seed: l.seed }), make: p => { const g = new GB(), q = pt(p); arc.forEach((a, e) => { // iç ve dış profil arasındaki ince şerit
    const V = (k: number) => { const [r, y] = q(a, k); return g.v(r * Math.cos(a), y, r * Math.sin(a), 0.98); }, B = (r: number) => g.v(r * Math.cos(a), 0, r * Math.sin(a), 0.8), row: [number, number][] = [[B(0), V(18)], [B(0.0178), V(17)], [B(0.0356), V(16)], [B(0.0534), V(15)], [B(0.0712), V(14)], [B(0.089), V(13)], [B(0.0945), V(12)], [V(1), V(12)], [V(2), V(11)], [V(3), V(10)], [V(4), V(10)], [V(5), V(9)], [V(6), V(8)], [V(7), V(7)]]; for (let i = 0; i < row.length - 1; i++) g.quad(row[i][0], row[i + 1][0], row[i + 1][1], row[i][1], !e); }); return g.build(); } });
  const Rin = 0.0998; return { parts, height: (p, x, z) => (full ? Hf(...polar(x, z, Rin)) : floor(p, ...polar(x, z, 0.089))), shape: 'round', r: () => (full ? Rin - 0.002 : 0.089), top: p => (full ? Hf(0, 0) : floor(p, 0, 0)), bevel: 0.0008, coatable: false };
}

export function lava(l: ProductLook, arc: Arc): Form {
  const s = (l.seed % 73) * 1.13, out = l.stage === 'baked', b = 0.0035, R0 = out ? 0.0325 : 0.0352;
  const R = (a: number, t: number) => (out ? 0.0365 - 0.0042 * t + 0.0006 * Math.sin(t * Math.PI) : 0.0345 + 0.0008 * t) + ring(a, 2.6, t * 2, s) * 0.0004;
  const H = (p: P, f: number, a: number) => { const x = f * Math.cos(a), z = f * Math.sin(a), n = fbm(x * 2.6 + s, z * 2.6), cr = noise(x * 1.9 + s, z * 1.9); return out ? 0.031 + 0.0095 * p.rise - 0.0014 * gauss(f, 0.62) * p.rise + n * 0.0006 - p.sink * 0.008 * gauss(f, 0.6) - p.crack * 0.0022 * gauss(cr, 0.07) - bevelDrop((1 - f) * R0, b) : 0.029 + p.rise * (0.011 + 0.0075 * (1 - Math.pow(f, 2.4)) + n * 0.0012) - p.sink * 0.012 * gauss(f, 0.6) - p.crack * 0.0045 * gauss(cr, 0.07) * smooth(1, 0.6, f) - (0.25 + 0.75 * p.rise) * bevelDrop((1 - f) * R0, b); };
  const o = (p: P): Round => ({ arc, nT: 88, rings: ringsFor(R0, b, 13), side: 9, R, H: (f, a) => H(p, f, a), col: (f, a, t, top) => 1 + clamp(p.rise) * (top ? 0.12 * smooth(0.7, 1, f) + ring(a, 3, f * 4, s) * 0.12 : 0.1 * (t < 0.12 ? -1.5 : 0) + ring(a, 5, t * 4, s) * 0.12), faceCol: (f, t) => lerp(0.62, 1.12, Math.max(smooth(0.5, 0.95, f), smooth(0.6, 0.95, t))), faceBump: (f, t) => noise(f * 14, t * 12, s) * 0.0009 });
  const parts: Form['parts'] = [{ skin: crust(l, KIND[l.base] ?? 'brownie', { crack: 0.25 }), make: p => { const g = new GB(); roundSkin(g, o(p)); return g.build(); } }];
  if (arc) { parts.push({ skin: crumb(l), make: p => { const g = new GB(); roundFaces(g, o(p), 18, 12); return g.build(); } });
    parts.push({ skin: filling(l, 'chocolate', '#2b120a', { gloss: 1 }), make: () => flow(arc, s) }); }
  return { parts, height: (p, x, z) => H(p, ...polar(x, z, R0)), shape: 'round', r: () => R0, top: p => H(p, 0, 0), bevel: b, coatable: false };
}
/** Kesikten dışarı akan çikolata: merkezdeki oyuktan tabağa inen dil + gölcük (süpürülmüş kesit) */
function flow(arc: [number, number], s: number) {
  const g = new GB(), mid = (arc[1] + arc[0] + TAU) / 2, half = (arc[0] + TAU - arc[1]) / 2, dx = Math.cos(mid), dz = Math.sin(mid), nu = 40, nv = 16; let pr: number[] | null = null;
  for (let i = 0; i <= nu; i++) { const d = lerp(-0.004, 0.066, i / nu), wedge = Math.tan(Math.min(1.2, half)) * Math.max(0.001, d + 0.004) * 0.92, pool = 0.0215 * Math.sqrt(Math.max(0, 1 - Math.pow((d - 0.045) / 0.0212, 2))), w = d < 0.026 ? Math.min(Math.max(0.0095, wedge * 0.8), 0.0165) : Math.max(lerp(0.0165, 0.013, smooth(0.026, 0.034, d)) * smooth(0.058, 0.04, d), pool), by = 0.021 * smooth(0.024, -0.002, d), th = lerp(0.0065, 0.0034, smooth(0.005, 0.04, d)) * Math.sqrt(clamp((0.0662 - d) / 0.007));
    const row: number[] = []; for (let j = 0; j <= nv; j++) { const v = (j / nv) * 2 - 1, e = Math.sign(v) * Math.pow(Math.abs(v), 0.8), wob = 1 + noise(d * 90 + (v > 0 ? 9 : 0), s, 2) * 0.13 * smooth(0.02, 0.035, d), q = e * w * wob, c = d + noise(d * 40, s + 3) * 0.001, edge = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v), 2.6))), rip = 0.0004 * Math.sin(d * 420 + v * 1.5) * smooth(0.03, 0.01, d); row.push(g.v(dx * c - dz * q, by * (0.35 + 0.65 * edge) + th * edge + rip * edge, dz * c + dx * q)); } if (pr) for (let j = 0; j < nv; j++) g.quad(pr[j], pr[j + 1], row[j + 1], row[j]); pr = row; }
  return g.build();
}

export function tiramisu(l: ProductLook): Form {
  const s = (l.seed % 71) * 1.77, y = [0.0045, 0.0195, 0.0315, 0.0475, 0.0655], Ri = (h: number) => 0.0315 + 0.0055 * (h / 0.08), Y = (k: number, a: number) => y[k] + (k ? ring(a, 2.4, k * 4, s) * 0.0014 + ring(a, 6, k * 7, s) * 0.0006 : 0), N = 8, T = 0.0016;
  const H = (f: number, a: number) => y[4] + fbm(f * Math.cos(a) * 2.6 + s, f * Math.sin(a) * 2.6) * 0.0011 + 0.0012 * Math.pow(f, 8);
  const body: Round = { arc: null, nT: 96, rings: [1, 0.985, 0.95, 0.88, 0.75, 0.6, 0.45, 0.3, 0.15, 0], side: 26, R: (a, t) => Ri(t * y[4]) - 0.0004 - Math.max(0, ring(a, 9, t * 16, s) - 0.55) * 0.002, H, B: () => 0.0045 };
  // kedi dili uçları: aralarında krema görünen, kahve çekmiş yumrular
  const bis = (g: GB, k: number) => { const n = 132, m = 9; let pr: number[] | null = null; for (let j = 0; j <= m; j++) { const t = j / m, row = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, c = ((((a * N) / TAU + k * 0.45 + ring(a, 1.2, k, s) * 0.4 + ring(a, 3, k * 5, s) * 0.16) % 1) + 1) % 1, u = Math.abs(c - 0.5) * 2, e = Math.sqrt(Math.max(0, 1 - Math.pow(u, 14) - Math.pow(Math.abs(t * 2 - 1), 6))), h = lerp(k ? Y(2, a) - 0.0012 : y[0] - 0.0005, Y(k * 2 + 1, a) + 0.0006, t), r = Ri(h) - 0.0026 + 0.0024 * e, soak = 0.62 + 0.6 * smooth(0.25, 0.95, t + ring(a, 8, j * 0.5, s) * 0.2) * (0.6 + 0.4 * e); return g.v(r * Math.cos(a), h, r * Math.sin(a), soak); }); if (pr) for (let i = 0; i < n; i++) { const q = (i + 1) % n; g.quad(row[i], row[q], pr[q], pr[i]); } pr = row; } };
  const cup: [number, number][] = [[0, 0], [0.026, 0], [0.0305, 0.0006], [0.0325, 0.0028], [Ri(0.02) + T, 0.02], [Ri(0.05) + T, 0.05], [Ri(0.0785) + T, 0.0785], [Ri(0.08) + T * 0.8, 0.0799], [Ri(0.08) + T * 0.2, 0.0799], [Ri(0.0785), 0.0785], [Ri(0.05), 0.05], [Ri(0.02), 0.02], [Ri(0.007), 0.007], [0.028, 0.0042], [0, 0.0042]];
  const parts: Form['parts'] = [{ skin: filling(l, 'cream', l.color, { sss: 0.5 }), make: () => { const g = new GB(); roundSkin(g, body); return g.build(); } },
    { skin: plain('crumb', { color: '#7a4a26', gloss: 0.45, seed: l.seed }), make: () => { const g = new GB(); bis(g, 0); bis(g, 1); return g.build(); } },
    { skin: { baked: glass() }, order: 2, cast: false, receive: false, make: () => { const g = new GB(); sweep(g, null, 56, 15, (_a, k) => cup[k]); return g.build(); } }];
  return { parts, height: (_p, x, z) => H(...polar(x, z, 0.036)), shape: 'round', r: () => Ri(y[4]) - 0.001, top: () => H(0, 0), bevel: 0.0008, coatable: false };
}
