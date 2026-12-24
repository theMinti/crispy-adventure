import * as THREE from 'three'; import { ING } from '../../data/ingredients'; import { LINEUP } from '../../core/layout'; import { mesh, rbox } from '../shared/geo'; import type { IngredientsModule } from '../contracts';
// YER TUTUCU — ingredients ajanı doldurur
export function createIngredientProp(id: string): THREE.Object3D { const g = new THREE.Group(); g.add(mesh(rbox(0.1, 0.16, 0.1, 0.02).translate(0, 0.08, 0), new THREE.MeshStandardMaterial({ color: ING[id]?.color ?? '#ddd' }))); return g; }
export function createIngredients(): IngredientsModule {
  const group = new THREE.Group(), map = new Map<string, THREE.Object3D>();
  return { group, update() {}, setLineup(ids) { group.clear(); map.clear(); ids.forEach((id, i) => { const o = createIngredientProp(id); o.position.set(ids.length < 2 ? 0 : LINEUP.x0 + ((LINEUP.x1 - LINEUP.x0) * i) / (ids.length - 1), LINEUP.y, LINEUP.z); group.add(o); map.set(id, o); }); }, hover() {}, startPour() {}, stopPour() {}, pick(r) { for (const [id, o] of map) if (r.intersectObject(o, true).length) return id; return null; }, anchor(id) { return map.get(id)?.getWorldPosition(new THREE.Vector3()) ?? null; } };
}
