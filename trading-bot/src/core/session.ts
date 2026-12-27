import type { MarketId } from './types.ts';
import { MARKET_IDS } from './markets.ts';
import { Replay, type History } from './replay.ts';
import { viewMarket, type Mode, type Snapshot } from './snapshot.ts';

export type Control =
  | { action: 'run' | 'hold' | 'restart' }
  | { action: 'speed'; stepMs: number }
  | { action: 'pauseBuys' | 'resumeBuys' | 'sellAll'; market: MarketId };

export interface Source { snapshot(): Snapshot; control(c: Control): void; onChange: () => void }

/** Plays daily history forward on a timer. Runs in Node or in the browser. */
export class ReplaySession implements Source {
  onChange = () => {};
  private r: Replay;
  private timer?: ReturnType<typeof setTimeout>;
  private running = true;
  private stepMs = 1100;

  constructor(private data: Record<MarketId, History>, private mode: Mode, private source: string) {
    this.r = new Replay(data);
    this.loop();
  }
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

  control(c: Control) {
    if (c.action === 'run') { if (this.r.done) this.r = new Replay(this.data); this.running = true; }
    if (c.action === 'hold') this.running = false;
    if (c.action === 'restart') { this.r = new Replay(this.data); this.running = true; }
    if (c.action === 'speed') this.stepMs = Math.min(5000, Math.max(120, c.stepMs));
    if (c.action === 'pauseBuys') this.r.books[c.market].setPaused(true);
    if (c.action === 'resumeBuys') this.r.books[c.market].setPaused(false);
    if (c.action === 'sellAll') this.r.books[c.market].sellAll();
    this.loop();
    this.onChange();
  }
  snapshot(): Snapshot {
    const day = this.r.days[Math.max(0, this.r.i - 1)];
    return {
      mode: this.mode, source: this.source, synthetic: this.mode === 'demo', stepMs: this.stepMs, running: this.running, warning: null,
      events: this.r.events.slice(-60),
      markets: Object.fromEntries(MARKET_IDS.map(id => [id, viewMarket(this.r.books[id], this.r.upTo(id, day), null, 'Simulated fills')])) as Snapshot['markets'],
    };
  }
}
