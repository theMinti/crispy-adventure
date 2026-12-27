// Çarpışma: daire–kenar ve daire–karo itmesi.
import { E, type World } from '../core/types'; import { edgeSolid } from '../core/grid';
export function collide(w: World, a: { x: number; z: number }, r: number): boolean {
  let hit = false; const N = w.N; a.x = Math.min(N - 1.5, Math.max(1.5, a.x)); a.z = Math.min(N - 1.5, Math.max(1.5, a.z));
  for (let it = 0; it < 2; it++) { const x0 = Math.floor(a.x - r), x1 = Math.floor(a.x + r), z0 = Math.floor(a.z - r), z1 = Math.floor(a.z + r);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, b = w.block[i]; const water = w.ground[i] === 5 && !w.floor[i];
      if (b === 3) { const dx = a.x - x - .5, dz = a.z - z - .5, d = Math.hypot(dx, dz), R = r + .28; if (d < R && d > 1e-4) { a.x = x + .5 + dx / d * R; a.z = z + .5 + dz / d * R; hit = true; } } else if (b || water) { const m = water ? 0 : .06; if (box(a, x + m, z + m, x + 1 - m, z + 1 - m, r)) hit = true; }
      if (w.edgeN[i] && edgeSolid(w, i * 2) && seg(a, x, z, x + 1, z, r)) hit = true; if (w.edgeW[i] && edgeSolid(w, i * 2 + 1) && seg(a, x, z, x, z + 1, r)) hit = true; const s = i + N; if (w.edgeN[s] && edgeSolid(w, s * 2) && seg(a, x, z + 1, x + 1, z + 1, r)) hit = true; if (w.edgeW[i + 1] && edgeSolid(w, (i + 1) * 2 + 1) && seg(a, x + 1, z, x + 1, z + 1, r)) hit = true; } }
  return hit;
}
function seg(a: { x: number; z: number }, x0: number, z0: number, x1: number, z1: number, r: number): boolean { const R = r + .07, px = Math.min(x1, Math.max(x0, a.x)), pz = Math.min(z1, Math.max(z0, a.z)); let dx = a.x - px, dz = a.z - pz; const d = Math.hypot(dx, dz); if (d >= R) return false; if (d < 1e-4) { if (x0 === x1) a.x += R; else a.z += R; return true; } a.x = px + dx / d * R; a.z = pz + dz / d * R; return true; }
function box(a: { x: number; z: number }, x0: number, z0: number, x1: number, z1: number, r: number): boolean { const px = Math.min(x1, Math.max(x0, a.x)), pz = Math.min(z1, Math.max(z0, a.z)); const dx = a.x - px, dz = a.z - pz, d = Math.hypot(dx, dz); if (d >= r) return false; if (d > 1e-4) { a.x = px + dx / d * r; a.z = pz + dz / d * r; return true; } const l = a.x - x0, rr = x1 - a.x, t = a.z - z0, b = z1 - a.z, m = Math.min(l, rr, t, b); if (m === l) a.x = x0 - r; else if (m === rr) a.x = x1 + r; else if (m === t) a.z = z0 - r; else a.z = z1 + r; return true; }
/** Hareket yönünde tırmanılabilir kenar (kırık pencere, alçak duvar) */
export function climbable(w: World, key: number): boolean { const k = (key & 1 ? w.edgeW : w.edgeN)[key >> 1]; if (k === E.low) return true; if (k !== E.window) return false; const e = w.edges.get(key); return !!e && (e.broken || e.open) && !e.planks && !e.metal; }

const T0 = { x: 0, z: 0 }; const fits = (w: World, x: number, z: number, r: number): boolean => { T0.x = x; T0.z = z; collide(w, T0, r); return Math.hypot(T0.x - x, T0.z - z) < .015; };
/** Önü kapalıyken (masa, dolap, kapı kasası) dolanılacak yan: +1, -1; 1 m içinde geçit yoksa 0. (dx, dz) birim yürüme yönü. */
export function around(w: World, x: number, z: number, dx: number, dz: number, r: number, prefer: number): number {
  const ok = (s: number): number => { for (let k = .1; k <= 1.05; k += .1) { const a = x - dz * s * k, b = z + dx * s * k; if (!fits(w, a, b, r)) return 9; if (fits(w, a + dx * .3, b + dz * .3, r) && fits(w, a + dx * .55, b + dz * .55, r)) return k; } return 9; }; const l = ok(1), q = ok(-1); if (l > 2 && q > 2) return 0; if (Math.abs(l - q) < .15 && prefer) return prefer; return l < q ? 1 : -1;
}
/** Eşyadan uzak, ferah bir yer: önce aynı oda, yoksa aynı bina. Kimse sandalyenin içinde uyanmasın. */
export function openSpot(w: World, x: number, z: number): { x: number; z: number } {
  const N = w.N, i0 = (z | 0) * N + (x | 0), room = w.room[i0], bld = w.bld[i0]; let best = { x, z }, bs = -1e9; const near = w.props.filter(p => !p.removed && Math.abs(p.x - x) < 9 && Math.abs(p.z - z) < 9 && !/^rug/.test(p.kind));
  for (let b = (z | 0) - 7; b <= (z | 0) + 7; b++) for (let a = (x | 0) - 7; a <= (x | 0) + 7; a++) { if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1) continue; const i = b * N + a; if (w.bld[i] !== bld || (bld && !w.room[i]) || w.block[i]) continue; const cx = a + .5, cz = b + .5; if (!fits(w, cx, cz, .27)) continue;
    let d = 3; for (const p of near) d = Math.min(d, Math.hypot(p.x - cx, p.z - cz)); let yol = 0; for (let k = 0; k < 8; k++) { const u = Math.cos(k * Math.PI / 4), v = Math.sin(k * Math.PI / 4); let t = .25; while (t < 2 && fits(w, cx + u * t, cz + v * t, .27)) t += .25; yol += t; }
    const s = Math.min(d, 1.3) * 5 + yol * .6 - Math.hypot(cx - x, cz - z) * .35 - (w.room[i] !== room ? 4 : 0); if (s > bs) { bs = s; best = { x: cx, z: cz }; } }
  return best;
}
