// Bina yapı parçaları: cephe, pencere, döşeme, çatı, mobilya, moloz. Ölçüler core/layout.ts ile birebir.
import { FLOOR_H, WALL_T, doorIndex, windowsAlong } from '../../core/layout';
import { BB, F, K, S, type Style } from './builder';

export const T = WALL_T, WOOD = 0x6b543b, DARKWOOD = 0x4a3826, STEEL = 0x55585a, RUST = 0x7c4429, CONC = 0x8c8a82, WHITE = 0xcfcabd, IRON = 0x2f3133;
export const SIDE_RY = [0, Math.PI, Math.PI / 2, -Math.PI / 2];   // 0:+Z ön, 1:-Z arka, 2:+X, 3:-X
export interface Op { w: number; s: number; t: number; kind: 'win' | 'door' | 'gate' | 'shop' | 'rib' }
export interface WinStyle { trim?: boolean; sill?: boolean; shutters?: number; nx: number; ny: number; deep?: number; frame?: number; frameSlot?: number; broken: number; boarded: number; lintel?: 'wood' | 'conc' }
export interface FacadeCfg {
  w: number; d: number; floors: number; wall: Style; ground?: Style; win: WinStyle;
  op?: (side: number, f: number, i: number, n: number) => Op | null | undefined;
  deco?: (b: BB, side: number, f: number, i: number, u: number, step: number, z: number, op: Op | null) => void;
}
export const SILL = 1.05, WIN_W = 1.1, WIN_H = 1.25;   // döşeme üstü 0.1 + 0.95
export const stdWin = (): Op => ({ w: WIN_W, s: SILL, t: SILL + WIN_H, kind: 'win' });
export const stdDoor = (w = 1.15): Op => ({ w, s: 0.1, t: 2.3, kind: 'door' });

function bayWall(b: BB, u0: number, u1: number, v0: number, v1: number, zo: number, op: Op | null, u: number, endL: boolean, endR: boolean): void {
  const zi = zo - T;
  const R = (a0: number, c0: number, a1: number, c1: number) => { if (a1 - a0 < 1e-3 || c1 - c0 < 1e-3) return; b.quad(a0, c0, zo, a1, c0, zo, a1, c1, zo, a0, c1, zo); b.quad(a1, c0, zi, a0, c0, zi, a0, c1, zi, a1, c1, zi); };
  if (!op) R(u0, v0, u1, v1);
  else {
    const a = u - op.w / 2, e = u + op.w / 2, s = v0 + op.s, t = v0 + op.t; R(u0, v0, a, v1); R(e, v0, u1, v1); R(a, v0, e, s); R(a, t, e, v1);
    b.quad(a, s, zo, a, s, zi, a, t, zi, a, t, zo); b.quad(e, s, zi, e, s, zo, e, t, zo, e, t, zi); b.quad(a, s, zo, e, s, zo, e, s, zi, a, s, zi); b.quad(a, t, zi, e, t, zi, e, t, zo, a, t, zo);
  }
  if (endL) b.quad(u0, v0, zi, u0, v0, zo, u0, v1, zo, u0, v1, zi); if (endR) b.quad(u1, v0, zo, u1, v0, zi, u1, v1, zi, u1, v1, zo);
}
export function windowUnit(b: BB, u: number, y0: number, op: Op, zo: number, ws: WinStyle): void {
  const r = b.rng, a = u - op.w / 2, s = y0 + op.s, h = op.t - op.s, zf = zo - (ws.deep ?? 0.15), fr = ws.frame ?? 0.075, fs = ws.frameSlot ?? S.TRIM;
  if (ws.sill !== false) b.s({ slot: S.TRIM, kind: K.CONC, rough: 0.9 }).box(op.w + 0.26, 0.09, 0.26, u, s - 0.09, zo + 0.0, { faces: F.ALL & ~F.NZ });
  if (ws.trim) { b.s({ slot: S.TRIM, kind: K.PLASTER }); b.box(op.w + 0.3, 0.15, 0.08, u, s + h, zo + 0.03, { faces: 31 }); b.box(0.13, h, 0.07, a - 0.065, s, zo + 0.025, { faces: F.PX | F.NX | F.PZ }); b.box(0.13, h, 0.07, a + op.w + 0.065, s, zo + 0.025, { faces: F.PX | F.NX | F.PZ }); }
  if (ws.lintel === 'wood') b.s({ c: DARKWOOD, kind: K.RAFTER }).box(op.w + 0.5, 0.17, 0.16, u, s + h, zo - 0.02, { faces: 31 });
  // çerçeve
  b.s({ slot: fs, kind: K.CONC, rough: 0.6 }); const fc = 0.09;
  b.box(op.w, fr, fc, u, s, zf, { faces: F.PY | F.PZ | F.NZ }); b.box(op.w, fr, fc, u, s + h - fr, zf, { faces: F.NY | F.PZ | F.NZ }); b.box(fr, h, fc, a + fr / 2, s, zf, { faces: F.PX | F.PZ | F.NZ }); b.box(fr, h, fc, a + op.w - fr / 2, s, zf, { faces: F.NX | F.PZ | F.NZ });
  for (let i = 1; i < ws.nx; i++) b.box(0.06, h - fr * 2, fc * 0.8, a + op.w * i / ws.nx, s + fr, zf, { faces: F.PX | F.NX | F.PZ });
  for (let j = 1; j < ws.ny; j++) b.box(op.w - fr * 2, 0.05, fc * 0.7, u, s + h * j / ws.ny - 0.025, zf, { faces: F.PY | F.NY | F.PZ });
  const roll = r.next();
  if (roll < ws.boarded) { b.s({ c: 0x8a7150, kind: K.BOARD }); for (let k = 0; k < 4; k++) if (k !== 2 || roll < ws.boarded * 0.5) b.box(op.w * r.range(1.02, 1.2), 0.24, 0.05, u + r.range(-0.05, 0.05), s + 0.05 + k * h / 4, zo + 0.02, { rz: r.range(-0.1, 0.1) }); return; }
  b.s({ c: 0xffffff, kind: K.GLASS, rough: 0.2 });
  for (let i = 0; i < ws.nx; i++) for (let j = 0; j < ws.ny; j++) {
    const x0 = a + op.w * i / ws.nx, x1 = a + op.w * (i + 1) / ws.nx, y = s + h * j / ws.ny, y1 = s + h * (j + 1) / ws.ny;
    if (roll < ws.boarded + ws.broken && r.next() < 0.72) { if (r.next() < 0.5) { const m = r.range(0.25, 0.7); b.quad(x0, y, zf, x1, y, zf, x1, y + (y1 - y) * m * r.range(0.1, 0.7), zf, x0, y + (y1 - y) * m, zf); } continue; }
    b.quad(x0, y, zf, x1, y, zf, x1, y1, zf, x0, y1, zf);
  }
  if (ws.shutters && r.next() < ws.shutters) { b.s({ slot: S.ACC, kind: K.PLANK, rough: 0.8 }); for (const sd of [-1, 1]) if (r.next() < 0.88) b.box(op.w * 0.5, h + 0.04, 0.06, u + sd * (op.w * 0.76 + 0.03), s - 0.02, zo + 0.05, { rz: r.next() < 0.14 ? sd * 0.14 : 0, faces: 31 }); }
}
export function facade(b: BB, c: FacadeCfg): void {
  for (let side = 0; side < 4; side++) {
    const L = side < 2 ? c.w : c.d, half = (side < 2 ? c.d : c.w) / 2, ws = windowsAlong(L), n = ws.length, step = L / n; b.push(0, 0, 0, SIDE_RY[side]);
    for (let f = 0; f < c.floors; f++) for (let i = 0; i < n; i++) {
      const u = ws[i], y0 = f * FLOOR_H, isDoor = side === 0 && f === 0 && i === doorIndex(c.w); let op = c.op?.(side, f, i, n); if (op === undefined) op = isDoor ? stdDoor() : stdWin();
      const x = side < 2 ? 0 : T, u0 = i === 0 ? -L / 2 + x : u - step / 2, u1 = i === n - 1 ? L / 2 - x : u + step / 2;
      b.chunk(u, y0 + FLOOR_H / 2, half - T / 2); b.s(f === 0 && c.ground ? c.ground : c.wall); bayWall(b, u0, u1, y0, y0 + FLOOR_H, half, op, u, i === 0 && side < 2, i === n - 1 && side < 2);
      if (op && (op.kind === 'win' || op.kind === 'rib' || op.kind === 'shop')) windowUnit(b, u, y0, op, half, op.kind === 'rib' ? { ...c.win, nx: 3, ny: 1 } : op.kind === 'shop' ? { ...c.win, nx: 2, ny: 1, sill: false, trim: false, shutters: 0, frame: 0.1 } : c.win);
      if (op && op.kind === 'door') { b.s({ slot: S.TRIM, kind: K.CONC }); b.box(0.12, op.t - op.s, 0.36, u - op.w / 2 + 0.02, y0 + op.s, half - 0.14); b.box(0.12, op.t - op.s, 0.36, u + op.w / 2 - 0.02, y0 + op.s, half - 0.14); b.box(op.w + 0.3, 0.14, 0.38, u, y0 + op.t, half - 0.13); b.s({ slot: S.ACC, kind: K.PLANK, rough: 0.7 }).push(u - op.w / 2 + 0.08, y0 + op.s, half - 0.2, 1.25).box(op.w - 0.14, op.t - op.s - 0.05, 0.06, (op.w - 0.14) / 2, 0, 0).pop(); }
      c.deco?.(b, side, f, i, u, step, half, op); b.auto();
    }
    b.pop();
  }
}
/** Döşeme: hücrelere bölünmüş kutular; hole = [x0,x1,z0,z1]. */
export function slab(b: BB, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, cell = 3.4, hole?: [number, number, number, number]): void {
  const cuts = (a: number, e: number, h0?: number, h1?: number) => { const p = [a]; const seg = (s: number, t: number) => { const n = Math.max(1, Math.round((t - s) / cell)); for (let i = 1; i <= n; i++) p.push(s + (t - s) * i / n); }; if (h0 === undefined) seg(a, e); else { if (h0 > a + 0.01) seg(a, h0); seg(Math.max(a, h0), h1!); if (h1! < e - 0.01) seg(h1!, e); } return p; };
  const X = cuts(x0, x1, hole?.[0], hole?.[1]), Z = cuts(z0, z1, hole?.[2], hole?.[3]);
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) { const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2; if (hole && cx > hole[0] && cx < hole[1] && cz > hole[2] && cz < hole[3]) continue; b.box(X[i + 1] - X[i], y1 - y0, Z[j + 1] - Z[j], cx, y0, cz); }
}
export function foundation(b: BB, w: number, d: number, floorStyle: Style): void {
  b.chunk(0, -0.5, 0, 0.1).s({ slot: S.WALL2, kind: K.CONC }); const o = 0.07; b.box(w + o * 2, 1.35, d + o * 2, 0, -1.0 - 0.1, 0, { faces: F.SIDES }); // subasman: 1.1 m aşağı
  b.quad(-w / 2 - o, 0.25, d / 2 + o, w / 2 + o, 0.25, d / 2 + o, w / 2 + o, 0.25, d / 2, -w / 2 - o, 0.25, d / 2); b.quad(w / 2 + o, 0.25, -d / 2 - o, -w / 2 - o, 0.25, -d / 2 - o, -w / 2 - o, 0.25, -d / 2, w / 2 + o, 0.25, -d / 2);
  b.quad(w / 2 + o, 0.25, d / 2 + o, w / 2 + o, 0.25, -d / 2 - o, w / 2, 0.25, -d / 2 - o, w / 2, 0.25, d / 2 + o); b.quad(-w / 2 - o, 0.25, -d / 2 - o, -w / 2 - o, 0.25, d / 2 + o, -w / 2, 0.25, d / 2 + o, -w / 2, 0.25, -d / 2 - o);
  b.s(floorStyle).box(w - 0.3, 0.3, d - 0.3, 0, -0.2, 0, { faces: F.PY }); b.auto();
}
/** İç bölme; eksen hizalı, ortada kapı boşluğu (gap: başlangıçtan uzaklık). */
export function part(b: BB, x0: number, z0: number, x1: number, z1: number, y0: number, h: number, gaps: number[] = [], th = 0.14): void {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0; let p = 0; b.s({ c: 0x9d978a, kind: K.PLASTER });
  const seg = (a: number, e: number, y: number, hh: number) => { if (e - a < 0.05) return; const m = (a + e) / 2; alongX ? b.box(e - a, hh, th, x0 + m, y, z0) : b.box(th, hh, e - a, x0, y, z0 + m); };
  for (const g of gaps) { seg(p, g, y0, h); seg(g, g + 1.0, y0 + 2.1, h - 2.1); p = g + 1.0; } seg(p, L, y0, h);
}
export function stairs(b: BB, x: number, z: number, y0: number, rise: number, run: number, w: number, ry: number, style: Style, steps = 11): void {
  b.push(x, y0, z, ry).s(style); for (let i = 0; i < steps; i++) { const h = rise * (i + 1) / steps; b.box(run / steps + 0.01, Math.min(h, 0.42), w, run * (i + 0.5) / steps, h - Math.min(h, 0.42), 0); } b.pop();
}
// ---------------------------------------------------------------- mobilya
export const furn = {
  table(b: BB, x: number, y: number, z: number, ry = 0, w = 1.3, d = 0.8, c = 0x7d6243) { b.push(x, y, z, ry).s({ c, kind: K.PLAIN }).box(w, 0.07, d, 0, 0.72, 0); for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.box(0.08, 0.72, 0.08, a * (w / 2 - 0.08), 0, e * (d / 2 - 0.08), { faces: F.SIDES }); b.pop(); },
  chair(b: BB, x: number, y: number, z: number, ry = 0, c = 0x5e4a33) { b.push(x, y, z, ry).s({ c, kind: K.PLAIN }).box(0.44, 0.45, 0.44, 0, 0, 0, { faces: 55, taper: [1, 1] }).box(0.08, 0.5, 0.44, -0.2, 0.45, 0).pop(); },
  bed(b: BB, x: number, y: number, z: number, ry = 0, c = 0x77808a) { b.push(x, y, z, ry).s({ c: 0x5b4632, kind: K.PLAIN }).box(2.0, 0.34, 1.1, 0, 0, 0, { faces: 55 }).box(0.08, 0.85, 1.14, -1.0, 0, 0).s({ c: 0xb8b2a2, kind: K.PLAIN }).box(1.9, 0.16, 1.02, 0.02, 0.34, 0).s({ c, kind: K.PLAIN }).box(1.25, 0.07, 1.08, 0.36, 0.48, 0).s({ c: 0xd6d1c3 }).box(0.36, 0.12, 0.7, -0.72, 0.5, 0).pop(); },
  shelf(b: BB, x: number, y: number, z: number, ry = 0, w = 1.6, h = 1.7, c = 0x6b5236) { const r = b.rng; b.push(x, y, z, ry).s({ c, kind: K.PLAIN }).box(w, h, 0.05, 0, 0, -0.2).box(0.05, h, 0.4, -w / 2, 0, 0).box(0.05, h, 0.4, w / 2, 0, 0); for (let k = 0; k < 4; k++) { const yy = 0.1 + k * (h - 0.15) / 3; b.s({ c, kind: K.PLAIN }).box(w, 0.05, 0.4, 0, yy, 0); if (k < 3) for (let i = 0; i < 3; i++) if (r.next() < 0.75) b.s({ c: r.pick([0x8c5a3a, 0x5d6f63, 0x9a8a5a, 0x52606e, 0xa49a86]) }).box(r.range(0.2, 0.42), r.range(0.16, 0.36), 0.28, -w / 3 + i * w / 3, yy + 0.05, 0.02, { faces: 55 }); } b.pop(); },
  cabinet(b: BB, x: number, y: number, z: number, ry = 0, w = 1.2, h = 1.9, c = 0x6a4d33) { b.push(x, y, z, ry).s({ c, kind: K.PLAIN }).box(w, h, 0.55, 0, 0, 0).s({ c: 0x3c2c1d }).box(0.03, h - 0.1, 0.02, 0, 0.05, 0.28).pop(); },
  sofa(b: BB, x: number, y: number, z: number, ry = 0, c = 0x6e4c42) { b.push(x, y, z, ry).s({ c, kind: K.PLAIN }).box(1.9, 0.42, 0.85, 0, 0, 0).box(1.9, 0.45, 0.22, 0, 0.42, -0.32).box(0.2, 0.25, 0.85, -0.85, 0.42, 0).box(0.2, 0.25, 0.85, 0.85, 0.42, 0).pop(); },
  rug(b: BB, x: number, y: number, z: number, w: number, d: number, c: number, ry = 0) { b.push(x, y, z, ry).s({ c, kind: K.PLAIN }).box(w, 0.025, d, 0, 0, 0, { faces: 4 }).s({ c: 0xb09a72 }).box(w * 0.7, 0.03, d * 0.6, 0, 0.004, 0, { faces: 4 }).pop(); },
  desk(b: BB, x: number, y: number, z: number, ry = 0) { furn.table(b, x, y, z, ry, 1.5, 0.75, 0x9b8a6c); b.push(x, y, z, ry).s({ c: 0x23262a, kind: K.PLAIN }).box(0.5, 0.36, 0.06, 0.1, 0.84, -0.12, { faces: 63 }).s({ c: 0xc4c0b2 }).box(0.3, 0.03, 0.22, -0.45, 0.79, 0.1).pop(); furn.chair(b, x + Math.sin(ry) * 0.75, y, z + Math.cos(ry) * 0.75, ry - Math.PI / 2, 0x33373c); },
  crate(b: BB, x: number, y: number, z: number, s = 0.8, ry = 0) { b.push(x, y, z, ry).s({ c: 0x86683f, kind: K.PLAIN }).box(s, s, s, 0, 0, 0, { faces: 55 }).s({ c: 0x5d4629, kind: K.PLAIN }).box(s + 0.04, 0.1, s + 0.04, 0, s * 0.1, 0, { faces: F.SIDES }).box(s + 0.04, 0.1, s + 0.04, 0, s * 0.8, 0, { faces: F.SIDES }).pop(); },
  stove(b: BB, x: number, y: number, z: number, ry = 0) { b.push(x, y, z, ry).s({ c: 0xb9b5a8, kind: K.PLAIN }).box(1.7, 0.88, 0.6, 0, 0, 0).s({ c: 0x3a3c3e }).box(1.74, 0.05, 0.64, 0, 0.88, 0).s({ c: 0x20201f }).box(0.5, 0.03, 0.4, 0.45, 0.93, 0).pop(); },
};
// ---------------------------------------------------------------- hasar eşyaları
/** Dökülmüş moloz kümesi; smin: görünme eşiği (0 = hep). */
export function debris(b: BB, x: number, z: number, y: number, rad: number, n: number, cols: Style[], smin = 0, max = 0.6): void {
  const r = b.rng; for (let i = 0; i < n; i++) { const a = r.range(0, 6.28), q = Math.sqrt(r.next()) * rad, s = max * r.range(0.3, 1) * (1 - 0.45 * q / rad), st = r.pick(cols); b.s({ rough: 0.95, ...st }).box(s * r.range(0.8, 1.7), s * r.range(0.35, 0.7), s * r.range(0.7, 1.2), x + Math.cos(a) * q, y - s * 0.12 + (1 - q / rad) * rad * 0.16 * r.next(), z + Math.sin(a) * q, { rx: r.range(-0.4, 0.4), ry: r.range(0, 3), rz: r.range(-0.4, 0.4), jitter: s * 0.1, smin, faces: 63 }); }
}
/** Kırılma yüzeyinden çıkan donatı demirleri. dir: (dx,dz) duvar boyunca boşluğa doğru. */
export function rebar(b: BB, x: number, y: number, z: number, dx: number, dy: number, dz: number, n: number, spread: number, smin: number, len = 1.1): void {
  const r = b.rng; b.s({ c: RUST, kind: K.ROD, rough: 0.8 }); for (let i = 0; i < n; i++) { const oy = r.range(-spread, spread), ox = Math.abs(dy) > 0.5 ? r.range(-spread, spread) : 0, L = len * r.range(0.55, 1.2), m = L * 0.55, bx = r.range(-0.25, 0.25), by = r.range(-0.45, 0.12); const X = x + ox * Math.abs(dz ? 1 : 1) * (dx ? 0 : 1), Y = y + (Math.abs(dy) > 0.5 ? 0 : oy), Z = z + (dx ? ox : 0); b.rod(X, Y, Z, X + dx * m, Y + dy * m, Z + dz * m, 0.028, { smin, faces: F.SIDES }); b.rod(X + dx * m, Y + dy * m, Z + dz * m, X + dx * L + bx, Y + dy * L + by, Z + dz * L + bx, 0.026, { smin, faces: F.SIDES }); }
}
