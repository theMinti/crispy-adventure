// Pişirme modeli: iki kademeli ısı iletimi (kabuk altı → çekirdek, su buharlaşması çekirdeği ~100 °C'de tutar),
// Arrhenius benzeri Maillard hızı (≈20 °C'de iki kat), katılaşma ve sönme. Sabitler, reçetenin gerçek süre/ısısında
// hedef iç sıcaklığa ve renge varacak biçimde her reçete için sayısal olarak ayarlanır.
import type { BakeState, FormId, Recipe } from '../core/types';
import { clamp, smooth } from '../core/rng';
export interface BakeSpec { tempC: number; min: number; core: number; tol: number; brown: number; /** kapak açılınca söner mi 0..1 */ fragile: number; spread: number; crack: number }
const F = (core: number, tol: number, brown: number, fragile = 0.2, spread = 1, crack = 0): Omit<BakeSpec, 'tempC' | 'min'> => ({ core, tol, brown, fragile, spread, crack });
export const FORM_BAKE: Record<FormId, Omit<BakeSpec, 'tempC' | 'min'>> = {
  cookie: F(86, 7, 0.45, 0, 1, 0.5), cupcake: F(97, 5, 0.4, 0.4, 1, 0.1), cheesecake: F(66, 6, 0.78, 0.1, 1, 0.05), brownie: F(88, 6, 0.45, 0.1, 1, 0.6), loaf: F(96, 5, 0.58, 0.4, 1, 0.85), tart: F(98, 6, 0.48, 0), 'round-cake': F(97, 5, 0.42, 0.8, 1, 0.05), revani: F(97, 5, 0.52, 0.5),
  lava: F(56, 7, 0.4, 0.1, 1, 0.1), tiramisu: F(20, 99, 0, 0), macaron: F(94, 5, 0.1, 0.4), croissant: F(96, 5, 0.6, 0.3), eclair: F(97, 5, 0.55, 1, 1, 0.3), 'cinnamon-roll': F(91, 6, 0.5, 0.2), pogaca: F(94, 6, 0.55, 0.2), meringue: F(88, 9, 0.07, 0.3, 1, 0.25),
};
export const bakeSpec = (r: Recipe): BakeSpec | null => { const s = r.steps.find(x => x.k === 'bake'); return s && s.k === 'bake' ? { ...FORM_BAKE[r.form], tempC: s.tempC, min: s.min } : null; };
export const freshBake = (chillC = 21): BakeState => ({ min: 0, coreC: chillC, crustC: chillC, brown: 0, rise: 0.6, spread: 0, crack: 0, sink: 0, moisture: 1, set: 0, doorLoss: 0 });
interface Cal { tau: number; kb: number; tc: number }
interface Node { mid: number; core: number; crust: number }
const heat = (n: Node, T: number, c: Cal, dt: number) => { n.mid += ((T - n.mid) / c.tau) * dt; n.core += ((Math.min(n.mid, 103) - n.core) / c.tau) * dt; n.crust += ((T * 0.95 - n.crust) / c.tc) * dt; };
const maillard = (crust: number) => Math.exp((crust - 160) / 26);
const run = (tau: number, tc: number, T: number, min: number) => { const n: Node = { mid: 21, core: 21, crust: 21 }, c = { tau, tc, kb: 1 }; let b = 0; for (let t = 0; t < min; t += 0.1) { heat(n, T, c, 0.1); b += maillard(n.crust) * 0.1; } return { core: n.core, b }; };
const cache = new Map<string, Cal>();
export function calibrate(s: BakeSpec): Cal { const k = [s.tempC, s.min, s.core, s.brown].join(); let c = cache.get(k); if (c) return c; const tc = 1.5 + s.min * 0.16; let lo = 0.05, hi = 400; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (run(m, tc, s.tempC, s.min).core > s.core) lo = m; else hi = m; } const tau = (lo + hi) / 2; c = { tau, tc, kb: s.brown / run(tau, tc, s.tempC, s.min).b }; cache.set(k, c); return c; }
const mids = new WeakMap<BakeState, number>();
/** dt dakika. T: ürünün gördüğü fırın ısısı. lift: karışımın kabarma gücü (1 ideal). mass: parça/ideal parça kütlesi. chill: 0 ılık hamur, 1 soğuk */
export function bakeStep(b: BakeState, s: BakeSpec, dt: number, T: number, o: { lift: number; mass: number; chill: number; doorOpen: boolean; sugar: number }): void {
  const c0 = calibrate(s), m = Math.pow(clamp(o.mass, 0.3, 3), 0.67), c: Cal = { tau: c0.tau * m, tc: c0.tc, kb: c0.kb }; const n: Node = { mid: mids.get(b) ?? b.coreC, core: b.coreC, crust: b.crustC };
  const N = Math.max(1, Math.ceil(dt / 0.25)), h = dt / N;
  for (let i = 0; i < N; i++) { heat(n, T, c, h); b.brown = Math.min(1.25, b.brown + maillard(n.crust) * c.kb * o.sugar * h); b.moisture = clamp(b.moisture - (Math.max(0, n.crust - 70) / Math.max(20, s.tempC - 70)) * (0.42 / s.min) * h); }
  mids.set(b, n.mid); b.coreC = n.core; b.crustC = n.crust; b.min += dt; b.set = Math.max(b.set, smooth(s.core * 0.72, s.core * 0.97, b.coreC));
  const grown = o.lift * smooth(28, Math.min(80, s.core * 0.85), b.coreC); b.rise = Math.max(0.6, 0.6 + 0.4 * grown); if (o.doorOpen && b.set < 0.8) { b.doorLoss += dt; b.sink = Math.min(1, b.sink + s.fragile * dt * 0.35 * (1 - b.set)); }
  b.spread = Math.min(1.35, (s.spread + (0.75 - o.chill) * 0.4 * (s.fragile === 0 ? 1 : 0.2) + (s.tempC - T) * 0.004) * smooth(30, 70, b.coreC)); b.crack = clamp(s.crack * smooth(50, 90, (b.coreC / s.core) * 92) + Math.max(0, T - s.tempC - 15) * 0.012 * smooth(40, 80, b.coreC));
}
/** Fırından çıkınca: tutmamış iç çöker */
export const settle = (b: BakeState) => { b.sink = clamp(b.sink + (1 - b.set) * 0.75); };
export function judge(b: BakeState, s: BakeSpec): { value: number; ready: number; say: { tr: string; en: string } } {
  const d = (b.coreC - s.core) / s.tol, br = b.brown - s.brown, under = Math.exp(-Math.pow(Math.min(0, d), 2) * 0.55), over = s.core > 92 ? 1 : Math.exp(-Math.pow(Math.max(0, d), 2) * 0.4), col = Math.exp(-Math.pow(br / (br > 0 ? Math.min(0.24, 0.06 + s.brown * 0.5) : 0.28), 2)), dry = clamp(1 - Math.max(0, 0.42 - b.moisture) * 2.2), value = clamp(under * over * (0.35 + 0.65 * col) * dry * (1 - b.sink * 0.6));
  const ready = clamp((b.coreC - 21) / (s.core - 21), 0, 1.2); const P = (tr: string, en: string) => ({ tr, en });
  const say = b.brown > s.brown + 0.38 ? P('Yanıyor! Hemen çıkar.', 'It is burning. Out, now.') : d < -3 ? P('Kürdan ıslak hamurla çıktı. Daha çok var.', 'The skewer is coated in wet batter. A long way to go.') : d < -1 ? P('Kürdanda yapışkan kırıntı var. Birkaç dakika daha.', 'Sticky crumbs on the skewer. A few more minutes.') : s.core < 70 && d < 1 ? P('Kenar tuttu, ortası titriyor. Tam kıvamında.', 'Set at the edge, wobbling in the middle. Exactly right.') : s.core < 90 && d > 1.2 ? P('Ortası da sertleşti, biraz geç kaldın.', 'The centre has firmed up too, a little late.') : br > 0.2 ? P('İçi pişmiş, dışı koyulaşıyor. Çıkar.', 'Cooked through and darkening. Take it out.') : br < -0.2 ? P('İçi pişti ama rengi soluk. Biraz daha renk alsın.', 'Cooked inside but pale. Let it colour a little.') : P('Kürdan temiz. Çıkarabilirsin.', 'The skewer is clean. Take it out.');
  return { value, ready, say };
}
