import * as THREE from 'three';
import { ING } from '../../data/ingredients';
import { hash, lerp, mulberry, smooth } from '../../core/rng';
import { lathe, merge } from '../shared/geo';
import { COL, foodMat } from './mats';
import { piece } from './pieces';
import { LiquidBody, radius } from './liquid';
import { M, S, TAU, dish, flatLabel, inst, mtx, sign, surf, t, type G, type Parts, type V2 } from './build';
// Yumurta, meyve ve küçük seramik kâseler
let _egg: G | null = null, _yolk: G | null = null;
export const eggGeo = () => { if (_egg) return _egg; const p: V2[] = []; for (let i = 0; i <= 18; i++) { const a = (Math.PI * i) / 18, y = -Math.cos(a) * 0.0285; p.push([Math.sin(a) * 0.0215 * (1 - 5.6 * y), y]); } _egg = lathe(p, 24); _egg.deleteAttribute('uv'); return _egg; };
export const yolkGeo = () => { if (!_yolk) { _yolk = new THREE.SphereGeometry(0.0165, 22, 16); _yolk.deleteAttribute('uv'); } return _yolk; };
export const EGG_COL = ['#e8b98c', '#f6e2c8', '#dca878', '#f0cfa8', '#faf0e0', '#e3b083'];
const SP = 0.0485, _m = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
/** Viyoldeki i. yumurtanın yeri */
export const eggHome = (i: number, m: THREE.Matrix4, k = 1) => m.compose(_m.set(((i % 3) - 1) * SP, 0.0375, (Math.floor(i / 3) - 0.5) * SP), _q.setFromEuler(_e.set(((i * 7) % 5) * 0.06 - 0.12, i * 1.3, ((i * 3) % 4) * 0.06 - 0.09)), _s.setScalar(Math.max(k, 1e-4)));
export function eggTray(id: string): Parts {
  const W = 3 * SP + 0.008, D = 2 * SP + 0.008, pulp = '#a9bda6';
  const cup = (x: number, z: number) => { let y = 0.034 - 0.006 * smooth(0.4, 0.5, Math.max(Math.abs(x) / W, Math.abs(z) / D)); for (let i = 0; i < 6; i++) y = Math.min(y, 0.007 + (Math.hypot(x - ((i % 3) - 1) * SP, z - (Math.floor(i / 3) - 0.5) * SP) / 0.0245) ** 2.2 * 0.026); return y + 0.007 * Math.max(0, 1 - Math.hypot(Math.abs(x) - SP / 2, z) / 0.011); };
  const top = surf(54, 36, (u, v, o) => { o[0] = (u - 0.5) * W; o[2] = (0.5 - v) * D; o[1] = cup(o[0], o[2]); }), skirt = surf(64, 4, (u, v, o) => { const an = -u * TAU, c = Math.cos(an), s = Math.sin(an), r = Math.pow(Math.abs(c) ** 12 + Math.abs(s) ** 12, -1 / 12), k = 0.92 + 0.08 * v; o[0] = (c * r * W * k) / 2; o[1] = v * 0.0285; o[2] = (s * r * D * k) / 2 + 0.0016 * Math.cos((o[0] / SP) * TAU) * s; }, true);
  // kapak: arkada dik; iç yüzünde etiket
  const lm = mtx(0, 0.03, -D / 2 - 0.001, 1.34), lid = surf(40, 16, (u, v, o) => { o[0] = (u - 0.5) * W; o[2] = -v * (D + 0.004); o[1] = -0.024 * smooth(0, 0.013, Math.min(Math.min(u, 1 - u) * W, Math.min(v, 1 - v) * D)); }).applyMatrix4(lm), lh = new THREE.Group(), lab = flatLabel(id, 0.112, 0.07, true); lh.applyMatrix4(lm); lab.position.set(0, -0.0228, -(D + 0.004) / 2); lab.rotation.x = -Math.PI / 2; lh.add(lab);
  const e = new THREE.InstancedMesh(eggGeo(), foodMat('egg-shell', { color: '#ffffff' }), 6), c = new THREE.Color(), m = new THREE.Matrix4(); for (let i = 0; i < 6; i++) { e.setMatrixAt(i, eggHome(i, m)); e.setColorAt(i, c.set(EGG_COL[i])); } e.castShadow = e.receiveShadow = true; e.computeBoundingSphere();
  return { body: [], rest: [S(...[top, skirt, lid].map(g => t(g, pulp, 0.92, 0, 'pulp'))), e, lh], mouth: [0, 0, 0], tilt: 0, eggs: e };
}
export function eggBowl(id: string): Parts {
  const r = 0.052, h = 0.043, yolk = id === 'egg-yolk', L = new LiquidBody(radius([[0.006, r * 0.5], [h * 0.42, r * 0.78], [h, r * 0.955]]), 0.0075, h * (yolk ? 0.44 : 0.62), h, foodMat('egg-white', { gloss: 1 })); L.mesh.renderOrder = 1; L.mesh.castShadow = false;
  const body: THREE.Object3D[] = [S(...dish(r, h, yolk ? COL.butter : COL.sky, '#ffffff', '#ffffff')), L.mesh]; if (yolk) { const g: G[] = []; for (const [x, z, s] of [[-0.015, -0.013, 1], [0.017, -0.012, 0.96], [0.001, 0.016, 1.03], [-0.03, 0.013, 0.88], [0.031, 0.014, 0.9]]) g.push(yolkGeo().clone().scale(s, 0.72 * s, s).translate(x * 0.8, h * 0.54, z * 0.82)); body.push(M(merge(g), foodMat('egg-yolk', { gloss: 0.9 }))); }
  return { body, rest: [sign(id, 0, r + 0.013)], mouth: [r, h, 0], tilt: yolk ? 0.95 : 1.05, liquid: L };
}
export function zest(id: string): Parts {
  const r = 0.043, h = 0.03, p = piece(id), rnd = mulberry(3), mm: THREE.Matrix4[] = [], lemon = foodMat('lemon'); for (let i = 0; i < 260; i++) { const a = rnd() * TAU, k = Math.sqrt(rnd()); mm.push(mtx(Math.cos(a) * k * r * 0.8, h * 0.68 + (1 - k * k) * 0.017 + rnd() * 0.002, Math.sin(a) * k * r * 0.8, rnd() * 3, rnd() * 6.3, rnd() * 0.8, 1.25)); }
  const heap = M(lathe([[r * 0.8, h * 0.6], [r * 0.5, h * 0.66 + 0.012], [0, h * 0.66 + 0.0165]], 24), lemon), mx = mtx(0.054, 0.0215, 0.012, 1.4, 0, -0.35), half = lathe([[0.0242, 0], [0.0232, -0.008], [0.016, -0.02], [0.006, -0.026], [0, -0.0275]].reverse() as V2[], 28).applyMatrix4(mx), face: G[] = [t(lathe([[0.0242, 0], [0, 0.0002]], 28), '#fdf6d8', 0.5)];
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * TAU; face.push(t(new THREE.CircleGeometry(0.0205, 5, (i / 9) * TAU + 0.05, TAU / 9 - 0.1).translate(Math.cos(a) * 0.0012, Math.sin(a) * 0.0012, 0).rotateX(-Math.PI / 2).translate(0, 0.0007, 0), '#ffe14f', 0.18)); }
  return { body: [S(...dish(r, h, '#ffffff', '#ffffff', COL.pista)), heap, inst(p.geo, p.mat, mm, 0.18, rnd)], rest: [M(half, lemon), S(...face.map(g => g.applyMatrix4(mx))), sign(id, -0.012, r + 0.013)], mouth: [r, h, 0], tilt: 1.0 };
}
export function fruit(id: string): Parts {
  const st = id === 'strawberry', r = st ? 0.074 : 0.06, h = st ? 0.05 : 0.04, col = ({ strawberry: '#f7f4ec', raspberry: COL.sky, blueberry: '#f6e3a8' } as Record<string, string>)[id] ?? COL.pista, rim = ({ strawberry: COL.cherry, raspberry: '#ffffff', blueberry: '#3c4a86' } as Record<string, string>)[id] ?? '#ffffff', R = radius([[0.006, r * 0.5], [h * 0.42, r * 0.78], [h, r * 0.95]]), P0 = piece(id), rnd = mulberry(hash(id) + 4), mm: THREE.Matrix4[] = [], d = P0.r * 1.85, q = new THREE.Matrix4();
  for (let l = 0, y = h * 0.85; l < 5; l++, y += d * 0.66) { const rr = R(Math.min(h, y)) - P0.r * (st ? 1.45 : 1.3) - Math.max(0, y - h * 0.95) * 1.05; if (rr <= 0) break; for (let c = rr; c >= 0; c -= d) { const one = c < d * 0.45, n = one ? 1 : Math.max(3, Math.floor((TAU * c) / d)), k0 = rnd() * 6; if (l < 2 && c < rr - d * 1.2) break; for (let i = 0; i < n; i++) { const a = k0 + (i / n) * TAU, cc = one ? 0 : c, j = () => rnd() - 0.5; const [ex, ey, ez] = st ? [1.35 + j() * 1.5, a + j() * 2.6, j() * 1.4] : id === 'raspberry' ? [Math.PI + j() * 1.8, rnd() * 6, j() * 1.8] : [j() * 1.9 + 0.2, rnd() * 6, j() * 1.9]; q.makeRotationFromEuler(new THREE.Euler(ex, ey, ez, 'YXZ')); const s = 0.9 + rnd() * 0.22; mm.push(q.clone().scale(new THREE.Vector3(s, s, s)).setPosition(Math.cos(a) * cc, y + j() * P0.r * 0.5, Math.sin(a) * cc)); } if (one) break; } }
  const body: THREE.Object3D[] = [S(...dish(r, h, col, '#fdfcf8', rim)), inst(P0.geo, P0.mat, mm, P0.vary, rnd), M(lathe([[r * 0.7, h * 0.4], [r * 0.68, h * 0.84], [0, h * 1.05]], 24), foodMat(P0.mat.food.kind, { color: new THREE.Color(ING[id]?.color ?? '#a33').multiplyScalar(0.4).getStyle() }))];
  if (st) { const lf: G[] = []; for (let i = 0; i < 6; i++) lf.push(surf(2, 3, (u, w, o) => { const wd = 0.0034 * Math.sin(Math.min(1, w * 0.88 + 0.12) * Math.PI); o[0] = (u - 0.5) * 2 * wd; o[1] = 0.0138 - w * w * 0.0035 + (u === 0.5 ? 0 : 0.0006) + (w > 0.8 ? 0.002 : 0); o[2] = w * 0.013; }).rotateY((i / 6) * TAU)); lf.push(new THREE.CylinderGeometry(0.0009, 0.0012, 0.009, 5).translate(0, 0.018, 0)); for (const x of lf) x.deleteAttribute('uv'); const m = foodMat('leaf'); m.side = THREE.DoubleSide; body.push(inst(merge(lf), m, mm, 0.25, rnd)); }
  return { body, rest: [sign(id, 0, r + 0.013)], mouth: [r, h, 0], tilt: 1.0 };
}
export function banana(id: string): Parts {
  const a = new THREE.Color('#ffd83a'), b = new THREE.Color('#5a4018'), gr = new THREE.Color('#b9bd4a'), k = new THREE.Color();
  const one = (ang: number, lean: number, len: number) => { const pts: THREE.Vector3[] = []; for (let i = 0; i < 7; i++) { const q = lerp(-0.95, 0.95, i / 6) * len; pts.push(new THREE.Vector3(Math.sin(q) * 0.092, 0.092 - Math.cos(q) * 0.092, 0)); } const c = new THREE.CatmullRomCurve3(pts);
    const g = surf(10, 28, (u, v, o) => { const p = c.getPointAt(v), T = c.getTangentAt(v), an = u * TAU, body = 0.0172 * Math.pow(Math.sin((Math.PI / 2) * Math.min(1, 0.12 + Math.min(v * 4.5, (1 - v) * 4))), 0.8), r = lerp(body, 0.005, smooth(0.86, 0.94, v)) * (v < 0.004 ? 0.05 : 1) * (1 + 0.05 * Math.cos(an * 5)); o[0] = p.x - T.y * Math.cos(an) * r; o[1] = p.y + T.x * Math.cos(an) * r; o[2] = p.z - Math.sin(an) * r; o[3] = v; }, true);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), uv = g.attributes.uv; for (let i = 0; i < n; i++) { const v = uv.getX(i), w = Math.sin(i * 12.9898) * 43758.5453, sp = w - Math.floor(w); k.copy(a).lerp(gr, smooth(0.82, 0.95, v) * 0.7 + (1 - smooth(0, 0.1, v)) * 0.4).lerp(b, v < 0.03 || v > 0.975 ? 0.9 : sp > 0.95 ? 0.4 : 0); k.toArray(col, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g.rotateX(lean).rotateY(ang); };
  const r = 0.082, h = 0.03, bs = [one(0.1, 0.4, 1).translate(0, 0.024, 0.03), one(0.02, 0.1, 0.98).translate(0.002, 0.027, 0), one(-0.12, -0.25, 0.94).translate(0.004, 0.026, -0.03)];
  return { body: [S(...dish(r, h, COL.pista, '#fdfcf8', COL.green), t(new THREE.SphereGeometry(0.009, 10, 8).scale(1, 1, 2.6).translate(0.076, 0.064, 0), '#7a5a1c', 0.7)), M(merge(bs), foodMat('banana', { color: '#ffffff', vertexColors: true, gloss: 0.45 }))], rest: [sign(id, 0, r + 0.013)], mouth: [r, h, 0], tilt: 0.9 };
}
