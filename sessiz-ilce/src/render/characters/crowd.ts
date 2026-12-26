// Kalabalık: ortak zombi ağını maske grubuna (saç, şapka, ceket…) böler; her grup yalnız onu giyen örneklerle çizilir. Birkaç çizim çağrısı fazla, köşe yükü dörtte bir.
import * as THREE from 'three';
import { BASE } from './material';

export interface Part { mask: number; index: THREE.BufferAttribute; tris: number }
/** Ağı köşe maskesine göre parçala (köşe tamponları ortak kalır) */
export function split(g: THREE.BufferGeometry): Part[] {
  const ix = g.index!.array, sk = g.attributes.aSkin.array, by = new Map<number, number[]>(); for (let i = 0; i < ix.length; i += 3) { const m = sk[ix[i] * 4 + 3], a = by.get(m) ?? []; if (!a.length) by.set(m, a); a.push(ix[i], ix[i + 1], ix[i + 2]); }
  const big = g.attributes.position.count > 65535; return [...by].sort((a, b) => a[0] - b[0]).map(([mask, a]) => ({ mask, index: new THREE.BufferAttribute(big ? new Uint32Array(a) : new Uint16Array(a), 1), tris: a.length / 3 }));
}
/** Bu satırdaki kişi grubu giyiyor mu (material.ts: chShown ile aynı kural) */
export function wears(mask: number, row: Float32Array): boolean {
  const g = mask >> 4, k = mask & 15, o = (BASE + 4) * 4, on = (row[o + 3] >> k & 1) === 1; return g === 0 || (g === 1 ? row[o] === k : g === 2 ? row[o + 1] === k : g === 3 ? row[o + 2] === k : g === 4 ? row[o + 4] === k : g === 5 ? on : !on);
}
export class Crowd {
  private M: { mesh: THREE.Mesh; slot: THREE.InstancedBufferAttribute; arr: Float32Array; n: number }[] = [];
  constructor(scene: THREE.Scene, src: THREE.BufferGeometry, readonly parts: Part[], max: number, mat: THREE.Material, depth: THREE.Material) {
    for (const p of parts) { const g = new THREE.InstancedBufferGeometry(); g.index = p.index; for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); const arr = new Float32Array(max), slot = new THREE.InstancedBufferAttribute(arr, 1); slot.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSlot', slot); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.visible = false; scene.add(m); this.M.push({ mesh: m, slot, arr, n: 0 }); }
  }
  /** Kişinin giydiği grupların listesi (kişi kaydında saklanır) */
  dress(row: Float32Array): Uint8Array { const a: number[] = []; this.parts.forEach((p, i) => { if (wears(p.mask, row)) a.push(i); }); return Uint8Array.from(a); }
  begin(): void { for (const m of this.M) m.n = 0; }
  add(slot: number, set: Uint8Array): void { for (let i = 0; i < set.length; i++) { const m = this.M[set[i]]; m.arr[m.n++] = slot; } }
  end(): void { for (const m of this.M) { (m.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = m.n; m.mesh.visible = m.n > 0; if (m.n) { m.slot.clearUpdateRanges(); m.slot.addUpdateRange(0, m.n); m.slot.needsUpdate = true; } } }
  set shadow(on: boolean) { for (const m of this.M) m.mesh.castShadow = on; }
  dispose(): void { for (const m of this.M) { m.mesh.removeFromParent(); m.mesh.geometry.dispose(); } this.M.length = 0; }
}
