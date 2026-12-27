// Görünen sahne mekaniği: pirinç çarklar, raylar, ipler, çıtalar; ve ortak renkler.
import { PAL } from '../shared/stage';
import type { Cut } from './paper';
import { ell, gear, rect, spokes, strip, type Pt } from './shapes';
export const BR = PAL.brass, BRD = PAL.brassDark, KRAFT = 0xb08a5c, KRAFTD = 0x6d4c30;
export function cog(c: Cut, x: number, y: number, r: number, speed: number, teeth = 14, dz = 0, col: number = BR, ph = 0): void {
  const an: [number, number, number, number] = [1, x, y, ph], ab: [number] = [speed];
  c.add(gear(x, y, r, teeth), { c: BRD, c2: col, dz, t: .08, bev: .025, holes: spokes(x, y, r * .3, r * .66, r > .5 ? 5 : 4), an, ab }); c.add(ell(x, y, r * .2, r * .2, 12), { c: PAL.walnutDark, dz: dz + .08, t: .05, bev: .02, an, ab });
}
export function rail(c: Cut, y: number, dz = 0, x0 = -12, x1 = 12): void { c.add(rect(x0, y - .055, x1, y + .055), { c: BRD, c2: BR, dz, t: .05, bev: .02 }); for (let x = x0 + .6; x < x1; x += 1.2) c.add(ell(x, y, .035, .035, 6), { c: PAL.ink, dz: dz + .05, t: .02, mask: false }); }
export const rope = (c: Cut, x: number, y0: number, y1: number, dz = 0, w = .035, col: number = KRAFT, an?: [number, number, number, number], ab?: [number, number?, number?, number?]): Cut => c.add(rect(x - w / 2, y0, x + w / 2, y1), { c: col, dz, t: .02, mask: false, an, ab });
export const line = (c: Cut, p: Pt[], w: number | ((t: number) => number), col: number, dz = 0, o: Partial<Parameters<Cut['add']>[1]> = {}): Cut => c.add(strip(p, w), { c: col, dz, t: .05, bev: .015, ...o });
