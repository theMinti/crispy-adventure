import type { GameApi } from '../game/controller';
import type { MapId } from '../core/types';
import { h, isOff } from './dom';
import { icon } from './icons';
import type { Lang, Tr } from './i18n';

export type Screen = 'none' | 'main' | 'setup' | 'settings' | 'help' | 'credits' | 'pause' | 'over' | 'loading';
export interface Ctx {
  game: GameApi; t: Tr; lang: Lang; tips: Tips; previews: Map<MapId, HTMLCanvasElement>; credits: string; print: string;
  go(s: Screen): void; back(): boolean;
}
export interface TipInfo { title: string; key?: string; body?: string; cost?: string; warn?: string; more?: string }
const esc = (s: string) => s.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;');

/** Tek ipucu kutusu: üstüne gelinen düğmenin üstünde (sığmazsa altında) açılır. */
export class Tips {
  readonly el = h('div', { class: 'tipbox', role: 'tooltip' }); private wrap = h('div', { class: 'float', hidden: true }, this.el); private cur: HTMLElement | null = null; private get_: (() => TipInfo) | null = null; private timer = 0;
  constructor(private root: HTMLElement) { root.append(this.wrap); }
  on(e: HTMLElement, get: () => TipInfo): void {
    e.addEventListener('pointerenter', ev => { if (ev.pointerType === 'touch') return; clearTimeout(this.timer); this.timer = window.setTimeout(() => this.open(e, get), this.cur ? 0 : 140); });
    e.addEventListener('pointerleave', () => this.close()); e.addEventListener('pointerdown', () => this.close());
  }
  open(e: HTMLElement, get: () => TipInfo): void { this.cur = e; this.get_ = get; this.wrap.hidden = false; this.refresh(); }
  close(): void { clearTimeout(this.timer); this.cur = null; this.get_ = null; this.wrap.hidden = true; }
  refresh(): void {
    if (!this.cur || !this.get_) return; if (!this.cur.isConnected || this.cur.offsetParent === null) { this.close(); return; }
    const i = this.get_(), s = `<div class="tip-h"><b>${esc(i.title)}</b>${i.key ? `<kbd>${esc(i.key)}</kbd>` : ''}</div>${i.cost ? `<div class="tip-c">${i.cost}</div>` : ''}${i.body ? `<p>${esc(i.body)}</p>` : ''}${i.more ? `<p class="dim">${esc(i.more)}</p>` : ''}${i.warn ? `<p class="warn">${esc(i.warn)}</p>` : ''}`;
    if (this.el.innerHTML !== s) this.el.innerHTML = s;
    const r = this.cur.getBoundingClientRect(), w = this.wrap.getBoundingClientRect(), R = this.root.getBoundingClientRect(); let x = r.left + r.width / 2 - w.width / 2 - R.left, y = r.top - w.height - 8 - R.top; if (y < 6) y = r.bottom + 8 - R.top;
    x = Math.max(6, Math.min(R.width - w.width - 6, x)); this.wrap.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
}
/** HUD düğmesi: odak almaz (klavye oyunda kalsın), pasifken hata sesi verir ama ipucunu göstermeyi sürdürür. */
export function key(ctx: Ctx, o: { icon?: string; html?: string; k?: string; cls?: string; label: string; tip?: () => TipInfo; act: () => void; alt?: () => void }): HTMLButtonElement {
  const b = h('button', { type: 'button', class: `key ${o.cls ?? ''}`, tabindex: -1, 'aria-label': o.label, html: (o.icon ? icon(o.icon) : '') + (o.html ?? '') + (o.k ? `<kbd>${o.k}</kbd>` : '') });
  b.addEventListener('mousedown', e => e.preventDefault());
  b.addEventListener('click', () => { if (isOff(b)) { ctx.game.uiSound('error'); return; } ctx.game.uiSound('click'); o.act(); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); o.alt?.(); });
  if (o.tip) ctx.tips.on(b, o.tip); return b;
}
/** Menü düğmesi: klavyeyle gezilir. */
export function btn(ctx: Ctx, label: string, act: () => void, cls = ''): HTMLButtonElement {
  return h('button', { type: 'button', class: `btn ${cls}`, onclick: () => { ctx.game.uiSound('click'); act(); }, onpointerenter: () => ctx.game.uiSound('hover') }, label);
}
/** Tek seçimli şerit (radyo grubu). */
export function seg<T extends string>(ctx: Ctx, label: string, opts: { v: T; label: string; icon?: string }[], cur: T, set: (v: T) => void, cls = ''): HTMLElement {
  const bs = opts.map(o => h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.v === cur), title: o.icon ? o.label : undefined, 'aria-label': o.label, html: (o.icon ? icon(o.icon) : '') + (o.icon ? '' : `<span>${o.label}</span>`), onclick: () => { ctx.game.uiSound('click'); bs.forEach((b, i) => b.setAttribute('aria-checked', String(opts[i].v === o.v))); set(o.v); } }));
  return h('div', { class: `seg ${cls}`, role: 'radiogroup', 'aria-label': label }, bs);
}
export const costHtml = (ic: string, v: number, bad = false) => `<span class="cost${bad ? ' bad' : ''}">${icon(ic)}${v}</span>`;
