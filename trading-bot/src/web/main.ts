import { MARKETS, MARKET_IDS } from '../core/markets.ts';
import type { MarketId } from '../core/types.ts';
import type { Snapshot } from '../core/snapshot.ts';
import { ReplaySession, type Control } from '../core/session.ts';
import { synthetic } from '../core/synthetic.ts';
import { css, day, money, move } from './format.ts';
import { Ridge } from './ridge.ts';
import { Sparks } from './sparks.ts';
import { bookHtml, moodHtml, drawCurve, drawHours, feedHtml, odometer } from './panels.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sparks = new Sparks($<HTMLCanvasElement>('sparks'));
const ui = Object.fromEntries(MARKET_IDS.map(id => {
  const shore = $(`shore-${id}`), book = $(`book-${id}`), name = MARKETS[id].name;
  shore.innerHTML = `<div class="top"><h2>${name}</h2><p class="sub"></p></div><div class="odo"></div><p class="mood"></p>
    <div class="stage"><canvas class="ridge" tabindex="0" role="img" aria-label="Price lines for eight ${name} shares over 90 sessions. Use the arrow keys to read values."></canvas><div class="tip" hidden></div></div>
    <p class="note">Last 90 sessions. Each line uses its own scale. Bright, filled lines are shares the bot holds.</p>`;
  book.innerHTML = `<p class="key"><span><i style="--c:var(--${id})"></i>${name} bot</span><span><i class="dash"></i>Buying all eight and holding</span></p><canvas class="curve" role="img"></canvas><div class="rest"></div>`;
  const q = <T extends Element>(s: string, r = shore) => r.querySelector(s) as T;
  return [id, { ridge: new Ridge(q('.ridge'), q('.tip'), id), odo: q<HTMLElement>('.odo'), sub: q<HTMLElement>('.sub'), mood: q<HTMLElement>('.mood'), shore, curve: q<HTMLCanvasElement>('.curve', book), rest: q<HTMLElement>('.rest', book) }];
})) as Record<MarketId, { ridge: Ridge; odo: HTMLElement; sub: HTMLElement; mood: HTMLElement; shore: HTMLElement; curve: HTMLCanvasElement; rest: HTMLElement }>;

let shown: Snapshot | null = null, seen = -1, html: Record<string, string> = {};
const put = (el: HTMLElement, key: string, s: string) => { if (html[key] !== s) { html[key] = s; el.innerHTML = s; } };

function render(s: Snapshot) {
  const first = !shown, before = shown; shown = s;
  const label = { demo: '<b>Demo on invented prices.</b> Real company names, made-up numbers.', replay: '<b>Replay of real past prices.</b>', paper: '<b>Paper trading live quotes.</b>' }[s.mode];
  put($('mode'), 'mode', `${label}${s.mode === 'demo' ? '' : ` ${s.source}.`}`);
  $('warn').hidden = !s.warning; $('warn').textContent = s.warning ?? '';
  $('play').hidden = s.mode === 'paper';
  $('run').textContent = s.running ? 'Pause' : 'Play';
  for (const b of document.querySelectorAll<HTMLElement>('[data-ms]')) b.setAttribute('aria-pressed', String(+b.dataset.ms! === s.stepMs));
  for (const id of MARKET_IDS) {
    const v = s.markets[id], u = ui[id];
    odometer(u.odo, money(id, v.equity));
    const state = v.blocked ? `Not buying: ${v.blocked}` : v.open === false ? 'Exchange closed' : v.day ? day(v.day, true) : 'Waiting for prices';
    put(u.sub, id + 'sub', `${move(v.equity / v.start - 1)} since start. ${state}`);
    put(u.mood, id + 'mood', moodHtml(v));
    if (before && (before.markets[id].regime !== v.regime || before.markets[id].level !== v.level))
      sparks.wave(u.shore.getBoundingClientRect(), v.level === 'red' ? css('--loss') : css(`--${id}`));
    u.ridge.set(v, s.stepMs);
    drawCurve(u.curve, v);
    u.curve.setAttribute('aria-label', `Bot ${(v.stats.ret * 100).toFixed(1)}%, buy and hold ${(v.stats.hold * 100).toFixed(1)}%`);
    const active = document.activeElement as HTMLElement | null, act = u.rest.contains(active) ? active!.dataset.act : null;
    put(u.rest, id + 'rest', bookHtml(v));
    if (act && !u.rest.contains(document.activeElement)) (u.rest.querySelector(act === 'sellAll' ? '[data-act=sellAll]' : '[data-act]:not([data-act=sellAll])') as HTMLElement)?.focus();
  }
  put($('feed'), 'feed', feedHtml(s.events));
  const fresh = first ? [] : s.events.filter(e => e.id > seen);
  seen = Math.max(seen, ...s.events.map(e => e.id));
  fresh.filter(e => e.kind === 'buy' || e.kind === 'sell').forEach((e, i) => setTimeout(() => {
    const u = ui[e.market], h = u.ridge.head(e.sym!), o = u.odo.getBoundingClientRect(), lost = (e.pnl ?? 0) < 0;
    if (h) sparks.trade(e.kind as 'buy' | 'sell', h.x, h.y, { x: o.left + 120, y: o.top + o.height / 2 }, css(lost ? '--loss' : `--${e.market}`),
      e.kind === 'buy' ? `Bought ${e.sym}` : `Sold ${e.sym} ${lost ? '▼' : '▲'} ${money(e.market, e.pnl!)}`, lost);
  }, i * 140));
}

let send: (c: Control) => void;
/** Served by the bot, the page follows its stream. Opened any other way, it runs the same engine here on invented prices. */
async function connect() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && !import.meta.env.DEV;
  if (local && !location.hash.includes('demo')) {
    const es = new EventSource('/api/stream');
    es.onmessage = e => render(JSON.parse(e.data));
    es.onerror = () => { $('warn').hidden = false; $('warn').textContent = 'Lost the connection to the bot. Check that it is still running. Reconnecting.'; };
    send = c => void fetch('/api/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    return;
  }
  const s = new ReplaySession({ BIST: synthetic('BIST', 900, 11), US: synthetic('US', 900, 11) }, 'demo', 'Invented prices');
  s.control({ action: 'hold' }); await s.warm(150);
  s.onChange = () => render(s.snapshot());
  send = c => s.control(c);
  send({ action: 'run' });
}
$('run').onclick = () => send({ action: shown?.running ? 'hold' : 'run' });
document.addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLElement>('[data-ms],[data-act]'); if (!b) return;
  if (b.dataset.ms) send({ action: 'speed', stepMs: +b.dataset.ms });
  else send({ action: b.dataset.act as 'sellAll', market: b.dataset.m as MarketId });
});
addEventListener('resize', () => { if (shown) for (const id of MARKET_IDS) drawCurve(ui[id].curve, shown.markets[id]); });
drawHours($('hours')); setInterval(() => drawHours($('hours')), 30_000);
document.fonts.ready.then(connect);
