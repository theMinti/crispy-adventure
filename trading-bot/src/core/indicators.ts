import type { Bar } from './types.ts';

export const sma = (x: number[], n: number): number =>
  x.length < n ? NaN : x.slice(-n).reduce((a, b) => a + b, 0) / n;

/** Exponential average seeded with a simple average of the first n values. */
export function ema(x: number[], n: number): number {
  if (x.length < n) return NaN;
  let e = sma(x.slice(0, n), n);
  const k = 2 / (n + 1);
  for (let i = n; i < x.length; i++) e += k * (x[i] - e);
  return e;
}

/** Wilder's RSI. */
export function rsi(x: number[], n: number): number {
  if (x.length <= n) return NaN;
  let up = 0, dn = 0;
  for (let i = 1; i <= n; i++) { const d = x[i] - x[i - 1]; if (d > 0) up += d; else dn -= d; }
  up /= n; dn /= n;
  for (let i = n + 1; i < x.length; i++) {
    const d = x[i] - x[i - 1];
    up = (up * (n - 1) + Math.max(d, 0)) / n;
    dn = (dn * (n - 1) + Math.max(-d, 0)) / n;
  }
  return up + dn === 0 ? 50 : (100 * up) / (up + dn);
}

/** Wilder's average true range. */
export function atr(b: Bar[], n: number): number {
  if (b.length <= n) return NaN;
  const tr = (i: number) => Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c));
  let a = 0;
  for (let i = 1; i <= n; i++) a += tr(i) / n;
  for (let i = n + 1; i < b.length; i++) a = (a * (n - 1) + tr(i)) / n;
  return a;
}
