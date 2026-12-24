import * as THREE from 'three';
import { ING } from '../../data/ingredients';
import { banana, eggBowl, eggTray, fruit, zest } from './fresh';
import { bottle, butter, carton, choco, jar, jug, ladyfingers, sachet, sack, screwJar, shaker, tin, tub } from './containers';
import type { LiquidBody } from './liquid';
import type { Parts } from './build';
export interface Prop { id: string; /** tezgâhtaki yeri */ root: THREE.Group; /** havalanan parça */ body: THREE.Group; /** dökme ağzı (body yerel) */ mouth: THREE.Vector3; tilt: number; box: THREE.Box3; liquid: LiquidBody | null; eggs: THREE.InstancedMesh | null; scoop: THREE.Object3D | null; dispose(): void }
function build(id: string): Parts {
  switch (ING[id]?.container) {
    case 'sack': return id === 'flour-bread' ? sack(id, 0.074, 0.048, 0.205, true, '#b98f60', true) : id === 'flour-cake' ? sack(id, 0.063, 0.043, 0.172, true, '#f2ece0', true) : sack(id, 0.074, 0.048, 0.198, true, '#d3b083', true);
    case 'packet': return id === 'ladyfinger' ? ladyfingers(id) : id === 'yeast' || id === 'baking-powder' ? sachet(id) : id === 'baking-soda' ? sack(id, 0.036, 0.024, 0.098, false, '#fbfbf6', false) : sack(id, 0.05, 0.032, 0.138, false, '#fbfbf6', id === 'sugar-powder');
    case 'jar': return id === 'honey' || id === 'jam' ? screwJar(id) : jar(id); case 'carton': return carton(id); case 'bottle': return bottle(id); case 'block': return id === 'butter' ? butter(id) : choco(id);
    case 'tub': return id === 'lemon-zest' ? zest(id) : tub(id); case 'tin': return tin(id); case 'egg-tray': return id === 'egg' ? eggTray(id) : eggBowl(id); case 'fruit-bowl': return id === 'banana' ? banana(id) : fruit(id); case 'shaker': return shaker(id); case 'jug': return jug(id);
    default: return jar('sugar');
  }
}
const shared = new Map<string, Parts>();
/** Sıvısız ve yumurtasız kapların geometrisi kopyalar arasında paylaşılır */
export function createProp(id: string): Prop {
  let p = shared.get(id); if (!p) { p = build(id); if (!p.liquid && !p.eggs) shared.set(id, p); } const own = shared.has(id) ? (o: THREE.Object3D) => o.clone() : (o: THREE.Object3D) => o, root = new THREE.Group(), body = new THREE.Group();
  for (const o of p.body) body.add(own(o)); for (const o of p.rest ?? []) root.add(own(o)); root.add(body); root.name = `ing:${id}`; root.updateMatrixWorld(true); const liquid = p.liquid ?? null;
  return { id, root, body, mouth: new THREE.Vector3(...p.mouth), tilt: p.tilt, box: new THREE.Box3().setFromObject(root), liquid, eggs: p.eggs ?? null, scoop: body.getObjectByName('scoop') ?? null, dispose() { liquid?.geo.dispose(); } };
}
