import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseChart } from '../src/server/yahoo.ts';
import { AlpacaPaper } from '../src/server/alpaca.ts';
import { LiveSession, lastFinalDay, type Fetcher } from '../src/server/live.ts';
import { MARKETS } from '../src/core/markets.ts';
import { synthetic } from '../src/core/synthetic.ts';
import type { Order } from '../src/core/types.ts';

const order: Order = { id: 'id-1', sym: 'AAPL', side: 'buy', qty: 10, stopDist: 5, setup: 'dip', reason: '', day: '' };
const bars = { BIST: synthetic('BIST', 400, 3), US: synthetic('US', 400, 3) }; // last bar 2026-12-25, a Friday

test('Yahoo parsing drops empty rows and uses the exchange date', () => {
  const c = parseChart({ chart: { result: [{
    meta: { regularMarketPrice: 11, regularMarketTime: 1766995200 }, timestamp: [1766991600, 1767078000],
    indicators: { quote: [{ open: [10, null], high: [12, null], low: [9, null], close: [11, null], volume: [5, null] }] },
    events: { splits: { a: { date: 1766991600, numerator: 3, denominator: 1 } } },
  }] } }, 'Europe/Istanbul');
  assert.deepEqual(c.bars, [{ d: '2025-12-29', o: 10, h: 12, l: 9, c: 11, v: 5 }]);
  assert.deepEqual(c.splits, [{ day: '2025-12-29', ratio: 3 }]);
  assert.throws(() => parseChart({ chart: { result: null, error: { description: 'No data' } } }, 'UTC'), /No data/);
});

test("today's bar only counts once the close has settled", () => {
  const b = bars.US.get('AAPL')!;
  assert.equal(lastFinalDay(MARKETS.US, b, new Date('2026-12-25T18:00:00Z')), '2026-12-24');
  assert.equal(lastFinalDay(MARKETS.US, b, new Date('2026-12-25T21:30:00Z')), '2026-12-25');
});

const fakeHttp = (routes: Record<string, any[]>, log: string[]) => (async (url: string, init: any) => {
  const k = `${init.method} ${url.replace('https://paper-api.alpaca.markets/v2', '').split('?')[0]}`;
  log.push(k);
  const q = routes[k]; if (!q) throw new Error('unexpected ' + k);
  const [status, body] = q.length > 1 ? q.shift() : q[0];
  return new Response(status === 204 ? null : JSON.stringify(body), { status });
}) as unknown as typeof fetch;

test('Alpaca: sends once, waits for the fill, uses the real fill price', async () => {
  const log: string[] = [];
  const a = new AlpacaPaper('k', 's', fakeHttp({
    'GET /orders:by_client_order_id': [[404, {}]], 'POST /orders': [[200, { id: 'z', status: 'new' }]],
    'GET /orders/z': [[200, { id: 'z', status: 'partially_filled', filled_qty: '4' }], [200, { id: 'z', status: 'filled', filled_qty: '10', filled_avg_price: '101.5' }]],
  }, log), 1);
  assert.deepEqual(await a.execute(order), { qty: 10, price: 101.5, fee: 0 });
  assert.equal(log.filter(x => x === 'POST /orders').length, 1);
});

test('Alpaca: after a crash it picks up the order already sent', async () => {
  const log: string[] = [];
  const a = new AlpacaPaper('k', 's', fakeHttp({ 'GET /orders:by_client_order_id': [[200, { id: 'z', status: 'filled', filled_qty: '10', filled_avg_price: '99' }]] }, log), 1);
  assert.deepEqual(await a.execute(order), { qty: 10, price: 99, fee: 0 });
  assert.ok(!log.includes('POST /orders'));
});

test('live loop: signals after the close, fills next session, survives a restart, ignores stale quotes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ikiyaka-'));
  let now = new Date('2026-12-25T21:30:00Z'), stale = false;
  const get: Fetcher = async sym => {
    const h = (bars.US.get(sym) ?? bars.BIST.get(sym.replace('.IS', '')))!;
    return { bars: h, price: h.at(-1)!.c, at: now.getTime() - (stale ? 3 * 864e5 : 60_000), splits: [] };
  };
  const a = new LiveSession(dir, null, get);
  await a.tick(now);
  assert.equal(a.books.US.s.lastEval, '2026-12-25');
  assert.equal(Object.keys(a.books.US.s.positions).length, 0, 'nothing trades while closed');
  // Make the test independent of what the random prices happened to signal.
  a.books.US.s.pending = [{ ...order, sym: 'MSFT' }]; a.books.US.persist();

  now = new Date('2026-12-28T15:00:00Z'); stale = true;
  const b = new LiveSession(dir, null, get);
  await b.tick(now);
  assert.equal(b.snapshot().markets.US.open, false);
  assert.equal(b.books.US.s.pending.length, 1, 'holiday: order waits');

  stale = false; await b.tick(now);
  assert.equal(b.books.US.s.positions.MSFT.qty, 10);
  await b.tick(now);
  assert.equal(b.books.US.s.positions.MSFT.qty, 10, 'no double fill');
  assert.equal(JSON.parse(readFileSync(join(dir, 'US.json'), 'utf8')).positions.MSFT.qty, 10);
});
