// Küçük DOM yardımcıları. Metin her zaman textContent ile yazılır; `svg` yalnız kendi sabit çizimlerimiz içindir.
type Kid = Node | string | null | undefined | false;
type Props = { [k: string]: unknown };
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls;
  if (props) for (const k in props) { const v = props[k]; if (v == null || v === false) continue; if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener); else if (k.startsWith('--')) e.style.setProperty(k, String(v)); else e.setAttribute(k, v === true ? '' : String(v)); }
  for (const c of kids) if (c) e.append(c);
  return e;
}
/** Güvenilir (koddan gelen) SVG metnini öğeye çevirir. */
export function svg(viewBox: string, inner: string, cls = '', label?: string): SVGSVGElement {
  const t = document.createElement('template'); t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"></svg>`;
  const s = t.content.firstElementChild as SVGSVGElement; s.innerHTML = inner; if (cls) s.setAttribute('class', cls);
  if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false'); return s;
}
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const num = (n: number) => Math.round(n).toLocaleString('tr-TR');
export const sure = (s: number) => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return m ? (r ? `${m} dk ${r} sn` : `${m} dk`) : `${r} sn`; };
/** Yalnız değişince yazan metin/dönüşüm önbelleği: karede DOM'a dokunmayı en aza indirir. */
export class Cell { private last = ''; constructor(private el: Element & ElementCSSInlineStyle) { }
  text(v: string) { if (v !== this.last) { this.last = v; this.el.textContent = v; } }
  tf(v: string) { if (v !== this.last) { this.last = v; this.el.style.transform = v; } }
  attr(k: string, v: string) { if (v !== this.last) { this.last = v; this.el.setAttribute(k, v); } }
}
