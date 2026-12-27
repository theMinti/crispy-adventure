# İki Yaka

A trading bot for Borsa Istanbul and US stocks with an animated dashboard. **It trades paper money only.** There is no code path to a real-money account.

```bash
npm install
npm run demo                   # dashboard on invented prices, no network needed
npm run replay                 # real past prices played back on the dashboard
npm run paper                  # follows live quotes and trades paper money
npm run explore                # sort, group and chart every backtest trade
npm run backtest               # the bot on real prices since 2017, or --from=2007-01-01
                               # -- --save also refreshes the dashboard's track record
npm run validate               # every strategy on two periods, double costs, random picks
npm run universe               # refresh the share lists, each January and July
npm test
```

The pages open at http://localhost:4600. Prices come from Yahoo Finance's free, unofficial feed, which is meant for personal use and can change without notice. BIST prices on it run about 15 minutes late.

## The dashboard

The bot paints. The screen is an open account ledger, Istanbul on the left page and New York on the right, bound in marbled paper that the bot marbles as it trades. The paint follows the real rules of *ebru*, Turkish marbling: a new drop pushes everything else outward by its own area, and a comb or stylus drags what it touches.

- **A drop** is a share the bot bought. Bigger means more money in it.
- **A ring** means the share gained another 10%.
- **A flower** is a share sold at a profit, **a swirl** one sold at a loss.
- **The comb** is the ranking. Longer teeth rose more over the past year, and coloured teeth are shares the bot holds. It is pulled through the paint at each monthly check.
- **The stamp** says what the bot may do now, in the colour of its safety light.
- **Prints** are lifted off at each year-end and last as long as the page stays open. The next year starts on fresh paint.

Drag through the paint to stir it. That changes only the picture. All controls are on the spine.

## How it trades

Each market has its own account (₺1,000,000 and $100,000) and a list of the 30 most-traded shares, redrawn every January and July.

- **Once a month** it ranks the list by return over the past year, leaving out the latest month. It buys the top ten in equal amounts, skipping any share that fell or is below its 200-day average.
- **It keeps a share** until it drops out of the top fifteen, which avoids paying to swap near-equals. Each share also has a wide protective stop.
- **When the market as a whole** is below its 200-day average, it sells and holds cash.
- **Safety light.** Yellow (down 2% in a day, or unusually wild prices) halves new buys. Orange (down 4% in a day) stops buying. Red (down 6% in a week) sells everything and locks until you press Resume buying, even after a restart.

Decisions use finished daily bars and trade at the next open. While the exchange is open, stops are checked once a minute. The rules are in `src/core/book.ts`.

## Results on real prices

January 2017 to December 2026. Costs and slippage included, dividends left out.

| | Bot | Holding the whole list | Main index | Bot's worst fall | Holding's worst fall |
|---|---|---|---|---|---|
| Borsa Istanbul | +488% | +1,433% | +1,324% (BIST 100) | 26% | 35% |
| New York | +268% | +318% | +229% (S&P 500 fund) | 24% | 32% |

**Holding the same list earned more in both markets.** In dollars the Istanbul account lost about 60%, because the lira fell so far. In New York the bot beat the S&P 500 fund before dividends, which would narrow that gap.

### Fair share lists

Version 0.1 tested on eight shares picked today, which favours past winners. Now the bot may only pick from the 30 shares that were most traded *at that time*. On these fair lists the old breakout-and-dip bot made +55% in Istanbul and +6% in New York.

Some bias remains. Yahoo has no prices for many companies that were taken over or went bust: it covers about 54% of the S&P 500's 2007 members, 76% for 2017 and 98% today. The Istanbul lists are drawn from a hand-made pool of 182 shares, because no free record of past BIST 30 members was found.

### Choosing the strategy

Five variants were compared on 2007 to 2016, then run on 2017 to 2026. The first three rows are different strategies, the last two are variants of the one in use.

| | Istanbul 2007–16 | New York 2007–16 | Istanbul 2017–26 | New York 2017–26 |
|---|---|---|---|---|
| Breakouts and dips (old bot) | −4% | +5% | +55% | +6% |
| Breakouts only | −48% | +33% | +213% | +130% |
| **Leaders (in use)** | **+11%** | **+19%** | **+488%** | **+268%** |
| Leaders, no safety lights | +15% | +39% | +951% | +491% |
| Leaders, no lights, never in cash | −19% | +65% | +1,362% | +695% |
| Holding the whole list | +82% | +72% | +1,433% | +318% |

- From 2007 to 2016 every variant trailed holding in both markets.
- Averaged over both markets, the three leader variants had the best return for their risk in 2007 to 2016 (Sharpe 0.24 without lights, 0.20 without lights or cash, 0.18 as used). So the version in use was not the top scorer. The lights stay on by default because they limit losses. From 2017 the worst fall was 26% and 24% with them, 40% and 38% without. `SAFETY_LIGHTS=0` in `.env` turns them off.
- With the lights on, the lock tripped 23 times in Istanbul and 20 in New York from 2017, and made 422 of the 620 sales. The backtest assumes you press Resume buying after 10 sessions each time.
- The later period is not untouched evidence: all variants were run on it, and buying past winners was already known to have worked in those years.

For the strategy in use, 2017 on:

| | At double costs | Same rules, shares picked at random | Random did as well | Chance it truly beats holding |
|---|---|---|---|---|
| Istanbul | +395% | +259% | 0 of 40 | 0% |
| New York | +254% | +177% | 1 of 40 | 2% |

So ranking by strength beats picking at random, but nothing here suggests it beats simply holding.

### Checking the maths

`tools/check_with_gs_quant.py` recomputes the worst falls, Sharpe ratios, a 200-day average and an RSI with Goldman Sachs' gs-quant. All 12 figures agree. It needs Python and `pip install gs-quant`, but no Goldman account.

## Paper trading

`npm run paper` keeps its accounts in `data/`, so they survive a restart. `data/journal.jsonl` logs every trade and refusal, and `data/postmortems.jsonl` how each trade went. The computer has to stay on: stops are checked by the bot and are not resting orders at the exchange.

**US orders through Alpaca (optional).** Copy `.env.example` to `.env` and add **paper** keys. If Alpaca's holdings differ from the bot's records at startup, buying pauses until you check.

**Claude calendar check (optional, uses paid API credit).** With `CLAUDE_CALENDAR=1`, Claude looks up the next session's rate decisions and inflation releases once a day per market. It can only make the bot wait with new buys. Sign in with `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`.

Both have only been tested against stand-ins, not the real services.

## Before thinking about real money

- BIST has no broker connection here. To add one, write a class with the `Executor` interface in `src/core/types.ts`. Algolab from Deniz Yatırım offers customers an order API on request.
- Commission, slippage and BIST price steps are assumptions. Check them against your broker and the exchange.
- Yahoo misses some BIST bonus issues. The bot repairs jumps larger than the exchange's daily limit allows, which is a good guess rather than a record.
- Tax is left out, and lira results are not adjusted for inflation.

## Credits

- Safety lights, market moods and shadow trades follow [How to Turn Claude Opus 5.6 Into a 24/7 Autonomous Trader](https://x.com/eng_khairallah1/status/2135374551097745913). Moods and shadow trades now run only in the old strategy.
- The trade explorer is built on [Perspective](https://github.com/perspective-dev/perspective) (Apache-2.0).
- Statistics are cross-checked with [gs-quant](https://github.com/goldmansachs/gs-quant) (Apache-2.0).
- S&P 500 membership comes from [fja05680/sp500](https://github.com/fja05680/sp500) (MIT, `licenses/sp500.txt`).
- The deflated Sharpe calculation in `src/core/luck.ts` is ported from [quant-trading-math](https://github.com/51bodila/quant-trading-math) (MIT, `licenses/quant-trading-math.txt`).
