// Kurulum sayacı, rastgele kurulum ve "en sessiz / en isabetli / en hafif" önerisi.
import type { GunState } from '../../core/types';
import { PARTS, PLATFORMS, gunStat, issues, meleeStat, slotsOf, type PartDef, type Slot } from '../../data/weapons';
import { cloneGun, isMelee, lacks, partsOf, swapped, type Owned } from './logic';

const optionsFor = (key: string, mounts: string[]): PartDef[] => Object.values(PARTS).filter(d => d.slot === key.replace('2', '') && mounts.includes(d.mount));
const empty = (plat: string): GunState => ({ plat, parts: {}, rounds: 0, chambered: false, jam: false, mode: 0, dirt: 0 });
const CAL = ['barrel', 'bolt', 'mag', 'cylinder'];
const memo = new Map<string, number>();

/**
 * Platformla kurulabilen, ateş eden (issues() boş) farklı kurulum sayısı.
 * Yuva açan ya da kalibre taşıyan yuvalar tek tek dolaşılır, bağımsız kalanlar çarpılır.
 */
export function countBuilds(plat: string): number {
  const hit = memo.get(plat); if (hit !== undefined) return hit;
  const req = PLATFORMS[plat].req as string[], n = walk(empty(plat), new Set()); memo.set(plat, n); return n;
  function walk(g: GunState, done: Set<string>): number {
    const s = slotsOf(g), open = Object.keys(s).filter(k => !done.has(k)), opts = (k: string) => optionsFor(k, s[k]!);
    const structural = open.filter(k => CAL.includes(k) || opts(k).some(d => d.gives));
    if (!structural.length) { if (issues(g).some(i => !i[1].startsWith('Missing'))) return 0; let n = 1; for (const k of open) n *= opts(k).length + (req.includes(k) ? 0 : 1); return n; }
    // Kabul listesi başka bir açık yuvadan büyüyebilecek olan yuvayı sona bırak.
    const pick = structural.find(k => !structural.some(o => o !== k && opts(o).some(d => d.gives?.[k as Slot]))) ?? structural[0];
    const d2 = new Set(done).add(pick); let n = req.includes(pick) ? 0 : walk(g, d2);
    for (const d of opts(pick)) { g.parts[pick] = { id: d.id, cond: 1 }; n += walk(g, d2); delete g.parts[pick]; }
    return n;
  }
}
/** Çalışan rastgele kurulum (katalog kipi). */
export function randomBuild(plat: string, rnd: () => number = Math.random): GunState {
  for (let t = 0; t < 120; t++) {
    const g = empty(plat), done = new Set<string>();
    for (let guard = 0; guard < 24; guard++) {
      const s = slotsOf(g), k = Object.keys(s).find(x => !done.has(x)); if (!k) break; done.add(k);
      const o = optionsFor(k, s[k]!); if (o.length && (PLATFORMS[plat].req.includes(k as Slot) || rnd() < .8)) g.parts[k] = { id: o[Math.floor(rnd() * o.length)].id, cond: 1 };
    }
    if (!issues(g).length) return g;
  }
  return empty(plat);
}

export type Goal = 'quiet' | 'accurate' | 'light';
export interface Move { key: string; id: string | null /*null: sök*/; uid?: number; cond: number }
export interface Plan { goal: Goal; moves: Move[]; gun: GunState; before: number; after: number }
const measure = (g: GunState, goal: Goal): number => {
  if (isMelee(g)) { const m = meleeStat(g); return goal === 'light' ? m.w : goal === 'accurate' ? -(m.dmg[0] + m.dmg[1]) / 2 / m.swing : m.swing; }
  const s = gunStat(g); return goal === 'quiet' ? s.noise : goal === 'accurate' ? s.moa : s.w;
};
interface Node { g: GunState; moves: Move[]; pool: { id: string; cond: number; uid?: number }[]; score: number }
/** Demet araması: her adım tek takma/sökme; ara durumlar (kalibre uyumsuzluğu gibi) cezalı ama yasak değil. */
export function suggest(g0: GunState, own: Owned[], skill: number, goal: Goal): Plan | null {
  const broken0 = issues(g0).length, base = measure(g0, goal), melee = isMelee(g0);
  const canPull = (id: string) => !lacks(PARTS[id], own, skill, true).length;
  const score = (g: GunState, n: number) => { let v = measure(g, goal) / Math.max(.01, Math.abs(base)) + issues(g).length * .6 + n * .004; if (!melee) { const s = gunStat(g); v += s.recoil * .012 - s.ergo * .0006; } return v; };
  const sig = (g: GunState) => Object.keys(g.parts).sort().map(k => k + g.parts[k].id).join();
  const start: Node = { g: g0, moves: [], pool: partsOf(own).filter(o => !lacks(PARTS[o.it.id], own, skill).length).map(o => ({ id: o.it.id, cond: o.it.cond, uid: o.it.uid })), score: score(g0, 0) };
  const seen = new Set([sig(g0)]); let beam: Node[] = [start], best = start;
  for (let depth = 0; depth < 9 && beam.length; depth++) {
    const nx: Node[] = [];
    const push = (s: Node, k: string, i: number) => {
      const p = i < 0 ? null : s.pool[i], r = swapped(s.g, k, p), h = sig(r.gun); if (seen.has(h)) return; seen.add(h);
      const pool = s.pool.filter((_, j) => j !== i); for (const q of [k, ...r.drops]) if (s.g.parts[q]) pool.push({ ...s.g.parts[q] });
      const moves = [...s.moves, { key: k, id: p?.id ?? null, uid: p?.uid, cond: p?.cond ?? 1 }]; nx.push({ g: r.gun, moves, pool, score: score(r.gun, moves.length) });
    };
    for (const s of beam) {
      const ids = new Set<string>(), sl = slotsOf(s.g);
      s.pool.forEach((p, i) => { if (ids.has(p.id)) return; ids.add(p.id); const d = PARTS[p.id]; for (const k in sl) if (k.replace('2', '') === d.slot && sl[k]!.includes(d.mount)) { const old = s.g.parts[k]; if (old?.id !== p.id && (!old || canPull(old.id))) push(s, k, i); } });
      if (goal === 'light') for (const k in s.g.parts) if (!PLATFORMS[s.g.plat].req.includes(k as Slot) && k !== 'stock' && k !== 'grip' && k !== 'head' && canPull(s.g.parts[k].id)) push(s, k, -1);
    }
    nx.sort((a, b) => a.score - b.score); beam = nx.slice(0, 36);
    for (const s of beam) if (issues(s.g).length <= broken0 && s.score < best.score - 1e-6) best = s;
  }
  const after = measure(best.g, goal);
  return best.moves.length && after < base - 1e-3 ? { goal, moves: best.moves, gun: cloneGun(best.g), before: base, after } : null;
}
