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
