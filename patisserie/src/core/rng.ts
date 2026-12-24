export type Rng = () => number;
export const mulberry = (seed: number): Rng => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Kare hızından bağımsız yumuşatma: x = damp(x, hedef, hız, dt) */
export const damp = (x: number, to: number, rate: number, dt: number) => lerp(x, to, 1 - Math.exp(-rate * dt));
export const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)];

/** Müşterinin görünüşü ile adı aynı tohumdan aynı karara varsın (characters/style.ts ve sim/customers.ts) */
export const femme = (seed: number, odds = 0.55) => { const r = mulberry(seed * 2654435761 + 17); r(); r(); r(); return r() < odds; };
