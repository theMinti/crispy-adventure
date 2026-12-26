// Sağ tık menüsü. Klavye: yukarı/aşağı, Enter, Esc.
import { h } from './util';
export interface MenuItem { label: string; hint?: string; run?: () => void; dis?: string /*nedeni*/; custom?: HTMLElement; sep?: boolean }
export class Menu {
  private el: HTMLElement; private back: HTMLElement | null = null; get isOpen() { return !this.el.hidden; }
  constructor(layer: HTMLElement) {
    this.el = h('div.pn-menu.paper', { hidden: true, role: 'menu' }); layer.append(this.el);
    window.addEventListener('pointerdown', e => { if (this.isOpen && !this.el.contains(e.target as Node)) this.hide(); }, true);
    this.el.onkeydown = e => {
      const b = [...this.el.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = b.indexOf(document.activeElement as HTMLElement); if ((e.target as HTMLElement).tagName === 'INPUT' && e.key !== 'Escape') return;
      if (e.key === 'ArrowDown') b[(i + 1) % b.length]?.focus(); else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length]?.focus(); else if (e.key === 'Escape') this.hide(); else return; e.preventDefault(); e.stopPropagation();
    };
  }
  show(x: number, y: number, title: string, items: MenuItem[], focus = false, card?: HTMLElement): void {
    this.back = document.activeElement as HTMLElement; this.el.textContent = ''; this.el.append(h('div.pn-menu-t', null, title)); const B = card ? h('div.pn-menu-b') : this.el; this.el.classList.toggle('wide', !!card); if (card) this.el.append(card, B);
    for (const m of items) { if (m.sep) B.append(h('hr')); if (m.custom) { B.append(m.custom); continue; } B.append(h('button', { role: 'menuitem', disabled: !!m.dis, onclick: () => { this.hide(); m.run?.(); } }, h('span', null, m.label), !!(m.dis || m.hint) && h('small', null, m.dis || m.hint!))); }
    this.el.hidden = false; const w = this.el.offsetWidth, t = this.el.offsetHeight; this.el.style.transform = `translate(${Math.round(Math.max(6, Math.min(x, innerWidth - w - 6)))}px,${Math.round(Math.max(6, Math.min(y, innerHeight - t - 6)))}px)`; if (focus) this.el.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }
  hide(): void { if (this.el.hidden) return; const had = this.el.contains(document.activeElement); this.el.hidden = true; if (had) this.back?.focus?.(); }
}
