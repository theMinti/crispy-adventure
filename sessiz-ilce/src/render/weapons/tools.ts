import type { ItemDef } from '../../core/types'; import type { WB, V3 } from './kit';
export interface Tool { b: (b: WB) => void; left?: V3; kind?: 'one' | 'two' | 'tool' }
export const TOOLS: Record<string, Tool> = {};
export function toolFor(id: string, d?: ItemDef): Tool { void d; return TOOLS[id] ?? { b: b => { b.mat('steelD').box(-30, 60, -14, 14, -14, 14); } }; }
