import type { MarketView, Row } from '../core/snapshot.ts';
import { esc, move, pct } from './format.ts';

const ROW = 48, CUT = 32;
const spark = (line: (number | null)[]) => {
  const v = line.filter((x): x is number => x != null), lo = Math.min(...v), k = Math.max(...v) - lo || 1; let on = false;
  return line.map((x, i) => (x == null ? '' : `${on ? 'L' : ((on = true), 'M')}${((i / (line.length - 1)) * 100).toFixed(1)} ${(28 - ((x - lo) / k) * 26).toFixed(1)}`)).join('');
};

/** The ranking. Rows keep their element and slide to a new place, so overtaking is visible. */
export class Race {
  private ul: HTMLElement; private more: HTMLButtonElement; private rows = new Map<string, HTMLElement>(); private cuts: HTMLElement[];
  private all = false; private view: MarketView | null = null;
  constructor(private el: HTMLElement, title: string, open: (sym: string) => void) {
    el.className = 'race';
    el.innerHTML = `<h3>${title}</h3><div class="cols" aria-hidden="true"><span></span><span>Share</span><span>Chart</span><span>Past year</span><span>Bot’s result</span></div>
      <ul class="lanes"><li class="cut"></li><li class="cut"></li></ul><button class="more"></button>`;
    this.ul = el.querySelector('ul')!; this.more = el.querySelector('.more')!; this.cuts = [...el.querySelectorAll<HTMLElement>('.cut')];
    this.more.onclick = () => { this.all = !this.all; if (this.view) this.set(this.view); };
    this.ul.onclick = e => { const b = (e.target as Element).closest<HTMLElement>('[data-sym]'); if (b) open(b.dataset.sym!); };
  }
  /** The row on screen, or the top of the ranking if the share is hidden. Starts the row's flash. */
  spot(sym: string): DOMRect {
    const li = this.rows.get(sym); if (!li || li.style.opacity === '0') return this.el.querySelector('.cols')!.getBoundingClientRect();
    li.classList.remove('moved'); void li.offsetWidth; li.classList.add('moved');
    return li.getBoundingClientRect();
  }
  set(v: MarketView) {
    this.view = v; const ranked = v.rows.filter(r => r.strength != null).length, buy = v.rows.slice(0, v.slots).filter(r => (r.strength ?? 0) > 0).length, keep = Math.min(v.keep, ranked);
    const pos = new Map(v.positions.map(p => [p.sym, p]));
    const shown = v.rows.filter((r, i) => this.all || i < v.keep || r.held || r.queued);
    let y = 0; const seen = new Set<string>(), order: HTMLElement[] = [], cut = (i: number, text: string) => { const c = this.cuts[i]; c.hidden = false; c.textContent = text; c.style.transform = `translateY(${y}px)`; y += CUT; order.push(c); };
    this.cuts.forEach(c => (c.hidden = true));
    shown.forEach((r, k) => {
      const i = v.rows.indexOf(r);
      if (i >= buy && (k === 0 || v.rows.indexOf(shown[k - 1]) < buy) && buy < keep) cut(0, v.rising ? 'Buys above this line' : 'No buying while the market is falling');
      if (i >= keep && (k === 0 || v.rows.indexOf(shown[k - 1]) < keep)) cut(1, 'Sells below this line');
      order.push(this.place(r, i, y, i < ranked, pos.get(r.sym))); seen.add(r.sym); y += ROW;
    });
    for (const [s, li] of this.rows) if (!seen.has(s)) { if (v.rows.some(r => r.sym === s)) { li.style.opacity = '0'; li.inert = true; li.style.transform = `translateY(${y}px)`; } else { li.remove(); this.rows.delete(s); } }
    this.ul.style.height = `${y}px`;
    // Reading order follows the ranking, except while someone is using the list from the keyboard.
    if (!this.ul.contains(document.activeElement) && order.some((x, i) => this.ul.children[i] !== x)) this.ul.prepend(...order);
    const rest = v.rows.length - shown.length; this.more.hidden = !this.all && rest <= 0; this.more.textContent = this.all ? 'Show fewer' : `Show the other ${rest}`; this.more.setAttribute('aria-expanded', String(this.all));
  }
  private place(r: Row, i: number, y: number, ranked: boolean, p?: { entry: number; last: number }) {
    let li = this.rows.get(r.sym);
    if (!li) {
      li = document.createElement('li'); li.style.transform = `translateY(${y}px)`;
      li.innerHTML = `<button class="row" data-sym="${esc(r.sym)}"><span class="rank"></span><span class="who"><b>${esc(r.sym)}</b><small>${esc(r.name)}</small></span><svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path/></svg><span class="num"></span><span class="has"></span></button>`;
      this.rows.set(r.sym, li); this.ul.append(li);
    }
    li.style.transform = `translateY(${y}px)`; li.style.opacity = '1'; li.inert = false; li.classList.toggle('held', r.held);
    const q = (s: string) => li!.querySelector(s)!, put = (s: string, html: string) => { const e = q(s); if (e.innerHTML !== html) e.innerHTML = html; };
    put('.rank', ranked ? String(i + 1) : ''); put('.num', r.strength == null ? '<span title="Below its 200-day average">Falling</span>' : pct(r.strength, 0));
    put('.has', r.queued ? (r.queued === 'buy' ? 'Buying next' : 'Selling next') : p ? move(p.last / p.entry - 1) : '');
    q('path').setAttribute('d', spark(r.line));
    return li;
  }
}
