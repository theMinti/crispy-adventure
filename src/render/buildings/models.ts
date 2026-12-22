// 8 bina türünün sağlam modeli + yıkıntısı. Her tür için 2 geometri varyantı (v=0/1); renkler paletten gelir.
import * as THREE from 'three';
import { FLOOR_H, FOOTPRINT, doorIndex, windowsAlong } from '../../core/layout';
import type { BuildingType } from '../../core/types';
import { BB, F, K, S, type Style } from './builder';
import { CONC, DARKWOOD, IRON, RUST, SIDE_RY, STEEL, T, WHITE, WOOD, debris, facade, foundation, furn, part, rebar, slab, stairs, stdWin, type FacadeCfg, type Op } from './parts';

/** Hasar "ısırığı": damage > t0 iken r'ye doğru büyüyen oyuk (yerel koordinat). */
export interface Site { x: number; y: number; z: number; r: number; t: number }
/** Moloz tümseği yükseklik ızgarası (yerel, (nx+1)*(nz+1)). */
export interface Mound { nx: number; nz: number; w: number; d: number; h: number[] }
export interface Model { mound: Mound; geo: THREE.BufferGeometry; inner: THREE.BufferGeometry; ruin: THREE.BufferGeometry; sites: Site[]; roofY: number; top: number; flag: [number, number, number]; floors: number; hw: number; hd: number }

const H = FLOOR_H, WF: Style = { c: 0x7d6245, kind: K.WOODF, rough: 0.75 }, TF: Style = { c: 0x9a9384, kind: K.TILEF, rough: 0.6 }, CF: Style = { c: 0x85827a, kind: K.CONC };
const WALLP: Style = { slot: S.WALL, kind: K.PLASTER }, RAF: Style = { c: 0x5f472f, kind: K.RAFTER };

function chimney(b: BB, x: number, z: number, y0: number, y1: number): void { b.chunk(x, (y0 + y1) / 2, z); b.s({ c: 0x8a4a35, kind: K.BRICK }).box(0.62, y1 - y0, 0.62, x, y0, z); b.s({ c: CONC, kind: K.CONC }).box(0.8, 0.12, 0.8, x, y1, z).s({ c: 0x1c1a18 }).box(0.36, 0.2, 0.36, x, y1 + 0.1, z); b.auto(); }
function dish(b: BB, x: number, y: number, z: number, ry: number, r = 0.42): void { b.push(x, y, z, ry).chunk(0, 0.2, 0).s({ c: IRON, kind: K.METAL }).rod(0, 0, 0, 0, 0.5, 0, 0.03).s({ c: 0xc9c7bd, kind: K.METAL, rough: 0.5 }).push(0, 0.6, 0.12, 0, 1.05).cyl(0.06, r, 0.16, 10, 0, 0, 0).pop().s({ c: IRON, kind: K.METAL }).rod(0, 0.5, 0.1, 0, 0.75, 0.6, 0.02).auto().pop(); }
function acUnit(b: BB, x: number, y: number, z: number): void { b.s({ c: 0xbdbbb0, kind: K.PLAIN, rough: 0.6 }).box(0.8, 0.55, 0.32, x, y, z + 0.2, { faces: 63 }).s({ c: 0x2c2e2f }).box(0.42, 0.42, 0.02, x - 0.12, y + 0.06, z + 0.365, { faces: 17 }).s({ c: 0x4a3a2c }).box(0.05, 0.5, 0.05, x + 0.3, y - 0.5, z + 0.05, { faces: 19 }); }
function antenna(b: BB, x: number, y: number, z: number, h: number): void { b.chunk(x, y, z).s({ c: 0x6d6f70, kind: K.METAL }).rod(x, y, z, x, y + h, z, 0.035); for (let i = 0; i < 4; i++) b.rod(x - 0.5 + i * 0.05, y + h - 0.15 - i * 0.28, z, x + 0.5 - i * 0.05, y + h - 0.15 - i * 0.28, z, 0.02); b.auto(); }
function railing(b: BB, x0: number, z0: number, x1: number, z1: number, y: number, h = 0.95, st: Style = { c: 0x4a4d4e, kind: K.METAL }): void { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.1)); b.s(st); b.rod(x0, y + h, z0, x1, y + h, z1, 0.035); b.rod(x0, y + h * 0.5, z0, x1, y + h * 0.5, z1, 0.025); for (let i = 0; i <= n; i++) { const k = i / n; b.rod(x0 + (x1 - x0) * k, y, z0 + (z1 - z0) * k, x0 + (x1 - x0) * k, y + h, z0 + (z1 - z0) * k, 0.03); } }

/** Düz çatı: döşeme + donatı ağı + parapet. */
function flatRoof(b: BB, w: number, d: number, floors: number, ph: number, par: Style, coping = true, top: Style = { c: 0x6f6c66, kind: K.CONC }): void {
  const y = floors * H; b.s(top); slab(b, -w / 2 + 0.05, w / 2 - 0.05, -d / 2 + 0.05, d / 2 - 0.05, y - 0.13, y + 0.15, 3.4);
  b.sect(1).s({ c: RUST, kind: K.REBAR }); const sp = 0.85, L = 4; for (let z = -d / 2 + 0.7; z < d / 2 - 0.5; z += sp) for (let x = -w / 2 + 0.3; x < w / 2 - 0.4; x += L) b.box(Math.min(L, w / 2 - 0.3 - x), 0.05, 0.05, x + Math.min(L, w / 2 - 0.3 - x) / 2, y + 0.02, z, { faces: 60 });
  for (let x = -w / 2 + 0.7; x < w / 2 - 0.5; x += sp) for (let z = -d / 2 + 0.3; z < d / 2 - 0.4; z += L) { const l = Math.min(L, d / 2 - 0.3 - z); b.box(0.05, 0.05, l, x, y - 0.03, z + l / 2, { faces: 15 }); }
  b.sect(0); const t = 0.22; for (let s = 0; s < 4; s++) { const L2 = s < 2 ? w : d - t * 2, hf = (s < 2 ? d : w) / 2, n = Math.max(2, Math.round(L2 / 3)); b.push(0, 0, 0, SIDE_RY[s]); for (let i = 0; i < n; i++) { const u = -L2 / 2 + (i + 0.5) * L2 / n; b.chunk(u, y + ph / 2, hf); b.s(par).box(L2 / n, ph, t, u, y, hf - t / 2, { faces: F.PZ | F.NZ | F.PY | (i === 0 ? 2 : 0) | (i === n - 1 ? 1 : 0) }); if (coping) b.s({ slot: S.TRIM, kind: K.CONC }).box(L2 / n + (i === 0 || i === n - 1 ? 0.06 : 0), 0.09, t + 0.14, u, y + ph, hf - t / 2); } b.pop(); }
  b.auto();
}
/** Mahya X boyunca beşik çatı; prof: [z,y] noktaları saçaktan mahyaya (yarım kesit). */
function gableRoof(b: BB, w: number, prof: [number, number][], over: number, skin: Style, wall: Style, eave: number, nu: number, raft = 6): void {
  const X = w / 2 + over, th = skin.kind === K.TILE ? 0.13 : 0.08;
  for (const s of [1, -1]) for (let i = 0; i < prof.length - 1; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1], nv = Math.max(1, Math.round(Math.hypot(z1 - z0, y1 - y0) / 1.25)); b.s(skin);
    s > 0 ? b.slope([-X, y0, z0], [X, y0, z0], [X, y1, z1], [-X, y1, z1], nu, nv, th) : b.slope([X, y0, -z0], [-X, y0, -z0], [-X, y1, -z1], [X, y1, -z1], nu, nv, th);
    b.sect(1); for (let k = 0; k <= raft; k++) { const x = -w / 2 + 0.15 + (w - 0.3) * k / raft; b.s(RAF).rod(x, y0 - th - 0.09, s * z0, x, y1 - th - 0.09, s * z1, 0.075, { faces: 63 }); } b.sect(0);
  }
  const [, ry] = prof[prof.length - 1]; b.s(RAF).box(w, 0.2, 0.14, 0, ry - th - 0.32, 0); for (let i = 0; i < Math.round(w / 1.4); i++) { const n = Math.round(w / 1.4), l = (w + over * 2) / n; b.s({ ...skin, kind: K.CONC }).box(l - 0.03, 0.14, 0.34, -w / 2 - over + (i + 0.5) * l, ry - 0.05, 0, { faces: 63 }); }
  // kalkan duvarları
  const hy = (z: number) => { z = Math.abs(z); for (let i = 0; i < prof.length - 1; i++) if (z <= prof[i][0] && z >= prof[i + 1][0]) { const k = (prof[i][0] - z) / (prof[i][0] - prof[i + 1][0]); return prof[i][1] + (prof[i + 1][1] - prof[i][1]) * k; } return eave; };
  const zs = [...new Set([...prof.map(p => p[0]), ...prof.map(p => -p[0])].map(z => Math.max(-prof[0][0] + over * 0.9, Math.min(prof[0][0] - over * 0.9, z))))].sort((a, c) => a - c); const Z: number[] = []; for (let i = 0; i < zs.length - 1; i++) { const n = Math.max(1, Math.round((zs[i + 1] - zs[i]) / 1.3)); for (let k = 0; k < n; k++) Z.push(zs[i] + (zs[i + 1] - zs[i]) * k / n); } Z.push(zs[zs.length - 1]);
  for (const s of [1, -1]) for (let i = 0; i < Z.length - 1; i++) { const a = Z[i], c = Z[i + 1], ha = Math.max(eave, hy(a) - th), hc = Math.max(eave, hy(c) - th), xo = s * w / 2, xi = s * (w / 2 - 0.2); b.chunk(xo, (eave + ha) / 2, (a + c) / 2).s(wall); if (s > 0) { b.quad(xo, eave, c, xo, eave, a, xo, ha, a, xo, hc, c); b.quad(xi, eave, a, xi, eave, c, xi, hc, c, xi, ha, a); } else { b.quad(xo, eave, a, xo, eave, c, xo, hc, c, xo, ha, a); b.quad(xi, eave, c, xi, eave, a, xi, ha, a, xi, hc, c); } }
  b.auto();
}
function gutter(b: BB, w: number, zEave: number, y: number, over: number): void { for (const s of [1, -1]) { b.s({ c: 0x6b6a64, kind: K.METAL, rough: 0.5 }).box(w + over * 2, 0.1, 0.12, 0, y - 0.12, s * (zEave + 0.05)); b.rod(s * (w / 2 - 0.12), 0.1, s * (zEave - over + 0.1), s * (w / 2 - 0.12), y - 0.1, s * (zEave - over + 0.1), 0.045); } }
/** Köşe ve cephe ısırıkları + donatı/moloz eşyaları. */
function damageKit(b: BB, w: number, d: number, top: number, roof: Site[], conc: boolean, big: number, cols: Style[]): Site[] {
  const r = b.rng, hw = w / 2, hd = d / 2, flip = r.next() < 0.5 ? 1 : -1, S1: Site[] = []; b.auto();
  const corner = (sx: number, sz: number, y: number, rad: number, t: number) => { S1.push({ x: sx * hw, y, z: sz * hd, r: rad, t }); if (conc) { rebar(b, sx * (hw - rad * 1.05), y - rad * 0.2, sz * (hd - 0.15), sx, -0.1, 0, 5, rad * 0.5, t + 0.12, 1.0 + rad * 0.2); rebar(b, sx * (hw - 0.15), y - rad * 0.2, sz * (hd - rad * 1.05), 0, -0.1, sz, 5, rad * 0.5, t + 0.12, 1.0 + rad * 0.2); rebar(b, sx * (hw - 0.3), y - rad * 1.05, sz * (hd - 0.3), 0, 1, 0, 4, 0.3, t + 0.1, 1.0); } debris(b, sx * (hw + 0.35), sz * (hd + 0.35), 0, 1.3 + rad * 0.35, 14, cols, t + 0.03, 0.55 + rad * 0.12); };
  corner(flip, 1, top - 0.2, big * 0.95, 0.33); corner(-flip, -1, top - 0.4, big * 0.85, 0.46);
  const wsF = windowsAlong(w), wsD = windowsAlong(d), hole = (side: number, u: number, y: number, rad: number, t: number) => { const c = Math.cos(SIDE_RY[side]), s = Math.sin(SIDE_RY[side]), zz = (side < 2 ? hd : hw) - 0.15; const x = u * c + zz * s, z = -u * s + zz * c; S1.push({ x, y, z, r: rad, t }); debris(b, x + s * 0.7, z + c * 0.7, 0, 1.2, 8, cols, t + 0.05, 0.45); if (conc) rebar(b, x, y - rad * 0.9, z, 0, 1, 0, 4, rad * 0.6, t + 0.15, rad * 0.7); };
  const sp = (a: number[]) => a[r.int(0, a.length - 1)] + (a[1] ? (a[1] - a[0]) / 2 : 0) * (r.next() < 0.5 ? 1 : -1) * 0.8;
  hole(0, sp(wsF), Math.min(top - 1.4, r.range(1.6, top - 1.2)), 0.75, 0.2); hole(3, sp(wsD), Math.min(top - 1.4, r.range(1.4, top - 1)), 0.7, 0.28); hole(2, sp(wsD), Math.min(top - 1.2, r.range(1.8, top - 0.8)), 1.35, 0.56); hole(0, -flip * (hw - 1.6), Math.max(1.5, top * 0.45), big * 0.72, 0.68);
  S1.push(...roof); return S1;
}
const cam = (b: BB, n: number) => b.rng.next() < n;

// ================================================================ türler
function houseA(b: BB, v: number): Site[] {
  const w = 8, d = 7; foundation(b, w, d, WF);
  facade(b, { w, d, floors: 1, wall: WALLP, win: { trim: true, nx: 2, ny: 1, shutters: v ? 0.4 : 0.95, broken: 0.22, boarded: 0.12, lintel: v ? 'wood' : undefined }, deco: (q, side, f, i, u, st, z) => { if (side === 3 && i === 0 && v) acUnit(q, u + 1.25, 1.3, z); } });
  const ov = 0.5, sk: Style = v ? { slot: S.ROOF, kind: K.CORR, rough: 0.5, metal: 0.3 } : { slot: S.ROOF, kind: K.TILE, rough: 0.9 }; const sl = 2.2 / (d / 2);
  gableRoof(b, w, [[d / 2 + ov, H - ov * sl + 0.12], [0, 5.32]], 0.42, sk, v ? { slot: S.ACC, kind: K.PLANK } : WALLP, H, 7); gutter(b, w, d / 2 + ov, H - ov * sl + 0.1, 0.42);
  chimney(b, v ? 2.3 : -2.1, -0.95, 3.2, 5.95);
  // sundurma
  const px = 2; b.s({ c: WOOD, kind: K.RAFTER }).rod(px - 0.95, 0, d / 2 + 1.2, px - 0.95, 2.35, d / 2 + 1.2, 0.07).rod(px + 0.95, 0, d / 2 + 1.2, px + 0.95, 2.35, d / 2 + 1.2, 0.07).box(2.2, 0.12, 0.12, px, 2.32, d / 2 + 1.2);
  b.s({ ...sk }).slope([px - 1.25, 2.42, d / 2 + 1.45], [px + 1.25, 2.42, d / 2 + 1.45], [px + 1.25, 2.85, d / 2], [px - 1.25, 2.85, d / 2], 2, 1, 0.08);
  b.s({ slot: S.WALL2, kind: K.CONC }).box(1.9, 0.16, 1.1, px, -0.04, d / 2 + 0.55).box(1.6, 0.1, 0.4, px, -0.08, d / 2 + 1.3);
  b.s({ c: 0x6b4c30, kind: K.PLAIN }).box(1.5, 0.08, 0.38, -2 + 0.0, 0.42, d / 2 + 0.34).box(0.1, 0.42, 0.34, -2.6, 0, d / 2 + 0.34).box(0.1, 0.42, 0.34, -1.4, 0, d / 2 + 0.34);
  for (let i = 0; i < 9; i++) b.s({ c: 0x6f5334, kind: K.PLAIN }).cyl(0.13, 0.13, 0.75, 6, -w / 2 - 0.42, 0.02 + Math.floor(i / 5) * 0.24, -0.6 + (i % 5) * 0.27 + Math.floor(i / 5) * 0.13, { rz: Math.PI / 2 });
  if (v) dish(b, 3.4, 4.0, 2.0, 0.6);
  b.sect(1);   // iç
  part(b, 0.1, -3.2, 0.1, 3.2, 0.1, 2.88, [3.9]); part(b, -3.7, 0.0, 0.1, 0.0, 0.1, 2.88, [2.5]);
  furn.bed(b, -2.55, 0.1, -0.75); furn.cabinet(b, -0.35, 0.1, -2.1, -Math.PI / 2); furn.table(b, -1.9, 0.1, 1.5, 0.2); furn.chair(b, -2.7, 0.1, 1.5, 0); furn.chair(b, -1.1, 0.1, 1.6, 3.1); furn.stove(b, 0.62, 0.1, -1.6, Math.PI / 2); furn.sofa(b, 2.0, 0.1, -0.1, 0, 0x5d6b58); furn.rug(b, 2.1, 0.11, 1.3, 2.2, 1.4, 0x7a3b30); furn.shelf(b, -0.35, 0.1, 1.9, -Math.PI / 2, 1.3);
  // çökmüş çatı parçaları
  b.show(0.64); for (let i = 0; i < 5; i++) b.s(sk).box(1.3, 0.1, 1.5, b.rng.range(-3, 3), b.rng.range(0.4, 1.5), b.rng.range(-2.4, 2.4), { rx: b.rng.range(-0.9, 0.9), rz: b.rng.range(-0.5, 0.5), ry: b.rng.range(0, 3), kind: v ? K.CORR : K.RUBBLE }); for (let i = 0; i < 5; i++) b.s({ c: DARKWOOD, kind: K.ROD, rough: 1 }).rod(b.rng.range(-3.4, 3), 0.2, b.rng.range(-3, 3), b.rng.range(-3.4, 3), b.rng.range(2, 3.6), b.rng.range(-3, 3), 0.08, { kind: K.PLAIN }); b.show();
  return damageKit(b, w, d, H, [{ x: -1.4, y: 4.6, z: 1.3, r: 2.81, t: 0.6 }, { x: 1.9, y: 4.6, z: -0.9, r: 1.63, t: 0.7 }], false, 1.75, [{ c: 0x8a4a35, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { slot: S.ROOF, kind: K.RUBBLE }]);
}

function houseB(b: BB, v: number): Site[] {
  const w = 9, d = 8, hd = d / 2; foundation(b, w, d, TF);
  facade(b, { w, d, floors: 2, wall: WALLP, ground: v ? { slot: S.WALL2, kind: K.BRICK } : WALLP, win: { trim: true, nx: 2, ny: 1, shutters: v ? 0.55 : 0.9, broken: 0.2, boarded: 0.1 }, deco: (q, side, f, i, u, st, z) => { if (side === 2 && f === 1 && i === 0) acUnit(q, u - 1.3, 3.7, z); } });
  b.s({ slot: S.TRIM, kind: K.CONC }); for (let s = 0; s < 4; s++) { b.push(0, 0, 0, SIDE_RY[s]).chunk(0, 3, (s < 2 ? hd : w / 2)); b.box((s < 2 ? w : d) + 0.12, 0.18, 0.1, 0, 2.92, (s < 2 ? hd : w / 2) + 0.03, { faces: 28 }).pop(); } b.auto();
  b.s(WF); slab(b, -w / 2 + T, w / 2 - T, -hd + T, hd - T, 2.86, 3.1, 3.2, [1.1, 4.0, -1.35, -0.25]); stairs(b, 1.1, -0.8, 0.1, 3.0, 2.9, 1.0, 0, { c: 0x6f5438, kind: K.PLAIN });
  // çatı: v0 kırma, v1 beşik
  const ov = 0.55, ey = 6.0, sk: Style = v ? { slot: S.ROOF, kind: K.CORR, rough: 0.5, metal: 0.3 } : { slot: S.ROOF, kind: K.TILE };
  if (v) { const sl = 2.35 / hd; gableRoof(b, w, [[hd + ov, ey - ov * sl + 0.12], [0, ey + 2.47]], 0.45, sk, { slot: S.ACC, kind: K.PLANK }, ey, 8); }
  else { const X = w / 2 + ov, Z = hd + ov, y0 = ey - 0.18, y1 = ey + 2.3, rx = 1.3; b.s(sk); b.slope([-X, y0, Z], [X, y0, Z], [rx, y1, 0], [-rx, y1, 0], 8, 4, 0.13); b.slope([X, y0, -Z], [-X, y0, -Z], [-rx, y1, 0], [rx, y1, 0], 8, 4, 0.13); b.slope([X, y0, Z], [X, y0, -Z], [rx, y1, 0], [rx, y1, 0], 7, 4, 0.13); b.slope([-X, y0, -Z], [-X, y0, Z], [-rx, y1, 0], [-rx, y1, 0], 7, 4, 0.13);
    b.s({ slot: S.ROOF, kind: K.CONC }); for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let k = 0; k < 4; k++) { const q = (t: number) => [sx * (X + (rx - X) * t), y0 + (y1 - y0) * t + 0.04, sz * Z * (1 - t)] as const; const a = q(k / 4), c = q((k + 0.97) / 4); b.rod(a[0], a[1], a[2], c[0], c[1], c[2], 0.1); } b.box(rx * 2 + 0.2, 0.16, 0.3, 0, y1 - 0.02, 0);
    b.s(RAF); for (let k = 0; k <= 6; k++) { const x = -w / 2 + 0.3 + k * (w - 0.6) / 6, t = Math.min(1, (w / 2 - Math.abs(x)) / (w / 2 - rx)); for (const s of [1, -1]) b.rod(x, y0 - 0.1, s * Z * 0.95, x * (1 - t) + Math.sign(x) * rx * t * (Math.abs(x) > rx ? 1 : Math.abs(x) / rx), y0 - 0.25 + (y1 - y0) * Math.min(1, t + 0.15), s * Z * (1 - Math.min(1, t + 0.1)), 0.075); } }
  gutter(b, w, hd + ov, ey - 0.12, ov); chimney(b, -2.4, 1.2, 6.2, 8.75); if (!v) chimney(b, 2.6, -1.4, 6.2, 8.3);
  // balkon + giriş
  b.chunk(0, 3.4, hd + 0.6).s({ slot: S.TRIM, kind: K.CONC }).box(2.7, 0.18, 1.25, 0, 2.92, hd + 0.62); railing(b, -1.3, hd + 1.2, 1.3, hd + 1.2, 3.1, 0.95); railing(b, -1.3, hd + 0.05, -1.3, hd + 1.2, 3.1, 0.95); railing(b, 1.3, hd + 0.05, 1.3, hd + 1.2, 3.1, 0.95); b.auto();
  for (const s of [-1, 1]) b.s({ slot: S.TRIM, kind: K.CONC }).box(0.22, 2.95, 0.22, s * 1.2, 0, hd + 1.1); b.s({ slot: S.WALL2, kind: K.CONC }).box(2.8, 0.16, 1.4, 0, -0.05, hd + 0.7).box(2.2, 0.1, 0.4, 0, -0.1, hd + 1.55);
  if (v) dish(b, 3.6, 6.9, 2.4, 0.3);
  b.sect(1);   // iç: her kat
  for (let f = 0; f < 2; f++) { const y = f * H + 0.1; part(b, -1.45, -3.7, -1.45, 3.7, y, f ? 2.8 : 2.76, [4.6]); part(b, -4.2, 0.4, -1.45, 0.4, y, 2.76, [1.4]); if (f) part(b, 1.0, 0.45, 4.2, 0.45, y, 2.8, [0.2]); else part(b, 1.05, -1.4, 4.2, -1.4, y, 2.76, [2.0]);
    if (f) { furn.bed(b, -3.0, y, -0.4, 0, 0x6d5a72); furn.cabinet(b, -1.9, y, -2.0, -Math.PI / 2); furn.bed(b, -3.0, y, 1.05, 0, 0x8a7a50); furn.rug(b, 2.4, y, 2.0, 2.2, 1.6, 0x44546a); furn.sofa(b, 2.4, y, 1.0, 0, 0x7b6a4c); furn.shelf(b, -1.1, y, 1.8, Math.PI / 2, 1.4); railing(b, 1.1, -0.2, 3.6, -0.2, y, 0.9); }
    else { furn.stove(b, -3.2, y, 0.05, Math.PI); furn.table(b, -2.9, y, -1.8, 0.1, 1.5, 0.9); furn.chair(b, -2.9, y, -2.6, -1.5); furn.chair(b, -3.0, y, -1.0, 1.6); furn.sofa(b, -2.9, y, 0.95, 0, 0x7a4038); furn.table(b, 1.8, y, 1.8, 0, 1.6, 0.9); furn.shelf(b, 2.5, y, -1.7, Math.PI, 1.6); furn.rug(b, 0.4, y, 1.8, 1.4, 2.2, 0x80563a); } }
  b.show(0.64); for (let i = 0; i < 6; i++) b.s(sk).box(1.3, 0.1, 1.5, b.rng.range(-3.6, 3.6), b.rng.range(3.4, 4.6), b.rng.range(-2.8, 2.8), { rx: b.rng.range(-0.9, 0.9), rz: b.rng.range(-0.5, 0.5), ry: b.rng.range(0, 3), kind: v ? K.CORR : K.RUBBLE }); for (let i = 0; i < 6; i++) b.s({ c: DARKWOOD, kind: K.PLAIN }).rod(b.rng.range(-4, 4), 3.2, b.rng.range(-3.4, 3.4), b.rng.range(-4, 4), b.rng.range(5, 6.8), b.rng.range(-3.4, 3.4), 0.08); b.show();
  return damageKit(b, w, d, 6, [{ x: -1.6, y: 7.4, z: 1.4, r: 3.17, t: 0.6 }, { x: 2.0, y: 7.2, z: -1.2, r: 1.85, t: 0.7 }], false, 2.1, [{ c: 0x8a4a35, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { slot: S.ROOF, kind: K.RUBBLE }]);
}

function barn(b: BB, v: number): Site[] {
  const w = 12, d = 9, hd = d / 2, dx = windowsAlong(w)[doorIndex(w)], PL: Style = { slot: S.WALL, kind: K.PLANK, rough: 0.9 }; foundation(b, w, d, { c: 0x6e5b41, kind: K.PLASTER });
  facade(b, { w, d, floors: 1, wall: PL, win: { nx: 2, ny: 1, sill: false, shutters: 0.75, broken: 0.5, boarded: 0.3, frame: 0.1, frameSlot: S.TRIM }, op: (s, f, i, n) => s === 0 && i === doorIndex(w) ? { w: 2.96, s: 0.1, t: 2.75, kind: 'gate' } : undefined });
  // dikmeler, kuşaklar
  b.s({ slot: S.TRIM, kind: K.RAFTER }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.3, H, 0.3, sx * (w / 2 - 0.08), 0, sz * (hd - 0.08)); for (let s = 0; s < 4; s++) { const L = s < 2 ? w : d, hf = (s < 2 ? hd : w / 2); b.push(0, 0, 0, SIDE_RY[s]); if (s) b.box(L, 0.16, 0.08, 0, 0.72, hf + 0.03, { faces: 28 }); b.box(L, 0.18, 0.1, 0, 2.78, hf + 0.03, { faces: 28 }); b.pop(); }
  // sürgülü kapı: yarı açık, ray üstünde
  b.s({ c: IRON, kind: K.METAL }).box(4.6, 0.1, 0.1, dx - 0.5, 2.82, hd + 0.16); b.chunk(dx - 0.9, 1.4, hd + 0.2).s({ slot: S.ACC, kind: K.PLANK }).box(1.45, 2.7, 0.09, dx - 0.95, 0.08, hd + 0.16); b.s({ slot: S.TRIM, kind: K.RAFTER }).box(1.45, 0.16, 0.05, dx - 0.95, 0.2, hd + 0.22).box(1.45, 0.16, 0.05, dx - 0.95, 2.5, hd + 0.22).box(0.14, 2.75, 0.045, dx - 0.95, 0.08, hd + 0.22, { rz: 0.5 }); b.auto();
  const ov = 0.55, sk: Style = v ? { slot: S.ROOF, kind: K.CORR, metal: 0.3, rough: 0.5 } : { slot: S.ROOF, kind: K.CORR, metal: 0.25, rough: 0.55 };
  if (v) { const sl = 3.1 / hd; gableRoof(b, w, [[hd + ov, H - ov * sl + 0.12], [0, H + 3.25]], 0.55, sk, { slot: S.WALL, kind: K.PLANK }, H, 9, 7); }
  else gableRoof(b, w, [[hd + 0.45, H - 0.42], [3.05, 5.3], [0, 6.35]], 0.55, sk, { slot: S.WALL, kind: K.PLANK }, H, 9, 7);
  // saman ambarı kapağı ve vinç kolu (kalkan duvarında)
  for (const s of [1, -1]) { b.chunk(s * w / 2, 4.2, 0).s({ slot: S.TRIM, kind: K.RAFTER }).box(0.1, 1.5, 1.5, s * (w / 2 + 0.03), 3.5, 0).s({ slot: S.ACC, kind: K.PLANK }).box(0.1, 1.3, 1.3, s * (w / 2 + 0.06), 3.6, 0).s(RAF).box(1.2, 0.18, 0.18, s * (w / 2 + 0.5), 5.45 + (v ? 0 : -0.1), 0); b.auto(); }
  if (!v) { b.s({ c: 0x77736a, kind: K.METAL }).cyl(0.4, 0.4, 0.5, 8, 2, 6.2, 0).cyl(0.55, 0.05, 0.35, 8, 2, 6.7, 0); }
  b.sect(1);   // iç: direkler, bölmeler, balyalar
  for (const x of [-3, 0.0, 3.6]) for (const z of [-1.9, 1.9]) { b.s(RAF).box(0.22, 3.3, 0.22, x, 0.1, z); b.rod(x, 2.5, z, x + 0.8, 3.2, z, 0.06); } for (const z of [-1.9, 1.9]) b.box(w - 0.6, 0.2, 0.2, 0, 3.3, z);
  for (const x of [-4.2, -1.8]) { b.s({ c: 0x6e5535, kind: K.PLANK }).box(0.08, 1.2, 2.0, x, 0.1, -3.0); } b.s({ c: 0x6e5535, kind: K.PLANK }).box(4.6, 0.5, 0.08, -3.4, 0.6, -1.9);
  for (let i = 0; i < 11; i++) { const q = i % 4, l = Math.floor(i / 4); b.s({ c: b.rng.pick([0xb8944a, 0xa98842, 0xc2a055]), kind: K.CLOTH - 8 }).box(1.15, 0.55, 0.62, -3.8 + (i % 2) * 1.2, 0.1 + l * 0.56, 0.0 + Math.floor(q / 2) * 0.68 - 0.3, { ry: b.rng.range(-0.06, 0.06) }); }
  furn.crate(b, 4.4, 0.1, -0.4, 0.8, 0.2); furn.crate(b, 4.6, 0.1, 0.7, 0.65, 0.5); furn.table(b, 2.2, 0.1, -2.6, 0, 2.2, 0.8, 0x5d482e); b.s({ c: 0x4f5b46, kind: K.PLAIN }).cyl(0.3, 0.3, 0.9, 9, 4.7, 0.1, -1.6).cyl(0.3, 0.3, 0.9, 9, 4.0, 0.1, -1.7);
  b.s({ c: 0xa88b48 }).box(3, 0.05, 2, -3, 0.1, -3, { faces: 4 });
  b.show(0.64); for (let i = 0; i < 8; i++) b.s({ ...sk }).box(1.4, 0.07, 1.8, b.rng.range(-5, 5), b.rng.range(0.4, 1.9), b.rng.range(-3, 3), { rx: b.rng.range(-0.9, 0.9), rz: b.rng.range(-0.5, 0.5), ry: b.rng.range(0, 3) }); for (let i = 0; i < 8; i++) b.s({ c: DARKWOOD }).rod(b.rng.range(-5, 5), 0.2, b.rng.range(-4, 4), b.rng.range(-5, 5), b.rng.range(2, 3.8), b.rng.range(-4, 4), 0.09); b.show();
  return damageKit(b, w, d, H, [{ x: -2.4, y: 5.4, z: 1.6, r: 3.54, t: 0.58 }, { x: 3.0, y: 5.2, z: -1.4, r: 2.07, t: 0.7 }], false, 1.9, [{ c: 0x5a4329, kind: K.PLAIN }, { slot: S.WALL, kind: K.PLANK }, { slot: S.ROOF, kind: K.CORR }]);
}

function apartment(b: BB, v: number): Site[] {
  const w = 20, d = 11, hd = d / 2, FL = 5, PN: Style = { slot: S.WALL, kind: K.PANEL }; foundation(b, w, d, TF); const balc = v ? [1, 2, 4, 5] : [0, 1, 5, 6];
  const isB = (side: number, f: number, i: number) => f > 0 && ((side === 0 && balc.includes(i)) || (side === 1 && (i === 1 || i === 5)));
  facade(b, { w, d, floors: FL, wall: PN, ground: { slot: S.WALL2, kind: K.PANEL }, win: { nx: 2, ny: 1, broken: 0.24, boarded: 0.09 }, deco: (q, side, f, i, u, st, z, op) => {
    const y = f * H, r = q.rng;
    if (isB(side, f, i)) { // balkon
      const bw = Math.min(2.55, st - 0.12), bd = 1.15; q.s({ c: 0x9a978d, kind: K.CONC }).box(bw, 0.16, bd, u, y - 0.02, z + bd / 2); const pn: Style = { slot: S.ACC, kind: r.next() < 0.75 ? K.PLASTER : K.CORR, rough: 0.8 };
      q.s(pn).box(bw, 0.92, 0.07, u, y + 0.14, z + bd - 0.04); q.s({ c: 0xa8a498, kind: K.CONC }).box(0.09, 0.92, bd, u - bw / 2 + 0.05, y + 0.14, z + bd / 2).box(0.09, 0.92, bd, u + bw / 2 - 0.05, y + 0.14, z + bd / 2).box(bw + 0.06, 0.07, 0.16, u, y + 1.05, z + bd - 0.04);
      q.s({ slot: S.TRIM }).box(0.72, 2.05, 0.05, u + 0.98, y + 0.12, z + 0.02, { faces: 31 }); q.s({ c: 0x22282b, kind: K.GLASS }).quad(u + 0.7, y + 0.5, z + 0.055, u + 1.26, y + 0.5, z + 0.055, u + 1.26, y + 2.05, z + 0.055, u + 0.7, y + 2.05, z + 0.055);
      const k = r.next(); if (k < 0.26) { // camla kapatılmış
        q.s({ c: 0xb5b2a6, kind: K.PLAIN }); for (let j = 0; j <= 3; j++) q.box(0.06, 1.72, 0.06, u - bw / 2 + 0.05 + j * (bw - 0.1) / 3, y + 1.1, z + bd - 0.05); q.box(bw, 0.1, bd, u, y + 2.8, z + bd / 2); q.s({ kind: K.GLASS }); for (let j = 0; j < 3; j++) if (r.next() < 0.8) q.quad(u - bw / 2 + 0.05 + j * (bw - 0.1) / 3, y + 1.12, z + bd - 0.05, u - bw / 2 + 0.05 + (j + 1) * (bw - 0.1) / 3, y + 1.12, z + bd - 0.05, u - bw / 2 + 0.05 + (j + 1) * (bw - 0.1) / 3, y + 2.8, z + bd - 0.05, u - bw / 2 + 0.05 + j * (bw - 0.1) / 3, y + 2.8, z + bd - 0.05); }
      else if (k < 0.68) { // çamaşır
        q.s({ c: 0x3a3a38, kind: K.PLAIN }).box(bw - 0.1, 0.02, 0.02, u, y + 2.05, z + bd + 0.12); q.box(0.03, 0.03, 0.6, u - bw / 2 + 0.1, y + 2.05, z + bd - 0.15).box(0.03, 0.03, 0.6, u + bw / 2 - 0.1, y + 2.05, z + bd - 0.15); let x = u - bw / 2 + 0.2; while (x < u + bw / 2 - 0.5) { const cw = r.range(0.32, 0.62), ch = r.range(0.45, 1.05); q.s({ c: r.pick([0xb9b3a4, 0x6d7f8c, 0x9c5a4c, 0xa8925a, 0x5f6e58, 0xc9c3b4]), kind: K.CLOTH, rough: 1 }).quad(x, y + 2.06 - ch, z + bd + 0.12, x + cw, y + 2.06 - ch, z + bd + 0.12, x + cw, y + 2.06, z + bd + 0.12, x, y + 2.06, z + bd + 0.12); x += cw + r.range(0.05, 0.25); } }
      if (r.next() < 0.3) furn.crate(q, u - 0.6, y + 0.14, z + 0.5, 0.5, 0.3);
    } else if (f > 0 || side === 1) { if (r.next() < 0.3) acUnit(q, u + (r.next() < 0.5 ? -1 : 1) * 0.92, y + 0.35, z); }
    if (f > 1 && r.next() < 0.13) { q.push(u + 0.85, y + 1.9, z + 0.15).s({ c: 0xc9c7bd, kind: K.PLAIN, rough: 0.5 }).push(0, 0, 0.25, 0.5, 1.1).cyl(0.05, 0.36, 0.13, 9, 0, 0, 0).pop().s({ c: IRON }).rod(0, 0, -0.1, 0, 0, 0.25, 0.03).pop(); }
    if (side === 0 && i === 3 && f > 0) q.s({ c: 0x8f8b80, kind: K.CONC }).box(0.18, 3, 0.16, u - st / 2 + 0.1, y, z + 0.06, { faces: 19 }).box(0.18, 3, 0.16, u + st / 2 - 0.1, y, z + 0.06, { faces: 19 });
  } });
  for (let f = 1; f < FL; f++) { b.s({ c: 0x8f8778, kind: K.TILEF }); slab(b, -w / 2 + T, w / 2 - T, -hd + T, hd - T, f * H - 0.12, f * H + 0.1, 3.5, [-1.35, 1.35, -5.0, -1.6]); }
  flatRoof(b, w, d, FL, 0.62, { slot: S.WALL, kind: K.PANEL }); const ry = FL * H + 0.15;
  // giriş saçağı
  b.chunk(0, 1.5, hd + 1).s({ c: 0x9a978d, kind: K.CONC }).box(3.0, 0.2, 1.7, 0, 2.55, hd + 0.85).box(0.22, 2.55, 1.5, -1.35, 0, hd + 0.8).box(3.2, 0.14, 1.8, 0, -0.03, hd + 0.9).s({ slot: S.ACC, kind: K.PLASTER }).box(3.04, 0.28, 0.06, 0, 2.5, hd + 1.72); b.auto();
  // çatı üstü
  b.chunk(0, ry + 1, -2.6).s({ slot: S.WALL, kind: K.PLASTER }).box(4.2, 2.3, 3.2, 0, ry, -2.6).s({ slot: S.TRIM, kind: K.CONC }).box(4.6, 0.16, 3.6, 0, ry + 2.3, -2.6).s({ c: 0x3e4447 }).box(0.9, 1.9, 0.06, 0.9, ry, -0.98); b.auto();
  for (const x of [-7.2, -4, 4.4, 7.4]) { b.s({ c: 0x8d897e, kind: K.CONC }).box(0.8, 0.9, 0.55, x, ry, 1.4).s({ c: 0x4c4b48 }).box(1.0, 0.1, 0.75, x, ry + 0.9, 1.4); }
  b.s({ c: 0x8b8f91, kind: K.METAL, rough: 0.4 }).cyl(0.7, 0.7, 1.5, 10, -5.4, ry + 0.3, -3.0).box(1.3, 0.3, 1.3, -5.4, ry, -3.0); antenna(b, 5.8, ry, -3.2, 3.2); antenna(b, -2.6, ry + 2.4, -2.2, 2.1); dish(b, 3.4, ry, 3.6, 0.5, 0.5); dish(b, 6.6, ry, 3.7, 0.2, 0.42); dish(b, -4.5, ry, 3.8, 0.7, 0.48); dish(b, 2.2, ry + 2.4, -3, 0.9, 0.55);
  b.sect(1);   // iç
  const fc = [0x7b8a82, 0x6e5a4a, 0x7a4038, 0x556474, 0x8a7a50];
  for (let f = 0; f < FL; f++) { const y = f * H + 0.1, h = 2.78; for (const s of [-1, 1]) { part(b, s < 0 ? -9.7 : 1.5, 0.55, s < 0 ? -1.5 : 9.7, 0.55, y, h, [1.1, 5.2]); part(b, s * 1.5, -5.2, s * 1.5, 5.2, y, h, [5.9]); for (const x of [4.28, 7.14]) { part(b, s * x, 0.55, s * x, 5.2, y, h); if (x < 5) part(b, s * x, -5.2, s * x, 0.55, y, h, [4.4]); } }
    stairs(b, 0.65, -4.9, y, 1.5, 2.6, 1.2, -Math.PI / 2, { c: 0x8a877d, kind: K.CONC }, 6); stairs(b, -0.65, -2.2, y + 1.5, 1.5, 2.6, 1.2, Math.PI / 2, { c: 0x8a877d, kind: K.CONC }, 6);
    for (const s of [-1, 1]) { const c = b.rng.pick(fc); furn.bed(b, s * 8.55, y, 2.4, s > 0 ? Math.PI : 0, c); furn.cabinet(b, s * 6.7, y, 2.5, -s * Math.PI / 2, 1.3); furn.sofa(b, s * 5.75, y, -0.0, Math.PI, b.rng.pick(fc)); furn.table(b, s * 3.0, y, 2.6, 0.2 * s, 1.2, 0.8); furn.chair(b, s * 3.0, y, 3.4, 1.5); furn.stove(b, s * 2.6, y, 0.95, 0); furn.table(b, s * 7.6, y, -2.3, 0.3, 1.4, 0.85); furn.shelf(b, s * 4.6, y, -3.6, s * Math.PI / 2, 1.5); furn.rug(b, s * 6.6, y, -2.0, 2.4, 1.6, b.rng.pick(fc)); if (f % 2) furn.bed(b, s * 2.9, y, -2.6, Math.PI / 2, b.rng.pick(fc)); } }
  // çöken çatı döşemesi parçaları
  b.show(0.66); for (const [x, z, a] of [[-5.5, 1.5, 0.35], [5.2, -1.4, -0.42], [-3.4, 2.6, 0.5]] as const) { b.s({ c: 0x8c8a82, kind: K.CONC }).box(2.8, 0.24, 2.6, x, 12.9, z, { rz: a, rx: a * 0.7 }); debris(b, x, z, 12.1, 1.8, 10, [{ c: CONC, kind: K.RUBBLE }], 0.66, 0.6); } b.show();
  return damageKit(b, w, d, 15, [{ x: -5.6, y: 15, z: 1.6, r: 3.66, t: 0.62 }, { x: 5.4, y: 15, z: -1.2, r: 2.0, t: 0.72 }], true, 3.1, [{ c: CONC, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { c: 0x77746c, kind: K.CONC }]);
}

function office(b: BB, v: number): Site[] {
  const w = 14, d = 12, hd = d / 2, hw = w / 2, FL = 4, WL: Style = { slot: S.WALL, kind: K.PLASTER }; foundation(b, w, d, TF);
  const rib = (st: number): Op => ({ w: st - 0.42, s: 1.05, t: 2.42, kind: 'rib' });
  facade(b, { w, d, floors: FL, wall: WL, ground: { slot: S.WALL2, kind: K.CONC }, win: { nx: 3, ny: 1, sill: false, broken: 0.26, boarded: 0.07, deep: 0.2, frame: 0.08 }, op: (s, f, i, n) => { const st = (s < 2 ? w : d) / n; if (s === 0 && f === 0) return i === doorIndex(w) ? { w: 1.9, s: 0.1, t: 2.5, kind: 'door' } : { w: st - 0.5, s: 0.45, t: 2.5, kind: 'shop' }; return rib(st); } });
  // yatay kuşaklar + dikmeler
  for (let s = 0; s < 4; s++) { const L = s < 2 ? w : d, hf = s < 2 ? hd : hw, n = windowsAlong(L).length; b.push(0, 0, 0, SIDE_RY[s]); for (let f = 1; f <= FL; f++) for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * L / n; b.chunk(u, f * H, hf); b.s(WL); if (f < FL) b.box(L / n + (i === 0 || i === n - 1 ? 0.18 : 0), 1.5, 0.18, u + (i === 0 ? -0.09 : i === n - 1 ? 0.09 : 0), f * H - 0.5, hf + 0.09, { faces: 63 & ~32 }); else b.box(L / n + 0.0, 0.5, 0.18, u, f * H - 0.5, hf + 0.09, { faces: 31 }); if (v && f < FL) b.s({ slot: S.ACC, kind: K.PLASTER }).box(L / n, 0.16, 0.05, u, f * H + 0.75, hf + 0.2, { faces: 28 }); } b.auto(); if (!v) for (let i = 1; i < n; i++) { b.s({ slot: S.TRIM, kind: K.CONC }); for (let f = 1; f < FL; f++) b.box(0.26, 1.5, 0.3, -L / 2 + i * L / n, f * H + 1.0, hf + 0.1, { faces: 19 }); } b.pop(); }
  for (let f = 1; f < FL; f++) { b.s({ c: 0x6d7175, kind: K.TILEF }); slab(b, -hw + T, hw - T, -hd + T, hd - T, f * H - 0.12, f * H + 0.1, 3.4, [-1.3, 1.3, -1.7, 1.5]); }
  flatRoof(b, w, d, FL, 0.72, WL); const ry = FL * H + 0.15;
  // giriş
  b.chunk(1.75, 2.7, hd + 1).s({ slot: S.TRIM, kind: K.CONC }).box(4.0, 0.26, 2.0, 1.75, 2.66, hd + 1.0).s({ c: IRON, kind: K.METAL }).rod(0.0, 0, hd + 1.8, 0.0, 2.66, hd + 1.8, 0.07).rod(3.5, 0, hd + 1.8, 3.5, 2.66, hd + 1.8, 0.07).s({ slot: S.WALL2, kind: K.CONC }).box(4.4, 0.16, 2.2, 1.75, -0.05, hd + 1.1).s({ slot: S.ACC, kind: K.PLASTER }).box(3.2, 0.62, 0.12, 1.75, 2.95, hd + 1.7); for (let i = 0; i < 6; i++) b.s({ c: WHITE }).box(0.26, 0.26, 0.05, 0.55 + i * 0.46, 3.12, hd + 1.78, { faces: 31, rz: i % 2 ? 0.785 : 0 }); b.auto();
  // çatı: klima kuleleri, kanal, direk
  b.chunk(-0.2, ry + 1, 0).s(WL).box(3.4, 2.2, 3.6, -0.2, ry, 0).s({ slot: S.TRIM, kind: K.CONC }).box(3.7, 0.14, 3.9, -0.2, ry + 2.2, 0); b.auto();
  for (const [x, z] of [[-4.6, 2.6], [-4.6, -0.2], [4.2, -2.4]]) { b.chunk(x, ry, z).s({ c: 0xa3a59f, kind: K.PLAIN, rough: 0.55 }).box(2.1, 1.25, 1.7, x, ry + 0.2, z).s({ c: 0x2b2d2e }).cyl(0.62, 0.62, 0.1, 12, x, ry + 1.45, z).box(1.8, 0.6, 0.04, x, ry + 0.45, z + 0.86).s({ c: 0x4b4d4d }).box(2.2, 0.2, 1.8, x, ry, z); b.auto(); }
  b.s({ c: 0x9b9d98, kind: K.PLAIN, rough: 0.5 }).box(0.6, 0.55, 5.2, 3.0, ry + 0.25, 1.6).box(2.0, 0.55, 0.6, 2.3, ry + 0.25, -0.7); antenna(b, -0.9, ry + 2.3, -0.8, 3.6); dish(b, 4.8, ry, 3.6, 0.4, 0.7);
  b.sect(1);   // iç
  for (let f = 0; f < FL; f++) { const y = f * H + 0.1, h = 2.78; part(b, -1.45, -1.8, -1.45, 1.6, y, h); part(b, 1.45, -1.8, 1.45, 1.6, y, h, [1.0]); part(b, -1.45, -1.8, 1.45, -1.8, y, h); stairs(b, -0.6, -1.6, y, 1.5, 2.4, 1.1, -Math.PI / 2, CF, 6); stairs(b, 0.6, 0.9, y + 1.5, 1.5, 2.4, 1.1, Math.PI / 2, CF, 6);
    if (f === 0) { b.s({ c: 0x6b5236 }).box(2.8, 1.05, 0.6, 2.6, y, 1.6).s({ c: 0xb3ad9d }).box(3.0, 0.07, 0.75, 2.6, y + 1.05, 1.6); furn.sofa(b, -3.6, y, 2.6, Math.PI / 2, 0x3f4a55); furn.sofa(b, -4.9, y, 0.4, 0, 0x3f4a55); }
    else { part(b, -6.7, 0.0, -1.45, 0.0, y, h, [3.6]); if (f % 2) part(b, 3.3, -5.7, 3.3, -0.4, y, h, [3.4]); for (const [x, z, a] of [[-4.2, 3.0, 0], [-2.2, 3.4, 0], [2.6, 3.6, 0], [4.6, 3.2, 0], [4.6, 0.8, Math.PI], [-4.4, -2.2, Math.PI / 2], [-2.3, -3.2, 0], [1.4, -3.4, 0]] as const) if (b.rng.next() < 0.88) furn.desk(b, x, y, z, a); furn.shelf(b, 2.0, y, -0.4, Math.PI / 2, 1.6, 1.9, 0x70746f); furn.cabinet(b, -1.9, y, -1.0, -Math.PI / 2, 1.4, 1.4, 0x6d7274); if (f % 2) furn.table(b, 5.0, y, -3.1, 0, 2.0, 1.1, 0x5a4937); } }
  b.show(0.66); for (const [x, z, a] of [[-3.2, 1.8, 0.4], [3.4, -2.2, -0.4]] as const) { b.s({ c: 0x8c8a82, kind: K.CONC }).box(2.8, 0.24, 2.6, x, 9.9, z, { rz: a, rx: a * 0.7 }); debris(b, x, z, 9.1, 1.8, 10, [{ c: CONC, kind: K.RUBBLE }], 0.66, 0.6); } b.show();
  return damageKit(b, w, d, 12, [{ x: -3.4, y: 12, z: 2.4, r: 3.54, t: 0.62 }, { x: 3.4, y: 12, z: -2.2, r: 2.07, t: 0.72 }], true, 2.8, [{ c: CONC, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { c: 0x77746c, kind: K.CONC }]);
}

function warehouse(b: BB, v: number): Site[] {
  const w = 20, d = 13, hd = d / 2, hw = w / 2, SH: Style = { slot: S.WALL, kind: K.CORR, metal: 0.3, rough: 0.5 }; foundation(b, w, d, CF);
  facade(b, { w, d, floors: 2, wall: SH, win: { nx: 3, ny: 2, broken: 0.42, boarded: 0.08, frame: 0.08, deep: 0.12 }, op: (s, f, i) => s === 0 && f === 0 && i === doorIndex(w) ? { w: 3.7, s: 0.1, t: 2.82, kind: 'gate' } : undefined });
  // beton etek + çelik dikmeler
  for (let s = 0; s < 4; s++) { const L = s < 2 ? w : d, hf = s < 2 ? hd : hw, ws = windowsAlong(L), st = L / ws.length; b.push(0, 0, 0, SIDE_RY[s]); for (let i = 0; i < ws.length; i++) if (!(s === 0 && i === doorIndex(w))) { b.chunk(ws[i], 0.5, hf); b.s({ slot: S.WALL2, kind: K.CONC }).box(st, 0.9, 0.1, ws[i], 0, hf + 0.05, { faces: 28 + (i === 0 ? 2 : 0) + (i === ws.length - 1 ? 1 : 0) }); } b.auto(); b.s({ slot: S.TRIM, kind: K.CONC }); for (let i = 0; i <= ws.length; i++) for (let f = 0; f < 2; f++) b.box(0.22, 3, 0.2, Math.max(-L / 2 + 0.08, Math.min(L / 2 - 0.08, -L / 2 + i * st)), f * 3, hf + 0.09, { faces: 19 }); b.box(L + 0.3, 0.22, 0.12, 0, 5.8, hf + 0.08); b.pop(); }
  // kepenk kutusu, yarı açık kepenk, çerçeve
  b.chunk(0, 2.6, hd).s({ c: 0x4a4d4e, kind: K.METAL }).box(4.2, 0.45, 0.45, 0, 2.75, hd + 0.22).s({ slot: S.ACC, kind: K.CORR, metal: 0.3, rough: 0.5 }).box(3.7, 0.55, 0.06, 0, 2.25, hd + 0.05).s({ c: 0xb8923a, kind: K.PLAIN }).box(0.22, 2.8, 0.26, -1.95, 0, hd + 0.12).box(0.22, 2.8, 0.26, 1.95, 0, hd + 0.12); for (let i = 0; i < 4; i++) b.s({ c: 0x262626 }).box(0.23, 0.32, 0.27, -1.95, 0.3 + i * 0.68, hd + 0.12, { faces: F.SIDES }).box(0.23, 0.32, 0.27, 1.95, 0.3 + i * 0.68, hd + 0.12, { faces: F.SIDES }); b.auto(); b.s({ c: CONC, kind: K.CONC }).box(4.4, 0.14, 1.6, 0, -0.03, hd + 0.8);
  // dış vinç kirişi
  b.chunk(0, 5.4, hd + 0.8).s({ c: 0xa9822f, kind: K.PLAIN, rough: 0.6 }).box(0.26, 0.34, 3.0, 0, 5.15, hd + 0.9).rod(0, 4.4, hd + 0.1, 0, 5.15, hd + 1.7, 0.08).s({ c: IRON, kind: K.PLAIN }).box(0.5, 0.42, 0.5, 0, 4.72, hd + 1.7).rod(0, 4.72, hd + 1.7, 0, 3.6, hd + 1.7, 0.025).box(0.2, 0.26, 0.2, 0, 3.4, hd + 1.7); b.auto();
  // asma kat (pencere önü yürüme yolu)
  b.s({ c: 0x6f6c64, kind: K.CONC }); slab(b, -hw + T, hw - T, -hd + T, hd - T, 2.92, 3.1, 3.3, [-hw + 2.0, hw - 2.0, -hd + 2.0, hd - 2.0]); const X = hw - 2.05, Z = hd - 2.05, YR: Style = { c: 0xa98a34, kind: K.PLAIN }; railing(b, -X, Z, X, Z, 3.1, 0.95, YR); railing(b, -X, -Z, X, -Z, 3.1, 0.95, YR); railing(b, -X, -Z, -X, Z, 3.1, 0.95, YR); railing(b, X, -Z, X, Z - 1.2, 3.1, 0.95, YR); stairs(b, X - 4.4, Z - 0.55, 0.1, 3.0, 4.2, 0.95, 0, { c: 0x5f625f, kind: K.PLAIN }, 12);
  for (const x of [-X, -X / 3, X / 3, X]) for (const z of [-Z, Z]) b.s({ c: 0x59625f, kind: K.PLAIN }).box(0.24, 5.75, 0.24, x, 0.1, z);
  // iç köprülü vinç
  b.s({ c: 0xa9822f, kind: K.PLAIN, rough: 0.6 }).box(X * 2, 0.3, 0.2, 0, 5.0, -Z).box(X * 2, 0.3, 0.2, 0, 5.0, Z).box(0.4, 0.5, Z * 2 + 0.2, -2.6, 5.25, 0).s({ c: IRON }).box(0.8, 0.5, 0.8, -2.6, 4.7, 0.6).rod(-2.6, 4.7, 0.6, -2.6, 2.4, 0.6, 0.03);
  b.sect(1);   // zemin eşyası
  for (const z of [-2.2, 0.2]) for (const x of [-5.6, -3.4]) furn.shelf(b, x, 0.1, z, 0, 2.1, 2.2, 0x9a5a2c); for (const [x, z, s] of [[1.2, -2.6, 1.1], [2.4, -2.7, 1.0], [1.7, -2.6, 0.9], [4.6, -1.0, 1.1], [5.2, 0.4, 0.8], [3.2, -0.2, 0.9]]) furn.crate(b, x, x === 1.7 ? 1.2 : 0.1, z, s, x); for (let i = 0; i < 5; i++) b.s({ c: b.rng.pick([0x3f5b6b, 0x7c4429, 0x55604f]), kind: K.PLAIN, rough: 0.5 }).cyl(0.32, 0.32, 0.95, 9, -1.0 + (i % 3) * 0.7, 0.1, 2.6 + Math.floor(i / 3) * 0.7);
  b.sect(0); flatRoof(b, w, d, 2, 0.5, SH, true, { c: 0x77766f, kind: K.CONC }); const ry = 6.15;
  for (const x of [-5.5, 0, 5.5]) { b.chunk(x, ry + 0.4, -0.5).s({ c: 0x8a8d8c, kind: K.PLAIN }).box(2.6, 0.35, 5.2, x, ry, -0.5).s({ c: 0x8fa0a4, kind: K.GLASS, rough: 0.2 }).slope([x - 1.25, ry + 0.35, 2.05], [x - 1.25, ry + 0.35, -3.05], [x, ry + 1.05, -3.05], [x, ry + 1.05, 2.05], 4, 1, 0.05).slope([x + 1.25, ry + 0.35, -3.05], [x + 1.25, ry + 0.35, 2.05], [x, ry + 1.05, 2.05], [x, ry + 1.05, -3.05], 4, 1, 0.05).s({ c: 0x6b6e6d, kind: K.PLAIN }); for (let i = 0; i <= 4; i++) { const z = 2.05 - i * 1.275; b.rod(x - 1.27, ry + 0.38, z, x, ry + 1.09, z, 0.04).rod(x + 1.27, ry + 0.38, z, x, ry + 1.09, z, 0.04); } b.auto(); }
  for (const [x, z] of [[-8, 3.6], [-2.6, 4.2], [2.8, 4.2], [8, -3.4]]) b.s({ c: 0x9a9c97, kind: K.METAL }).cyl(0.35, 0.35, 0.55, 9, x, ry, z).cyl(0.55, 0.3, 0.4, 9, x, ry + 0.55, z); if (v) b.chunk(7.2, ry + 1, 3).s({ c: 0x7f8482, kind: K.PLAIN, rough: 0.5 }).cyl(0.95, 0.95, 2.2, 12, 7.0, ry + 0.4, 3.0).auto();
  b.sect(1).show(0.66); for (const [x, z, a] of [[-5, 1.4, 0.5], [4.6, -1.6, -0.5], [0, 0.6, 0.3]] as const) b.s({ slot: S.ROOF, kind: K.CORR }).box(3.0, 0.1, 3.4, x, 1.9, z, { rz: a, rx: a }).s({ c: STEEL }).rod(x - 2, 0.3, z - 1, x + 1.5, 4.6, z + 1.5, 0.1); b.show();
  return damageKit(b, w, d, 6, [{ x: -4.8, y: 6.1, z: 1.4, r: 4.03, t: 0.6 }, { x: 5.0, y: 6.1, z: -1.6, r: 2.22, t: 0.7 }], true, 2.5, [{ c: CONC, kind: K.RUBBLE }, { slot: S.WALL, kind: K.CORR }, { c: 0x77746c, kind: K.CONC }]);
}

function shop(b: BB, v: number): Site[] {
  const w = 10, d = 8, hd = d / 2, hw = w / 2, G: Style = { slot: S.WALL2, kind: v ? K.PLASTER : K.BRICK }; foundation(b, w, d, TF);
  facade(b, { w, d, floors: 2, wall: { slot: S.WALL, kind: v ? K.BRICK : K.PLASTER }, ground: G, win: { trim: true, nx: 2, ny: 1, shutters: 0.35, broken: 0.22, boarded: 0.1 }, op: (s, f, i) => s === 0 && f === 0 ? (i === doorIndex(w) ? { w: 1.35, s: 0.1, t: 2.4, kind: 'door' } : { w: 2.6, s: 0.5, t: 2.4, kind: 'shop' }) : undefined, deco: (q, side, f, i, u, st, z) => { if (side === 3 && f === 1 && i === 1) acUnit(q, u + 1.2, 3.6, z); if (side === 1 && f === 0 && i === 0) acUnit(q, u + 1.2, 1.9, z); } });
  // tente (şeritli)
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const x0 = s * 3.33 - 1.55 + i * 0.31, x1 = x0 + 0.31, zz = hd + 1.35; b.chunk(s * 3.33, 2.7, hd + 0.7, 0.4 + s * 0.2).s({ ...(i % 2 ? { slot: S.ACC } : { c: 0xc2b99f }), kind: K.CLOTH, rough: 0.95 }); b.quad(x0, 2.32, zz, x1, 2.32, zz, x1, 2.88, hd + 0.02, x0, 2.88, hd + 0.02); b.quad(x0, 2.1, zz + 0.01, x1, 2.1, zz + 0.01, x1, 2.32, zz, x0, 2.32, zz); } b.auto();
  for (const s of [-1, 1]) for (const e of [-1.5, 1.5]) b.s({ c: IRON, kind: K.PLAIN }).rod(s * 3.33 + e, 1.9, hd + 0.05, s * 3.33 + e, 2.32, hd + 1.33, 0.025);
  // tabela: soyut işaretler
  b.chunk(0, 3.15, hd + 0.15).s({ slot: S.ACC, kind: K.PLASTER }).box(w - 0.5, 0.62, 0.16, 0, 2.93, hd + 0.1).s({ slot: S.TRIM }).box(w - 0.36, 0.07, 0.2, 0, 3.55, hd + 0.1).box(w - 0.36, 0.07, 0.2, 0, 2.87, hd + 0.1); const zz = hd + 0.2; b.s({ c: 0xd8cfb4, kind: K.PLAIN, emis: 0.05 }); for (let i = 0; i < 7; i++) { const gx = -3.0 + i * 1.05 + (i > 3 ? 0.25 : 0); if (i % 3 === 0) b.box(0.27, 0.27, 0.05, gx, 3.1, zz, { faces: 31, rz: Math.PI / 4 }); else if (i % 3 === 1) for (let k = 0; k < 3; k++) b.box(0.62 - k * 0.14, 0.07, 0.04, gx, 3.08 + k * 0.13, zz, { faces: 31 }); else b.cyl(0.17, 0.17, 0.05, 8, gx, 3.22, zz, { rx: Math.PI / 2 }); } b.auto();
  // çıkma tabela, kasalar
  b.s({ c: IRON }).rod(hw - 0.1, 4.3, hd + 0.02, hw - 0.1, 4.3, hd + 0.9, 0.03).s({ slot: S.ACC, kind: K.PLASTER }).box(0.1, 0.8, 0.7, hw - 0.1, 3.75, hd + 0.52); for (let i = 0; i < 4; i++) { furn.crate(b, -4.1 + i * 0.72, 0, hd + 0.62, 0.5, 0.05 * i); b.s({ c: [0x9c4a34, 0xb58a3c, 0x6f8447, 0xa85f34][i], kind: K.PLAIN }).box(0.44, 0.1, 0.44, -4.1 + i * 0.72, 0.46, hd + 0.62, { jitter: 0.04 }); }
  b.s({ slot: S.WALL2, kind: K.CONC }).box(w, 0.14, 1.1, 0, -0.05, hd + 0.5).box(1.8, 0.1, 0.5, 0, -0.1, hd + 1.2);
  b.s(WF); slab(b, -hw + T, hw - T, -hd + T, hd - T, 2.88, 3.1, 3.2, [0.6, 3.6, -3.55, -2.5]); stairs(b, 0.6, -3.0, 0.1, 3.0, 3.0, 0.95, 0, { c: 0x6f5438 });
  flatRoof(b, w, d, 2, 0.7, { slot: S.WALL, kind: v ? K.BRICK : K.PLASTER }); const ry = 6.15; b.s({ slot: S.TRIM, kind: K.CONC }).box(w + 0.3, 0.22, 0.3, 0, 5.85, hd + 0.08);
  b.chunk(-2.4, ry, -1.6).s({ c: 0x8b8f91, rough: 0.45 }).cyl(0.75, 0.75, 1.35, 11, -2.4, ry + 0.45, -1.6).s({ c: IRON }).box(1.4, 0.45, 0.1, -2.4, ry, -2.0).box(1.4, 0.45, 0.1, -2.4, ry, -1.2).auto(); b.s({ c: 0xa3a59f, rough: 0.55 }).box(1.4, 0.9, 1.0, 1.8, ry + 0.1, -1.2).s({ c: 0x2b2d2e }).cyl(0.38, 0.38, 0.06, 10, 1.8, ry + 1.0, -1.2); dish(b, 3.0, ry, 1.6, 0.5); antenna(b, -3.6, ry, 0.8, 2.2); b.s({ c: 0x6c6961, kind: K.CONC }).box(0.9, 0.55, 1.2, 0.2, ry, 0.9);
  b.sect(1);   // iç
  const y = 0.1; part(b, -4.7, -1.9, 4.7, -1.9, y, 2.76, [4.2]); for (const x of [-3.4, -1.7, 1.7, 3.4]) furn.shelf(b, x, y, 0.3, Math.PI / 2, 2.4, 1.6, 0x7c7a70); b.s({ c: 0x6b4c30 }).box(2.4, 1.0, 0.6, 0.0 - 0.1, y, -1.2).s({ c: 0xb3ad9d }).box(2.5, 0.06, 0.7, -0.1, y + 1.0, -1.2).s({ c: 0x2a2c2e }).box(0.4, 0.3, 0.35, 0.5, y + 1.06, -1.2); furn.crate(b, -3.4, y, -2.6, 0.8); furn.crate(b, -2.4, y, -2.7, 0.7, 0.4);
  const y1 = 3.1; part(b, -0.2, -2.2, -0.2, 3.7, y1, 2.76, [2.2]); part(b, -4.7, 0.2, -0.2, 0.2, y1, 2.76, [3.2]); furn.bed(b, -3.0, y1, -0.6, 0, 0x5f7a72); furn.cabinet(b, -0.7, y1, -1.6, -Math.PI / 2); furn.sofa(b, -2.6, y1, 0.8, 0, 0x7a5b3c); furn.table(b, 2.2, y1, 0.8, 0.1); furn.chair(b, 1.4, y1, 0.8); furn.stove(b, 0.2, y1, 1.4, Math.PI / 2); furn.rug(b, 2.3, y1, 0.6, 2.2, 1.8, 0x7a3b30); railing(b, 0.6, -2.4, 3.6, -2.4, y1, 0.9);
  b.show(0.66); for (const [x, z, a] of [[-2.2, 1.2, 0.45], [2.4, -0.6, -0.4]] as const) { b.s({ c: 0x8c8a82, kind: K.CONC }).box(2.6, 0.22, 2.4, x, 3.9, z, { rz: a, rx: a * 0.7 }); debris(b, x, z, 3.1, 1.5, 8, [{ c: CONC, kind: K.RUBBLE }], 0.66, 0.5); } b.show();
  return damageKit(b, w, d, 6, [{ x: -2.4, y: 6.1, z: 1.2, r: 3.05, t: 0.62 }, { x: 2.5, y: 6.1, z: -0.8, r: 1.7, t: 0.72 }], true, 2.1, [{ c: 0x8a4a35, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { c: CONC, kind: K.RUBBLE }]);
}

function compound(b: BB, v: number): Site[] {
  const w = 9, d = 9, hw = 4.5, hd = 4.5, A: Style = { slot: S.WALL, kind: K.ADOBE, rough: 1 }; foundation(b, w, d, { c: 0x8d7450, kind: K.ADOBE });
  facade(b, { w, d, floors: 1, wall: A, win: { nx: 2, ny: 1, sill: true, shutters: 0.5, broken: 0.45, boarded: 0.12, lintel: 'wood', deep: 0.2, frame: 0.09 }, op: (s, f, i) => s === 0 && i === doorIndex(w) ? { w: 1.25, s: 0.1, t: 2.35, kind: 'door' } : undefined });
  // eğimli kerpiç etek ve köşe payandaları
  for (let s = 0; s < 4; s++) { b.push(0, 0, 0, SIDE_RY[s]).s(A); const n = 3, ws = windowsAlong(9); for (let i = 0; i < n; i++) if (!(s === 0 && i === doorIndex(w))) { b.chunk(ws[i], 0.4, hd); b.quad(ws[i] - 1.5, -0.6, hd + 0.3, ws[i] + 1.5, -0.6, hd + 0.3, ws[i] + 1.5, 0.95, hd + 0.005, ws[i] - 1.5, 0.95, hd + 0.005); } b.auto(); b.pop(); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.s(A).box(0.75, 3.9, 0.75, sx * (hw - 0.22), -0.1, sz * (hd - 0.22), { taper: [0.8, 0.8], jitter: 0.03 });
  // kiriş uçları
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) b.s({ c: DARKWOOD, kind: K.RAFTER }).box(0.17, 0.17, 0.75, -3.8 + i * 0.95, 2.66, s * (hd + 0.12)); for (let i = 0; i < 9; i++) b.s(RAF).box(0.17, 0.17, d - 0.5, -3.8 + i * 0.95, 2.66, 0);
  flatRoof(b, w, d, 1, 0.42, A, false, { slot: S.WALL, kind: K.ADOBE }); for (let s = 0; s < 4; s++) { b.push(0, 0, 0, SIDE_RY[s]); for (let i = 0; i < 6; i++) { const u = -3.55 + i * 1.42; b.s(A).box(1.0, b.rng.range(0.22, 0.4), 0.26, u, 3.38, hd - 0.13, { taper: [0.75, 0.8], jitter: 0.03 }); } b.pop(); }
  // taş konsol merdiven (+X duvarı)
  for (let i = 0; i < 11; i++) { const z = 4.15 - i * 0.37; b.s({ c: b.rng.pick([0x8d7f68, 0x98896f, 0x7e715c]), kind: K.CONC }).box(1.0, i < 3 ? 0.27 * (i + 1) : 0.24, 0.42, hw + 0.42, i < 3 ? 0 : i * 0.29 - 0.0, z, { jitter: 0.03 }); }
  // çatı üstü
  const ry = 3.15; if (v) { b.chunk(0.3, ry + 0.5, -0.4).s(A).cyl(2.0, 1.9, 0.35, 14, 0.3, ry, -0.4).dome(1.9, 0.3, ry + 0.35, -0.4, 14, 5, 0.72).s({ c: DARKWOOD }).rod(0.3, ry + 1.6, -0.4, 0.3, ry + 2.2, -0.4, 0.05).auto(); }
  else { b.chunk(-0.6, ry, -0.6); for (const x of [-2.4, 1.2]) for (const z of [-2.0, 0.8]) b.s(RAF).rod(x, ry, z, x, ry + 1.75 + (z < 0 ? 0.25 : 0), z, 0.06); b.s({ c: 0x9d8455, kind: K.PLANK }).slope([-2.8, ry + 1.7, 1.2], [1.6, ry + 1.7, 1.2], [1.6, ry + 2.1, -2.4], [-2.8, ry + 2.1, -2.4], 4, 3, 0.07); b.auto(); furn.rug(b, -0.6, ry, -0.5, 2.2, 1.6, 0x7a3b30); }
  for (const [x, z, r] of [[2.7, 2.2, 0.3], [2.1, 2.7, 0.22], [2.9, 1.5, 0.2]]) b.s({ c: 0x9a5f3c }).cyl(r * 0.7, r, r * 1.1, 8, x, ry, z).cyl(r, r * 0.5, r * 0.9, 8, x, ry + r * 1.1, z);
  // dış: fırın, avlu taşı
  b.s({ c: 0x857558, kind: K.CONC }).box(2.2, 0.14, 1.0, 0, -0.04, hd + 0.5);
  b.sect(1);   // iç
  part(b, -4.2, 0.2, 4.2, 0.2, 0.1, 2.75, [3.7], 0.26); part(b, 1.4, -4.2, 1.4, 0.2, 0.1, 2.75, [2.6], 0.26); furn.rug(b, -2.0, 0.1, 2.1, 2.6, 1.8, 0x7a3b30, 0.05); furn.rug(b, 1.9, 0.1, 2.0, 2.0, 1.4, 0x4f5a4a, -0.1); for (const [x, z] of [[-2.8, 0.7], [-1.9, 0.7], [-1.0, 0.7], [1.5, 0.7], [2.4, 0.7]]) b.s({ c: b.rng.pick([0x9c5a3c, 0x5c6b63, 0x9a7a3c]) }).box(0.7, 0.3, 0.5, x, 0.1, z, { jitter: 0.03 }); furn.table(b, -1.9, 0.1, 2.1, 0, 0.9, 0.9); furn.bed(b, -2.8, 0.1, -0.7, 0, 0x7a5540); furn.shelf(b, 0.9, 0.1, -1.4, -Math.PI / 2, 1.4, 1.4); b.s({ slot: S.WALL, kind: K.ADOBE }).cyl(0.75, 0.55, 0.9, 10, 3.2, 0.1, -0.9).s({ c: 0x191512 }).cyl(0.3, 0.3, 0.04, 8, 3.2, 1.0, -0.9); for (const x of [2.2, 2.7]) b.s({ c: 0x9a5f3c }).cyl(0.2, 0.26, 0.5, 8, x, 0.1, -0.4);
  b.show(0.64); for (let i = 0; i < 6; i++) b.s(RAF).rod(b.rng.range(-3.6, 3.6), 0.2, b.rng.range(-3.5, 3.5), b.rng.range(-3.6, 3.6), b.rng.range(1.8, 3), b.rng.range(-3.5, 3.5), 0.09, { kind: K.PLAIN }); debris(b, -1.4, 1.4, 0.1, 2.2, 22, [{ slot: S.WALL, kind: K.RUBBLE }], 0.64, 0.8); debris(b, 1.8, -1.6, 0.1, 1.8, 16, [{ slot: S.WALL, kind: K.RUBBLE }], 0.68, 0.7); b.show();
  return damageKit(b, w, d, H, [{ x: -1.6, y: 3.1, z: 1.5, r: 2.93, t: 0.58 }, { x: 1.9, y: 3.1, z: -1.4, r: 1.7, t: 0.7 }], false, 1.7, [{ slot: S.WALL, kind: K.RUBBLE }, { c: 0x9a7c55, kind: K.RUBBLE }]);
}

// ================================================================ yıkıntı
interface RuinCfg { wall: Style; ground?: Style; mix: Style[]; conc: boolean; roof?: Style; beams: Style; hMax: number; mound: number }
function ruin(b: BB, w: number, d: number, floors: number, c: RuinCfg): Mound {
  const r = b.rng, hw = w / 2, hd = d / 2, RISE = 0.3; foundation(b, w, d, { c: 0x77705f, kind: K.RUBBLE });
  const cor = r.next() < 0.5 ? [[-1, -1, 1], [1, 1, 0.55], [1, -1, 0.75]] : [[1, -1, 1], [-1, 1, 0.5], [-1, -1, 0.8]];   // ayakta kalan köşeler [sx,sz,oran]
  for (let s = 0; s < 4; s++) {
    const L = s < 2 ? w : d, hf = (s < 2 ? hd : hw) - 0.02, ws = windowsAlong(L), ry = SIDE_RY[s], cs = Math.cos(ry), sn = Math.sin(ry); b.push(0, 0, 0, ry); const n = Math.round(L / 0.46), st = L / n;
    for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * st; if (s >= 2 && Math.abs(u) > L / 2 - T) continue;
      let h = r.range(0.15, 0.65) + (r.next() < 0.12 ? 0.6 : 0); for (const [sx, sz, k] of cor) { const e = (sx * cs - sz * sn) * L / 2 , far = Math.abs(u - (s < 2 ? (s === 0 ? sx : -sx) * L / 2 : (s === 2 ? -sz : sz) * L / 2)), on = s === 0 ? sz > 0 : s === 1 ? sz < 0 : s === 2 ? sx > 0 : sx < 0; if (on) h = Math.max(h, c.hMax * k * Math.max(0, 1 - Math.pow(far / (L * 0.42), 1.35)) * r.range(0.84, 1.06)); }
      h = Math.max(0.12, Math.round(h / 0.19) * 0.19); let near = 9; for (const x of ws) near = Math.min(near, Math.abs(x - u)); const win = near < 0.62;
      const piece = (y0: number, y1: number) => { if (y1 - y0 > 0.05) { b.s(y0 < 2.9 && c.ground ? c.ground : c.wall).box(st + 0.004, y1 - y0, T - 0.04, u, y0, hf - T / 2, { faces: 63 }); } };
      if (win && h > 1.2) { let y = 0; for (let f = 0; f < floors && y < h; f++) { piece(y, Math.min(h, f * H + 1.05)); y = f * H + 2.3; if (h < y + 0.4) { y = h; break; } } piece(y, h); } else piece(0, h);
      if (c.conc && h > 1.5 && r.next() < 0.5) b.s({ c: RUST, kind: K.ROD }).rod(u, h - 0.1, hf - 0.15, u + r.range(-0.2, 0.2), h + r.range(0.4, 1.1), hf - 0.15 + r.range(-0.2, 0.3), 0.028);
    } b.pop();
  }
  // kat döşemesi artıkları köşelerde
  if (floors > 1) for (const [sx, sz, k] of cor.slice(0, 2)) for (let f = 1; f * H < c.hMax * k - 0.5; f++) { const l = Math.max(1.2, (c.hMax * k - f * H) * 0.42 + 0.8); b.s({ c: 0x8f8a7e, kind: K.CONC }).box(l, 0.22, l, sx * (hw - T - l / 2 + 0.05), f * H - 0.12, sz * (hd - T - l / 2 + 0.05), { jitter: 0.12 }); if (c.conc) rebar(b, sx * (hw - T - l), f * H, sz * (hd - T - l * 0.5), -sx, -0.3, 0, 4, 0.05, 0, 0.8); }
  // moloz tümseği
  const nx = Math.round((w + 2.2) / 0.75), nz = Math.round((d + 2.2) / 0.75), hs: number[] = [], jx: number[] = [], jz: number[] = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = i / nx * 2 - 1, z = j / nz * 2 - 1, e = Math.max(Math.abs(x), Math.abs(z)), q = Math.pow(Math.max(0, 1 - Math.pow(e, 2.6)), 0.8), edge = i === 0 || j === 0 || i === nx || j === nz; hs.push(edge ? -0.35 : (q * c.mound * 0.8 * (0.62 + 0.45 * Math.sin(x * 2.3 + 1) * Math.cos(z * 2 + 0.4)) + q * r.range(-0.22, 0.34)) - 0.02); jx.push(edge ? 0 : r.range(-0.2, 0.2)); jz.push(edge ? 0 : r.range(-0.2, 0.2)); }
  const P = (i: number, j: number): [number, number, number] => { const k = j * (nx + 1) + i; return [(i / nx - 0.5) * (w + 2.2) + jx[k], hs[k], (j / nz - 0.5) * (d + 2.2) + jz[k]]; }; b.show(RISE); b.chunk(0, 0, 0, 0.5);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const m = r.pick(c.mix), a = P(i, j + 1), e = P(i + 1, j + 1), f = P(i + 1, j), g = P(i, j); b.s({ rough: 1, ...m, kind: K.RUBBLE }); b.quad(...a, ...e, ...f, ...f); b.quad(...a, ...f, ...g, ...g); } b.auto();
  const hAt = (x: number, z: number) => { const i = Math.max(0, Math.min(nx, Math.round((x / (w + 2.2) + 0.5) * nx))), j = Math.max(0, Math.min(nz, Math.round((z / (d + 2.2) + 0.5) * nz))); return hs[j * (nx + 1) + i]; };
  // üst üste binmiş döşemeler
  const ns = c.conc ? Math.min(7, 2 + floors) : 0; for (let i = 0; i < ns; i++) { const x = r.range(-hw * 0.62, hw * 0.62), z = r.range(-hd * 0.55, hd * 0.55), sx = r.range(2.2, Math.min(4.6, w * 0.3)), sz = r.range(1.9, 3.4), rz = r.range(-0.42, 0.42), rx = r.range(-0.36, 0.36), y = hAt(x, z) + 0.1 + i * 0.06; b.push(x, y, z, r.range(0, 3), rx, rz).chunk(0, 0, 0).s({ c: 0x918e85, kind: K.CONC }).box(sx, 0.24, sz, 0, 0, 0, { jitter: 0.1 }); b.s({ c: RUST, kind: K.ROD }); for (let k = 0; k < 6; k++) b.rod(sx / 2 - 0.1, 0.12, -sz / 2 + (k + 0.5) * sz / 6, sx / 2 + r.range(0.3, 0.8), 0.12 + r.range(-0.3, 0.4), -sz / 2 + (k + 0.5) * sz / 6 + r.range(-0.2, 0.2), 0.026); b.auto().pop(); }
  // kirişler, çatı parçaları, kırıntılar
  for (let i = 0; i < 7 + w * 0.4; i++) { const x = r.range(-hw * 0.8, hw * 0.8), z = r.range(-hd * 0.8, hd * 0.8), a = r.range(0, 6.28), l = r.range(1.6, 3.6), y = hAt(x, z); b.s(c.beams).rod(x, y - 0.1, z, x + Math.cos(a) * l, y + r.range(-0.1, 1.3), z + Math.sin(a) * l, c.conc ? 0.09 : 0.08); }
  if (c.roof) for (let i = 0; i < 6 + w * 0.5; i++) { const x = r.range(-hw * 0.9, hw * 0.9), z = r.range(-hd * 0.9, hd * 0.9); b.s(c.roof).box(r.range(0.9, 1.9), 0.09, r.range(1, 2), x, hAt(x, z) + 0.05, z, { rx: r.range(-0.5, 0.5), ry: r.range(0, 3), rz: r.range(-0.5, 0.5), jitter: 0.04 }); }
  const N = Math.round(w * d * 0.55); for (let i = 0; i < N; i++) { const x = r.range(-hw - 1.1, hw + 1.1), z = r.range(-hd - 1.1, hd + 1.1), s = r.range(0.18, 0.62) * (c.conc ? 1.15 : 0.95); b.s({ rough: 1, ...r.pick(c.mix) }).box(s * r.range(0.9, 1.7), s * r.range(0.4, 0.8), s, x, Math.max(-0.05, hAt(x, z)) - s * 0.15, z, { rx: r.range(-0.5, 0.5), ry: r.range(0, 3), rz: r.range(-0.5, 0.5), jitter: s * 0.12 }); }
  b.show(); return { nx, nz, w: w + 2.2, d: d + 2.2, h: hs };
}
const RUIN: Record<BuildingType, RuinCfg> = {
  house_a: { wall: WALLP, mix: [{ c: 0x8a4a35, kind: K.RUBBLE }, { c: 0x9b8f7a, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { slot: S.ROOF, kind: K.RUBBLE }], conc: false, roof: { slot: S.ROOF, kind: K.TILE }, beams: { c: 0x54402b }, hMax: 3.3, mound: 0.95 },
  house_b: { wall: WALLP, mix: [{ c: 0x8a4a35, kind: K.RUBBLE }, { c: 0x9b8f7a, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { slot: S.ROOF, kind: K.RUBBLE }], conc: false, roof: { slot: S.ROOF, kind: K.TILE }, beams: { c: 0x54402b }, hMax: 5.6, mound: 1.4 },
  barn: { wall: { slot: S.WALL, kind: K.PLANK }, mix: [{ c: 0x5a4329, kind: K.RUBBLE }, { c: 0x6e5b41, kind: K.RUBBLE }, { slot: S.WALL, kind: K.PLANK }, { c: 0x3b3027, kind: K.RUBBLE }], conc: false, roof: { slot: S.ROOF, kind: K.CORR }, beams: { c: 0x4d3a26 }, hMax: 3.4, mound: 0.7 },
  apartment: { wall: { slot: S.WALL, kind: K.PANEL }, ground: { slot: S.WALL2, kind: K.PANEL }, mix: [{ c: 0x8c8a82, kind: K.RUBBLE }, { c: 0x77746c, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }, { c: 0x6a5a4a, kind: K.RUBBLE }], conc: true, beams: { c: 0x7d7a72, kind: K.CONC }, hMax: 9.6, mound: 2.3 },
  office: { wall: WALLP, ground: { slot: S.WALL2, kind: K.CONC }, mix: [{ c: 0x8c8a82, kind: K.RUBBLE }, { c: 0x6f6e6a, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }], conc: true, beams: { c: 0x5a5d5e }, hMax: 8.2, mound: 2.0 },
  warehouse: { wall: { slot: S.WALL, kind: K.CORR }, mix: [{ c: 0x85827a, kind: K.RUBBLE }, { c: 0x77746c, kind: K.RUBBLE }, { slot: S.WALL, kind: K.CORR }], conc: true, roof: { slot: S.WALL, kind: K.CORR }, beams: { c: 0x8a6d2e }, hMax: 5.4, mound: 1.1 },
  shop: { wall: { slot: S.WALL, kind: K.PLASTER }, ground: { slot: S.WALL2, kind: K.BRICK }, mix: [{ c: 0x8a4a35, kind: K.RUBBLE }, { c: 0x8c8a82, kind: K.RUBBLE }, { slot: S.WALL, kind: K.RUBBLE }], conc: true, beams: { c: 0x54402b }, hMax: 5.2, mound: 1.35 },
  compound: { wall: { slot: S.WALL, kind: K.ADOBE }, mix: [{ slot: S.WALL, kind: K.RUBBLE }, { c: 0x9a7c55, kind: K.RUBBLE }, { c: 0x86694a, kind: K.RUBBLE }], conc: false, beams: { c: 0x5a452e }, hMax: 3.3, mound: 0.9 },
};
const MAKE: Record<BuildingType, (b: BB, v: number) => Site[]> = { house_a: houseA, house_b: houseB, barn, apartment, office, warehouse, shop, compound };
const TOP: Record<BuildingType, number> = { house_a: 6.2, house_b: 9, barn: 7.2, apartment: 19.5, office: 17, warehouse: 8.8, shop: 8.6, compound: 5.6 };

export function buildModel(type: BuildingType, v: number): Model {
  const f = FOOTPRINT[type], b = new BB(101 + v * 77 + type.length * 13 + type.charCodeAt(0)), sites = MAKE[type](b, v), rb = new BB(501 + v * 31 + type.charCodeAt(1)); const mound = ruin(rb, f.w, f.d, f.floors, RUIN[type]);
  const eave = f.floors * H; return { mound, geo: b.build(0), inner: b.build(1), ruin: rb.build(), sites, roofY: eave, top: TOP[type], floors: f.floors, hw: f.w / 2, hd: f.d / 2, flag: [f.w / 2 - 0.1, eave + (f.flatRoof ? 0.5 : -0.5), f.d / 2 + (f.flatRoof ? -0.1 : 0.12)] };
}
