// Satış tezgâhı, bombeli camlı vitrin, antika yazarkasa ve tezgâh üstü eşyalar.
import * as THREE from 'three';
import { CASE, COUNTER, REGISTER } from '../../core/layout';
import { mulberry } from '../../core/rng';
import { lathe, rbox, roundProfile } from '../shared/geo';
import { Batch, bar, box, cellUV, cyl, leaf, loft, mould, T, tube, type P2 } from './build';
import type { MatKey } from './mats';
import { PR } from './prints';
import { C } from './shell';
type B = Batch<MatKey>; type M4 = THREE.Matrix4;
const RAISED: P2[] = [[-0.045, 0.012], [-0.02, 0.004], [-0.002, 0.004], [0.002, 0.014], [0.014, 0.018], [0.02, 0.012], [0.026, 0.012], [0.03, 0]];
const panel = (b: B, w: number, h: number, m: () => M4) => { b.add('paint', mould(w, h, RAISED), C.pista, m()); b.add('paint', new THREE.PlaneGeometry(w - 0.09, h - 0.09).translate(0, 0, 0.012), C.pistaIn, m()); };

export function counter(b: B) {
  const x0 = COUNTER.x0, x1 = CASE.x0 - 0.004, z0 = COUNTER.z0 + 0.02, z1 = COUNTER.z1 - 0.03, Y = COUNTER.y, L = x1 - x0, cx = (x0 + x1) / 2, D = z1 - z0, cz = (z0 + z1) / 2;
  b.add('paint', box(L - 0.06, 0.12, D - 0.08, cx, 0.06, cz - 0.01), C.dark); b.add('paint', box(L, Y - 0.16, D, cx, 0.12 + (Y - 0.16) / 2, cz), C.pista);
  const n = 4, pw = L / n; for (let i = 0; i < n; i++) panel(b, pw - 0.14, 0.62, () => T(x0 + pw * (i + 0.5), 0.53, z1)); // müşteri yüzü
  for (let i = 0; i < 5; i++) b.add('paint', box(0.05, 0.03, 0.03, x0 + 0.03 + ((L - 0.06) * i) / 4, 0.9, z1 + 0.012), C.pistaIn);
  panel(b, D - 0.14, 0.62, () => T(x0, 0.53, cz, -Math.PI / 2)); for (let i = 0; i < n; i++) panel(b, pw - 0.14, 0.62, () => T(x0 + pw * (i + 0.5), 0.53, z0, Math.PI));
  b.add('brass', box(L + 0.012, 0.016, D + 0.012, cx, Y - 0.052, cz)); b.add('marble', rbox(L + 0.05, 0.04, 0.76, 0.011, 3).translate(cx - 0.022, Y - 0.02, 1.302));
  // ayak rayı
  b.add('brass', bar([x0 + 0.04, 0.2, z1 + 0.1], [x1 - 0.04, 0.2, z1 + 0.1], 0.014, 12)); for (let i = 0; i < 4; i++) { const x = x0 + 0.15 + ((L - 0.3) * i) / 3; b.add('brass', tube([[x, 0.13, z1], [x, 0.13, z1 + 0.07], [x, 0.19, z1 + 0.1]], 0.009, 8)); b.add('brass', cyl(0.022, 0.022, 0.008, 14).rotateX(Math.PI / 2), 0xffffff, T(x, 0.13, z1 + 0.004)); }
  for (const x of [x0 + 0.04, x1 - 0.04]) b.add('brass', new THREE.SphereGeometry(0.02, 14, 10).translate(x, 0.2, z1 + 0.1));
}

/** 12 gözün yerel konumları: üst raf soldan (+x yönünde, müşteriye göre soldan sağa) */
export const SHELF = [{ y: 0.972, z0: 1.0, z1: 1.52, z: 1.275 }, { y: 0.632, z0: 1.0, z1: 1.58, z: 1.315 }, { y: 0.292, z0: 0.985, z1: 1.64, z: 1.345 }] as const;
const PLATE = 0.011;
export const slotPos = (i: number): [number, number, number] => { const s = SHELF[Math.floor(i / 4)]; return [CASE.x0 + 0.33 + (i % 4) * 0.647, s.y + PLATE, s.z]; };
export function vitrine(b: B) {
  const { x0, x1, y1 } = CASE, cx = (x0 + x1) / 2, W = x1 - x0, bz = 0.972, Y0 = 0.29;
  b.add('paint', box(W - 0.06, 0.1, 0.6, cx, 0.05, 1.29), C.dark); b.add('paint', box(W, 0.15, 0.7, cx, 0.185, 1.32), C.pista); b.add('brass', box(W + 0.012, 0.014, 0.712, cx, 0.266, 1.32)); b.add('marble', box(W - 0.02, 0.02, 0.69, cx, 0.281, 1.32));
  for (let i = 0; i < 4; i++) b.add('paint', mould(W / 4 - 0.1, 0.07, [[-0.02, 0.003], [0, 0.003], [0.002, 0.009], [0.012, 0.01], [0.016, 0]]), C.pistaIn, T(x0 + (W / 4) * (i + 0.5), 0.185, 1.67));
  // cam profili: hafif eğik yükselir, omuzda bombeyle tepeye döner
  const R = 0.3, zc = 1.352, yc = y1 - R, P: P2[] = [[1.672, Y0], [1.668, 0.6], [1.66, 0.9]]; for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2); P.push([zc + R * Math.cos(a) * 1.005, yc + R * Math.sin(a)]); } P.push([1.2, y1], [bz + 0.012, y1]);
  b.add('glass', loft(P, x0 + 0.014, x1 - 0.014));
  const sh = new THREE.Shape(); sh.moveTo(-bz, Y0); P.forEach(([z, y]) => sh.lineTo(-z, y)); sh.closePath(); // yerel x = -z
  for (const x of [x0 + 0.014, x1 - 0.014]) { b.add('glass', new THREE.ShapeGeometry(sh, 4), 0xffffff, T(x, 0, 0, Math.PI / 2)); b.add('brass', tube([[x, Y0, bz], ...P.map(([z, y]) => [x, y, z])], 0.0085, 56, 8)); b.add('brass', bar([x, Y0, bz], [x, y1, bz], 0.0085)); }
  // arka: iki sürme cam, pirinç çerçeve
  b.add('brass', box(W - 0.02, 0.02, 0.026, cx, y1 - 0.002, bz)); b.add('brass', box(W - 0.02, 0.018, 0.026, cx, 0.3, bz)); for (const [px, pz] of [[cx - W / 4 + 0.02, bz - 0.006], [cx + W / 4 - 0.02, bz + 0.008]]) { b.add('brass', mould(W / 2 - 0.05, y1 - 0.35, [[0, 0.004], [0.014, 0.004], [0.014, -0.004]]), 0xffffff, T(px, (y1 + 0.31) / 2, pz, Math.PI)); b.add('brass', mould(W / 2 - 0.05, y1 - 0.35, [[0, 0.004], [0.014, 0.004], [0.014, -0.004]]), 0xffffff, T(px, (y1 + 0.31) / 2, pz)); b.add('glass', new THREE.PlaneGeometry(W / 2 - 0.05, y1 - 0.35), 0xffffff, T(px, (y1 + 0.31) / 2, pz)); }
  for (const s of [-1, 1]) b.add('brass', bar([cx + s * 0.09, 0.72, bz - 0.022], [cx + s * 0.09, 0.9, bz - 0.022], 0.006));
  // raflar, ışık şeritleri, etiketlikler
  SHELF.forEach((s, r) => { const d = s.z1 - s.z0, zc2 = (s.z0 + s.z1) / 2; if (r < 2) { b.add('glass', new THREE.PlaneGeometry(W - 0.04, d).rotateX(-Math.PI / 2).translate(cx, s.y, zc2)); b.add('brass', box(W - 0.03, 0.012, 0.007, cx, s.y - 0.004, s.z1 + 0.003)); b.add('brass', box(W - 0.03, 0.012, 0.007, cx, s.y - 0.004, s.z0 - 0.003)); b.add('led', box(W - 0.08, 0.005, 0.012, cx, s.y - 0.0125, s.z1 - 0.012)); for (const x of [x0 + 0.03, cx, x1 - 0.03]) b.add('brass', bar([x, 0.29, s.z0 + 0.012], [x, s.y, s.z0 + 0.012], 0.006)); }
    for (let i = 0; i < 4; i++) { const [px, , pz] = slotPos(r * 4 + i); b.add(r === 1 ? 'wood' : 'enamel', rbox(0.6, PLATE, 0.43, 0.005, 2).translate(px, s.y + PLATE / 2, pz), r === 1 ? 0xffffff : 0xfaf6ec); const m = () => T(px, s.y + 0.028, s.z1 - 0.002, 0, -0.3); b.add('prints', cellUV(new THREE.PlaneGeometry(0.072, 0.046).translate(0, 0, 0.002), PR.card, PR.w, PR.h), 0xffffff, m()); b.add('brass', mould(0.072, 0.046, [[-0.003, 0.004], [0.003, 0.004], [0.004, -0.002]]), 0xffffff, m()); b.add('brass', box(0.08, 0.053, 0.002, 0, 0, -0.001), 0xffffff, m()); } });
  b.add('led', box(W - 0.08, 0.005, 0.014, cx, y1 - 0.018, bz + 0.03)); b.add('led', box(W - 0.08, 0.005, 0.014, cx, y1 - 0.01, zc - 0.05)); b.add('brass', box(W - 0.05, 0.007, 0.022, cx, y1 - 0.0045, zc - 0.05));
}

/** Antika yazarkasa: tuşlar oyuncuya (-z), süslü sırt müşteriye (+z) */
export function register(b: B) {
  const M = T(...REGISTER), A = (k: MatKey, g: THREE.BufferGeometry, c = 0xffffff) => b.add(k, g, c, M.clone()), w = 0.36, ink = 0x1c1713;
  A('wood', rbox(0.42, 0.085, 0.4, 0.008, 2).translate(0, 0.052, 0), C.walnut); A('brass', box(0.424, 0.008, 0.404, 0, 0.012, 0)); A('brass', box(0.424, 0.007, 0.404, 0, 0.094, 0)); A('brass', mould(0.36, 0.05, [[-0.004, 0.002], [0.004, 0.006], [0.008, 0]]).rotateY(Math.PI).translate(0, 0.052, -0.2)); A('brass', new THREE.SphereGeometry(0.012, 14, 10).translate(0, 0.052, -0.212));
  for (const x of [-0.18, 0.18]) for (const z of [-0.17, 0.17]) A('brass', new THREE.SphereGeometry(0.016, 12, 8).translate(x, 0.008, z));
  const s = new THREE.Shape(); s.moveTo(0.185, 0.098); s.lineTo(0.185, 0.125); s.bezierCurveTo(0.15, 0.135, 0.08, 0.185, 0.045, 0.215); s.bezierCurveTo(0.02, 0.24, 0.03, 0.3, -0.03, 0.315); s.bezierCurveTo(-0.1, 0.33, -0.17, 0.3, -0.175, 0.23); s.bezierCurveTo(-0.18, 0.19, -0.16, 0.16, -0.185, 0.125); s.lineTo(-0.185, 0.098); s.closePath(); // yerel x = -z
  A('enamel', new THREE.ExtrudeGeometry(s, { depth: w - 0.02, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -(w - 0.02) / 2).rotateY(Math.PI / 2), C.cherry);
  const prof = s.getPoints(10).filter((p, i, a) => i > 0 && i < a.length - 2 && p.y > 0.12).map(p => [p.y, -p.x]); for (const x of [-w / 2 - 0.002, w / 2 + 0.002]) A('brass', tube(prof.map(([y, z]) => [x, y, z]), 0.0055, 60, 6));
  // tuş takımı: 4 sıra × 8
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const t = r / 3, z = -0.165 + t * 0.098, y = 0.142 + t * 0.052 + t * t * 0.012, x = -0.133 + c * 0.038, col = c === 7 ? [C.butter, 0x2f7a66, ink, 0xfaf3e0][r] : c === 6 ? ink : 0xfaf3e0; A('brass', cyl(0.004, 0.004, 0.034, 6, x, y - 0.008, z)); const k = T(x, y + 0.012, z, 0, -0.3); b.add('brass', cyl(0.0135, 0.0135, 0.005, 14), 0xffffff, M.clone().multiply(k)); b.add('enamel', cyl(0.0115, 0.0105, 0.004, 14, 0, 0.004), col, M.clone().multiply(k)); }
  // tutar penceresi ve taç
  A('brass', rbox(0.3, 0.085, 0.07, 0.012, 2).translate(0, 0.35, 0.05)); for (const q of [-1, 1]) A('prints', cellUV(new THREE.PlaneGeometry(0.2, 0.05), PR.amt, PR.w, PR.h).rotateY(q < 0 ? Math.PI : 0).translate(0, 0.35, 0.05 + q * 0.0358)); for (const q of [-1, 1]) A('brass', mould(0.2, 0.05, [[0, 0.001], [0.004, 0.005], [0.01, 0]]).rotateY(q < 0 ? Math.PI : 0).translate(0, 0.35, 0.05 + q * 0.0355));
  const cr = new THREE.Shape(); cr.moveTo(-0.13, 0); cr.bezierCurveTo(-0.1, 0.035, -0.07, 0.005, -0.045, 0.032); cr.bezierCurveTo(-0.03, 0.062, 0.03, 0.062, 0.045, 0.032); cr.bezierCurveTo(0.07, 0.005, 0.1, 0.035, 0.13, 0); cr.closePath(); A('brass', new THREE.ExtrudeGeometry(cr, { depth: 0.008, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 10 }).translate(0, 0.392, 0.046));
  const ros = (x: number, y: number, z: number, ry: number, rx: number, k: number) => { const m = () => M.clone().multiply(T(x, y, z, ry, rx, 0, k)); b.add('brass', lathe([[0, 0.012], [0.01, 0.011], [0.016, 0.004], [0.026, 0.008], [0.034, 0.002], [0.036, 0]], 28).rotateX(Math.PI / 2), 0xffffff, m()); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.add('brass', new THREE.SphereGeometry(0.0055, 8, 6).scale(1.6, 1, 0.7).rotateZ(a).translate(Math.cos(a) * 0.026, Math.sin(a) * 0.026, 0.006), 0xffffff, m()); } };
  ros(0, 0.42, 0.055, 0, 0, 0.55); ros(0, 0.42, 0.045, Math.PI, 0, 0.55); ros(0, 0.23, 0.172, 0, 0, 1.15); for (const x of [-0.1, 0.1]) ros(x, 0.23, 0.172, 0, 0, 0.6); ros(w / 2 + 0.004, 0.225, 0.07, Math.PI / 2, 0, 1); ros(-w / 2 - 0.004, 0.225, 0.07, -Math.PI / 2, 0, 1);
  A('brass', tube([[0.18, 0.2, -0.03], [0.21, 0.2, -0.03], [0.222, 0.215, -0.045], [0.222, 0.3, -0.09]], 0.007, 16)); A('wood', lathe([[0, 0], [0.011, 0.003], [0.015, 0.02], [0.012, 0.042], [0, 0.048]], 16).rotateX(-0.45).translate(0.222, 0.295, -0.087), C.walnut);
}

export function flower(b: B, m: M4, r: number, col: number, seed: number) { const R = mulberry(seed); for (let k = 0; k < 3; k++) { const n = [7, 6, 4][k], s = [1, 0.75, 0.46][k]; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + k * 0.5 + R() * 0.2, c = new THREE.Color(col).multiplyScalar([1, 0.93, 0.82][k]); b.add('leaf', leaf(r * s * 1.25, r * s * 1.05, -0.35 - k * 0.3, 0.35, 3), c.getHex(), m.clone().multiply(T(0, k * r * 0.1, 0, a, [-0.05, -0.5, -0.95][k]))); } } b.add('enamel', new THREE.SphereGeometry(r * 0.16, 8, 6).translate(0, r * 0.3, 0), 0xf2c14a, m.clone()); }

export function counterTop(b: B) {
  const Y = COUNTER.y;
  // kek standı ve fanus (boş)
  { const m = () => T(-2.38, Y, 1.3); b.add('enamel', lathe(roundProfile([[0, 0], [0.075, 0], [0.07, 0.012], [0.02, 0.03], [0.016, 0.07], [0.03, 0.095], [0.155, 0.102], [0.163, 0.112], [0.155, 0.116], [0, 0.114]], 0.008, 3), 48), 0xfdfaf2, m()); b.add('brass', new THREE.TorusGeometry(0.163, 0.0028, 6, 56).rotateX(Math.PI / 2).translate(0, 0.112, 0), 0xffffff, m());
    b.add('glass', lathe([[0.142, 0.116], [0.142, 0.21], [0.138, 0.24], [0.12, 0.272], [0.09, 0.292], [0.05, 0.303], [0.0, 0.306]], 48), 0xffffff, m()); b.add('glass', new THREE.TorusGeometry(0.143, 0.0025, 6, 48).rotateX(Math.PI / 2).translate(0, 0.119, 0), 0xffffff, m()); b.add('brass', lathe([[0, 0.304], [0.012, 0.306], [0.007, 0.318], [0.017, 0.332], [0.013, 0.346], [0, 0.35]], 20), 0xffffff, m()); }
  // bahşiş kavanozu
  { const m = () => T(-0.93, Y, 1.5), R = mulberry(8); b.add('glass', lathe(roundProfile([[0, 0.004], [0.05, 0.004], [0.05, 0.1], [0.036, 0.122], [0.04, 0.135]], 0.012, 4), 32), 0xffffff, m()); b.add('glass', new THREE.TorusGeometry(0.04, 0.003, 6, 32).rotateX(Math.PI / 2).translate(0, 0.135, 0), 0xffffff, m());
    for (let i = 0; i < 34; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.034; b.add('brass', cyl(0.011, 0.011, 0.002, 12), 0xffffff, m().multiply(T(Math.cos(a) * d, 0.009 + (i / 34) * 0.034, Math.sin(a) * d, a, (R() - 0.5) * 0.8))); }
    for (const [a, c] of [[0.4, 0x9cc9a0], [2.4, 0xe6a6a6]]) b.add('cloth', new THREE.CylinderGeometry(0.013, 0.016, 0.075, 10, 1, true).translate(0, 0.085, 0), c, m().multiply(T(Math.cos(a) * 0.012, 0, Math.sin(a) * 0.012, 0, 0.25 * Math.sin(a), 0.3 * Math.cos(a))));
    const lab = () => cellUV(new THREE.CylinderGeometry(0.0508, 0.0508, 0.055, 14, 1, true, -0.85, 1.7), PR.tip, PR.w, PR.h); b.add('prints', lab(), 0xffffff, m().multiply(T(0, 0.055, 0))); b.add('prints', lab(), 0xffffff, m().multiply(T(0, 0.055, 0, Math.PI))); b.add('cloth', new THREE.TorusGeometry(0.039, 0.0035, 6, 28).rotateX(Math.PI / 2).translate(0, 0.121, 0), 0xc4213b, m()); }
  // vazo: şakayık ve anemon
  { const X = -2.02, Z = 1.5, R = mulberry(21); b.add('enamel', lathe(roundProfile([[0, 0], [0.036, 0], [0.05, 0.05], [0.026, 0.1], [0.032, 0.122], [0.027, 0.12], [0.02, 0.1]], 0.02, 5), 36), 0xbfe0ea, T(X, Y, Z)); const H: [number, number, number, number, number][] = [[0, 0.215, 0, 0.05, 0xf4b3bf], [-0.055, 0.185, 0.02, 0.042, 0xfff3e2], [0.052, 0.19, 0.03, 0.045, 0xe05468], [0.03, 0.2, -0.05, 0.038, 0xffdf8c], [-0.04, 0.21, -0.045, 0.036, 0xe88b9a], [0.0, 0.17, 0.06, 0.036, 0xf8cbd2]];
    H.forEach(([x, y, z, r, c], i) => { b.add('leaf', tube([[0, 0.09, 0], [x * 0.4, y * 0.75, z * 0.4], [x, y, z]], 0.0022, 8, 5), 0x4f8a50, T(X, Y, Z)); flower(b, T(X + x, Y + y, Z + z, 0, z * 7, -x * 7), r, c, i + 3); }); for (let i = 0; i < 12; i++) b.add('leaf', leaf(0.07 + R() * 0.045, 0.028, 0.55), [0x5d9a58, 0x3f7d4c, 0x86b56f][i % 3], T(X, Y + 0.11 + R() * 0.05, Z, i * 2.4, -0.2 - R() * 0.5)); }
  // tezgâh zili
  { const m = () => T(-0.93, Y, 1.24); b.add('wood', lathe([[0, 0], [0.043, 0], [0.043, 0.008], [0.036, 0.013], [0, 0.013]], 28), C.walnut, m()); b.add('brass', lathe([[0.036, 0.017], [0.036, 0.024], [0.03, 0.04], [0.016, 0.05], [0, 0.052]], 32), 0xffffff, m()); b.add('brass', lathe([[0.004, 0.05], [0.004, 0.06], [0.009, 0.064], [0, 0.068]], 14), 0xffffff, m()); }
}
