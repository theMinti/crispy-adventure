// Partinin tepsideki/raftaki 3B hâli: kalıp + iki farklı tohumlu ürün modelinin örneklenmiş (instanced) kopyaları.
import * as THREE from 'three';
import type { Batch, Recipe } from '../core/types'; import type { BaseModel, PanModel, ProductModel } from '../render/contracts';
import { createBase, createProduct } from '../render/products'; import { createPan } from '../render/equipment';
const M = new THREE.Matrix4();
interface Src { model: BaseModel | ProductModel; idx: number[]; pairs: [THREE.Mesh, THREE.InstancedMesh][] }
export class Tray {
  group = new THREE.Group(); pan: PanModel; private srcs: Src[] = []; private at: THREE.Matrix4[] = []; private shown = -1; private stage: 'raw' | 'baked' | '' = ''; n: number;
  constructor(readonly b: Batch, readonly r: Recipe) { this.n = Math.min(24, r.pieces * (r.pieces > 1 ? 1 : 1)); this.pan = createPan(r.form, this.n); this.group.add(this.pan.group); this.pan.group.updateMatrixWorld(true); const inv = this.pan.group.matrixWorld.clone().invert(); for (const s of this.pan.slots) this.at.push(new THREE.Matrix4().multiplyMatrices(inv, s.matrixWorld)); }
  private build(stage: 'raw' | 'baked') {
    this.clear(); this.stage = stage; const r = this.r, two = this.n > 1 ? 2 : 1;
    for (let k = 0; k < two; k++) { const look = { form: r.form, ...r.look, stage, bake: this.b.bake, seed: this.b.id * 7 + k * 13 }; const model = createBase(look), idx: number[] = []; for (let i = k; i < this.n; i += two) idx.push(i); const s: Src = { model, idx, pairs: [] }; model.group.updateMatrixWorld(true);
      model.group.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const cnt = (m as any).isInstancedMesh ? (m as any).count : 1; const im = new THREE.InstancedMesh(m.geometry, m.material, idx.length * cnt); im.castShadow = m.castShadow; im.receiveShadow = m.receiveShadow; im.renderOrder = m.renderOrder; im.frustumCulled = false; this.group.add(im); s.pairs.push([m, im]); }); this.srcs.push(s); }
    this.shown = -1; }
  /** count: tepside görünen parça sayısı */
  update(count: number) {
    const b = this.b, stage = b.bake ? 'baked' : 'raw'; if (!this.stage) this.build(stage === 'baked' && b.place !== 'oven' ? 'baked' : 'raw');
    for (const s of this.srcs) s.model.setBake(b.bake ?? {}, b.bake && b.place !== 'oven' ? 'baked' : 'raw'); this.sync(Math.min(this.n, count)); }
  private sync(n: number) { this.shown = n; for (const s of this.srcs) { s.model.group.updateMatrixWorld(true); const vis = s.idx.filter(i => i < n); for (const [m, im] of s.pairs) { const src = (m as any).isInstancedMesh ? (m as unknown as THREE.InstancedMesh) : null, cnt = src ? src.count : 1; let k = 0; if (m.visible) for (const i of vis) for (let j = 0; j < cnt; j++) { M.multiplyMatrices(this.at[i], m.matrixWorld); if (src) { const L = new THREE.Matrix4(); src.getMatrixAt(j, L); M.multiply(L); } im.setMatrixAt(k++, M); } im.count = k; im.visible = k > 0; im.instanceMatrix.needsUpdate = true; } } }
  private clear() { for (const s of this.srcs) { for (const [, im] of s.pairs) { this.group.remove(im); im.dispose(); } s.model.dispose(); } this.srcs = []; }
  dispose() { this.clear(); this.group.removeFromParent(); }
}
export const heroOf = (b: Batch, r: Recipe): ProductModel => createProduct({ form: r.form, ...r.look, stage: 'baked', bake: b.bake ?? { brown: 0, rise: 1, spread: 1, set: 1 }, seed: b.id * 7 }, b.decor);
