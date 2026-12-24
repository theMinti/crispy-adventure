import * as THREE from 'three';
import type { BaseModel, ProductLook, ProductModel } from '../contracts'; import type { Decor, FormId } from '../../core/types';
import { createCake } from './cakes'; import { createPastry } from './pastry'; import { createDecor } from '../decor';
const CAKES: FormId[] = ['round-cake', 'cupcake', 'cheesecake', 'brownie', 'loaf', 'tart', 'revani', 'lava', 'tiramisu'];
export const createBase = (l: ProductLook): BaseModel => (CAKES.includes(l.form) ? createCake(l) : createPastry(l));
/** Ürün + süsleme. Süs, gövdenin DecorSurface'ı üstüne kurulur. */
export function createProduct(l: ProductLook, d?: Decor): ProductModel {
  const b = createBase(l), pickMeshes: THREE.Mesh[] = []; b.group.traverse(o => { if ((o as THREE.Mesh).isMesh) pickMeshes.push(o as THREE.Mesh); }); const decor = l.stage === 'baked' && d ? createDecor(b.surface, d, l.seed) : undefined; if (decor) b.group.add(decor.group);
  return { ...b, decor, pickMeshes, dispose() { decor?.dispose(); b.dispose(); } };
}
/** Aynı üründen çok adet: her mesh için bir InstancedMesh (vitrin, tepsi). Gölge düşürmez: vitrinde yüzlerce bin üçgenlik gölge geçişine değmez, temas gölgesini AO verir. */
export function instanceProduct(l: ProductLook, d: Decor | undefined, at: THREE.Matrix4[]): THREE.Group {
  const p = createProduct(l, d), g = new THREE.Group(), M = new THREE.Matrix4(); p.group.updateMatrixWorld(true);
  p.group.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return; const src = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh) : null, k = src ? src.count : 1, im = new THREE.InstancedMesh(m.geometry, m.material, at.length * k), L = new THREE.Matrix4(); im.castShadow = false; im.receiveShadow = m.receiveShadow; let n = 0; for (const a of at) for (let i = 0; i < k; i++) { M.multiplyMatrices(a, m.matrixWorld); if (src) { src.getMatrixAt(i, L); M.multiply(L); if (src.instanceColor) { const c = new THREE.Color(); src.getColorAt(i, c); im.setColorAt(n, c); } } im.setMatrixAt(n++, M); } im.computeBoundingSphere(); g.add(im); }); g.userData.dispose = () => { for (const c of g.children) (c as THREE.InstancedMesh).dispose(); p.dispose(); }; return g;
}
