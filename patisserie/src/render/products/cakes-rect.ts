// Tepsi ve dikdörtgen kalıp gövdeleri: brownie, muzlu ekmek, revani.
import type { ProductLook } from '../contracts'; import { clamp, lerp, mulberry, smooth } from '../../core/rng';
import { GB, axis, bevelDrop, cell, fbm, gauss, lump, noise, rectBody, rectEdge, type P, type Rect } from './cakes-geo';
import { KIND, crumb, crust, plain, type Form } from './cakes-mat';
export interface Region { x0: number; x1: number; z0: number; z1: number }
/** only: yalnız bu bölge var (dilim); gone: bu bölge çıkarılmış */
export type Cut = { only?: Region; gone?: Region };
export const BROWNIE = { w: 0.2, d: 0.2, n: 3 }, REVANI = { w: 0.28, d: 0.2, nx: 4, nz: 3 }, LOAF = { w: 0.236, d: 0.112, n: 11 };
const inR = (r: Region, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
const keep = (c: Cut) => (x: number, z: number) => (!c.only || inR(c.only, x, z)) && (!c.gone || !inR(c.gone, x, z));
const lines = (c: Cut, k: 'x' | 'z', w: number) => [c.only, c.gone].flatMap(r => (r ? (k === 'x' ? [r.x0, r.x1] : [r.z0, r.z1]) : [])).filter(v => Math.abs(v) < w / 2 - 1e-4).map(x => ({ x, g: [] as number[] }));
/** Kesik yüzlerde rastgele noktalar (gömülü ceviz) */
function faceSpots(c: Cut, w: number, d: number, rnd: () => number, f: (x: number, z: number, ax: number) => void, step: number) {
  const r = c.only ?? c.gone; if (!r) return; const q = (a: number, b: number, h: (v: number) => void) => { for (let v = a + step * (0.45 + rnd() * 0.4); v < b - step * 0.45; v += step * (0.7 + rnd() * 0.7)) h(v); };
  for (const x of [r.x0, r.x1]) if (Math.abs(x) < w / 2 - 1e-4) q(Math.max(r.z0, -d / 2), Math.min(r.z1, d / 2), z => f(x, z, 0)); for (const z of [r.z0, r.z1]) if (Math.abs(z) < d / 2 - 1e-4) q(Math.max(r.x0, -w / 2), Math.min(r.x1, w / 2), x => f(x, z, 1));
}

export function brownie(l: ProductLook, c: Cut): Form {
  const s = (l.seed % 97) * 1.21, { w, d } = BROWNIE, b = 0.005, cr = 0.012, on = keep(c);
  // ince parlak kabuk: pulların kenarı kalkık, arası çatlak
  const flake = (x: number, z: number) => { const wx = x + noise(x * 55, z * 55, s) * 0.005, wz = z + noise(z * 55, x * 55, s + 9) * 0.005, [a, e, id] = cell(wx * 38 + s, wz * 38, l.seed), k = e - a; return { k, id, h: -gauss(k, 0.07) * 0.0014 + gauss(k - 0.2, 0.12) * 0.0007 + (id - 0.5) * 0.0011 }; };
  const H = (p: P, x: number, z: number) => { const e = Math.max(0, rectEdge(x, z, w, d, cr)), n = fbm(x * 26 + s, z * 26), f = flake(x, z); return 0.0235 + n * 0.0005 + p.rise * (0.0075 + 0.0028 * gauss(e - 0.008, 0.012) + n * 0.0016 + f.h * smooth(0, 0.012, e)) - p.sink * 0.007 * smooth(0.02, 0.07, e) + p.crack * (f.h * 0.9 - 0.0028 * gauss(noise(x * 22 - s, z * 22), 0.06)) * smooth(0.004, 0.02, e) - (0.3 + 0.7 * p.rise) * bevelDrop(e, b); };
  const xs = axis(w, 58, b, lines(c, 'x', w)), zs = axis(d, 58, b, lines(c, 'z', d)), o = (p: P): Rect => ({ w, d, c: cr, xs, zs, on, H: (x, z) => H(p, x, z), taper: t => 0.988 + 0.012 * t, rows: 6, col: (x, z, _t, wall) => { const r = clamp(p.rise); if (wall) return 1 - 0.15 * r; const f = flake(x, z); return 1 + r * (0.42 * smooth(0.05, 0.3, f.k) + (f.id - 0.5) * 0.24 - 0.3 * gauss(f.k, 0.05)); }, faceCol: (u, t) => (t > 0.9 ? 1.35 : 0.8 + noise(u * 120, t * 5, s) * 0.12), faceBump: (u, t, k) => noise(u * 210, t * 6, s + k * 40) * 0.0011 });
  const body = (face: boolean) => (p: P) => { const g = new GB(), f = new GB(); rectBody(g, f, o(p)); return (face ? f : g).build(); }, parts: Form['parts'] = [{ skin: crust(l, KIND[l.base] ?? 'brownie', { gloss: 0.6, crack: 0.6 }, { gloss: 0.85 }), make: body(false) }];
  if (c.only || c.gone) parts.push({ skin: crumb(l, { gloss: 0.45 }), make: body(true) });
  parts.push({ skin: plain('nut', { color: '#cfa679', seed: l.seed, bake: 0.2 }, 0.45), make: p => { const g = new GB(), r = mulberry(l.seed * 7 + 3); for (let i = 0; i < 34; i++) { const x = (r() - 0.5) * (w - 0.025), z = (r() - 0.5) * (d - 0.025), q = 0.0042 + r() * 0.0032, rot = r() * 6, sd = r() * 50, dy = r(); if (!on(x + 0.006, z) || !on(x - 0.006, z) || !on(x, z + 0.006) || !on(x, z - 0.006)) continue; lump(g, x, H(p, x, z) - q * (0.5 - 0.35 * dy), z, [q * 1.35, q * 0.8, q], rot, sd, 0.55, 9, 6); }
    faceSpots(c, w, d, r, (x, z, a) => { const q = 0.003 + r() * 0.003, y = 0.006 + r() * 0.016; lump(g, x, y, z, a ? [q * 1.3, q, 0.0012] : [0.0012, q, q * 1.3], 0, r() * 50, 0.4, 9, 6, n => 1.15 + n * 0.2); }, 0.021); return g.build(); } });
  return { parts, height: (p, x, z) => (on(x, z) ? H(p, x, z) : 0), shape: 'rect', r: () => w / 2, w, d, top: p => H(p, 0, 0), bevel: b, coatable: true };
}

export function loaf(l: ProductLook, c: Cut): Form {
  const s = (l.seed % 91) * 1.63, { w, d } = LOAF, b = 0.007, cr = 0.014, on = keep(c);
  const zc = (x: number) => noise(x * 22, s) * 0.006 + noise(x * 70, s + 3) * 0.002, half = (x: number) => 0.0135 * Math.pow(clamp(1 - Math.pow(Math.abs(x) / (w * 0.44), 3)), 0.6) + 0.0005;
  const split = (x: number, z: number) => { const q = Math.abs(z - zc(x)), h = half(x), jag = noise(x * 160, z * 160, s) * 0.0012 + noise(x * 60, z * 20, s) * 0.0025; return { in: smooth(h + 0.002, h - 0.0095, q + jag), lip: gauss(q - h - 0.0035, 0.0042) * smooth(0.0008, 0.005, h) }; };
  const H = (p: P, x: number, z: number) => { const e = Math.max(0, rectEdge(x, z, w, d, cr)), u = Math.abs(2 * x) / w, v = Math.abs(2 * z) / d, n = fbm(x * 24 + s, z * 24), k = split(x, z), dome = (1 - Math.pow(v, 2.3)) * (1 - Math.pow(u, 9)), wv = Math.max(0, 1 - Math.pow(u, 4)); return 0.044 + n * 0.0005 + p.rise * (0.0215 + 0.021 * dome + n * 0.0017 + 0.45 * wv * (0.0032 * k.lip - k.in * (0.0125 + noise(x * 130, z * 130, s) * 0.004))) + p.crack * wv * (0.0035 * k.lip - k.in * (0.0085 + noise(x * 110, z * 110, s + 5) * 0.002)) - p.sink * 0.024 * gauss(v, 0.65) * gauss(u, 0.75) - (0.25 + 0.75 * p.rise) * bevelDrop(e, b); };
  const xs = axis(w, 74, b, lines(c, 'x', w)), zs = axis(d, 40, b), o = (p: P): Rect => ({ w, d, c: cr, xs, zs, on, H: (x, z) => H(p, x, z), taper: t => 0.915 + 0.085 * t + 0.01 * Math.sin(t * Math.PI), rows: 9, col: (x, z, t, wall) => { const r = clamp(p.rise), n = fbm(x * 30 + s, z * 30, t * 2) * 0.12; if (wall) return 1 + r * (n - 0.1 + 0.1 * t); const k = split(x, z); return [1 + r * (n + 0.62 * k.in - 0.16 * k.lip), 1 + r * (n + 0.85 * k.in - 0.24 * k.lip), 1 + r * (n + 1.05 * k.in - 0.3 * k.lip)]; }, faceCol: (u, t) => { const rim = Math.max(smooth(0.93, 1, t), smooth(d / 2 - 0.004, d / 2 - 0.001, Math.abs(u)), smooth(0.05, 0.01, t)), fl = noise(u * 420, t * 40, s) > 0.62 ? 0.5 : 1; return lerp(1 + noise(u * 60, t * 5, s) * 0.06, 0.6, rim) * fl; }, faceBump: (u, t, k) => noise(u * 190, t * 13, s + k * 30) * 0.0009 });
  const body = (face: boolean) => (p: P) => { const g = new GB(), f = new GB(); rectBody(g, f, o(p)); return (face ? f : g).build(); }, skin = crust(l, KIND[l.base] ?? 'sponge', {}, { gloss: 0.45 }), set = skin.bake!, parts: Form['parts'] = [{ skin, make: body(false) }]; skin.bake = (b, c) => set(b + 0.13 * smooth(0.1, 0.4, b) * smooth(1, 0.8, b), c); // uzun pişen baton: kabuk koyu
  if (c.only || c.gone) { parts.push({ skin: crumb(l), make: body(true) });
    if (l.base === 'loafcake') parts.push({ skin: plain('nut', { color: '#c79a68', seed: l.seed, bake: 0.2 }), make: p => { const g = new GB(), r = mulberry(l.seed * 5 + 1); for (const { x } of lines(c, 'x', w)) for (let i = 0; i < 6; i++) { const z = (r() - 0.5) * d * 0.74, y = 0.01 + r() * (H(p, x, z) - 0.024), q = 0.003 + r() * 0.0026; lump(g, x, y, z, [0.0013, q, q * 1.35], 0, r() * 50, 0.45, 10, 6, n => 1.1 + n * 0.25); } return g.build(); } }); }
  return { parts, height: (p, x, z) => (on(x, z) ? H(p, x, z) : 0), shape: 'rect', r: () => d / 2, w: w - 0.01, d: d - 0.02, top: p => H(p, 0, 0.02), bevel: b, coatable: false };
}

export function revani(l: ProductLook, c: Cut): Form {
  const s = (l.seed % 87) * 1.47, { w, d, nx, nz } = REVANI, b = 0.0045, cr = 0.012, on = keep(c), sliced = l.stage === 'baked', g3 = [0.0007, 0.0016, 0.0036], jit = mulberry(l.seed + 11), lx = Array.from({ length: nx - 1 }, (_, i) => -w / 2 + (w * (i + 1)) / nx), lz = Array.from({ length: nz - 1 }, (_, i) => -d / 2 + (d * (i + 1)) / nz), depth = [...lx, ...lz].map(() => 0.85 + jit() * 0.3);
  const one = (v: number, L: number[], o: number) => { let m = 0; for (let i = 0; i < L.length; i++) { const q = Math.abs(v - L[i]); m = Math.max(m, (q < 0.0011 ? 1 : 0.13 * smooth(0.0038, 0.0012, q)) * depth[o + i]); } return m; }, groove = (x: number, z: number) => (sliced ? Math.max(one(x, lx, 0), one(z, lz, lx.length)) : 0);
  const H = (p: P, x: number, z: number) => { const e = Math.max(0, rectEdge(x, z, w, d, cr)), n = fbm(x * 20 + s, z * 20); return 0.0195 + n * 0.0004 + p.rise * (0.0145 + 0.0025 * smooth(0, 0.05, e) + n * 0.0013) - p.sink * 0.009 * smooth(0.02, 0.08, e) - p.crack * 0.003 * gauss(noise(x * 15 + s, z * 15), 0.05) * smooth(0.005, 0.02, e) - (0.3 + 0.7 * p.rise) * bevelDrop(e, b) - groove(x, z) * 0.0135; };
  const xs = axis(w, 48, b, sliced ? lx.map(x => ({ x, g: g3 })) : lines(c, 'x', w)), zs = axis(d, 36, b, sliced ? lz.map(x => ({ x, g: g3 })) : lines(c, 'z', d));
  const o = (p: P): Rect => ({ w, d, c: cr, xs, zs, on, H: (x, z) => H(p, x, z), taper: t => 0.985 + 0.015 * t, rows: 6, col: (x, z, t, wall) => { const r = clamp(p.rise), n = fbm(x * 18 - s, z * 18) * 0.16; if (wall) return 1 + r * (-0.12 + 0.1 * t + n * 0.4); const g = smooth(0.15, 1, groove(x, z)); return [1 + r * (n - 0.45 * g), 1 + r * (n - 0.55 * g), 1 + r * (n - 0.6 * g)]; }, faceCol: (u, t) => (t > 0.93 ? 0.68 : t < 0.08 ? 0.78 : lerp(0.88, 1.05, t) + noise(u * 80, t * 6, s) * 0.05), faceBump: (u, t, k) => noise(u * 260, t * 9, s + k * 30) * 0.0008 });
  const body = (face: boolean) => (p: P) => { const g = new GB(), f = new GB(); rectBody(g, f, o(p)); return (face ? f : g).build(); }, parts: Form['parts'] = [{ skin: crust(l, KIND[l.base] ?? 'semolina', sliced ? { gloss: 0.75 } : {}, { gloss: 0.5 }), make: body(false) }];
  if (c.only || c.gone) parts.push({ skin: plain('semolina', { color: '#f0c25a', gloss: 0.4, seed: l.seed }), make: body(true) });
  return { parts, height: (p, x, z) => (on(x, z) ? H(p, x, z) : 0), shape: 'rect', r: () => d / 2, w, d, top: p => H(p, 0.035, 0), bevel: b, coatable: false };
}
