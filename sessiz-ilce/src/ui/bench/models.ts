// Silah modellerine tek kapı. Modeller render/weapons'tan gelir; modül yüklenemezse kutu yer tutucu çizilir.
import * as THREE from 'three';
import type { GunState } from '../../core/types';
import { PARTS, slotKeys } from '../../data/weapons';
export type V3 = [number, number, number]; export interface SlotAt { pos: V3; dir: V3 }
export interface WeaponApi { assembleWeapon(g: GunState, o?: { explode?: number; detail?: boolean }): THREE.Group; setExplode(g: THREE.Group, k: number): void; slotTransforms(g: GunState): Record<string, SlotAt>; studioEnv?(r: THREE.WebGLRenderer): THREE.Texture }

const AT: Record<string, [number, number, number, number, number, number, number, number, number]> = { // x y z  dir  boyut
  body: [.05, .04, 0, 0, 0, 0, .2, .06, .04], barrel: [.38, .05, 0, 1, 0, 0, .4, .02, .02], bolt: [.05, .06, .02, 0, .4, 1, .12, .02, .02], trigger: [.05, 0, 0, 0, -1, 0, .05, .03, .02], stock: [-.2, .03, 0, -1, 0, 0, .22, .09, .03], grip: [0, -.04, 0, -.3, -1, 0, .035, .1, .03], handguard: [.28, .045, 0, .4, -.8, 0, .22, .05, .05], muzzle: [.62, .05, 0, 1.6, 0, 0, .09, .03, .03], optic: [.08, .1, 0, 0, 1, 0, .1, .04, .04], optic2: [.08, .14, 0, 0, 1.6, 0, .1, .04, .04], under: [.28, -.02, 0, 0, -1.3, 0, .05, .07, .03], mag: [.12, -.08, 0, 0, -1.4, 0, .06, .15, .025], side: [.32, .05, .04, 0, 0, 1, .07, .03, .03], cover: [.02, .085, 0, 0, .8, 0, .2, .015, .035], slide: [.08, .07, 0, 0, .8, 0, .18, .03, .03], cylinder: [.06, .04, 0, 0, 0, 1, .045, .045, .045], head: [.6, 0, 0, 1, 0, 0, .1, .15, .03], bind: [.52, 0, 0, 0, 1, 0, .07, .035, .035], wrap: [0, 0, 0, 0, -1, 0, .16, .035, .035], weight: [.4, 0, 0, 0, -1, 0, .05, .05, .05] };
const stub: WeaponApi = {
  assembleWeapon(g, o) {
    const r = new THREE.Group(); for (const k of ['body', ...Object.keys(g.parts)]) { const a = AT[k] ?? AT.body; const s = new THREE.Group(); s.userData = { slot: k, partId: k === 'body' ? g.plat : g.parts[k].id }; const d = PARTS[g.parts[k]?.id ?? '']; const m = new THREE.Mesh(new THREE.BoxGeometry(d?.len ? d.len / 1000 : a[6], a[7], a[8]), new THREE.MeshStandardMaterial({ color: k === 'stock' || k === 'grip' ? 0x5e4630 : 0x55585a, metalness: .5, roughness: .5 })); m.position.set(a[0], a[1], a[2]); m.castShadow = true; s.add(m); r.add(s); }
    stub.setExplode(r, o?.explode ?? 0); return r;
  },
  setExplode(g, k) { for (const c of g.children) { const a = AT[c.userData.slot] ?? AT.body; c.position.set(a[3] * k * .13, a[4] * k * .13, a[5] * k * .13); } },
  slotTransforms(g) { return Object.fromEntries(slotKeys(g).map(k => { const a = AT[k] ?? AT.body; return [k, { pos: [a[0], a[1], a[2]] as V3, dir: [a[3], a[4], a[5]] as V3 }]; })); },
};
const found = import.meta.glob('../../render/weapons/index.ts');
let api: WeaponApi = stub, loading: Promise<WeaponApi> | null = null;
export const weapons = (): WeaponApi => api;
export const loadWeapons = (): Promise<WeaponApi> => loading ??= (async () => { const f = Object.values(found)[0]; if (f) try { const m = await f() as Partial<WeaponApi>; if (m.assembleWeapon && m.setExplode && m.slotTransforms) api = m as WeaponApi; } catch (e) { console.warn('bench: silah modelleri yüklenemedi', e); } return api; })();
