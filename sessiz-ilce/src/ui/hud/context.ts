// Sağ tık menüsü: Interact listesi → kâğıt menü. Fare, ok tuşları, Enter, Esc.
import type { Cmd, GameApi, Interact } from '../../core/types';
import { L, h } from './dom';
export class ContextMenu {
  private el = h('div', { class: 'paper hud-ctx', role: 'menu', hidden: true }); isOpen = false; private off: (() => void)[] = [];
  constructor(root: HTMLElement, private api: GameApi) { root.append(this.el); }
  open(list: Interact[], x: number, y: number): void {
    this.close(); if (!list.length) return; const { api } = this;
    const run = (c: Cmd) => { this.close(); api.cmd(c); };
    for (const it of list.slice(0, 8)) {
      this.el.append(h('button', { class: 'hud-ctx-i head', type: 'button', role: 'menuitem', onclick: () => run(it.cmd) }, h('span', null, L(api, it.label)), it.key && h('kbd', null, it.key)));
      for (const m of it.more ?? []) this.el.append(h('button', { class: 'hud-ctx-i', type: 'button', role: 'menuitem', disabled: !!m.dis, onclick: () => run(m.cmd) }, h('span', null, L(api, m.label)), m.dis && h('small', null, L(api, m.dis))));
    }
    this.el.append(h('button', { class: 'hud-ctx-i x', type: 'button', role: 'menuitem', onclick: () => this.close() }, h('span', null, api.lang ? 'Close' : 'Kapat')));
    this.isOpen = true; this.el.hidden = false; const r = this.el.getBoundingClientRect(), pad = 8; this.el.style.left = Math.max(pad, Math.min(x + 6, innerWidth - r.width - pad)) + 'px'; this.el.style.top = Math.max(pad, Math.min(y - 10, innerHeight - r.height - pad)) + 'px';
    const down = (e: Event) => { if (!this.el.contains(e.target as Node)) this.close(); }, key = (e: KeyboardEvent) => {
      const b = [...this.el.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = b.indexOf(document.activeElement as HTMLElement); if (e.key === 'Escape') this.close(); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus(); else if ((e.key === 'Enter' || e.key === ' ') && i >= 0) return e.stopPropagation(); else return; e.preventDefault(); e.stopImmediatePropagation(); };
    addEventListener('pointerdown', down, true); addEventListener('keydown', key, true); addEventListener('blur', this.close); this.off = [() => removeEventListener('pointerdown', down, true), () => removeEventListener('keydown', key, true), () => removeEventListener('blur', this.close)];
    this.el.querySelector('button')?.focus({ preventScroll: true });
  }
  close = (): void => { if (!this.isOpen) return; this.isOpen = false; this.off.forEach(f => f()); this.off = []; this.el.hidden = true; this.el.replaceChildren(); };
}
