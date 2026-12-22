import type { PowerId } from '../core/types';
import type { Sim } from './sim';
export interface Strike { id: PowerId; player: number; x: number; z: number; yaw: number; t: number; n: number; next: number }
/** Emirden ilk etkiye kadar geçen süre, sn (overlay geri sayımı bununla uyumlu). */
export const POWER_DELAY: Record<PowerId, number> = { recon: 0, smoke: 2, artillery: 5, airstrike: 4.6, ballistic: 9, fpvswarm: 1.5, ambush: 3, mortars: 4, detonate: 0 };
export function updatePowers(sim: Sim, dt: number): void {
  if (!sim.strikes.length) return; const r = sim.rng, T = sim.terrain;
  for (const s of sim.strikes) {
    s.t += dt; const P = sim.players[s.player], home = sim.map.starts[s.player] ?? sim.map.starts[0]; const west = P.faction === 'west'; const spot = (R: number) => { const a = r.next() * 6.283, q = Math.sqrt(r.next()) * R; return { x: s.x + Math.cos(a) * q, z: s.z + Math.sin(a) * q }; }; const N = sim.map.size;
    switch (s.id) {
      case 'recon': { const d = sim.addUnit('drone', 'recon', s.player, home.x, home.z, 0); d.y = d.py = T.heightAt(home.x, home.z) + 12; d.gx = s.x; d.gz = s.z; s.n = -1; break; }
      case 'smoke': while (s.n < 6 && s.t > 0.9 + s.n * 0.18) { const o = (s.n - 2.5) * 6.4, x = s.x + Math.cos(s.yaw) * o, z = s.z + Math.sin(s.yaw) * o; sim.launch('smoke', 'smokegren', s.player, -1, x - 20, T.heightAt(s.x, s.z) + 40, z - 14, x, T.heightAt(x, z), z, { T: 1.1, quiet: true }); if (++s.n >= 6) s.n = -1; if (s.n < 0) break; } break;
      case 'artillery': { const n = west ? 6 : 14, iv = west ? 0.95 : 0.5; if (s.t > 3 && s.t > 3 + s.n * iv) { const p = spot(west ? 5 : 13); sim.launch('howitzer', 'howitzer', s.player, -1, p.x + (home.x - s.x) * 0.5, T.heightAt(p.x, p.z) + 70, p.z + (home.z - s.z) * 0.5, p.x, T.heightAt(p.x, p.z), p.z, { T: 2, arc: 8, size: 4.2, quiet: true }); if (++s.n >= n) s.n = -1; } break; }
      case 'mortars': if (s.t > 2.2 && s.t > 2.2 + s.n * 0.6) { const p = spot(11); sim.launch('mortar', 'mortar82', s.player, -1, p.x + (home.x - s.x) * 0.25, T.heightAt(p.x, p.z) + 50, p.z + (home.z - s.z) * 0.25, p.x, T.heightAt(p.x, p.z), p.z, { T: 1.8, arc: 8, size: 2.7, quiet: true }); if (++s.n >= 10) s.n = -1; } break;
      case 'airstrike': if (s.t > 2) { const c = Math.cos(s.yaw), z = Math.sin(s.yaw), L = N * 0.95, H = 30, y = T.heightAt(s.x, s.z) + H; const p = sim.launch('jet', null, s.player, -1, s.x - c * L, y + 8, s.z - z * L, s.x + c * L, y + 14, s.z + z * L, { T: 4.4, quiet: true }); const bs = 0.5 - (p.vx * c + p.vz * z) * 0.28 / (2 * L); const n = west ? 4 : 5, gap = (west ? 5.5 : 7) / (2 * L); p.drop = Array.from({ length: n }, (_, i) => bs + (i - (n - 1) / 2) * gap); s.n = -1; } break;
      case 'ballistic': if (s.t > 6.4) { const e = west ? 2 : 5, x = s.x + r.gauss() * e, z = s.z + r.gauss() * e; sim.launch('ballistic', 'ballistic', s.player, -1, x + (home.x - x) * 0.35, T.heightAt(x, z) + 170, z + (home.z - z) * 0.35, x, T.heightAt(x, z), z, { T: 2.6, size: 10, quiet: true }); s.n = -1; } break;
      case 'fpvswarm': if (s.t > 0.3 + s.n * 0.32) { const d = Math.hypot(home.x - s.x, home.z - s.z) || 1, k = Math.min(1, 75 / d), x = s.x + (home.x - s.x) * k + r.range(-6, 6), z = s.z + (home.z - s.z) * k + r.range(-6, 6); const u = sim.addUnit('drone', 'fpv', s.player, x, z, 0); u.y = u.py = T.heightAt(x, z) + 9 + r.range(0, 4); const p = spot(9); u.gx = p.x; u.gz = p.z; u.owner = -999999; u.seeAt = 0; if (++s.n >= 7) s.n = -1; } break;
      case 'ambush': if (s.t > 2.8) { const p = sim.nav.nearestFree(s.x, s.z, 0, 0, 10) ?? { x: s.x, z: s.z }; sim.emit({ t: 'explosion', kind: 'frag', size: 0.8, x: p.x, y: T.heightAt(p.x, p.z), z: p.z, surface: T.surfaceAt(p.x, p.z), layer: 0 }); const q = sim.spawnSquad(s.player, 'rifle', p.x, p.z, 0); for (const i of q.members) { const u = sim.unit(i)!; u.stance = 1; u.coverAt = 0; } if (P.human) sim.emit({ t: 'alert', kind: 'reinforce', player: s.player, x: p.x, z: p.z }); s.n = -1; } break;
      case 'detonate': for (const m of sim.structures) if (m.alive && m.type === 'ied' && m.player === s.player && m.built >= 1 && Math.hypot(m.x - s.x, m.z - s.z) < 14) sim.blowMine(m); s.n = -1; break;
    }
  }
  sim.strikes = sim.strikes.filter(s => s.n >= 0);
}
