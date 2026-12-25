// Eşya simgesi (ui/icons), iki kat çözünürlükte istenir.
import type { ItemInst } from '../../core/types';
import { iconUrl } from '../icons';
export const icon = (it: ItemInst | string, px: number): string => { const u = iconUrl(it, px * 2); return u ? `<img class="bn-ic" alt="" src="${u}" draggable="false">` : '<span class="bn-ic"></span>'; };
