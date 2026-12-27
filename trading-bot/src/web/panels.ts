import type { MarketId, BotEvent } from '../core/types.ts';
import type { MarketView, Row } from '../core/snapshot.ts';
import { nameOf } from '../core/universe.ts';
import { day, esc, money, move } from './format.ts';

export const CITY: Record<MarketId, string> = { BIST: 'Istanbul', US: 'New York' };

let wide: number[] | null = null;
/** Width of each digit in the display face, in ems, so the columns close up around a narrow 1. */
const widths = () => wide ??= (() => { const g = document.createElement('canvas').getContext('2d')!; g.font = '100px "Abril Fatface"'; return [...'0123456789'].map(d => g.measureText(d).width / 100); })();
/** Rolling digits. Only the columns that changed move. */
export function odometer(el: HTMLElement, text: string) {
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', text);
  const shape = text.replace(/\d/g, '0');
  if (el.dataset.shape !== shape) {
    el.dataset.shape = shape;
    el.innerHTML = [...text].map(ch => /\d/.test(ch) ? `<span><i>${[...'0123456789'].map(d => `<b>${d}</b>`).join('')}</i></span>` : `<span>${ch}</span>`).join('');
  }
  [...text].forEach((ch, i) => { const r = el.children[i].querySelector('i'); if (r) { r.style.transform = `translateY(${-ch * 10}%)`; r.parentElement!.style.width = `${widths()[+ch]}em`; } });
}

const LIGHT = { green: 'Safety light green', yellow: 'Safety light yellow, buying at half size', orange: 'Safety light orange, no buying today', red: 'Safety light red. The bot sold everything and locked' };
export function stateHtml(v: MarketView) {
  const next = v.day ? new Date(Date.UTC(+v.day.slice(0, 4), +v.day.slice(5, 7), 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }) : '';
  const buys = v.pending.filter(o => o.side === 'buy').length, sells = v.pending.length - buys;
  const say = [`${LIGHT[v.level]}.`, v.open === false ? 'The exchange is closed.' : v.open ? 'The exchange is open.' : '',
    v.locked ? 'It stays locked until you press Resume buying.' : v.blocked ? `Not buying: ${esc(v.blocked)}.` : '',
    v.pending.length ? `At the next open: ${[buys && `${buys} to buy`, sells && `${sells} to sell`].filter(Boolean).join(', ')}.` : '',
    !v.rising ? 'The market as a whole is below its 200-day average, so the bot moves to cash at its monthly check.' : '', next && `Next check at the start of ${next}.`];
  return say.filter(Boolean).join(' ');
}
export const factsLine = (v: MarketView) => { const s = v.stats, n = v.positions.length;
  return `Holds ${n ? `${n} share${n === 1 ? '' : 's'}` : 'no shares'} and ${money(v.id, v.cash)} in cash. Worst fall ${(s.maxDd * 100).toFixed(1)}%.${s.trades ? ` Won ${Math.round(s.winRate * s.trades)} of ${s.trades} trades.` : ''}`; };
/** One short mark for what the account may do right now. The colour follows the safety light. */
export function stamp(v: MarketView): { text: string; tone: string } {
  if (v.locked) return { text: 'Locked', tone: 'red' }; if (v.paused) return { text: 'Paused', tone: 'orange' }; if (v.level === 'orange') return { text: 'No buying today', tone: 'orange' };
  if (v.blocked) return { text: 'Not buying', tone: 'orange' }; if (!v.rising) return { text: v.positions.length ? 'Moving to cash' : 'In cash', tone: v.level }; return v.level === 'yellow' ? { text: 'Half size', tone: 'yellow' } : { text: 'Clear to buy', tone: 'green' };
}

export function feedHtml(events: BotEvent[], trades: boolean) {
  const list = events.filter(e => !trades || e.kind === 'buy' || e.kind === 'sell').slice(-40).reverse();
  if (!list.length) return `<li>${trades ? 'No trades yet. The bot buys at its monthly check.' : 'Nothing yet.'}</li>`;
  return list.map(e => {
    const verb = e.kind === 'buy' ? 'Bought' : e.kind === 'sell' ? 'Sold' : '', why = verb && e.sym ? e.text.slice(e.sym.length + 1) : e.text;
    return `<li><span class="meta">${CITY[e.market]}${e.day ? `, ${day(e.day, true)}` : ''}</span>
      <span>${verb ? `${verb} ${e.qty?.toLocaleString('en-US')} <b>${esc(nameOf(e.market, e.sym!))}</b> at ${money(e.market, e.price!, 2)}. It ${esc(why)}.${e.trade ? ` <small>${esc(e.trade.verdict[0].toUpperCase() + e.trade.verdict.slice(1))}.</small>` : ''}` : esc(why)}</span>
      <span class="pl">${e.pnl != null ? `<span class="${e.pnl < 0 ? 'down' : ''}">${e.pnl < 0 ? '▼' : '▲'} ${money(e.market, e.pnl)}</span>` : ''}</span></li>`;
  }).join('');
}

export type Sort = 'name' | 'last' | 'chg' | 'strength' | 'gain';
export const COLUMNS: [Sort, string][] = [['name', 'Share'], ['last', 'Price'], ['chg', 'Today'], ['strength', 'Past year'], ['gain', 'Bot’s result']];
export function tableHtml(v: MarketView, by: Sort, down: boolean) {
  const gain = new Map(v.positions.map(p => [p.sym, p.last / p.entry - 1])), key = (r: Row) => (by === 'gain' ? gain.get(r.sym) : r[by]) ?? null;
  return [...v.rows].sort((a, b) => { const x = key(a), y = key(b); if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; return (typeof x === 'string' ? x.localeCompare(y as string, 'tr') : x - (y as number)) * (down ? -1 : 1); })
    .map(r => `<tr class="${r.held ? 'held' : ''}"><td><b>${esc(r.sym)}</b><small>${esc(r.name)}</small></td><td>${money(v.id, r.last, 2)}</td><td>${move(r.chg)}</td><td>${r.strength == null ? 'Falling' : move(r.strength, 0)}</td><td>${gain.has(r.sym) ? move(gain.get(r.sym)!) : ''}</td></tr>`).join('');
}

export function shareHtml(v: MarketView, sym: string) {
  const r = v.rows.find(x => x.sym === sym), p = v.positions.find(x => x.sym === sym); if (!r) return null;
  const rank = r.strength == null ? 0 : v.rows.indexOf(r) + 1;
  const facts: [string, string][] = [['Price', money(v.id, r.last, 2)], ['Today', move(r.chg)], ['Past year', r.strength == null ? 'Below its 200-day average' : move(r.strength, 0)]];
  if (p) facts.push(['Bought at', money(v.id, p.entry, 2)], ['Result so far', move(p.last / p.entry - 1)], ['Worth', money(v.id, p.qty * p.last)], ['Bought on', day(p.opened, true)], ['Sells if it hits', money(v.id, p.stop, 2)]);
  const say = r.queued ? `The bot will ${r.queued} it at the next open.` : p ? (rank && rank <= v.keep ? `The bot holds it. It is sold if it drops below place ${v.keep}.` : 'The bot holds it, but it has dropped too far and is due to be sold at the next monthly check.')
    : !rank || rank > v.slots || r.strength! <= 0 ? 'The bot does not hold it.' : v.rising ? 'The bot does not hold it. It is in the top ten now, so it can be bought at the next monthly check.' : 'The bot does not hold it, and is not buying while the market as a whole is falling.';
  return { title: `${esc(r.name)}${rank ? `, place ${rank}` : ''}`, say, facts: facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join(''), row: r, stop: p?.stop };
}
