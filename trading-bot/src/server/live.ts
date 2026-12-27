import { mkdirSync, readFileSync, renameSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bar, BotEvent, MarketId } from '../core/types.ts';
import { MARKETS, MARKET_IDS, inSession, localClock, type Market } from '../core/markets.ts';
import { Book, PaperExecutor, type BookState } from '../core/book.ts';
import { viewMarket, type Snapshot } from '../core/snapshot.ts';
import type { Control, Source } from '../core/session.ts';
import { fetchChart, pool, type Chart } from './yahoo.ts';
import type { AlpacaPaper } from './alpaca.ts';

export type Fetcher = (symbol: string, tz: string, range: string) => Promise<Chart>;

/** The newest day whose bar is final: any earlier day, or today once the close has settled. */
export function lastFinalDay(m: Market, bars: Bar[], now: Date): string | null {
  const c = localClock(m.tz, now);
  return bars.findLast(b => b.d < c.day || (b.d === c.day && c.minutes >= m.close + m.settle))?.d ?? null;
}

/** Trades live quotes with paper money. Polls once a minute and saves its state after every order. */
export class LiveSession implements Source {
  onChange = () => {};
  books = {} as Record<MarketId, Book>;
  events: BotEvent[] = [];
  private hist = { BIST: new Map(), US: new Map() } as Record<MarketId, Map<string, Bar[]>>;
  private quotes = { BIST: new Map(), US: new Map() } as Record<MarketId, Map<string, number>>;
  private open = { BIST: false, US: false } as Record<MarketId, boolean>;
  private loaded: Record<MarketId, string> = { BIST: '', US: '' };
  private warnings = new Map<string, string>();
  private checked = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private dir: string, private alpaca: AlpacaPaper | null, private get: Fetcher = fetchChart) {
    mkdirSync(dir, { recursive: true });
    for (const id of MARKET_IDS) {
      const file = join(dir, `${id}.json`);
      let saved: BookState | undefined;
      try { saved = JSON.parse(readFileSync(file, 'utf8')); }
      catch (e: any) { if (e.code !== 'ENOENT') throw new Error(`${file} is damaged. Fix or move it before starting.`); }
      const b = new Book(MARKETS[id], id === 'US' && alpaca ? alpaca : new PaperExecutor(MARKETS[id]), saved);
      b.persist = () => { writeFileSync(file + '.tmp', JSON.stringify(b.s)); renameSync(file + '.tmp', file); };
      b.onEvent = e => {
        this.events.push(e); if (this.events.length > 400) this.events.splice(0, 200);
        appendFileSync(join(dir, 'journal.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...e }) + '\n');
      };
      this.books[id] = b;
    }
  }

  /** One thing at a time: a button press never lands in the middle of a trading pass. */
  private serial(fn: () => Promise<void> | void) {
    this.queue = this.queue.then(fn).catch(e => { this.warnings.set('bot', String(e.message ?? e)); console.error(e); }).then(() => this.onChange());
    return this.queue;
  }
  start() { const go = () => this.tick().then(() => setTimeout(go, 60_000)); go(); }
  tick(now = new Date()) {
    return this.serial(async () => {
      this.warnings.delete('bot');
      for (const id of MARKET_IDS)
        try { await this.pass(id, now); } catch (e: any) { this.warnings.set(id, `${MARKETS[id].name}: ${e.message}`); console.error(e); }
    });
  }

  private async pass(id: MarketId, now: Date) {
    const m = MARKETS[id], book = this.books[id], clock = localClock(m.tz, now);
    const settled = clock.minutes >= m.close + m.settle, stamp = `${clock.day}${settled ? ' settled' : ''}`;
    const full = this.loaded[id] !== stamp;
    const res = await pool(m.symbols, 4, s => this.get(s.yahoo, m.tz, full ? '2y' : '5d'));
    const failed: string[] = [], fresh = new Map<string, number>(), prev = new Map<string, number>();
    res.forEach((r, i) => {
      const { sym } = m.symbols[i];
      if (r.status === 'rejected') { failed.push(sym); return; }
      const { bars, price, at, splits } = r.value;
      for (const s of splits) book.applySplit(sym, s.day, s.ratio);
      if (full) this.hist[id].set(sym, bars);
      const before = (this.hist[id].get(sym) ?? bars).findLast(b => b.d < clock.day)?.c;
      if (before) prev.set(sym, before);
      if (!(price > 0)) return;
      // A jump this size is far likelier to be an unreported split or a bad price than a real move.
      const cap = m.limit ? m.limit * 1.2 : 0.4;
      if (before && Math.abs(price / before - 1) > cap) { failed.push(`${sym} (odd price)`); return; }
      this.quotes[id].set(sym, price);
      const age = (now.getTime() - at) / 60_000;
      if (age <= m.maxQuoteAge && localClock(m.tz, new Date(at)).day === clock.day) fresh.set(sym, price);
    });
    if (failed.length) this.warnings.set(id, `${m.name}: no usable price for ${failed.join(', ')}. Not trading them.`); else this.warnings.delete(id);
    if (full && !failed.length) this.loaded[id] = stamp;

    // On a holiday the clock says open but no quote is fresh, so nothing trades.
    this.open[id] = inSession(m, now) && fresh.size > 0;

    if (id === 'US' && this.alpaca && !this.checked) { await this.reconcile(); this.checked = true; }

    const evaluate = () => {
      const days = [...this.hist[id].values()].flatMap(b => lastFinalDay(m, b, now) ?? []).sort();
      const day = days[days.length - 1];
      if (!day || day <= book.s.lastEval) return;
      const cut = new Map([...this.hist[id]].map(([s, b]) => [s, b.filter(x => x.d <= day)] as const));
      if (day === clock.day) {
        const closes = new Map([...cut].flatMap(([s, b]) => (b.length ? [[s, b[b.length - 1].c] as const] : [])));
        book.beginDay(day); book.mark(closes); book.record(day, closes);
      }
      book.endDay(day, cut);
    };

    if (this.open[id]) {
      evaluate(); // yesterday's signals, if the bot was off overnight
      book.beginDay(clock.day);
      await book.checkStops(s => { const p = fresh.get(s); return p ? { open: p, low: p } : undefined; }, prev);
      await book.fillPending(fresh, prev);
      book.mark(fresh);
      book.record(clock.day, this.quotes[id]);
    } else evaluate();
    book.persist();
  }

  /** If Alpaca holds something different from our records, stop buying until a person has looked. */
  private async reconcile() {
    const theirs = await this.alpaca!.positions(), b = this.books.US;
    const off = MARKETS.US.symbols.map(s => s.sym).filter(s => (theirs.get(s) ?? 0) !== (b.s.positions[s]?.qty ?? 0));
    if (!off.length) return;
    b.setPaused(true);
    b.emit({ kind: 'risk', text: `Alpaca and the bot disagree on ${off.join(', ')}. Buying is paused until you check.` });
  }

  control(c: Control) {
    void this.serial(() => {
      if (c.action === 'pauseBuys') this.books[c.market].setPaused(true);
      if (c.action === 'resumeBuys') this.books[c.market].setPaused(false);
      if (c.action === 'sellAll') this.books[c.market].sellAll();
    });
  }
  snapshot(): Snapshot {
    return {
      mode: 'paper', source: 'Yahoo Finance, BIST about 15 minutes late', synthetic: false, stepMs: 60_000, running: true,
      warning: [...this.warnings.values()].join(' ') || null, events: this.events.slice(-60),
      markets: Object.fromEntries(MARKET_IDS.map(id => [id, viewMarket(this.books[id], this.hist[id], this.open[id],
        id === 'US' && this.alpaca ? 'Alpaca paper account' : 'Simulated fills', this.quotes[id])])) as Snapshot['markets'],
    };
  }
}
