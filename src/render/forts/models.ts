// 13 tahkimat türünün prosedürel modelleri. Ön = +X, taban y=0. Tümü bize ait özgün tasarımlar.
import * as THREE from 'three';
import type { FactionId, FortType } from '../../core/types';
import { FOOTPRINT } from '../../core/layout';
import type { GeoBuilder } from '../shared/geo';
import { K, Parts } from './parts';

const HP = Math.PI / 2;
interface Pal { main: number; dark: number; bags: number[]; metal: number; net: number; net2: number; wood: number; crate: number; tarp: number }
export const PAL: Record<FactionId, Pal> = {
  west: { main: 0x8d8763, dark: 0x6c6a49, bags: [0xa8976c, 0x9d8d66, 0xb09f76], metal: 0x5d5f55, net: 0x7d7a50, net2: 0x8f8659, wood: 0x7d6a50, crate: 0x767453, tarp: 0x8a835c },
  east: { main: 0x4d5644, dark: 0x39402f, bags: [0x7f7b5c, 0x757355, 0x8a8362], metal: 0x43473f, net: 0x4c5636, net2: 0x5b5f3e, wood: 0x6b543b, crate: 0x4a5238, tarp: 0x4b5240 },
  rebel: { main: 0x6b5a41, dark: 0x3d3a36, bags: [0x9a7f55, 0xb3a184, 0x86704e, 0x8f8a7c], metal: 0x5e483a, net: 0x6e6240, net2: 0x7d6a45, wood: 0x6b4f35, crate: 0x7a603c, tarp: 0x59605f },
};
const SOIL = 0x695a42, SOIL2 = 0x5a4c39, RUST = 0x68442f, SHEET = 0x74706a, CONC = 0x8c8a82, DARK = 0x14120f;

function drone(g: GeoBuilder, x: number, y: number, z: number, ry: number, rz: number, f: FactionId, s = 1): void {
  g.push(x, y, z, ry, 0, rz, s); const c = f === 'rebel' ? 0x2e2c2a : 0x35383a;
  g.box(0.6, 0.035, 0.07, 0, 0, 0, { ry: 0.72, c }); g.box(0.6, 0.035, 0.07, 0, 0, 0, { ry: -0.72, c }); g.box(0.3, 0.09, 0.12, 0, 0.05, 0, { c: 0x44474a }); g.box(0.17, 0.06, 0.09, -0.02, 0.12, 0, { paint: 1, c: 0x888888 });
  g.cyl(0.055, 0.055, 0.3, 6, 0.08, -0.07, 0, { rz: HP, c: 0x6b6a3e }); g.cyl(0.0, 0.055, 0.13, 6, 0.29, -0.07, 0, { rz: -HP, c: 0x8a6a30 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.cyl(0.03, 0.03, 0.07, 5, sx * 0.226, 0.03, sz * 0.2, { c: 0x222222 }); g.cyl(0.135, 0.135, 0.012, 7, sx * 0.226, 0.07, sz * 0.2, { c: 0x6f7274, rough: 0.4 }); }
  g.pop();
}
function barrel(g: GeoBuilder, x: number, z: number, c: number, y = 0, lay = 0): void { g.push(x, y + (lay ? 0.29 : 0), z, lay, lay ? HP : 0); g.cyl(0.29, 0.29, 0.88, 9, 0, lay ? 0 : 0.44, 0, { c, metal: 0.3, rough: 0.6, shade: 0.35 }); for (const h of [0.16, 0.44, 0.72]) g.cyl(0.305, 0.305, 0.035, 9, 0, lay ? h - 0.44 : h, 0, { c: new THREE.Color(c).multiplyScalar(0.7), metal: 0.3, rough: 0.6 }); g.pop(); }
function tyre(g: GeoBuilder, x: number, y: number, z: number, r = 0.42, rx = 0, ry = 0): void { g.push(x, y, z, ry, rx); g.cyl(r, r, 0.24, 11, 0, 0, 0, { c: 0x1f1e1c, rough: 0.95 }); g.cyl(r * 0.55, r * 0.55, 0.25, 8, 0, 0, 0, { c: 0x0d0c0b }); g.pop(); }
function lattice(g: GeoBuilder, x: number, z: number, y0: number, y1: number, r: number, c: number, steps: number): void {
  const p = (i: number, y: number): [number, number, number] => { const a = i * 2.094 + 0.5, q = r * (1 - 0.45 * (y - y0) / (y1 - y0)); return [x + Math.cos(a) * q, y, z + Math.sin(a) * q]; };
  for (let i = 0; i < 3; i++) g.beam(p(i, y0), p(i, y1), 0.035, 4, { c, metal: 0.4, rough: 0.6 });
  for (let s = 0; s < steps; s++) { const a = y0 + (y1 - y0) * s / steps, b = y0 + (y1 - y0) * (s + 1) / steps; for (let i = 0; i < 3; i++) g.beam(p(i, a), p((i + 1) % 3, b), 0.018, 3, { c, metal: 0.4, rough: 0.6 }); }
}
function whip(g: GeoBuilder, x: number, y: number, z: number, h: number, lean = 0): void { g.beam([x, y, z], [x + lean, y + h, z], 0.022, 3, { c: 0x202122 }); g.cyl(0.05, 0.07, 0.16, 6, x, y + 0.08, z, { c: 0x2b2c2d }); }
function lamp(P: Parts, x: number, y: number, z: number, c = 0xff3b24, r = 0.09, b = 0.55): void { P.part({ k: K.blink, b }, g => g.ball(r, 1, x, y, z, { c, emis: 1.6, rough: 0.4 })); }
/** Direkler üstünde kamuflaj ağı: merkez yüksek, kenar sarkık. */
function camoNet(P: Parts, x0: number, z0: number, x1: number, z1: number, h: (u: number, v: number) => number, pal: Pal, poles: [number, number][], n = 7, b = 2): void {
  const m = n, k = Math.max(4, Math.round(n * Math.abs((z1 - z0) / (x1 - x0))));
  P.part({ o: 0.55, b }, g => { for (const [u, v] of poles) { const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v; g.beam([x, -0.1, z], [x, h(u, v) - 0.02, z], 0.05, 5, { c: pal.wood }); } });
  P.sheet((u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2, wob = Math.sin(u * 17 + v * 9) * 0.05 + Math.sin(v * 21) * 0.05; return [x0 + (x1 - x0) * u, h(u, v) + wob * (1 - e * 0.5), z0 + (z1 - z0) * v]; }, m, k, pal.net, { k: K.net, o: 0.82, b: Math.min(b, 0.6), vary: 0.3 });
}
function hmg(P: Parts, x: number, y: number, z: number, f: FactionId, pal: Pal): void {
  P.part({ o: 0.7, b: 0.95 }, g => { for (const a of [0.55, -0.55, Math.PI]) g.beam([x, y - 0.12, z], [x + Math.cos(a) * 0.55, 0.02, z + Math.sin(a) * 0.55], 0.032, 4, { c: 0x3a3c3a, metal: 0.4 }); g.cyl(0.07, 0.09, 0.2, 7, x, y - 0.1, z, { c: 0x33352f }); });
  P.part({ o: 0.86, b: 0.95, k: K.gun, piv: [x, y, z] }, g => {
    const m = { c: 0x2c2e2f, metal: 0.6, rough: 0.45 }; g.push(x, y, z);
    g.box(0.62, 0.17, 0.15, -0.06, 0.1, 0, m); g.cyl(0.04, 0.045, 1.05, 7, 0.75, 0.12, 0, { ...m, rz: HP }); g.cyl(0.065, 0.065, 0.42, 7, 0.46, 0.12, 0, { ...m, rz: HP }); g.cyl(0.07, 0.055, 0.16, 7, 1.3, 0.12, 0, { ...m, rz: HP });
    g.box(0.3, 0.24, 0.17, 0.02, 0.02, 0.19, { c: pal.crate }); g.box(0.12, 0.05, 0.06, 0.0, 0.2, 0, m); g.beam([-0.36, 0.12, 0.1], [-0.5, 0.06, 0.1], 0.022, 4, m); g.beam([-0.36, 0.12, -0.1], [-0.5, 0.06, -0.1], 0.022, 4, m);
    const sc = f === 'rebel' ? RUST : pal.main; for (const s of [-1, 1]) g.box(0.03, 0.52, 0.3, 0.3, 0.14, s * 0.22, { c: sc, ry: -s * 0.28, metal: 0.2, rough: 0.7 }); g.box(0.035, 0.1, 0.6, 0.31, 0.34, 0, { paint: 1, c: 0x999999 }); g.pop();
  });
}

// --------------------------------------------------------------------------------- türler
type Fn = (P: Parts, f: FactionId, p: Pal) => void;

const sandbag: Fn = (P, f, p) => {
  P.mound(0, 0, 0.85, 1.95, 0.07, SOIL, { seg: 11, rings: 2 });
  P.bagWall(0, -1.68, 0, 1.68, 4, p.bags, { rows: 2, gap: 0.14, L: 0.82, H: 0.27, W: 0.42 });
  if (f === 'east') P.part({ b: 0.5 }, g => { g.beam([-0.5, 0.05, -1.5], [-0.44, 0.9, -1.45], 0.05, 5, { c: p.wood }); g.beam([-0.5, 0.05, 1.5], [-0.44, 0.85, 1.45], 0.05, 5, { c: p.wood }); g.beam([-0.47, 0.6, -1.55], [-0.47, 0.6, 1.55], 0.045, 5, { c: p.wood }); });
  if (f === 'rebel') P.part({ b: 0.6 }, g => { tyre(g, -0.5, 0.36, 1.0, 0.4, 1.2, HP); g.box(0.05, 0.6, 1.0, -0.46, 0.34, -0.7, { c: RUST, rz: 0.22, metal: 0.3 }); });
  if (f === 'west') P.crate(-0.58, 0, 0.9, 0.1, 0.36, 0.3, 0.6, p.crate, false);
  P.part({ o: 0.86, b: 0.7 }, g => g.box(0.42, 0.05, 0.14, 0.02, 0.985, -0.42, { paint: 1, c: 0x999999, rz: 0.05, ry: 0.1 }));
  P.scaffold(0.9, 3.4, 1.0).rubble(0.9, 3.2, p.bags, 7, 0.24);
};

const wire: Fn = (P, f, p) => {
  const L = 5, R = 0.4, tube = (cx: number, cy: number, turns: number, ph: number, rad: number, b: number) => P.part({ k: K.wire, b, o: 0.3 + b * 0.2 }, g => {
    const S = 9, n = turns * S, pos: number[] = [], nor: number[] = [], C = new THREE.Vector3(), T = new THREE.Vector3(), N1 = new THREE.Vector3(), N2 = new THREE.Vector3(), rr = 0.011;
    const at = (i: number, o: THREE.Vector3) => { const t = i / n, a = t * turns * 6.2832 + ph, w = rad * (1 + 0.07 * Math.sin(i * 1.7 + ph)); return o.set(cx + Math.cos(a) * w, Math.max(0.03, cy + Math.sin(a) * w * 1.02), -L / 2 + 0.1 + (L - 0.2) * t + Math.sin(a * 0.5) * 0.05); };
    const ring: THREE.Vector3[][] = [], rn: THREE.Vector3[][] = [], q = new THREE.Vector3();
    for (let i = 0; i <= n; i++) { at(i, C); at(Math.min(n, i + 1), T).sub(at(Math.max(0, i - 1), q)).normalize(); N1.set(0, 0, 1).cross(T).normalize(); N2.crossVectors(T, N1); const a: THREE.Vector3[] = [], b2: THREE.Vector3[] = []; for (let k = 0; k < 3; k++) { const d = N1.clone().multiplyScalar(Math.cos(k * 2.094)).addScaledVector(N2, Math.sin(k * 2.094)); b2.push(d); a.push(C.clone().addScaledVector(d, rr)); } ring.push(a); rn.push(b2); }
    const v = (i: number, k: number) => { const a = ring[i][k % 3], b3 = rn[i][k % 3]; pos.push(a.x, a.y, a.z); nor.push(b3.x, b3.y, b3.z); };
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { v(i, k); v(i, k + 1); v(i + 1, k); v(i + 1, k); v(i, k + 1); v(i + 1, k + 1); } if (i % 3 === 1) { const c = ring[i][0], d = 0.055; for (const [a1, b1] of [[1, 1], [-1, 1]]) { pos.push(c.x - d * a1, c.y - d, c.z, c.x + d * a1, c.y + d * b1, c.z + 0.02, c.x, c.y + 0.01, c.z - d); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.add(G, 0, 0, 0, { c: f === 'rebel' ? 0x6d4a35 : 0x6f7073, metal: 0.45, rough: 0.5 });
  });
  tube(-0.33, R, 9, 0, R, 0.9); tube(0.36, R, 9, 2.2, R, 0.7); tube(0.02, R * 2 + 0.24, 8, 1.1, R * 0.82, 0.4);
  const z = [-2.4, 0, 2.4]; P.part({ o: 0.05 }, g => { for (const q of z) { if (f === 'west') { g.beam([0, -0.2, q], [0, 1.12, q], 0.03, 5, { c: 0x55575a, metal: 0.5 }); g.cyl(0.07, 0.07, 0.05, 6, 0, 1.13, q, { c: 0x55575a, metal: 0.5 }); } else { g.beam([-0.42, -0.1, q], [0.3, 1.02, q + 0.05], 0.045, 5, { c: p.wood }); g.beam([0.42, -0.1, q + 0.08], [-0.3, 1.02, q], 0.045, 5, { c: p.wood }); } } });
  P.part({ o: 0.7, b: 0.6 }, g => g.box(0.03, 0.2, 0.28, 0.07, 0.86, 2.4, { paint: 1, c: 0x999999 }));
  P.rubble(1.2, 4.6, [0x55504a, p.wood], 5, 0.12);
};

const mine: Fn = (P, f, p) => {
  P.mound(0, 0, 0.62, 0.6, 0.06, SOIL2, { seg: 10, rings: 2, pow: 2.4 });
  P.part({ o: 0.4 }, g => { g.cyl(0.27, 0.3, 0.1, 12, 0, 0.075, 0, { c: f === 'west' ? 0x77734f : f === 'east' ? 0x4a5236 : 0x5a4a38, rough: 0.6 }); g.cyl(0.13, 0.15, 0.05, 9, 0, 0.145, 0, { c: 0x2c2c28, rough: 0.5 }); for (let i = 0; i < 4; i++) g.box(0.13, 0.03, 0.05, Math.cos(i * HP) * 0.21, 0.13, Math.sin(i * HP) * 0.21, { ry: -i * HP, c: 0x33342c }); });
  P.part({ o: 0.8 }, g => { g.beam([-0.42, 0, 0.3], [-0.42, 0.62, 0.3], 0.013, 3, { c: 0x22221f }); g.box(0.02, 0.13, 0.2, -0.42, 0.55, 0.2, { paint: 1, c: 0x999999 }); });
};

const ied: Fn = (P, _f, _p) => {
  P.mound(0, 0, 0.8, 0.7, 0.16, SOIL2, { seg: 10, rings: 3 });
  P.part({ o: 0.3 }, g => { g.push(0.02, 0.16, 0, 0.4, 0.15); g.cyl(0.2, 0.2, 0.62, 9, 0, 0, 0, { rz: HP, c: 0x4a5557, metal: 0.3, rough: 0.6 }); g.cyl(0.21, 0.21, 0.04, 9, 0.17, 0, 0, { rz: HP, c: 0x39454c }); g.cyl(0.21, 0.21, 0.04, 9, -0.17, 0, 0, { rz: HP, c: 0x39454c }); g.box(0.16, 0.08, 0.12, 0, 0.22, 0, { c: 0x26241f }); g.pop(); });
  P.part({ o: 0.5 }, g => { for (let i = 0; i < 8; i++) { const a = i * 0.85, q = 0.3 + (i % 3) * 0.1; g.ball(0.11 + (i % 4) * 0.025, 0, Math.cos(a) * q, 0.08, Math.sin(a) * q, { c: i % 2 ? 0x807a6d : 0x6a6356, jitter: 0.04, sy: 0.75 }); } });
  P.part({ o: 0.7 }, g => { const w = (a: [number, number, number][], c: number) => { for (let i = 1; i < a.length; i++) g.beam(a[i - 1], a[i], 0.016, 3, { c }); }; w([[0.05, 0.38, 0], [0.2, 0.44, 0.16], [0.42, 0.12, 0.3], [0.75, 0.02, 0.42], [1.15, 0.01, 0.3]], 0xa8342a); w([[0, 0.38, 0.03], [-0.16, 0.42, 0.18], [-0.3, 0.12, 0.4], [-0.55, 0.02, 0.66]], 0xd0b040); g.beam([-0.05, 0.4, 0], [-0.12, 0.88, -0.05], 0.011, 3, { c: 0x161616 }); });
  lamp(P, 0.05, 0.44, 0.0, 0xff3b24, 0.035); P.part({ o: 0.85 }, g => g.box(0.18, 0.02, 0.07, 0.02, 0.4, 0.1, { paint: 1, c: 0x999999 }));
};

const hedgehog: Fn = (P, f, p) => {
  P.mound(0, 0, 0.95, 0.95, 0.09, SOIL, { seg: 10, rings: 2 });
  const c = f === 'west' ? 0x6f6a5c : 0x6a4634, L = 1.02, dirs: [number, number, number][] = [[0.82, 0.57, 0.08], [-0.48, 0.57, 0.68], [-0.4, 0.57, -0.74]];
  dirs.forEach((d, i) => P.part({ o: 0.1 + i * 0.28, b: i === 2 ? 0.8 : 2, piv: [0, 0.55, 0] }, g => {
    const v = new THREE.Vector3(...d).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); g.push(0, 0.56, 0, e.y, e.x, e.z);
    for (const s of [-1, 1]) g.box(0.24, L * 2, 0.045, 0, 0, s * 0.1, { c, metal: 0.55, rough: 0.6, shade: 0.25 }); g.box(0.05, L * 2, 0.2, 0, 0, 0, { c: new THREE.Color(c).multiplyScalar(0.72), metal: 0.5, rough: 0.7 });
    if (i === 0) g.box(0.255, 0.22, 0.26, 0, L * 0.72, 0, { paint: 1, c: 0x999999 }); g.pop();
  }));
  P.part({ o: 0.8 }, g => g.box(0.42, 0.34, 0.42, 0, 0.56, 0, { c: new THREE.Color(c).multiplyScalar(0.6), metal: 0.5, rough: 0.6, ry: 0.6 }));
  P.scaffold(1.3, 1.3, 1.1, { plank: false }).rubble(1.4, 1.4, [c, 0x4a3a30], 6, 0.2);
};

const mgnest: Fn = (P, f, p) => {
  P.mound(0, 0, 2.15, 2.15, 0.16, SOIL, { seg: 16, rings: 3, pow: 3 });
  P.part({ o: 0 }, g => g.cyl(1.25, 1.25, 0.05, 14, 0, 0.15, 0, { c: 0x4a3c2b }));
  const R = 1.52, H = 0.25; for (let l = 0; l < 4; l++) {
    const n = 13, r = R - l * 0.035; for (let i = 0; i < n; i++) {
      const a = (i + (l % 2) * 0.5) / n * 6.2832 + 0.24, da = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))), fr = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (da < 0.5) continue; if (l === 3 && (fr < 0.42 || da < 1.0)) continue; // arka giriş, ön mazgal
      P.bag(Math.cos(a) * r, 0.05 + l * H * 0.93, Math.sin(a) * r, -a - HP, P.r.pick(p.bags), 0.78, H, 0.46, { b: l < 2 ? 2 : 0.3 + P.r.next() * 0.7 });
    }
  }
  hmg(P, 0.98, 0.98, 0, f, p);
  P.crate(0.2, 0.17, -0.98, 0.5, 0.55, 0.32, 0.34, p.crate, true, { b: 0.7 }); P.crate(-0.45, 0.17, 1.05, -0.3, 0.42, 0.26, 0.3, p.crate, false);
  if (f === 'west') P.part({ b: 0.5 }, g => { for (const s of [-1, 1]) g.box(0.06, 0.62, 0.9, 1.5, 0.75, s * 1.05, { c: p.main, ry: s * 0.62, rz: -0.15, metal: 0.1 }); });
  if (f === 'east') P.part({ b: 0.6 }, g => { for (const s of [-1, 1]) g.beam([1.35, 0.98, s * 0.25], [0.25, 1.02, s * 1.55], 0.1, 6, { c: p.wood }); });
  if (f === 'rebel') { P.part({ b: 0.6 }, g => { tyre(g, 1.28, 1.02, 0.98, 0.42, 0.1); tyre(g, 0.98, 1.02, -1.18, 0.4, -0.1); tyre(g, 1.86, 0.34, -0.7, 0.42, 0.25, 0.3); g.box(0.05, 0.75, 1.3, -0.3, 0.6, -1.78, { ry: HP + 0.1, rz: 0.2, c: RUST, metal: 0.4, rough: 0.7 }); }); }
  P.scaffold(3.2, 3.2, 1.1).rubble(3.2, 3.2, [...p.bags, p.wood], 13, 0.34);
};

const bunker: Fn = (P, f, p) => {
  // Toprak kütlesi: arkada ve çatıda; önde ve yanlarda açık ateş şeridi.
  P.mound(-0.7, 0, 3.0, 3.0, 0.5, SOIL, { seg: 18, rings: 3, pow: 3.2 });
  P.part({ o: 0 }, g => g.box(4.4, 0.06, 4.3, 0.1, 0.42, 0, { c: 0x2a2219 }));
  const log = (g: GeoBuilder, a: [number, number, number], b: [number, number, number], r = 0.13) => { const c = new THREE.Color(p.wood).multiplyScalar(P.r.range(0.75, 1.12)); g.beam(a, b, r, 6, { c }); };
  const wallC = f === 'west' ? CONC : f === 'east' ? p.wood : 0x8c7a62;
  // ön duvar (parapet) + yan parapetler
  if (f === 'east') { for (let i = 0; i < 4; i++) P.part({ b: i === 3 ? 0.7 : 2 }, g => { log(g, [2.3, 0.15 + i * 0.23, -2.45], [2.3, 0.15 + i * 0.23, 2.45]); for (const s of [-1, 1]) log(g, [2.4, 0.15 + i * 0.23 + 0.1, s * 2.25], [-2.3, 0.15 + i * 0.23 + 0.1, s * 2.25]); }); }
  else if (f === 'west') { for (const s of [-1, 0, 1]) P.part({ b: s ? 0.8 : 2 }, g => { g.box(0.42, 1.0, 1.56, 2.3, 0.44, s * 1.6, { c: wallC, taper: [0.72, 1], shade: 0.35 }); g.box(0.44, 0.1, 1.5, 2.3, 0.52, s * 1.6, { c: 0x7b796f }); }); for (const s of [-1, 1]) for (const x of [-1.5, 0.35]) P.part({ b: x > 0 ? 0.9 : 2 }, g => g.box(1.8, 1.0, 0.4, x, 0.44, s * 2.25, { c: wallC, taper: [1, 0.72], shade: 0.35 })); }
  else { for (let i = 0; i < 5; i++) P.part({ b: i % 2 ? 0.7 : 2 }, g => g.box(0.4, 0.86 + P.r.range(-0.08, 0.16), 0.98, 2.3, 0.4, -2 + i, { c: i % 2 ? 0x7f5a47 : wallC, jitter: 0.06, shade: 0.35 })); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) P.part({ b: i === 3 ? 0.6 : 2 }, g => g.box(1.1, 0.86 + P.r.range(-0.1, 0.16), 0.38, -1.8 + i * 1.1, 0.4, s * 2.25, { c: i % 2 ? wallC : 0x7f5a47, jitter: 0.06, shade: 0.35 })); }
  P.bagWall(2.38, -2.3, 2.38, 2.3, 1, p.bags, { y: 0.92, H: 0.22, W: 0.42, gap: 0.12 });
  // arka oda ve çatı
  P.part({ o: 0.15 }, g => { g.box(2.5, 1.55, 3.0, -1.25, 0.75, 0, { c: wallC, shade: 0.4 }); g.box(0.1, 0.9, 1.1, -0.01, 0.95, 0, { c: DARK }); for (const s of [-1, 1]) g.box(0.8, 0.42, 0.08, -0.9, 1.05, s * 1.5, { c: DARK }); });
  P.part({ o: 0.3 }, g => { for (const z of [-2.15, 0, 2.15]) { log(g, [2.2, 0, z], [2.2, 1.55, z], 0.11); } for (const s of [-1, 1]) log(g, [0.35, 0, s * 2.2], [0.35, 1.6, s * 2.2], 0.11); });
  P.part({ o: 0.5, b: 0.8 }, g => { log(g, [2.2, 1.62, -2.6], [2.2, 1.62, 2.6], 0.14); });
  for (let i = 0; i < 5; i++) P.part({ o: 0.56 + i * 0.03, b: i % 2 ? 0.45 + i * 0.1 : 2 }, g => { const z = -1.9 + i * 0.95; log(g, [2.55, 1.72, z], [-2.2, 1.95, z * 0.92], 0.11); });
  const roofC = f === 'west' ? 0x6f6a4a : f === 'east' ? 0x575538 : 0x6a5c40;
  P.part({ o: 0.7 }, g => g.box(2.75, 0.18, 4.35, -1.0, 1.98, 0, { c: f === 'west' ? CONC : f === 'rebel' ? RUST : p.wood, metal: f === 'rebel' ? 0.3 : 0 }));
  P.mound(-1.05, 0, 1.75, 2.45, 0.42, roofC, { y: 2.06, o: 0.78, seg: 15, rings: 3, pow: 2.2 }); P.mound(-2.3, 0, 1.35, 2.5, 1.7, SOIL, { o: 0.4, seg: 14, rings: 4, pow: 1.5 });
  P.part({ o: 0.86, b: 0.6 }, g => { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.4 + i * 0.13; g.ball(0.16 + (i % 3) * 0.06, 0, -1.1 + Math.cos(a) * q * 0.9, 2.42 - q * 0.12, Math.sin(a) * q * 1.4, { c: i % 2 ? 0x6f7040 : 0x4f5a34, jitter: 0.06, sy: 0.6 }); } });
  if (f === 'west') P.part({ b: 0.6 }, g => { whip(g, -1.9, 2.3, -1.2, 2.0); g.cyl(0.09, 0.09, 0.6, 7, -1.8, 2.5, 1.1, { c: p.metal }); g.cyl(0.14, 0.14, 0.08, 7, -1.8, 2.84, 1.1, { c: p.metal }); });
  if (f === 'east') P.part({ b: 0.6 }, g => { g.cyl(0.1, 0.1, 0.75, 7, -1.7, 2.55, 1.0, { c: 0x2f302c, metal: 0.4 }); g.cyl(0.0, 0.17, 0.14, 7, -1.7, 3.0, 1.0, { c: 0x2f302c }); whip(g, -2, 2.2, -1.1, 1.7, 0.2); });
  if (f === 'rebel') P.part({ b: 0.6 }, g => { tyre(g, -0.4, 2.42, 1.5, 0.42); tyre(g, -1.7, 2.42, -1.6, 0.42); for (let i = 0; i < 4; i++) g.box(1.2, 0.04, 0.85, 1.25, 1.9 - i * 0.012, -1.75 + i * 1.1, { c: i % 2 ? RUST : SHEET, rz: -0.08, metal: 0.4, rough: 0.7, ry: 0.05 * i }); });
  P.part({ o: 0.88 }, g => g.box(0.05, 0.16, 1.5, 2.36, 1.62, 0, { paint: 1, c: 0x999999 }));
  P.scaffold(5.2, 4.8, 2.0).rubble(5, 4.8, [wallC, p.wood, SOIL], 20, 0.5);
};

const dronehub: Fn = (P, f, p) => {
  P.mound(0, 0, 2.7, 2.5, 0.08, SOIL, { seg: 14, rings: 2, pow: 3 });
  for (let i = 0; i < 6; i++) P.part({ o: 0.02 + i * 0.02 }, g => g.box(4.3, 0.09, 0.6, 0, 0.1, -1.65 + i * 0.66, { c: new THREE.Color(p.wood).multiplyScalar(P.r.range(0.8, 1.15)) }));
  // katapult: iki eğimli ray, üstünde 2×3 dron
  P.part({ o: 0.3, b: 2 }, g => { for (const z of [-1.35, -0.55, 0.25]) { g.beam([-0.3, 0.42, z], [2.15, 1.18, z], 0.04, 4, { c: p.metal, metal: 0.5, rough: 0.5 }); } g.beam([1.7, 0.1, -1.45], [1.7, 1.05, -1.45], 0.045, 4, { c: p.metal, metal: 0.5 }); g.beam([1.7, 0.1, 0.35], [1.7, 1.05, 0.35], 0.045, 4, { c: p.metal, metal: 0.5 }); g.beam([0, 0.1, -1.45], [0, 0.52, -1.45], 0.045, 4, { c: p.metal }); g.beam([0, 0.1, 0.35], [0, 0.52, 0.35], 0.045, 4, { c: p.metal }); for (const x of [0.2, 1.0, 1.8]) g.beam([x, 0.36 + (x + 0.3) * 0.31, -1.5], [x, 0.36 + (x + 0.3) * 0.31, 0.4], 0.035, 4, { c: p.dark }); });
  let n = 0; for (const x of [1.75, 1.0, 0.25]) for (const z of [-0.95, -0.12]) { const y = 0.6 + (x + 0.3) * 0.31, i = n++; P.part({ c: i, o: 0.7 + i * 0.02 }, g => drone(g, x, y, z, 0, 0.3, f, 1.2)); }
  // operatör masası, ekranlar
  P.part({ o: 0.45, b: 0.9 }, g => { g.box(0.7, 0.06, 1.7, -1.35, 0.86, -0.7, { c: p.wood }); for (const z of [-1.4, 0]) g.box(0.6, 0.76, 0.06, -1.35, 0.48, z, { c: p.wood }); g.box(0.45, 0.42, 0.5, -1.4, 0.33, -0.9, { c: 0x3a3d3c }); });
  for (const z of [-1.2, -0.65, -0.1]) P.part({ o: 0.6, k: K.solid, b: 0.6 + z * 0.2 }, g => g.box(0.07, 0.38, 0.48, -1.5, 1.1, z, { c: 0x1b1d1f, rz: -0.1 }));
  for (const z of [-1.2, -0.65, -0.1]) P.part({ o: 0.66, k: K.screen, b: 0.55 + z * 0.2 }, g => g.box(0.02, 0.31, 0.41, -1.455, 1.1, z, { c: f === 'rebel' ? 0xf0b860 : 0x7fd0e0, emis: 0.7, rough: 0.3, rz: -0.1 }));
  P.part({ o: 0.4 }, g => { g.box(0.42, 0.06, 0.42, -0.75, 0.55, -0.7, { c: p.dark }); g.box(0.06, 0.4, 0.06, -0.75, 0.35, -0.7, { c: p.dark }); });
  // anten direği
  P.part({ o: 0.6, b: 0.75 }, g => { lattice(g, -1.7, 1.35, 0.1, 4.0, 0.2, p.metal, 6); g.beam([-1.7, 3.3, 1.35], [-0.6, 0.1, 1.9], 0.012, 3, { c: 0x222222 }); g.beam([-1.7, 3.3, 1.35], [-2.2, 0.1, 0.3], 0.012, 3, { c: 0x222222 }); });
  P.part({ o: 0.86, b: 0.6, k: K.spin, piv: [-1.7, 4.0, 1.35] }, g => { g.box(0.09, 0.62, 0.34, -1.52, 3.85, 1.35, { c: 0xc4c2b4, rough: 0.6 }); g.box(0.09, 0.5, 0.28, -1.86, 3.9, 1.35, { c: 0xb6b4a6, rough: 0.6 }); g.beam([-1.7, 3.9, 1.35], [-1.7, 4.75, 1.35], 0.02, 3, { c: 0x202020 }); }); lamp(P, -1.7, 4.12, 1.35, 0xff3b24, 0.07);
  P.crate(0.2, 0.15, 1.35, 0.08, 0.95, 0.42, 0.55, p.crate, true, { b: 0.7 }); P.crate(0.15, 0.57, 1.36, -0.12, 0.85, 0.36, 0.5, p.crate, false, { b: 0.4 }); P.crate(1.25, 0.15, 1.45, 0.4, 0.7, 0.4, 0.5, p.crate, false, { b: 0.5 });
  P.part({ o: 0.5, b: 0.9 }, g => { g.box(0.75, 0.5, 0.5, -0.75, 0.4, 1.55, { c: f === 'rebel' ? 0x8a3a28 : p.metal, rough: 0.6 }); g.cyl(0.05, 0.05, 0.4, 6, -0.5, 0.8, 1.5, { c: 0x222222 }); });
  camoNet(P, -2.35, -2.05, 0.35, 2.0, (u, v) => 2.35 + 0.35 * u - 0.5 * Math.pow(Math.abs(v - 0.5) * 2, 2) - 0.25 * Math.sin(u * 3.14) - (u < 0.01 ? 0.7 : 0), p, [[0.02, 0.03], [0.02, 0.97], [1, 0.03], [1, 0.97], [1, 0.5]], 7);
  P.part({ o: 0.8, b: 0.5 }, g => g.box(0.05, 0.24, 1.2, 2.2, 0.55, -0.55, { paint: 1, c: 0x999999 }));
  P.scaffold(4.2, 3.8, 2.3).rubble(4, 3.8, [p.wood, p.metal, 0x2e2e2e], 14, 0.34);
};

const jammer: Fn = (P, f, p) => {
  P.mound(0, 0, 1.4, 1.35, 0.07, SOIL, { seg: 12, rings: 2, pow: 3 });
  P.part({ o: 0.05 }, g => { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beam([x * 0.35, 0.5, z * 0.35], [x * 1.12, 0.06, z * 1.12], 0.05, 4, { c: p.metal, metal: 0.4 }); g.box(0.34, 0.07, 0.34, x * 1.12, 0.05, z * 1.12, { c: 0x3a3b38 }); } });
  if (f === 'rebel') P.part({ o: 0.15, b: 2 }, g => { g.box(1.3, 0.12, 1.1, 0, 0.42, 0, { c: p.wood }); g.box(0.5, 0.42, 0.36, -0.3, 0.68, 0.28, { c: 0x222326 }); g.box(0.5, 0.42, 0.36, -0.3, 0.68, -0.18, { c: 0x2a2b2e }); g.box(0.42, 0.5, 0.6, 0.38, 0.72, 0.1, { c: RUST, jitter: 0.03 }); });
  else P.part({ o: 0.15, b: 2 }, g => { g.box(1.5, 0.78, 1.15, 0, 0.72, 0, { c: p.main, shade: 0.35, taper: [0.94, 0.94] }); g.box(0.06, 0.5, 0.8, 0.74, 0.74, 0, { c: p.dark }); for (let i = 0; i < 4; i++) g.box(0.07, 0.04, 0.7, 0.77, 0.58 + i * 0.1, 0, { c: 0x22231f }); g.box(0.5, 0.3, 0.7, -0.45, 1.24, 0, { c: p.dark }); });
  P.part({ o: 0.3, k: K.screen }, g => g.box(0.02, 0.18, 0.26, f === 'rebel' ? 0.6 : 0.78, f === 'rebel' ? 0.82 : 0.98, 0.32, { c: f === 'rebel' ? 0xf0b860 : 0x7fe0b0, emis: 0.8, rz: 0.05 }));
  P.part({ o: 0.28 }, g => { g.cyl(0.12, 0.15, 1.7, 8, 0, 1.75, 0, { c: p.metal, metal: 0.4, rough: 0.5 }); g.cyl(0.16, 0.16, 0.1, 8, 0, 2.6, 0, { c: p.dark }); });
  P.part({ o: 0.45, b: 0.9 }, g => { g.cyl(0.085, 0.085, 1.4, 8, 0, 3.3, 0, { c: p.metal, metal: 0.5, rough: 0.45 }); g.cyl(0.12, 0.12, 0.08, 8, 0, 3.98, 0, { c: p.dark }); });
  P.part({ o: 0.6, b: 0.75 }, g => { g.cyl(0.055, 0.055, 0.9, 7, 0, 4.4, 0, { c: p.metal, metal: 0.5, rough: 0.4 }); for (const a of [0.6, 2.7, 4.8]) g.beam([0, 3.95, 0], [Math.cos(a) * 1.5, 0.05, Math.sin(a) * 1.5], 0.012, 3, { c: 0x26262a }); });
  P.part({ o: 0.86, b: 0.6, k: K.spin, piv: [0, 4.6, 0] }, g => {
    if (f === 'west') for (let i = 0; i < 4; i++) { const a = i * HP; g.push(0, 4.75, 0, a); g.box(0.09, 0.86, 0.46, 0.42, 0, 0, { c: 0xb8b59f, rough: 0.6 }); g.box(0.1, 0.12, 0.47, 0.425, 0.2, 0, { paint: 1, c: 0x999999 }); g.box(0.4, 0.05, 0.05, 0.2, 0, 0, { c: 0x303230 }); g.pop(); }
    else if (f === 'east') { for (const s of [-1, 1]) { g.push(0, 4.75, 0, s > 0 ? 0 : Math.PI); g.cyl(0.52, 0.2, 0.2, 10, 0.4, 0, 0, { rz: -HP, c: 0x8d917e, rough: 0.6 }); g.cyl(0.4, 0.4, 0.02, 10, 0.49, 0, 0, { rz: -HP, c: 0x3a3d34 }); g.beam([0.4, 0, 0], [0.8, 0, 0], 0.03, 4, { c: 0x222222 }); g.pop(); } g.box(0.1, 0.14, 0.9, 0, 5.3, 0, { paint: 1, c: 0x999999 }); }
    else { for (const s of [-1, 1]) { g.beam([0, 4.7 + s * 0.22, 0], [s * 1.0, 4.76 + s * 0.22, 0], 0.025, 4, { c: 0x9a9a92, metal: 0.5 }); for (let i = 1; i < 6; i++) g.beam([s * i * 0.18, 4.7 + s * 0.22, -0.36 + i * 0.035], [s * i * 0.18, 4.7 + s * 0.22, 0.36 - i * 0.035], 0.016, 3, { c: 0x9a9a92, metal: 0.5 }); } g.box(0.2, 0.2, 0.2, 0, 4.72, 0, { paint: 1, c: 0x999999 }); }
    g.beam([0, 4.7, 0], [0, 5.5, 0], 0.025, 4, { c: 0x202122 });
  });
  lamp(P, 0, 5.54, 0, 0xff3b24, 0.1); lamp(P, f === 'rebel' ? 0.3 : -0.45, f === 'rebel' ? 1.02 : 1.45, f === 'rebel' ? -0.05 : 0.2, 0xffa030, 0.05);
  P.part({ o: 0.4, b: 0.8 }, g => { g.box(0.62, 0.42, 0.42, -1.0, 0.25, 0.75, { c: f === 'rebel' ? 0x8a3a28 : p.dark }); g.beam([-0.8, 0.3, 0.7], [-0.4, 0.45, 0.4], 0.03, 4, { c: 0x161616 }); });
  P.scaffold(1.7, 1.7, 2.6).rubble(2, 2, [p.main, p.metal, 0x2b2b2b], 9, 0.28);
};

const ammo: Fn = (P, f, p) => {
  P.mound(0, 0, 1.95, 1.6, 0.06, SOIL, { seg: 12, rings: 2, pow: 3 });
  for (const x of [-0.85, 0.35]) P.part({ o: 0.03 }, g => { for (let i = 0; i < 4; i++) g.box(1.15, 0.04, 0.2, x, 0.15, -0.85 + i * 0.5, { c: 0xa08258 }); for (const z of [-0.8, 0, 0.7]) g.box(1.1, 0.1, 0.1, x, 0.08, z, { c: 0x7d6342 }); });
  // stok: önce üst/ön sandıklar gider
  const spot: [number, number, number, number, number][] = [[-0.95, 0.17, -0.6, 0.05, 0.0], [-0.95, 0.17, 0.25, -0.03, 0.02], [0.3, 0.17, -0.6, 0.02, 0.12], [0.3, 0.17, 0.25, 0.06, 0.28], [-0.95, 0.63, -0.6, -0.04, 0.2], [-0.95, 0.63, 0.25, 0.06, 0.4], [0.3, 0.63, -0.55, 0.08, 0.5], [0.3, 0.63, 0.22, -0.05, 0.62], [-0.9, 1.09, -0.5, 0.12, 0.72], [-0.1, 1.09, -0.45, -0.1, 0.84]];
  spot.forEach(([x, y, z, ry, c], i) => P.crate(x, y, z, ry, 1.08, 0.45, 0.74, i % 3 === 1 ? new THREE.Color(p.crate).multiplyScalar(1.25) : p.crate, i % 2 === 0, { c, b: 0.35 + (i * 0.37) % 0.6 }));
  // ön sıra: dik duran mermiler
  for (let i = 0; i < 7; i++) P.part({ c: 0.1 + i * 0.12, b: 0.3 + i * 0.1, o: 0.75 }, g => { const x = 1.2 + (i % 2) * 0.24, z = -0.85 + i * 0.25; g.cyl(0.085, 0.085, 0.5, 8, x, 0.32, z, { c: 0x5b5d3a, rough: 0.55, metal: 0.2 }); g.cyl(0.0, 0.085, 0.26, 8, x, 0.7, z, { c: 0x4a4c33, rough: 0.5 }); g.cyl(0.09, 0.09, 0.05, 8, x, 0.5, z, { c: 0xb08a38, metal: 0.7, rough: 0.35 }); });
  P.sheet((u, v) => { const x = -1.62 + u * 1.55, e = Math.abs(v - 0.5) * 2; const top = 1.62 - (u > 0.75 ? 0.08 : 0) + Math.sin(u * 9 + v * 13) * 0.035; const y = u < 0.12 ? 0.35 + u * 6 : e > 0.8 ? top - (e - 0.8) * 4.2 : top; return [x, y, -1.12 + v * 1.95]; }, 6, 7, f === 'rebel' ? 0x56625f : p.tarp, { o: 0.88, b: 0.5, vary: 0.12 });
  P.bagWall(-1.55, 1.2, 0.9, 1.2, f === 'rebel' ? 1 : 2, p.bags, { gap: 0.1 });
  P.part({ o: 0.7 }, g => { g.beam([1.45, 0, 1.1], [1.45, 1.35, 1.1], 0.03, 4, { c: p.wood }); g.box(0.04, 0.36, 0.5, 1.48, 1.2, 1.1, { paint: 1, c: 0x999999 }); g.box(0.05, 0.12, 0.3, 1.49, 1.2, 1.1, { c: 0x20201c }); });
  if (f === 'rebel') P.part({ b: 0.7 }, g => { barrel(g, 1.35, 0.95, 0x4a5557); });
  P.scaffold(2.9, 2.3, 1.5).rubble(2.9, 2.3, [p.crate, 0x4c3d2a, 0x2b2622], 12, 0.32);
};

const tunnel: Fn = (P, _f, p) => {
  P.mound(0, 0, 2.05, 1.95, 0.5, SOIL, { seg: 17, rings: 3, hole: 0.44, pow: 1.6, o: 0.02 }); P.mound(-1.55, 0.7, 0.95, 1.2, 0.62, SOIL2, { seg: 11, rings: 3, o: 0.05 });
  const s = 0.86; P.part({ o: 0.1, k: K.shaft, piv: [0, 0.44, 0] }, g => g.box(s * 2, 0.01, s * 2, 0, 0.44, 0, { c: 0x4a3a28 }));
  for (let l = 0; l < 2; l++) P.part({ o: 0.3 + l * 0.2 }, g => { const y = 0.36 + l * 0.17, q = s + 0.09, e = q + 0.24; for (const k of [-1, 1]) { g.beam([-e, y, k * q], [e, y, k * q], 0.1, 6, { c: new THREE.Color(p.wood).multiplyScalar(1 + k * 0.1) }); g.beam([k * q, y + 0.05, -e], [k * q, y + 0.05, e], 0.1, 6, { c: new THREE.Color(p.wood).multiplyScalar(1.05 - k * 0.12) }); } });
  P.part({ o: 0.7, b: 0.8 }, g => { for (const z of [-0.24, 0.24]) g.beam([-0.62, 0.2, z], [-0.86, 1.32, z], 0.04, 5, { c: 0x8a6d47 }); for (let i = 0; i < 4; i++) g.beam([-0.67 - i * 0.055, 0.45 + i * 0.24, -0.26], [-0.67 - i * 0.055, 0.45 + i * 0.24, 0.26], 0.03, 4, { c: 0x9a7a4c }); });
  // gizleme kapağı: arkaya yaslanmış, üstü çalı/ağ
  P.part({ o: 0.8, b: 0.6 }, g => { g.push(-1.18, 0.55, -0.15, 0, 0, 0.75); for (let i = 0; i < 5; i++) g.box(0.07, 1.5, 0.32, 0, 0.7, -0.68 + i * 0.34, { c: new THREE.Color(p.wood).multiplyScalar(0.85 + (i % 2) * 0.2) }); for (const y of [0.25, 1.15]) g.box(0.09, 0.12, 1.7, 0.07, y, 0, { c: 0x4d3a28 }); g.pop(); });
  P.part({ o: 0.86, b: 0.5 }, g => { for (let i = 0; i < 12; i++) { const a = i * 2.4; g.ball(0.17 + (i % 3) * 0.06, 0, -1.75 - (i % 4) * 0.16 + Math.cos(a) * 0.15, 0.72 + (i % 5) * 0.17, -0.85 + (i / 11) * 1.5, { c: [0x6f7040, 0x5d6238, 0x7d7a48][i % 3], jitter: 0.08, sy: 0.7 }); } });
  P.bagWall(-0.8, 1.35, 1.1, 1.35, 2, p.bags, { gap: 0.15 }); P.bagWall(-0.6, -1.35, 0.9, -1.35, 1, p.bags, { gap: 0.15 });
  P.part({ o: 0.85 }, g => { g.beam([1.0, 0.1, 0.98], [1.0, 1.5, 0.98], 0.03, 4, { c: p.wood }); g.box(0.03, 0.18, 0.5, 1.0, 1.36, 0.78, { paint: 1, c: 0x999999 }); }); P.part({ k: K.screen, o: 0.88 }, g => g.ball(0.06, 0, 0.98, 1.12, 0.92, { c: 0xffb860, emis: 1.3 }));
  P.scaffold(2.5, 2.5, 1.2).rubble(2.6, 2.6, [p.wood, SOIL, SOIL2], 14, 0.36);
};

const cache: Fn = (P, f, p) => {
  P.mound(0, 0, 2.0, 2.0, 0.08, SOIL, { seg: 13, rings: 2, pow: 3 });
  P.part({ o: 0 }, g => { for (let i = 0; i < 5; i++) g.box(2.9, 0.08, 0.5, 0, 0.09, -1.16 + i * 0.58, { c: 0x7b6243 }); });
  P.crate(-0.8, 0.13, -0.75, 0.03, 1.5, 0.5, 0.7, p.crate, true); P.crate(-0.75, 0.13, 0.15, -0.04, 1.5, 0.5, 0.7, p.crate, false); P.crate(-0.8, 0.63, -0.7, -0.06, 1.45, 0.45, 0.66, p.crate, false, { b: 0.7 }); P.crate(-0.8, 0.13, 1.0, 0.05, 1.3, 0.62, 0.72, p.dark, true); P.crate(-0.7, 0.75, 0.95, 0.12, 1.2, 0.42, 0.62, p.crate, false, { b: 0.55 }); P.crate(-0.9, 1.08, -0.66, 0.1, 1.2, 0.4, 0.6, p.crate, true, { b: 0.45 });
  // açık silah sandığı
  P.part({ o: 0.3 }, g => { g.push(0.75, 0.13, -0.5, 0.12); g.box(0.78, 0.36, 1.5, 0, 0.18, 0, { c: p.crate, shade: 0.3 }); g.box(0.66, 0.04, 1.38, 0, 0.35, 0, { c: 0x1d1912 }); g.box(0.07, 0.78, 1.5, -0.44, 0.7, 0, { c: p.crate, rz: 0.2 }); for (let i = 0; i < 4; i++) { const x = -0.22 + i * 0.15; g.box(0.05, 0.07, 0.95, x, 0.41, 0.05, { c: 0x26282a, metal: 0.5, rough: 0.45 }); g.box(0.055, 0.09, 0.3, x, 0.41, -0.48, { c: 0x6b4a2c }); } g.pop(); });
  // roket boruları
  P.part({ o: 0.4, b: 0.6 }, g => { for (let i = 0; i < 5; i++) { const y = 0.24 + (i > 2 ? 0.2 : 0), x = 0.55 + (i % 3) * 0.24 + (i > 2 ? 0.12 : 0); g.cyl(0.1, 0.1, 1.25, 8, x, y, 0.85, { rx: HP, c: 0x565c3a }); g.cyl(0.115, 0.115, 0.1, 8, x, y, 1.42, { rx: HP, c: 0x2c2e25 }); g.cyl(0.115, 0.115, 0.1, 8, x, y, 0.3, { rx: HP, c: 0x2c2e25 }); } });
  P.part({ o: 0.5, b: 0.5 }, g => { for (let i = 0; i < 3; i++) g.beam([-0.02 + i * 0.1, 0.15, -1.32], [-0.12 + i * 0.1, 1.15, -1.2], 0.03, 4, { c: 0x26282a, metal: 0.5 }); barrel(g, 1.2, -1.35, f === 'east' ? 0x44503c : 0x5a5038); });
  camoNet(P, -1.75, -1.6, 0.35, 1.6, (u, v) => 2.15 - 0.45 * Math.pow(Math.abs(v - 0.5) * 2, 2) - (u < 0.01 ? 1.2 : 0) + 0.15 * u, p, [[0.2, 0.03], [0.2, 0.97], [1, 0.03], [1, 0.97]], 6);
  P.part({ o: 0.88 }, g => { g.beam([1.42, 0, 1.42], [1.42, 2.0, 1.42], 0.035, 4, { c: p.wood }); g.box(0.04, 0.4, 0.7, 1.42, 1.78, 1.08, { paint: 1, c: 0x999999 }); });
  P.scaffold(2.9, 2.9, 1.7).rubble(3, 3, [p.crate, 0x3a2f22, 0x25211d], 15, 0.36);
};

// --------------------------------------------------------------------------------- karargâhlar
function hqPad(P: Parts, c: number, slab: boolean): void { P.mound(0, 0, 6.9, 5.9, 0.2, slab ? SOIL : c, { seg: 30, rings: 4, pow: 9, sq: true }); if (slab) P.part({ o: 0 }, g => g.box(11.4, 0.5, 9.4, 0, 0.0, 0, { c, jitter: 0.05 })); }
function container(P: Parts, x: number, y: number, z: number, ry: number, L: number, W: number, H: number, c: number, o: number, win: number[], b = 2): void {
  P.part({ o, b }, g => {
    const C = new THREE.Color(c), D = C.clone().multiplyScalar(0.74); g.push(x, y, z, ry); g.box(L, H, W, 0, H / 2 + 0.08, 0, { c: C, shade: 0.3, rough: 0.7 });
    for (const s of [-1, 1]) { const n = Math.round(L / 0.62); for (let i = 0; i <= n; i++) { const q = -L / 2 + 0.08 + i * (L - 0.16) / n; g.box(0.12, H * 0.86, 0.08, q, H / 2 + 0.08, s * W / 2, { c: D }); } g.box(L + 0.06, 0.16, 0.14, 0, H + 0.02, s * W / 2, { c: D }); g.box(L + 0.06, 0.16, 0.14, 0, 0.12, s * W / 2, { c: D }); g.box(0.14, 0.16, W + 0.1, s * L / 2, H + 0.02, 0, { c: D }); g.box(0.16, H, 0.16, s * L / 2, H / 2 + 0.08, W / 2, { c: D }); g.box(0.16, H, 0.16, s * L / 2, H / 2 + 0.08, -W / 2, { c: D }); }
    for (let i = 0; i < 4; i++) g.box(L * 0.2, 0.05, W * 0.86, -L * 0.36 + i * L * 0.24, H + 0.09, 0, { c: C.clone().multiplyScalar(0.9) });
    g.box(L * 0.5, 0.22, W + 0.13, L * 0.12, H * 0.8, 0, { paint: 1, c: 0x999999, rough: 0.7 });
    for (const w of win) { g.box(0.8, 0.5, 0.06, w, H * 0.6, W / 2 + 0.05, { c: D }); g.box(0.64, 0.36, 0.08, w, H * 0.6, W / 2 + 0.06, { c: 0xffd591, emis: 0.55, rough: 0.3 }); } g.pop();
  });
}
const hqWest: Fn = (P, f, p) => {
  hqPad(P, 0x7f7869, true);
  P.part({ o: 0.03 }, g => { for (let i = 0; i < 7; i++) g.box(0.9, 0.06, 1.7, 5.2 - i * 0.98, 0.18, 0.2, { c: i % 2 ? 0x8d7650 : 0x7d6847, ry: 0.02 * (i % 3) }); });
  container(P, -2.2, 0.15, -3.2, 0, 6.6, 2.6, 2.5, p.main, 0.1, [-1.8, 0.2]); container(P, -4.4, 0.15, 1.5, HP, 5.6, 2.5, 2.5, p.dark, 0.2, [-1.2, 1.1]);
  container(P, -3.7, 2.75, -3.1, 0, 3.5, 2.4, 2.2, 0x9a946f, 0.55, [-0.8, 0.5], 0.8);
  P.part({ o: 0.5, b: 0.8 }, g => { g.box(0.85, 1.9, 0.08, 0.35, 1.15, -1.86, { c: 0x4b4a36 }); g.box(0.95, 0.12, 0.9, 0.35, 0.28, -1.4, { c: 0x5d5f55 }); for (let i = 0; i < 7; i++) g.box(0.7, 0.05, 0.24, -1.3 + 0.0, 0.45 + i * 0.37, -1.65 + 0.0 - i * 0.0, { c: 0x5d5f55 }); g.beam([-1.62, 0.2, -1.62], [-1.62, 3.6, -1.72], 0.035, 4, { c: 0x5d5f55 }); g.beam([-0.98, 0.2, -1.62], [-0.98, 3.6, -1.72], 0.035, 4, { c: 0x5d5f55 }); for (const x of [-1.9, 0.9]) g.beam([x, 2.8, -1.95], [x, 3.65, -1.95], 0.03, 4, { c: 0x5d5f55 }); g.beam([-1.9, 3.6, -1.95], [1.05, 3.6, -1.95], 0.03, 4, { c: 0x5d5f55 }); g.beam([1.05, 3.6, -1.95], [1.05, 3.6, -4.4], 0.03, 4, { c: 0x5d5f55 }); g.beam([1.05, 2.8, -4.4], [1.05, 3.6, -4.4], 0.03, 4, { c: 0x5d5f55 }); });
  P.part({ o: 0.45, b: 0.7 }, g => { for (const [x, y, z] of [[0.3, 2.95, -3.6], [-4.4, 2.95, 2.9]]) { g.box(1.1, 0.6, 0.9, x, y + 0.1, z, { c: 0xa9a68f }); g.cyl(0.32, 0.32, 0.06, 10, x, y + 0.42, z, { c: 0x2c2d2a }); } });
  // yarım kemer çadır
  const arc = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.max(0, Math.sin(a) * r * 1.12)];
  P.part({ o: 0.3 }, g => { const n = 7, L = 5.4, R = 2.05; for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI, a1 = (i + 1) / n * Math.PI, [z0, y0] = arc(a0, R), [z1, y1] = arc(a1, R), l = Math.hypot(z1 - z0, y1 - y0) + 0.05; g.box(L, 0.07, l, 1.4, 0.15 + (y0 + y1) / 2, 2.35 + (z0 + z1) / 2, { rx: -Math.atan2(y1 - y0, z1 - z0), c: i % 2 ? 0x9f976f : 0x948c66, rough: 0.95 }); } });
  P.part({ o: 0.42 }, g => { const n = 7, R = 2.12; for (const x of [-1.3, 0.05, 1.4, 2.75, 4.1]) for (let i = 0; i < n; i++) { const [z0, y0] = arc(i / n * Math.PI, R), [z1, y1] = arc((i + 1) / n * Math.PI, R); g.beam([x, 0.15 + y0, 2.35 + z0], [x, 0.15 + y1, 2.35 + z1], 0.055, 4, { c: 0x6c6a49 }); } for (const s of [1.4 + 2.62, 1.4 - 2.62]) g.extrude(Array.from({ length: 9 }, (_, i) => { const [z, y] = arc(i / 8 * Math.PI, 1.98); return [z, y] as [number, number]; }), 0.06, s, 0.15, 2.35, { ry: HP, c: 0x8a835f }); g.box(0.1, 1.9, 1.3, 4.05, 1.1, 2.35, { c: 0x17140f }); g.box(0.12, 0.9, 1.0, 4.06, 0.75, 2.35, { c: 0xffc878, emis: 0.22 }); g.box(1.6, 0.08, 0.5, 1.4, 2.5, 2.35, { paint: 1, c: 0x999999 }); });
  // hesco duvarı
  for (const [x, z] of [[5.3, -4.1], [5.3, -3.0], [5.3, -1.9], [5.3, 4.4], [4.2, -4.5], [3.1, -4.6], [-5.6, 4.6], [-4.5, 4.75]] as [number, number][]) P.part({ b: 0.5 + P.r.next(), o: 0.1 + P.r.next() * 0.2 }, g => { g.box(1.04, 1.15, 1.0, x, 0.65, z, { c: 0xa3946e, jitter: 0.05, shade: 0.35 }); g.ball(0.5, 1, x, 1.14, z, { c: SOIL, sy: 0.36, jitter: 0.06 }); for (const y of [0.35, 0.75, 1.12]) g.box(1.08, 0.03, 1.04, x, y, z, { c: 0x5a5a52, metal: 0.4 }); for (const s of [-0.26, 0.26]) { g.box(1.08, 1.1, 0.03, x, 0.66, z + s, { c: 0x5a5a52, metal: 0.4 }); g.box(0.03, 1.1, 1.04, x + s, 0.66, z, { c: 0x5a5a52, metal: 0.4 }); } });
  P.part({ o: 0.5, b: 0.85 }, g => { lattice(g, -5.3, -4.4, 0.1, 9, 0.3, 0xb9b7ad, 11); for (const [x, z] of [[-3, -4.8], [-5.6, -2], [-5.8, -4.9]]) g.beam([-5.3, 7.4, -4.4], [x, 0.2, z], 0.014, 3, { c: 0x26262a }); g.box(0.12, 1.0, 0.34, -5.05, 8.0, -4.4, { c: 0xd0cec2 }); g.box(0.34, 1.0, 0.12, -5.3, 7.6, -4.12, { c: 0xd0cec2 }); g.cyl(0.3, 0.12, 0.12, 9, -5.0, 6.4, -4.2, { rz: -HP, c: 0xd0cec2 }); }); lamp(P, -5.3, 9.1, -4.4, 0xff3b24, 0.12);
  P.part({ o: 0.75, b: 0.6, k: K.spin, piv: [-4.6, 5.2, -3.1] }, g => { g.cyl(0.07, 0.09, 0.5, 7, -4.6, 5.25, -3.1, { c: 0x4a4b46 }); g.push(-4.6, 5.65, -3.1, 0, 0, 0.12); g.box(0.12, 0.5, 1.7, 0.1, 0.05, 0, { c: 0xb8b6a4 }); g.box(0.2, 0.12, 0.2, -0.1, 0, 0, { c: 0x4a4b46 }); g.pop(); });
  P.part({ o: 0.72, b: 0.55 }, g => { g.push(-2.75, 5.1, -3.3, 0.7, 0, 0.75); g.cyl(0.75, 0.12, 0.24, 12, 0, 0.35, 0, { c: 0xcac8ba, rough: 0.6 }); g.beam([0, 0.4, 0], [0, 0.95, 0], 0.03, 4, { c: 0x333333 }); g.pop(); g.cyl(0.08, 0.12, 0.5, 6, -2.75, 5.15, -3.3, { c: 0x4a4b46 }); });
  P.part({ o: 0.3, b: 0.8 }, g => { g.box(2.0, 1.15, 1.1, 3.4, 0.85, -3.15, { c: 0x6c6a49, shade: 0.3 }); for (let i = 0; i < 5; i++) g.box(0.06, 0.7, 0.9, 2.55 + i * 0.13 + 1.9, 0.9, -3.15, { c: 0x2c2d26 }); g.cyl(0.08, 0.08, 0.9, 7, 2.8, 1.75, -3.35, { c: 0x2b2b28 }); g.box(1.2, 0.2, 1.14, 3.3, 1.3, -3.15, { paint: 1, c: 0x999999 }); barrel(g, 2.0, -3.6, 0x6c6a49, 0.15); barrel(g, 1.95, -2.9, 0x7a6b3a, 0.15); });
  P.crate(2.7, 0.15, -1.55, 0.2, 1.2, 0.5, 0.7, p.crate, true, { b: 0.7 }); P.crate(2.75, 0.65, -1.5, -0.1, 1.0, 0.45, 0.6, p.crate, false, { b: 0.45 }); P.crate(-1.7, 0.15, 1.2, 1.4, 1.2, 0.5, 0.7, p.crate, false); P.crate(-1.6, 0.15, 2.4, 1.6, 1.2, 0.5, 0.7, p.crate, true);
  P.rubble(10.5, 9, [p.main, p.dark, 0x5d5f55, SOIL], 34, 0.7);
};
const hqEast: Fn = (P, f, p) => {
  hqPad(P, 0x665842, false);
  // komuta aracı: sekiz tekerli, yüksek kasa
  const cx = -1.2, cz = -1.5;
  P.part({ o: 0.1 }, g => { g.push(cx, 0.15, cz); for (const s of [-1, 1]) for (const x of [-2.5, -0.95, 0.85, 2.3]) { g.cyl(0.58, 0.58, 0.42, 12, x, 0.58, s * 1.32, { rx: HP, c: 0x1c1c1a, rough: 0.95 }); g.cyl(0.28, 0.28, 0.45, 8, x, 0.58, s * 1.33, { rx: HP, c: p.dark }); } g.pop(); });
  P.part({ o: 0.2 }, g => { g.push(cx, 0.15, cz); g.extrude([[-3.5, 0.95], [-3.4, 1.7], [2.4, 1.7], [3.5, 1.25], [3.6, 0.95], [2.9, 0.55], [-3.1, 0.55]], 2.75, 0, 0, 0, { c: p.main, bevel: 0.07, shade: 0.35 }); g.box(1.3, 0.05, 2.3, 2.35, 1.72, 0, { c: p.dark, rz: -0.2 }); for (const s of [-1, 1]) { g.cyl(0.12, 0.12, 0.1, 8, 3.42, 1.22, s * 0.95, { rz: HP, c: 0xe8dfc0, emis: 0.12 }); g.box(6.6, 0.12, 0.34, -0.1, 1.24, s * 1.5, { c: p.dark }); } g.pop(); });
  P.part({ o: 0.34 }, g => { g.push(cx, 0.15, cz); g.box(4.5, 1.35, 2.65, -1.1, 2.35, 0, { c: p.main, taper: [0.96, 0.88], shade: 0.25 }); g.box(0.9, 0.5, 2.0, 1.4, 1.98, 0, { c: p.dark, taper: [0.7, 0.9] }); for (const s of [-1, 1]) { g.box(3.6, 0.34, 0.06, -1.1, 2.5, s * 1.31, { paint: 1, c: 0x999999 }); for (const x of [-2.4, -1.0, 0.3]) g.cyl(0.16, 0.16, 0.12, 8, x, 2.02, s * 1.33, { rx: HP, c: 0x22261c }); } for (const x of [-2.3, -0.2]) g.cyl(0.36, 0.4, 0.12, 9, x, 3.08, 0.5, { c: p.dark }); g.box(1.0, 0.3, 0.8, -1.5, 3.15, -0.6, { c: p.dark }); for (const x of [0.6, 0.6]) g.box(0.24, 0.24, 0.3, x, 3.1, -0.5, { c: 0x20241c }); g.pop(); });
  P.part({ o: 0.6, b: 0.7 }, g => { whip(g, cx + 0.8, 3.1, cz + 1.05, 3.4, 0.25); whip(g, cx - 3.1, 3.1, cz - 1.05, 3.8, -0.3); whip(g, cx - 3.1, 3.1, cz + 1.05, 3.0, -0.2); });
  P.part({ o: 0.62, b: 0.8 }, g => { g.cyl(0.13, 0.16, 3.0, 8, cx - 1.7, 4.6, cz - 0.6, { c: p.metal, metal: 0.4 }); g.cyl(0.09, 0.09, 2.6, 8, cx - 1.7, 7.2, cz - 0.6, { c: p.metal, metal: 0.4 }); g.cyl(0.17, 0.17, 0.12, 8, cx - 1.7, 6.05, cz - 0.6, { c: p.dark }); for (const [x, z] of [[-6, -4.6], [0.8, -4.8], [-3, 3.5]]) g.beam([cx - 1.7, 6.1, cz - 0.6], [x, 0.1, z], 0.014, 3, { c: 0x202020 }); });
  P.part({ o: 0.84, b: 0.55, k: K.spin, piv: [cx - 1.7, 8.4, cz - 0.6] }, g => { g.push(cx - 1.7, 8.6, cz - 0.6); g.box(0.14, 0.75, 2.2, 0.16, 0.1, 0, { c: 0x767c66 }); for (let i = 0; i < 5; i++) g.box(0.06, 0.7, 0.05, 0.26, 0.1, -0.9 + i * 0.45, { c: p.dark }); g.box(0.3, 0.3, 0.3, -0.05, 0, 0, { c: p.dark }); g.pop(); }); lamp(P, cx - 1.7, 9.15, cz - 0.6, 0xff3b24, 0.12);
  // kamuflaj ağı
  camoNet(P, -5.9, -4.7, 0.1, 4.6, (u, v) => { const e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.42)) * 1.9; return 3.72 - 1.35 * e * e + (v > 0.55 ? -0.25 : 0) - (u < 0.01 || v > 0.99 ? 0.5 : 0); }, p, [[0.03, 0.03], [0.03, 0.5], [0.03, 0.97], [0.97, 0.97], [0.97, 0.6], [0.5, 0.97], [0.97, 0.03]], 10, 0.75);
  // torba duvarları
  P.bagWall(5.3, -4.5, 5.3, -1.5, 3, p.bags, { L: 0.86, H: 0.32, W: 0.52, y: 0.16 }); P.bagWall(5.3, 1.7, 5.3, 4.5, 3, p.bags, { L: 0.86, H: 0.32, W: 0.52, y: 0.16 }); P.bagWall(1.6, 4.6, 5.0, 4.6, 3, p.bags, { L: 0.86, H: 0.32, W: 0.52, y: 0.16 }); P.bagWall(1.8, -4.7, 5.0, -4.7, 2, p.bags, { L: 0.86, H: 0.32, W: 0.52, y: 0.16 });
  // harita masası, sıralar
  P.part({ o: 0.4, b: 0.8 }, g => { g.box(1.9, 0.08, 1.2, 2.7, 0.98, 1.7, { c: p.wood }); for (const [x, z] of [[-0.8, -0.5], [0.8, -0.5], [-0.8, 0.5], [0.8, 0.5]]) g.box(0.1, 0.85, 0.1, 2.7 + x, 0.55, 1.7 + z, { c: p.wood }); g.box(1.4, 0.02, 0.9, 2.7, 1.03, 1.7, { c: 0xcbbf9a, ry: 0.08 }); g.box(0.5, 0.03, 0.35, 2.5, 1.045, 1.6, { paint: 1, c: 0x999999 }); g.box(0.3, 0.3, 0.4, 3.4, 1.18, 1.9, { c: 0x34382f }); });
  P.part({ o: 0.4, k: K.screen }, g => g.box(0.24, 0.02, 0.3, 3.4, 1.34, 1.9, { c: 0x9fe08a, emis: 0.9 }));
  P.part({ o: 0.3, b: 0.8 }, g => { barrel(g, 3.6, -3.7, 0x4d5644, 0.15); barrel(g, 4.25, -3.9, 0x4d5644, 0.15); barrel(g, 3.95, -3.2, 0x6b2f22, 0.15); g.box(2.2, 0.9, 1.1, 2.9, 0.62, -1.6 + 4.9, { c: p.dark, shade: 0.3 }); g.box(2.3, 0.1, 1.2, 2.9, 1.1, 3.3, { c: p.main }); });
  P.crate(-3.6, 0.15, 2.4, 0.1, 1.4, 0.55, 0.8, p.crate, true, { b: 0.8 }); P.crate(-3.6, 0.7, 2.4, -0.1, 1.2, 0.5, 0.7, p.crate, false, { b: 0.6 }); P.crate(-2.0, 0.15, 2.7, 0.3, 1.4, 0.55, 0.8, p.crate, false); P.crate(4.2, 0.15, 0.0, 1.5, 1.1, 0.45, 0.65, p.crate, true, { b: 0.5 });
  P.part({ o: 0.5 }, g => { for (let i = 0; i < 5; i++) g.beam([-5.6, 0.32 + (i > 2 ? 0.24 : 0), 3.0 + (i % 3) * 0.28 + (i > 2 ? 0.14 : 0)], [-3.0, 0.32 + (i > 2 ? 0.24 : 0), 3.6 + (i % 3) * 0.28 + (i > 2 ? 0.14 : 0)], 0.13, 6, { c: new THREE.Color(p.wood).multiplyScalar(0.85 + i * 0.07) }); });
  P.rubble(10.5, 9, [p.main, p.dark, p.wood, 0x2a2a28], 32, 0.7);
};
const hqRebel: Fn = (P, f, p) => {
  hqPad(P, 0x6b5c45, false);
  const pl = [0xa3906e, 0x93815f, 0x7f5a47, 0xad9b7a];
  // yıkık duvar: 0.9 m'lik dilimler, tepe kırık
  const wall = (x0: number, z0: number, x1: number, z1: number, h: number[], win: number[] = []) => { const n = h.length, dx = (x1 - x0) / n, dz = (z1 - z0) / n, l = Math.hypot(dx, dz), a = -Math.atan2(dz, dx); h.forEach((H, i) => P.part({ o: 0.05 + i * 0.02, b: i % 3 === 1 ? 0.55 + i * 0.05 : 2 }, g => { const x = x0 + dx * (i + 0.5), z = z0 + dz * (i + 0.5), c = pl[(i * 7 + n) % 4]; g.push(x, 0.12, z, a); if (win.includes(i)) { g.box(l + 0.02, 0.95, 0.32, 0, 0.47, 0, { c, shade: 0.3 }); g.box(l + 0.02, Math.max(0.2, H - 2.0), 0.32, 0, 2.0 + (H - 2.0) / 2, 0, { c, jitter: 0.05 }); g.box(l * 1.1, 0.1, 0.42, 0, 0.98, 0, { c: 0x7d7768 }); } else g.box(l + 0.02, H, 0.32, 0, H / 2, 0, { c, shade: 0.3 }); g.box(l * 0.7, 0.34, 0.31, (i % 2 ? 1 : -1) * 0.12, H + 0.1, 0, { c: 0x7f5a47, jitter: 0.09 }); if (i % 2) g.box(l * 0.6, 0.5, 0.35, 0.05, H * 0.62, 0, { c: 0x7d4f38, jitter: 0.04 }); g.pop(); })); };
  wall(-5.6, -4.3, 0.6, -4.3, [3.4, 3.6, 3.1, 3.3, 2.5, 1.9, 1.2], [1, 3]); wall(-5.6, 2.2, -5.6, -4.3, [1.5, 2.2, 2.9, 3.2, 3.5, 3.6, 3.4], [2, 4]); wall(-5.4, 2.3, -0.4, 2.3, [1.3, 0.9, 1.8, 2.3, 1.5, 0.7], []); wall(0.7, -4.1, 0.7, -1.9, [1.2, 2.1, 0.6], []);
  P.part({ o: 0.02 }, g => { g.box(6, 0.1, 6.4, -2.5, 0.18, -1, { c: 0x7f7869 }); });
  P.part({ o: 0.45, b: 0.6 }, g => { g.box(3.1, 0.22, 2.9, -4.0, 2.95, -2.8, { c: CONC, jitter: 0.08 }); for (let i = 0; i < 4; i++) g.beam([-2.5, 2.95, -4 + i * 0.7], [-1.7 - (i % 2) * 0.3, 2.7, -4 + i * 0.7], 0.018, 3, { c: RUST }); });
  // brandalar
  P.sheet((u, v) => [-5.5 + u * 5.4, 2.95 - 0.55 * Math.sin(v * 3.1) - 0.35 * v - 0.25 * Math.sin(u * 3.1) + Math.sin(u * 11 + v * 7) * 0.05, -1.7 + v * 4.6], 7, 6, 0x5a6463, { o: 0.75, b: 0.6, vary: 0.13 });
  P.sheet((u, v) => [-0.4 + u * 3.6, 2.55 - 0.3 * Math.sin(u * 3.1) - 0.45 * u - 0.12 * Math.sin(v * 6.2), 0.0 + v * 3.6], 5, 5, 0x8a6a3c, { o: 0.8, b: 0.5, vary: 0.13 });
  P.part({ o: 0.5 }, g => { for (const [x, z, h] of [[3.15, 0.05, 2.15], [3.15, 3.55, 2.1], [-0.35, 3.55, 2.5], [-0.35, 0.05, 2.5], [-5.4, 2.9, 2.6], [-0.2, 2.85, 2.6]]) g.beam([x, 0, z], [x, h, z], 0.055, 5, { c: p.wood }); });
  // mağara ağzı: toprak yığını + kütük çerçeve + ışıklı karanlık
  P.mound(2.6, -3.1, 2.7, 2.2, 1.9, SOIL2, { seg: 15, rings: 4, o: 0.1, pow: 1.9 });
  P.part({ o: 0.3 }, g => { g.push(4.15, 0.1, -2.9, 0.12); g.box(1.5, 1.7, 1.75, -0.55, 0.75, 0, { c: 0x120e0a }); g.box(0.05, 1.0, 1.2, 0.21, 0.62, 0, { c: 0xffa040, emis: 0.14 }); for (const s of [-1, 1]) g.beam([0.26, -0.1, s * 0.92], [0.2, 1.75, s * 0.84], 0.13, 6, { c: p.wood }); g.beam([0.24, 1.78, -1.2], [0.24, 1.82, 1.2], 0.15, 6, { c: 0x7b5c3e }); for (let i = 0; i < 4; i++) g.beam([-0.8, 1.86, -0.8 + i * 0.52], [0.45, 1.98, -0.8 + i * 0.52], 0.1, 5, { c: p.wood }); g.pop(); });
  P.part({ o: 0.6, b: 0.5 }, g => { for (let i = 0; i < 10; i++) { const a = i * 2.4; g.ball(0.22 + (i % 3) * 0.08, 0, 2.3 + Math.cos(a) * 1.2, 1.7 + (i % 3) * 0.12 - Math.abs(Math.cos(a)) * 0.4, -3.2 + Math.sin(a) * 0.9, { c: i % 2 ? 0x6f7040 : 0x7a6d42, jitter: 0.09, sy: 0.6 }); } });
  // el yapımı anten
  P.part({ o: 0.6, b: 0.75 }, g => { g.beam([-5.0, 0.1, -3.6], [-4.95, 8.4, -3.6], 0.07, 6, { c: RUST, metal: 0.4 }); g.beam([-5.0, 3.3, -3.6], [-4.95, 5.6, -3.6], 0.1, 6, { c: 0x5a5a55, metal: 0.4 }); for (const [x, z] of [[-1.8, -4.3], [-5.5, 1.5]]) g.beam([-4.96, 7, -3.6], [x, 2.6, z], 0.014, 3, { c: 0x1c1c1c }); g.push(-4.95, 7.6, -3.6, 0.5); g.beam([-1.0, 0, 0], [1.3, 0.06, 0], 0.035, 4, { c: 0xa0a098, metal: 0.4 }); for (let i = 0; i < 8; i++) g.beam([-0.9 + i * 0.3, 0.02, -0.62 + i * 0.05], [-0.9 + i * 0.3, 0.02, 0.62 - i * 0.05], 0.02, 3, { c: 0xa0a098 }); g.pop(); g.push(-4.95, 6.3, -3.6, -1.1); g.cyl(0.62, 0.1, 0.22, 10, 0.35, 0, 0, { rz: -1.2, c: 0xb8b3a2, rough: 0.6 }); g.pop(); g.box(0.1, 0.8, 0.5, -4.95, 5.4, -3.35, { paint: 1, c: 0x999999 }); }); lamp(P, -4.95, 8.5, -3.6, 0xff3b24, 0.11);
  // ıvır zıvır: lastik, varil ateşi, sandık, torba
  P.part({ o: 0.2, b: 0.8 }, g => { tyre(g, 4.9, 0.27, 1.0, 0.5); tyre(g, 4.9, 0.52, 1.02, 0.48); tyre(g, 4.95, 0.77, 0.98, 0.5); tyre(g, 5.2, 0.27, 2.05, 0.5); tyre(g, 5.15, 0.52, 2.1, 0.48); tyre(g, 5.0, 0.6, 3.1, 0.5, 1.2, 0.5); });
  P.part({ o: 0.4, b: 0.9 }, g => { barrel(g, 1.7, -0.75, 0x54402f, 0.12); barrel(g, -1.0, 3.9, 0x4a5557, 0.12); barrel(g, -1.7, 4.1, 0x7a5a2a, 0.12); barrel(g, -2.6, 4.0, 0x4a5557, 0.12, 0.4); }); P.part({ k: K.screen, o: 0.5, b: 0.9 }, g => { g.cyl(0.26, 0.26, 0.04, 9, 1.7, 1.0, -0.75, { c: 0xff8a30, emis: 1.3 }); g.ball(0.17, 0, 1.68, 1.1, -0.72, { c: 0xffb050, emis: 1.2, jitter: 0.06, sy: 1.4 }); });
  P.bagWall(5.4, -1.3, 5.4, 0.3, 3, p.bags, { L: 0.8, H: 0.3, W: 0.5, y: 0.16 }); P.bagWall(1.2, 4.5, 4.6, 4.5, 2, p.bags, { L: 0.8, H: 0.3, W: 0.5, y: 0.16 });
  P.crate(1.0, 0.12, 1.5, 0.2, 1.2, 0.5, 0.7, p.crate, true, { b: 0.8 }); P.crate(1.05, 0.62, 1.5, -0.2, 1.0, 0.45, 0.6, p.crate, false, { b: 0.6 }); P.crate(2.2, 0.12, 2.6, 1.2, 1.2, 0.5, 0.7, p.crate, false, { b: 0.7 }); P.crate(-3.2, 0.2, 0.9, 0.1, 1.2, 0.5, 0.7, p.crate, true, { b: 0.7 });
  P.part({ o: 0.4, b: 0.7 }, g => { for (let i = 0; i < 3; i++) g.box(0.05, 1.7, 1.15, -5.95 - i * 0.05, 0.9, 0.2 + i * 0.9, { c: i % 2 ? RUST : SHEET, rz: -0.2, metal: 0.4, rough: 0.7 }); });
  P.part({ o: 0.86 }, g => g.box(1.5, 0.35, 0.06, -2.8, 2.35, -4.48, { paint: 1, c: 0x999999 }));
  P.rubble(10.5, 9, [...pl, CONC, RUST], 36, 0.75);
};
const hq: Fn = (P, f, p) => (f === 'west' ? hqWest : f === 'east' ? hqEast : hqRebel)(P, f, p);

const FN: Record<FortType, Fn> = { hq, sandbag, wire, mine, mgnest, bunker, dronehub, jammer, ammo, tunnel, ied, hedgehog, cache };
const cacheG = new Map<string, THREE.BufferGeometry>();
/** Tam model (iskele + moloz dahil), aPart/aPiv nitelikleriyle. Önbellekli; dispose etme. */
export function fortModel(type: FortType, faction: FactionId, ghost = false): THREE.BufferGeometry {
  const k = `${type}|${faction}|${ghost}`; let g = cacheG.get(k); if (g) return g;
  const P = new Parts(type.length * 31 + type.charCodeAt(0) * 7 + (faction === 'west' ? 1 : faction === 'east' ? 2 : 3), ghost), fn = FN[type] ?? FN.sandbag; fn(P, faction, PAL[faction] ?? PAL.west);
  g = P.build(); cacheG.set(k, g); return g;
}
export const fortHeight = (t: FortType): number => FOOTPRINT[t]?.h ?? 1;
