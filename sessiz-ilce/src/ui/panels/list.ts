// Eşya listesi: sekmeler, arama, süzgeç, sıralama ve uid anahtarlı satırlar (yalnız değişen satır güncellenir).
import type { ItemInst, T2 } from '../../core/types';
import { ITEMS, itemName, weight } from '../../data/items';
import { touch } from '../../core/touch';
import { card, tone } from './card';
import { setIcon } from './icons';
import { itemsAt } from './loc';
import { CAT_N, FILTERS } from './words';
import { fold, h, itemSig, kg, text, type Ctx } from './util';
import { svg } from './figure';

type SortK = 'cat' | 'name' | 'cond' | 'w';
const ORDER = Object.keys(CAT_N); const CSET = new Map(FILTERS.map(f => [f.k, new Set<string>(f.c)]));
interface RowEl { el: HTMLElement; img: HTMLImageElement; nm: HTMLElement; tag: HTMLElement; bar: HTMLElement; w: HTMLElement; sig: number; it: ItemInst }
export interface Tab { key: string; n: string; sub?: string; tone?: string }
export interface ListEvents { menu(it: ItemInst, at: string, x: number, y: number, kb: boolean): void; move(it: ItemInst, at: string, how: 'one' | 'same' | 'half'): void; side(dir: -1 | 1): void }

export class ItemList {
  el: HTMLElement; at: string; tabsEl: HTMLElement; private body: HTMLElement; private search: HTMLInputElement; private rows = new Map<number, RowEl>(); private filter = 'all'; private q = ''; private sort: SortK = 'cat'; private dir = 1; private shown: ItemInst[] = [];
  private sorts = new Map<SortK, HTMLElement>(); private filts = new Map<string, HTMLElement>(); private empty: HTMLElement; private labels: (() => void)[] = []; private tabSig = ''; /** boşken gösterilecek öğe */ emptyNote: () => Node | string = () => ''; onTab: () => void = () => { };
  constructor(private ctx: Ctx, at: string, private ev: ListEvents) {
    this.at = at; const L = ctx.L; this.tabsEl = h('div.pn-ltabs', { role: 'tablist' });
    this.search = h('input.pn-search', { type: 'text', spellcheck: 'false', oninput: () => { this.q = fold(this.search.value.trim()); this.render(); } }) as HTMLInputElement;
    const fl = h('div.pn-filt'); for (const f of FILTERS) { const b = h('button', { onclick: () => { this.filter = this.filter === f.k ? 'all' : f.k; this.render(); } }); b.append(svg('svg', { viewBox: '0 0 24 24' }, svg('path', { d: f.p }))); this.labels.push(() => { b.title = L(f.n); b.setAttribute('aria-label', L(f.n)); }); this.filts.set(f.k, b); fl.append(b); }
    const hd = h('div.pn-lh'); const S = (k: SortK, n: T2, cls: string) => { const b = h('button.' + cls, { onclick: () => { if (this.sort === k) { if (this.dir === 1) this.dir = -1; else { this.sort = 'cat'; this.dir = 1; } } else { this.sort = k; this.dir = 1; } this.render(); } }); this.labels.push(() => b.dataset.n = L(n)); this.sorts.set(k, b); hd.append(b); }; S('name', ['Eşya', 'Item'], 'a'); S('cond', ['Durum', 'State'], 'c'); S('w', ['kg', 'kg'], 'w');
    this.body = h('div.pn-list', { tabindex: 0, role: 'listbox' }); this.empty = h('div.pn-empty'); this.el = h('div.pn-il', null, h('div.pn-tools', null, this.search, fl), hd, this.body); this.relabel(); this.wire();
  }
  relabel(): void { this.search.placeholder = this.ctx.L(['Ara', 'Search']); this.search.setAttribute('aria-label', this.search.placeholder); for (const f of this.labels) f(); this.tabSig = ''; for (const r of this.rows.values()) r.sig = 0; }
  private rowOf(e: Event): RowEl | undefined { const r = (e.target as HTMLElement).closest<HTMLElement>('.pn-row'); return r ? this.rows.get(+r.dataset.uid!) : undefined; }
  private wire(): void {
    const b = this.body, D = () => this.ctx.drag;
    b.onpointerdown = e => { const r = this.rowOf(e); if (r) { D().start(e, r.it, this.at); this.focus(r, false); } };
    b.onclick = e => { const r = this.rowOf(e); if (!r || D().justEnded) return; if (touch.on) { if (e.clientX > r.el.getBoundingClientRect().right - 46) this.ev.move(r.it, this.at, 'one'); else this.ev.menu(r.it, this.at, e.clientX, e.clientY, false); return; } if (e.shiftKey) this.ev.move(r.it, this.at, 'same'); else if (e.ctrlKey || e.metaKey) this.ev.move(r.it, this.at, 'half'); };
    b.ondblclick = e => { const r = this.rowOf(e); if (r && !touch.on && !e.shiftKey && !e.ctrlKey && !e.metaKey) this.ev.move(r.it, this.at, 'one'); };
    b.oncontextmenu = e => { e.preventDefault(); if (touch.on) return; const r = this.rowOf(e); if (r) { this.ctx.tip.hide(); this.ev.menu(r.it, this.at, e.clientX, e.clientY, false); } };
    b.onpointerover = e => { if (D().active || this.ctx.menu.isOpen) return; const r = this.rowOf(e); if (r) this.tip(r); }; b.onpointerleave = () => this.ctx.tip.hide(); b.onscroll = () => this.ctx.tip.hide();
    b.onkeydown = e => {
      const i = this.shown.findIndex(x => x.uid === this.cur), go = (n: number) => { const it = this.shown[Math.max(0, Math.min(this.shown.length - 1, n))]; const r = it && this.rows.get(it.uid); if (r) { this.focus(r, true); this.tip(r); } }, r = this.rows.get(this.cur);
      if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(1e9); else if (e.key === 'PageDown') go(i + 10); else if (e.key === 'PageUp') go(i - 10); else if (e.key === 'ArrowLeft') this.ev.side(-1); else if (e.key === 'ArrowRight') this.ev.side(1);
      else if (e.key === 'Enter' && r) { this.ev.move(r.it, this.at, e.shiftKey ? 'same' : e.ctrlKey ? 'half' : 'one'); const n = this.shown[i + 1] ?? this.shown[i - 1]; if (n && this.rows.has(n.uid)) this.focus(this.rows.get(n.uid)!, true); } else if ((e.key === 'ContextMenu' || e.key === ' ') && r) { const q = r.el.getBoundingClientRect(); this.ctx.tip.hide(); this.ev.menu(r.it, this.at, q.left + 40, q.bottom, true); } else return; e.preventDefault(); e.stopPropagation();
    };
  }
  private cur = 0; private focus(r: RowEl, scroll: boolean): void { this.rows.get(this.cur)?.el.classList.remove('cur'); this.cur = r.it.uid; r.el.classList.add('cur'); if (scroll) r.el.scrollIntoView({ block: 'nearest' }); }
  grab(): void { this.body.focus({ preventScroll: true }); if (!this.rows.get(this.cur) && this.shown[0]) this.focus(this.rows.get(this.shown[0].uid)!, false); }
  private tip(r: RowEl): void { this.ctx.tip.show(r.it.uid, r.el, () => card(this.ctx, r.it)); }

  tabs(list: Tab[]): void {
    if (!list.some(t => t.key === this.at)) this.at = list[0]?.key ?? 'inv'; const s = JSON.stringify(list) + this.at; if (s === this.tabSig) return; this.tabSig = s; this.tabsEl.textContent = '';
    for (const t of list) this.tabsEl.append(h('button', { role: 'tab', class: (t.key === this.at ? 'on ' : '') + (t.tone ?? ''), 'aria-selected': String(t.key === this.at), 'data-drop': t.key, onclick: () => { this.at = t.key; this.body.scrollTop = 0; this.onTab(); } }, h('b', null, t.n), t.sub && h('small', null, t.sub)));
  }
  render(): void {
    const l = this.ctx.lang, src = itemsAt(this.ctx.api, this.at), fs = CSET.get(this.filter)!; let a = src; if (fs.size) a = a.filter(i => fs.has(ITEMS[i.id]?.cat ?? 'junk')); if (this.q) a = a.filter(i => fold(itemName(i)[l]).includes(this.q));
    const cmp = (x: ItemInst, y: ItemInst) => itemName(x)[l].localeCompare(itemName(y)[l], l ? 'en' : 'tr') || x.uid - y.uid, D = this.dir;
    const key = this.sort; a = [...a].sort((x, y) => key === 'name' ? D * cmp(x, y) : key === 'w' ? D * (weight(y) - weight(x)) || cmp(x, y) : key === 'cond' ? D * (state(y) - state(x)) || cmp(x, y) : ORDER.indexOf(ITEMS[x.id]?.cat) - ORDER.indexOf(ITEMS[y.id]?.cat) || cmp(x, y)); this.shown = a;
    for (const [k, b] of this.filts) b.classList.toggle('on', k === this.filter); for (const [k, b] of this.sorts) { const on = k === this.sort; b.classList.toggle('on', on); text(b, b.dataset.n! + (on ? (this.dir > 0 ? ' ▾' : ' ▴') : '')); b.setAttribute('aria-sort', on ? (D > 0 ? 'descending' : 'ascending') : 'none'); }
    this.body.dataset.drop = this.at; const live = new Set<number>(), hb = this.ctx.api.sim.player.hotbar; let prev: Element | null = null;
    for (const it of a) { live.add(it.uid); let r = this.rows.get(it.uid); const slot = hb.indexOf(it.uid), s = itemSig(it).n(slot).n(l).v; if (!r) { r = make(it); this.rows.set(it.uid, r); } if (r.sig !== s) { r.sig = s; r.it = it; this.paint(r, slot, l); } r.it = it; const want: Element | null = prev ? prev.nextElementSibling : this.body.firstElementChild; if (want !== r.el) this.body.insertBefore(r.el, want); prev = r.el; }
    for (const [u, r] of this.rows) if (!live.has(u)) { r.el.remove(); this.rows.delete(u); }
    if (!a.length) { this.empty.textContent = ''; this.empty.append(src.length ? this.ctx.L(['Bu süzgeçte eşya yok.', 'Nothing matches this filter.']) : this.emptyNote()); this.body.append(this.empty); } else this.empty.remove();
  }
  private paint(r: RowEl, slot: number, l: 0 | 1): void {
    const it = r.it, d = ITEMS[it.id]; setIcon(r.img, it, 56); text(r.nm, itemName(it)[l] + (it.n > 1 ? ` ×${it.n}` : '')); const t = slot >= 0 ? String(slot + 1) : ''; text(r.tag, t); r.tag.hidden = !t; const c = state(it), show = c <= 1; r.bar.hidden = !show; if (show) { r.bar.className = 'meter ' + tone(c); (r.bar.firstChild as HTMLElement).style.width = `${Math.round(c * 100)}%`; }
    text(r.w, kg(weight(it), l)); const old = !!d?.food?.days && (it.age ?? 0) > d.food.days; r.el.classList.toggle('rot', old); r.el.classList.toggle('broke', !!it.gun?.jam);
  }
  /** Süzgeçte görünen eşyalar (hepsini al için) */
  get visible(): ItemInst[] { return this.shown; }
}
/** Sıralama/çubuk için durum: silah, giysi, alet → cond; yemek → tazelik; pil/şarjör → doluluk. Anlamsızsa 1.01 */
export function state(it: ItemInst): number { const d = ITEMS[it.id]; if (!d) return 1.01; if (d.food?.days) return Math.max(0, 1 - (it.age ?? 0) / d.food.days); if (d.mag) return Math.min(1, (it.fill ?? 0) / d.mag.cap); if (it.gun || d.melee || d.wear || d.cat === 'part') return it.cond; if (it.fill !== undefined) return Math.min(1, it.fill); return 1.01; }
function make(it: ItemInst): RowEl { const img = document.createElement('img'); img.className = 'pn-ico'; img.alt = ''; img.draggable = false; const nm = h('span.pn-n'), tag = h('span.pn-hb'), bar = h('div.meter', null, h('i')), w = h('span.pn-w'), el = h('div.pn-row', { 'data-uid': it.uid, role: 'option' }, img, h('div.pn-nn', null, nm, tag), h('div.pn-c', null, bar), w); return { el, img, nm, tag, bar, w, sig: 0, it }; }
