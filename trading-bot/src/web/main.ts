import { MARKET_IDS } from '../core/markets.ts';
import type { MarketId } from '../core/types.ts';
import type { MarketView, Snapshot } from '../core/snapshot.ts';
import { ReplaySession, type Control } from '../core/session.ts';
import { synthetic } from '../core/synthetic.ts';
import { day, money, pct } from './format.ts';
import { Plot } from './plot.ts';
import { Page } from './page.ts';
import { CITY, COLUMNS, feedHtml, shareHtml, tableHtml, type Sort } from './panels.ts';
import RECORD from './record.json';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cache = new WeakMap<Element, string>();
const put = (el: Element, s: string) => { if (cache.get(el) !== s) { cache.set(el, s); el.innerHTML = s; } };
const press = (sel: string, on: (b: HTMLElement) => boolean) => { for (const b of document.querySelectorAll<HTMLElement>(sel)) b.setAttribute('aria-pressed', String(on(b))); };
const pickers = (name: string) => MARKET_IDS.map(id => `<button data-${name}="${id}">${CITY[id]}</button>`).join('');

const sheet = $<HTMLDialogElement>('sheet'), share = $<HTMLDialogElement>('share'), sure = $<HTMLDialogElement>('sure'); $('tabs').innerHTML = pickers('show');
const pages: Record<MarketId, Page> = { BIST: new Page('BIST', s => openShare('BIST', s)), US: new Page('US', s => openShare('US', s)) };
$('spine').before(pages.BIST.el); $('spine').after(pages.US.el);

type Name = 'how' | 'shares' | 'trades' | 'record' | 'prints';
let shown: Snapshot | null = null, picked: { id: MarketId; sym: string; plot: Plot } | null = null;
let page: Name | '' = '', market: MarketId = 'BIST', log = 'trades', sort: Sort = 'strength', down = true;
let prints: { id: MarketId; year: string; ret: number; src: string }[] = [];

/** At each year-end the paper is laid on the paint and lifted off as a print. */
function lift(was: MarketView, now: MarketView) {
  const y = was.day.slice(0, 4), p = pages[was.id]; if (!y || !now.day || now.day.slice(0, 4) <= y || !p.tray.ready) return;
  const before = was.curve.filter(c => c.d < y).pop()?.equity ?? was.start, src = p.tray.print(), ret = was.equity / before - 1;
  prints.push({ id: was.id, year: y, ret, src }); p.renew(); drawPage();
  const r = p.el.getBoundingClientRect(), to = document.querySelector('nav [data-open=prints]')!.getBoundingClientRect(); if (!r.width || document.querySelector('dialog[open]') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const f = document.createElement('figure'); f.className = 'lift'; f.innerHTML = `<img alt="" src="${src}"><figcaption>${CITY[was.id]} ${y}, ${pct(ret, 0)}</figcaption>`; f.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; document.body.append(f);
  const dx = to.left + to.width / 2 - r.left - r.width / 2, dy = to.top + to.height / 2 - r.top - r.height / 2;
  f.animate([{ transform: 'none', opacity: 0 }, { transform: 'scale(.62) rotate(-3deg)', opacity: 1, offset: .12 }, { transform: 'scale(.6) rotate(-2deg)', opacity: 1, offset: .7 }, { transform: `translate(${dx}px, ${dy}px) scale(.05)`, opacity: .4 }], { duration: 2400, easing: 'ease-in-out' }).onfinish = () => f.remove();
}
function render(s: Snapshot) {
  const back = shown && s.mode !== 'paper' && (s.progress ?? 0) < (shown.progress ?? 0), first = !shown || !!back;
  if (back) { prints = []; for (const id of MARKET_IDS) pages[id].clear(); } else if (shown) for (const id of MARKET_IDS) lift(shown.markets[id], s.markets[id]);
  shown = s;
  put($('mode'), { demo: 'Paper money. Real company names, invented prices.', replay: 'Paper money. Real past prices.', paper: `Paper money, live quotes. ${s.source}.` }[s.mode]);
  $('warn').hidden = !s.warning; $('warn').textContent = s.warning ?? '';
  $('dock').hidden = s.mode === 'paper'; put($('run'), s.running ? 'Pause' : 'Play'); press('[data-ms]', b => +b.dataset.ms! === s.stepMs);
  const today = MARKET_IDS.map(id => s.markets[id].day).sort()[1] || s.markets.BIST.days.at(-1); $('date').textContent = today ? day(today, true) : ''; $('bar').style.setProperty('--at', `${(s.progress ?? 0) * 100}%`);
  for (const id of MARKET_IDS) { const v = s.markets[id]; pages[id].set(v, first); put(document.querySelector(`#tabs [data-show=${id}]`)!, `${CITY[id]} ${pct(v.equity / v.start - 1)}`); }
  drawPage(); drawShare();
}

/* The page that turns over the right-hand side. */
function openPage(name: typeof page) {
  page = name; press('#sheet .bar [data-open]', b => b.dataset.open === name); const el = $('page');
  if (name === 'how') el.innerHTML = `<h2>How to read it</h2><p>This is ebru, Turkish paper marbling. The same marbled paper was used to bind account ledgers. The blue and green paint is only the ground. Everything on top of it is something the bot did.</p>
    <dl class="how"><div><dt>A drop of colour</dt><dd>The bot bought a share. The tag shows its name and result so far, and a bigger drop means more money in it. Everything already on the tray is pushed aside to make room.</dd></div><div><dt>A ring</dt><dd>That share gained another 10%.</dd></div><div><dt>A flower</dt><dd>The share was sold at a profit.</dd></div><div><dt>A swirl</dt><dd>The share was sold at a loss.</dd></div>
    <div><dt>The comb</dt><dd>The ranking. Each tooth is a share, and longer teeth rose more over the past year. A coloured tooth is a share the bot holds, in the same colour as its drop. Once a month, when the bot checks the ranking, the comb is pulled through the paint.</dd></div>
    <div><dt>The stamp</dt><dd>What the bot may do now. Green means clear to buy, yellow half size, orange no buying, and red means it sold everything and locked.</dd></div><div><dt>Prints</dt><dd>At each year-end the picture is lifted off as a print, and the next year starts on fresh paint. Each print is kept with that year’s result for as long as this page stays open.</dd></div><div><dt>Your hand</dt><dd>Drag through the paint to stir it. It changes only the picture.</dd></div></dl>`;
  if (name === 'prints') el.innerHTML = '<h2>Prints</h2><p>One for each market at every year-end, with that year’s result. They last as long as this page stays open.</p><div class="prints"></div>';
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
  if (page === 'prints') put(el.querySelector('.prints')!, prints.length ? [...prints].reverse().map(p => `<figure><img src="${p.src}" alt="Marbled print of the ${CITY[p.id]} account in ${p.year}"><figcaption><b>${CITY[p.id]} ${p.year}</b> ${pct(p.ret)}</figcaption></figure>`).join('') : '<p>The first print is lifted at the end of the year.</p>');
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
  if (d.show) show(d.show); else if (d.open) openPage(d.open as Name); else if (d.market) { market = d.market as MarketId; drawPage(); } else if (d.log) { log = d.log; drawPage(); }
  else if (d.sort) { down = sort === d.sort ? !down : d.sort !== 'name'; sort = d.sort as Sort; drawPage(); } else if (d.ms) send({ action: 'speed', stepMs: +d.ms });
  else if (d.act === 'sellAll') askSell(d.m as MarketId); else if (d.act === 'skip' || d.act === 'restart') send({ action: d.act }); else if (d.act) send({ action: d.act as 'pauseBuys', market: d.m as MarketId });
});
show('BIST');
Promise.all([document.fonts.load('700 15px "Alegreya Sans"'), document.fonts.load('400 50px "Abril Fatface"')]).catch(() => {}).then(connect);
