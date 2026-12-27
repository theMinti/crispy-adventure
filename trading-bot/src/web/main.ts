import { MARKET_IDS } from '../core/markets.ts';
import type { MarketId } from '../core/types.ts';
import type { MarketView, Snapshot } from '../core/snapshot.ts';
import { ReplaySession, type Control } from '../core/session.ts';
import { synthetic } from '../core/synthetic.ts';
import { day, ink, money, move, pct } from './format.ts';
import { Plot } from './plot.ts';
import { Sparks } from './sparks.ts';
import { Strait } from './strait.ts';
import { CITY, COLUMNS, factsHtml, feedHtml, odometer, shareHtml, stateHtml, tableHtml, type Sort } from './panels.ts';
import RECORD from './record.json';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cache = new WeakMap<Element, string>();
const put = (el: Element, s: string) => { if (cache.get(el) !== s) { cache.set(el, s); el.innerHTML = s; } };
const press = (sel: string, on: (b: HTMLElement) => boolean) => { for (const b of document.querySelectorAll<HTMLElement>(sel)) b.setAttribute('aria-pressed', String(on(b))); };
const pickers = (name: string) => MARKET_IDS.map(id => `<button data-${name}="${id}">${CITY[id]}</button>`).join('');

const stage = $('stage'), sheet = $<HTMLDialogElement>('sheet'), share = $<HTMLDialogElement>('share'), sure = $<HTMLDialogElement>('sure'); $('tabs').innerHTML = pickers('show');
const sparks = new Sparks($<HTMLCanvasElement>('sparks'));
const shore = (id: MarketId) => {
  const a = document.createElement('section'); a.className = `shore of-${id}`; a.setAttribute('aria-label', `${CITY[id]} account`);
  a.innerHTML = `<h2>${CITY[id]}</h2><div class="odo"></div><p class="vs"></p><div class="plot"><canvas></canvas><div class="tip" hidden></div></div><dl class="facts"></dl><p class="state" role="status"></p>
    <div class="acts"><button data-act="pauseBuys" data-m="${id}" id="buy-${id}"></button><button data-act="sellAll" data-m="${id}" id="sell-${id}">Sell everything</button></div>`;
  stage.append(a); const q = <T extends HTMLElement>(s: string) => a.querySelector(s) as T;
  return { odo: q('.odo'), vs: q('.vs'), facts: q('.facts'), state: q('.state'), plot: new Plot(q<HTMLCanvasElement>('canvas'), q('.tip'), `${CITY[id]} account against holding every share on the list. Use the arrow keys to read values.`) };
};
// Built left to right, so the reading order is shore, water, water, shore.
const left = shore('BIST'), strait = new Strait(stage, $<HTMLCanvasElement>('sea'), openShare), ui = { BIST: left, US: shore('US') };

let shown: Snapshot | null = null, seen = -1, picked: { id: MarketId; sym: string; plot: Plot } | null = null;
let page: 'shares' | 'trades' | 'record' | '' = '', market: MarketId = 'BIST', log = 'trades', sort: Sort = 'strength', down = true;

function account(v: MarketView) {
  const u = ui[v.id], c = v.curve, ret = v.equity / v.start - 1, gap = ret - v.stats.hold;
  odometer(u.odo, money(v.id, v.equity));
  put(u.vs, `${move(ret)} since the start${c.length > 1 ? `, <b>${Math.abs(gap * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })} points ${gap < 0 ? 'behind' : 'ahead of'}</b> holding every share` : ''}`);
  put(document.querySelector(`#tabs [data-show=${v.id}]`)!, `${CITY[v.id]}<small>${move(ret)}</small>`);
  u.plot.set({ days: c.map(p => p.d), lines: [{ name: 'Bot', color: '--ink', y: c.map(p => p.equity) }, { name: 'Holding', color: '--soft', dash: true, y: c.map(p => p.hold) }], show: x => money(v.id, x), end: x => pct(x / v.start - 1, 0) });
  put(u.facts, factsHtml(v)); put(u.state, stateHtml(v));
  const b = $(`buy-${v.id}`), stopped = v.paused || v.locked || v.blocked?.startsWith('sitting'); b.dataset.act = stopped ? 'resumeBuys' : 'pauseBuys'; put(b, stopped ? 'Resume buying' : 'Pause buying'); b.classList.toggle('strong', !!stopped);
  $<HTMLButtonElement>(`sell-${v.id}`).disabled = !v.positions.length;
  strait.set(v);
}
function render(s: Snapshot) {
  const first = !shown; shown = s;
  put($('mode'), { demo: 'Paper money. Demo with real company names and invented prices', replay: 'Paper money. Replay of real past prices', paper: `Paper money on live quotes. ${s.source}` }[s.mode]);
  $('warn').hidden = !s.warning; $('warn').textContent = s.warning ?? '';
  $('dock').hidden = s.mode === 'paper'; put($('run'), s.running ? 'Pause' : 'Play'); press('[data-ms]', b => +b.dataset.ms! === s.stepMs);
  const today = MARKET_IDS.map(id => s.markets[id].day).sort()[1] || s.markets.BIST.days.at(-1); $('date').textContent = today ? day(today, true) : ''; $('bar').style.width = `${(s.progress ?? 0) * 100}%`;
  for (const id of MARKET_IDS) account(s.markets[id]);
  drawPage(); drawShare();
  const fresh = first ? [] : s.events.filter(e => e.id > seen && (e.kind === 'buy' || e.kind === 'sell')); seen = Math.max(seen, ...s.events.map(e => e.id));
  const small = matchMedia('(max-width: 940px)').matches;
  if (!document.querySelector('dialog[open]')) fresh.filter(e => !small || document.body.dataset.show === e.market).slice(-10).forEach((e, i) => setTimeout(() => {
    const h = strait.spot(e.market, e.sym!) ?? (() => { const r = strait.fleets[e.market].water.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 60 }; })(), o = ui[e.market].odo.getBoundingClientRect(), lost = (e.pnl ?? 0) < 0;
    sparks.trade(e.kind as 'buy' | 'sell', h.x, h.y, { x: o.left + 100, y: o.top + o.height / 2 }, lost ? '#dff4f8' : e.kind === 'buy' ? ink(document.body, '--boat') : '#ffd95e', '#10262c', e.kind === 'buy' ? `Bought ${e.sym}` : `Sold ${e.sym} ${lost ? '▼' : '▲'} ${money(e.market, e.pnl!)}`, lost);
  }, i * 120));
}

/* The side sheet: every share, every trade, and the record on real prices. */
function openPage(name: typeof page) {
  page = name; press('#sheet .bar [data-open]', b => b.dataset.open === name); const el = $('page');
  if (name === 'shares') el.innerHTML = `<h2>All shares</h2><p>The 30 most-traded shares in each market. Select a heading to sort.</p><div class="seg" role="group" aria-label="Market">${pickers('market')}</div><table><thead><tr>${COLUMNS.map(([k, n]) => `<th scope="col" data-k="${k}"><button data-sort="${k}">${n}</button></th>`).join('')}</tr></thead><tbody></tbody></table>`;
  if (name === 'trades') el.innerHTML = `<h2>What the bot did</h2><p></p><div class="seg" role="group" aria-label="Show"><button data-log="trades">Trades</button><button data-log="all">All activity</button></div>${served ? ' <p><a href="./explore.html">Sort, group and chart every trade</a></p>' : ''}<ol id="feed"></ol>`;
  if (name === 'record') {
    el.innerHTML = `<h2>Holding still wins</h2><p>The same rules on real prices, January 2017 to December 2026, with costs. The bot fell less at its worst, and earned less than holding every share on its list. Each step up the charts is the same percentage gain.</p>${MARKET_IDS.map(id => { const r = RECORD[id], n = r.points[r.points.length - 1] as [string, number, number], f = (x: number) => `${Math.round(x * 100)}%`;
      return `<h3>${CITY[id]}</h3><div class="plot"><canvas id="rec-${id}"></canvas><div class="tip" hidden></div></div><dl class="facts"><div><dt>Bot</dt><dd>${pct(n[1] - 1, 0)}</dd></div><div><dt>Holding the list</dt><dd>${pct(n[2] - 1, 0)}</dd></div><div><dt>${r.indexName}</dt><dd>${pct(r.index, 0)}</dd></div><div><dt>Bot’s worst fall</dt><dd>${f(r.fall)}</dd></div><div><dt>Holding’s worst fall</dt><dd>${f(r.holdFall)}</dd></div></dl>`; }).join('')}
      <p>Dividends are left out. The lira lost most of its value over these years: in dollars, the Istanbul account shrank by about 60%.</p><p>Nothing here can place a real-money order, and none of it is investment advice.</p>`;
    for (const id of MARKET_IDS) { const c = $<HTMLCanvasElement>(`rec-${id}`), p = RECORD[id].points as [string, number, number][]; new Plot(c, c.nextElementSibling as HTMLElement, `${CITY[id]}, bot against holding since 2017. Use the arrow keys to read values.`).set({ days: p.map(x => x[0]), log: true, lines: [{ name: 'Bot', color: '--mark', y: p.map(x => x[1]) }, { name: 'Holding', color: '--soft', dash: true, y: p.map(x => x[2]) }], show: x => pct(x - 1, 0) }); }
  }
  drawPage(); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
}
function drawPage() {
  if (!shown || !page) return; const el = $('page');
  if (page === 'shares') { press('[data-market]', b => b.dataset.market === market); for (const th of el.querySelectorAll<HTMLElement>('th')) th.dataset.k === sort ? th.setAttribute('aria-sort', down ? 'descending' : 'ascending') : th.removeAttribute('aria-sort'); put(el.querySelector('tbody')!, tableHtml(shown.markets[market], sort, down)); }
  if (page === 'trades') { press('[data-log]', b => b.dataset.log === log); put($('feed'), feedHtml(shown.events, log === 'trades')); }
}
sheet.addEventListener('close', () => { page = ''; }); $('sheet-x').onclick = () => sheet.close();

function openShare(id: MarketId, sym: string) {
  share.innerHTML = `<div class="top"><h2 id="share-h"></h2><button id="share-x">Close</button></div><p></p><div class="plot"><canvas></canvas><div class="tip" hidden></div></div><dl class="facts"></dl>`;
  picked = { id, sym, plot: new Plot(share.querySelector('canvas')!, share.querySelector('.tip')!, `${sym} price over 90 sessions. Use the arrow keys to read values.`) };
  $('share-x').onclick = () => share.close(); share.showModal(); drawShare();
}
function drawShare() {
  if (!picked || !shown) return;
  const v = shown.markets[picked.id], h = shareHtml(v, picked.sym); if (!h) { share.close(); return; }
  put(share.querySelector('h2')!, h.title); put(share.querySelector('p')!, h.say); put(share.querySelector('.facts')!, h.facts);
  const from = h.row.line.findIndex(x => x != null), y = h.row.line.slice(from) as number[], near = h.stop && h.stop > Math.min(...y) * .7;
  picked.plot.set({ days: v.days.slice(from), lines: [{ name: '', color: '--mark', y }], marks: near ? [{ y: h.stop!, name: 'Stop' }] : [], show: x => money(v.id, x, 2) });
}
share.addEventListener('close', () => { picked = null; });
for (const d of [sheet, share, sure]) d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });

let send: (c: Control) => void = () => {};
/** Selling everything can't be undone, so it is the one button that asks first. */
function askSell(id: MarketId) {
  const v = shown!.markets[id];
  sure.innerHTML = `<h2 id="sure-h">Sell all ${v.positions.length} ${CITY[id]} shares?</h2><p>They are sold at the next chance to trade. Buying then stays paused until you press Resume buying.</p><div class="acts"><button class="strong" id="sure-yes">Sell everything</button><button id="sure-no">Keep them</button></div>`;
  $('sure-yes').onclick = () => { sure.close(); send({ action: 'sellAll', market: id }); }; $('sure-no').onclick = () => sure.close(); sure.showModal(); $('sure-no').focus();
}

/** Served by the bot, the page follows its stream. Opened any other way, it runs the same engine here on invented prices. */
const served = ['localhost', '127.0.0.1'].includes(location.hostname) && !import.meta.env.DEV && !location.hash.includes('demo');
async function connect() {
  if (served) {
    const es = new EventSource('/api/stream');
    es.onmessage = e => render(JSON.parse(e.data));
    es.onerror = () => { $('warn').hidden = false; $('warn').textContent = 'Lost the connection to the bot. Check that it is still running. Reconnecting.'; };
    send = c => void fetch('/api/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    return;
  }
  const s = new ReplaySession({ BIST: synthetic('BIST', 1000, 11), US: synthetic('US', 1000, 11) }, 'demo', 'Invented prices');
  s.control({ action: 'hold' }); await s.warm(150);
  s.onChange = () => render(s.snapshot());
  send = c => s.control(c);
  send({ action: 'run' });
}
const show = (id: string) => { document.body.dataset.show = id; press('#tabs button', b => b.dataset.show === id); };
$('run').onclick = () => send({ action: shown?.running ? 'hold' : 'run' });
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return; const d = b.dataset;
  if (d.show) show(d.show); else if (d.open) openPage(d.open as 'shares'); else if (d.market) { market = d.market as MarketId; drawPage(); } else if (d.log) { log = d.log; drawPage(); }
  else if (d.sort) { down = sort === d.sort ? !down : d.sort !== 'name'; sort = d.sort as Sort; drawPage(); } else if (d.ms) send({ action: 'speed', stepMs: +d.ms });
  else if (d.act === 'sellAll') askSell(d.m as MarketId); else if (d.act === 'skip' || d.act === 'restart') send({ action: d.act }); else if (d.act) send({ action: d.act as 'pauseBuys', market: d.m as MarketId });
});
show('BIST');
document.fonts.load('700 17px "Sofia Sans Semi Condensed Variable"').catch(() => {}).then(connect);
