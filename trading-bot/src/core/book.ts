import type { Bar, BotEvent, ClosedTrade, CurvePoint, Executor, Fill, Order, Position } from './types.ts';
import { roundTick, type Market } from './markets.ts';
import { evaluate, shouldExit, trailStop } from './strategy.ts';

export const RISK = {
  perTrade: 0.0075,     // equity lost if a stop is hit exactly
  maxPosition: 0.18,    // largest single holding
  maxOpen: 5,           // holdings per market
  dailyLoss: 0.03,      // no new buys for the rest of the day
  drawdown: 0.12,       // no new buys for `cooldown` sessions
  cooldown: 20,
};

export interface BookState {
  cash: number; positions: Record<string, Position>; pending: Order[]; trades: ClosedTrade[];
  curve: CurvePoint[]; peak: number; dayStart: number; day: string; lastEval: string;
  paused: boolean; cooldown: number; dayHalt: boolean; seq: number; holdBase: Record<string, number>; fees: number;
  /** First day this book saw, and the splits already handled since. */
  since: string; splits: string[];
}

/** Simulated fills: assumed slippage, commission, valid price steps, and daily price limits. */
export class PaperExecutor implements Executor {
  constructor(private m: Market) {}
  async execute(o: Order, ref: number, prev: number | null): Promise<Fill | null> {
    const { limit, slip, fee } = this.m;
    // A share locked at its daily limit usually has nobody on the other side.
    if (limit && prev && (o.side === 'buy' ? ref >= prev * (1 + limit * 0.98) : ref <= prev * (1 - limit * 0.98))) return null;
    const price = roundTick(this.m, ref * (o.side === 'buy' ? 1 + slip : 1 - slip), o.side);
    return { qty: o.qty, price, fee: o.qty * price * fee };
  }
}

let eventId = 0;

/** One market's account. Lira and dollar books are never mixed. */
export class Book {
  s: BookState;
  onEvent: (e: BotEvent) => void = () => {};
  /** Called before and after every order, so a crash can't lose track of one. */
  persist: () => void = () => {};

  constructor(readonly m: Market, private exec: Executor, saved?: BookState) {
    this.s = saved ?? {
      cash: m.startCash, positions: {}, pending: [], trades: [], curve: [], peak: m.startCash, dayStart: m.startCash,
      day: '', lastEval: '', paused: false, cooldown: 0, dayHalt: false, seq: 0, holdBase: {}, fees: 0, since: '', splits: [],
    };
  }

  get equity(): number { return this.s.cash + Object.values(this.s.positions).reduce((a, p) => a + p.qty * p.last, 0); }
  get blocked(): string | null {
    if (this.s.paused) return 'you paused buying';
    if (this.s.cooldown > 0) return `account fell ${RISK.drawdown * 100}% from its peak, ${this.s.cooldown} sessions left`;
    if (this.s.dayHalt) return `account lost ${RISK.dailyLoss * 100}% today`;
    return null;
  }

  emit(e: Omit<BotEvent, 'id' | 'market' | 'day'>) { this.onEvent({ id: ++eventId, market: this.m.id, day: this.s.day, ...e }); }

  beginDay(day: string) {
    if (this.s.day === day) return;
    this.s.since ||= day;
    this.s.day = day; this.s.dayStart = this.equity; this.s.dayHalt = false;
  }

  mark(prices: Map<string, number>) {
    for (const p of Object.values(this.s.positions)) p.last = prices.get(p.sym) ?? p.last;
    for (const [k, v] of prices) this.s.holdBase[k] ??= v;
    if (!this.s.dayHalt && this.equity < this.s.dayStart * (1 - RISK.dailyLoss)) {
      this.s.dayHalt = true;
      this.emit({ kind: 'risk', text: `Down ${RISK.dailyLoss * 100}% today. No new buys until tomorrow.` });
    }
  }

  private newOrder(o: Omit<Order, 'id' | 'day'>): Order {
    return { ...o, id: `ikiyaka-${this.m.id}-${this.s.day}-${o.sym}-${o.side}-${++this.s.seq}`, day: this.s.day };
  }

  /** Works through queued orders at the given prices. Orders without a price stay queued. */
  async fillPending(prices: Map<string, number>, prev: Map<string, number>) {
    // Sells first: they free the cash that buys may need.
    for (const o of [...this.s.pending].sort((a, b) => (a.side === b.side ? 0 : a.side === 'sell' ? -1 : 1))) {
      const ref = prices.get(o.sym);
      if (ref == null) continue;
      if (o.side === 'buy') {
        const why = this.blocked;
        if (why) { this.drop(o); this.emit({ kind: 'refused', sym: o.sym, text: `Skipped ${o.sym}: ${why}` }); continue; }
        // The open can gap away from the close the order was sized on, so re-check cash.
        const affordable = Math.floor((this.s.cash * 0.995) / (ref * (1 + this.m.fee + this.m.slip)));
        o.qty = Math.min(o.qty, affordable);
        if (o.qty < 1) { this.drop(o); this.emit({ kind: 'refused', sym: o.sym, text: `Skipped ${o.sym}: not enough cash` }); continue; }
      }
      await this.run(o, ref, prev.get(o.sym) ?? null);
    }
  }

  /** Sells anything at or through its stop. `low` is the worst price seen, `open` the first. */
  async checkStops(quote: (sym: string) => { open: number; low: number } | undefined, prev: Map<string, number>) {
    for (const p of Object.values(this.s.positions)) {
      const q = quote(p.sym);
      if (!q || q.low > p.stop) continue;
      this.s.pending = this.s.pending.filter(o => o.sym !== p.sym);
      const o = this.newOrder({ sym: p.sym, side: 'sell', qty: p.qty, stopDist: 0, setup: p.setup, reason: 'hit its stop' });
      this.s.pending.push(o);
      await this.run(o, Math.min(q.open, p.stop), prev.get(p.sym) ?? null);
    }
  }

  private drop(o: Order) { this.s.pending = this.s.pending.filter(x => x.id !== o.id); }

  private async run(o: Order, ref: number, prev: number | null) {
    this.persist();
    const f = await this.exec.execute(o, ref, prev);
    if (!f || f.qty <= 0) {
      this.drop(o);
      // A retry needs a new id, or the broker would hand back the old, dead order.
      if (o.side === 'sell') this.s.pending.push(this.newOrder({ ...o }));
      this.emit({ kind: 'refused', sym: o.sym, text: o.side === 'buy' ? `Could not buy ${o.sym}` : `Could not sell ${o.sym} yet, will retry` });
      this.persist();
      return;
    }
    this.drop(o);
    this.apply(o, f);
    this.persist();
  }

  private apply(o: Order, f: Fill) {
    const s = this.s;
    s.fees += f.fee;
    if (o.side === 'buy') {
      s.cash -= f.qty * f.price + f.fee;
      s.positions[o.sym] = {
        sym: o.sym, qty: f.qty, entry: f.price, stop: f.price - o.stopDist, last: f.price,
        setup: o.setup, opened: s.day, heldBars: 0, fees: f.fee,
      };
      this.emit({ kind: 'buy', sym: o.sym, qty: f.qty, price: f.price, text: `${o.sym} ${o.reason}` });
      return;
    }
    const p = s.positions[o.sym];
    if (!p) return;
    const share = f.qty / p.qty, entryFee = p.fees * share;
    const pnl = (f.price - p.entry) * f.qty - f.fee - entryFee;
    s.cash += f.qty * f.price - f.fee;
    s.trades.push({
      sym: p.sym, setup: p.setup, qty: f.qty, entry: p.entry, exit: f.price, opened: p.opened, closed: s.day,
      pnl, pnlPct: pnl / (p.entry * f.qty), reason: o.reason,
    });
    p.qty -= f.qty; p.fees -= entryFee;
    if (p.qty <= 0) delete s.positions[o.sym];
    else s.pending.push(this.newOrder({ ...o, qty: p.qty })); // partly filled: queue the rest
    this.emit({ kind: 'sell', sym: o.sym, qty: f.qty, price: f.price, pnl, text: `${o.sym} ${o.reason}` });
  }

  /** After the close: move stops, queue exits, then size and queue tomorrow's buys. */
  endDay(day: string, history: Map<string, Bar[]>) {
    const s = this.s;
    if (day <= s.lastEval) return;
    s.lastEval = day;
    s.pending = s.pending.filter(o => o.side === 'sell' && s.positions[o.sym]);

    for (const p of Object.values(s.positions)) {
      const h = history.get(p.sym);
      if (!h?.length || h[h.length - 1].d !== day) continue;
      p.last = h[h.length - 1].c;
      p.heldBars = h.filter(b => b.d >= p.opened).length;
      p.stop = trailStop(h, p);
      const x = shouldExit(h, p);
      if (x && !s.pending.some(o => o.sym === p.sym))
        s.pending.push(this.newOrder({ sym: p.sym, side: 'sell', qty: p.qty, stopDist: 0, setup: p.setup, reason: x.reason }));
    }

    const eq = this.equity;
    if (s.cooldown > 0 && --s.cooldown === 0) { s.peak = eq; this.emit({ kind: 'info', text: 'Cooling-off period over. Buying again.' }); }
    s.peak = Math.max(s.peak, eq);
    if (s.cooldown === 0 && eq < s.peak * (1 - RISK.drawdown)) {
      s.cooldown = RISK.cooldown;
      this.emit({ kind: 'risk', text: `Down ${RISK.drawdown * 100}% from the peak. No new buys for ${RISK.cooldown} sessions.` });
    }

    const ideas = [...history].flatMap(([sym, h]) => {
      if (!h.length || h[h.length - 1].d !== day || s.positions[sym]) return [];
      const e = evaluate(h)?.entry;
      return e ? [{ sym, e, close: h[h.length - 1].c }] : [];
    }).sort((a, b) => b.e.score - a.e.score);

    let slots = RISK.maxOpen - Object.keys(s.positions).length;
    let cash = s.cash;
    for (const { sym, e, close } of ideas) {
      const why = this.s.paused || s.cooldown > 0 ? this.blocked
        : slots <= 0 ? `already holding ${RISK.maxOpen} shares`
        : null;
      const qty = Math.floor(Math.min((eq * RISK.perTrade) / e.stopDist, (eq * RISK.maxPosition) / close, (cash * 0.99) / close));
      if (why || qty < 1) { this.emit({ kind: 'refused', sym, text: `Passed on ${sym}: ${why ?? 'position would be too small'}` }); continue; }
      s.pending.push(this.newOrder({ sym, side: 'buy', qty, stopDist: e.stopDist, setup: e.setup, reason: e.reason }));
      slots--; cash -= qty * close;
    }
    this.persist();
  }

  /** Adds the day's closing point, with an equal-weight buy-and-hold of the same list for comparison. */
  record(day: string, closes: Map<string, number>) {
    const rel = [...closes].map(([k, v]) => v / (this.s.holdBase[k] ??= v));
    const hold = rel.length ? this.m.startCash * (rel.reduce((a, b) => a + b, 0) / rel.length) : this.m.startCash;
    const last = this.s.curve[this.s.curve.length - 1];
    if (last?.d === day) Object.assign(last, { equity: this.equity, hold });
    else this.s.curve.push({ d: day, equity: this.equity, hold });
  }

  sellAll() {
    this.s.paused = true;
    this.s.pending = this.s.pending.filter(o => o.side === 'sell');
    for (const p of Object.values(this.s.positions))
      if (!this.s.pending.some(o => o.sym === p.sym))
        this.s.pending.push(this.newOrder({ sym: p.sym, side: 'sell', qty: p.qty, stopDist: 0, setup: p.setup, reason: 'was closed by you' }));
    this.persist();
  }
  setPaused(v: boolean) {
    this.s.paused = v;
    if (!v && this.s.cooldown) { this.s.cooldown = 0; this.s.peak = this.equity; }
    this.persist();
  }

  /** BIST companies issue bonus shares often. Without this, a split would look like a crash and hit the stop. */
  applySplit(sym: string, day: string, ratio: number) {
    const key = `${sym} ${day}`;
    if (!this.s.since || day <= this.s.since || this.s.splits.includes(key)) return;
    this.s.splits.push(key);
    if (this.s.holdBase[sym]) this.s.holdBase[sym] /= ratio;
    this.s.pending = this.s.pending.filter(o => o.sym !== sym || o.side === 'sell'); // sized on the old price
    const p = this.s.positions[sym];
    if (p && day > p.opened) {
      p.qty = Math.floor(p.qty * ratio); p.entry /= ratio; p.stop /= ratio; p.last /= ratio;
      for (const o of this.s.pending) if (o.sym === sym) o.qty = p.qty;
      this.emit({ kind: 'info', sym, text: `${sym} split ${ratio} for 1. Holding adjusted.` });
    }
    this.persist();
  }
}
