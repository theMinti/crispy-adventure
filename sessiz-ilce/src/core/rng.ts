/** Belirlenimci rastgele üreteç. */
export class Rng { constructor(public s: number) { this.s = s >>> 0 || 1; }
  f(): number { let t = (this.s = (this.s + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  r(a: number, b: number): number { return a + (b - a) * this.f(); } i(a: number, b: number): number { return a + Math.floor(this.f() * (b - a + 1)); } /*uçlar dahil*/
  ok(p: number): boolean { return this.f() < p; } pick<T>(a: readonly T[]): T { return a[Math.floor(this.f() * a.length)]; }
  w<T>(a: readonly (readonly [T, number])[]): T { let s = 0; for (const x of a) s += x[1]; let k = this.f() * s; for (const x of a) if ((k -= x[1]) <= 0) return x[0]; return a[a.length - 1][0]; }
  sh<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; } }
/** Durumsuz tohum→0..1 */
export function hash(a: number, b = 0, c = 0): number { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
