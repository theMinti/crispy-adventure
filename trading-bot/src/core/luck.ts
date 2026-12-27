/**
 * Probabilistic and deflated Sharpe ratio, ported from qtmath/level10_research_ml.py in
 * https://github.com/51bodila/quant-trading-math (MIT License, Copyright (c) 2026 51bodila).
 * Method: Bailey and López de Prado, "The Deflated Sharpe Ratio" (2014).
 */
function cdf(x: number): number { // Abramowitz and Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2), z = x / Math.SQRT2;
  const e = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
  return x >= 0 ? (1 + e) / 2 : (1 - e) / 2;
}
function ppf(p: number): number { let lo = -9, hi = 9; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }

/** The best Sharpe you would expect from the luckiest of n worthless ideas. */
export function expectedMaxSharpe(n: number, sd: number): number {
  if (n <= 1) return 0;
  const g = 0.5772156649;
  return sd * ((1 - g) * ppf(1 - 1 / n) + g * ppf(1 - 1 / (n * Math.E)));
}
/** Chance that the true per-period Sharpe is above `bench`, allowing for skew and fat tails. */
export function probabilisticSharpe(x: number[], bench = 0): number {
  const n = x.length; if (n < 3) return NaN;
  const mu = x.reduce((a, b) => a + b, 0) / n, m = (k: number) => x.reduce((a, b) => a + (b - mu) ** k, 0) / n;
  const sd = Math.sqrt((m(2) * n) / (n - 1)), sr = mu / sd, skew = m(3) / m(2) ** 1.5, kurt = m(4) / m(2) ** 2;
  return cdf(((sr - bench) * Math.sqrt(n - 1)) / Math.sqrt(1 - skew * sr + ((kurt - 1) / 4) * sr * sr));
}
