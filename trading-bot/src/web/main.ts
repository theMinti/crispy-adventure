import { MARKET_IDS } from '../core/markets.ts';
import type { MarketId } from '../core/types.ts';
import type { MarketView, Snapshot } from '../core/snapshot.ts';
import { ReplaySession, type Control } from '../core/session.ts';
import { synthetic } from '../core/synthetic.ts';
import { day, ink, money, move, pct } from './format.ts';
import { Plot } from './plot.ts';
import { Race } from './race.ts';
import { Sparks } from './sparks.ts';
import { Water } from './water.ts';
import { CITY, factsHtml, feedHtml, odometer, proofHtml, shareHtml, stateHtml } from './panels.ts';

for (const t of document.querySelectorAll('.tabs')) t.innerHTML = MARKET_IDS.map(id => `<button data-show="${id}">${CITY[id]}</button>`).join('');
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sparks = new Sparks($<HTMLCanvasElement>('sparks')), water = new Water($<HTMLCanvasElement>('water'));
const share = $<HTMLDialogElement>('share'), sure = $<HTMLDialogElement>('sure');
const ui = Object.fromEntries(MARKET_IDS.map(id => {
  const a = document.createElement('section'), r = document.createElement('div'); a.className = 'acct'; a.setAttribute('aria-label', CITY[id]); a.style.cssText = `--c:var(--${id});padding:0`; r.style.cssText = `--c:var(--${id})`;
  a.innerHTML = `<h2>${CITY[id]}</h2><div class="odo"></div><p class="vs"></p><div class="plot"><canvas></canvas><div class="tip" hidden></div></div><dl class="facts"></dl><p class="state" role="status"></p>
    <div class="acts"><button data-act="pauseBuys" data-m="${id}" id="buy-${id}"></button><button data-act="sellAll" data-m="${id}" id="sell-${id}">Sell everything</button></div>`;
  $('accounts').append(a); $('races').append(r); $('proof').insertAdjacentHTML('beforeend', proofHtml(id));
  const q = <T extends HTMLElement>(s: string) => a.querySelector(s) as T;
  return [id, { box: a, odo: q('.odo'), vs: q('.vs'), facts: q('.facts'), state: q('.state'), plot: new Plot(q<HTMLCanvasElement>('canvas'), q('.tip'), `${CITY[id]} account against holding every share on the list. Use the arrow keys to read values.`), race: new Race(r, CITY[id], sym => openShare(id, sym)) }];
})) as Record<MarketId, { box: HTMLElement; odo: HTMLElement; vs: HTMLElement; facts: HTMLElement; state: HTMLElement; plot: Plot; race: Race }>;

let shown: Snapshot | null = null, seen = -1, log = 'trades', picked: { id: MarketId; sym: string; plot: Plot } | null = null;
const cache = new WeakMap<Element, string>();
const put = (el: Element, s: string) => { if (cache.get(el) !== s) { cache.set(el, s); el.innerHTML = s; } };
const press = (sel: string, on: (b: HTMLElement) => boolean) => { for (const b of document.querySelectorAll<HTMLElement>(sel)) b.setAttribute('aria-pressed', String(on(b))); };

function account(v: MarketView) {
  const u = ui[v.id], c = v.curve, ret = v.equity / v.start - 1;
  odometer(u.odo, money(v.id, v.equity));
  const gap = ret - v.stats.hold;
  put(u.vs, `${move(ret)} since the start${c.length > 1 ? `, <b>${Math.abs(gap * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })} points ${gap < 0 ? 'behind' : 'ahead of'}</b> holding every share on the list` : ''}`);
  for (const b of document.querySelectorAll(`.tabs [data-show=${v.id}]`)) put(b, `${CITY[v.id]}<small>${move(ret)}</small>`);
  u.plot.set({ days: c.map(p => p.d), lines: [{ name: 'Holding', color: '--soft', dash: true, y: c.map(p => p.hold) }, { name: 'Bot', color: `--${v.id}`, y: c.map(p => p.equity) }].reverse(), show: x => money(v.id, x), end: x => pct(x / v.start - 1, 0) });
  put(u.facts, factsHtml(v)); put(u.state, stateHtml(v));
  const b = $(`buy-${v.id}`), stopped = v.paused || v.locked || v.blocked?.startsWith('sitting'); b.dataset.act = stopped ? 'resumeBuys' : 'pauseBuys'; put(b, stopped ? 'Resume buying' : 'Pause buying'); b.classList.toggle('strong', !!stopped);
  $<HTMLButtonElement>(`sell-${v.id}`).disabled = !v.positions.length;
  u.race.set(v);
}
function render(s: Snapshot) {
  const first = !shown, before = shown; shown = s;
  put($('mode'), { demo: 'Demo with real company names and invented prices', replay: 'Replay of real past prices', paper: `Trading live quotes with paper money. ${s.source}` }[s.mode]);
  $('warn').hidden = !s.warning; $('warn').textContent = s.warning ?? '';
  $('dock').hidden = s.mode === 'paper';
  put($('run'), s.running ? 'Pause' : 'Play'); press('[data-ms]', b => +b.dataset.ms! === s.stepMs);
  const today = MARKET_IDS.map(id => s.markets[id].day).sort()[1] || s.markets.BIST.days.at(-1); $('date').textContent = today ? day(today, true) : ''; $('bar').style.width = `${(s.progress ?? 0) * 100}%`;
  for (const id of MARKET_IDS) {
    account(s.markets[id]);
    if (before && before.markets[id].level !== s.markets[id].level) { const o = ui[id].odo.getBoundingClientRect(); water.drop(o.left + 80, o.top + 40, s.markets[id].level === 'green' ? '#5fe39a' : s.markets[id].level === 'yellow' ? '#ffe27a' : '#ff7a66'); }
  }
  put($('feed'), feedHtml(s.events, log === 'trades')); drawShare();
  const fresh = first ? [] : s.events.filter(e => e.id > seen && (e.kind === 'buy' || e.kind === 'sell'));
  seen = Math.max(seen, ...s.events.map(e => e.id));
  const small = matchMedia('(max-width: 860px)').matches;
  fresh.filter(e => !small || document.body.dataset.show === e.market).slice(-10).forEach((e, i) => setTimeout(() => {
    const u = ui[e.market], h = u.race.spot(e.sym!), o = u.odo.getBoundingClientRect(), lost = (e.pnl ?? 0) < 0, home = { x: o.left + 120, y: o.top + o.height / 2 };
    water.drop(home.x, home.y, ink(u.box, `--${e.market}`));
    sparks.trade(e.kind as 'buy' | 'sell', h.left + Math.min(h.width * .55, 340), h.top + h.height / 2, home, ink(document.body, lost ? '--loss' : `--${e.market}`), ink(document.body, '--bg'),
      e.kind === 'buy' ? `Bought ${e.sym}` : `Sold ${e.sym} ${lost ? '▼' : '▲'} ${money(e.market, e.pnl!)}`, lost);
  }, i * 110));
}

function openShare(id: MarketId, sym: string) {
  share.innerHTML = `<div class="top"><h2 id="share-h"></h2><button id="share-x">Close</button></div><p></p><div class="plot"><canvas></canvas><div class="tip" hidden></div></div><dl class="facts"></dl>`;
  picked = { id, sym, plot: new Plot(share.querySelector('canvas')!, share.querySelector('.tip')!, `${sym} price over 90 sessions. Use the arrow keys to read values.`) };
  $('share-x').onclick = () => share.close(); share.style.setProperty('--c', `var(--${id})`); share.showModal(); drawShare();
}
function drawShare() {
  if (!picked || !shown) return;
  const v = shown.markets[picked.id], h = shareHtml(v, picked.sym); if (!h) { share.close(); return; }
  put(share.querySelector('h2')!, h.title); put(share.querySelector('p')!, h.say); put(share.querySelector('.facts')!, h.facts);
  const from = h.row.line.findIndex(x => x != null), y = h.row.line.slice(from) as number[], near = h.stop && h.stop > Math.min(...y) * .7;
  picked.plot.set({ days: v.days.slice(from), lines: [{ name: '', color: `--${v.id}`, y }], marks: near ? [{ y: h.stop!, name: 'Stop' }] : [], show: x => money(v.id, x, 2) });
}
share.addEventListener('close', () => { picked = null; });
for (const d of [share, sure]) d.addEventListener('click', e => { if (e.target === d) d.close(); });

let send: (c: Control) => void = () => {};
/** Selling everything can't be undone, so it is the one button that asks first. */
function askSell(id: MarketId) {
  const v = shown!.markets[id];
  sure.innerHTML = `<h2 id="sure-h">Sell all ${v.positions.length} ${CITY[id]} shares?</h2><p>They are sold at the next chance to trade. Buying then stays paused until you press Resume buying.</p><div class="acts"><button class="strong" id="sure-yes">Sell everything</button><button id="sure-no">Keep them</button></div>`;
  $('sure-yes').onclick = () => { sure.close(); send({ action: 'sellAll', market: id }); }; $('sure-no').onclick = () => sure.close(); sure.showModal(); $('sure-no').focus();
}

/** Served by the bot, the page follows its stream. Opened any other way, it runs the same engine here on invented prices. */
async function connect() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && !import.meta.env.DEV;
  if (local && !location.hash.includes('demo')) {
    $('explore').hidden = false;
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
const show = (id: string) => { document.body.dataset.show = id; press('.tabs button', b => b.dataset.show === id); };
const setLog = (x: string) => { log = x; press('[data-log]', b => b.dataset.log === x); if (shown) put($('feed'), feedHtml(shown.events, x === 'trades')); };
$('run').onclick = () => send({ action: shown?.running ? 'hold' : 'run' });
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('button'); if (!b) return; const d = b.dataset;
  if (d.show) show(d.show); else if (d.log) setLog(d.log); else if (d.ms) send({ action: 'speed', stepMs: +d.ms });
  else if (d.act === 'sellAll') askSell(d.m as MarketId); else if (d.act === 'skip' || d.act === 'restart') send({ action: d.act }); else if (d.act) send({ action: d.act as 'pauseBuys', market: d.m as MarketId });
});
show('BIST'); setLog('trades');
document.fonts.ready.then(connect);
