// Büyüyebilen örnek kümesi: her yenilemede görünür bölge baştan yazılır.
import * as THREE from 'three';
const _c = new THREE.Color();
export class InstSet {
  mesh: THREE.InstancedMesh; private cap = 0; private n = 0; private a!: THREE.InstancedBufferAttribute; private b!: THREE.InstancedBufferAttribute; private c!: THREE.InstancedBufferAttribute;
  constructor(private scene: THREE.Scene, private geo: THREE.BufferGeometry, private mat: THREE.Material, private depth: THREE.Material | null, cap = 64) { this.mesh = this.alloc(cap); }
  private alloc(cap: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const mk = (k: number, old?: THREE.InstancedBufferAttribute) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); t.setUsage(THREE.DynamicDrawUsage); if (old) (t.array as Float32Array).set(old.array); return t; };
    if (this.mesh) { (m.instanceMatrix.array as Float32Array).set(this.mesh.instanceMatrix.array); this.scene.remove(this.mesh); this.mesh.dispose(); }
    this.a = mk(4, this.a); this.b = mk(4, this.b); this.c = mk(3, this.c); this.geo.setAttribute('iA', this.a); this.geo.setAttribute('iB', this.b); this.geo.setAttribute('iC', this.c); this.cap = cap;
    m.frustumCulled = false; m.receiveShadow = true; if (this.depth) { m.castShadow = this.cast !== false; m.customDepthMaterial = this.depth; } else m.renderOrder = 3; m.visible = false; m.count = 0; this.scene.add(m); this.mesh = m; return m;
  }
  private cast = true;
  shadow(on: boolean): void { this.cast = on; if (this.depth) this.mesh.castShadow = on; }
  begin(): void { this.n = 0; }
  add(x: number, z: number, rot: number, idN: number, idP: number, axis: number, mask: number, openT: number, open: boolean, hitT: number, dmg: number, col: number): void {
    if (this.n >= this.cap) this.alloc(this.cap * 2); const i = this.n++, m = this.mesh.instanceMatrix.array as Float32Array, o = i * 16, c = Math.cos(rot), s = Math.sin(rot);
    m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = 0; m[o + 14] = z; m[o + 15] = 1;
    this.a.setXYZW(i, idN, idP, axis, mask); this.b.setXYZW(i, openT, open ? 1 : 0, hitT, dmg); _c.setHex(col); this.c.setXYZ(i, _c.r, _c.g, _c.b);
  }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; } }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); }
}
