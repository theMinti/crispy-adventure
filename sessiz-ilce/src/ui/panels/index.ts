// Oyun içi paneller. Tuş dinlemesini ve Esc'i oyun yapar; burada yalnız toggle/open/close var.
import '../theme.css'; import './panels.css';
import type { GameApi, SimEvent, T2 } from '../../core/types';
import { applyScale } from '../hud/dom';
import { BuildView } from './build';
import { CraftView } from './craft';
import { Drag } from './drag';
import { HealthView } from './health';
import { HelpView } from './help';
import { InvView } from './inv';
import { MapView } from './map';
import { Menu } from './menu';
import { SkillsView } from './skills';
import { Tip } from './tip';
import { transfer } from './loc';
import { iconsReady } from './icons';
import { fill, h, type Ctx, type View } from './util';

export type PanelKey = 'inv' | 'craft' | 'health' | 'skills' | 'build' | 'map' | 'help';
const TABS: [PanelKey, T2, string][] = [['inv', ['Envanter', 'Inventory'], 'I'], ['craft', ['Üretim', 'Crafting'], 'J'], ['health', ['Sağlık', 'Health'], 'H'], ['skills', ['Beceriler', 'Skills'], 'K'], ['build', ['İnşa', 'Build'], 'B'], ['map', ['Harita', 'Map'], 'M'], ['help', ['Yardım', 'Help'], 'F1']];
const EVERY = .12; // sn, imza denetimi aralığı

export class Panels {
  current: PanelKey | null = null; onBench?: (uid?: number) => void;
  private el: HTMLElement; private tabs = h('nav.pn-tabs', { role: 'tablist', hidden: true }); private stage = h('div.pn-stage'); private views: Record<PanelKey, View & { relabel?(): void }>; private ctx: Ctx; private lang: 0 | 1; private t = 0; private last = NaN;
  constructor(root: HTMLElement, private api: GameApi) {
    const layer = h('div.pn-layer'); this.el = h('div.pn.si', null, this.tabs, this.stage, layer); root.append(this.el); this.lang = api.lang; const self = this;
    const ctx = this.ctx = { api, layer, L: (t: T2) => t[api.lang], get lang() { return api.lang; }, bench: (uid: number) => { self.close(); self.onBench?.(uid); }, open: (k: string) => self.open(k as PanelKey), close: () => self.close(), soon: () => { self.t = 0; } } as unknown as Ctx;
    ctx.tip = new Tip(layer); ctx.menu = new Menu(layer); ctx.drag = new Drag(ctx, this.el); ctx.drag.onEnd = () => { this.t = 0; }; ctx.drag.onDrop = (it, from, to, half) => { transfer(api, it, from, to, half && it.n > 1 ? it.n >> 1 : undefined); this.t = 0; };
    this.views = { inv: new InvView(ctx), craft: new CraftView(ctx), health: new HealthView(ctx), skills: new SkillsView(ctx), build: new BuildView(ctx), map: new MapView(ctx), help: new HelpView(ctx) }; for (const k in this.views) for (const e of this.views[k as PanelKey].els) { e.classList.add('off'); if (e.classList.contains('pn-panel') && !e.classList.contains('pn-strip')) e.append(h('button.pn-x', { onclick: () => this.close(), 'aria-label': '×' }, '×')); this.stage.append(e); }
    this.relabel(); this.scale(); addEventListener('resize', () => this.scale()); iconsReady.then(() => { this.last = NaN; }); this.guard();
  }
  /** Panel üstündeki fare/tekerlek dünyaya geçmesin; yazı alanındaki tuşlar oyuna gitmesin; Boşluk düğmeye basmasın (oyunda itme tuşu). */
  private guard(): void {
    const stop = (e: Event) => e.stopPropagation(); for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'contextmenu']) this.el.addEventListener(t, stop, { passive: true }); this.el.addEventListener('contextmenu', e => e.preventDefault());
    const field = (e: Event) => { const t = e.target as HTMLElement; return t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text'; };
    this.el.addEventListener('keydown', e => { if (field(e)) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); else if (e.key !== 'Tab') { /* yazı */ } e.stopPropagation(); return; } if (e.key === ' ') e.preventDefault(); }); this.el.addEventListener('keyup', e => { if (field(e)) e.stopPropagation(); else if (e.key === ' ') e.preventDefault(); });
  }
  private scale(): void { applyScale(this.el, this.api.settings.uiScale || 1); this.t = 0; }
  private relabel(): void { const L = this.ctx.L; fill(this.tabs, TABS.map(([k, n, key]) => h('button', { role: 'tab', 'data-k': k, 'aria-selected': String(k === this.current), class: k === this.current ? 'on' : '', onclick: () => this.open(k) }, L(n), h('kbd', null, key))), h('button.bench', { onclick: () => { this.close(); this.onBench?.(); } }, L(['Tezgâh', 'Bench'])), h('button.x', { onclick: () => this.close(), 'aria-label': L(['Kapat', 'Close']), title: L(['Kapat', 'Close']) }, '×', h('kbd', null, 'Esc'))); for (const k in this.views) this.views[k as PanelKey].relabel?.(); this.last = NaN; }

  toggle(k: PanelKey): void { if (this.current === k) this.close(); else this.open(k); }
  open(k: PanelKey): void {
    if (this.current === k) { if (k === 'build') (this.views.build as BuildView).stop(); return; } this.leave(); this.current = k; const v = this.views[k]; for (const e of v.els) e.classList.remove('off'); this.tabs.hidden = false; for (const b of this.tabs.querySelectorAll<HTMLElement>('[data-k]')) { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); } document.documentElement.dataset.panel = k; v.opened?.(); this.last = v.sig(); v.render(); v.tick?.(0); this.t = EVERY;
  }
  /** Envanteri belirli kabın sekmesiyle açar */
  openContainer(id: number): void { (this.views.inv as InvView).focusCont(id); if (this.current === 'inv') this.last = NaN; else this.open('inv'); }
  private leave(): void { if (!this.current) return; const v = this.views[this.current]; this.ctx.drag.cancel(); this.ctx.menu.hide(); this.ctx.tip.hide(); v.closed?.(); for (const e of v.els) e.classList.add('off'); if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); }
  close(): void { if (!this.current) return; this.leave(); this.current = null; this.tabs.hidden = true; delete document.documentElement.dataset.panel; }
  /** İnşa yerleştirmesi sürüyor mu (sağ tık/Esc önce bunu bitirsin: cancelBuild) */
  get placing(): boolean { return this.current === 'build' && (this.views.build as BuildView).isPlacing; }
  cancelBuild(): void { (this.views.build as BuildView).stop(); }
  update(dt: number): void {
    if (this.api.lang !== this.lang) { this.lang = this.api.lang; this.relabel(); } if (!this.current) return; const v = this.views[this.current]; v.tick?.(dt); this.t -= dt; if (this.t > 0 || this.ctx.drag.active) return; this.t = EVERY; applyScale(this.el, this.api.settings.uiScale || 1); const s = v.sig(); if (s !== this.last) { this.last = s; v.render(); }
  }
  onEvent(e: SimEvent): void { this.views.map.onEvent?.(e); if (this.current === 'health') this.views.health.onEvent?.(e); if (e.t === 'death') this.close(); }
  dispose(): void { this.close(); this.el.remove(); }
}
