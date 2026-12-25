// Renk ayarları: saat ve havaya göre harmanlanır, zamanla yumuşak geçer. (Bu proje için yazıldı.)
import * as THREE from 'three';
import { env, type FrameCtx } from '../shared/env';
import { clamp, smooth } from '../../core/math';
type V3 = [number, number, number];
export interface Grade { exposure: number; wb: V3; slope: V3; offset: number; power: number; sat: number; sh: V3; hi: V3; split: number; black: number; vig: number; bloom: number; thr: number; night: number; ao: number; grain: number; low: number /*alçak sis /m*/; dust: number /*yaygın pus /m*/; sun: number /*huzme çarpanı*/ }
const B: Grade = { exposure: 1.68, wb: [1.02, .995, .95], slope: [1.12, 1.12, 1.12], offset: -.012, power: 1.40, sat: 1.22, sh: [-.03, .0, .045], hi: [.05, .02, -.04], split: 1, black: .004, vig: .30, bloom: .45, thr: 1.9, night: 0, ao: 2.6, grain: .034, low: 0, dust: .0003, sun: .7 };
const G = (o: Partial<Grade>): Grade => ({ ...B, ...o });
export const LOOKS: Record<string, Grade> = {
  noon: G({}),
  golden: G({ exposure: 1.66, wb: [1.09, .985, .87], power: 1.46, sat: 1.24, sh: [-.04, .0, .06], hi: [.10, .035, -.09], vig: .30, bloom: .55, thr: 1.9, low: .0008, dust: .0007, sun: .6 }),
  dusk: G({ exposure: 1.45, wb: [.98, .97, 1.05], power: 1.24, sat: 1.05, sh: [-.045, -.01, .08], hi: [.08, .02, -.05], vig: .40, bloom: .75, thr: 1.0, night: .35, low: .010, dust: .0018, grain: .042 }),
  night: G({ exposure: 1.38, wb: [.96, .99, 1.05], power: 1.16, sat: 1.05, sh: [-.02, .0, .040], hi: [.09, .035, -.08], black: .004, vig: .44, bloom: .95, thr: .75, night: .8, ao: 2.0, grain: .052, low: .009, dust: .0018, sun: .8 }),
  overcast: G({ exposure: 1.52, wb: [.985, 1, 1.01], power: 1.36, sat: 1.0, sh: [-.02, .004, .03], hi: [.01, .012, -.008], vig: .32, low: .001, dust: .0004 }),
  rain: G({ exposure: 1.62, wb: [.95, 1, 1.05], power: 1.30, sat: .86, sh: [-.035, .006, .05], hi: [.0, .015, .0], vig: .38, bloom: .6, thr: 1.4, low: .006, dust: .0022, grain: .040 }),
  snow: G({ exposure: 1.5, wb: [.97, 1, 1.035], power: 1.30, sat: .92, sh: [-.03, .006, .04], hi: [.015, .008, .0], vig: .26, bloom: .4, thr: 2.2, low: .004, dust: .0030 }),
  fog: G({ exposure: 1.6, wb: [.99, 1, 1.0], power: 1.18, sat: .82, sh: [-.02, .004, .03], hi: [.01, .01, .0], vig: .30, bloom: .75, thr: 1.2, low: .044, dust: .0045 }),
};
const KEYS = Object.keys(B) as (keyof Grade)[];
function mixInto(a: Grade, b: Grade, t: number): void { if (t <= 0) return; for (const k of KEYS) { const x = a[k], y = b[k]; if (typeof x === 'number') (a as any)[k] = x + ((y as number) - x) * t; else for (let i = 0; i < 3; i++) (x as V3)[i] += ((y as V3)[i] - (x as V3)[i]) * t; } }
export class LookMixer {
  cur: Grade = structuredClone(B); private goal: Grade = structuredClone(B); private first = true;
  /** Hedefi hesapla ve yumuşak yaklaş (~2 sn). İlk karede doğrudan oturur. */
  update(ctx: FrameCtx): Grade {
    const w = ctx.sim.weather, h = ctx.sim.time.hour, n = clamp(env.uNight.value, 0, 1), g = this.goal, cl = clamp(w.cloud, 0, 1);
    mixInto(g, LOOKS.noon, 1); const gold = Math.max(smooth(14.6, 16.6, h) * (1 - smooth(19, 20, h)), smooth(5, 6.2, h) * (1 - smooth(8, 9.6, h))); mixInto(g, LOOKS.golden, gold * (1 - .85 * smooth(.45, .9, cl)));
    const day = 1 - n * .8; mixInto(g, LOOKS.overcast, smooth(.5, .95, cl) * day); mixInto(g, LOOKS.dusk, smooth(.12, .5, n)); mixInto(g, LOOKS.night, smooth(.5, .95, n));
    mixInto(g, LOOKS.snow, Math.max(smooth(.02, .3, w.snow), .7 * smooth(.2, .8, w.snowCover)) * day); mixInto(g, LOOKS.rain, smooth(.02, .5, w.rain) * day);
    const fg = smooth(.03, .7, w.fog); mixInto(g, LOOKS.fog, fg * day); g.low = Math.max(g.low, LOOKS.fog.low * fg); g.low += .007 * smooth(.3, 1, w.rain); g.low *= 1 - .55 * smooth(.45, 1, w.wind);   // rüzgâr sisi dağıtır
    if (ctx.sim.player.inBld > 0) g.exposure *= 1.5;
    mixInto(this.cur, g, this.first ? 1 : 1 - Math.exp(-ctx.dt / .9)); this.first = false; return this.cur;
  }
  snap(): void { this.first = true; }
}
export const setV = (u: THREE.IUniform, v: V3) => (u.value as THREE.Vector3).set(v[0], v[1], v[2]);
