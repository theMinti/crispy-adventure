"""Recomputes the backtest's statistics with Goldman Sachs' open-source gs-quant and compares.

    npm run backtest -- --save
    pip install gs-quant
    python tools/check_with_gs_quant.py

Uses only gs-quant functions that run offline. No Goldman account is needed.
"""
import json
import math
import pathlib
import sys

import pandas as pd
from gs_quant.timeseries import Returns, Window, max_drawdown, mean, moving_average, relative_strength_index, returns, std, volatility

file = pathlib.Path(__file__).parent.parent / "data" / "backtest.json"
if not file.exists():
    sys.exit("Run `npm run backtest -- --save` first.")
saved, bad = json.loads(file.read_text()), 0


def check(market, name, ours, theirs, tol=1e-6):
    global bad
    ok = math.isclose(ours, theirs, rel_tol=tol, abs_tol=1e-9)
    bad += not ok
    print(f"{'same' if ok else 'DIFFERENT':10}{market:16}{name:34}{ours:>16.6f}{theirs:>16.6f}")


print(f"{'':10}{'market':16}{'figure':34}{'this bot':>16}{'gs-quant':>16}")
for market, d in saved.items():
    for who in ("bot", "hold"):
        s, st = pd.Series(d[who], index=pd.to_datetime(d["days"])), d["stats"][who]
        n = len(s)
        r = returns(s)
        check(market, f"{who}: worst fall", st["maxDd"], -max_drawdown(s, Window(n, 0)).iloc[-1])
        vol = volatility(s, Window(n - 1, 0), Returns.SIMPLE, annualization_factor=252).iloc[-1] / 100
        check(market, f"{who}: Sharpe, no cash rate", st["sharpe"], mean(r, Window(n - 1, 0)).iloc[-1] * 252 / vol)
        assert math.isclose(std(r, Window(n - 1, 0)).iloc[-1] * math.sqrt(252), vol)
    p = pd.Series(d["price"], index=pd.to_datetime(d["priceDays"]))
    check(market, f"{d['priceSym']}: 200-day average", d["sma200"], moving_average(p, Window(200, 0)).iloc[-1])
    rsi = relative_strength_index(p, 14)
    check(market, f"{d['priceSym']}: 14-day RSI", d["rsi14"], float(rsi.squeeze().iloc[-1]), 1e-4)
print("All figures agree." if not bad else f"{bad} figures differ.")
sys.exit(bool(bad))
