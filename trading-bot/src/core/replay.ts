import type { Bar, BotEvent, Executor, MarketId } from './types.ts';
import { MARKETS, MARKET_IDS, type Market } from './markets.ts';
import { Book, PaperExecutor, PLAN, type Plan } from './book.ts';
import { listOn, type Lists } from './universe.ts';
import { WARMUP } from './strategy.ts';

/** Sessions of history the plan needs before its first decision. */
export const LEAD = 260;

export type History = Map<string, Bar[]>;

/** Runs both books over daily history, one calendar day at a time. */
export class Replay {
  books: Record<MarketId, Book>;
  days: string[];
  i: number;
  events: BotEvent[] = [];
  private index: Record<MarketId, Map<string, Map<string, number>>>;

  constructor(readonly data: Record<MarketId, History>, private opt: {
    lists?: Record<MarketId, Lists>; plans?: Record<MarketId, Plan>; from?: string; costs?: number; makeExec?: (m: Market) => Executor;
  } = {}) {
    this.books = Object.fromEntries(MARKET_IDS.map(id => {
      const k = opt.costs ?? 1, m = { ...MARKETS[id], fee: MARKETS[id].fee * k, slip: MARKETS[id].slip * k };
      const b = new Book(m, (opt.makeExec ?? (m => new PaperExecutor(m)))(m), undefined, 10, opt.plans?.[id] ?? PLAN);
      b.onEvent = e => { this.events.push(e); if (this.events.length > 400) this.events.splice(0, 200); };
      return [id, b];
    })) as Record<MarketId, Book>;
    this.index = Object.fromEntries(MARKET_IDS.map(id =>
      [id, new Map([...data[id]].map(([s, b]) => [s, new Map(b.map((x, i) => [x.d, i]))]))])) as typeof this.index;
    this.days = [...new Set(MARKET_IDS.flatMap(id => [...data[id].values()].flatMap(b => b.map(x => x.d))))].sort();
    this.i = opt.from ? this.days.findIndex(d => d >= opt.from!) : Math.min(WARMUP, this.days.length);
  }
  get done() { return this.i >= this.days.length; }

  members(id: MarketId, day: string): Set<string> { return new Set(this.opt.lists ? listOn(this.opt.lists[id], day) : this.data[id].keys()); }

  /** History up to and including `day` for the current list, plus anything still held or followed. */
  upTo(id: MarketId, day: string): History {
    const out: History = new Map(), s = this.books[id].s;
    const want = this.members(id, day);
    for (const k of [...Object.keys(s.positions), ...s.pending.map(o => o.sym), ...Object.values(s.shadow.open).map(t => t.sym), ...s.shadow.queued.map(q => q.sym)]) want.add(k);
    for (const sym of want) {
      const bars = this.data[id].get(sym); if (!bars) continue;
      let n = this.index[id].get(sym)!.get(day);
      if (n == null) { n = bars.findLastIndex(b => b.d <= day); if (n < 0) continue; }
      out.set(sym, bars.slice(Math.max(0, n - 299), n + 1));
    }
    return out;
  }

  async step(): Promise<boolean> {
    if (this.done) return false;
    const day = this.days[this.i++];
    for (const id of MARKET_IDS) {
      const hist = this.upTo(id, day), book = this.books[id];
      const today = new Map([...hist].flatMap(([s, h]) => (h[h.length - 1].d === day ? [[s, h[h.length - 1]] as const] : [])));
      if (!today.size) continue; // this exchange was closed
      const prev = new Map([...hist].flatMap(([s, h]) => (h.length > 1 ? [[s, h[h.length - 2].c] as const] : [])));
      const opens = new Map([...today].map(([s, b]) => [s, b.o]));
      const closes = new Map([...today].map(([s, b]) => [s, b.c]));
      book.beginDay(day);
      await book.fillPending(opens, prev);
      await book.checkStops(s => { const b = today.get(s); return b && { open: b.o, low: b.l }; }, prev);
      book.mark(closes);
      const members = this.members(id, day);
      book.record(day, new Map([...hist].flatMap(([s, h]) => (members.has(s) ? [[s, h[h.length - 1].c] as const] : []))));
      book.endDay(day, hist, members);
    }
    return true;
  }
}
