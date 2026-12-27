import { MARKETS, MARKET_IDS } from '../core/markets.ts';
import { Replay } from '../core/replay.ts';
import { stats } from '../core/stats.ts';
import { synthetic } from '../core/synthetic.ts';
import { loadHistory } from './history.ts';

const fake = process.argv.includes('--synthetic');
const range = process.argv.find(a => a.startsWith('--range='))?.slice(8) ?? '10y';
const data = fake ? { BIST: synthetic('BIST', 1500), US: synthetic('US', 1500) } : await loadHistory(range).catch(e => { console.error(e.message); process.exit(1); });
const r = new Replay(data);
while (await r.step());

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(fake ? '\nINVENTED PRICES. This checks the code, not the strategy.\n' : `\nReal daily prices, ${range}\n`);
console.table(Object.fromEntries(MARKET_IDS.map(id => {
  const b = r.books[id], s = stats(b.s.curve, b.s.trades, MARKETS[id].startCash);
  return [MARKETS[id].name, {
    from: b.s.curve[0]?.d, to: b.s.curve.at(-1)?.d, 'bot return': pct(s.ret), 'buy and hold': pct(s.hold), 'bot per year': pct(s.cagr),
    'bot worst fall': pct(s.maxDd), 'hold worst fall': pct(s.holdDd), Sharpe: s.sharpe.toFixed(2), trades: s.trades, wins: pct(s.winRate), 'profit factor': s.profitFactor.toFixed(2),
  }];
})));
console.log('Costs and slippage included. Dividends are not. The share list was picked today, which flatters any backtest.');
console.log('Lira returns are not adjusted for inflation or the exchange rate.');
