import type { Bar, MarketId } from './types.ts';
import data from './universe.json' with { type: 'json' };

/** Share lists by start date, newest last. Each applies until the next one starts. */
export type Lists = { from: string; syms: string[] }[];
export const LISTS: Record<MarketId, Lists> = { BIST: data.BIST.lists, US: data.US.lists };
export const POOL: string[] = data.BIST.pool;
const NAMES: Record<MarketId, Record<string, string>> = { BIST: data.BIST.names, US: data.US.names };
export const nameOf = (id: MarketId, sym: string): string => NAMES[id][sym] ?? sym;
export const currentList = (id: MarketId): string[] => LISTS[id][LISTS[id].length - 1].syms;
export const listOn = (lists: Lists, day: string): string[] => lists.findLast(l => l.from <= day)?.syms ?? [];

/** Weekdays after `a`, up to and including `b`. */
function weekdays(a: string, b: string): number {
  let n = 0;
  for (let t = Date.parse(a) + 864e5; t <= Date.parse(b); t += 864e5) if (new Date(t).getUTCDay() % 6) n++;
  return Math.max(1, n);
}

/**
 * Borsa Istanbul caps daily moves, so a jump past the cap is a bonus issue the price feed missed.
 * Rescales the earlier bars to match and reports each one. Days without trading stretch the cap,
 * because a share can move the full limit on each of them: a real crash must never be "repaired" away.
 * Jumps under 22% are left alone. They are usually dividends.
 */
export function repairJumps(bars: Bar[], limit: (day: string) => number | null): { bars: Bar[]; splits: { day: string; ratio: number }[] } {
  const splits: { day: string; ratio: number }[] = [], out = bars.map(b => ({ ...b }));
  const stale = (i: number) => i > 0 && (bars[i].v === 0 || (bars[i].h === bars[i].l && bars[i].c === bars[i - 1].c));
  let f = 1;
  for (let i = out.length - 1; i >= 0; i--) {
    const b = out[i], next = bars[i + 1], cap = next && limit(next.d);
    if (next && cap) {
      let j = i; while (stale(j)) j--;
      const days = weekdays(bars[j].d, next.d), k = next.c / b.c, up = Math.max(0.22, (1 + cap * 1.1) ** days - 1), down = Math.max(0.22, 1 - (1 - cap * 1.1) ** days);
      if (k > 1 + up || k < 1 - down) { f *= k; splits.unshift({ day: next.d, ratio: 1 / k }); }
    }
    if (f !== 1) { b.o *= f; b.h *= f; b.l *= f; b.c *= f; b.v /= f; }
  }
  return { bars: out, splits };
}

/** The n most-traded shares over the last six months, using only what was known before `day`. */
export function mostTraded(all: Map<string, Bar[]>, day: string, n: number, allowed?: ReadonlySet<string>): string[] {
  return [...all].flatMap(([sym, b]) => {
    if (allowed && !allowed.has(sym)) return [];
    let end = b.length; while (end && b[end - 1].d >= day) end--;
    if (end < 253) return [];
    const last = b.slice(end - 126, end); // stale if it stopped trading
    if (Date.parse(day) - Date.parse(last[125].d) > 15 * 864e5) return [];
    const value = last.map(x => x.c * x.v).sort((a, c) => a - c)[63];
    return value > 0 ? [{ sym, value }] : [];
  }).sort((a, b) => b.value - a.value).slice(0, n).map(x => x.sym);
}
