import type { MarketId, BotEvent } from '../core/types.ts';
import type { MarketView } from '../core/snapshot.ts';
import { nameOf } from '../core/universe.ts';
import { day, esc, money, move } from './format.ts';

export const CITY: Record<MarketId, string> = { BIST: 'Istanbul', US: 'New York' };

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

const LIGHT = { green: 'Safety light green', yellow: 'Safety light yellow, buying at half size', orange: 'Safety light orange, no buying today', red: 'Safety light red. The bot sold everything and locked' };
export function stateHtml(v: MarketView) {
  const next = v.day ? new Date(Date.UTC(+v.day.slice(0, 4), +v.day.slice(5, 7), 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }) : '';
  const buys = v.pending.filter(o => o.side === 'buy').length, sells = v.pending.length - buys;
  const say = [`${LIGHT[v.level]}.`, v.open === false ? 'The exchange is closed.' : v.open ? 'The exchange is open.' : '',
    v.locked ? 'It stays locked until you press Resume buying.' : v.blocked ? `Not buying: ${esc(v.blocked)}.` : '',
    v.pending.length ? `At the next open: ${[buys && `${buys} to buy`, sells && `${sells} to sell`].filter(Boolean).join(', ')}.` : '',
    !v.rising ? 'The market as a whole is below its 200-day average, so the bot moves to cash at its monthly check.' : '', next && `Next check at the start of ${next}.`];
  return `<i class="lamp ${v.level}"></i><span>${say.filter(Boolean).join(' ')}</span>`;
}
export const factsHtml = (v: MarketView) => { const s = v.stats; return `<div><dt>Holding</dt><dd>${v.positions.length} of ${v.slots}</dd></div><div><dt>Cash</dt><dd>${money(v.id, v.cash)}</dd></div>
  <div><dt>Worst fall</dt><dd>${(s.maxDd * 100).toFixed(1)}%</dd></div><div><dt>Trades won</dt><dd>${s.trades ? `${Math.round(s.winRate * s.trades)} of ${s.trades}` : 'None yet'}</dd></div>`; };

export function feedHtml(events: BotEvent[], trades: boolean) {
  const list = events.filter(e => !trades || e.kind === 'buy' || e.kind === 'sell').slice(-14).reverse();
  if (!list.length) return `<li class="none"><span>${trades ? 'No trades yet. The bot buys at its monthly check.' : 'Nothing yet.'}</span></li>`;
  return list.map(e => {
    const verb = e.kind === 'buy' ? 'Bought' : e.kind === 'sell' ? 'Sold' : '', why = verb && e.sym ? e.text.slice(e.sym.length + 1) : e.text;
    return `<li style="--c:var(--${e.market})"><time>${e.day ? day(e.day, true) : ''}</time><span class="mk">${CITY[e.market]}</span>
      <span class="tx">${verb ? `${verb} ${e.qty?.toLocaleString('en-US')} <b>${esc(nameOf(e.market, e.sym!))}</b> at ${money(e.market, e.price!, 2)}. It ${esc(why)}.${e.trade ? ` <small>${esc(e.trade.verdict[0].toUpperCase() + e.trade.verdict.slice(1))}.</small>` : ''}` : esc(why)}</span>
      <span class="pl">${e.pnl != null ? `<span class="${e.pnl < 0 ? 'down' : ''}">${e.pnl < 0 ? '▼' : '▲'} ${money(e.market, e.pnl)}</span>` : ''}</span></li>`;
  }).join('');
}

/** From `npm run backtest` on 27 December 2026. Return and worst fall, in percent. */
const PROOF: Record<MarketId, [string, number, number][]> = {
  BIST: [['The bot', 488, 26], ['Holding the list', 1433, 35], ['BIST 100', 1324, 32]],
  US: [['The bot', 268, 24], ['Holding the list', 318, 32], ['S&P 500 fund', 229, 34]],
};
export const proofHtml = (id: MarketId) => { const top = Math.max(...PROOF[id].map(x => x[1])); return `<div class="proof" style="--c:var(--${id})"><h3>${CITY[id]}</h3><dl class="bars">${PROOF[id].map(([n, r, f], i) =>
  `<dt>${esc(n)}</dt><dd><i class="${i ? '' : 'me'}" style="width:${(r / top) * 48}%"></i><span><b>+${r.toLocaleString('en-US')}%</b> <small>fell ${f}% at worst</small></span></dd>`).join('')}</dl></div>`; };

export function shareHtml(v: MarketView, sym: string) {
  const r = v.rows.find(x => x.sym === sym), p = v.positions.find(x => x.sym === sym); if (!r) return null;
  const rank = r.strength == null ? 0 : v.rows.indexOf(r) + 1;
  const facts: [string, string][] = [['Price', money(v.id, r.last, 2)], ['Today', move(r.chg)], ['Past year', r.strength == null ? 'Below its 200-day average' : move(r.strength, 0)]];
  if (p) facts.push(['Bought at', money(v.id, p.entry, 2)], ['Result so far', move(p.last / p.entry - 1)], ['Worth', money(v.id, p.qty * p.last)], ['Bought on', day(p.opened, true)], ['Sells if it hits', money(v.id, p.stop, 2)]);
  const say = r.queued ? `The bot will ${r.queued} it at the next open.` : p ? (rank && rank <= v.keep ? `The bot holds it. It is sold if it drops below place ${v.keep}.` : 'The bot holds it, but it has dropped too far and is due to be sold at the next monthly check.')
    : !rank || rank > v.slots || r.strength! <= 0 ? 'The bot does not hold it.' : v.rising ? 'The bot does not hold it. It is in the top ten now, so it can be bought at the next monthly check.' : 'The bot does not hold it, and is not buying while the market as a whole is falling.';
  return { title: `${esc(r.name)}${rank ? `, place ${rank}` : ''}`, say, facts: facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join(''), row: r, stop: p?.stop };
}
