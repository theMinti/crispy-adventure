# İki Yaka

A trading bot for Borsa Istanbul and US stocks with an animated dashboard. **It trades paper money only.** There is no code path to a real-money account.

```bash
npm install
npm run demo                   # dashboard on invented prices, no network needed
npm run backtest               # the whole bot on 10 years of real daily prices
npm run validate               # does each strategy have an edge, or was it luck?
npm run replay                 # real past prices played back on the dashboard
npm run paper                  # follows live quotes and trades paper money
npm test
```

`replay` and `paper` open at http://localhost:4600. They use Yahoo Finance's free, unofficial price feed, which is meant for personal use and can change without notice. BIST prices on it run about 15 minutes late.

## Results on real prices

Run on 27 December 2026 over October 2017 to December 2026. Costs and slippage included, dividends left out.

| | Bot | Buying all eight and holding | Bot's worst fall | Holding's worst fall |
|---|---|---|---|---|
| Borsa Istanbul | +46.6% | +2,149% | 8.4% | 31.3% |
| New York | +33.1% | +725% | 8.8% | 34.3% |

**The bot made far less than simply holding the same shares.** It fell much less along the way, mostly because it sat in cash. In lira terms, 4.2% a year is a large loss after inflation.

`npm run validate` tests each strategy alone. R is profit divided by the amount risked.

| Strategy | Average R | At double costs | Half-years in profit | Random entries did as well | Verdict |
|---|---|---|---|---|---|
| Istanbul breakouts | 0.67 | 0.51 | 78% | 0.0% | passes |
| Istanbul dips | −0.02 | −0.09 | 53% | 1.4% | fails |
| New York breakouts | 0.33 | 0.31 | 56% | 6.9% | fails |
| New York dips | 0.06 | 0.04 | 68% | 0.3% | narrowly fails |

The eight shares per market were picked today, so past winners are over-represented. That flatters every number above, including the one that passes.

## How it trades

Each market has its own account (₺1,000,000 and $100,000) and a list of eight shares, set in `src/core/markets.ts`. It only buys shares trading above their 200-day average, on one of two signals:

| Strategy | Buys when | Sells when |
|---|---|---|
| Breakout | the close beats the previous 20-day high | it closes below its 50-day average, or hits a trailing stop |
| Dip | the share falls sharply for two days | it closes above its 5-day average, or after 10 sessions, or hits its stop |

Decisions use finished daily bars and trade at the next open. While the exchange is open, stops are checked once a minute.

## How it adapts

The design follows [How to Turn Claude Opus 5.6 Into a 24/7 Autonomous Trader](https://x.com/eng_khairallah1/status/2135374551097745913), adapted from crypto and intraday trading to daily share prices.

- **Market mood.** Each day the market is read as a steady trend, sideways chop or a storm. Breakouts sit out chop, and dips sit out storms.
- **Shadow trades.** Every signal is followed without money. A strategy trades at half size until it has 40 shadow trades. After that it is cut to half or nothing if recent results slip, or if its record shows no dependable edge.
- **Safety light.** Yellow (down 2% in a day, or unusually wild prices) halves new buys. Orange (down 4% in a day) stops buying. Red (down 6% in a week) sells everything and locks until you press Resume buying, even after a restart. Backtests assume someone does that after 10 sessions.
- **Post-mortems.** Each closed trade records how far ahead and behind it got, the market mood, and what went wrong.

Fixed limits: each trade risks at most 0.75% of the account if its stop is hit (a gap can lose more), one share is at most 18% of the account, and at most 5 are held per market. All of this is in `src/core/book.ts`, `regime.ts` and `shadow.ts`.

In paper mode, `data/journal.jsonl` logs every trade and skipped trade, and `data/postmortems.jsonl` holds the post-mortems. Accounts survive a restart.

## Claude calendar check (optional, uses paid API credit)

With `CLAUDE_CALENDAR=1` in `.env`, Claude looks up the next session's rate decisions and inflation releases once a day per market. It can only make the bot skip new buys for that session. It never sees an order button. Sign in with `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. It has been tested against a stand-in, not the real API.

## US orders through Alpaca (optional)

Copy `.env.example` to `.env` and add **paper** keys. US orders then go to your Alpaca paper account. If Alpaca's holdings ever differ from the bot's records at startup, buying pauses until you check.

## Before thinking about real money

- BIST has no broker connection here. To add one, write a class with the `Executor` interface in `src/core/types.ts`. Algolab from Deniz Yatırım offers customers an order API on request.
- Commission, slippage and BIST price steps are assumptions. Check them against your broker and the exchange.
- Backtests here use a share list chosen today, which makes past results look better than they would have been. They leave out dividends and tax, and lira results are not adjusted for inflation.
- The bot must stay running to act on its stops. They are not resting orders at the exchange.

## Credits

The deflated Sharpe calculation in `src/core/luck.ts` is ported from [quant-trading-math](https://github.com/51bodila/quant-trading-math) (MIT License, Copyright (c) 2026 51bodila).
