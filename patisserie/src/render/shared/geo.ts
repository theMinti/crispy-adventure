import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export const rbox = (w: number, h: number, d: number, r = 0.01, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
/** Profil [[yarıçap,y],...] alttan üste; yumuşak normalli dönel cisim */
export const lathe = (pts: [number, number][], seg = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
/** Köşeleri r ile yuvarlatılmış profil */
export const roundProfile = (pts: [number, number][], r: number, n = 5): [number, number][] => { const o: [number, number][] = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]].map(p => new THREE.Vector2(...p)); const d1 = a.clone().sub(b), d2 = c.clone().sub(b), k = Math.min(r, d1.length() / 2, d2.length() / 2); const p = b.clone().add(d1.setLength(k)), q = b.clone().add(d2.setLength(k)); for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; o.push([u * u * p.x + 2 * u * t * b.x + t * t * q.x, u * u * p.y + 2 * u * t * b.y + t * t * q.y]); } } o.push(pts[pts.length - 1]); return o; };
export const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map(x => (x.index ? x.toNonIndexed() : x)))!;
export const weld = (g: THREE.BufferGeometry, tol = 1e-4) => mergeVertices(g, tol);
/** Geometriye düz köşe rengi yazar (vertexColors) */
export const tint = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation) => { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = true, receive = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = receive; return o; };
export const at = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, ry = 0): T => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
