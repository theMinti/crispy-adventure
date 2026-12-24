// Parça birleştirici ve geometri yardımcıları.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roundProfile } from '../shared/geo';
import type { Surf } from './materials';
export type P3 = [number, number, number];
export type Dir = 'x' | 'y' | 'z' | 'spin';
export interface AddOpts { p?: P3; r?: P3; s?: number | P3; /** fırça yönü (dönüşümden önce) */ dir?: Dir }
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color();
/** Geometrileri köşe yüzey nitelikleriyle toplar; `build` tek mesh üretir. */
export class Kit {
  private g: THREE.BufferGeometry[] = [];
  add(src: THREE.BufferGeometry, s: Surf, o: AddOpts = {}): this {
    const g = src, n = g.attributes.position.count, pos = g.attributes.position; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); g.morphAttributes = {};
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = new Float32Array(n * 3), su = new Float32Array(n * 4), br = new Float32Array(n * 4), d = o.dir ?? 'x'; _c.set(s.c);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); col.set([_c.r, _c.g, _c.b], i * 3); su.set([s.m ?? 0, s.r ?? 0.5, s.k ?? 0, s.a ?? 0], i * 4);
      if (d === 'spin') { const r = Math.hypot(x, z) || 1e-6; br.set([-z / r, 0, x / r, r + y], i * 4); } else br.set([d === 'x' ? 1 : 0, d === 'y' ? 1 : 0, d === 'z' ? 1 : 0, d === 'x' ? y + z : d === 'y' ? x + z : x + y], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(su, 4)); g.setAttribute('aBrush', new THREE.BufferAttribute(br, 4));
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    if (o.p || o.r || o.s) { _q.setFromEuler(_e.set(...(o.r ?? [0, 0, 0]))); typeof o.s === 'number' ? _s.setScalar(o.s) : _s.set(...(o.s ?? [1, 1, 1])); _m.compose(_v.set(...(o.p ?? [0, 0, 0])), _q, _s); g.applyMatrix4(_m); const a = g.attributes.aBrush; for (let i = 0; i < n; i++) { _v.fromBufferAttribute(a, i).applyQuaternion(_q); a.setXYZ(i, _v.x, _v.y, _v.z); } }
    this.g.push(g); return this;
  }
  /** Başka kitin parçalarını (x,z) kaydırarak devralır */
  get empty(): boolean { return !this.g.length; }
  adopt(q: Kit, x: number, z: number): this { for (const g of q.g) { g.translate(x, 0, z); this.g.push(g); } q.g = []; return this; }
  geo(): THREE.BufferGeometry { const r = mergeGeometries(this.g)!; for (const x of this.g) x.dispose(); this.g = []; r.computeBoundingSphere(); return r; }
  build(m: THREE.Material, cast = true, receive = true): THREE.Mesh { const o = new THREE.Mesh(this.geo(), m); o.castShadow = cast; o.receiveShadow = receive; return o; }
}
/** İki nokta arası tel/çubuk */
export function wire(a: P3, b: P3, r: number, seg = 6, r2 = r): THREE.BufferGeometry { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), seg, 1, false); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const c = A.add(B).multiplyScalar(0.5); return g.translate(c.x, c.y, c.z); }
/** Köşeleri rc ile yuvarlanan kırık çizgi boyunca boru */
export function bent(pts: P3[], r: number, rc = 0.02, seg = 6, closed = false): THREE.BufferGeometry {
  const V = pts.map(p => new THREE.Vector3(...p)), path = new THREE.CurvePath<THREE.Vector3>(), n = V.length; const corner = (i: number) => { const p = V[i], a = V[(i - 1 + n) % n], b = V[(i + 1) % n], k = Math.min(rc, p.distanceTo(a) / 2.01, p.distanceTo(b) / 2.01); return [p.clone().add(a.clone().sub(p).setLength(k)), p, p.clone().add(b.clone().sub(p).setLength(k))]; };
  let prev = closed ? corner(0)[2] : V[0]; const first = prev; for (let i = 1; i < (closed ? n + 1 : n - 1); i++) { const [q, c, e] = corner(i % n); path.add(new THREE.LineCurve3(prev, q)); path.add(new THREE.QuadraticBezierCurve3(q, c, e)); prev = e; } if (!closed) path.add(new THREE.LineCurve3(prev, V[n - 1])); void first;
  // eğrilerde sık, düzlerde seyrek örnekle
  const P: THREE.Vector3[] = []; for (const c of path.curves) { const k = c instanceof THREE.LineCurve3 ? 1 : 5; for (let j = 0; j < k; j++) P.push(c.getPoint(j / k)); } if (!closed) P.push(V[n - 1].clone());
  return tubeThrough(P.filter((p, i) => i === 0 || p.distanceToSquared(P[i - 1]) > 1e-10), r, seg, closed);
}
/** Verilen noktalardan geçen boru (paralel taşınan çerçeve) */
export function tubeThrough(P: THREE.Vector3[], r: number | ((t: number) => number), seg = 6, closed = false): THREE.BufferGeometry {
  const n = P.length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], T = P.map((_, i) => { const a = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; return b.clone().sub(a).normalize(); });
  let N = new THREE.Vector3(Math.abs(T[0].y) < 0.9 ? 0 : 1, Math.abs(T[0].y) < 0.9 ? 1 : 0, 0); N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize(); const m = closed ? n + 1 : n;
  for (let i = 0; i < m; i++) { const k = i % n; if (i) N = N.clone().sub(T[k].clone().multiplyScalar(N.dot(T[k]))).normalize(); const B = T[k].clone().cross(N), rr = typeof r === 'number' ? r : r(i / (m - 1)); for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, d = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); nor.push(d.x, d.y, d.z); pos.push(P[k].x + d.x * rr, P[k].y + d.y * rr, P[k].z + d.z * rr); uv.push(i / m, j / seg); } }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export function rrect(w: number, h: number, r: number, cx = 0, cy = 0, path: THREE.Path = new THREE.Shape()): THREE.Path { const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2; path.moveTo(x0 + r, y0); path.lineTo(x1 - r, y0); path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false); path.lineTo(x1, y1 - r); path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false); path.lineTo(x0 + r, y1); path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false); path.lineTo(x0, y0 + r); path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false); return path; }
/** Delikli/deliksiz yuvarlak köşeli levha; xy düzleminde, z∈[0,depth] */
export function plate(w: number, h: number, r: number, depth: number, o: { cx?: number; cy?: number; hole?: { w: number; h: number; r: number; cx?: number; cy?: number }; bevel?: number; seg?: number } = {}): THREE.BufferGeometry {
  const b = o.bevel ?? 0.004, s = rrect(w - 2 * b, h - 2 * b, Math.max(0.001, r - b), o.cx, o.cy) as THREE.Shape; if (o.hole) s.holes.push(rrect(o.hole.w + 2 * b, o.hole.h + 2 * b, o.hole.r + b, o.hole.cx ?? o.cx, o.hole.cy ?? o.cy, new THREE.Path()));
  return new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: o.seg ?? 3, curveSegments: 8 }).translate(0, 0, b);
}
function ring(w: number, d: number, r: number, n: number): [number, number][] { const o: [number, number][] = []; r = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4)); for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const a = ((a0 + i / n) * Math.PI) / 2; o.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]); } return o; }
/** Yuvarlak köşeli dikdörtgen kesitli "torna": profil [içe çekme, y]. İlk ve son halka kapatılır. İçten dışa sırayla verilir (iç taban → kenar → dış taban). */
export function loft(w: number, d: number, rc: number, prof: [number, number][], n = 5, cap: [boolean, boolean] = [true, true]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], K = (n + 1) * 4; prof.forEach(([ins, y], j) => { for (const [x, z] of ring(w - 2 * ins, d - 2 * ins, rc - ins, n)) { pos.push(x, y, z); uv.push(x + 0.5, z + 0.5 + j * 1e-3); } });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < K; i++) { const a = j * K + i, b = j * K + ((i + 1) % K), c = a + K, e = b + K; idx.push(a, b, c, b, e, c); }
  const fan = (j: number, up: boolean) => { const c = pos.length / 3; pos.push(0, prof[j][1], 0); uv.push(0.5, 0.5); for (let i = 0; i < K; i++) { const a = j * K + i, b = j * K + ((i + 1) % K); up ? idx.push(c, b, a) : idx.push(c, a, b); } }; if (cap[0]) fan(0, true); if (cap[1]) fan(prof.length - 1, false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Kap kesiti: h yükseklik, taper duvarın yukarı açılması, t sac kalınlığı, lip kıvrık ağız. Dönüş: loft/lathe için [içe çekme, y] */
export function panProfile(h: number, taper: number, t: number, lip: number, rb = 0.006): [number, number][] {
  // içe çekme 0 = en dış ağız
  const inTop = lip, inBot = lip + taper; return roundProfile([[inBot + 0.03, t], [inBot, t], [inTop + t * 0.5, h - 0.001], [inTop, h], [lip * 0.4, h + 0.0012], [0, h - 0.0012], [lip * 0.4, h - 0.003], [inTop - t, h - 0.004], [inBot - t, 0.0004], [inBot + 0.03, 0]], rb, 4);
}
/** Dönel cisim (profil [r,y]); wob ile yarıçap bozulabilir */
export function turn(pts: [number, number][], seg = 40, wob?: (a: number, r: number, y: number) => [number, number]): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[0], 1e-5), p[1])), seg); if (wob) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), [nr, ny] = wob(a, r, y); p.setXYZ(i, Math.cos(a) * nr, ny, Math.sin(a) * nr); } const k = g.attributes.normal, n0 = k.clone(); g.computeVertexNormals(); const m = pts.length; for (let j = 0; j < m; j++) { const a = j, b = seg * m + j; const nx = k.getX(a) + k.getX(b), ny = k.getY(a) + k.getY(b), nz = k.getZ(a) + k.getZ(b), l = Math.hypot(nx, ny, nz) || 1; k.setXYZ(a, nx / l, ny / l, nz / l); k.setXYZ(b, nx / l, ny / l, nz / l); } void n0; } return g;
}
/** Bombeli, iri yuvarlak köşeli kutu (retro kapı). Ön yüz +z'ye şişer. */
export function pillow(w: number, h: number, d: number, r: number, bulge: number, nx = 18, ny = 30, nz = 8): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(2, 2, 2, nx, ny, nz), p = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), c = new THREE.Vector3(); const e = (t: number) => Math.sin((t * Math.PI) / 2);
  for (let i = 0; i < p.count; i++) { v.set(e(p.getX(i)) * H[0], e(p.getY(i)) * H[1], e(p.getZ(i)) * H[2]); const rz = Math.min(r, d / 2); c.set(THREE.MathUtils.clamp(v.x, -H[0] + r, H[0] - r), THREE.MathUtils.clamp(v.y, -H[1] + r, H[1] - r), THREE.MathUtils.clamp(v.z, -H[2] + rz, H[2] - rz)); const n = v.clone().sub(c); if (n.lengthSq() > 1e-12) { n.x /= r; n.y /= r; n.z /= rz; n.normalize(); v.set(c.x + n.x * r, c.y + n.y * r, c.z + n.z * rz); n.z *= r / rz; n.normalize(); } else n.fromBufferAttribute(N, i);
    if (v.z > 0) { const X = v.x / H[0], Y = v.y / H[1], k = (v.z / H[2]) * bulge; v.z += k * (1 - X * X) * (1 - Y * Y * Y * Y); if (n.z > 0.2) { n.x += (2 * X * bulge * (1 - Y ** 4)) / H[0] * n.z; n.y += (4 * Y ** 3 * bulge * (1 - X * X)) / H[1] * n.z; n.normalize(); } }
    p.setXYZ(i, v.x, v.y, v.z); N.setXYZ(i, n.x, n.y, n.z); }
  return g;
}
/** İçe bakan yuvarlak köşeli oyuk: z0 arka duvar, z1 ağız */
export function hollow(w: number, h: number, r: number, cy: number, z0: number, z1: number): THREE.BufferGeometry[] {
  const pts = ring(w, h, r, 6), K = pts.length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; const M = 3; for (let j = 0; j <= M; j++) pts.forEach(([x, y], i) => { const cx = THREE.MathUtils.clamp(x, -w / 2 + r, w / 2 - r), cyy = THREE.MathUtils.clamp(y, -h / 2 + r, h / 2 - r), l = Math.hypot(x - cx, y - cyy) || 1; pos.push(x, y + cy, z0 + ((z1 - z0) * j) / M); nor.push(-(x - cx) / l, -(y - cyy) / l, 0); uv.push(i / K, j / M); });
  for (let j = 0; j < M; j++) for (let i = 0; i < K; i++) { const a = j * K + i, b = j * K + ((i + 1) % K); idx.push(a, a + K, b, b, a + K, b + K); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return [g, new THREE.ShapeGeometry(rrect(w, h, r, 0, cy) as THREE.Shape, 6).translate(0, 0, z0)];
}
export const slot = (parent: THREE.Object3D, x: number, y: number, z: number, ry = 0): THREE.Object3D => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = ry; parent.add(o); return o; };
