import type { Bar, MarketId } from '../core/types.ts';
import type { History } from '../core/replay.ts';
import { MARKETS, MARKET_IDS, localClock } from '../core/markets.ts';
import { LISTS, repairJumps } from '../core/universe.ts';
import { fetchChart, pool } from './yahoo.ts';

/** Daily history for every share that was on a list since `from`, without today's unfinished bar. */
export async function loadHistory(from: string): Promise<Record<MarketId, History>> {
  const out = {} as Record<MarketId, History>;
  await Promise.all(MARKET_IDS.map(async id => {
    const m = MARKETS[id], today = localClock(m.tz, new Date()).day;
    const live = LISTS[id].filter((l, i) => !LISTS[id][i + 1] || LISTS[id][i + 1].from > from), syms = [...new Set(live.flatMap(l => l.syms))];
    const res = await pool(syms, 4, s => fetchChart(m.yahoo(s), m.tz, from));
    const bad = res.flatMap((r, i) => (r.status === 'rejected' ? [`${syms[i]}: ${r.reason.message}`] : []));
    // Quietly dropping shares would bring back the very bias the lists remove.
    if (bad.length) throw new Error(`Could not download prices for ${m.name}.\n  ${bad.join('\n  ')}`);
    out[id] = new Map(res.map((r, i) => {
      const bars = (r as PromiseFulfilledResult<{ bars: Bar[] }>).value.bars.filter(b => b.d < today);
      return [syms[i], repairJumps(bars, m.limit).bars];
    }));
  }));
  return out;
}
/** Closing prices of an index or currency pair. */
export async function loadLine(yahoo: string, tz: string, from: string): Promise<{ d: string; c: number }[]> { return (await fetchChart(yahoo, tz, from)).bars; }
