import type { Bar, BotEvent, ClosedTrade, CurvePoint, Level, MarketId, Order, Position, Regime, Setup } from './types.ts';
import type { Book } from './book.ts';
import { stats, type Stats } from './stats.ts';
import { evaluate } from './strategy.ts';
import { RISK } from './book.ts';
import { standing } from './shadow.ts';

export const SPAN = 90;
export type Mode = 'demo' | 'replay' | 'paper';
export interface SymbolView { sym: string; name: string; last: number; chg: number; line: number[]; days: string[]; state: 'held' | 'queued' | 'uptrend' | 'resting' }
export interface MarketView {
  id: MarketId; equity: number; start: number; cash: number; dayPnl: number; day: string; open: boolean | null;
  paused: boolean; blocked: string | null; positions: Position[]; pending: Order[]; curve: CurvePoint[];
  trades: ClosedTrade[]; stats: Stats; symbols: SymbolView[]; broker: string;
  level: Level; regime: Regime; locked: boolean;
  /** Share of full size each setup may use now, and why. */
  setups: { setup: Setup; size: number; why: string | null; tested: number; meanR: number }[];
}
export interface Snapshot { mode: Mode; source: string; synthetic: boolean; stepMs: number; running: boolean; markets: Record<MarketId, MarketView>; events: BotEvent[]; warning: string | null }

export function viewMarket(book: Book, hist: Map<string, Bar[]>, open: boolean | null, broker: string, live?: Map<string, number>): MarketView {
  const { s, m } = book;
  return {
    level: s.level, regime: s.regime, locked: !!s.locked,
    setups: (['breakout', 'dip'] as const).map(setup => { const a = book.allowance(setup), t = standing(s.shadow.r[setup]); return { setup, size: a.risk / RISK.perTrade, why: a.why, tested: t.n, meanR: t.mean }; }),
    id: m.id, equity: book.equity, start: m.startCash, cash: s.cash, dayPnl: book.equity - s.dayStart, day: s.day, open, broker,
    paused: s.paused, blocked: book.blocked, positions: Object.values(s.positions), pending: s.pending,
    curve: s.curve.slice(-500), trades: s.trades.slice(-30).reverse(), stats: stats(s.curve, s.trades, m.startCash),
    symbols: m.symbols.flatMap(({ sym, name }) => {
      const h = hist.get(sym);
      if (!h || h.length < 2) return [];
      const tail = h.slice(-SPAN), line = tail.map(b => b.c), q = live?.get(sym);
      const prev = h[h.length - 2].c;
      if (q != null) line[line.length - 1] = q;
      const last = line[line.length - 1];
      const state = s.positions[sym] ? 'held' : s.pending.some(o => o.sym === sym) ? 'queued' : evaluate(h)?.trendUp ? 'uptrend' : 'resting';
      return [{ sym, name, last, chg: last / prev - 1, line, days: tail.map(b => b.d), state } as SymbolView];
    }),
  };
}
