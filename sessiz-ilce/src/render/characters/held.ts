// Eldeki eşya: src/render/weapons'tan model, yoksa basit yedek. Silah sınıfı veriden okunur. Ayrıca küçük el aksesuarları.
import * as THREE from 'three';
import type { ItemInst } from '../../core/types';
import { isGun, meleeOf } from '../../data/items';
import { PLATFORMS } from '../../data/weapons';
import { GeoBuilder } from '../shared/geo';
import { uberMaterial } from '../shared/worldfx';
import { Hp, type Held } from './posePlayer';

interface WMod { buildWeapon(it: ItemInst): THREE.Group; weaponKey(it: ItemInst): string; slotTransforms?(g: NonNullable<ItemInst['gun']>): Record<string, { pos: number[] }> }
let mod: WMod | null = null, asked: Promise<void> | null = null;
export function loadWeapons(): Promise<void> { return asked ??= (async () => { try { const g = import.meta.glob('../weapons/index.ts'), f = Object.values(g)[0]; if (f) mod = await f() as WMod; } catch (e) { console.info('silah modeli yok, yedek kullanılır', e); } })(); }
export interface HeldModel { group: THREE.Object3D; left: THREE.Vector3; muzzle: THREE.Vector3; length: number; mag: [number, number]; key: string }
export const heldKey = (it?: ItemInst): string => { if (!it) return ''; try { return mod ? mod.weaponKey(it) : 'y:' + it.id; } catch { return 'y:' + it.id; } };
export function buildHeld(it: ItemInst): HeldModel {
  const key = heldKey(it); if (mod) try { const g = mod.buildWeapon(it), u = g.userData as { left?: THREE.Vector3; muzzle?: THREE.Vector3; length?: number }; let mag: [number, number] = [0.09, -0.1]; if (it.gun && mod.slotTransforms) { const m = mod.slotTransforms(it.gun).mag; if (m) mag = [m.pos[0], m.pos[1]]; } return { group: g, left: u.left ?? new THREE.Vector3(0.25, 0, 0), muzzle: u.muzzle ?? new THREE.Vector3(0.5, 0.05, 0), length: u.length ?? 0.6, mag, key }; } catch (e) { console.info('eşya modeli kurulamadı', it.id, e); }
  const c = heldClass(it), L = c === 'rifle' ? 0.6 : c === 'pistol' ? 0.16 : c === 'one' ? 0.32 : c === 'tool' ? 0.14 : 0.75, b = new GeoBuilder().set({ c: 0x33322f, rough: 0.6 }).box(L, 0.05, 0.035, L / 2 - 0.05, c === 'rifle' || c === 'pistol' ? 0.05 : 0, 0), m = new THREE.Mesh(b.build(), propMat()), g = new THREE.Group(); m.castShadow = true; g.add(m); return { group: g, left: new THREE.Vector3(c === 'rifle' ? 0.3 : 0.25, 0, 0), muzzle: new THREE.Vector3(L, 0.05, 0), length: L, mag: [0.09, -0.1], key };
}
export function heldClass(it?: ItemInst): Held { if (!it) return 'none'; if (isGun(it)) { const k = PLATFORMS[it.gun.plat].kind; return k === 'pistol' || k === 'revolver' ? 'pistol' : 'rifle'; } const m = meleeOf(it); if (!m) return 'tool'; return m.type === 'spear' ? 'spear' : (m as { two?: boolean }).two ? 'two' : 'one'; }
export const isPump = (it?: ItemInst): boolean => isGun(it) && PLATFORMS[it.gun.plat].action === 'pump';
/** Fişek fişek mi dolar (şarjörsüz) */
export const isSingle = (it?: ItemInst): boolean => isGun(it) && !it.gun.parts.mag;

let pm: THREE.Material | undefined; const propMat = () => pm ??= uberMaterial({ objectNoise: true, grime: 0.3 });
/** Aksesuarlar: köken avuç ortası, +Y yukarı, +X öne */
export function buildProps(): Record<number, THREE.Mesh> {
  const B = () => new GeoBuilder(), cy = (b: GeoBuilder, r: number, h: number, y: number, c: number, o: object = {}) => b.set({ c, rough: 0.5, metal: 0, ...o }).cyl(r, r, h, 12, 0, y, 0), r: Record<number, THREE.Mesh> = {}; const add = (k: Hp, b: GeoBuilder) => { const m = new THREE.Mesh(b.build(), propMat()); m.castShadow = true; m.visible = false; m.frustumCulled = false; r[k] = m; };
  add(Hp.mag, B().set({ c: 0x24262a, rough: 0.55, metal: 0.3 }).box(0.062, 0.15, 0.024, 0.01, 0.045, 0)); add(Hp.shell, cy(cy(B(), 0.0095, 0.05, 0.02, 0x8c2a20), 0.0098, 0.014, -0.012, 0xb08a3c, { metal: 0.8, rough: 0.35 }));
  add(Hp.can, cy(cy(B(), 0.037, 0.1, 0.02, 0xa8a49a, { metal: 0.7, rough: 0.4 }), 0.0375, 0.07, 0.02, 0x9a4a2a, { rough: 0.7 })); add(Hp.bottle, cy(cy(cy(B(), 0.032, 0.15, 0.02, 0x8fb4c4, { rough: 0.2 }), 0.013, 0.04, 0.112, 0x9cc0ce, { rough: 0.2 }), 0.015, 0.016, 0.138, 0x2f5a8c)); add(Hp.roll, cy(B(), 0.028, 0.06, 0, 0xd6cebb, { rough: 0.95 }));
  add(Hp.book, B().set({ c: 0x6e2f28, rough: 0.8 }).box(0.015, 0.2, 0.15, 0, 0.02, 0.078).box(0.015, 0.2, 0.15, 0, 0.02, -0.078).set({ c: 0xd8d0bb, rough: 0.95 }).box(0.014, 0.185, 0.14, -0.012, 0.02, 0.074).box(0.014, 0.185, 0.14, -0.012, 0.02, -0.074)); add(Hp.hammer, B().set({ c: 0x8a6a44, rough: 0.8 }).box(0.3, 0.026, 0.02, 0.1, 0, 0).set({ c: 0x55575a, rough: 0.4, metal: 0.8 }).box(0.034, 0.12, 0.032, 0.25, 0, 0)); return r;
}
