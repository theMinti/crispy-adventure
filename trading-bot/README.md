# İki Yaka

A trading bot for Borsa Istanbul and US stocks with an animated dashboard. **It trades paper money only.** There is no code path to a real-money account.

```bash
npm install
npm run demo                   # dashboard on invented prices, no network needed
npm run backtest               # 10 years of real daily prices, printed as a table
npm run replay                 # real past prices played back on the dashboard
npm run paper                  # follows live quotes and trades paper money
npm test
```

`replay` and `paper` open at http://localhost:4600. They use Yahoo Finance's free, unofficial price feed, which is meant for personal use and can change without notice. BIST prices on it run about 15 minutes late.

## How it trades

Each market has its own account (₺1,000,000 and $100,000) and a list of eight shares, set in `src/core/markets.ts`. It only buys shares trading above their 200-day average, on one of two signals:

| Signal | Buys when | Sells when |
|---|---|---|
| Breakout | the close beats the previous 20-day high | it closes below its 50-day average, or hits a trailing stop |
| Dip | the share falls sharply for two days | it closes above its 5-day average, or after 10 sessions, or hits its stop |

Decisions use finished daily bars and trade at the next open. While the exchange is open, stops are checked once a minute.

## Limits it always applies

Set in `src/core/book.ts`:

- Each trade risks 0.75% of the account if its stop is hit. A gap can lose more.
- One share is at most 18% of the account, with at most 5 held per market.
- After losing 3% in a day, it buys nothing more that day.
- After falling 12% from its peak, it buys nothing for 20 sessions.
- It ignores stale quotes and implausible jumps, and it adjusts holdings for share splits.

Skipped trades are logged with the reason. In paper mode the full log is `data/journal.jsonl`, and the accounts survive a restart.

## US orders through Alpaca (optional)

Copy `.env.example` to `.env` and add **paper** keys. US orders then go to your Alpaca paper account. If Alpaca's holdings ever differ from the bot's records at startup, buying pauses until you check.

## Before thinking about real money

- BIST has no broker connection here. To add one, write a class with the `Executor` interface in `src/core/types.ts`. Algolab from Deniz Yatırım offers customers an order API on request.
- Commission, slippage and BIST price steps are assumptions. Check them against your broker and the exchange.
- Backtests here use a share list chosen today, which makes past results look better than they would have been. They leave out dividends and tax, and lira results are not adjusted for inflation.
- The bot must stay running to act on its stops. They are not resting orders at the exchange.
