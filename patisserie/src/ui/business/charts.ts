// Küçük SVG grafikler: yığılmış pay çubuğu, günlük kâr eğrisi, gün geçmişi, menü haritası. Her birinin yanında tablo/etiket karşılığı var.
import { num, tx } from '../../core/i18n'; import { h, money } from '../kit'; import { COST, pct, type CostKey } from './ctx';
const NS = 'http://www.w3.org/2000/svg';
export function sv(t: string, a: Record<string, string | number> = {}, ...ch: (Node | string)[]): SVGElement { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, String(a[k])); e.append(...ch); return e; }
/** Ortak ipucu kutusu */
export function tip(box: HTMLElement) { const t = h('div', { class: 'bz-tip', role: 'status', hidden: true }); box.append(t); return { show(x: number, y: number, rows: [string, string][]) { t.replaceChildren(...rows.map(([v, l]) => h('div', {}, h('b', {}, v), h('span', {}, l)))); t.hidden = false; const w = box.clientWidth, tw = t.offsetWidth; t.style.left = `${Math.max(0, Math.min(w - tw, x - tw / 2))}px`; t.style.top = `${y}px`; }, hide() { t.hidden = true; } }; }

/** Fiyatın/maliyetin payları: tek yığılmış çubuk (28px). Sığmayan etiket yazılmaz, tabloda durur. */
export function shareBar(parts: Record<CostKey, number>): HTMLElement {
  const total = COST.reduce((a, c) => a + Math.max(0, parts[c.k]), 0) || 1, bar = h('div', { class: 'bz-share', role: 'img', 'aria-label': COST.map(c => `${tx(c.name)} ${pct((parts[c.k] / total) * 100)}`).join(', ') }), box = h('div', { class: 'bz-chart' }, bar), t = tip(box);
  for (const c of COST) { const v = parts[c.k], p = (v / total) * 100; if (p < 0.3) continue; const s = h('span', { style: `flex:${p} 1 0;background:${c.color};color:${c.k === 'packaging' ? '#2b1b2e' : '#fff'}` }, p >= 9 ? pct(p) : null); const on = () => t.show(s.offsetLeft + s.offsetWidth / 2, 34, [[money(v, 2), tx(c.name)], [pct(p), tx('maliyetin payı', 'of the cost')]]); s.addEventListener('pointerenter', on); s.addEventListener('pointerleave', () => t.hide()); bar.append(s); }
  return box;
}

const nice = (span: number, n: number) => { const r = span / n, p = 10 ** Math.floor(Math.log10(Math.max(1e-9, r))), m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
export interface Mark { x: number; label: string; kind: 'now' | 'best' | 'rival' }
type Pt = { price: number; demand: number; profit: number };
export const at = (c: Pt[], price: number): Pt => { if (!c.length) return { price, demand: 0, profit: 0 }; if (price <= c[0].price) return c[0]; for (let i = 1; i < c.length; i++) if (price <= c[i].price) { const a = c[i - 1], b = c[i], t = (price - a.price) / (b.price - a.price || 1); return { price, demand: a.demand + (b.demand - a.demand) * t, profit: a.profit + (b.profit - a.profit) * t }; } return c[c.length - 1]; };
/** Fiyat → günlük kazanç. Çizime tıklamak/sürüklemek fiyatı seçer. */
export function profitCurve(o: { curve: Pt[]; now: number; best: number; rival: number; w: number; h: number; pick(p: number): void }): { el: HTMLElement; setNow(p: number): void } {
  const { curve, w } = o, H = o.h, L = 58, R = 14, T = 40, B = 30, x0 = curve[0].price, x1 = curve[curve.length - 1].price, top = Math.max(1, ...curve.map(c => c.profit)), minP = Math.min(...curve.map(c => c.profit)), low = Math.min(0, Math.max(minP, -top * 0.45));
  const X = (p: number) => L + ((Math.min(x1, Math.max(x0, p)) - x0) / (x1 - x0 || 1)) * (w - L - R), Y = (v: number) => T + (1 - (Math.max(low, v) - low) / (top * 1.06 - low)) * (H - T - B);
  const s = sv('svg', { viewBox: `0 0 ${w} ${H}`, width: w, height: H, class: 'bz-svg', role: 'img', 'aria-label': tx(`Fiyata göre günlük kazanç. En iyi nokta ${money(o.best)}.`, `Daily earnings by price. Best point ${money(o.best)}.`) });
  const st = nice(top - low, H < 200 ? 3 : 5); for (let v = Math.ceil(low / st) * st; v <= top * 1.04; v += st) s.append(sv('line', { x1: L, x2: w - R, y1: Y(v), y2: Y(v), class: Math.abs(v) < 1e-6 ? 'ax zero' : 'ax' }), sv('text', { x: L - 8, y: Y(v) + 4, class: 'tk', 'text-anchor': 'end' }, money(v, 0)));
  const sx = nice(x1 - x0, Math.max(3, Math.floor(w / 90))); for (let v = Math.ceil(x0 / sx) * sx; v <= x1; v += sx) s.append(sv('text', { x: X(v), y: H - 9, class: 'tk', 'text-anchor': 'middle' }, money(v, 0)));
  const pts = curve.map(c => `${X(c.price).toFixed(1)},${Y(c.profit).toFixed(1)}`); s.append(sv('path', { d: `M${X(x0)},${Y(0)}L${pts.join('L')}L${X(x1)},${Y(0)}Z`, class: 'wash' }));
  const ref = (p: number, label: string, row: number) => { const x = X(p), right = x > w - 120; s.append(sv('line', { x1: x, x2: x, y1: T - (row ? 2 : 18), y2: H - B, class: 'ref' }), sv('text', { x: right ? x - 5 : x + 5, y: row ? T - 6 : T - 22, class: 'lb', 'text-anchor': right ? 'end' : 'start' }, label)); };
  ref(o.rival, `${tx('Rakip', 'Rival')} ${money(o.rival)}`, 1); ref(o.best, `${tx('En iyi', 'Best')} ${money(o.best)}`, 0);
  s.append(sv('polyline', { points: pts.join(' '), class: 'ln' }), sv('circle', { cx: X(o.best), cy: Y(at(curve, o.best).profit), r: 5, class: 'dot best' }));
  const hair = sv('line', { y1: T, y2: H - B, class: 'hair', visibility: 'hidden' }), now = sv('circle', { r: 8, class: 'dot now' }); s.append(hair, now);
  const el = h('div', { class: 'bz-chart curve' }); el.append(s); const t = tip(el); const setNow = (p: number) => { now.setAttribute('cx', String(X(p))); now.setAttribute('cy', String(Y(at(curve, p).profit))); }; setNow(o.now);
  const pos = (e: PointerEvent) => { const b = s.getBoundingClientRect(), k = w / b.width; return x0 + (((e.clientX - b.left) * k - L) / (w - L - R)) * (x1 - x0); }; let drag = false;
  s.addEventListener('pointermove', e => { const p = Math.min(x1, Math.max(x0, pos(e))), c = at(curve, p), k = s.getBoundingClientRect().width / w; hair.setAttribute('x1', String(X(p))); hair.setAttribute('x2', String(X(p))); hair.setAttribute('visibility', 'visible'); t.show(X(p) * k, 2, [[money(p, 0), tx('fiyat', 'price')], [money(c.profit, 0), tx('günde kazanç', 'a day')], [num(c.demand, 1), tx('satış', 'sold')]]); if (drag) o.pick(p); });
  s.addEventListener('pointerleave', () => { t.hide(); hair.setAttribute('visibility', 'hidden'); }); s.addEventListener('pointerdown', e => { drag = true; s.setPointerCapture(e.pointerId); o.pick(Math.min(x1, Math.max(x0, pos(e)))); }); s.addEventListener('pointerup', () => { drag = false; });
  return { el, setNow };
}

/** Günlerin net sonucu: sıfır çizgisinden yukarı/aşağı ince sütunlar */
export function dayBars(days: { day: number; net: number }[], w: number, H = 110): HTMLElement {
  const box = h('div', { class: 'bz-chart' }); const T = 16, B = 22, hi = Math.max(1, ...days.map(d => d.net)), lo = Math.min(0, ...days.map(d => d.net)), Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B), bw = Math.min(24, (w - 8) / days.length - 2), slot = Math.min(44, (w - 8) / days.length);
  const s = sv('svg', { viewBox: `0 0 ${w} ${H}`, width: w, height: H, class: 'bz-svg', role: 'img', 'aria-label': days.map(d => `${d.day}: ${money(d.net, 0)}`).join(', ') }); s.append(sv('line', { x1: 0, x2: w, y1: Y(0), y2: Y(0), class: 'ax zero' })); box.append(s); const t = tip(box);
  days.forEach((d, i) => { const x = 4 + i * slot + (slot - bw) / 2, y = Math.min(Y(d.net), Y(0)), hh = Math.max(2, Math.abs(Y(d.net) - Y(0))), r = Math.min(4, hh), up = d.net >= 0, last = i === days.length - 1; const p = up ? `M${x},${y + hh}V${y + r}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}V${y + hh}Z` : `M${x},${y}V${y + hh - r}q0,${r} ${r},${r}h${bw - 2 * r}q${r},0 ${r},${-r}V${y}Z`;
    const g = sv('g', { tabindex: 0, class: 'bar' }, sv('rect', { x: 4 + i * slot, y: 0, width: slot, height: H, fill: 'transparent' }), sv('path', { d: p, class: up ? (last ? 'up last' : 'up') : 'down' })); const on = () => t.show(4 + (i + 0.5) * slot, 0, [[money(d.net, 0), tx(`${d.day}. gün`, `day ${d.day}`)]]); g.addEventListener('pointerenter', on); g.addEventListener('focus', on); g.addEventListener('pointerleave', () => t.hide()); g.addEventListener('blur', () => t.hide()); s.append(g);
    if (last || i === 0 || days.length <= 8) s.append(sv('text', { x: 4 + (i + 0.5) * slot, y: H - 6, class: 'tk', 'text-anchor': 'middle' }, tx(`${d.day}`, `${d.day}`))); });
  return box;
}
