// İpucu kartı: panelin dünyaya bakan kenarına yaslanır, listeyi örtmez.
import { touch } from '../../core/touch';
import { h } from './util';
export class Tip {
  private el: HTMLElement; private timer = 0; private key: unknown = null;
  constructor(layer: HTMLElement) { this.el = h('div.pn-tip', { hidden: true }); layer.append(this.el); }
  /** anchor: satır; make: içerik (gecikmeyle bir kez çağrılır) */
  show(key: unknown, anchor: HTMLElement, make: () => HTMLElement, delay = 90): void {
    if (touch.on || this.key === key) return; this.key = key; clearTimeout(this.timer); const open = !this.el.hidden;
    this.timer = window.setTimeout(() => { if (!anchor.isConnected) { this.hide(); return; } this.el.textContent = ''; this.el.append(make()); this.el.hidden = false; this.place(anchor); }, open ? 25 : delay);
  }
  private place(a: HTMLElement): void {
    const pn = (a.closest('.pn-panel') ?? a).getBoundingClientRect(), r = a.getBoundingClientRect(), w = this.el.offsetWidth, ht = this.el.offsetHeight, right = pn.left > innerWidth / 2;
    let x = right ? pn.left - w - 8 : pn.right + 8; if (x + w > innerWidth - 6) x = innerWidth - w - 6; if (x < 6) x = 6; const y = Math.max(6, Math.min(innerHeight - ht - 6, r.top - 12)); this.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
  hide(): void { clearTimeout(this.timer); this.key = null; this.el.hidden = true; }
}
