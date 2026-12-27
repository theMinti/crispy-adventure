import { createServer, type ServerResponse } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import type { MarketId } from '../core/types.ts';
import { MARKET_IDS } from '../core/markets.ts';
import Anthropic from '@anthropic-ai/sdk';
import { PLAN, PLANS } from '../core/book.ts';
import { ReplaySession, type Control, type Source } from '../core/session.ts';
import { LISTS } from '../core/universe.ts';
import { AlpacaPaper } from './alpaca.ts';
import { loadHistory } from './history.ts';
import { run } from './study.ts';
import { tradeRows } from './trades.ts';
import { LiveSession } from './live.ts';
import { askRadar } from './radar.ts';

const root = join(import.meta.dirname, '../..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const mode = process.argv[2], port = Number(process.env.PORT ?? 4600);

let source = null as Source | null, rows: () => { title: string; dashboard: boolean; rows: object[] };

async function build(): Promise<void> {
  if (mode === 'explore') {
    console.log('Downloading prices and replaying 2017 to today…');
    const data = await loadHistory('2015-01-01'), to = new Date().toISOString().slice(0, 10);
    const [BIST, US] = await Promise.all(MARKET_IDS.map(async id => (await run(data, id, '2017-01-01', to)).trades)), all = tradeRows({ BIST, US });
    rows = () => ({ title: `${all.length} backtest trades on real prices, 2017 to today`, dashboard: false, rows: all });
    return;
  }
  const s = source = await connect();
  rows = () => ({ title: mode === 'replay' ? 'Trades closed so far in this replay' : 'Trades closed on paper', dashboard: true, rows: tradeRows(s.trades()) });
}
async function connect(): Promise<Source> {
  if (mode === 'replay') {
    console.log('Downloading price history…');
    const s = new ReplaySession(await loadHistory(process.env.REPLAY_FROM ?? '2022-01-01'), 'replay', 'Yahoo Finance daily history', LISTS);
    await s.warm(5);
    return s;
  }
  if (mode === 'paper') {
    const { ALPACA_KEY: k, ALPACA_SECRET: s } = process.env;
    if (!k !== !s) throw new Error('Set both ALPACA_KEY and ALPACA_SECRET, or neither.');
    const claude = process.env.CLAUDE_CALENDAR === '1' ? new Anthropic() : null;
    const radar = claude && ((id: MarketId, day: string) => askRadar(claude, id, day));
    const live = new LiveSession(join(root, 'data'), k && s ? new AlpacaPaper(k, s) : null, undefined, radar, process.env.SAFETY_LIGHTS === '0' ? PLANS.leadersNoBreaker : PLAN);
    live.start();
    return live;
  }
  throw new Error('Usage: main.ts replay | paper | explore');
}

export function isControl(x: any): x is Control {
  if (!x || typeof x !== 'object') return false;
  if (['run', 'hold', 'restart', 'skip'].includes(x.action)) return true;
  if (x.action === 'speed') return Number.isFinite(x.stepMs);
  return ['pauseBuys', 'resumeBuys', 'sellAll'].includes(x.action) && MARKET_IDS.includes(x.market);
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
await build().catch(e => { console.error(e.message); process.exit(1); });
const clients = new Set<ServerResponse>();
const live = source as Source | null;
if (live) { const s = live; s.onChange = () => { const msg = `data: ${JSON.stringify(s.snapshot())}\n\n`; for (const c of clients) c.write(msg); }; }

const server = createServer((req, res) => {
  // Only this computer, and only its own page: stops other websites from reaching the buttons.
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(req.headers.host ?? '')) { res.writeHead(403).end(); return; }
  const path = new URL(req.url ?? '/', 'http://x').pathname;
  if (path === '/api/trades') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(rows())); return; }
  if (path === '/' && !source) { res.writeHead(302, { Location: '/explore.html' }).end(); return; }
  if (path === '/api/stream' && source) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write(`data: ${JSON.stringify(source.snapshot())}\n\n`);
    clients.add(res); req.on('close', () => clients.delete(res));
    return;
  }
  if (path === '/api/control' && req.method === 'POST' && source) {
    const origin = req.headers.origin;
    if ((origin && !hosts.some(h => origin === `http://${h}`)) || req.headers['content-type'] !== 'application/json') { res.writeHead(403).end(); return; }
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1000) req.destroy(); });
    req.on('end', () => {
      let c: unknown; try { c = JSON.parse(body); } catch { /* handled below */ }
      if (!isControl(c)) { res.writeHead(400).end(); return; }
      source!.control(c); res.writeHead(204).end();
    });
    return;
  }
  const dist = join(root, 'dist'), file = normalize(join(dist, decodeURIComponent(path === '/' ? '/index.html' : path)));
  if (!file.startsWith(dist + sep) || !existsSync(file)) { res.writeHead(404).end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
server.listen(port, '127.0.0.1', () => console.log(`${source ? 'Dashboard' : 'Trade explorer'}: http://localhost:${port}`));
