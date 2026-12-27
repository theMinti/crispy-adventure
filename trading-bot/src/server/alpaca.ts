import type { Executor, Fill, Order } from '../core/types.ts';

/** Fixed to the paper-trading host on purpose. This project has no code path that trades real money. */
const BASE = 'https://paper-api.alpaca.markets/v2';
const DONE = new Set(['filled', 'canceled', 'expired', 'rejected', 'done_for_day', 'replaced']);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export class AlpacaPaper implements Executor {
  constructor(private key: string, private secret: string, private http: typeof fetch = fetch, private waitMs = 1000) {}

  private async call(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
    const res = await this.http(BASE + path, {
      method, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000),
      headers: { 'APCA-API-KEY-ID': this.key, 'APCA-API-SECRET-KEY': this.secret, 'Content-Type': 'application/json' },
    });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  }
  private async get(path: string) {
    const r = await this.call('GET', path);
    if (r.status !== 200) throw new Error(`Alpaca answered ${r.status}: ${r.json?.message ?? ''}`);
    return r.json;
  }

  async positions(): Promise<Map<string, number>> {
    return new Map((await this.get('/positions')).map((p: any) => [p.symbol, Number(p.qty)]));
  }

  async execute(o: Order): Promise<Fill | null> {
    const byId = `/orders:by_client_order_id?client_order_id=${encodeURIComponent(o.id)}`;
    // The same id may already be there if we crashed after sending. Look before sending again.
    const seen = await this.call('GET', byId);
    let order = seen.status === 200 ? seen.json : null;
    if (!order) {
      if (seen.status !== 404) throw new Error(`Alpaca answered ${seen.status}: ${seen.json?.message ?? ''}`);
      const r = await this.call('POST', '/orders', {
        symbol: o.sym, qty: String(o.qty), side: o.side, type: 'market', time_in_force: 'day', client_order_id: o.id,
      });
      if (r.status === 403 || r.status === 422) return null; // refused, e.g. not enough buying power
      if (r.status !== 200) throw new Error(`Alpaca answered ${r.status}: ${r.json?.message ?? ''}`);
      order = r.json;
    }
    for (let i = 0; i < 30 && !DONE.has(order.status); i++) { await sleep(this.waitMs); order = await this.get(`/orders/${order.id}`); }
    if (!DONE.has(order.status)) {
      await this.call('DELETE', `/orders/${order.id}`);
      for (let i = 0; i < 15 && !DONE.has(order.status); i++) { await sleep(this.waitMs); order = await this.get(`/orders/${order.id}`); }
      if (!DONE.has(order.status)) throw new Error(`Alpaca order for ${o.sym} is still open`);
    }
    const qty = Number(order.filled_qty), price = Number(order.filled_avg_price);
    return qty > 0 && price > 0 ? { qty, price, fee: 0 } : null;
  }
}
