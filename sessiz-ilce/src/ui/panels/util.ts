// Paneller için küçük DOM ve biçim yardımcıları.
import type { ItemInst, T2, GameApi } from '../../core/types';
import { ITEMS, itemName } from '../../data/items';

type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, any> | null;
/** h('div.pn-x.on', { title, onclick, 'data-k': 1 }, ...çocuklar) */
export function h<K extends string>(sel: K, props?: Props, ...kids: Kid[]): HTMLElement {
  const [tag, ...cls] = sel.split('.'); const e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props) for (const k in props) { const v = props[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) (e as any)[k] = v; else if (k === 'style') e.style.cssText = v; else if (k === 'html') e.innerHTML = v; else if (k === 'class') e.className += ' ' + v; else e.setAttribute(k, v === true ? '' : String(v)); }
  add(e, kids); return e;
}
function add(e: HTMLElement, kids: Kid[]): void { for (const k of kids) { if (Array.isArray(k)) add(e, k); else if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k)); } }
export const fill = (e: HTMLElement, ...kids: Kid[]): void => { e.textContent = ''; add(e, kids); };
export function text(e: HTMLElement, s: string): void { if (e.textContent !== s) e.textContent = s; }

export const clamp01 = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x;
/** Dile göre ondalık: 1,25 / 1.25 */
export const num = (x: number, d = 1, lang: 0 | 1 = 0) => { const s = x.toFixed(d).replace(/\.0+$|(\.\d*[1-9])0+$/, '$1'); return lang ? s : s.replace('.', ','); };
export const kg = (x: number, lang: 0 | 1) => num(x, x < 1 ? 2 : 1, lang);
export const pct = (x: number, lang: 0 | 1) => lang ? `${Math.round(x * 100)}%` : `%${Math.round(x * 100)}`;
export const signed = (x: number, lang: 0 | 1) => { const n = Math.round(x * 100); return (n > 0 ? '+' : n < 0 ? '−' : '') + (lang ? `${Math.abs(n)}%` : `%${Math.abs(n)}`); };
export const lower = (s: string, lang: 0 | 1) => s.toLocaleLowerCase(lang ? 'en' : 'tr');
/** Arama: Türkçe harfleri sadeleştirir (ı→i, ş→s ...) */
export const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
export const name = (it: ItemInst, l: 0 | 1) => itemName(it)[l];
export const defName = (id: string, l: 0 | 1) => ITEMS[id]?.n[l] ?? id;

/** Ucuz değişim imzası (FNV benzeri). */
export class Sig { v = 2166136261; n(x: number): this { this.v = Math.imul(this.v ^ (x * 1000 | 0), 16777619); return this; } s(x: string | undefined): this { if (x) for (let i = 0; i < x.length; i++) this.v = Math.imul(this.v ^ x.charCodeAt(i), 16777619); return this; } }
export function itemSig(it: ItemInst, g = new Sig()): Sig {
  g.n(it.uid).n(it.n).n(Math.round(it.cond * 100)).n(Math.round((it.fill ?? 0) * 100)).n(Math.floor((it.age ?? 0) * 4)); if (it.name) g.s(it.name); g.s(it.id);
  if (it.gun) { g.n(it.gun.rounds).n(it.gun.chambered ? 1 : 0).n(it.gun.jam ? 1 : 0).n(Math.round(it.gun.dirt * 20)); for (const k in it.gun.parts) g.s(it.gun.parts[k].id).n(Math.round(it.gun.parts[k].cond * 50)); }
  if (it.items) { g.n(it.items.length); for (const x of it.items) itemSig(x, g); } return g;
}

/** Tüm panel görünümlerinin ortak bağlamı. */
export interface Ctx {
  api: GameApi; layer: HTMLElement; L(t: T2): string; readonly lang: 0 | 1;
  tip: import('./tip').Tip; menu: import('./menu').Menu; drag: import('./drag').Drag;
  bench(uid: number): void; open(k: string): void; close(): void; soon(): void /*komuttan sonra hemen tazele*/;
}
export interface View { els: HTMLElement[]; sig(): number; render(): void; opened?(): void; closed?(): void; tick?(dt: number): void; onEvent?(e: import('../../core/types').SimEvent): void }

/** Ölçek çubuğu: 0..1 */
export function meter(v: number, tone = ''): HTMLElement { return h('div.meter', { class: tone }, h('i', { style: `width:${(clamp01(v) * 100).toFixed(1)}%` })); }
/** Panel başlığı: büyük ad + daktilo alt satırı */
export function head(title: string, sub: string, ...right: Kid[]): HTMLElement { return h('header.pn-head', null, h('h2', null, title), h('span.typed', null, sub), h('span.pn-sp'), ...right); }
