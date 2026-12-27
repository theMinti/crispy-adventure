import type { MarketId } from './types.ts';

export interface Market {
  id: MarketId; name: string; tz: string; currency: 'TRY' | 'USD'; locale: string;
  /** Regular session, minutes after local midnight. */
  open: number; close: number;
  /** Extra minutes after the close before the daily bar counts as final. */
  settle: number;
  /** Quotes older than this many minutes are not traded on. */
  maxQuoteAge: number;
  startCash: number;
  /** Commission per side, as a fraction of trade value. */
  fee: number;
  /** Assumed slippage per side, as a fraction of price. */
  slip: number;
  /** Daily price limit in force on a date, or null when the exchange has none for these shares. */
  limit(day: string): number | null;
  tick(price: number): number;
  /** The share's name on Yahoo Finance. */
  yahoo(sym: string): string;
  /** Yahoo name of the main index, for comparison. */
  index: { yahoo: string; name: string };
}

export const MARKETS: Record<MarketId, Market> = {
  BIST: {
    id: 'BIST', name: 'Borsa Istanbul', tz: 'Europe/Istanbul', currency: 'TRY', locale: 'tr-TR',
    open: 10 * 60, close: 18 * 60, settle: 40, maxQuoteAge: 25,
    startCash: 1_000_000, fee: 0.002, slip: 0.001, 
    // Halved in March 2020. The switch is visible in the price data itself.
    limit: d => (d < '2020-03-17' ? 0.2 : 0.1),
    // Price steps widen as the share price rises. Check against the current BIST rulebook before live use.
    tick: p => p < 20 ? 0.01 : p < 50 ? 0.02 : p < 100 ? 0.05 : p < 250 ? 0.1 : p < 500 ? 0.25 : p < 1000 ? 0.5 : p < 2500 ? 1 : 2.5,
    yahoo: s => `${s}.IS`, index: { yahoo: 'XU100.IS', name: 'BIST 100' },
  },
  US: {
    id: 'US', name: 'New York', tz: 'America/New_York', currency: 'USD', locale: 'en-US',
    open: 9 * 60 + 30, close: 16 * 60, settle: 20, maxQuoteAge: 20,
    startCash: 100_000, fee: 0, slip: 0.0005, limit: () => null,
    tick: p => p < 1 ? 0.0001 : 0.01,
    yahoo: s => s.replace('.', '-'), index: { yahoo: 'SPY', name: 'S&P 500 fund' },
  },
};
export const MARKET_IDS: MarketId[] = ['BIST', 'US'];

/** Rounds to a valid price step, always against us: up when buying, down when selling. */
export function roundTick(m: Market, price: number, side: 'buy' | 'sell'): number {
  const t = m.tick(price);
  const n = price / t;
  const steps = side === 'buy' ? Math.ceil(n - 1e-7) : Math.floor(n + 1e-7);
  return +(steps * t).toFixed(6);
}

const clocks = new Map<string, Intl.DateTimeFormat>(); // slow to create, so kept
export function localClock(tz: string, at: Date): { day: string; minutes: number; weekday: number } {
  let f = clocks.get(tz);
  if (!f) clocks.set(tz, f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }));
  const p = Object.fromEntries(f.formatToParts(at).map(x => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return { day, minutes: +p.hour * 60 + +p.minute, weekday: new Date(`${day}T12:00:00Z`).getUTCDay() };
}

/** Scheduled hours only. Holidays are caught separately, because quotes go stale. */
export function inSession(m: Market, at: Date): boolean {
  const c = localClock(m.tz, at);
  return c.weekday >= 1 && c.weekday <= 5 && c.minutes >= m.open && c.minutes < m.close;
}
