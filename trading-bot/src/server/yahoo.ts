import type { Bar } from '../core/types.ts';
import { localClock } from '../core/markets.ts';

export interface Split { day: string; ratio: number }
export interface Chart { bars: Bar[]; price: number; at: number; splits: Split[]; name?: string }

// Every share on an exchange has the same bar times, so each one is converted once.
const dates = new Map<string, string>();
const dateOf = (tz: string, t: number) => { const k = tz + t; let d = dates.get(k); if (!d) dates.set(k, d = localClock(tz, new Date(t * 1000)).day); return d; };

/** Parses Yahoo's chart response. The last bar may still be forming if the exchange is open. */
export function parseChart(json: any, tz: string): Chart {
  const r = json?.chart?.result?.[0];
  if (!r?.meta) throw new Error(json?.chart?.error?.description ?? 'unexpected response from Yahoo');
  const q = r.indicators?.quote?.[0] ?? {}, bars: Bar[] = [];
  (r.timestamp ?? []).forEach((t: number, i: number) => {
    const [o, h, l, c] = [q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i]];
    if (![o, h, l, c].every(x => Number.isFinite(x) && x > 0)) return; // Yahoo leaves gaps as null
    const bar = { d: dateOf(tz, t), o, h, l, c, v: q.volume?.[i] ?? 0 };
    if (bars[bars.length - 1]?.d === bar.d) bars[bars.length - 1] = bar; else bars.push(bar);
  });
  const splits = Object.values<any>(r.events?.splits ?? {})
    .map(s => ({ day: localClock(tz, new Date(s.date * 1000)).day, ratio: s.numerator / s.denominator }))
    .filter(s => Number.isFinite(s.ratio) && s.ratio > 0);
  return { bars, price: r.meta.regularMarketPrice, at: r.meta.regularMarketTime * 1000, splits, ...(r.meta.longName && { name: r.meta.longName }) };
}

/** Unofficial, free endpoint meant for personal use. BIST prices arrive about 15 minutes late. */
export async function fetchChart(symbol: string, tz: string, range: string): Promise<Chart> {
  // A date such as 2015-01-01 fetches everything since then. Otherwise a Yahoo range such as 2y.
  const span = /^\d{4}-/.test(range) ? `period1=${Date.parse(range) / 1000}&period2=${Math.floor(Date.now() / 1000)}` : `range=${range}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${span}&interval=1d&events=split`;
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`Yahoo answered ${res.status} for ${symbol}`);
      return parseChart(await res.json(), tz);
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise(r => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(items.length);
  let k = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (k < items.length) { const i = k++; [out[i]] = await Promise.allSettled([fn(items[i])]); }
  }));
  return out;
}
