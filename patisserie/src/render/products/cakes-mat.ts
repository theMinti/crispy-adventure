// Kek gövdelerinin malzeme eşlemesi: çiğ hamur → pişmiş kabuk, iç (crumb), dolgu.
import * as THREE from 'three'; import { food } from '../food';
import type { FoodKind, FoodMaterial, FoodParams, ProductLook } from '../contracts'; import type { MorphGeo, P } from './cakes-geo';
/** Pişerken malzemesi değişebilen yüzey */
export interface Skin { baked: THREE.Material; raw?: THREE.Material; bake?(brown: number, cooked: number): void }
export interface Part { skin: Skin; make(p: P): THREE.BufferGeometry; cast?: boolean; receive?: boolean; order?: number }
export interface Form { parts: Part[]; /** (yerel x,z) üst yüzey */ height(p: P, x: number, z: number): number; shape: 'round' | 'rect' | 'dome'; r(p: P): number; w?: number; d?: number; top(p: P): number; bevel: number; coatable: boolean; gap?: [number, number] }
export type Live = { mesh: THREE.Mesh; morph: MorphGeo; skin: Skin };
export const KIND: Record<string, FoodKind> = { sponge: 'sponge', loafcake: 'sponge', brownie: 'brownie', semolina: 'semolina', cheesecake: 'cheesecake', shortcrust: 'shortcrust', cookie: 'cookie', enriched: 'dough', choux: 'choux', meringue: 'meringue', macaron: 'macaron', 'cream-dessert': 'sponge', laminated: 'laminated' };
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c), lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
export const mixc = (a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number) => C(a).lerp(C(b), t);
/** Koyu (çikolatalı) hamur beyaza çekilmez */
export const rawColor = (c: string) => mixc(c, '#fff0c4', lum(C(c)) < 0.12 ? 0.05 : 0.5);
export const crumbColor = (c: string) => mixc(c, '#fff0c0', lum(C(c)) < 0.12 ? 0.03 : 0.5);
export function crust(l: ProductLook, kind: FoodKind, o: FoodParams = {}, raw: FoodParams | null = {}, rawKind: FoodKind = 'batter'): Skin {
  const baked = food(kind, { color: l.color, vertexColors: true, seed: l.seed, ...o }); return { baked, raw: raw && l.stage === 'raw' ? food(rawKind, { color: rawColor(l.color), gloss: 0.7, vertexColors: true, seed: l.seed, ...raw }) : undefined, bake(b) { baked.food.set({ bake: b }); } };
}
export const plain = (kind: FoodKind, o: FoodParams, follow = 0): Skin => { const baked = food(kind, { vertexColors: true, ...o }); return { baked, bake: follow ? b => baked.food.set({ bake: b * follow }) : undefined }; };
export const crumb = (l: ProductLook, o: FoodParams = {}): Skin => { const dark = lum(C(l.color)) < 0.12; return plain(dark && l.base === 'brownie' ? 'brownie' : 'crumb', { color: crumbColor(l.color), seed: l.seed, bake: 0, ...o }); };
const FILL: Record<string, FoodKind> = { cream: 'cream', custard: 'custard', curd: 'curd', jam: 'jam', chocolate: 'chocolate', ganache: 'ganache', cheese: 'cheese', cinnamon: 'jam' };
export const filling = (l: ProductLook, def: FoodKind, col: string, o: FoodParams = {}): Skin => plain((l.filling && FILL[l.filling.kind]) ?? def, { color: l.filling?.color ?? col, seed: l.seed, ...o });
// Bardak camı: transmission yerine düşük opaklık; parlama ve Fresnel alfayı yükselterek yansımayı korur.
let G: THREE.MeshPhysicalMaterial | null = null;
export function glass(): THREE.MeshPhysicalMaterial {
  if (G) return G; G = new THREE.MeshPhysicalMaterial({ color: 0xf4fbfa, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.02 });
  G.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
    { float gf = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); float gl = dot(totalSpecular, vec3(.34)); gl_FragColor.a = clamp(opacity + gf * .4 + gl * .6, 0., .92); }`); }; G.customProgramCacheKey = () => 'cakes-cup-glass'; return G;
}
