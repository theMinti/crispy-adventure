import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { lathe, merge, rbox, tint, weld } from '../shared/geo';
import { hash, mulberry } from '../../core/rng';
import type { FoodMaterial } from '../contracts';
import { foodMat } from './mats';
/** Tek tane: geometri merkezde, y dikey; r = yaklaşık çarpışma yarıçapı; bounce sekme */
export interface Piece { geo: THREE.BufferGeometry; mat: FoodMaterial; r: number; bounce: number; every: number; /** renk oynaması */ vary: number }
const bump = (g: THREE.BufferGeometry, f: (p: THREE.Vector3) => number) => { const a = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); v.multiplyScalar(f(v)); a.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
const sph = (r: number, d = 1) => { const g = weld(new THREE.IcosahedronGeometry(r, d).deleteAttribute('uv').deleteAttribute('normal')); g.computeVertexNormals(); return g; };
const shard = (w: number, h: number, d: number, seed: string, n = 12) => { const r = mulberry(hash(seed)), p: THREE.Vector3[] = []; for (let i = 0; i < n; i++) p.push(new THREE.Vector3((i & 1 ? 1 : -1) * w * (0.32 + 0.18 * r()), (i & 2 ? 1 : -1) * h * 0.5, (i & 4 ? 1 : -1) * d * (0.32 + 0.18 * r()))); return new ConvexGeometry(p); };
const B: Record<string, () => Piece> = {
  butter: () => ({ geo: rbox(0.02, 0.018, 0.02, 0.0022, 2), mat: foodMat('butter', { gloss: 0.4 }), r: 0.01, bounce: 0.15, every: 0.2, vary: 0.04 }),
  feta: () => ({ geo: bump(rbox(0.017, 0.015, 0.018, 0.002, 2), p => 1 + 0.05 * Math.sin(p.x * 900 + p.z * 700)), mat: foodMat('cheese', { color: '#fbf9f0' }), r: 0.009, bounce: 0.12, every: 0.12, vary: 0.04 }),
  'lemon-zest': () => { const c = new THREE.CatmullRomCurve3([0, 1, 2, 3].map(i => new THREE.Vector3((i - 1.5) * 0.0045, Math.sin(i * 1.7) * 0.0016, Math.cos(i * 1.7) * 0.002))); return { geo: new THREE.TubeGeometry(c, 6, 0.0009, 3), mat: foodMat('lemon'), r: 0.0025, bounce: 0.1, every: 0.012, vary: 0.15 }; },
  'choc-dark': () => ({ geo: shard(0.021, 0.0095, 0.018, 'c1'), mat: foodMat('chocolate', { color: '#3a1b10', gloss: 0.55 }), r: 0.008, bounce: 0.34, every: 0.05, vary: 0.12 }), 'choc-milk': () => ({ geo: shard(0.021, 0.0095, 0.018, 'c2'), mat: foodMat('chocolate', { color: '#7a4526', gloss: 0.5 }), r: 0.008, bounce: 0.34, every: 0.05, vary: 0.1 }), 'choc-white': () => ({ geo: shard(0.021, 0.0095, 0.018, 'c3'), mat: foodMat('chocolate', { color: '#f6e6bd', gloss: 0.5 }), r: 0.008, bounce: 0.34, every: 0.05, vary: 0.05 }),
  'choc-chips': () => ({ geo: lathe([[0, -0.0042], [0.0046, -0.004], [0.0052, -0.0018], [0.0036, 0.0008], [0.0014, 0.003], [0.0004, 0.0052], [0, 0.0055]], 8), mat: foodMat('chocolate', { color: '#3f1e12', gloss: 0.55 }), r: 0.0045, bounce: 0.38, every: 0.02, vary: 0.1 }),
  walnut: () => { const g = sph(0.0125, 2); bump(g, p => { const k = p.length() || 1, x = p.x / k, y = p.y / k, z = p.z / k; return (0.86 + 0.2 * Math.abs(Math.sin(x * 7.5 + Math.sin(z * 6) * 1.6)) * (0.6 + 0.4 * Math.abs(Math.sin(z * 8))) - 0.26 * Math.exp(-x * x * 40)) * (y < 0 ? 0.62 : 0.85) * (1 + 0.22 * Math.abs(z)); }); return { geo: g, mat: foodMat('nut', { color: '#c08d58' }), r: 0.0095, bounce: 0.3, every: 0.055, vary: 0.2 }; },
  hazelnut: () => ({ geo: bump(sph(0.0072, 1), p => 1 + 0.16 * Math.max(0, p.y / 0.0072) ** 3 - 0.05 * Math.max(0, -p.y / 0.0072)), mat: foodMat('nut', { color: '#b9793f' }), r: 0.0072, bounce: 0.42, every: 0.035, vary: 0.16 }),
  pistachio: () => ({ geo: sph(0.0058, 1).scale(0.78, 0.72, 1.32), mat: foodMat('pistachio'), r: 0.005, bounce: 0.36, every: 0.022, vary: 0.22 }),
  almond: () => ({ geo: bump(new THREE.CylinderGeometry(0.0062, 0.0062, 0.0011, 10, 1).scale(0.8, 1, 1.35), p => 1 + 0.1 * (p.z / 0.008)), mat: foodMat('nut', { color: '#f1dcb4' }), r: 0.004, bounce: 0.14, every: 0.016, vary: 0.1 }),
  strawberry: () => { const g = lathe([[0, -0.0195], [0.0055, -0.0175], [0.0105, -0.0105], [0.0142, -0.001], [0.0148, 0.006], [0.0118, 0.0115], [0.006, 0.0135], [0, 0.0125]], 14); return { geo: weld(g), mat: foodMat('strawberry', { gloss: 0.65 }), r: 0.0145, bounce: 0.28, every: 0.24, vary: 0.12 }; },
  raspberry: () => ({ geo: weld(lathe([[0, -0.0095], [0.0038, -0.0088], [0.0072, -0.0052], [0.0092, 0], [0.0091, 0.0048], [0.0072, 0.0082], [0.0045, 0.0086], [0.0028, 0.0062], [0, 0.0055]], 16)), mat: foodMat('raspberry', { gloss: 0.5 }), r: 0.0092, bounce: 0.2, every: 0.1, vary: 0.14 }),
  blueberry: () => { const g = sph(0.0066, 2); bump(g, p => { const a = Math.hypot(p.x, p.z) / 0.0066; return p.y > 0 ? 1 - 0.3 * Math.max(0, 1 - a / 0.36) + 0.06 * Math.exp(-((a - 0.42) ** 2) * 160) * (1 + 0.8 * Math.cos(Math.atan2(p.z, p.x) * 5)) : 0.97; }); return { geo: g, mat: foodMat('blueberry'), r: 0.0064, bounce: 0.34, every: 0.05, vary: 0.16 }; },
  banana: () => ({ geo: weld(lathe([[0, -0.009], [0.0135, -0.009], [0.0148, -0.0078], [0.0148, 0.0078], [0.0135, 0.009], [0, 0.009]], 12)), mat: foodMat('banana', { color: '#f6e6b4' }), r: 0.012, bounce: 0.1, every: 0.22, vary: 0.05 }),
  ladyfinger: () => ({ geo: bump(new THREE.CapsuleGeometry(0.0125, 0.06, 4, 10).rotateX(Math.PI / 2).scale(1, 0.62, 1), p => 1 + 0.02 * Math.sin(p.z * 420)), mat: foodMat('sponge', { color: '#e6b873', dust: 0.7, bake: 0.35 }), r: 0.012, bounce: 0.2, every: 0.32, vary: 0.08 }),
};
const cache = new Map<string, Piece>();
export function piece(id: string): Piece { let p = cache.get(id); if (!p) { p = (B[id] ?? B.hazelnut)(); if (!p.geo.attributes.normal) p.geo.computeVertexNormals(); cache.set(id, p); } return p; }
export { tint };
