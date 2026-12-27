import type { Bar, Regime, Setup } from './types.ts';

/** Which setups may buy in each kind of market. Fixed up front, not fitted to past returns. */
export const ALLOWED: Record<Regime, Setup[]> = {
  trend: ['breakout', 'dip', 'leader'],
  chop: ['dip', 'leader'],
  storm: ['breakout', 'leader'],
};
export const REGIME_NAME: Record<Regime, string> = { trend: 'steady trend', chop: 'sideways chop', storm: 'stormy' };

export interface Reading { regime: Regime; volPct: number; rising: boolean }

/** Reads the mood of a market from its share list taken as one equal-weight index. `rising`: above its 200-day average. */
export function readMarket(hist: Map<string, Bar[]>): Reading | null {
  const all = [...hist.values()].filter(h => h.length > 60).map(h => h.slice(-274));
  if (!all.length) return null;
  const n = Math.min(...all.map(h => h.length)), ret: number[] = [];
  for (let i = 1; i < n; i++) ret.push(all.reduce((a, h) => { const k = h.length - n + i; return a + h[k].c / h[k - 1].c - 1; }, 0) / all.length);
  const vols: number[] = [];
  for (let i = 20; i <= ret.length; i++) vols.push(Math.sqrt(ret.slice(i - 20, i).reduce((a, r) => a + r * r, 0) / 20));
  const now = vols[vols.length - 1], volPct = (100 * vols.filter(v => v < now).length) / vols.length;
  // Efficiency: how much of the last 20 days' movement went one way. 1 is a straight line, 0 is noise.
  const last = ret.slice(-20), eff = Math.abs(last.reduce((a, r) => a + r, 0)) / (last.reduce((a, r) => a + Math.abs(r), 0) || 1);
  const level: number[] = [1]; for (const r of ret) level.push(level[level.length - 1] * (1 + r));
  const long = level.slice(-200), rising = level[level.length - 1] > long.reduce((a, b) => a + b, 0) / long.length;
  return { rising, regime: volPct >= 80 ? 'storm' : eff >= 0.3 ? 'trend' : 'chop', volPct };
}
