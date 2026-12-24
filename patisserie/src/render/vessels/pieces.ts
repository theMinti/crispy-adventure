// Karışımın içindeki katı parçalar: tereyağı küpü, yumurta sarısı, çikolata, kuruyemiş… Tür başına tek InstancedMesh, malzeme food()'dan.
import * as THREE from 'three';
import { food } from '../food';
import { lathe, rbox } from '../shared/geo';
import { mulberry, smooth } from '../../core/rng';
import type { FoodKind } from '../contracts';
import { lookOf, type Shape } from './compose';
const jag = (g: THREE.BufferGeometry, k: number, flat: boolean) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = (a: number) => { const s = Math.sin(Math.round(x * 50) * 12.98 + Math.round(y * 50) * 78.23 + Math.round(z * 50) * 37.72 + a) * 43758.5453; return s - Math.floor(s) - 0.5; }; p.setXYZ(i, x + h(1) * k, y + h(2) * k, z + h(3) * k); } const o = flat ? g.toNonIndexed() : g; o.computeVertexNormals(); return o; };
const geo = new Map<Shape, THREE.BufferGeometry>(), mats = new Map<string, THREE.Material>();
/** hepsi yaklaşık yarıçapı 1 olan gövdeler */
function geometry(s: Shape) {
  let g = geo.get(s); if (g) return g;
  if (s === 'cube') g = rbox(1.0, 0.86, 1.0, 0.1, 3).scale(1, 1, 1);
  else if (s === 'chunk') g = jag(new THREE.BoxGeometry(1.25, 0.72, 1.0, 1, 1, 1), 0.42, true);
  else if (s === 'chip') g = lathe([[0, -0.5], [0.72, -0.48], [0.95, -0.2], [0.85, 0.15], [0.5, 0.5], [0.2, 0.85], [0, 1]], 18);
  else if (s === 'yolk') { g = new THREE.SphereGeometry(1, 36, 24); g.scale(1, 0.74, 1); }
  else if (s === 'berry') { g = new THREE.SphereGeometry(1, 28, 20); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - 0.32 * smooth(0, 1, -y); p.setXYZ(i, p.getX(i) * k, y * 1.12, p.getZ(i) * k); } g.computeVertexNormals(); }
  else if (s === 'slice') g = lathe([[0, -0.32], [0.85, -0.32], [0.98, -0.2], [0.98, 0.2], [0.85, 0.32], [0, 0.3]], 26);
  else if (s === 'crumb') g = jag(new THREE.IcosahedronGeometry(0.9, 1), 0.34, false);
  else if (s === 'speck') g = new THREE.CapsuleGeometry(0.22, 1.5, 3, 6).rotateZ(Math.PI / 2);
  else if (s === 'stick') g = new THREE.CapsuleGeometry(1, 5, 6, 16).rotateZ(Math.PI / 2);
  else if (s === 'flake') { g = new THREE.SphereGeometry(1, 18, 10); g.scale(1, 0.09, 0.68); }
  else { g = new THREE.SphereGeometry(1, 26, 18); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.10 * Math.sin(a * 5 + y * 3) + 0.06 * Math.sin(a * 9 - y * 7); p.setXYZ(i, x * k, y * 0.78 * k, z * k * 0.88); } g.computeVertexNormals(); }
  geo.set(s, g); return g;
}
const KIND: Record<string, [FoodKind, string?, number?]> = { egg: ['egg-yolk', '#f59a12', 1], 'egg-yolk': ['egg-yolk', '#f59a12', 1], butter: ['butter', undefined, 0.45], 'choc-dark': ['chocolate', '#3a1b10', 0.55], 'choc-milk': ['chocolate', '#7a4526', 0.55], 'choc-white': ['chocolate', '#f3e0b4', 0.5], 'choc-chips': ['chocolate', '#3f1e12', 0.6], walnut: ['nut', '#b98a58'], hazelnut: ['nut', '#c48b52'], almond: ['nut', '#efdcb6'], pistachio: ['pistachio', '#8fae45'], strawberry: ['strawberry'], raspberry: ['raspberry'], blueberry: ['blueberry'], banana: ['banana', '#f1e2ae', 0.35], feta: ['cheese', '#fbf9f0'], 'lemon-zest': ['lemon', '#f2c81e'], ladyfinger: ['sponge', '#e6b873'] };
const material = (id: string) => { let m = mats.get(id); if (!m) { const k = KIND[id] ?? ['nut']; m = food(k[0], { ...(k[1] ? { color: k[1] } : {}), ...(k[2] !== undefined ? { gloss: k[2] } : {}) }); mats.set(id, m); } return m; };
export interface Piece { x: number; z: number; y: number; /** üst üste yığılma payı */ st: number; s: number; yaw: number; tilt: number; rnd: number; spin: number; live: number; pop: number }
export interface Field { rad(y: number): number; floor(r: number): number; surf(x: number, z: number): number; level: number }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export class PieceSet {
  readonly list: Piece[] = []; readonly mesh: THREE.InstancedMesh; readonly size: number; readonly max: number; private rng; private per: number;
  constructor(readonly id: string, seed: number) { const p = lookOf(id).piece!; this.size = p.size; this.max = p.max; this.per = p.g; this.rng = mulberry(seed); this.mesh = new THREE.InstancedMesh(geometry(p.shape), material(id), p.max); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; this.shape = p.shape; this.half = p.shape === 'cube' ? 0.5 : p.shape === 'chunk' ? 0.42 : p.shape === 'flake' || p.shape === 'speck' ? 0.2 : p.shape === 'slice' ? 0.4 : 0.72; } readonly shape: Shape; readonly half: number;
  /** gramdan adet; fazlası (max) görünmeden sayılır */
  want(g: number) { return Math.min(this.max, g <= 0 ? 0 : Math.max(1, Math.round(g / this.per))); }
  spawn(n: number, f: Field, all: PieceSet[], cx: number, cz: number, spread: number) {
    const R = this.rng; while (this.list.length < n) { const s = this.size * (this.shape === 'cube' ? 1 : 0.88 + R() * 0.26); let best = [0, 0, 1e9];
      for (let k = 0; k < 14; k++) { const lim = Math.max(0, f.rad(f.level + s * 0.8) - s * 1.05), a = R() * 6.283, r = Math.sqrt(R()) * lim * spread; let x = cx * (1 - spread) + Math.cos(a) * r, z = cz * (1 - spread) + Math.sin(a) * r; const q = Math.hypot(x, z); if (q > lim) { x *= lim / q; z *= lim / q; } let y = Math.max(f.floor(Math.hypot(x, z)) + s * this.half, f.surf(x, z) + s * this.half * 0.1); for (const o of all) for (const p of o.list) { const d = Math.hypot(p.x - x, p.z - z), m = (p.s * (o.shape === 'cube' ? 0.56 : 0.85) + s * (this.shape === 'cube' ? 0.56 : 0.85)); if (d < m) y = Math.max(y, p.y + (p.s * o.half + s * this.half) * (1 - 0.5 * (d / m) * (d / m))); } if (y + r * 0.02 < best[2]) best = [x, z, y]; }
      const base = Math.max(f.floor(Math.hypot(best[0], best[1])) + s * this.half, f.surf(best[0], best[1]) + s * this.half * 0.1); this.list.push({ x: best[0], z: best[1], y: best[2], st: Math.max(0, best[2] - base), s, yaw: R() * 6.283, tilt: (R() - 0.5) * (this.shape === 'yolk' || this.shape === 'slice' ? 0.15 : this.shape === 'cube' ? 0.35 : 1.6), rnd: R(), spin: 0, live: 1, pop: 1 }); }
    if (this.list.length > n) this.list.length = n;
  }
  update(f: Field, solid: number, inc: number, dt: number, melted: (p: Piece, set: PieceSet) => void) {
    let n = 0; const yolk = this.shape === 'yolk', half = this.half; for (const p of this.list) {
      const want = yolk ? (inc > 0.05 + p.rnd * 0.12 ? 0 : 1) : Math.cbrt(Math.max(0, solid)) * (solid < 0.04 ? 0 : 1); if (want < p.pop - 0.16 || (want === 0 && p.pop > 0)) { melted(p, this); p.pop = want; } p.live += (want - p.live) * Math.min(1, dt * 7 + (dt === 0 ? 1 : 0)); if (p.live < 0.03) continue;
      // homojenleştikçe parçaların bir bölümü hamurun içinde kalır
      const hide = !yolk && inc > 0.25 && p.rnd < 0.42 * smooth(0.25, 0.9, inc) && f.level > f.floor(0) + p.s; const s = p.s * p.live, r = Math.hypot(p.x, p.z), lim = Math.max(0, f.rad(f.level + s * 0.6) - s * 0.9); if (r > lim && r > 1e-6) { p.x *= lim / r; p.z *= lim / r; }
      const emb = yolk ? 0.18 : (0.10 - 0.62 * smooth(0.2, 0.9, inc) * p.rnd) , ty = Math.max(f.floor(Math.min(r, lim)) + s * half * (yolk ? 0.9 : 1), f.surf(p.x, p.z) + s * half * emb) + p.st - (hide ? s * 1.6 : 0); p.y += (ty - p.y) * (dt === 0 ? 1 : Math.min(1, dt * 9)); if (hide && p.y < f.surf(p.x, p.z) - s * 1.1) continue;
      Q.setFromEuler(E.set(p.tilt * (1 - 0.3 * inc), p.yaw, p.tilt * 0.7)); M.compose(P.set(p.x, p.y, p.z), Q, S.setScalar(s)); this.mesh.setMatrixAt(n++, M);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** karıştırıcı parçaları iter */
  push(ax: number, az: number, bx: number, bz: number, w: number) { const vx = bx - ax, vz = bz - az, R = w + this.size * 0.6; for (const p of this.list) { const dx = p.x - bx, dz = p.z - bz, d = Math.hypot(dx, dz); if (d > R * 2.2) continue; const k = Math.exp(-(d * d) / (R * R)), o = d < R ? ((R - d) / R) * 0.25 : 0; p.x += vx * k * 0.75 + (d > 1e-5 ? (dx / d) * o * R * 0.5 : 0); p.z += vz * k * 0.75 + (d > 1e-5 ? (dz / d) * o * R * 0.5 : 0); p.yaw += k * (vx * dz - vz * dx) * 900 * 0.05; p.tilt += k * (p.rnd - 0.5) * 0.4 * (this.shape === 'yolk' ? 0 : 1); p.tilt = Math.max(-1.2, Math.min(1.2, p.tilt)); p.st *= 1 - k * 0.25; } }
}
