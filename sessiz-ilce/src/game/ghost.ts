// İnşa hayaleti: fareyi izler, uygunluğu renkle gösterir.
import * as THREE from 'three'; import { ghostMesh } from '../render/buildings'; import { BUILDABLES } from '../data/props'; import { buildCheck, type Sim } from '../sim/sim';
export class Ghost {
  id: string | null = null; x = 0; z = 0; rot = 0; ok = false; private obj?: THREE.Object3D;
  set(id: string | null, scene: THREE.Scene): void { this.obj?.removeFromParent(); this.obj = undefined; this.id = id && BUILDABLES.some(b => b.id === id) ? id : null; if (this.id) { this.obj = ghostMesh(this.id); scene.add(this.obj); } }
  turn(): void { this.rot = (this.rot + 1) % 4; }
  update(sim: Sim, gx: number, gz: number): void {
    if (!this.id || !this.obj) return; const b = BUILDABLES.find(q => q.id === this.id)!; let x = Math.floor(gx), z = Math.floor(gz), r = this.rot;
    if (b.kind === 'edge') { const fx = gx - x, fz = gz - z, d = [fz, fx, 1 - fz, 1 - fx], i = d.indexOf(Math.min(...d)); if (i === 2) z++; if (i === 3) x++; r = i & 1; this.obj.position.set(r ? x : x + .5, 0, r ? z + .5 : z); this.obj.rotation.y = r ? 0 : Math.PI / 2; } else { this.obj.position.set(x + .5, 0, z + .5); this.obj.rotation.y = -r * Math.PI / 2; }
    this.x = x; this.z = z; this.ok = buildCheck(sim, this.id, x, z, r).ok; this.edgeRot = r; (this.obj.userData as { setOk?: (b: boolean) => void }).setOk?.(this.ok);
  }
  edgeRot = 0;
}
