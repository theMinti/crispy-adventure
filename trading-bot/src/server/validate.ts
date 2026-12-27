import type { Bar, MarketId, Setup } from '../core/types.ts';
import { MARKETS, MARKET_IDS } from '../core/markets.ts';
import { WARMUP, evaluate } from '../core/strategy.ts';
import { openTrade, stepTrade } from '../core/shadow.ts';
import { expectedMaxSharpe, probabilisticSharpe } from '../core/luck.ts';
import { synthetic } from '../core/synthetic.ts';
import { loadHistory } from './history.ts';

/**
 * Tests each setup on its own, before position limits, sizing or regimes.
 * The rules are fixed, so there is no training step. Folds check that results hold up across periods,
 * and trades that straddle two folds are dropped so one trade can't count twice.
 */
const FOLD = 126, SETUPS: Setup[] = ['breakout', 'dip'];
interface Outcome { r: number; r2: number; exit: number }
interface Trade extends Outcome { i: number; day: string; sym: string }

const fake = process.argv.includes('--synthetic');
const data = fake ? { BIST: synthetic('BIST', 1500), US: synthetic('US', 1500) } : await loadHistory('10y').catch(e => { console.error(e.message); process.exit(1); });

/** What would have happened buying at the open after day i. Null if the trade is still open at the end. */
function outcome(id: MarketId, sym: string, b: Bar[], i: number, setup: Setup, stopDist: number): Outcome | null {
  const m = MARKETS[id], out = [1, 2].map(cost => {
    const t = openTrade(m, sym, setup, stopDist, b[i + 1], cost);
    for (let j = i + 1; j < b.length; j++) { const r = stepTrade(m, t, b.slice(Math.max(0, j - 299), j + 1), cost); if (r != null) return { r, j }; }
    return null;
  });
  return out[0] && out[1] && { r: out[0].r, r2: out[1].r, exit: out[0].j };
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
const corr = (a: number[], b: number[]) => { const x = mean(a), y = mean(b), s = (f: (i: number) => number) => a.reduce((t, _, i) => t + f(i), 0); return s(i => (a[i] - x) * (b[i] - y)) / Math.sqrt(s(i => (a[i] - x) ** 2) * s(i => (b[i] - y) ** 2)); };
let seed = 1; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const rows: Record<string, Record<string, string | number>> = {}, months = new Map<string, Map<string, number>>();
const raw: { key: string; x: number[] }[] = [];
for (const id of MARKET_IDS) {
  const days = [...new Set([...data[id].values()].flatMap(b => b.map(x => x.d)))].sort(), at = new Map(days.map((d, i) => [d, i]));
  for (const setup of SETUPS) {
    const trades: Trade[] = [], pools: number[][] = [], hits: number[] = [];
    for (const [sym, b] of data[id]) {
      let free = 0, n = 0; const pool: number[] = [];
      for (let i = WARMUP - 1; i < b.length - 1; i++) {
        const v = evaluate(b.slice(Math.max(0, i - 299), i + 1)); if (!v?.trendUp) continue;
        const signal = v.entry?.setup === setup && i >= free, sample = i % 3 === 0; // every third uptrend day is plenty for the random pool
        if (!signal && !sample) continue;
        const o = outcome(id, sym, b, i, setup, 2.5 * v.atr); if (!o) continue;
        if (sample) pool.push(o.r);
        if (signal) { trades.push({ ...o, i, day: b[i + 1].d, sym }); free = o.exit; n++; }
      }
      pools.push(pool); hits.push(n);
    }
    // Same shares, same number of trades, same exits, random entry days.
    const got = mean(trades.map(t => t.r)); let beat = 0; const DRAWS = 2000;
    for (let k = 0; k < DRAWS; k++) {
      let sum = 0, n = 0;
      pools.forEach((p, s) => { if (p.length) for (let q = 0; q < hits[s]; q++) { sum += p[Math.floor(rand() * p.length)]; n++; } });
      if (sum / n >= got) beat++;
    }
    const folds: number[][] = [];
    for (const t of trades) {
      const a = Math.floor((at.get(t.day)! - WARMUP) / FOLD), z = Math.floor((at.get(data[id].get(t.sym)![t.exit].d)! - WARMUP) / FOLD);
      if (a === z) (folds[a] ??= []).push(t.r);
    }
    const used = folds.filter(f => f?.length >= 3), good = used.filter(f => mean(f) > 0).length / (used.length || 1);
    const mo = new Map<string, number>(); for (const t of trades) mo.set(t.day.slice(0, 7), (mo.get(t.day.slice(0, 7)) ?? 0) + t.r);
    const key = `${MARKETS[id].name}, ${setup}`; months.set(key, mo); raw.push({ key, x: trades.map(t => t.r) });
    rows[key] = {
      trades: trades.length, 'average R': got.toFixed(3), 'at 2x costs': mean(trades.map(t => t.r2)).toFixed(3),
      'periods in profit': `${Math.round(good * 100)}% of ${used.length}`, 'random entry': mean(pools.flat()).toFixed(3), 'random did as well': `${((100 * beat) / DRAWS).toFixed(1)}%`,
      gates: [mean(trades.map(t => t.r2)) > 0 ? '' : 'costs', good >= 0.7 ? '' : 'periods', beat / DRAWS < 0.05 ? '' : 'luck'].filter(Boolean).join(', ') || 'all passed',
    };
  }
}
const sr = raw.map(t => { const mu = mean(t.x); return mu / Math.sqrt(mean(t.x.map(v => (v - mu) ** 2))); }), avg = mean(sr);
const hurdle = expectedMaxSharpe(sr.length, Math.sqrt(sr.reduce((a, s) => a + (s - avg) ** 2, 0) / (sr.length - 1)));
raw.forEach(t => { rows[t.key]['real after 4 tries'] = `${(100 * probabilisticSharpe(t.x, hurdle)).toFixed(0)}%`; });

console.log(fake ? '\nINVENTED PRICES. This checks the code, not the strategy.\n' : '\nReal daily prices, 10 years. R is profit divided by the amount risked.\n');
console.table(rows);
for (const id of MARKET_IDS) {
  const [a, b] = SETUPS.map(s => months.get(`${MARKETS[id].name}, ${s}`)!), k = [...new Set([...a.keys(), ...b.keys()])];
  console.log(`${MARKETS[id].name}: the two setups' monthly results have a correlation of ${corr(k.map(x => a.get(x) ?? 0), k.map(x => b.get(x) ?? 0)).toFixed(2)} (below 0.35 is good).`);
}
console.log('Gates: "costs" means it loses money when costs double, "periods" that under 70% of half-years were profitable, "luck" that random entries did as well at least 5% of the time.');
