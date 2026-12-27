import type { MarketId } from '../core/types.ts';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** A colour variable as the element sees it, resolved for canvas. */
export const ink = (el: Element, name: string) => {
  const p = document.createElement('i'); p.style.cssText = `display:none;color:var(${name})`; el.append(p);
  const c = getComputedStyle(p).color; p.remove(); return c;
};
const SIGN = { BIST: '₺', US: '$' };
export const money = (id: MarketId, v: number, digits = 0) =>
  (v < 0 ? '−' : '') + SIGN[id] + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (v: number, d = 1) => `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
/** Direction is always carried by the arrow and sign as well as colour. */
export const move = (v: number, d = 1) => Math.abs(v) < 5e-5 ? `<span>${(0).toFixed(d)}%</span>` : `<span class="${v < 0 ? 'down' : ''}">${v < 0 ? '▼' : '▲'} ${pct(v, d)}</span>`;
export const day = (d: string, year = false) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
