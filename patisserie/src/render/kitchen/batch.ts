// Malzemeye göre birleştirici: her malzeme tek çizim çağrısı olur. xf() ile yerel uzayda kur, dünyaya yerleştir.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rbox, tint } from '../shared/geo';
/** Pahlı kutu: 44 üçgen; yüz normalleri köşelerde paylaşıldığı için pah yuvarlakmış gibi parlar */
export function cbox(w: number, h: number, d: number, r: number) {
  const H = [w / 2, h / 2, d / 2], k = Math.min(r, ...H) * 0.999, P: number[] = [], N: number[] = [], I: number[] = [], id = (c: number, a: number) => c * 3 + a, S = (c: number, a: number) => ((c >> a) & 1 ? 1 : -1);
  for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) for (let e = 0; e < 3; e++) { P.push(S(c, e) * (H[e] - (e === a ? 0 : k))); N.push(e === a ? S(c, e) : 0); }
  const V = (i: number) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), tri = (a: number, b: number, c: number) => { const A = V(a), n = V(b).sub(A).cross(V(c).sub(A)); if (n.dot(A.add(V(b)).add(V(c))) > 0) I.push(a, b, c); else I.push(a, c, b); }, quad = (a: number, b: number, c: number, e: number) => { tri(a, b, c); tri(a, c, e); };
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [0, 1]) { const c = s << a; quad(id(c, a), id(c | (1 << u), a), id(c | (1 << u) | (1 << v), a), id(c | (1 << v), a)); } for (let q = 0; q < 4; q++) { const c = ((q & 1) << u) | ((q >> 1) << v), e = c | (1 << a); quad(id(c, u), id(e, u), id(e, v), id(c, v)); } }
  for (let c = 0; c < 8; c++) tri(id(c, 0), id(c, 1), id(c, 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
export type Col = THREE.ColorRepresentation;
export class Batch {
  private parts = new Map<THREE.Material, { g: THREE.BufferGeometry[]; cast: boolean }>(); private M = new THREE.Matrix4(); private boxes = new Map<string, THREE.BufferGeometry>();
  /** fn içindeki her şey bu yerleşimle eklenir (iç içe olabilir) */
  xf(x: number, y: number, z: number, ry: number, fn: () => void, rx = 0, rz = 0) { const o = this.M; this.M = o.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))); fn(); this.M = o; }
  matrix() { return this.M; }
  /** g'yi SAHİPLENİR (yerinde değiştirir): her çağrıya taze geometri ver */
  add(m: THREE.Material, g: THREE.BufferGeometry, color?: Col, cast = true) {
    const a = g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (!(m as THREE.MeshStandardMaterial).map) a.deleteAttribute('uv'); a.deleteAttribute('uv1');
    if ((m as THREE.MeshStandardMaterial).vertexColors) { if (!a.attributes.color || color !== undefined) tint(a, color ?? 0xffffff); } else a.deleteAttribute('color');
    a.applyMatrix4(this.M); let p = this.parts.get(m); if (!p) this.parts.set(m, p = { g: [], cast }); p.g.push(a);
  }
  /** kutu: merkez x,z; taban y0 */
  box(m: THREE.Material, w: number, h: number, d: number, x: number, y0: number, z: number, color?: Col, r = 0.004, seg = 1) { const k = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${r},${seg}`; let g = this.boxes.get(k); if (!g) this.boxes.set(k, g = r <= 0.0022 ? new THREE.BoxGeometry(w, h, d) : seg === 1 ? cbox(w, h, d, r) : rbox(w, h, d, r, seg)); this.add(m, g.clone().translate(x, y0 + h / 2, z), color); }
  build(group: THREE.Group, noCast: THREE.Material[] = []) { for (const [m, p] of this.parts) { const g = mergeGeometries(p.g)!; g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.castShadow = !noCast.includes(m) && !m.transparent; o.receiveShadow = !m.transparent; o.name = m.name; o.matrixAutoUpdate = false; group.add(o); } this.parts.clear(); this.boxes.clear(); }
}
