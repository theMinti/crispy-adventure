import './kit.css'; import './business.css';
import type { GameApi } from '../core/types'; import { setLang, tx } from '../core/i18n'; import { h, setCurrency, STATION_KEYS, type PanelId, type UiHost } from './kit';
import { cls, iconBtn, PANEL, reloadPics, type Biz, type PanelDef, type View } from './business/ctx'; import { icon } from './business/icons'; import { mountTitle } from './business/title'; import { mountStations, mountTop } from './business/bars'; import { mountOrders } from './business/orders';
import { recipesPanel } from './business/recipes'; import { labPanel } from './business/lab'; import { marketPanel } from './business/market'; import { pricingPanel } from './business/pricing'; import { lessonsPanel } from './business/lessons'; import { reportPanel } from './business/report'; import { reviewsPanel } from './business/reviews'; import { rivalsPanel } from './business/rivals'; import { creditsPanel, displayPanel, settingsPanel } from './business/misc';
const PANELS: Record<PanelId, PanelDef> = { recipes: recipesPanel, lab: labPanel, market: marketPanel, pricing: pricingPanel, lessons: lessonsPanel, report: reportPanel, settings: settingsPanel, credits: creditsPanel, display: displayPanel, reviews: reviewsPanel, rivals: rivalsPanel };
/** Başlık ekranı, çubuklar, siparişler ve bütün büyük pencereler. root = #ui */
export function mountBusinessUI(root: HTMLElement, api: GameApi, host: UiHost): void {
  const layer = h('div', { class: 'bz' }), scrim = h('div', { class: 'bz-scrim' }); root.append(layer, scrim); const b: Biz = { api, host, root, refresh: () => tick() };
  let views: View[] = [], panel: View | null = null, shown: PanelId | null = null, arg: string | undefined, sheet: HTMLElement | null = null, back: Element | null = null, key = '', titled: boolean | null = null, last = 0, timer = 0;
  const sync = () => { const s = api.s.settings; setLang(s.lang); setCurrency(s.currency); };
  function build() { views.forEach(v => v.dispose?.()); layer.replaceChildren(); titled = api.s.phase === 'title'; views = titled ? [mountTitle(b, layer)] : [mountTop(b, layer), mountStations(b, layer), mountOrders(b, layer)]; }
  function drop() { panel?.dispose?.(); panel = null; sheet?.remove(); sheet = null; }
  function show(p: PanelId | null, a?: string) {
    const fresh = !shown && !!p, y = p === shown && a === undefined ? sheet?.querySelector('.body')?.scrollTop ?? 0 : 0; if (fresh) back = document.activeElement; drop(); shown = p; arg = a; cls(root, 'bz-modal', !!p); layer.querySelectorAll<HTMLElement>('.bz-stations, .bz-orders, .bz-stub').forEach(e => { e.inert = !!p; });
    if (!p) { if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true }); back = null; return; }
    const d = PANELS[p], tools = h('div', { class: 'tools' }), body = h('div', { class: 'body' }); sheet = h('section', { class: `sheet bz-sheet hit${fresh ? ' rise' : ''}${d.narrow ? ' narrow' : ''}`, role: 'dialog', 'aria-label': tx(PANEL[p]), tabIndex: -1, 'data-panel': p }, h('header', {}, icon(d.icon, 30), h('h2', {}, tx(PANEL[p])), tools, iconBtn('close', tx('Kapat (Esc)', 'Close (Esc)'), () => host.open(null), 'x')), body); scrim.append(sheet);
    panel = d.mount(b, body, tools, a) ?? {}; panel.update?.(); if (y) body.scrollTop = y; sheet.focus({ preventScroll: true });
  }
  function tick() {
    sync(); const s = api.s, k = `${s.settings.lang}|${s.settings.currency}`; if (k !== key || titled !== (s.phase === 'title')) { const re = key && k !== key; key = k; build(); if (re && shown) show(shown, arg); if (shown) layer.querySelectorAll<HTMLElement>('.bz-stations, .bz-orders, .bz-stub').forEach(e => { e.inert = true; }); }
    if (layer.dataset.station !== s.station) layer.dataset.station = s.station; if (layer.dataset.phase !== s.phase) layer.dataset.phase = s.phase; for (const v of views) v.update?.(); panel?.update?.(); last = performance.now();
  }
  // Bildirim her karede gelebilir: saniyede en çok ~12 yenileme, son durum hep yazılır
  api.subscribe(() => { if (timer) return; const w = 80 - (performance.now() - last); if (w <= 0) tick(); else timer = window.setTimeout(() => { timer = 0; tick(); }, w); });
  api.on(e => { if (e.e === 'dayEnd' && host.panel !== 'report') host.open('report'); }); host.onPanel((p, a) => { show(p, a); tick(); }); host.onThumbs(() => { reloadPics(layer); reloadPics(scrim); });
  scrim.addEventListener('pointerdown', e => { if (e.target === scrim) host.open(null); });
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape' && host.panel) { e.preventDefault(); host.open(null); return; } const t = e.target as HTMLElement; if (host.panel || api.s.phase === 'title' || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    const n = +e.key, st = n >= 1 && n <= 9 ? STATION_KEYS[n - 1] : e.key === '0' ? 'overview' : e.key.toLowerCase() === 'v' ? 'display' : null; if (st) { e.preventDefault(); api.go(st); tick(); } });
  tick(); if (host.panel) show(host.panel);
}
