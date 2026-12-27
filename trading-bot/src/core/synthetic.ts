import type { Bar, MarketId } from './types.ts';
import { MARKETS } from './markets.ts';
import { currentList } from './universe.ts';

function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const START: Record<string, number> = {
  THYAO: 280, GARAN: 120, ASELS: 90, KCHOL: 170, TUPRS: 140, BIMAS: 450, EREGL: 26, SISE: 40,
  AAPL: 210, MSFT: 420, NVDA: 130, AMZN: 190, JPM: 220, XOM: 112, COST: 880, SPY: 560,
};

/** Invented prices for the demo and tests: a shared market factor, calm and rough spells, no real history. */
export function synthetic(id: MarketId, days: number, seed = 7, end = '2026-12-25'): Map<string, Bar[]> {
  const m = MARKETS[id], r = rng(seed * 1000 + (id === 'US' ? 1 : 2));
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const dates: string[] = [];
  for (let t = Date.parse(`${end}T12:00:00Z`); dates.length < days; t -= 864e5) {
    const w = new Date(t).getUTCDay();
    if (w && w < 6) dates.unshift(new Date(t).toISOString().slice(0, 10));
  }
  const vol = id === 'BIST' ? 0.016 : 0.010, cap = m.limit(end) ?? 0.2;
  const st = currentList(id).map(sym => ({ sym, p: START[sym] ?? 20 + r() * 380, beta: 0.7 + r() * 0.6, drift: 0, bars: [] as Bar[] }));
  let regime = 1, left = 0;
  for (const d of dates) {
    if (left-- <= 0) { regime = r() < 0.7 ? 1 : -1; left = 30 + r() * 70; for (const s of st) s.drift = regime * 0.0008 + (r() - 0.5) * 0.002; }
    const v = vol * (regime > 0 ? 0.8 : 1.4), f = gauss() * v * 0.6;
    for (const s of st) {
      const gap = gauss() * v * 0.25, move = Math.max(-cap, Math.min(cap, s.drift + s.beta * f + gauss() * v * 0.8));
      const q = (x: number) => { const t = m.tick(x); return +(Math.round(x / t) * t).toFixed(4); };
      const o = s.p * (1 + gap * 0.5), c = s.p * (1 + move);
      const h = Math.max(o, c) * (1 + Math.abs(gauss()) * v * 0.35), l = Math.min(o, c) * (1 - Math.abs(gauss()) * v * 0.35);
      s.bars.push({ d, o: q(o), h: q(h), l: q(l), c: q(c), v: Math.round(1e6 * (0.6 + r())) });
      s.p = c;
    }
  }
  return new Map(st.map(s => [s.sym, s.bars]));
}
