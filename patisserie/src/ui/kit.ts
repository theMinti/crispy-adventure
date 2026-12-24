import type { Decor, PackLook, Recipe, Settings, StationId, ToppingId } from '../core/types';
import type { Sfx } from '../audio'; import { locale } from '../core/i18n';
export type PanelId = 'recipes' | 'lab' | 'market' | 'pricing' | 'report' | 'settings' | 'lessons' | 'credits' | 'display' | 'reviews' | 'rivals';
/** UI'nin ana koddan istedikleri. Resimler 3B modellerden üretilir; hazır olana dek '' döner, hazır olunca host.onThumbs tetiklenir. */
export interface UiHost {
  sfx(id: Sfx): void; ing(id: string): string; product(r: Recipe, d?: Decor): string; topping(id: ToppingId): string; pack(l: PackLook): string; onThumbs(f: () => void): void;
  /** açık büyük pencere; aynı anda tek */ panel: PanelId | null; open(p: PanelId | null, arg?: string): void; onPanel(f: (p: PanelId | null, arg?: string) => void): void;
  /** dünya noktasının ekran konumu (px) ya da null */ screen(what: 'customer' | 'ingredient' | 'bowl' | 'oven', id?: string | number): { x: number; y: number } | null;
  /** süsleme masası: seçili araç 3B tarafına bildirilir */ setDecorTool(t: DecorTool | null): void; spin(delta: number): void;
  /** paketleme masasında seçilen görünüm: 3B önizleme. Her değişiklikte çağır; null temizler */ previewPack(l: PackLook | null): void }
export type DecorTool = { t: 'pipe'; tip: import('../core/types').Tip; color: string; size: number } | { t: 'place'; id: ToppingId; s: number };
type Attrs = Record<string, unknown> & { class?: string; style?: string; on?: Record<string, (e: any) => void> };
/** Küçük DOM kurucu: h('button', {class:'btn', on:{click}}, 'Metin') */
export function h<K extends keyof HTMLElementTagNameMap>(t: K, a: Attrs = {}, ...ch: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) { if (k === 'on') for (const [n, f] of Object.entries(v as object)) e.addEventListener(n, f as EventListener); else if (k === 'class') e.className = v as string; else if (k in e && k !== 'style' && k !== 'list') (e as any)[k] = v; else if (v !== false && v != null) e.setAttribute(k, String(v)); } e.append(...ch.filter((c): c is Node | string => c != null && c !== false)); return e; }
/** Yalnız değişince yazar (her kare güvenle çağrılır) */
export const setText = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
export const FX: Record<Settings['currency'], number> = { '₺': 1, '€': 1 / 55, $: 1 / 47, '₴': 1 / 1.1 };
let cur: Settings['currency'] = '₺'; export const setCurrency = (c: Settings['currency']) => { cur = c; };
/** ₺ tabanlı tutarı ayardaki para biriminde yazar */
export const money = (x: number, d?: number) => { const v = x * FX[cur], D = d ?? (cur === '₺' ? (Math.abs(v) < 20 && v % 1 ? 2 : 0) : 2); const s = Math.abs(v).toLocaleString(locale(), { minimumFractionDigits: D, maximumFractionDigits: D }); return (v < 0 ? '−' : '') + cur + s; };
export const toBase = (x: number) => x / FX[cur];
export const STATION_KEYS: StationId[] = ['shop', 'bench', 'mixer', 'stove', 'oven', 'fridge', 'rack', 'decor', 'pack'];
