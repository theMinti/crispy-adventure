// Tünel eşyaları. Ön = +X, sırt (duvar) = -X, taban y=0.
import * as THREE from 'three';
import { GeoBuilder } from '../shared/geo';
import { bagGeo } from './parts';

export type TProp = 'frame' | 'bulb' | 'ladder' | 'bunk' | 'crates' | 'radio' | 'barrels' | 'rack' | 'map' | 'planks' | 'niche';
export const FRAME_W = 2.3;
const W1 = 0x7d6446, W2 = 0x6a5238, W3 = 0x8f7550, HP = Math.PI / 2;
const box = (g: GeoBuilder, x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0) => { g.push(x, y, z, ry); g.box(w, h, d, 0, h / 2, 0, { c, shade: 0.3 }); g.box(w * 1.04, h * 0.1, d * 1.04, 0, h * 0.88, 0, { c: new THREE.Color(c).multiplyScalar(0.65) }); for (const s of [-1, 1]) g.box(w * 0.08, h * 1.01, d * 1.05, s * w * 0.35, h / 2, 0, { c: new THREE.Color(c).multiplyScalar(0.6) }); g.pop(); };

const FN: Record<TProp, (g: GeoBuilder) => void> = {
  /** Payanda: X boyunca kiriş, genişlik FRAME_W (örnek ölçeğiyle uyar). */
  frame: g => {
    const h = FRAME_W / 2 - 0.12; for (const s of [-1, 1]) { g.box(0.17, 2.12, 0.19, s * h, 1.06, 0, { c: s > 0 ? W1 : W2, jitter: 0.015, rz: s * 0.035, shade: 0.35 }); g.beam([s * (h - 0.05), 1.5, 0], [s * (h - 0.52), 2.1, 0], 0.055, 4, { c: W3 }); g.box(0.34, 0.07, 0.34, s * h, 0.03, 0, { c: W2 }); }
    g.box(FRAME_W + 0.35, 0.2, 0.2, 0, 2.2, 0, { c: W1, jitter: 0.015 }); for (const s of [-1, 1]) g.box(0.42, 0.1, 0.26, s * (h - 0.06), 2.07, 0, { c: W2, jitter: 0.01 });
  },
  bulb: g => { g.beam([0, 2.12, 0], [0, 1.9, 0], 0.014, 3, { c: 0x161412 }); g.cyl(0.035, 0.1, 0.09, 8, 0, 1.88, 0, { c: 0x39433c, metal: 0.3, rough: 0.5, open: true }); g.ball(0.1, 1, 0, 1.76, 0, { c: 0xffd08a, emis: 1 }); },
  ladder: g => {
    for (const s of [-1, 1]) g.beam([-0.42, 0, s * 0.27], [-0.62, 5.35, s * 0.27], 0.045, 4, { c: W3 }); for (let i = 0; i < 17; i++) g.beam([-0.43 - i * 0.0118, 0.3 + i * 0.31, -0.28], [-0.43 - i * 0.0118, 0.3 + i * 0.31, 0.28], 0.032, 4, { c: 0xa08358 });
    for (const s of [-1, 1]) { g.beam([-1.15, 5.18, s * 0.9], [1.15, 5.18, s * 0.9], 0.11, 6, { c: W1 }); g.beam([s * 0.9, 5.28, -1.15], [s * 0.9, 5.28, 1.15], 0.11, 6, { c: W2 }); }
    g.box(0.8, 0.05, 0.9, 0.2, 0.03, 0, { c: W2 }); g.add(bagGeo(1), 0.55, 0, 0.75, { sx: 0.6, sy: 0.24, sz: 0.38, ry: 0.4, c: 0x9a8762, rough: 0.96 });
  },
  bunk: g => {
    for (const x of [-0.38, 0.38]) for (const z of [-0.95, 0.95]) g.box(0.08, 1.62, 0.08, x, 0.81, z, { c: W1 }); for (const y of [0.38, 1.2]) {
      g.box(0.8, 0.07, 1.94, 0, y, 0, { c: W2 }); g.box(0.7, 0.13, 1.8, 0, y + 0.1, 0, { c: 0x8a8468, rough: 0.95 }); g.box(0.74, 0.07, 1.05, 0, y + 0.17, 0.35, { c: y > 1 ? 0x59603f : 0x6b4438, jitter: 0.025, rough: 0.98 }); g.add(bagGeo(2), 0, y + 0.13, -0.68, { ry: 0, sx: 0.5, sy: 0.14, sz: 0.34, c: 0xb5ab90, rough: 0.98 });
    } g.box(0.05, 0.05, 1.9, 0.4, 1.42, 0, { c: W1 }); for (let i = 0; i < 3; i++) g.box(0.05, 0.05, 0.4, 0.42, 0.55 + i * 0.27, 0.72, { c: W3 }); g.box(0.16, 0.2, 0.3, 0.55, 0.1, -0.8, { c: 0x26241f });
  },
  crates: g => { box(g, -0.02, 0, -0.42, 0.72, 0.42, 1.0, 0x6d6c48); box(g, 0.02, 0, 0.62, 0.66, 0.5, 0.8, 0x7d6542, 0.12); box(g, -0.05, 0.42, -0.36, 0.62, 0.38, 0.86, 0x5a5c40, -0.1); box(g, 0.0, 0.5, 0.6, 0.5, 0.3, 0.6, 0x74603f, 0.3); box(g, -0.08, 0.8, -0.3, 0.5, 0.28, 0.6, 0x7d7a52, 0.2); g.box(0.22, 0.2, 0.34, 0.5, 0.1, 0.05, { c: 0x4a4f34, ry: 0.5 }); g.box(0.3, 0.1, 0.02, 0.36, 0.22, -0.42, { ry: HP, c: 0xd9a53a, rough: 0.7 }); },
  radio: g => {
    g.box(0.72, 0.07, 1.6, 0, 0.78, 0, { c: W1 }); for (const x of [-0.28, 0.28]) for (const z of [-0.7, 0.7]) g.box(0.07, 0.76, 0.07, x, 0.38, z, { c: W2 }); g.box(0.4, 0.36, 0.56, -0.1, 1.0, -0.35, { c: 0x3c443a, metal: 0.3, rough: 0.5 }); g.box(0.02, 0.12, 0.2, 0.11, 1.06, -0.45, { c: 0xffb24a, emis: 0.35 }); g.cyl(0.05, 0.05, 0.03, 8, 0.11, 0.97, -0.24, { rz: HP, c: 0x15161a }); g.box(0.3, 0.26, 0.36, -0.12, 0.95, 0.12, { c: 0x2c302c, metal: 0.3, rough: 0.5 }); g.box(0.02, 0.03, 0.03, 0.04, 1.02, 0.2, { c: 0x6dff70, emis: 0.7 }); g.beam([-0.22, 1.18, -0.55], [-0.26, 2.0, -0.6], 0.012, 3, { c: 0x111111 });
    g.box(0.34, 0.02, 0.44, 0.08, 0.83, 0.52, { c: 0xcfc39c, ry: 0.2 }); g.cyl(0.05, 0.04, 0.1, 7, 0.22, 0.87, 0.2, { c: 0x8a3a2a }); g.cyl(0.17, 0.15, 0.42, 8, 0.72, 0.21, 0.05, { c: W3 });
  },
  barrels: g => { for (const [x, z, c] of [[0, -0.55, 0x4a4334], [-0.02, 0.1, 0x5e4030], [0.52, -0.22, 0x3f4a42]]) { g.cyl(0.29, 0.29, 0.86, 10, x, 0.43, z, { c, metal: 0.3, rough: 0.55, shade: 0.3 }); for (const y of [0.18, 0.44, 0.7]) g.cyl(0.303, 0.303, 0.03, 10, x, y, z, { c: new THREE.Color(c).multiplyScalar(0.6), metal: 0.3 }); } for (let i = 0; i < 5; i++) g.add(bagGeo(i), 0.02 + (i % 2) * 0.1, i > 2 ? 0.22 : 0, 0.66 + (i % 3) * 0.3 - (i > 2 ? -0.12 : 0), { ry: 0.15 * i, sx: 0.62, sy: 0.26, sz: 0.36, c: new THREE.Color(0xa08c64).multiplyScalar(0.8 + i * 0.06), rough: 0.96 }); },
  rack: g => { for (const z of [-0.84, 0.84]) g.box(0.07, 1.3, 0.09, -0.2, 0.65, z, { c: W2, rz: 0.06 }); g.box(0.05, 0.09, 1.7, -0.2, 0.62, 0, { c: W2 }); g.box(0.34, 0.07, 1.8, -0.02, 0.16, 0, { c: W1 }); g.box(0.12, 0.06, 1.8, -0.12, 1.12, 0, { c: W1 }); for (let i = 0; i < 6; i++) { const z = -0.7 + i * 0.28; g.beam([0.08, 0.2, z], [-0.1, 1.38, z], 0.026, 4, { c: 0x23262a, metal: 0.5, rough: 0.4 }); g.beam([0.1, 0.18, z], [0.05, 0.52, z], 0.045, 4, { c: 0x6b4a2c }); g.box(0.05, 0.2, 0.05, 0.1, 0.66, z, { c: 0x1d1f21, rz: 0.3 }); } for (let i = 0; i < 3; i++) g.cyl(0.16, 0.19, 0.16, 8, 0.3, 0.09, -0.5 + i * 0.45, { c: 0x4d5338, rough: 0.7 }); },
  map: g => {
    g.box(1.5, 0.08, 2.1, 0, 0.8, 0, { c: W1, jitter: 0.01 }); for (const x of [-0.62, 0.62]) for (const z of [-0.9, 0.9]) g.box(0.1, 0.78, 0.1, x, 0.39, z, { c: W2 }); g.box(1.15, 0.015, 1.6, 0.02, 0.85, 0, { c: 0xc7b98e, ry: 0.06 }); for (let i = 0; i < 6; i++) g.box(0.5 - i * 0.05, 0.006, 0.03, -0.2 + (i % 3) * 0.22, 0.863, -0.6 + i * 0.22, { ry: 0.6 * i, c: i % 2 ? 0x7a2f22 : 0x3c4a50 }); for (let i = 0; i < 5; i++) g.cyl(0.03, 0.03, 0.06, 6, -0.35 + i * 0.17, 0.89, 0.5 - (i % 3) * 0.4, { c: i % 2 ? 0xc8442e : 0xe6b13c });
    for (const [x, z] of [[1.05, 0.5], [1.05, -0.55], [-1.05, 0.1], [0.1, 1.4]]) { g.cyl(0.18, 0.15, 0.44, 8, x, 0.22, z, { c: W3 }); }
  },
  planks: g => { for (let i = 0; i < 6; i++) g.box(0.24, 0.045, 0.95 + (i % 3) * 0.08, -0.75 + i * 0.3, 0.05, (i % 2) * 0.05, { c: [W2, W1, 0x5c4730][i % 3], ry: ((i * 7) % 5 - 2) * 0.03 }); for (const z of [-0.33, 0.33]) g.box(1.85, 0.05, 0.07, 0, 0.02, z, { c: 0x4a3826 }); },
  niche: g => { box(g, 0, 0, 0, 0.34, 0.3, 0.6, 0x6d6c48); g.box(0.2, 0.16, 0.3, 0, 0.38, 0.05, { c: 0x54583b, ry: 0.3 }); g.beam([0.02, 0.0, 0.5], [-0.16, 1.15, 0.46], 0.022, 4, { c: W3 }); g.box(0.04, 0.28, 0.2, 0.03, 0.12, 0.5, { c: 0x4d4f52, metal: 0.5, rough: 0.5, rz: 0.12 }); },
};
export const TPROPS = Object.keys(FN) as TProp[];
export function tpropGeo(t: TProp): THREE.BufferGeometry { const g = new GeoBuilder(); FN[t](g); return g.build(); }
