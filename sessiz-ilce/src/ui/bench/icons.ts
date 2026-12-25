// Eşya simgesi: ui/icons hazırsa ondan, değilse boş çerçeve.
import type { ItemInst } from '../../core/types';
let fn: ((it: ItemInst | string, px?: number) => string) | null = null; const found = import.meta.glob('../icons/index.ts');
export async function loadIcons(): Promise<boolean> { const f = Object.values(found)[0]; if (f && !fn) try { fn = (await f() as { iconUrl: NonNullable<typeof fn> }).iconUrl ?? null; } catch (e) { console.warn('bench: simgeler yüklenemedi', e); } return !!fn; }
export function icon(it: ItemInst | string, px: number): string { let u = ''; if (fn) try { u = fn(it, px * 2); } catch { u = ''; } return u ? `<img class="bn-ic" alt="" src="${u}" draggable="false">` : '<span class="bn-ic"></span>'; }
