// Bileşimden görünüş: renk (Kubelka–Munk benzeri soğurma/saçılma ortalaması), kıvam, hacim.
import * as THREE from 'three';
import { ING, type Ingredient } from '../../data/ingredients';
import { clamp, smooth } from '../../core/rng';
import type { VesselContents } from '../contracts';
export type Shape = 'cube' | 'chunk' | 'chip' | 'nut' | 'flake' | 'yolk' | 'berry' | 'slice' | 'crumb' | 'speck' | 'stick';
/** rho: gevşek yoğunluk g/ml; km: karışım rengi; s: boyama gücü; foam: hava 1 iken hacim katı; body: döküldüğünde kendi dikliği (0 su, 1 toz); fat: soğukken karışımı tutan katılık */
interface Look { rho: number; km?: string; s: number; foam: number; body: number; fat: number; piece?: { shape: Shape; g: number; size: number; max: number; keep?: boolean } }
const L = (rho: number, s: number, body: number, x: Partial<Look> = {}): Look => ({ rho, s, body, foam: 1.08, fat: 0, ...x });
const T: Record<string, Look> = {
  flour: L(0.55, 0.8, 1), 'flour-bread': L(0.57, 0.8, 1), 'flour-cake': L(0.5, 0.8, 1), 'almond-flour': L(0.48, 0.8, 1), semolina: L(0.7, 0.7, 1), cornstarch: L(0.55, 0.35, 1), cocoa: L(0.45, 1, 1),
  sugar: L(0.85, 0.12, 0.92), 'sugar-powder': L(0.55, 0.3, 1), 'sugar-brown': L(0.8, 0.45, 1, { km: '#b98a52' }), honey: L(1.4, 0.6, 0.45),
  egg: L(1.03, 0.6, 0, { km: '#f7c65f', foam: 3.4, piece: { shape: 'yolk', g: 50, size: 0.0175, max: 10 } }), 'egg-white': L(1.03, 0.14, 0, { km: '#f3ecd2', foam: 5 }), 'egg-yolk': L(1.03, 0.9, 0.1, { km: '#f3b440', foam: 2.6, piece: { shape: 'yolk', g: 18, size: 0.0168, max: 12 } }),
  butter: L(0.95, 1, 0.8, { km: '#f8e09a', foam: 1.45, fat: 0.85, piece: { shape: 'cube', g: 8, size: 0.0205, max: 40 } }), oil: L(0.92, 0.4, 0, { km: '#f3e08a' }), milk: L(1.03, 0.9, 0), cream: L(1, 1, 0.05, { foam: 2.1 }),
  'cream-cheese': L(1.02, 1, 0.92, { foam: 1.2, fat: 0.62 }), mascarpone: L(1, 1, 0.9, { foam: 1.3, fat: 0.6 }), yogurt: L(1.04, 1, 0.75, { fat: 0.4 }), feta: L(0.8, 0.7, 1, { piece: { shape: 'crumb', g: 5, size: 0.013, max: 40, keep: true } }),
  vanilla: L(1, 0.12, 0, { km: '#8a5a2c' }), cinnamon: L(0.5, 0.8, 1), coffee: L(1, 0.6, 0), 'lemon-juice': L(1, 0.2, 0), water: L(1, 0.02, 0), 'food-color': L(1, 9, 0), jam: L(1.3, 0.8, 0.6), 'baking-powder': L(0.8, 0.2, 1), 'baking-soda': L(0.9, 0.1, 1), salt: L(1.1, 0.05, 1), yeast: L(0.7, 0.5, 1), coconut: L(0.35, 0.6, 1), sesame: L(0.6, 0.2, 1),
  'lemon-zest': L(0.5, 0.15, 0.6, { piece: { shape: 'speck', g: 0.12, size: 0.0045, max: 48, keep: true } }),
  'choc-dark': L(1.2, 1, 0.3, { piece: { shape: 'chunk', g: 6, size: 0.019, max: 36 } }), 'choc-milk': L(1.2, 1, 0.3, { piece: { shape: 'chunk', g: 6, size: 0.019, max: 36 } }), 'choc-white': L(1.2, 1, 0.3, { piece: { shape: 'chunk', g: 6, size: 0.019, max: 36 } }),
  'choc-chips': L(1.1, 0.02, 0.3, { piece: { shape: 'chip', g: 0.9, size: 0.0092, max: 64, keep: true } }),
  walnut: L(0.6, 0.03, 1, { piece: { shape: 'nut', g: 2, size: 0.0135, max: 44, keep: true } }), hazelnut: L(0.7, 0.03, 1, { piece: { shape: 'nut', g: 1.4, size: 0.0105, max: 48, keep: true } }), pistachio: L(0.65, 0.03, 1, { piece: { shape: 'nut', g: 0.9, size: 0.0085, max: 56, keep: true } }), almond: L(0.45, 0.03, 1, { piece: { shape: 'flake', g: 0.4, size: 0.011, max: 56, keep: true } }),
  strawberry: L(0.9, 0.9, 0.3, { km: '#c4243a', piece: { shape: 'berry', g: 18, size: 0.0155, max: 22 } }), raspberry: L(0.8, 0.9, 0.3, { km: '#b81f45', piece: { shape: 'berry', g: 4, size: 0.0105, max: 36 } }), blueberry: L(0.9, 0.8, 0.3, { km: '#4a2a5c', piece: { shape: 'berry', g: 2, size: 0.0068, max: 48 } }),
  banana: L(0.95, 0.8, 0.7, { km: '#efdcaa', piece: { shape: 'slice', g: 11, size: 0.0155, max: 34 } }), ladyfinger: L(0.4, 0.4, 0.8, { piece: { shape: 'stick', g: 8, size: 0.011, max: 14 } }),
};
const FALL = L(0.9, 0.5, 0.6);
export const lookOf = (id: string): Look => T[id] ?? (ING[id]?.pour === 'powder' ? L(0.7, 0.5, 1) : ING[id]?.pour === 'liquid' ? L(1, 0.5, 0) : FALL);
const cache = new Map<string, THREE.Color>();
export const colorOf = (id: string, mixed = false) => { const k = id + (mixed ? '*' : ''); let c = cache.get(k); if (!c) { c = new THREE.Color((mixed && lookOf(id).km) || ING[id]?.color || '#eee3c8'); cache.set(k, c); } return c; };
const ks = (r: number) => { const x = clamp(r, 0.004, 0.97); return ((1 - x) * (1 - x)) / (2 * x); }, inv = (k: number) => 1 + k - Math.sqrt(k * k + 2 * k);
export interface Entry { id: string; g: number; /** karışıma katılan pay 0..1 */ inc: number; /** katı parça kalan pay */ solid: number; look: Look; ing?: Ingredient }
export interface Style { color: THREE.Color; dry: THREE.Color; grain: number; stiff: number; /** hamur kıvamı 0..1 */ dough: number; gloss: number; clear: number; foam: number; volume: number; /** çözünmüş hacim, katı parçalar hariç (m³) */ fluid: number; total: number; choc: number; fat: number }
export const newStyle = (): Style => ({ color: new THREE.Color(1, 1, 1), dry: new THREE.Color(1, 1, 1), grain: 0, stiff: 0, dough: 0, gloss: 0.4, clear: 0, foam: 0, volume: 0, fluid: 0, total: 0, choc: 0, fat: 0 });
const AMBER = new THREE.Color('#b8661a'), DARK = new THREE.Color('#4a1a06');
export function compose(E: Entry[], c: VesselContents, o: Style): Style {
  let W = 0, F = 0, S = 0, D = 0, tot = 0, wet = 0, fatS = 0, foam = 0, vol = 0, fluid = 0, sw = 0, k0 = 0, k1 = 0, k2 = 0, dr = 0, dg = 0, db = 0, dw = 0, sug = 0, clear = 0, choc = 0, eggy = 0, starch = 0;
  const melt = smooth(0.08, 0.6, c.heat);
  for (const e of E) {
    const g = e.g, m = e.ing?.comp, l = e.look, sol = l.piece ? e.solid : 0, liq = g * (1 - sol); tot += g; if (!m) continue;
    const powder = l.body > 0.9 && !l.piece && !l.fat; W += (liq * m.water) / 100; F += (liq * m.fat) / 100; S += (liq * m.sugar) / 100; if (m.gluten || e.id === 'cocoa' || e.id === 'cornstarch' || e.id === 'almond-flour') D += liq * (m.gluten ? 0.85 : 0.6);
    if (!powder) { wet += liq; fatS += liq * l.fat; } foam += liq * (l.foam - 1); if (m.egg) eggy += g; starch += (g * m.starch) / 100;
    const rho = powder ? l.rho + (1.25 - l.rho) * e.inc : l.rho; vol += g / rho; fluid += liq / rho + ((g * sol) / l.rho) * 0.3;
    // renk: K/S ağırlıklı ortalama — kakao az miktarda bile koyultur, su ve yumurta akı renk vermez
    const w = liq * l.s * (0.02 + e.inc), q = colorOf(e.id, true); sw += w; k0 += w * ks(q.r); k1 += w * ks(q.g); k2 += w * ks(q.b);
    if (powder) { const d = liq * (1.02 - e.inc), p = colorOf(e.id); dr += p.r * d; dg += p.g * d; db += p.b * d; dw += d; if (e.id === 'sugar' || e.id === 'sugar-brown' || e.id === 'semolina') sug += d; }
    if (e.id === 'water' || e.id === 'sugar' || e.id === 'lemon-juice') clear += liq; if (e.id === 'egg-white') clear += liq * 0.55; if (e.id === 'honey') clear += liq * 0.5; if (e.id.startsWith('choc')) choc += liq;
  }
  o.total = tot; o.choc = tot ? choc / tot : 0; o.fat = wet ? F / (W + F + 1e-6) : 0; const fz = tot ? foam / tot : 0; o.foam = fz;
  const ratio = D / (W + 0.35 * S + 0.4 * F + 1e-6); o.dough = D > 1 ? smooth(0.58, 1.0, ratio) : 0;
  const mel = 1 - melt, airy = clamp(c.air) * smooth(0.12, 0.9, fz), thick = (c.goal === 'thicken' || c.goal === 'panade' || starch > tot * 0.02 || eggy > tot * 0.15) && c.goal !== 'melt' ? smooth(0.45, 1, c.heat) : 0;
  o.stiff = tot ? clamp(Math.max(smooth(0.3, 1.0, ratio) * (D > 1 ? 1 : 0), (wet ? fatS / wet : 0) * mel, airy * 1.02, thick * 0.72, c.goal === 'panade' ? c.heat * 0.95 : 0)) : 0;
  o.clear = tot ? clamp((clear / tot - 0.55) * 2.2) * (1 - airy) * (1 - thick) : 0;
  o.gloss = clamp(0.62 - o.stiff * 0.28 + o.choc * 0.5 + o.clear * 0.4 + (eggy && !D ? 0.12 : 0) - o.dough * 0.25);
  if (sw > 0) { const white = 1 + (9 * airy + c.air * 1.2) * (1 - 0.85 * smooth(0.6, 1.1, c.over)), deep = 1 + thick * 0.35 * (eggy > 0 ? 1 : 0); o.color.setRGB(inv(((k0 / sw) * deep) / white), inv(((k1 / sw) * deep * 1.4) / white), inv(((k2 / sw) * deep) / white)); } else o.color.setRGB(0.9, 0.88, 0.8);
  if (c.goal === 'caramel') { const s = E.reduce((a, e) => a + (e.id === 'sugar' ? e.g : 0), 0) / (tot || 1), t = smooth(0.35, 0.85, c.heat) * smooth(0.25, 0.6, s); o.color.lerp(AMBER, t).lerp(DARK, smooth(0.95, 1.3, c.heat) * t); o.clear *= 1 - t * 0.6; o.gloss = Math.max(o.gloss, t * 0.95); }
  if (dw > 0) { o.dry.setRGB(dr / dw, dg / dw, db / dw); o.grain = sug / dw; } else { o.dry.copy(o.color); o.grain = 0; }
  const puff = 1 + clamp(c.air, 0, 1.1) * Math.max(0, fz) * (1 - 0.25 * smooth(0.8, 1.3, c.over)); o.volume = vol * puff * 1e-6; o.fluid = fluid * puff * 1e-6; return o;
}
