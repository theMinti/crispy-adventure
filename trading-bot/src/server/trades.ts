import type { ClosedTrade, MarketId } from '../core/types.ts';
import { MARKETS, MARKET_IDS } from '../core/markets.ts';
import { nameOf } from '../core/universe.ts';

/** Closed trades as plain rows for the trade explorer. Money stays in each market's own currency. */
export const tradeRows = (all: Record<MarketId, ClosedTrade[]>) => MARKET_IDS.flatMap(id => all[id].map(t => ({
  Market: MARKETS[id].name, Share: t.sym, Company: nameOf(id, t.sym), Bought: t.opened, Sold: t.closed, Year: t.closed.slice(0, 4),
  'Days held': Math.round((Date.parse(t.closed) - Date.parse(t.opened)) / 864e5), 'Bought at': t.entry, 'Sold at': t.exit, Quantity: t.qty,
  'Result %': +(t.pnlPct * 100).toFixed(2), 'Result, local money': Math.round(t.pnl), 'Won %': t.pnl > 0 ? 100 : 0, Trades: 1,
  'Why it sold': t.reason, Verdict: t.verdict,
})));
