import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MarketId } from '../core/types.ts';
import { MARKETS, MARKET_IDS } from '../core/markets.ts';
import { rsi, sma } from '../core/indicators.ts';
import { stats } from '../core/stats.ts';
import { loadHistory, loadLine } from './history.ts';
import { pct, run } from './study.ts';

/** The bot as it ships, against holding its whole share list, the main index, and (for Istanbul) the dollar. */
const from = process.argv.find(a => a.startsWith('--from='))?.slice(7) ?? '2017-01-01', to = new Date().toISOString().slice(0, 10);
if (!/^20\d\d-\d\d-\d\d$/.test(from) || from < '2007-01-01') { console.error('Use --from=YYYY-MM-DD, 2007-01-01 or later.'); process.exit(1); }
const lead = `${+from.slice(0, 4) - 2}${from.slice(4)}`;
console.log('Downloading prices...');
try {
  const [data, dollar, ...index] = await Promise.all([loadHistory(lead), loadLine('TRY=X', 'Europe/London', from), ...MARKET_IDS.map(id => loadLine(MARKETS[id].index.yahoo, MARKETS[id].tz, from))]);
  const change = (l: { c: number }[]) => l[l.length - 1].c / l[0].c - 1;
  const fall = (l: { c: number }[]) => { let p = 0, d = 0; for (const x of l) { p = Math.max(p, x.c); d = Math.max(d, 1 - x.c / p); } return d; };
  const record: Record<string, object> = {};
  const rows: Record<string, object> = {}, saved: Record<string, object> = {};
  await Promise.all(MARKET_IDS.map(async (id: MarketId, i) => {
    const { stats: s, curve, locks } = await run(data, id, from, to);
    // The curve starts at the first close, so the check recomputes both sides from exactly these points.
    const line = (k: 'equity' | 'hold') => { const x = stats(curve.slice(1).map(p => ({ d: p.d, equity: p[k], hold: p[k] })), [], curve[0][k]); return { maxDd: x.maxDd, sharpe: x.sharpe }; };
    // One point a month, as growth of 1, for the dashboard's track record.
    record[id] = { fall: s.maxDd, holdFall: s.holdDd, index: change(index[i]), indexFall: fall(index[i]), indexName: MARKETS[id].index.name,
      points: curve.filter((p, k) => !k || curve[k + 1]?.d.slice(0, 7) !== p.d.slice(0, 7)).map(p => [p.d, +(p.equity / MARKETS[id].startCash).toFixed(4), +(p.hold / MARKETS[id].startCash).toFixed(4)]) };
    const [sym, bars] = [...data[id]][0], price = bars.map(b => b.c);
    saved[MARKETS[id].name] = { days: curve.map(p => p.d), bot: curve.map(p => p.equity), hold: curve.map(p => p.hold), stats: { bot: line('equity'), hold: line('hold') }, priceSym: sym, priceDays: bars.map(b => b.d), price, sma200: sma(price, 200), rsi14: rsi(price, 14) };
    rows[MARKETS[id].name] = {
      from: curve[0].d, to: curve[curve.length - 1].d, bot: pct(s.ret), 'hold the list': pct(s.hold), [`index`]: pct(change(index[i])), 'bot a year': pct(s.cagr),
      'worst fall': `${(s.maxDd * 100).toFixed(0)}%`, 'list fell': `${(s.holdDd * 100).toFixed(0)}%`, 'index fell': `${(fall(index[i]) * 100).toFixed(0)}%`, trades: s.trades, won: `${(s.winRate * 100).toFixed(0)}%`, 'times locked': locks,
      ...(id === 'BIST' && { 'bot in dollars': pct((1 + s.ret) / (1 + change(dollar)) - 1) }),
    };
  }));
  console.table(rows);
  if (process.argv.includes('--save')) {
    const dir = join(import.meta.dirname, '../../data'); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'backtest.json'), JSON.stringify(saved)); 
    if (from === '2017-01-01') writeFileSync(join(import.meta.dirname, '../web/record.json'), `{\n${MARKET_IDS.map(id => `"${id}": ${JSON.stringify(record[id])}`).join(',\n')}\n}\n`);
    console.log('Saved data/backtest.json for tools/check_with_gs_quant.py.');
  }
  console.log('Costs and slippage are included, dividends are not. Each day the bot could only pick from the shares most traded at that time.');
  console.log('A tripped safety lock is assumed to be reviewed and released after 10 sessions.');
} catch (e: any) { console.error(e.message); process.exit(1); }
