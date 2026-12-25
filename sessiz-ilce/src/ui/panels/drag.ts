// Sürükle-bırak: pointer olaylarıyla. Hedefler data-drop="<yer anahtarı>" taşır; paneller dışına bırakmak = yere bırak.
import type { ItemInst } from '../../core/types';
import { weight } from '../../data/items';
import { icon } from './icons';
import { room, wearable, holdable } from './loc';
import { h, kg, name, type Ctx } from './util';
const OURS = '.pn-panel,.pn-tabs,.pn-menu';
export class Drag {
  active = false; private it: ItemInst | null = null; private from = ''; private ghost: HTMLElement; private hint: HTMLElement; private x0 = 0; private y0 = 0; private over: HTMLElement | null = null; private endT = -1e9;
  onDrop: (it: ItemInst, from: string, to: string, half: boolean) => void = () => { }; onEnd: () => void = () => { };
  constructor(private ctx: Ctx, private rootEl: HTMLElement) {
    this.hint = h('small'); this.ghost = h('div.pn-ghost', { hidden: true }); ctx.layer.append(this.ghost);
    window.addEventListener('pointermove', e => this.move(e), true); window.addEventListener('pointerup', e => this.up(e), true); window.addEventListener('pointercancel', () => this.cancel(), true); window.addEventListener('blur', () => this.cancel());
  }
  /** Sürükleme az önce bittiyse ardından gelen tık yok sayılır. */
  get justEnded() { return performance.now() - this.endT < 60; }
  start(e: PointerEvent, it: ItemInst, from: string): void { if (e.button !== 0) return; this.it = it; this.from = from; this.x0 = e.clientX; this.y0 = e.clientY; }
  private canDrop(to: string): boolean { const it = this.it!; if (to === this.from || to === 'bag:' + it.uid) return false; if (to.startsWith('w:')) return wearable(it) === to.slice(2); if (to.startsWith('h:')) return holdable(it); return true; }
  private hintFor(t: HTMLElement | null, el: HTMLElement | null): string {
    const it = this.it!, l = this.ctx.lang; if (!t) return el?.closest(OURS) ? '' : l ? 'Drop on the ground' : 'Yere bırak'; const k = t.dataset.drop!; if (!this.canDrop(k)) return k.startsWith('w:') && k !== this.from ? (l ? 'Does not go there' : 'Buraya giyilmez') : '';
    if (/^(inv|c:|bag:)/.test(k) && !(k === 'inv' && /^(h:|w:|bag:)/.test(this.from))) { const r = room(this.ctx.api, k), w = weight(it); if (r.used + w > r.cap + .001) return `${l ? 'Too heavy' : 'Fazla gelir'}: ${kg(r.used + w, l)} / ${kg(r.cap, l)} kg`; }
    return it.n > 1 ? (l ? 'Hold Ctrl for half' : 'Yarısı için Ctrl') : '';
  }
  private move(e: PointerEvent): void {
    if (!this.it) return; const it = this.it;
    if (!this.active) { if (Math.hypot(e.clientX - this.x0, e.clientY - this.y0) < 5) return; this.active = true; this.ctx.tip.hide(); this.ctx.menu.hide(); this.ghost.textContent = ''; this.ghost.append(icon(it, 34), h('span', null, name(it, this.ctx.lang) + (it.n > 1 ? ` ×${it.n}` : '')), this.hint); this.ghost.hidden = false; this.rootEl.classList.add('dragging'); }
    this.ghost.style.transform = `translate(${e.clientX + 10}px,${e.clientY + 8}px)`; const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null, t = el?.closest<HTMLElement>('[data-drop]') ?? null;
    if (t !== this.over) { this.over?.classList.remove('drop', 'nodrop'); this.over = t; if (t) { const ok = this.canDrop(t.dataset.drop!); t.classList.toggle('drop', ok); t.classList.toggle('nodrop', !ok && t.dataset.drop !== this.from); } }
    const s = this.hintFor(t, el); if (this.hint.textContent !== s) this.hint.textContent = s;
  }
  private up(e: PointerEvent): void {
    const it = this.it, was = this.active, from = this.from; if (!it) return; let to = '';
    if (was) { const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null, t = el?.closest<HTMLElement>('[data-drop]'); to = t?.dataset.drop ?? (el?.closest(OURS) ? '' : 'ground'); if (to && !this.canDrop(to)) to = ''; }
    this.cancel(); if (was) { this.endT = performance.now(); if (to) this.onDrop(it, from, to, e.ctrlKey || e.metaKey); this.onEnd(); }
  }
  cancel(): void { this.it = null; this.over?.classList.remove('drop', 'nodrop'); this.over = null; if (this.active) { this.active = false; this.ghost.hidden = true; this.rootEl.classList.remove('dragging'); } }
}
