import type { MarketId } from '../core/types.ts';
import type { History } from '../core/replay.ts';
import { MARKETS, MARKET_IDS, localClock } from '../core/markets.ts';
import { fetchChart, pool } from './yahoo.ts';

/** Daily history for both lists, without today's unfinished bar. Fails loudly rather than testing on a partial list. */
export async function loadHistory(range: string): Promise<Record<MarketId, History>> {
  const out = {} as Record<MarketId, History>;
  for (const id of MARKET_IDS) {
    const m = MARKETS[id], today = localClock(m.tz, new Date()).day;
    const res = await pool(m.symbols, 4, s => fetchChart(s.yahoo, m.tz, range));
    const bad = res.flatMap((r, i) => (r.status === 'rejected' ? [`${m.symbols[i].sym}: ${r.reason.message}`] : []));
    if (bad.length) throw new Error(`Could not download prices.\n  ${bad.join('\n  ')}`);
    out[id] = new Map(res.map((r, i) => [m.symbols[i].sym, (r as PromiseFulfilledResult<any>).value.bars.filter((b: any) => b.d < today)]));
  }
  return out;
}
