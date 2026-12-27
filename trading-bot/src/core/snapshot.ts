import type { Bar, BotEvent, ClosedTrade, CurvePoint, Level, MarketId, Order, Position } from './types.ts';
import type { Book } from './book.ts';
import { stats, type Stats } from './stats.ts';
import { momentum } from './strategy.ts';
import { nameOf } from './universe.ts';

export const SPAN = 90;
export type Mode = 'demo' | 'replay' | 'paper';
/** One share in the race. `strength` is null while it is below its own 200-day average. */
export interface Row { sym: string; name: string; last: number; chg: number; strength: number | null; held: boolean; queued: 'buy' | 'sell' | null; line: (number | null)[] }
export interface MarketView {
  id: MarketId; equity: number; start: number; cash: number; day: string; open: boolean | null; broker: string;
  paused: boolean; locked: boolean; level: Level; blocked: string | null; rising: boolean; slots: number; keep: number;
  positions: Position[]; pending: Order[]; curve: CurvePoint[]; trades: ClosedTrade[]; stats: Stats; days: string[]; rows: Row[];
}
export interface Snapshot { mode: Mode; source: string; stepMs: number; running: boolean; progress: number | null; markets: Record<MarketId, MarketView>; events: BotEvent[]; warning: string | null }

export function viewMarket(book: Book, hist: Map<string, Bar[]>, members: ReadonlySet<string>, open: boolean | null, broker: string, live?: Map<string, number>): MarketView {
  const { s, m } = book;
  const days = [...hist.values()].reduce<Bar[]>((a, h) => (h.length && (!a.length || h[h.length - 1].d > a[a.length - 1].d) ? h : a), []).slice(-SPAN).map(b => b.d);
  const rows = [...hist].flatMap(([sym, h]): Row[] => {
    if (h.length < 2 || (!members.has(sym) && !s.positions[sym])) return [];
    const at = new Map(h.slice(-SPAN - 5).map(b => [b.d, b.c])); let was: number | null = null;
    const line = days.map(d => (was = at.get(d) ?? was)), q = live?.get(sym);
    if (q != null && line.length) line[line.length - 1] = q;
    const last = q ?? h[h.length - 1].c, o = s.pending.find(x => x.sym === sym);
    return [{ sym, name: nameOf(m.id, sym), last, chg: last / h[h.length - 2].c - 1, strength: members.has(sym) ? momentum(h) : null, held: !!s.positions[sym], queued: o?.side ?? null, line }];
  }).sort((a, b) => (b.strength ?? -9) - (a.strength ?? -9) || a.sym.localeCompare(b.sym));
  return {
    id: m.id, equity: book.equity, start: m.startCash, cash: s.cash, day: s.day, open, broker, days, rows,
    paused: s.paused, locked: !!s.locked, level: s.level, blocked: book.blocked, rising: s.rising, slots: book.plan.maxOpen, keep: book.plan.maxOpen * 1.5,
    positions: Object.values(s.positions), pending: s.pending, curve: s.curve.slice(-750),
    trades: s.trades.slice(-60).reverse(), stats: stats(s.curve, s.trades, m.startCash),
  };
}
