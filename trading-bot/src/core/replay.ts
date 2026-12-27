import type { Bar, BotEvent, Executor, MarketId } from './types.ts';
import { MARKETS, MARKET_IDS, type Market } from './markets.ts';
import { Book, PaperExecutor } from './book.ts';
import { WARMUP } from './strategy.ts';

export type History = Map<string, Bar[]>;

/** Runs both books over daily history, one calendar day at a time. */
export class Replay {
  books: Record<MarketId, Book>;
  days: string[];
  i: number;
  events: BotEvent[] = [];
  private index: Record<MarketId, Map<string, Map<string, number>>>;

  constructor(readonly data: Record<MarketId, History>, makeExec: (m: Market) => Executor = m => new PaperExecutor(m)) {
    this.books = Object.fromEntries(MARKET_IDS.map(id => {
      const b = new Book(MARKETS[id], makeExec(MARKETS[id]), undefined, 10);
      b.onEvent = e => { this.events.push(e); if (this.events.length > 400) this.events.splice(0, 200); };
      return [id, b];
    })) as Record<MarketId, Book>;
    this.index = Object.fromEntries(MARKET_IDS.map(id =>
      [id, new Map([...data[id]].map(([s, b]) => [s, new Map(b.map((x, i) => [x.d, i]))]))])) as typeof this.index;
    this.days = [...new Set(MARKET_IDS.flatMap(id => [...data[id].values()].flatMap(b => b.map(x => x.d))))].sort();
    this.i = Math.min(WARMUP, this.days.length);
  }
  get done() { return this.i >= this.days.length; }

  /** History of each symbol up to and including `day`. */
  upTo(id: MarketId, day: string): History {
    const out: History = new Map();
    for (const [sym, bars] of this.data[id]) {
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
      book.record(day, new Map([...hist].map(([s, h]) => [s, h[h.length - 1].c])));
      book.endDay(day, hist);
    }
    return true;
  }
}
