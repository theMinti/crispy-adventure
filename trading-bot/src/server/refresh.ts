import { readFileSync, writeFileSync } from 'node:fs';
import type { Bar, MarketId } from '../core/types.ts';
import { MARKETS, MARKET_IDS } from '../core/markets.ts';
import { mostTraded, repairJumps } from '../core/universe.ts';
import { fetchChart, pool, type Chart } from './yahoo.ts';

/** Adds the share lists for the current half-year: the 30 most-traded shares, from S&P 500 members and the Istanbul pool. */
const FILE = new URL('../core/universe.json', import.meta.url), u = JSON.parse(readFileSync(FILE, 'utf8'));
const now = new Date().toISOString().slice(0, 10), from = `${now.slice(0, 4)}-${now.slice(5, 7) < '07' ? '01' : '07'}-01`;
const start = new Date(Date.parse(from) - 500 * 864e5).toISOString().slice(0, 10);

async function members(): Promise<string[]> {
  const url = 'https://raw.githubusercontent.com/fja05680/sp500/master/S%26P%20500%20Historical%20Components.csv';
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }); if (!res.ok) throw new Error(`The S&P 500 member list answered ${res.status}`);
  const line = (await res.text()).trim().split(/\r?\n/).slice(1).findLast(l => l.slice(0, 10) < from)!;
  return line.slice(line.indexOf(',') + 1).replace(/"/g, '').split(',').filter(s => s !== 'GOOGL'); // same company as GOOG
}
try {
  for (const id of MARKET_IDS as MarketId[]) {
    const m = MARKETS[id], lists = u[id].lists;
    if (lists[lists.length - 1].from >= from) { console.log(`${m.name}: already up to date (${from}).`); continue; }
    const pick: string[] = id === 'US' ? await members() : u.BIST.pool;
    console.log(`${m.name}: checking ${pick.length} shares...`);
    const res = await pool(pick, 4, s => fetchChart(m.yahoo(s), m.tz, start)), all = new Map<string, Bar[]>(), names = new Map<string, string>();
    res.forEach((r, i) => { if (r.status === 'fulfilled') { const c = r.value as Chart; all.set(pick[i], repairJumps(c.bars, m.limit).bars); if (c.name) names.set(pick[i], c.name); } });
    if (all.size < pick.length * 0.9) throw new Error(`Only ${all.size} of ${pick.length} shares had prices. Try again later.`);
    const syms = mostTraded(all, from, 30), old = lists[lists.length - 1].syms;
    for (const s of syms) u[id].names[s] ??= names.get(s) ?? s;
    lists.push({ from, syms });
    console.log(`  joined: ${syms.filter(s => !old.includes(s)).join(', ') || 'none'}\n  left: ${old.filter((s: string) => !syms.includes(s)).join(', ') || 'none'}`);
  }
  const j = JSON.stringify, part = (id: string) => `"${id}": {\n"names": ${j(u[id].names)},\n${u[id].pool ? `"pool": ${j(u[id].pool)},\n` : ''}"lists": [\n${u[id].lists.map((l: object) => j(l)).join(',\n')}\n]}`;
  writeFileSync(FILE, `{\n${MARKET_IDS.map(part).join(',\n')}\n}\n`);
} catch (e: any) { console.error(e.message); process.exit(1); }
