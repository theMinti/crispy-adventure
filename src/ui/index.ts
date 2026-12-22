import './ui.css';
import type { GameApi } from '../game/controller';
import type { MapId, SimEvent } from '../core/types';
import { h } from './dom';
import { Hud } from './hud';
import { makeT } from './i18n';
import * as M from './menus';
import { Tips, type Ctx, type Screen } from './shared';
import { contourPrint } from './topo';

/** index.html'e eklenecek Google Fonts adresi. Gelmezse yedek yığın devreye girer, logo zaten çizimdir. */
export const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Big+Shoulders+Stencil:wght@700;800&family=Sofia+Sans+Semi+Condensed:ital,wght@0,400;0,600;0,700;1,500&display=swap';
export { renderMapSheet } from './topo';
export { icon } from './icons';

export class UI {
  private el: HTMLElement; private ctx!: Ctx; private hud: Hud | null = null; private scr: HTMLElement | null = null; private cur: Screen = 'none'; private stack: Screen[] = []; private last = ''; private lang = ''; private simRef: unknown = null; private load = { p: 1, s: '' as string | undefined };
  private previews = new Map<MapId, HTMLCanvasElement>(); private credits = ''; private print = contourPrint(); private ro: ResizeObserver; private z = 1;

  constructor(root: HTMLElement, private game: GameApi) {
    this.el = h('div', { class: 'kh' }); root.append(this.el); this.el.addEventListener('contextmenu', e => e.preventDefault());
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.el); this.rebuild(); this.fit();
  }
  // ---------------------------------------------------------------- dış arayüz
  /** Her karede çağrılır. */
  update(dt: number): void {
    const g = this.game; if (g.settings.lang !== this.lang) this.rebuild();
    if (g.state !== this.last || (g.state === 'playing' && g.sim !== this.simRef)) this.onState();
    this.hud?.frame(Math.min(dt, .25));
  }
  onEvent(e: SimEvent): void { this.hud?.onEvent(e); }
  /** p 0..1. p<1 iken yükleniyor ekranı açılır; 1 olunca oyun durumuna göre kapanır. */
  setLoading(p: number, text?: string): void { this.load = { p, s: text ?? this.load.s }; if (p < 1 && this.cur !== 'loading') this.open('loading'); if (this.cur === 'loading') { (this.scr as ReturnType<typeof M.loading>).set(p, text); if (p >= 1 && this.game.state !== 'loading') { this.cur = 'none'; this.last = ''; this.onState(); } } }
  setCredits(html: string): void { this.credits = html; this.ctx.credits = html; if (this.cur === 'credits') this.open('credits'); }
  setMapPreview(id: MapId, canvas: HTMLCanvasElement): void { this.previews.set(id, canvas); if (this.cur === 'setup') (this.scr as ReturnType<typeof M.setup>).refresh?.(); }
  toggleBuildMenu(): void { if (this.inPlay()) this.hud!.toggleBuild(); }
  toggleReinforce(): void { if (this.inPlay()) this.hud!.toggleReinforce(); }
  togglePowers(): void { if (this.inPlay()) this.hud!.togglePowers(); }
  /** 1–9 tuşu: açık bir liste rakamı kullandıysa true döner; false ise oyun birlik grubunu seçsin. */
  digit(n: number): boolean { return this.inPlay() && this.hud!.digit(n); }
  /** Esc: açık listeyi ya da ekranı kapatır. false dönerse kapatacak bir şey yoktu → oyun aracı/seçimi bırakabilir ya da openPauseMenu() çağırabilir. */
  back(): boolean {
    if (this.cur === 'none') { if (this.hud?.buildOpen) { this.hud.toggleBuild(false); return true; } if (this.hud && this.hud.armed !== 'none') { this.hud.arm('none'); return true; } return false; }
    if (this.cur === 'main' || this.cur === 'over' || this.cur === 'loading') return false; this.game.uiSound('close');
    if (this.cur === 'pause') { this.go('none'); this.game.setPaused(false); return true; } this.open(this.stack.pop() ?? (this.game.state === 'menu' ? 'main' : 'pause')); return true;
  }
  /** Tam duraklat menüsü. (Boşluk yalnız duraklatır; HUD kullanılabilir kalır.) */
  openPauseMenu(): void { if (!this.hud || this.cur !== 'none') return; this.game.setPaused(true); this.last = this.game.state; this.stack = []; this.open('pause'); }
  /** Menü ya da liste açıkken oyun kısayolları kapalı tutulmalı mı */
  get blocking(): boolean { return this.cur !== 'none'; }
  dispose(): void { this.ro.disconnect(); this.hud?.dispose(); this.el.remove(); }

  // ---------------------------------------------------------------- iç
  private inPlay() { return !!this.hud && this.cur === 'none'; }
  private go(s: Screen) { if (s === 'none') this.stack = []; else if (this.cur !== 'none' && this.cur !== s) this.stack.push(this.cur); this.open(s); }
  private rebuild() {
    const g = this.game, at: Screen = this.cur; this.lang = g.settings.lang; this.el.lang = this.lang; this.hud?.dispose(); this.hud = null; this.el.replaceChildren(); this.scr = null;
    this.ctx = { game: g, t: makeT(g.settings.lang), lang: g.settings.lang, tips: new Tips(this.el), previews: this.previews, credits: this.credits, print: this.print, go: s => this.go(s), back: () => this.back() };
    this.simRef = null; this.last = ''; this.cur = 'none'; this.onState(); if (at !== 'none' && at !== (this.cur as Screen)) this.open(at);
  }
  private onState() {
    const g = this.game, s = g.state; this.last = s;
    if (s === 'menu' || s === 'loading') { this.hud?.dispose(); this.hud = null; this.simRef = null; }
    else if (g.sim && g.sim !== this.simRef) { this.hud?.dispose(); this.simRef = g.sim; this.hud = new Hud(this.ctx, g.sim, () => this.openPauseMenu()); this.el.prepend(this.hud.el); this.fit(); }
    if (s === 'loading') this.open('loading'); else if (s === 'menu') { if (this.load.p < 1) this.open('loading'); else { this.stack = []; this.open('main'); } } else if (s === 'over') { this.stack = []; this.open('over'); } else if (s === 'playing') { this.stack = []; this.open('none'); }
  }
  private open(s: Screen) {
    this.cur = s; this.ctx.tips.close(); this.scr?.remove(); this.scr = null; if (s === 'none') return;
    const f: Record<Exclude<Screen, 'none'>, (c: Ctx) => HTMLElement> = { main: M.mainMenu, setup: M.setup, settings: M.settings, help: M.help, credits: M.credits, pause: M.pause, over: M.over, loading: M.loading };
    this.scr = f[s](this.ctx); this.el.append(this.scr); if (s === 'loading') (this.scr as ReturnType<typeof M.loading>).set(this.load.p < 1 ? this.load.p : 0, this.load.s);
    this.scr.querySelector<HTMLElement>('.go, .big')?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }
  private fit() {
    const w = this.el.clientWidth || 1280, ht = this.el.clientHeight || 720, raw = Math.min(w / 1280, ht / 720), narrow = w < 900; this.el.classList.toggle('narrow', narrow); this.el.classList.toggle('medium', !narrow && w < 1200);
    const z = narrow ? 1 : raw >= 1 ? 1 + (raw - 1) * .5 : Math.max(.78, Math.min(1, w / 1150, ht / 640)), m = narrow ? 1 : raw >= 1 ? 1 + (raw - 1) * .72 : Math.max(.8, Math.min(1, ht / 690)); this.z = z;
    this.el.style.setProperty('--z', z.toFixed(3)); this.el.style.setProperty('--m', m.toFixed(3)); this.hud?.mini.resize((narrow ? 132 : 192) * z);
  }
}
