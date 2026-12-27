import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { MarketId } from '../core/types.ts';
import { PLAN, PLANS } from '../core/book.ts';
import { MARKET_IDS } from '../core/markets.ts';
import { expectedMaxSharpe, probabilisticSharpe } from '../core/luck.ts';
import { loadHistory } from './history.ts';
import { label, pct, run } from './study.ts';

/**
 * Every plan on two periods: 2007 to 2016, used to choose, and 2017 on, used to check the choice.
 * Then three doubts about the chosen plan: double costs, random picks, and whether it truly beats holding.
 */
const PERIODS = [['2007-01-01', '2016-12-31'], ['2017-01-01', new Date().toISOString().slice(0, 10)]] as const, DRAWS = 40;

/** Monthly return over holding the whole list, so lira inflation cancels out. */
const lead = (curve: { d: string; equity: number; hold: number }[]) => {
  const ends = curve.filter((p, i) => curve[i + 1]?.d.slice(0, 7) !== p.d.slice(0, 7));
  return ends.slice(1).map((p, i) => p.equity / ends[i].equity - p.hold / ends[i].hold);
};
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length, sd = (x: number[]) => { const m = mean(x); return Math.sqrt(mean(x.map(v => (v - m) ** 2))); };

if (!isMainThread) {
  const { data, id, from, to, seeds } = workerData, out: any = {};
  if (seeds) out.random = await Promise.all((seeds as number[]).map(async seed => {
    let s = seed; const rank = () => (s = (s * 48271) % 2147483647) / 2147483647;
    return (await run(data, id, from, to, { ...PLAN, rank })).stats.ret;
  }));
  else {
    const all = await Promise.all(Object.entries(PLANS).map(async ([name, plan]) => ({ name, ...(await run(data, id, from, to, plan)) })));
    out.rows = all.map(({ name, stats: s, locks }) => ({ name, ret: s.ret, hold: s.hold, dd: s.maxDd, sharpe: s.sharpe, trades: s.trades, locks }));
    const monthly = all.map(a => lead(a.curve)), sr = monthly.map(m => mean(m) / sd(m));
    out.beats = probabilisticSharpe(monthly[Object.keys(PLANS).indexOf('leaders')], expectedMaxSharpe(sr.length, sd(sr)));
    out.double = (await run(data, id, from, to, PLAN, 2)).stats.ret;
  }
  parentPort!.postMessage(out);
} else {
  console.log('Downloading 20 years of prices, then testing. This takes a minute or two.');
  const data = await loadHistory('2005-01-01').catch(e => { console.error(e.message); process.exit(1); });
  const work = (w: object) => new Promise<any>((ok, no) => { const t = new Worker(new URL(import.meta.url), { workerData: { data, ...w }, execArgv: process.execArgv }); t.once('message', ok); t.once('error', no); });
  const jobs = MARKET_IDS.flatMap(id => PERIODS.map(([from, to]) => ({ id, from, to })));
  const main = await Promise.all(jobs.map(work));
  const half = (k: number) => Array.from({ length: DRAWS / 2 }, (_, i) => 1000 * (k * DRAWS / 2 + i + 1) + 7);
  const luck = await Promise.all(MARKET_IDS.flatMap(id => [0, 1].map(k => work({ id, from: PERIODS[1][0], to: PERIODS[1][1], seeds: half(k) }))));
  const title: Record<string, string> = { adaptive: 'Breakouts and dips (previous bot)', breakouts: 'Breakouts only', leaders: 'Leaders (in use)', leadersNoBreaker: 'Leaders, no safety lights', leadersAlways: 'Leaders, no lights, never in cash' };
  jobs.forEach((j, i) => {
    console.log(`\n${label(j.id as MarketId)}, ${j.from.slice(0, 4)} to ${j.to.slice(0, 4)}. Holding the whole list: ${pct(main[i].rows[0].hold)}`);
    console.table(Object.fromEntries(main[i].rows.map((r: any) => [title[r.name], { return: pct(r.ret), 'worst fall': `${(r.dd * 100).toFixed(0)}%`, Sharpe: r.sharpe.toFixed(2), trades: r.trades, 'times locked': r.locks }])));
  });
  console.log('\nThe strategy in use, 2017 on:');
  console.table(Object.fromEntries(MARKET_IDS.map((id, i) => {
    const m = main[i * 2 + 1], got = m.rows.find((r: any) => r.name === 'leaders').ret, rnd = [...luck[i * 2].random, ...luck[i * 2 + 1].random].sort((a, b) => a - b);
    return [label(id), { return: pct(got), 'at double costs': pct(m.double), 'random picks, typical': pct(rnd[rnd.length >> 1]), 'random did as well': `${rnd.filter(x => x >= got).length} of ${rnd.length}`, 'chance it truly beats holding': `${Math.round(m.beats * 100)}%` }];
  })));
  console.log('Random picks follow the same rules but choose shares by lot instead of by strength.');
}
