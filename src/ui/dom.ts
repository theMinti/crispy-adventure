// Küçük DOM yardımcıları: yalnız değişeni yaz, her karede DOM'a dokunma.
export type Kid = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; html?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k]; if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v as string;
    else if (k === 'html') e.innerHTML = v as string;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids.flat()) if (k) e.append(k);
  return e;
}
const TX = new WeakMap<Element, string>();
export function txt(e: Element, s: string | number): void { const v = String(s); if (TX.get(e) !== v) { TX.set(e, v); e.textContent = v; } }
const HX = new WeakMap<Element, string>();
export function html(e: Element, s: string): void { if (HX.get(e) !== s) { HX.set(e, s); e.innerHTML = s; } }
export function cls(e: Element, name: string, on: boolean): void { if (e.classList.contains(name) !== on) e.classList.toggle(name, on); }
export function show(e: HTMLElement, on: boolean): void { if (e.hidden === on) e.hidden = !on; }
const SV = new WeakMap<HTMLElement, Map<string, string>>();
export function css(e: HTMLElement, prop: string, v: string): void { let m = SV.get(e); if (!m) SV.set(e, m = new Map()); if (m.get(prop) !== v) { m.set(prop, v); e.style.setProperty(prop, v); } }
export function off(b: HTMLButtonElement, v: boolean): void { const s = v ? 'true' : 'false'; if (b.getAttribute('aria-disabled') !== s) b.setAttribute('aria-disabled', s); }
export const isOff = (b: Element) => b.getAttribute('aria-disabled') === 'true';
export function press(b: Element, v: boolean): void { const s = v ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== s) b.setAttribute('aria-pressed', s); }
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export const mmss = (s: number) => { const v = Math.max(0, Math.ceil(s)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
