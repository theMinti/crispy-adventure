// Küçük DOM yardımcıları: öğe kurma, "yalnız değişince yaz" önbelleği, biçimleme, ölçek.
import type { GameApi, T2 } from '../../core/types'; import { touch } from '../../core/touch';
export type Kid = Node | string | number | null | false | undefined;
type Props = Record<string, unknown> | null;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const k in props ?? {}) {
    const v = props![k]; if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value') (e as unknown as HTMLInputElement).value = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  put(e, ...kids); return e;
}
export function put(e: Element, ...kids: Kid[]): void { for (const k of kids) if (k !== null && k !== false && k !== undefined) e.append(typeof k === 'number' ? String(k) : k); }
export function svg(body: string, vb = '0 0 24 24', cls = 'hud-svg'): SVGSVGElement {
  const t = document.createElement('template'); t.innerHTML = `<svg class="${cls}" viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  return t.content.firstChild as SVGSVGElement;
}
// ---- değişince yaz ----
const cache = new WeakMap<Element, Map<string, unknown>>();
function changed(e: Element, k: string, v: unknown): boolean { let m = cache.get(e); if (!m) cache.set(e, m = new Map()); if (m.has(k) && m.get(k) === v) return false; m.set(k, v); return true; }
export const txt = (e: Element, s: string): void => { if (changed(e, 't', s)) e.textContent = s; };
export const cls = (e: Element, c: string, on: boolean): void => { if (changed(e, 'c:' + c, on)) e.classList.toggle(c, on); };
export const sty = (e: HTMLElement | SVGElement, p: string, v: string): void => { if (changed(e, 's:' + p, v)) e.style.setProperty(p, v); };
export const attr = (e: Element, a: string, v: string): void => { if (changed(e, 'a:' + a, v)) e.setAttribute(a, v); };
export const show = (e: HTMLElement, on: boolean): void => { if (changed(e, 'hide', !on)) e.hidden = !on; };
// ---- dil ve sayı ----
export const L = (api: GameApi, t: T2 | undefined): string => t ? t[api.lang] ?? t[0] : '';
export const num = (v: number, lang: 0 | 1, d = 1): string => { const s = (Math.round(v * 10 ** d) / 10 ** d).toString().replace('-', '−'); return lang === 0 ? s.replace('.', ',') : s; };
/** Türkçe yüzde önde, İngilizce sonda. */
export const pct = (v: number, lang: 0 | 1, sign = false): string => { const r = Math.round(v * 100), s = r < 0 ? '−' : sign && r > 0 ? '+' : ''; return lang === 0 ? `${s}%${Math.abs(r)}` : `${s}${Math.abs(r)}%`; };
export const two = (n: number): string => String(Math.floor(n)).padStart(2, '0');
export const clock = (hour: number, lang: 0 | 1): string => { const m = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6); return two(m / 60) + (lang === 0 ? '.' : ':') + two(m % 60); };
/** Arama için: küçük harf + Türkçe işaretleri sadeleştir. */
export const fold = (s: string): string => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
/** Ekrana göre önerilen arayüz ölçeği (1280×720 → 1, 1920×1080 → ~1.32) × kullanıcı ayarı. Oyun döngüsü bunu :root'taki --ui'ye yazabilir. */
export function autoUi(user = 1): number { if (touch.on) return +(user * Math.max(.86, Math.min(1.5, Math.min(innerWidth, innerHeight) / 410))).toFixed(3); const k = Math.min(innerWidth / 1280, innerHeight / 720); return +(user * Math.min(2.4, k <= 1 ? Math.max(.8, k) : k ** .7)).toFixed(3); }
/** --ui dışarıdan ayarlanmışsa ona uy; yoksa kendi köklerimizde --u'yu kur. */
export function applyScale(e: HTMLElement, user: number): void { const ext = document.documentElement.style.getPropertyValue('--ui'); sty(e, '--u', ext ? `calc(1px*${ext})` : `${autoUi(user)}px`); }
