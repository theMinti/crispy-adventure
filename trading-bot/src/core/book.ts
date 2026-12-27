import type { Bar, BotEvent, ClosedTrade, CurvePoint, Executor, Fill, Level, Order, Position, Regime, Setup } from './types.ts';
import { roundTick, type Market } from './markets.ts';
import { atr } from './indicators.ts';
import { evaluate, momentum, shouldExit, trailStop } from './strategy.ts';
import { ALLOWED, REGIME_NAME, readMarket } from './regime.ts';
import { emptyShadow, standing, stepShadow, type ShadowState } from './shadow.ts';

/** What a book trades and how. Position limits are shares of the account. */
export interface Plan {
  setups: Setup[];
  maxOpen: number; maxPosition: number;
  /** Switch setups by market mood, and size them by their shadow record. */
  adaptive: boolean;
  /** Leaders only: hold cash while the market is below its 200-day average. */
  marketFilter: boolean;
  /** Orange and red safety lights. Off only in studies. */
  breaker: boolean;
  /** Studies only: replaces the strength ranking, to test it against picking at random. */
  rank?: () => number;
}
export const PLANS = {
  adaptive: { setups: ['breakout', 'dip'], maxOpen: 5, maxPosition: 0.18, adaptive: true, marketFilter: false, breaker: true },
  breakouts: { setups: ['breakout'], maxOpen: 10, maxPosition: 0.18, adaptive: false, marketFilter: false, breaker: true },
  leaders: { setups: ['leader'], maxOpen: 10, maxPosition: 0.1, adaptive: false, marketFilter: true, breaker: true },
  leadersNoBreaker: { setups: ['leader'], maxOpen: 10, maxPosition: 0.1, adaptive: false, marketFilter: true, breaker: false },
  leadersAlways: { setups: ['leader'], maxOpen: 10, maxPosition: 0.1, adaptive: false, marketFilter: false, breaker: false },
} satisfies Record<string, Plan>;
/**
 * The leader variants scored best on 2007 to 2016 prices. The two without safety lights scored slightly
 * better than this one, but the lights stay on by default as the cautious choice. `npm run validate` shows both.
 */
export const PLAN: Plan = PLANS.leaders;

export const RISK = {
  perTrade: 0.0075,     // equity lost if a stop is hit exactly
  yellowDay: 0.02,      // down this much today: new buys at half size
  yellowVol: 90,        // or price swings in the top 10% of the past year
  orangeDay: 0.04,      // down this much today: no new buys
  redWeek: 0.06,        // down this much over 5 sessions: sell everything and lock
};

export interface BookState {
  cash: number; positions: Record<string, Position>; pending: Order[]; trades: ClosedTrade[];
  curve: CurvePoint[]; dayStart: number; day: string; lastEval: string;
  paused: boolean; seq: number;
  level: Level; regime: Regime; regimeNext: Regime; volPct: number; shadow: ShadowState;
  /** Set when red trips. Only a person clears it, except in backtests. */
  locked: { day: string; sessions: number } | null; weekFrom: number;
  /** A scheduled event the optional Claude check asked us to sit out. */
  event: string | null;
  waiting: string;
  /** Equal-weight buy-and-hold of the share list, for comparison. Rebuilt when the list changes. */
  hold: { level: number; base: Record<string, number>; last: Record<string, number> };
  /** Month of the last leaders review, and whether the whole market was rising then. */
  reviewed: string; rising: boolean; fees: number;
  /** First day this book saw, and the splits already handled since. */
  since: string; splits: string[];
}

/** Simulated fills: assumed slippage, commission, valid price steps, and daily price limits. */
export class PaperExecutor implements Executor {
  constructor(private m: Market) {}
  async execute(o: Order, ref: number, prev: number | null): Promise<Fill | null> {
    const { slip, fee } = this.m, limit = this.m.limit(o.day || '9999');
    // A share locked at its daily limit usually has nobody on the other side.
    if (limit && prev && (o.side === 'buy' ? ref >= prev * (1 + limit * 0.98) : ref <= prev * (1 - limit * 0.98))) return null;
    const price = roundTick(this.m, ref * (o.side === 'buy' ? 1 + slip : 1 - slip), o.side);
    return { qty: o.qty, price, fee: o.qty * price * fee };
  }
}

/** Judges how a trade went, apart from whether it made money. */
function autopsy(p: Position, exit: number, perShare: number, now: Regime) {
  const x = p.risk || 1, r = perShare / x, best = (Math.max(p.high, exit) - p.entry) / x, worst = (Math.min(p.low, exit) - p.entry) / x;
  const verdict = r > 0 ? (best > 1.5 && r < best / 2 ? 'gave back over half its gain' : 'worked')
    : r < -1.25 ? 'gapped through its stop'
    : !ALLOWED[now].includes(p.setup) && now !== p.regime ? 'the market changed character'
    : best > 1 ? 'was well ahead, then reversed' : 'never got going';
  return { r, best, worst, regimeIn: p.regime, regimeOut: now, verdict };
}

let eventId = 0;

/** One market's account. Lira and dollar books are never mixed. */
export class Book {
  s: BookState;
  onEvent: (e: BotEvent) => void = () => {};
  /** Called before and after every order, so a crash can't lose track of one. */
  persist: () => void = () => {};

  /** `reviewAfter`: backtests assume someone checks and unlocks after this many sessions. Live, it stays locked. */
  constructor(readonly m: Market, private exec: Executor, saved?: BookState, private reviewAfter: number | null = null, readonly plan: Plan = PLAN) {
    const fresh: BookState = {
      cash: m.startCash, positions: {}, pending: [], trades: [], curve: [], dayStart: m.startCash,
      day: '', lastEval: '', paused: false, seq: 0,
      level: 'green', regime: 'chop', regimeNext: 'chop', volPct: 50, shadow: emptyShadow(), locked: null, weekFrom: 0, event: null, waiting: '', hold: { level: m.startCash, base: {}, last: {} }, reviewed: '', rising: true, fees: 0, since: '', splits: [],
    };
    this.s = { ...fresh, ...saved }; // accounts saved by older versions lack the newer fields
  }

  get equity(): number { return this.s.cash + Object.values(this.s.positions).reduce((a, p) => a + p.qty * p.last, 0); }
  get blocked(): string | null {
    if (this.s.locked) return `the safety lock tripped after a ${RISK.redWeek * 100}% weekly loss`;
    if (this.s.paused) return 'you paused buying';
    if (this.s.level === 'orange') return `the account is down ${RISK.orangeDay * 100}% today`;
    if (this.s.event) return `sitting out ${this.s.event}`;
    return null;
  }

  /** The circuit breaker. Plain arithmetic: nothing else in the bot can overrule it. */
  private guard() {
    const s = this.s, day = this.equity / s.dayStart - 1;
    const week = this.equity / (s.curve[Math.max(s.weekFrom, s.curve.length - 5)]?.equity ?? s.dayStart) - 1;
    const next: Level = !this.plan.breaker ? 'green' : s.locked || week <= -RISK.redWeek ? 'red' : day <= -RISK.orangeDay ? 'orange'
      : day <= -RISK.yellowDay || s.volPct >= RISK.yellowVol ? 'yellow' : 'green';
    if (next === s.level) return;
    s.level = next;
    if (next === 'orange') this.emit({ kind: 'risk', text: `Down ${RISK.orangeDay * 100}% today. No new buys until tomorrow.` });
    if (next === 'red' && !s.locked) {
      s.locked = { day: s.day, sessions: 0 };
      this.queueExits('was sold by the safety lock');
      this.emit({ kind: 'risk', text: `Down ${RISK.redWeek * 100}% in a week. Selling everything and locking.` });
    }
  }

  /** What a setup may risk right now, as a share of the account, or the reason it may not trade. */
  allowance(setup: Setup): { risk: number; why: string | null } {
    if (!this.plan.adaptive) return { risk: RISK.perTrade * (this.s.level === 'yellow' ? 0.5 : 1), why: null };
    const s = this.s, plural = setup === 'dip' ? 'dips' : 'breakouts', st = standing(s.shadow.r[setup]);
    if (!ALLOWED[s.regime].includes(setup)) return { risk: 0, why: `${plural} are switched off while the market is ${s.regime === 'storm' ? REGIME_NAME.storm : `in ${s.regime === 'chop' ? '' : 'a '}${REGIME_NAME[s.regime]}`}` };
    if (!st.weight) return { risk: 0, why: `${plural} have been working worse than usual` };
    if (!st.kelly) return { risk: 0, why: `${plural} have not shown a dependable edge` };
    return { risk: Math.min(RISK.perTrade * st.weight, st.kelly) * (s.level === 'yellow' ? 0.5 : 1), why: null };
  }

  emit(e: Omit<BotEvent, 'id' | 'market' | 'day'>) { this.onEvent({ id: ++eventId, market: this.m.id, day: this.s.day, ...e }); }

  beginDay(day: string) {
    if (this.s.day === day) return;
    this.s.since ||= day;
    this.s.day = day; this.s.dayStart = this.equity; this.guard();
  }

  mark(prices: Map<string, number>) {
    for (const p of Object.values(this.s.positions)) {
      p.last = prices.get(p.sym) ?? p.last;
      p.high = Math.max(p.high, p.last); p.low = Math.min(p.low, p.last);
    }
    this.guard();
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
        if (Object.keys(this.s.positions).length >= this.plan.maxOpen) { this.drop(o); this.emit({ kind: 'refused', sym: o.sym, text: `Skipped ${o.sym}: no free slot` }); continue; }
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
        risk: o.stopDist, high: f.price, low: f.price, regime: s.regime,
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
      pnl, pnlPct: pnl / (p.entry * f.qty), reason: o.reason, ...autopsy(p, f.price, pnl / f.qty, s.regime),
    });
    p.qty -= f.qty; p.fees -= entryFee;
    if (p.qty <= 0) delete s.positions[o.sym];
    else s.pending.push(this.newOrder({ ...o, qty: p.qty })); // partly filled: queue the rest
    this.emit({ kind: 'sell', sym: o.sym, qty: f.qty, price: f.price, pnl, text: `${o.sym} ${o.reason}`, trade: s.trades[s.trades.length - 1] });
  }

  /** After the close: move stops, queue exits, then size and queue tomorrow's buys. */
  endDay(day: string, history: Map<string, Bar[]>, members: ReadonlySet<string> = new Set(history.keys())) {
    const s = this.s;
    if (day <= s.lastEval) return;
    s.lastEval = day;
    s.day ||= day; // first run, before any session has opened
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

    // A change of mood needs two days in a row, so one odd day can't flip the strategy.
    const list = new Map([...history].filter(([k]) => members.has(k)));
    const mood = readMarket(list);
    if (mood) {
      s.volPct = mood.volPct;
      if (mood.regime === s.regimeNext && mood.regime !== s.regime) {
        s.regime = mood.regime;
        if (this.plan.adaptive) this.emit({ kind: 'info', text: `Market now looks like ${s.regime === 'trend' ? 'a steady trend' : s.regime === 'chop' ? 'sideways chop' : 'a storm'}. Trading ${ALLOWED[s.regime].map(x => (x === 'dip' ? 'dips' : 'breakouts')).join(' and ')}.` });
      }
      s.regimeNext = mood.regime;
    }
    if (s.locked && this.reviewAfter != null && ++s.locked.sessions >= this.reviewAfter) this.unlock();
    this.guard();
    if (this.plan.adaptive) stepShadow(s.shadow, this.m, day, history, members);
    const eq = this.equity;

    s.rising = mood?.rising ?? s.rising;
    if (this.plan.setups.includes('leader')) { this.reviewLeaders(day, list, history, s.rising); this.persist(); return; }

    const ideas = [...list].flatMap(([sym, h]) => {
      if (!h.length || h[h.length - 1].d !== day || s.positions[sym]) return [];
      const e = evaluate(h)?.entry;
      return e && this.plan.setups.includes(e.setup) ? [{ sym, e, close: h[h.length - 1].c }] : [];
    }).sort((a, b) => b.e.score - a.e.score);

    let slots = this.plan.maxOpen - Object.keys(s.positions).length;
    let cash = s.cash;
    for (const { sym, e, close } of ideas) {
      const allow = this.allowance(e.setup);
      // A bad day only blocks that day, so orange doesn't stop tomorrow's buys being queued.
      const why = (s.level === 'orange' ? null : this.blocked) ?? allow.why ?? (slots <= 0 ? `already holding ${this.plan.maxOpen} shares` : null);
      const qty = Math.floor(Math.min((eq * allow.risk) / e.stopDist, (eq * this.plan.maxPosition) / close, (cash * 0.99) / close));
      if (why || qty < 1) { this.emit({ kind: 'refused', sym, text: `Passed on ${sym}: ${why ?? 'position would be too small'}` }); continue; }
      s.pending.push(this.newOrder({ sym, side: 'buy', qty, stopDist: e.stopDist, setup: e.setup, reason: e.reason }));
      slots--; cash -= qty * close;
    }
    this.persist();
  }

  /** Once a month: keep the strongest shares, sell the ones that faded, split the account equally between them. */
  private reviewLeaders(day: string, list: Map<string, Bar[]>, history: Map<string, Bar[]>, rising: boolean) {
    const s = this.s, month = day.slice(0, 7), n = this.plan.maxOpen, eq = this.equity;
    const off = this.plan.marketFilter && !rising;
    if (s.reviewed === month) return;
    s.reviewed = month;
    const ranked = [...list].flatMap(([sym, h]) => { const x = h[h.length - 1]?.d === day ? momentum(h) : null; return x == null ? [] : [{ sym, x, h, by: this.plan.rank?.() ?? x }]; }).sort((a, b) => b.by - a.by);
    const rank = new Map(ranked.map((x, i) => [x.sym, i]));
    let cash = s.cash, slots = n;
    for (const p of Object.values(s.positions)) {
      // Holding on until a share leaves the top half avoids paying to swap near-equals.
      const reason = off ? 'was sold because the whole market is falling' : (rank.get(p.sym) ?? 99) >= n * 1.5 ? 'is no longer among the strongest' : null;
      if (!reason) { slots--; continue; }
      if (!history.get(p.sym)?.length) continue;
      if (!s.pending.some(o => o.sym === p.sym)) s.pending.push(this.newOrder({ sym: p.sym, side: 'sell', qty: p.qty, stopDist: 0, setup: 'leader', reason }));
      cash += p.qty * p.last;
    }
    const why = s.level === 'orange' ? null : this.blocked;
    // Paused by you or by the calendar check: look again tomorrow. After the safety lock, wait for next month, as tested.
    if (!off && !s.locked && why) { if (s.waiting !== month) this.emit({ kind: 'refused', text: `Monthly buys are waiting: ${why}.` }); s.waiting = month; s.reviewed = ''; return; }
    if (off || why) { this.emit({ kind: 'refused', text: off ? 'Holding cash this month: the market is below its 200-day average.' : `No new buys this month: ${why}.` }); return; }
    for (const { sym, x, h } of ranked) {
      if (slots <= 0) break;
      if (s.positions[sym] || x <= 0) continue;
      const close = h[h.length - 1].c, half = s.level === 'yellow' ? 0.5 : 1;
      const qty = Math.floor(Math.min(eq * this.plan.maxPosition * half, cash * 0.99) / close);
      if (qty < 1) continue;
      s.pending.push(this.newOrder({ sym, side: 'buy', qty, stopDist: Math.min(6 * atr(h.slice(-60), 14), close * 0.5), setup: 'leader', reason: `is among the strongest shares, up ${Math.round(x * 100)}% over a year` }));
      slots--; cash -= qty * close;
    }
  }

  /** Adds the day's closing point, with an equal-weight buy-and-hold of the same list for comparison. */
  record(day: string, closes: Map<string, number>) {
    const h = this.s.hold, was = Object.keys(h.base), now = [...closes.keys()];
    const value = () => { const k = Object.keys(h.base).filter(x => h.last[x]); return k.length ? h.level * (k.reduce((a, x) => a + h.last[x] / h.base[x], 0) / k.length) : h.level; };
    for (const k of was) if (closes.has(k)) h.last[k] = closes.get(k)!;
    const fresh = now.filter(k => !h.base[k]).length;
    if (fresh || was.some(k => !closes.has(k))) {
      // The list changed: sell what left, buy what joined, pay costs on that part, start again in equal shares.
      const cost = (this.m.fee + this.m.slip) * (was.length ? 2 : 1) * (fresh / now.length);
      h.level = value() * (1 - cost); h.base = Object.fromEntries(closes); h.last = Object.fromEntries(closes);
    }
    const hold = value(), last = this.s.curve[this.s.curve.length - 1];
    if (last?.d === day) Object.assign(last, { equity: this.equity, hold });
    else this.s.curve.push({ d: day, equity: this.equity, hold });
  }

  private queueExits(reason: string) {
    this.s.pending = this.s.pending.filter(o => o.side === 'sell');
    for (const p of Object.values(this.s.positions))
      if (!this.s.pending.some(o => o.sym === p.sym))
        this.s.pending.push(this.newOrder({ sym: p.sym, side: 'sell', qty: p.qty, stopDist: 0, setup: p.setup, reason }));
  }
  sellAll() { this.s.paused = true; this.queueExits('was sold by you'); this.persist(); }
  private unlock() { this.s.locked = null; this.s.weekFrom = this.s.curve.length; }
  /** Resuming also releases the safety lock: this is the human sign-off. */
  setPaused(v: boolean) {
    this.s.paused = v;
    if (!v) { if (this.s.locked) this.unlock(); this.s.event = null; this.guard(); }
    this.persist();
  }

  /** BIST companies issue bonus shares often. Without this, a split would look like a crash and hit the stop. */
  applySplit(sym: string, day: string, ratio: number) {
    const key = `${sym} ${day}`;
    if (!this.s.since || day <= this.s.since || this.s.splits.includes(key)) return;
    this.s.splits.push(key);
    if (this.s.hold.base[sym]) { this.s.hold.base[sym] /= ratio; this.s.hold.last[sym] /= ratio; }
    for (const t of Object.values(this.s.shadow.open)) if (t.sym === sym && day > t.opened)
      for (const k of ['entry', 'stop', 'last', 'risk', 'costs', 'high', 'low'] as const) t[k] /= ratio;
    this.s.pending = this.s.pending.filter(o => o.sym !== sym || o.side === 'sell'); // sized on the old price
    const p = this.s.positions[sym];
    if (p && day > p.opened) {
      p.qty = Math.floor(p.qty * ratio); p.entry /= ratio; p.stop /= ratio; p.last /= ratio;
      p.risk /= ratio; p.high /= ratio; p.low /= ratio;
      for (const o of this.s.pending) if (o.sym === sym) o.qty = p.qty;
      this.emit({ kind: 'info', sym, text: `${sym} split ${ratio} for 1. Holding adjusted.` });
    }
    this.persist();
  }
}
