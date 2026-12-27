import type { MarketView, Row } from '../core/snapshot.ts';
import type { MarketId } from '../core/types.ts';
import { esc, money, pct } from './format.ts';
import { Plot } from './plot.ts';
import { CITY, factsLine, odometer, stamp, stateHtml } from './panels.ts';
import { Tray } from './tray.ts';

const put = (el: Element, s: string) => { if (el.innerHTML !== s) el.innerHTML = s; };
interface Tooth { li: HTMLElement; bar: HTMLElement; tip: HTMLElement }

/** One page of the ledger: the account plate, the paint, a tag on every share held, and the comb with the ranking. */
export class Page {
  readonly el = document.createElement('section'); readonly tray: Tray; private plot: Plot; private tags = new Map<string, HTMLElement>(); private teeth = new Map<string, Tooth>(); private view: MarketView | null = null; private month = ''; private xs: number[] = []; private spots = new WeakMap<HTMLElement, [number, number]>();
  private q = <T extends HTMLElement>(s: string) => this.el.querySelector(s) as T;
  constructor(readonly id: MarketId, open: (sym: string) => void) {
    this.el.className = `page of-${id}`; this.el.setAttribute('aria-label', CITY[id]);
    this.el.innerHTML = `<canvas class="paint" aria-hidden="true"></canvas>
      <div class="plate"><div class="sum"><h2>${CITY[id]}</h2><div class="odo"></div><p class="vs"></p><p class="facts-line"></p></div>
        <div class="plot"><canvas></canvas><div class="tip" hidden></div></div>
        <div class="now"><p class="state" role="status"></p><b class="stamp"></b><div class="acts"><button data-act="pauseBuys" data-m="${id}" id="buy-${id}"></button><button data-act="sellAll" data-m="${id}" id="sell-${id}">Sell everything</button></div></div></div>
      <div class="gap"><p class="slip">${id === 'BIST' ? 'Each drop is a share the bot holds. Every ring is another 10% gained.' : 'Sold at a profit, a drop becomes a flower. Sold at a loss, it is swirled away.'}</p></div><div class="tags"></div>
      <div class="comb"><ol></ol><div class="cap"></div></div>`;
    this.tray = new Tray(id, this.q('.paint'), t => this.follow(t));
    this.plot = new Plot(this.q('.plot canvas'), this.q('.plot .tip'), `${CITY[id]} account against holding every share on the list. Use the arrow keys to read values.`);
    this.el.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-sym]'); if (b) open(b.dataset.sym!); });
    const ro = new ResizeObserver(() => this.fit()); ro.observe(this.el); ro.observe(this.q('.gap'));
  }
  private fit() {
    const r = this.el.getBoundingClientRect(), g = this.q('.gap').getBoundingClientRect(); if (!r.width) return; const was = this.tray.ready;
    this.tray.fit(r.width, r.height, { x: 0, y: g.top - r.top, w: r.width, h: g.height - 34 }); if (this.view) { this.comb(this.view); this.paint(this.view, !was); }
  }
  set(v: MarketView, first: boolean) {
    this.view = v; const c = v.curve, ret = v.equity / v.start - 1, gap = ret - v.stats.hold;
    odometer(this.q('.odo'), money(v.id, v.equity));
    put(this.q('.vs'), `${pct(ret)} since the start${c.length > 1 ? `, <b>${Math.abs(gap * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })} points ${gap < 0 ? 'behind' : 'ahead of'}</b> holding every share` : ''}`);
    put(this.q('.facts-line'), factsLine(v)); put(this.q('.state'), stateHtml(v));
    const st = stamp(v), s = this.q('.stamp'); if (s.textContent !== st.text) { s.textContent = st.text; s.className = `stamp ${st.tone}`; if (!first) s.animate([{ transform: 'rotate(-4deg) scale(2.4)', opacity: 0 }, { transform: 'rotate(-4deg) scale(1)', opacity: 1 }], { duration: 260, easing: 'ease-in' }); }
    this.plot.set({ days: c.map(p => p.d), lines: [{ name: 'Bot', color: '--ink', y: c.map(p => p.equity) }, { name: 'Holding', color: '--soft', dash: true, y: c.map(p => p.hold) }], show: x => money(v.id, x), end: x => pct(x / v.start - 1, 0) });
    const b = this.q(`#buy-${v.id}`), stopped = v.paused || v.locked || v.blocked?.startsWith('sitting'); b.dataset.act = stopped ? 'resumeBuys' : 'pauseBuys'; put(b, stopped ? 'Resume buying' : 'Pause buying'); b.classList.toggle('strong', !!stopped);
    this.q<HTMLButtonElement>(`#sell-${v.id}`).disabled = !v.positions.length;
    const m = v.day.slice(0, 7); if (this.month && m && m !== this.month && !first) this.tray.rake(this.xs, y => { this.q('.comb').style.transform = y ? `translateY(${y}px)` : ''; }); this.month = m;
    this.paint(v, first); this.comb(v);
  }
  private paint(v: MarketView, quick: boolean) {
    if (!this.tray.ready) return;
    this.tray.set(v.positions.map(p => ({ sym: p.sym, weight: (p.qty * p.last) / v.equity, gain: p.last / p.entry - 1 })), sym => v.trades.find(t => t.sym === sym)?.pnl ?? 0, quick);
    const box = this.q('.tags'), held = new Map(v.positions.map(p => [p.sym, p.last / p.entry - 1]));
    for (const [sym, el] of this.tags) if (!held.has(sym) && !el.dataset.gone) {
      const t = v.trades.find(x => x.sym === sym); el.dataset.gone = '1'; el.classList.add(t && t.pnl < 0 ? 'lost' : 'won'); el.innerHTML = `Sold ${esc(sym)} ${t ? `<b>${t.pnl < 0 ? '▼' : '▲'} ${money(v.id, t.pnl)}</b>` : ''}`; this.tags.delete(sym);
      const half = el.offsetWidth / 2 + 4, at = this.spots.get(el); if (at) el.style.transform = `translate(${Math.max(half, Math.min(this.el.offsetWidth - half, at[0]))}px, ${at[1]}px) translate(-50%, -50%)`;
      el.animate([{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 2000 }).onfinish = () => el.remove();
    }
    for (const [sym, gain] of held) {
      let el = this.tags.get(sym); const m = this.tray.marks.get(sym);
      if (!el) { el = document.createElement('button'); el.className = 'tag'; el.dataset.sym = sym; box.append(el); this.tags.set(sym, el); if (!quick) el.animate([{ scale: 0 }, { scale: 1.25, offset: .6 }, { scale: 1 }], { duration: 480, easing: 'ease-out' }); }
      put(el, `<i style="background:${m?.color}"></i>${esc(sym)} <span class="${gain < 0 ? 'down' : ''}">${pct(gain, 0)}</span>`);
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.follow(0);
  }
  /** Tags ride on their drops. Any two that touch are nudged apart. */
  private follow(t: number) {
    const g = this.q('.gap'), top = g.offsetTop, low = top + g.offsetHeight - 46, w = this.el.offsetWidth, at: { el: HTMLElement; x: number; y: number }[] = [];
    for (const [sym, el] of this.tags) { const m = this.tray.marks.get(sym); if (m) at.push({ el, x: m.x + 2.6 * Math.sin(m.y * .013 + t * .8), y: m.y + m.r * .62 + 2.6 * Math.sin(m.x * .012 + t * .65) }); }
    const keep = (a: { x: number; y: number }) => { a.x = Math.max(64, Math.min(w - 64, a.x)); a.y = Math.max(top + 18, Math.min(low, a.y)); }; at.forEach(keep);
    for (let k = 0; k < 8; k++) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const a = at[i], b = at[j], dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) >= 122 || Math.abs(dy) >= 32) continue;
      const push = (32 - Math.abs(dy)) / 2 + .1, way = dy < 0 || (!dy && a.el.dataset.sym! > b.el.dataset.sym!) ? -1 : 1; a.y -= push * way; b.y += push * way; keep(a); keep(b);
    }
    for (const { el, x, y } of at) { this.spots.set(el, [x, y]); el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; }
  }
  /** The ranking: one tooth for each share, longer the more it rose, dipped in its paint if the bot holds it. */
  private comb(v: MarketView) {
    const ol = this.q('.comb ol'), W = ol.clientWidth, H = ol.clientHeight - 62; if (!W) return;
    const ranked = v.rows.filter(r => r.strength != null).length, buy = v.rows.slice(0, v.slots).filter(r => (r.strength ?? 0) > 0).length, keep = Math.min(v.keep, ranked);
    const rows = v.rows.filter((r, i) => i < v.keep || r.held), idx = rows.map(r => v.rows.indexOf(r)), group = (i: number) => (i < buy ? 0 : i < keep ? 1 : 2), sizes = [0, 1, 2].map(k => idx.filter(i => group(i) === k).length);
    const gaps = sizes.filter(Boolean).length - 1, GAP = 14, pitch = (W - gaps * GAP) / rows.length, top = Math.max(.05, ...v.rows.map(r => r.strength ?? 0)), seen = new Set<string>(); let x = 0; const starts: number[] = []; this.xs = []; const order: HTMLElement[] = [];
    rows.forEach((r: Row, n) => {
      const k = group(idx[n]); if (n && group(idx[n - 1]) !== k) x += GAP; starts[k] ??= x;
      let o = this.teeth.get(r.sym); if (!o) { const li = document.createElement('li'); li.innerHTML = `<button data-sym="${esc(r.sym)}"><small></small><i></i><b>${esc(r.sym)}</b></button>`; ol.append(li); this.teeth.set(r.sym, o = { li, bar: li.querySelector('i')!, tip: li.querySelector('small')! }); }
      o.li.style.width = `${pitch}px`; o.li.style.transform = `translateX(${x}px)`; o.bar.style.height = `${r.strength == null ? 5 : 12 + (H - 34) * Math.sqrt(Math.max(0, r.strength) / top)}px`; o.bar.style.background = r.held ? this.tray.marks.get(r.sym)?.color ?? '' : ''; o.li.classList.toggle('held', r.held);
      const say = r.strength == null ? '' : `${r.strength < -.005 ? '−' : ''}${Math.abs(r.strength * 100).toFixed(0)}%`; if (o.tip.textContent !== say) o.tip.textContent = say; o.tip.hidden = !say || pitch < 27;
      o.li.firstElementChild!.setAttribute('aria-label', `${r.name}, ${r.strength == null ? 'below its 200-day average' : `place ${idx[n] + 1}, ${pct(r.strength, 0)} over a year`}${r.held ? ', held by the bot' : ''}`);
      seen.add(r.sym); order.push(o.li); this.xs.push(this.q('.comb').offsetLeft + ol.offsetLeft + x + pitch / 2); x += pitch;
    });
    for (const [s, o] of this.teeth) if (!seen.has(s)) { o.li.remove(); this.teeth.delete(s); }
    if (!ol.contains(document.activeElement) && order.some((e, i) => ol.children[i] !== e)) ol.replaceChildren(...order);
    const sells = rows.some((r, n) => group(idx[n]) === 2 && r.held), long = [v.rising ? 'Rose most this past year: buys these' : 'Rose most this past year, but it is not buying now', 'Keeps if held', sells ? 'Will sell' : 'Falling'], short = [v.rising ? 'Buys these' : 'Not buying now', 'Keeps', sells ? 'Sells' : 'Falling'];
    put(this.q('.cap'), [0, 1, 2].filter(k => sizes[k]).map(k => { const px = sizes[k] * pitch; return `<span style="left:${starts[k].toFixed(1)}px;width:${px.toFixed(1)}px" title="${long[k]}">${px >= long[k].length * 6.9 ? long[k] : px >= short[k].length * 6.6 ? short[k] : ''}</span>`; }).join(''));
  }
  /** After a print the bot's shares are laid down again on fresh paint. */
  renew() { this.tray.clear(); }
  clear() { this.tray.clear(); for (const el of this.tags.values()) el.remove(); this.tags.clear(); this.month = ''; }
}
