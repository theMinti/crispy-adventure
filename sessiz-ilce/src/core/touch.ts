// Dokunmatik kip: kaba imleçli cihazda baştan açık; ilk dokunuşta açılır, fare gerçekten oynayınca kapanır. <html class="touch"> yerleşimi değiştirir.
const subs: ((on: boolean) => void)[] = [];
export const touch = { on: false };
export function setTouch(on: boolean): void { if (touch.on === on) return; touch.on = on; document.documentElement.classList.toggle('touch', on); for (const f of subs) f(on); }
export const onTouch = (f: (on: boolean) => void): void => { subs.push(f); };
/** Asıl imleç parmak mı (telefon, tablet)? */
export const coarse = (): boolean => matchMedia('(pointer:coarse)').matches;
/** Telefon boyu: kısa kenar 600 css pikselden dar */
export const phone = (): boolean => touch.on && Math.min(innerWidth, innerHeight) < 600;
export function watchTouch(): void {
  if (matchMedia('(pointer:coarse)').matches || /[?&]dokunmatik/.test(location.search)) setTouch(true); let mouse = 0;
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { mouse = 0; setTouch(true); } else if (e.pointerType === 'mouse' && !matchMedia('(pointer:coarse)').matches) setTouch(false); }, true);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && touch.on && !matchMedia('(pointer:coarse)').matches && (mouse += Math.abs(e.movementX) + Math.abs(e.movementY)) > 120) setTouch(false); }, { passive: true });
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault());
}
/** İki parmakla yakınlaşma: ikinci parmak gelince öğenin tek parmak hareketi iptal edilir; hepsi kalkana dek yutulur. */
export function onPinch(el: HTMLElement, f: (k: number, x: number, y: number) => void): void {
  const P = new Map<number, [number, number]>(); let d = 0, eat = false; const eatIt = (e: Event) => { if (eat) e.stopImmediatePropagation(); };
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { el.dispatchEvent(new PointerEvent('pointercancel')); eat = true; const [a, b] = [...P.values()]; d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; } eatIt(e); }, true);
  el.addEventListener('pointermove', e => { if (P.has(e.pointerId)) { P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { const [a, b] = [...P.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, r = el.getBoundingClientRect(); f(n / d, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); d = n; } } eatIt(e); }, true);
  for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, e => { if (!P.delete(e.pointerId)) return; if (el.contains(e.target as Node)) eatIt(e); if (!P.size) eat = false; }, true);
}
