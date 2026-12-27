// Renk ayarları: saat ve havaya göre harmanlanır, zamanla yumuşak geçer. (Bu proje için yazıldı.)
import * as THREE from 'three';
import { env, type FrameCtx } from '../shared/env';
import { clamp, smooth } from '../../core/math';
type V3 = [number, number, number];
export interface Grade { exposure: number; wb: V3; slope: V3; offset: number; power: number; sat: number; sh: V3; hi: V3; split: number; black: number; vig: number; bloom: number; thr: number; night: number; ao: number; grain: number; low: number /*alçak sis /m*/; dust: number /*yaygın pus /m*/; sun: number /*huzme çarpanı*/ }
// Tablo: düz, soluk, az kontrastlı gündüz (izometrik klasiklerin boyanmış karo duygusu); geceler gerçekten karanlık.
const B: Grade = { exposure: 2.12, wb: [1.01, 1, .97], slope: [1.06, 1.06, 1.06], offset: -.006, power: 1.26, sat: 1.16, sh: [-.012, .002, .012], hi: [.02, .012, -.018], split: 1, black: .0, vig: .10, bloom: .16, thr: 2.4, night: 0, ao: 1.5, grain: .012, low: 0, dust: 0, sun: .4 };
const G = (o: Partial<Grade>): Grade => ({ ...B, ...o });
export const LOOKS: Record<string, Grade> = {
  noon: G({}),
  golden: G({ exposure: 1.95, wb: [1.06, .99, .90], sat: 1.14, sh: [-.02, .0, .025], hi: [.05, .02, -.05], bloom: .22, thr: 2.2 }),
  dusk: G({ exposure: 1.62, wb: [.99, .98, 1.03], power: 1.24, sat: 1.0, sh: [-.02, -.004, .04], hi: [.04, .01, -.03], vig: .18, bloom: .45, thr: 1.2, night: .35, low: .003, dust: .0005, grain: .016 }),
  night: G({ exposure: 1.42, wb: [.97, .99, 1.04], power: 1.30, sat: .96, sh: [-.012, .0, .026], hi: [.05, .02, -.05], black: .004, vig: .24, bloom: .6, thr: .85, night: .8, ao: 1.3, grain: .02, low: .003, dust: .0005, sun: .5 }),
  overcast: G({ exposure: 2.2, wb: [.985, 1, 1.01], power: 1.24, sat: 1.0, sh: [-.01, .002, .014], hi: [.0, .006, .0] }),
  rain: G({ exposure: 2.25, wb: [.96, 1, 1.035], power: 1.24, sat: .86, sh: [-.018, .004, .026], hi: [.0, .01, .0], vig: .16, bloom: .25, thr: 1.8, low: .003, dust: .001, grain: .016 }),
  snow: G({ exposure: 2.05, wb: [.98, 1, 1.025], power: 1.24, sat: .92, sh: [-.015, .004, .02], hi: [.008, .005, .0], bloom: .2, thr: 2.6, low: .002, dust: .001 }),
  fog: G({ exposure: 2.1, wb: [.99, 1, 1.0], power: 1.16, sat: .82, sh: [-.01, .002, .015], hi: [.005, .006, .0], vig: .14, bloom: .4, thr: 1.6, low: .044, dust: .0045 }),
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
