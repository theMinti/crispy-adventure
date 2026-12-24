// Hamur işi ve kurabiye gövdeleri. Formlar: cookie macaron croissant eclair cinnamon-roll pogaca meringue
// Kesit kuralı: cut:true → düzlem z=0, yalnız z<0 yarısı kalır, kesit yüzü +z'ye bakar.
import * as THREE from 'three';
import { food } from '../food';
import { mesh } from '../shared/geo';
import { clamp } from '../../core/rng';
import type { BakeState, FormId } from '../../core/types';
import type { BaseModel, DecorSurface, FoodKind, FoodMaterial, FoodParams, ProductLook } from '../contracts';
import { buildTemplate, HeightMap, Live, type PartTpl } from './pastry-geo';
import { cinnamonRoll, cookie, croissant, ECL, eclair, MAC, macaron, MER, meringue, pogaca, type FormTpl } from './pastry-forms';
export { createDoughBall, createDoughSheet } from './pastry-dough';

type Mat = [kind: FoodKind, p: FoodParams, /** pişince renklenir */ bakes?: boolean];
interface FormSpec { tpl(seed: number, cut: boolean): FormTpl; mats(l: ProductLook, fill: string): Record<string, Mat>; surface: Omit<DecorSurface, 'heightAt' | 'top'>; /** çiğken gizli parçalar */ bakedOnly?: string[] }
const FILL: Record<string, FoodKind> = { cream: 'cream', custard: 'custard', curd: 'curd', jam: 'jam', chocolate: 'chocolate', ganache: 'ganache', cheese: 'cheese', cinnamon: 'caramel' };
const pale = (c: string, k: number, to = '#fff1cf') => new THREE.Color(c).lerp(new THREE.Color(to), k);
const SPEC: Partial<Record<FormId, FormSpec>> = {
  cookie: { tpl: cookie, surface: { shape: 'dome', r: 0.04, bevel: 0.006, coatable: false }, mats: l => ({ body: ['cookie', { color: l.color }, true], chips: ['chocolate', { color: '#2e140b', gloss: 0.3 }], crumb: ['crumb', { color: pale(l.color, 0.35) }] }) },
  macaron: { tpl: macaron, surface: { shape: 'dome', r: MAC.r * 0.9, bevel: 0.005, coatable: false }, bakedOnly: ['bottom', 'fill'], mats: (l, f) => ({ body: ['macaron', { color: l.color }, true], bottom: ['macaron', { color: l.color }, true], fill: [FILL[l.filling?.kind ?? 'ganache'], { color: f, gloss: 0.45 }], crumb: ['crumb', { color: pale(l.color, 0.12), color2: l.color }] }) },
  croissant: { tpl: croissant, surface: { shape: 'rect', r: 0.045, w: 0.1, d: 0.045, bevel: 0.015, coatable: false }, mats: l => ({ body: ['laminated', { color: l.color, gloss: 0.45 }, true], crumb: ['crumb', { color: pale(l.color, 0.72) }] }) },
  eclair: { tpl: eclair, surface: { shape: 'rect', r: ECL.L, w: ECL.L * 2, d: ECL.w * 1.85, bevel: ECL.w * 0.92, coatable: false }, bakedOnly: ['fill'], mats: (l, f) => ({ body: ['choux', { color: l.color }, true], fill: [FILL[l.filling?.kind ?? 'custard'], { color: f, gloss: 0.6 }], crumb: ['crumb', { color: pale(l.color, 0.5) }] }) },
  'cinnamon-roll': { tpl: cinnamonRoll, surface: { shape: 'dome', r: 0.04, bevel: 0.006, coatable: false }, mats: (l, f) => ({ body: ['crust', { color: l.color, gloss: 0.3 }, true], cinnamon: ['caramel', { color: pale(f, 0.35, '#2a0f04'), color2: pale(f, 0.2, '#2a0f04'), gloss: 0.6 }], crumb: ['crumb', { color: pale(l.color, 0.65) }] }) },
  pogaca: { tpl: pogaca, surface: { shape: 'dome', r: 0.034, bevel: 0.012, coatable: false }, mats: (l, f) => ({ body: ['crust', { color: l.color, gloss: 0.8 }, true], fill: [FILL[l.filling?.kind ?? 'cheese'], { color: f }], crumb: ['crumb', { color: pale(l.color, 0.68) }] }) },
  meringue: { tpl: meringue, surface: { shape: 'round', r: MER.well, bevel: 0.002, coatable: false }, mats: l => ({ body: ['meringue', { color: l.color }, true], crumb: ['crumb', { color: pale(l.color, 0.5, '#ffffff'), color2: '#e9ddc8' }] }) },
};
const cache = new Map<string, PartTpl[]>(), VARIANTS = 5;
function template(form: FormId, seed: number, cut: boolean): PartTpl[] {
  const v = ((seed | 0) % VARIANTS + VARIANTS) % VARIANTS, key = `${form}|${v}|${+cut}`; let t = cache.get(key);
  if (!t) { const f = SPEC[form]!.tpl(v * 17 + 3, cut); cache.set(key, (t = buildTemplate(f.bodies, f.caps, cut))); } return t;
}
/** Yükleme ekranında çağır: biçim şablonlarını önceden kurar (oyunda takılma olmasın). Her çağrı bir form. */
export const warmPastry = (form: FormId, cut = false) => { if (SPEC[form]) for (let s = 0; s < VARIANTS; s++) template(form, s, cut); };
export function createPastry(l: ProductLook): BaseModel {
  const form: FormId = SPEC[l.form] ? l.form : 'cookie', spec = SPEC[form]!, group = new THREE.Group(), fill = l.filling?.color ?? '#f8e08a', defs = spec.mats(l, fill);
  const parts = template(form, l.seed, !!l.cut).map(t => { const [kind, p, bakes] = defs[t.name] ?? ['cookie', {}], params: FoodParams = { seed: l.seed, vertexColors: true, ...p }, m = food(kind, params), live = new Live(t), o = mesh(live.geo, m); if (form === 'pogaca' && t.name === 'body') { m.clearcoat = 0.5; m.clearcoatRoughness = 0.18; } /* yumurta cilası */ o.name = `${form}:${t.name}`; group.add(o); return { t, live, m: m as FoodMaterial, o, bakes: !!bakes, params }; });
  const tops = parts.filter(q => q.t.top).map(q => q.live), hm = new HeightMap(tops); let lastBake = -1, lastCrack = -1;
  const surface: DecorSurface = { ...spec.surface, top: 0.02, heightAt: (x, z) => hm.at(x, z) };
  const setBake = (b: Partial<BakeState>, stage: 'raw' | 'baked') => {
    const raw = stage === 'raw', brown = clamp(b.brown ?? (raw ? 0 : form === 'meringue' || form === 'macaron' ? 0.12 : 0.48)), spread = clamp(b.spread ?? (raw ? 0 : 1), 0, 1.35), rise = clamp(b.rise ?? (raw ? 0 : 1), 0, 1.25), crack = clamp(b.crack ?? (raw ? 0 : form === 'cookie' ? 0.55 : 0)), sink = clamp(b.sink ?? 0); let ch = false;
    for (const q of parts) { ch = q.live.pose({ rise, spread, crack, sink }, brown * 2) || ch; q.o.visible = !(raw && spec.bakedOnly?.includes(q.t.name)); }
    const pale = form === 'macaron' || form === 'meringue', mb = pale ? (brown < 0.3 ? 0.42 + brown * 0.27 : 0.5 + (brown - 0.3) * 0.714) : brown; // soluk ürünler: doğru pişmişte bile kızarmaz
    if (ch) { hm.dirty = true; let y = 0.001; const P = tops[0].geo.attributes.position.array; if (spec.surface.shape === 'round') y = 0.0125 * (raw ? 0.95 : 1); else for (let i = 1; i < P.length; i += 3) if (P[i] > y) y = P[i]; surface.top = y; }
    if (Math.abs(brown - lastBake) > 0.004 || Math.abs(crack - lastCrack) > 0.02) { lastBake = brown; lastCrack = crack; for (const q of parts) if (q.bakes) q.m.food.set(crack > 0.35 && form !== 'macaron' ? { bake: mb, crack } : { bake: mb }); else if (q.t.name === 'cinnamon' || q.t.name === 'chips') q.m.color.set(defs[q.t.name][1].color!).multiplyScalar(1 - 0.75 * clamp((brown - 0.6) * 2.5)); else if (q.t.name === 'crumb') q.m.food.set({ bake: brown * 0.25 }); }
  };
  setBake(l.bake ?? {}, l.stage);
  return { group, surface, setBake, dispose() { for (const q of parts) { q.live.geo.dispose(); q.m.dispose(); } } };
}
