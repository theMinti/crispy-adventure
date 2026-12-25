// SESSİZ İLÇE — düzey tablosu. Dinamik aralık bilerek geniş: çömelik adım ≈ −40 dB, fısıltı ≈ −30, kapı ≈ −17, atış ≈ 0. "Ses ölüleri çeker" duygusu bu farktan gelir.
import { CAL } from './guns';
/** vol: 3 m'deki düzey, ref: düzeyin yarıya indiği ek mesafe (m), range: duyulma sınırı, prio: öncelik, max: eşzamanlı, gap: aynı sesin en kısa aralığı sn, jit: perde oynaması, wet: ek yankı */
export interface Snd { vol: number; ref: number; range: number; prio: number; max: number; gap: number; jit: number; wet: number; grp?: string }
const S = (vol: number, ref: number, range: number, prio: number, max = 2, gap = 0.05, jit = 0.05, wet = 0, grp?: string): Snd => ({ vol, ref, range, prio, max, gap, jit, wet, grp });
const DEF = S(0.2, 8, 40, 1);
export const SND: Record<string, Snd> = {
  tail_town: S(0.5, 60, 400, 6, 3, 0.09, 0.05, 0.1), tail_field: S(0.34, 80, 500, 6, 3, 0.09, 0.05, 0.05), tail_forest: S(0.4, 50, 300, 6, 3, 0.09, 0.05, 0.05), tail_room: S(0.6, 12, 60, 6, 3, 0.07, 0.04), tail_hall: S(0.55, 20, 100, 6, 3, 0.09, 0.04),
  dry: S(0.13, 5, 26, 3, 1, 0.1), jam: S(0.2, 6, 30, 4, 1, 0.2), unjam: S(0.2, 6, 30, 4, 1, 0.2), case_p: S(0.05, 4, 16, 0.6, 3, 0.03, 0.08), case_r: S(0.06, 4, 18, 0.6, 3, 0.03, 0.08), case_s: S(0.05, 4, 15, 0.6, 2, 0.05, 0.08),
  sw_light: S(0.11, 4, 20, 2, 2, 0.08, 0.08), sw_heavy: S(0.17, 5, 24, 2, 2, 0.08, 0.08), sw_blade: S(0.1, 4, 20, 2, 2, 0.08, 0.08), hit_blunt: S(0.4, 7, 38, 4, 3, 0.04, 0.07, 0, 'imp'), hit_blade: S(0.33, 6, 34, 4, 3, 0.04, 0.07, 0, 'imp'), hit_axe: S(0.42, 7, 38, 4, 3, 0.04, 0.07, 0, 'imp'), bone: S(0.34, 6, 32, 3.5, 2, 0.05, 0.08), zhit: S(0.26, 7, 40, 2.6, 4, 0.04, 0.1, 0, 'imp'), bodyfall: S(0.27, 7, 36, 2.6, 3, 0.1, 0.08),
  hit_wood: S(0.34, 9, 55, 2.4, 3, 0.04, 0.1), hit_metal: S(0.42, 12, 70, 2.8, 3, 0.04, 0.1), hit_wall: S(0.32, 9, 55, 2.2, 3, 0.04, 0.1), hit_ground: S(0.2, 7, 40, 1.4, 3, 0.05, 0.12), hit_glass: S(0.36, 10, 55, 2.6, 2, 0.05), rico: S(0.2, 12, 60, 1.8, 2, 0.15, 0.12), ring_steel: S(0.12, 7, 36, 2, 2, 0.08), glass: S(0.62, 14, 90, 6, 3, 0.05, 0.06, 0.1),
  break_wood: S(0.68, 14, 85, 6, 2, 0.08, 0.05, 0.1), break_metal: S(0.7, 16, 100, 6, 2, 0.08, 0.05, 0.12), bash_wood: S(0.48, 13, 75, 4, 4, 0.06, 0.08, 0.08, 'bash'), bash_metal: S(0.52, 16, 90, 4, 4, 0.06, 0.08, 0.1, 'bash'), bash_glass: S(0.4, 11, 60, 4, 3, 0.06, 0.08, 0.05, 'bash'),
  door_open: S(0.16, 7, 38, 3, 2, 0.1, 0.07, 0.05), door_close: S(0.3, 9, 46, 3.4, 2, 0.1, 0.06, 0.08), locked: S(0.2, 7, 36, 3.4, 1, 0.15), hammer: S(0.46, 14, 80, 4, 2, 0.08, 0.06, 0.12), saw: S(0.26, 9, 48, 3, 1, 0.2), weld: S(0.24, 9, 45, 3, 1, 0.4), plank: S(0.24, 8, 40, 2.6, 2, 0.1), build_done: S(0.34, 9, 46, 3.6, 1, 0.2), chop: S(0.46, 15, 85, 4, 2, 0.1, 0.06, 0.1), treefall: S(0.85, 26, 150, 7, 1, 0.4, 0.05, 0.12), thud: S(0.24, 8, 38, 2.4, 2, 0.1),
  boom_pipe: S(1.35, 45, 400, 10, 2, 0.1, 0.05, 0.3), boom_molotov: S(0.75, 22, 150, 8, 2, 0.1, 0.05, 0.08), thunder_near: S(0.95, 999, 9999, 8, 1, 0.5, 0.06), thunder_far: S(0.5, 999, 9999, 4, 2, 0.5, 0.08), power_off: S(0.34, 999, 9999, 8, 1, 0.5, 0), power_on: S(0.24, 999, 9999, 7, 1, 0.5, 0),
  eat: S(0.13, 4, 18, 3, 1, 0.3, 0.05), drink: S(0.13, 4, 18, 3, 1, 0.3, 0.05), pill: S(0.12, 4, 18, 3, 1, 0.2, 0.05), bandage: S(0.13, 4, 18, 3, 1, 0.3, 0.05), rustle: S(0.05, 4, 14, 0.8, 2, 0.12, 0.1), drag: S(0.055, 6, 26, 0.8, 4, 0.1, 0.12), cough: S(0.24, 8, 36, 4, 1, 1),
  crow: S(0.09, 60, 400, 1, 1, 2, 0.08, 0.3), dog: S(0.13, 70, 500, 1, 1, 2, 0.05, 0.5), howl: S(0.1, 90, 600, 1, 1, 2, 0.06, 0.6), owl: S(0.1, 60, 400, 1, 1, 2, 0.04, 0.35), bird: S(0.045, 40, 300, 0.6, 1, 0.8, 0.12, 0.1), creak: S(0.05, 10, 50, 0.8, 1, 1, 0.12), tin: S(0.055, 25, 160, 0.8, 1, 1, 0.1, 0.25), drip: S(0.035, 6, 30, 0.5, 2, 0.1, 0.12, 0.1), flap: S(0.05, 14, 80, 0.6, 1, 0.8, 0.1),
  z_scream: S(0.8, 26, 170, 9, 2, 0.4, 0.05, 0.25, 'z'), z_bite: S(0.4, 5, 24, 5, 2, 0.1, 0.08),
};
for (const s of ['m', 'f']) { SND['hurt_' + s] = S(0.36, 8, 40, 8, 1, 0.25, 0.04); SND['dying_' + s] = S(0.42, 8, 50, 11, 1, 1, 0); SND['effort_' + s] = S(0.1, 5, 24, 2, 1, 0.3, 0.05); }
const PH: Record<string, number> = { rack: 0.3, magout: 0.16, magin: 0.22, act: 0.2 };
const cache = new Map<string, Snd>();
export function snd(n: string): Snd {
  const h = SND[n] ?? cache.get(n); if (h) return h; let s = DEF; const p = n.split('_');
  if (p[0] === 'g') { const q = n.endsWith('_q'), c = CAL[p[1]] ?? CAL['9mm']; s = q ? S(0.13 + c.sz * 0.08 + (c.sonic ? 0.05 : 0), 11, 70, 9, 4, 0.03, 0.025, 0.02) : S(c.vol, 45, 600, 10, 5, 0.03, 0.025, 0.12); }
  else if (p[0] === 'z') s = p[1] === 'groan' ? S(0.2, 8, 55, 2, 5, 0.12, 0.03, 0.05, 'z') : p[1] === 'alert' ? S(0.36, 10, 70, 4.4, 4, 0.1, 0.03, 0.08, 'z') : p[1] === 'attack' ? S(0.42, 8, 55, 4, 4, 0.08, 0.04, 0.04, 'z') : S(0.27, 8, 50, 3, 3, 0.08, 0.04, 0.05, 'z');
  else if (p[0] === 'st') s = p[2] === 'r' ? S(0.2, 7, 38, 1.4, 5, 0.03, 0.09) : p[2] === 'c' ? S(0.026, 4, 14, 1, 2, 0.05, 0.09) : S(0.085, 6, 28, 1.2, 5, 0.03, 0.09);
  else if (PH[p[0]]) s = S(PH[p[0]] * (p[1] === 'r22' || p[1] === 'pistol' ? 0.75 : 1), 6, 32, 4, 3, 0.03, 0.03);
  cache.set(n, s); return s;
}
/** Arayüz (konumsuz) düzeyleri */
export const UI: Record<string, number> = { ui_click: 0.1, ui_open: 0.13, ui_close: 0.12, ui_page: 0.12, ui_move: 0.1, ui_equip: 0.17, ui_craft: 0.2, ui_error: 0.16, ui_zip: 0.13, ui_dymo: 0.12, ui_attach: 0.28, ui_detach: 0.22, ui_level: 0.26 };
