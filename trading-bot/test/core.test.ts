import test from 'node:test';
import assert from 'node:assert/strict';
import { atr, ema, rsi, sma } from '../src/core/indicators.ts';
import { MARKETS, inSession, roundTick } from '../src/core/markets.ts';
import { Book, PaperExecutor, RISK } from '../src/core/book.ts';
import { Replay } from '../src/core/replay.ts';
import { synthetic } from '../src/core/synthetic.ts';
import type { Order } from '../src/core/types.ts';

const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const order = (o: Partial<Order>): Order => ({ id: 'x', sym: 'AAPL', side: 'buy', qty: 10, stopDist: 5, setup: 'breakout', reason: '', day: '', ...o });
const run = async (seed: number) => { const r = new Replay({ BIST: synthetic('BIST', 700, seed), US: synthetic('US', 700, seed) }); while (await r.step()); return r; };

test('indicators', () => {
  near(sma([1, 2, 3, 4], 2), 3.5);
  near(ema([1, 2, 3, 4], 2), 3.5);
  assert.equal(rsi([1, 2, 3, 4, 5], 2), 100);
  assert.equal(rsi([5, 4, 3, 2, 1], 2), 0);
  near(atr([1, 2, 3, 4].map(i => ({ d: '', o: i, h: i + 1, l: i - 1, c: i, v: 0 })), 2), 2);
});

test('prices round against us onto the exchange step', () => {
  assert.equal(roundTick(MARKETS.BIST, 283.1, 'buy'), 283.25);
  assert.equal(roundTick(MARKETS.BIST, 283.1, 'sell'), 283);
  assert.equal(roundTick(MARKETS.US, 10.001, 'buy'), 10.01);
  assert.equal(roundTick(MARKETS.US, 10.01, 'buy'), 10.01);
});

test('session hours follow each exchange, including US daylight saving', () => {
  assert.equal(inSession(MARKETS.BIST, new Date('2026-12-28T07:00:00Z')), true);
  assert.equal(inSession(MARKETS.BIST, new Date('2026-12-28T15:00:00Z')), false);
  assert.equal(inSession(MARKETS.US, new Date('2026-12-28T13:45:00Z')), false);
  assert.equal(inSession(MARKETS.US, new Date('2026-07-01T13:45:00Z')), true);
  assert.equal(inSession(MARKETS.US, new Date('2026-12-27T15:00:00Z')), false);
});

test('a share locked at its BIST limit cannot be traded that way', async () => {
  const x = new PaperExecutor(MARKETS.BIST);
  assert.equal(await x.execute(order({ side: 'buy' }), 110, 100), null);
  assert.equal(await x.execute(order({ side: 'sell' }), 90, 100), null);
  assert.ok(await x.execute(order({ side: 'sell' }), 110, 100));
});

test('cash accounting: equity change equals closed plus open profit', async () => {
  for (const seed of [1, 2, 3]) {
    const r = await run(seed);
    for (const b of Object.values(r.books)) {
      const closed = b.s.trades.reduce((a, t) => a + t.pnl, 0);
      const open = Object.values(b.s.positions).reduce((a, p) => a + (p.last - p.entry) * p.qty - p.fees, 0);
      near(b.equity, b.m.startCash + closed + open, 1e-4);
      assert.ok(b.s.trades.length > 5, 'strategy should trade');
      assert.ok(b.s.cash >= 0);
      assert.ok(Object.keys(b.s.positions).length <= RISK.maxOpen);
    }
  }
});

test('no lookahead: changing the future does not change past decisions', async () => {
  const a = { BIST: synthetic('BIST', 500, 4), US: synthetic('US', 500, 4) };
  const b = structuredClone(a);
  const cut = a.US.get('AAPL')![400].d;
  for (const h of [...b.US.values(), ...b.BIST.values()]) for (const x of h) if (x.d > cut) { x.o *= 3; x.h *= 3; x.l *= 3; x.c *= 3; }
  const ra = new Replay(a), rb = new Replay(b);
  while (ra.days[ra.i] <= cut) { await ra.step(); await rb.step(); }
  assert.deepEqual(ra.books.US.s, rb.books.US.s);
  assert.deepEqual(ra.books.BIST.s, rb.books.BIST.s);
});

test('gap through a stop sells at the open, not at the stop', async () => {
  const b = new Book(MARKETS.US, new PaperExecutor(MARKETS.US));
  b.beginDay('2026-01-05');
  b.s.pending.push(order({}));
  await b.fillPending(new Map([['AAPL', 100]]), new Map());
  await b.checkStops(() => ({ open: 80, low: 79 }), new Map());
  assert.ok(b.s.trades[0].exit <= 80);
  assert.deepEqual(b.s.positions, {});
});

test('a split keeps value, entry and stop consistent, once', async () => {
  const b = new Book(MARKETS.US, new PaperExecutor(MARKETS.US));
  b.beginDay('2026-01-05');
  b.s.pending.push(order({}));
  await b.fillPending(new Map([['AAPL', 100]]), new Map());
  b.mark(new Map([['AAPL', 100]]));
  const eq = b.equity;
  b.applySplit('AAPL', '2026-01-06', 2); b.applySplit('AAPL', '2026-01-06', 2);
  assert.equal(b.s.positions.AAPL.qty, 20);
  assert.equal(b.s.holdBase.AAPL, 50);
  near(b.equity, eq, 1e-6);
});

test('pausing refuses buys but still sells', async () => {
  const b = new Book(MARKETS.US, new PaperExecutor(MARKETS.US));
  b.beginDay('2026-01-05');
  b.s.pending.push(order({}));
  await b.fillPending(new Map([['AAPL', 100]]), new Map());
  b.sellAll();
  b.s.pending.push(order({ sym: 'MSFT', id: 'y' }));
  await b.fillPending(new Map([['AAPL', 101], ['MSFT', 50]]), new Map());
  assert.deepEqual(b.s.positions, {});
  assert.equal(b.s.pending.length, 0);
});

test('a sell that could not trade is retried under a new order id', async () => {
  const ids: string[] = [];
  const b = new Book(MARKETS.US, { execute: async o => { ids.push(o.id); return o.side === 'sell' && ids.length < 3 ? null : { qty: o.qty, price: 100, fee: 0 }; } });
  b.beginDay('2026-01-05');
  b.s.pending.push(order({}));
  await b.fillPending(new Map([['AAPL', 100]]), new Map());
  b.sellAll();
  await b.fillPending(new Map([['AAPL', 100]]), new Map());
  await b.fillPending(new Map([['AAPL', 100]]), new Map());
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual([b.s.positions, b.s.pending], [{}, []]);
});
