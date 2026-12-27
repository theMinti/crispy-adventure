import type { ClosedTrade, MarketId } from './types.ts';
import { MARKET_IDS } from './markets.ts';
import { LEAD, Replay, type History } from './replay.ts';
import type { Lists } from './universe.ts';
import { viewMarket, type Mode, type Snapshot } from './snapshot.ts';

export type Control =
  | { action: 'run' | 'hold' | 'restart' | 'skip' }
  | { action: 'speed'; stepMs: number }
  | { action: 'pauseBuys' | 'resumeBuys' | 'sellAll'; market: MarketId };

export interface Source { snapshot(): Snapshot; trades(): Record<MarketId, ClosedTrade[]>; control(c: Control): void; onChange: () => void }

/** Plays daily history forward on a timer. Runs in Node or in the browser. */
export class ReplaySession implements Source {
  onChange = () => {};
  private r: Replay;
  private timer?: ReturnType<typeof setTimeout>;
  private running = true;
  private stepMs = 1100;

  private first: number;

  constructor(private data: Record<MarketId, History>, private mode: Mode, private source: string, private lists?: Record<MarketId, Lists>) {
    this.r = this.fresh(); this.first = this.r.i;
    this.loop();
  }
  private fresh() { const r = new Replay(this.data, { lists: this.lists }); r.i = Math.min(LEAD, r.days.length); return r; }
  private loop() {
    clearTimeout(this.timer);
    if (!this.running) return;
    this.timer = setTimeout(async () => {
      const r = this.r;
      if (!(await r.step())) this.running = false;
      if (r !== this.r) return;
      this.onChange();
      this.loop();
    }, this.stepMs);
  }
  /** Skips ahead so the first screen already has a history to show. */
  async warm(days: number) { for (let i = 0; i < days; i++) await this.r.step(); }

  /** Jumps three months ahead. Every day in between is still traded. */
  private async skip() {
    clearTimeout(this.timer); const r = this.r;
    for (let i = 0; i < 63 && (await r.step()); i++);
    if (r === this.r) { if (r.done) this.running = false; this.onChange(); this.loop(); }
  }

  control(c: Control) {
    if (c.action === 'run') { if (this.r.done) this.r = this.fresh(); this.running = true; }
    if (c.action === 'hold') this.running = false;
    if (c.action === 'restart') { this.r = this.fresh(); this.running = true; }
    if (c.action === 'skip') { void this.skip(); return; }
    if (c.action === 'speed') this.stepMs = Math.min(5000, Math.max(120, c.stepMs));
    if (c.action === 'pauseBuys') this.r.books[c.market].setPaused(true);
    if (c.action === 'resumeBuys') this.r.books[c.market].setPaused(false);
    if (c.action === 'sellAll') this.r.books[c.market].sellAll();
    this.loop();
    this.onChange();
  }
  trades() { return { BIST: this.r.books.BIST.s.trades, US: this.r.books.US.s.trades }; }
  snapshot(): Snapshot {
    const day = this.r.days[Math.max(0, this.r.i - 1)];
    return {
      mode: this.mode, source: this.source, progress: (this.r.i - this.first) / Math.max(1, this.r.days.length - this.first), stepMs: this.stepMs, running: this.running, warning: null,
      events: this.r.events.slice(-60),
      markets: Object.fromEntries(MARKET_IDS.map(id => [id, viewMarket(this.r.books[id], this.r.upTo(id, day), this.r.members(id, day), null, 'Simulated fills')])) as Snapshot['markets'],
    };
  }
}
