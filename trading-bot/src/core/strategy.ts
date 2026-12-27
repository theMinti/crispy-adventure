import type { Bar, Position, Setup } from './types.ts';
import { atr, ema, rsi, sma } from './indicators.ts';

/** Every evaluation sees the same window length, so a backtest and a live run agree. */
export const WINDOW = 260;
export const WARMUP = 205;

export interface Entry { setup: Setup; stopDist: number; score: number; reason: string }
export interface Exit { reason: string }
export interface View { trendUp: boolean; rsi2: number; atr: number; entry: Entry | null }

/**
 * Two long-only setups, both only above the 200-day average:
 *  breakout: close above the prior 20-day high while the 20-day average leads the 50-day.
 *  dip: a sharp two-day fall inside an uptrend.
 */
export function evaluate(all: Bar[]): View | null {
  if (all.length < WARMUP) return null;
  const b = all.slice(-WINDOW), c = b.map(x => x.c), last = c[c.length - 1];
  const long = sma(c, 200), a = atr(b, 14), r = rsi(c, 2);
  const trendUp = last > long;
  let entry: Entry | null = null;
  if (trendUp && a > 0) {
    const high20 = Math.max(...b.slice(-21, -1).map(x => x.h));
    const momentum = (last / c[c.length - 61] - 1) / (a / last);
    if (last > high20 && ema(c, 20) > ema(c, 50))
      entry = { setup: 'breakout', stopDist: 2.5 * a, score: 100 + momentum, reason: 'closed above its 20-day high in an uptrend' };
    else if (r < 10)
      entry = { setup: 'dip', stopDist: 2.5 * a, score: momentum, reason: 'fell sharply for two days inside an uptrend' };
  }
  return { trendUp, rsi2: r, atr: a, entry };
}

/** Twelve-month return, leaving out the latest month, which tends to reverse. Null if below its 200-day average or too new. */
export function momentum(all: Bar[]): number | null {
  const n = all.length; if (n < 253) return null;
  return all[n - 1].c > sma(all.slice(-200).map(b => b.c), 200) ? all[n - 22].c / all[n - 253].c - 1 : null;
}

export function shouldExit(all: Bar[], p: Position): Exit | null {
  if (p.setup === 'leader') return null; // reviewed once a month in the book
  const c = all.slice(-WINDOW).map(x => x.c), last = c[c.length - 1];
  if (p.setup === 'dip') {
    if (last > sma(c, 5)) return { reason: 'bounced back above its 5-day average' };
    if (p.heldBars >= 10) return { reason: 'did not bounce within 10 sessions' };
  } else if (last < ema(c, 50)) return { reason: 'closed below its 50-day average' };
  return null;
}

/** Breakout stops trail 3 ATR below the highest close since entry. Stops never move down. */
export function trailStop(all: Bar[], p: Position): number {
  if (p.setup !== 'breakout') return p.stop;
  const since = all.filter(x => x.d >= p.opened).map(x => x.c);
  if (!since.length) return p.stop;
  return Math.max(p.stop, Math.max(...since) - 3 * atr(all.slice(-WINDOW), 14));
}
