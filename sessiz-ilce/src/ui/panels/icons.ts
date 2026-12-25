// Simge köprüsü: src/ui/icons varsa iconUrl, yoksa kategori harfli yer tutucu. Üretim kare bütçesiyle kuyruğa alınır ki 200 satırlık liste açılışta takılmasın.
import type { ItemInst } from '../../core/types';
import { ITEMS } from '../../data/items';
type Fn = (it: ItemInst | string, px?: number) => string;
let fn: Fn | null = null, tried = false; const waiting = new Set<() => void>();
const found = Object.values(import.meta.glob('../icons/index.ts'))[0] as undefined | (() => Promise<any>);
const ready = (found ? found().then(m => { fn = m.iconUrl ?? null; }).catch(e => console.warn('simge modülü yüklenemedi', e)) : Promise.resolve()).then(() => { tried = true; for (const f of waiting) f(); waiting.clear(); });
export const iconsReady = ready;
const cache = new Map<string, string>(); const queue: { img: HTMLImageElement; key: string; it: ItemInst | string; px: number }[] = []; let pump = 0;
const keyOf = (it: ItemInst | string, px: number) => { if (typeof it === 'string') return it + '@' + px; let k = it.id; if (it.gun) for (const s in it.gun.parts) k += '|' + it.gun.parts[s].id; return k + '@' + px; };
const LETTER: Record<string, string> = { food: 'Y', drink: 'İ', medical: 'T', tool: 'A', melee: 'D', gun: 'S', part: 'P', ammo: 'F', mag: 'Ş', clothing: 'G', bag: 'Ç', material: 'M', book: 'K', electronics: 'E', seed: 'O', junk: 'H', throw: 'B' };
function holder(it: ItemInst | string): string {
  const d = ITEMS[typeof it === 'string' ? it : it.id], c = LETTER[d?.cat ?? 'junk'] ?? '?';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3.5" y="3.5" width="25" height="25" fill="#adb29d" stroke="#6e7768" stroke-dasharray="3 2"/><text x="16" y="22" font-family="Archivo Narrow,sans-serif" font-weight="700" font-size="16" text-anchor="middle" fill="#48524a">${c}</text></svg>`);
}
function run(): void { pump = 0; const t = performance.now(); while (queue.length && performance.now() - t < 6) { const q = queue.shift()!; if (q.img.dataset.ik !== q.key) continue; let u = cache.get(q.key); if (!u) { try { u = fn!(q.it, q.px); } catch { u = holder(q.it); } cache.set(q.key, u); } q.img.src = u; } if (queue.length) pump = requestAnimationFrame(run); }
/** img'ye simgeyi bağlar; hazırsa hemen, değilse sıraya girer. */
export function setIcon(img: HTMLImageElement, it: ItemInst | string, px: number): void {
  const key = keyOf(it, px); if (img.dataset.ik === key) return; img.dataset.ik = key; const c = cache.get(key); if (c) { img.src = c; return; }
  if (!fn) { img.src = holder(it); if (!tried) waiting.add(() => { if (fn && img.dataset.ik === key) { queue.push({ img, key, it, px }); if (!pump) pump = requestAnimationFrame(run); } }); return; }
  img.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; queue.push({ img, key, it, px }); if (!pump) pump = requestAnimationFrame(run);
}
export function icon(it: ItemInst | string, px = 32, cls = 'pn-ico'): HTMLImageElement { const i = document.createElement('img'); i.className = cls; i.alt = ''; i.draggable = false; setIcon(i, it, px * 2); return i; }
