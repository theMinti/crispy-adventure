import { MARKETS, MARKET_IDS, inSession, localClock } from '../core/markets.ts';
import type { MarketId, BotEvent } from '../core/types.ts';
import type { MarketView } from '../core/snapshot.ts';
import { css, day, esc, money, move, pct } from './format.ts';

/** Rolling digits. Only the columns that changed move. */
export function odometer(el: HTMLElement, text: string) {
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', text);
  const shape = text.replace(/\d/g, '0');
  if (el.dataset.shape !== shape) {
    el.dataset.shape = shape;
    el.innerHTML = [...text].map(ch => /\d/.test(ch) ? `<span><i>${[...'0123456789'].map(d => `<b>${d}</b>`).join('')}</i></span>` : `<span>${ch}</span>`).join('');
  }
  [...text].forEach((ch, i) => { const r = el.children[i].querySelector('i'); if (r) r.style.transform = `translateY(${-ch * 10}%)`; });
}

export function drawCurve(c: HTMLCanvasElement, v: MarketView) {
  const d = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d')!;
  c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
  const p = v.curve; if (p.length < 2) return;
  const all = [v.start, ...p.flatMap(x => [x.equity, x.hold])], lo = Math.min(...all), hi = Math.max(...all), pad = 64;
  const X = (i: number) => (i / (p.length - 1)) * (w - pad), Y = (x: number) => 12 + (1 - (x - lo) / (hi - lo || 1)) * (h - 36);
  g.font = '13px "Archivo Variable", sans-serif'; g.fillStyle = css('--mist'); g.strokeStyle = css('--line'); g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, Y(v.start)); g.lineTo(w - pad, Y(v.start)); g.stroke();
  g.fillText(day(p[0].d, true), 0, h - 4); g.textAlign = 'right'; g.fillText(day(p[p.length - 1].d, true), w - pad, h - 4); g.textAlign = 'left';
  const line = (k: 'equity' | 'hold', color: string, dash: number[]) => {
    g.beginPath(); p.forEach((x, i) => (i ? g.lineTo(X(i), Y(x[k])) : g.moveTo(X(i), Y(x[k])))); g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.setLineDash([]);
  };
  line('hold', css('--mist'), [5, 4]); line('equity', css(`--${v.id}`), []);
  const e = p[p.length - 1]; let ye = Y(e.equity) + 4, yh = Y(e.hold) + 4;
  if (Math.abs(ye - yh) < 16) { const m = (ye + yh) / 2, s = ye <= yh ? -8 : 8; ye = m + s; yh = m - s; }
  g.fillText(pct(e.hold / v.start - 1), w - pad + 8, yh); g.fillStyle = css('--slip'); g.font = '700 13px "Archivo Variable", sans-serif'; g.fillText(pct(e.equity / v.start - 1), w - pad + 8, ye);
}

export function bookHtml(v: MarketView) {
  const s = v.stats, name = MARKETS[v.id].name, few = s.trades < 1;
  const rows = v.positions.map(p => {
    const lo = Math.min(p.stop, p.last), hi = Math.max(p.entry, p.last) + (p.entry - p.stop > 0 ? (p.entry - p.stop) * .4 : p.entry * .02);
    const at = (x: number) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo || 1)) * 100)), a = at(p.entry), b = at(p.last), gain = p.last / p.entry - 1;
    return `<li><span class="n">${esc(p.sym)}<small>${p.qty.toLocaleString('en-US')} sh</small></span>
      <span class="gauge" role="img" aria-label="Now ${money(v.id, p.last, 2)}, bought at ${money(v.id, p.entry, 2)}, stop at ${money(v.id, p.stop, 2)}" title="Stop ${money(v.id, p.stop, 2)}, bought ${money(v.id, p.entry, 2)}">
        <s style="left:${at(p.stop)}%"></s><u class="${b < a ? 'neg' : ''}" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></u><em style="left:${b}%"></em></span>
      <span class="r">${move(gain)}<small>${money(v.id, p.last, 2)}</small></span></li>`;
  }).join('');
  const queued = v.pending.map(o => `${o.side === 'buy' ? 'Buy' : 'Sell'} ${esc(o.sym)}`).join(', ');
  return `<dl class="facts"><div><dt>Trades closed</dt><dd>${s.trades}</dd></div><div><dt>Won</dt><dd>${few ? 'None yet' : `${Math.round(s.winRate * 100)}%`}</dd></div>
    <div><dt>Worst fall</dt><dd>${(s.maxDd * 100).toFixed(1)}%</dd></div><div><dt>Cash</dt><dd>${money(v.id, v.cash)}</dd></div></dl>
    <h3>Holding ${v.positions.length} of 5</h3>
    <ul class="pos" style="--c:var(--${v.id})">${rows}${'<li class="empty">Free slot</li>'.repeat(Math.max(0, 5 - v.positions.length))}</ul>
    <p class="note">${v.positions.length ? 'The tick marks the stop price, the dot the price now. ' : 'Waiting for a breakout or a sharp dip inside an uptrend. '}${queued ? `Next open: ${queued}.` : 'Nothing queued for the next open.'} ${esc(v.broker)}.</p>
    <div class="actions"><button data-act="${v.blocked ? 'resumeBuys' : 'pauseBuys'}" data-m="${v.id}">${v.blocked ? 'Resume buying' : 'Pause buying'}</button>
    <button data-act="sellAll" data-m="${v.id}" aria-label="Sell everything in ${name}">Sell everything</button></div>`;
}

/** Real opening hours today on a 24-hour Istanbul clock, whatever mode the bot is in. */
export function drawHours(el: HTMLElement) {
  const now = new Date(), ist = localClock('Europe/Istanbul', now), ny = localClock('America/New_York', now);
  let shift = ist.minutes - ny.minutes; if (shift < 0) shift += 1440;
  const at = (m: number) => (m / 1440) * 100;
  const text = MARKET_IDS.map(id => {
    const m = MARKETS[id], c = localClock(m.tz, now), t = `${String(Math.floor(c.minutes / 60)).padStart(2, '0')}:${String(c.minutes % 60).padStart(2, '0')}`;
    return `${m.name} ${t}, ${inSession(m, now) ? 'in trading hours' : c.weekday % 6 === 0 ? 'closed for the weekend' : 'closed'}`;
  }).join('. ');
  el.innerHTML = `<div class="band" role="img" aria-label="${text}">${MARKET_IDS.map((id, i) => {
    const m = MARKETS[id], off = id === 'US' ? shift : 0, rest = localClock(m.tz, now).weekday % 6 === 0;
    return `<div class="s" style="top:${i * 22}px;left:${at(m.open + off)}%;width:${at(m.close - m.open)}%;${rest ? `background:color-mix(in srgb, var(--${id}) 30%, var(--deep));color:var(--slip)` : `background:var(--${id})`}">${m.name}</div>`;
  }).join('')}<div class="now" style="left:${at(ist.minutes)}%"></div></div>
  <div class="ticks">${[0, 6, 12, 18, 24].map(x => `<span style="left:${at(x * 60)}%">${String(x).padStart(2, '0')}:00</span>`).join('')}</div>
  <p class="note">${text}. The scale is Istanbul time, and public holidays are not marked.</p>`;
}

export function feedHtml(events: BotEvent[]) {
  if (!events.length) return '<li><span></span>No activity yet. Trades and skipped trades will appear here.</li>';
  return events.slice(-16).reverse().map(e => {
    const verb = e.kind === 'buy' ? 'Bought' : e.kind === 'sell' ? 'Sold' : '';
    const why = verb && e.sym ? e.text.slice(e.sym.length + 1) : e.text;
    return `<li class="${e.kind}" style="--c:var(--${e.market})"><time>${e.day ? day(e.day) : ''}</time>
      <span>${verb ? `${verb} ${e.qty?.toLocaleString('en-US')} <b>${esc(e.sym!)}</b> at ${money(e.market, e.price!, 2)}. It ${esc(why)}.` : esc(why)}</span>
      <span>${e.pnl != null ? `<span class="${e.pnl < 0 ? 'down' : ''}">${e.pnl < 0 ? '▼' : '▲'} ${money(e.market, e.pnl)}</span>` : ''}</span></li>`;
  }).join('');
}
