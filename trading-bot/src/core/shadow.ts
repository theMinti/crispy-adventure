import type { Bar, Position, Setup } from './types.ts';
import { roundTick, type Market } from './markets.ts';
import { evaluate, shouldExit, trailStop } from './strategy.ts';

/** A trade that is followed but never given money. Results are in R: profit divided by the amount risked. */
export interface ShadowTrade extends Position { costs: number; leaving: string | null }
export interface ShadowState { open: Record<string, ShadowTrade>; queued: { sym: string; setup: Setup; stopDist: number }[]; r: Record<Setup, number[]>; day: string }
export const emptyShadow = (): ShadowState => ({ open: {}, queued: [], r: { breakout: [], dip: [], leader: [] }, day: '' });

export function openTrade(m: Market, sym: string, setup: Setup, stopDist: number, bar: Bar, costMult = 1): ShadowTrade {
  const price = roundTick(m, bar.o * (1 + m.slip * costMult), 'buy');
  return { sym, setup, qty: 1, entry: price, stop: price - stopDist, last: price, opened: bar.d, heldBars: 0, fees: 0, risk: stopDist, costs: price * m.fee * costMult, leaving: null, high: price, low: price, regime: 'trend' };
}

/** Moves a followed trade forward by the newest bar. Returns its result in R once it closes. */
export function stepTrade(m: Market, t: ShadowTrade, h: Bar[], costMult = 1): number | null {
  const b = h[h.length - 1];
  const close = (ref: number) => {
    const p = roundTick(m, ref * (1 - m.slip * costMult), 'sell');
    return (p - t.entry - t.costs - p * m.fee * costMult) / t.risk;
  };
  if (t.leaving) return close(b.o);
  if (b.l <= t.stop) return close(Math.min(b.o, t.stop));
  t.heldBars++; t.last = b.c;
  t.stop = trailStop(h, t);
  t.leaving = shouldExit(h, t)?.reason ?? null;
  return null;
}

/** Follows every signal on every share, including the ones the account skips. */
export function stepShadow(s: ShadowState, m: Market, day: string, hist: Map<string, Bar[]>, members: ReadonlySet<string> = new Set(hist.keys())) {
  if (day <= s.day) return;
  s.day = day;
  const today = (sym: string) => { const h = hist.get(sym); return h?.length && h[h.length - 1].d === day ? h : null; };
  for (const q of s.queued) { const h = today(q.sym); if (h) s.open[`${q.sym} ${q.setup}`] ??= openTrade(m, q.sym, q.setup, q.stopDist, h[h.length - 1]); }
  s.queued = [];
  for (const [k, t] of Object.entries(s.open)) {
    const h = today(t.sym); if (!h) continue;
    const r = stepTrade(m, t, h);
    if (r != null) { delete s.open[k]; s.r[t.setup].push(r); if (s.r[t.setup].length > 400) s.r[t.setup].shift(); }
  }
  for (const sym of members) {
    const h = today(sym), e = h && evaluate(h)?.entry;
    if (e && !s.open[`${sym} ${e.setup}`]) s.queued.push({ sym, setup: e.setup, stopDist: e.stopDist });
  }
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
export const PROVEN = 40;
const RECENT = 30;

/**
 * How much of its normal size a setup has earned.
 *  weight: recent results against its own longer record (full from 80%, half from 40%, otherwise nothing).
 *  kelly: a quarter of the Kelly bet, using a cautious (lower 90%) estimate of the edge.
 */
export function standing(r: number[]): { weight: 0 | 0.5 | 1; kelly: number; mean: number; n: number } {
  const mu = mean(r), n = r.length;
  if (n < PROVEN) return { weight: 0.5, kelly: Infinity, mean: mu, n };
  const v = r.reduce((a, x) => a + (x - mu) ** 2, 0) / (n - 1);
  const kelly = Math.max(0, (0.25 * (mu - 1.28 * Math.sqrt(v / n))) / v);
  const base = mean(r.slice(0, -RECENT)), now = mean(r.slice(-RECENT));
  const health = base > 0 ? now / base : now > 0 ? 1 : 0;
  return { weight: health >= 0.8 ? 1 : health >= 0.4 ? 0.5 : 0, kelly, mean: mu, n };
}
