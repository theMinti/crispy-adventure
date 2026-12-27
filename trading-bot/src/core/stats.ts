import type { ClosedTrade, CurvePoint } from './types.ts';

export interface Stats {
  ret: number; hold: number; cagr: number; maxDd: number; holdDd: number; sharpe: number;
  trades: number; winRate: number; profitFactor: number;
}
const drawdown = (x: number[]) => { let p = -Infinity, d = 0; for (const v of x) { p = Math.max(p, v); d = Math.max(d, 1 - v / p); } return d; };

export function stats(curve: CurvePoint[], trades: ClosedTrade[], start: number): Stats {
  const e = [start, ...curve.map(p => p.equity)], n = curve.length;
  const r = e.slice(1).map((v, i) => v / e[i] - 1);
  const mean = r.reduce((a, b) => a + b, 0) / (n || 1);
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  const win = trades.filter(t => t.pnl > 0), gain = win.reduce((a, t) => a + t.pnl, 0);
  const loss = -trades.filter(t => t.pnl <= 0).reduce((a, t) => a + t.pnl, 0);
  const end = e[e.length - 1];
  return {
    ret: end / start - 1, hold: n ? curve[n - 1].hold / start - 1 : 0, cagr: n ? (end / start) ** (252 / n) - 1 : 0,
    maxDd: drawdown(e), holdDd: drawdown([start, ...curve.map(p => p.hold)]),
    sharpe: sd ? (mean / sd) * Math.sqrt(252) : 0,
    trades: trades.length, winRate: trades.length ? win.length / trades.length : 0,
    profitFactor: loss ? gain / loss : gain ? Infinity : 0,
  };
}
