import type { ClosedTrade, CurvePoint, MarketId } from '../core/types.ts';
import { MARKETS } from '../core/markets.ts';
import { PLAN, type Plan } from '../core/book.ts';
import { Replay, type History } from '../core/replay.ts';
import { stats, type Stats } from '../core/stats.ts';
import { LISTS } from '../core/universe.ts';

export const pct = (x: number) => `${x < 0 ? '-' : '+'}${Math.abs(x * 100).toLocaleString('en-US', { maximumFractionDigits: Math.abs(x) < 1 ? 1 : 0 })}%`;
const NONE = new Map();

/** One market, one plan, one period, picking only from the share list that was in force on each day. */
export async function run(data: Record<MarketId, History>, id: MarketId, from: string, to: string, plan: Plan = PLAN, costs = 1): Promise<{ curve: CurvePoint[]; trades: ClosedTrade[]; stats: Stats; locks: number }> {
  // Enough earlier history to rank shares on the first day, and nothing after the last.
  const lead = `${+from.slice(0, 4) - 2}${from.slice(4)}`;
  const cut: History = new Map([...data[id]].map(([s, b]) => [s, b.filter(x => x.d >= lead && x.d <= to)]));
  const both = (x: Plan) => ({ BIST: x, US: x });
  const r = new Replay({ BIST: NONE, US: NONE, [id]: cut } as Record<MarketId, History>, { lists: LISTS, from, costs, plans: both(plan) }), b = r.books[id];
  let locks = 0; const was = b.onEvent; b.onEvent = e => { if (/locking/.test(e.text)) locks++; was(e); };
  while (await r.step());
  return { curve: b.s.curve, trades: b.s.trades, stats: stats(b.s.curve, b.s.trades, b.m.startCash), locks };
}
export const label = (id: MarketId) => MARKETS[id].name;
