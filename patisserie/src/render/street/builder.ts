// Tek çizim çağrısına inen birleştirici: her parça köşe rengi + aMat(pürüz, metal, tür, gece parlaması) + aSway taşır.
import * as THREE from 'three';
/** Yüzey türleri (uber malzemedeki desen) */
export const K = { plain: 0, plaster: 1, wood: 2, clap: 3, tile: 4, stone: 5, marble: 6, clay: 7, bark: 8, fur: 9, slat: 10 } as const;
export interface Mat { r?: number; m?: number; k?: number; g?: number; /** köşe başına sallanma */ sway?: (x: number, y: number, z: number) => number; limb?: [number, number, number, number] }
type Col = THREE.ColorRepresentation | ((x: number, y: number, z: number, c: THREE.Color) => void);
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const cache = new Map<string, THREE.BufferGeometry>();
/** 44 üçgenli pahlı kutu (yumuşak kenar parlaması) */
export function cbox(w: number, h: number, d: number, c = 0.008): THREE.BufferGeometry {
  c = Math.min(c, w / 2.2, h / 2.2, d / 2.2); const H = [w / 2, h / 2, d / 2], P: number[] = [], N: number[] = [], I: number[] = []; const id = (a: number, s: number, b: number, e: number) => a * 8 + (s > 0 ? 4 : 0) + (b > 0 ? 2 : 0) + (e > 0 ? 1 : 0);
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) { const p = [0, 0, 0], n = [0, 0, 0], q = (a + 1) % 3, r = (a + 2) % 3; p[a] = s * H[a]; p[q] = b * (H[q] - c); p[r] = e * (H[r] - c); n[a] = s; P.push(...p); N.push(...n); }
  const tri = (i: number, j: number, k: number) => { const g = (x: number, o: number) => P[x * 3 + o]; const u = [0, 1, 2].map(o => g(j, o) - g(i, o)), v = [0, 1, 2].map(o => g(k, o) - g(i, o)); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const f = n[0] * (g(i, 0) + g(j, 0) + g(k, 0)) + n[1] * (g(i, 1) + g(j, 1) + g(k, 1)) + n[2] * (g(i, 2) + g(j, 2) + g(k, 2)); f > 0 ? I.push(i, j, k) : I.push(i, k, j); };
  const quad = (i: number, j: number, k: number, l: number) => { tri(i, j, k); tri(i, k, l); };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) quad(id(a, s, -1, -1), id(a, s, 1, -1), id(a, s, 1, 1), id(a, s, -1, 1));
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) quad(id(a, s, t, -1), id(a, s, t, 1), id(b, t, 1, s), id(b, t, -1, s)); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id(0, x, y, z), id(1, y, z, x), id(2, z, x, y));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
export class Builder {
  P: number[] = []; N: number[] = []; C: number[] = []; M: number[] = []; S: number[] = []; L: number[] = []; I: number[] = []; stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  get m() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.stack.push(this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)))); return this; }
  pop() { this.stack.pop(); return this; }
  world(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
  add(g: THREE.BufferGeometry, col: Col, o: Mat = {}, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    this.push(x, y, z, ry, rx, rz); const m = this.m, p = g.attributes.position, n = g.attributes.normal, b = this.P.length / 3; _nm.getNormalMatrix(m); const fn = typeof col === 'function'; if (!fn) _c.set(col as THREE.ColorRepresentation);
    for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); if (fn) (col as any)(_v.x, _v.y, _v.z, _c); this.C.push(_c.r, _c.g, _c.b); this.S.push(o.sway ? o.sway(_v.x, _v.y, _v.z) : 0); this.L.push(...(o.limb ?? [0, 0, 0, 0])); _v.applyMatrix4(m); _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z); this.M.push(o.r ?? 0.6, o.m ?? 0, o.k ?? 0, o.g ?? 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.I.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.I.push(b + i); this.pop(); return this;
  }
  /** merkez + ölçü */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Col, o: Mat = {}, c = 0.008, ry = 0, rx = 0, rz = 0) { const k = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${c}`; let g = cache.get(k); if (!g) cache.set(k, g = c > 0 ? cbox(w, h, d, c) : new THREE.BoxGeometry(w, h, d)); return this.add(g, col, o, x, y, z, ry, rx, rz); }
  /** iki köşe */
  span(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: Col, o: Mat = {}, c = 0.006) { return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col, o, c); }
  tube(pts: number[][], r: number, col: Col, o: Mat = {}, seg = 16, rad = 6, closed = false) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), seg, r, rad, closed), col, o); }
  rod(a: number[], b: number[], r: number, col: Col, o: Mat = {}, rad = 6) { return this.add(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, r, rad), col, o); }
  lathe(p: [number, number][], col: Col, o: Mat, x: number, y: number, z: number, seg = 14) { return this.add(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), seg), col, o, x, y, z); }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, col: Col, o: Mat = {}, seg = 12) { return this.add(new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7)).scale(rx, ry, rz), col, o, x, y, z); }
  /** x boyunca çekilmiş profil: [z,y] alttan üste, dışa bakan +z */
  mould(p: [number, number][], x0: number, x1: number, col: Col, o: Mat = {}) { const P: number[] = [], N: number[] = [], I: number[] = []; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1, k = P.length / 3; P.push(x0, a[1], a[0], x1, a[1], a[0], x1, b[1], b[0], x0, b[1], b[0]); for (let j = 0; j < 4; j++) N.push(0, -dz / l, dy / l); I.push(k, k + 1, k + 2, k, k + 2, k + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return this.add(g, col, o); }
  /** kabartma çerçeve + göbek (z yüzeyinde, dışa +z) */
  panel(x0: number, x1: number, y0: number, y1: number, z: number, col: Col, o: Mat = {}, t = 0.025) { this.span(x0, x1, y0, y0 + t, z, z + t * 0.7, col, o); this.span(x0, x1, y1 - t, y1, z, z + t * 0.7, col, o); this.span(x0, x0 + t, y0, y1, z, z + t * 0.7, col, o); this.span(x1 - t, x1, y0, y1, z, z + t * 0.7, col, o); if (x1 - x0 > t * 5 && y1 - y0 > t * 5) this.span(x0 + t * 2, x1 - t * 2, y0 + t * 2, y1 - t * 2, z, z + t * 0.5, col, o, 0.01); return this; }
  build(limb = false) { const g = new THREE.BufferGeometry(); const f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('aMat', f(this.M, 4)); g.setAttribute('aSway', f(this.S, 1)); if (limb) g.setAttribute('aLimb', f(this.L, 4)); g.setIndex(this.I); g.computeBoundingSphere(); return g; }
}
/** Ev pencere camları: tek ağda, uv + aPane(tohum, en, boy, yanma) */
export class Panes {
  P: number[] = []; T: number[] = []; A: number[] = []; N: number[] = []; I: number[] = [];
  add(b: Builder, x0: number, x1: number, y0: number, y1: number, z: number, seed: number, lit = 1) { const k = this.P.length / 3, n = new THREE.Vector3(0, 0, 1).transformDirection(b.m); for (const [x, y, u, v] of [[x0, y0, 0, 0], [x1, y0, 1, 0], [x1, y1, 1, 1], [x0, y1, 0, 1]]) { const p = b.world(x, y, z); this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.T.push(u, v); this.A.push(seed, x1 - x0, y1 - y0, lit); } this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  build() { const g = new THREE.BufferGeometry(); const f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('uv', f(this.T, 2)); g.setAttribute('aPane', f(this.A, 4)); g.setIndex(this.I); return g; }
}
