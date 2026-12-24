// Bistro takımı, duvar rafları, bitkiler, avize ve sarkıtlar, paspas, şemsiyelik, kapı kanadı.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOM, SEATS } from '../../core/layout';
import { mulberry } from '../../core/rng';
import { lathe, rbox, roundProfile } from '../shared/geo';
import { Batch, bar, box, cellUV, cyl, leaf, mould, on, T, tube, type P2 } from './build';
import { flower } from './counter';
import type { MatKey } from './mats';
import { PR, type Cell } from './prints';
import { C } from './shell';
type B = Batch<MatKey>; type M4 = THREE.Matrix4;

function chair(b: B, M: M4) { // yüzü +z; Thonet tarzı bükme ahşap
  const A = (k: MatKey, g: THREE.BufferGeometry, c = C.walnut) => b.add(k, g, c, M.clone()), r = 0.0125;
  A('woodY', new THREE.TorusGeometry(0.195, 0.016, 8, 40).rotateX(Math.PI / 2).translate(0, 0.44, 0)); A('cloth', lathe(roundProfile([[0, 0.44], [0.188, 0.44], [0.19, 0.468], [0.15, 0.478], [0, 0.48]], 0.014, 4), 36), 0xb5243c); A('woodY', new THREE.TorusGeometry(0.17, 0.0085, 6, 32).rotateX(Math.PI / 2).translate(0, 0.2, 0));
  for (const s of [-1, 1]) A('woodY', tube([[s * 0.13, 0.43, 0.135], [s * 0.145, 0.22, 0.155], [s * 0.165, 0, 0.19]], r, 10, 8));
  A('woodY', tube([[-0.17, 0, -0.22], [-0.15, 0.22, -0.165], [-0.155, 0.45, -0.15], [-0.175, 0.68, -0.2], [-0.12, 0.86, -0.235], [0, 0.895, -0.245], [0.12, 0.86, -0.235], [0.175, 0.68, -0.2], [0.155, 0.45, -0.15], [0.15, 0.22, -0.165], [0.17, 0, -0.22]], r, 60, 8));
  A('woodY', tube([[-0.09, 0.45, -0.165], [-0.105, 0.64, -0.2], [-0.07, 0.76, -0.222], [0, 0.79, -0.228], [0.07, 0.76, -0.222], [0.105, 0.64, -0.2], [0.09, 0.45, -0.165]], 0.009, 36, 6));
}
function table(b: B, x: number, z: number, seed: number) {
  const m = () => T(x, 0, z); b.add('marble', lathe([[0, 0.733], [0.3, 0.733], [0.31, 0.737], [0.31, 0.753], [0.303, 0.759], [0, 0.759]], 56), 0xffffff, m()); b.add('brass', lathe([[0.312, 0.731], [0.3155, 0.733], [0.3155, 0.752], [0.312, 0.754]], 56), 0xffffff, m());
  b.add('paint', lathe(roundProfile([[0.11, 0.733], [0.03, 0.7], [0.022, 0.6], [0.034, 0.56], [0.022, 0.52], [0.022, 0.22], [0.045, 0.16], [0.05, 0.1], [0, 0.09]].reverse() as P2[], 0.012, 3), 24), C.dark, m());
  for (let i = 0; i < 3; i++) b.add('paint', tube([[0.03, 0.14, 0], [0.12, 0.13, 0], [0.2, 0.04, 0], [0.25, 0.018, 0]], 0.016, 14, 8), C.dark, T(x, 0, z, (i / 3) * 6.283 + 0.5));
  b.add('enamel', lathe(roundProfile([[0, 0], [0.024, 0], [0.028, 0.04], [0.012, 0.075], [0.015, 0.09]], 0.012, 4), 24), seed ? 0xffd35c : 0xf6b9c2, T(x - 0.02, 0.759, z + 0.03)); for (let i = 0; i < 2; i++) { const a = i * 2.4 + seed; b.add('leaf', bar([0, 0.07, 0], [Math.cos(a) * 0.02, 0.14 + i * 0.02, Math.sin(a) * 0.02], 0.0015, 5), 0x4f8a50, T(x - 0.02, 0.759, z + 0.03)); flower(b, T(x - 0.02 + Math.cos(a) * 0.02, 0.759 + 0.14 + i * 0.02, z + 0.03 + Math.sin(a) * 0.02, 0, 0.3, 0.2), 0.026, seed ? 0xe05468 : 0xfff3e2, i + seed); }
  b.add('paint', rbox(0.1, 0.06, 0.035, 0.004, 1), 0xf6f0de, T(x + 0.03, 0.79, z - 0.1, 0.3)); // peçetelik
}
const POT = (r: number, h: number): P2[] => roundProfile([[0, 0], [r * 0.72, 0], [r * 0.96, h * 0.86], [r, h * 0.86], [r, h], [r * 0.9, h], [r * 0.86, h * 0.88], [0, h * 0.88]], r * 0.05, 2);
function plant(b: B, M: M4, r: number, h: number, pot: number, kind: 'bush' | 'trail' | 'tall' | 'herb', seed: number) {
  const R = mulberry(seed), G = [0x4c8f55, 0x376f46, 0x6fa85f, 0x2f6447]; b.add('enamel', lathe(POT(r, h), 32), pot, M.clone()); b.add('cloth', new THREE.CircleGeometry(r * 0.88, 20).rotateX(-Math.PI / 2).translate(0, h * 0.9, 0), 0x4a3222, M.clone());
  if (kind === 'tall') { for (let i = 0; i < 13; i++) { const a = i * 2.4, H = 0.45 + (i / 13) * 0.85, d = 0.05 + R() * 0.05, top = [Math.cos(a) * d * 2.4, H, Math.sin(a) * d * 2.4]; b.add('leaf', tube([[Math.cos(a) * 0.03, h * 0.88, Math.sin(a) * 0.03], [Math.cos(a) * d, H * 0.7 + h * 0.3, Math.sin(a) * d], top], 0.005, 8, 5), 0x5b8f4e, M.clone()); b.add('leaf', leaf(0.3 + R() * 0.1, 0.17 + R() * 0.05, 0.75, 0.2, 7), G[i % 4], M.clone().multiply(T(top[0], top[1], top[2], Math.PI / 2 - a, 0.1 - (i / 13) * 0.75))); } return; }
  if (kind === 'trail') { for (let i = 0; i < 7; i++) { const a = 0.35 + (i / 7) * 5.8, L = 0.16 + R() * 0.34, pts = [[0, h * 0.9, 0], [Math.cos(a) * r * 0.8, h * 1.12, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 1.35, h * 0.8, Math.sin(a) * r * 1.35], [Math.cos(a) * r * 1.5, h * 0.8 - L, Math.sin(a) * r * 1.45]]; b.add('leaf', tube(pts, 0.002, 12, 4), 0x5b8f4e, M.clone()); const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal'); for (let j = 1; j < 9; j++) { const p = cv.getPoint(j / 8.5); b.add('leaf', leaf(0.05 + R() * 0.02, 0.042, 0.7, 0.2, 3), G[(i + j) % 4], M.clone().multiply(T(p.x, p.y, p.z, R() * 6.28, 0.2 - R() * 0.4))); } } return; }
  const n = kind === 'herb' ? 34 : 26; for (let i = 0; i < n; i++) { const a = i * 2.4, t = i / n, L = kind === 'herb' ? 0.045 + R() * 0.02 : 0.13 + R() * 0.07, d = r * (0.95 - t * 0.7), y = h * 0.95 + t * (kind === 'herb' ? r * 1.5 : 0.1); b.add('leaf', leaf(L, L * (kind === 'herb' ? 0.62 : 0.5), 0.8 - t * 0.5, 0.25, 4), G[(i + seed) % 4], M.clone().multiply(T(Math.cos(a) * d * 0.7, y, Math.sin(a) * d * 0.7, Math.PI / 2 - a, 0.35 - t * 1.5))); }
}
function shelves(b: B) { // sağ duvar, z 0.35..2.35: çaylar, reçeller
  const z0 = 0.4, z1 = 2.3, L = z1 - z0, zc = (z0 + z1) / 2, D = 0.2, x = ROOM.x1, R = mulberry(4), tins: Cell[] = [PR.t0, PR.t1, PR.t2, PR.t3], tc = [0x1f5b4c, 0xc4213b, 0xf4c64a, 0x3f4b8f], jc = [0x8e1023, 0xe0782a, 0x4a1a4a, 0xd4a020, 0xb5243c];
  [1.32, 1.68, 2.04].forEach((y, r) => {
    b.add('wood', rbox(L, 0.026, D, 0.005, 1), C.oak, on('right', zc, y, D / 2)); b.add('brass', bar([-L / 2, 0, 0], [L / 2, 0, 0], 0.004), 0xffffff, on('right', zc, y + 0.045, D - 0.01)); for (const z of [z0 + 0.02, zc, z1 - 0.02]) b.add('brass', bar([0, 0.01, 0], [0, 0.046, 0], 0.004), 0xffffff, on('right', z, y, D - 0.01));
    for (const z of [z0 + 0.25, z1 - 0.25]) b.add('brass', tube([[0, -0.013, D - 0.03], [0, -0.05, D * 0.45], [0, -0.15, 0.006]], 0.006, 10, 6), 0xffffff, on('right', z, y));
    const Y = y + 0.013; let z = z0 + 0.1;
    if (r === 1) for (; z < z1 - 0.4; z += 0.105) { const c = jc[Math.floor(R() * 5)], m = () => T(x - 0.1 + (R() - 0.5) * 0.015, Y, z, -Math.PI / 2 + (R() - 0.5) * 0.3); const M = m(); b.add('enamel', lathe(roundProfile([[0, 0.004], [0.037, 0.004], [0.037, 0.078], [0, 0.08]], 0.008, 3), 20), c, M.clone()); b.add('glass', lathe(roundProfile([[0, 0], [0.041, 0], [0.041, 0.085], [0.032, 0.097]], 0.01, 3), 20), 0xffffff, M.clone()); b.add('cloth', lathe([[0.05, 0.088], [0.043, 0.1], [0.036, 0.108], [0, 0.111]], 20), [0xf9e4e0, 0xbfe0ea, 0xdcebd8][Math.floor(R() * 3)], M.clone()); b.add('prints', cellUV(new THREE.CylinderGeometry(0.0418, 0.0418, 0.034, 8, 1, true, -0.6, 1.2), PR.jam, PR.w, PR.h).translate(0, 0.044, 0), 0xffffff, M.clone()); }
    else for (let i = 0; z < z1 - (r ? 0.1 : 0.55); i++, z += 0.142) { const k = (i + r) % 4, M = T(x - 0.1, Y, z, -Math.PI / 2 + (R() - 0.5) * 0.25), h = i % 3 === 1 ? 0.13 : 0.165; b.add('enamel', cyl(0.056, 0.056, h, 28, 0, h / 2), tc[k], M.clone()); b.add('brass', lathe([[0.0575, h - 0.03], [0.0585, h], [0.05, h + 0.012], [0.02, h + 0.016], [0.008, h + 0.018], [0.011, h + 0.028], [0, h + 0.032]], 28), 0xffffff, M.clone()); b.add('prints', cellUV(new THREE.CylinderGeometry(0.0568, 0.0568, 0.084, 12, 1, true, -0.95, 1.9), tins[k], PR.w, PR.h).translate(0, h * 0.45, 0), 0xffffff, M.clone()); }
    if (r === 0) plant(b, T(x - 0.1, Y, z1 - 0.2), 0.07, 0.11, 0xfaf3e2, 'trail', 6); if (r === 1) { for (let i = 0; i < 4; i++) b.add('enamel', lathe([[0.0, 0], [0.03, 0], [0.052, 0.02], [0.062, 0.052], [0.059, 0.052], [0.045, 0.018]], 28), [0xfdfaf2, 0xbfe0ea, 0xf6cfd4, 0xfdfaf2][i], T(x - 0.1, Y + i * 0.018, z1 - 0.18)); }
  });
}
function lights(b: B) {
  const H = ROOM.h, rose = (x: number, z: number, r = 0.09) => b.add('paint', lathe([[0, H - 0.03], [r * 0.4, H - 0.028], [r * 0.6, H - 0.016], [r, H - 0.012], [r * 1.1, H]], 36), 0xfaf5ea, T(x, 0, z)), ball = (x: number, y: number, z: number, r: number) => { b.add('globe', new THREE.SphereGeometry(r, 28, 20).translate(x, y, z)); b.add('brass', lathe([[r * 0.55, r * 0.8], [r * 0.5, r * 0.98], [r * 0.2, r * 1.12], [0.008, r * 1.3]], 24), 0xffffff, T(x, y, z)); };
  // avize: pirinç halka, altı küre
  { const x = 0.55, z = 3.75, y = 2.5; rose(x, z, 0.16); b.add('brass', bar([x, y - 0.02, z], [x, H - 0.02, z], 0.008)); b.add('brass', lathe([[0, -0.11], [0.012, -0.1], [0.03, -0.06], [0.05, -0.02], [0.035, 0.03], [0.014, 0.07], [0, 0.08]], 28), 0xffffff, T(x, y, z)); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.3, c = Math.cos(a), s = Math.sin(a), q = (r: number, h: number) => [x + c * r, y + h, z + s * r]; b.add('brass', tube([q(0.03, 0), q(0.17, -0.075), q(0.31, -0.05), q(0.4, 0.03)], 0.0075, 18, 8)); b.add('brass', lathe([[0, 0], [0.012, 0.002], [0.034, 0.014], [0.036, 0.022], [0.02, 0.024]], 20), 0xffffff, T(...(q(0.4, 0.028) as [number, number, number]))); b.add('globe', new THREE.SphereGeometry(0.068, 24, 18).translate(...(q(0.4, 0.11) as [number, number, number]))); } }
  for (const x of [-2.2, 1.4]) { rose(x, 1.3); b.add('brass', bar([x, 2.32, 1.3], [x, H - 0.02, 1.3], 0.004)); ball(x, 2.22, 1.3, 0.1); } // ad panosunun önünü kapatmasın
  { const x = 3.2, z = 4.58; rose(x, z); b.add('brass', bar([x, 2.16, z], [x, H - 0.02, z], 0.004)); ball(x, 2.05, z, 0.12); }
}
function umbrellas(b: B, x: number, z: number) {
  b.add('enamel', lathe(roundProfile([[0, 0.012], [0.105, 0.012], [0.115, 0.5], [0.122, 0.51], [0.115, 0.515], [0.108, 0.5], [0.1, 0.03], [0, 0.03]], 0.01, 3), 36), 0xfaf3e2, T(x, 0, z)); for (const y of [0.06, 0.46]) b.add('brass', new THREE.TorusGeometry(0.108 + y * 0.018, 0.005, 6, 40).rotateX(Math.PI / 2), 0xffffff, T(x, y, z));
  ([[0xc4213b, 0.05, 0.4, 0.09], [0x3f4b8f, -0.045, 2.6, 0.1], [0xffd35c, 0.0, 4.4, 0.08]] as const).forEach(([c, dx, a, t], i) => { const m = () => T(x + Math.cos(a) * 0.05 + dx * 0.3, 0.04, z + Math.sin(a) * 0.05, a, t, t * 0.6), n = 40, p: P2[] = [[0.006, 0], [0.02, 0.1], [0.034, 0.36], [0.03, 0.5], [0.012, 0.58], [0.007, 0.6]], g = lathe(p, n), q = g.attributes.position; for (let j = 0; j < q.count; j++) { const an = Math.atan2(q.getZ(j), q.getX(j)), k = 1 + 0.22 * Math.sin(an * 8 + q.getY(j) * 6); q.setX(j, q.getX(j) * k); q.setZ(j, q.getZ(j) * k); } g.computeVertexNormals(); b.add('cloth', g, c, m()); b.add('wood', tube([[0, 0.58, 0], [0, 0.74, 0], [0.012, 0.79, 0], [0.04, 0.805, 0], [0.066, 0.785, 0], [0.07, 0.76, 0]], 0.008, 20, 8), i ? C.walnut : C.oak, m()); });
}
export function furniture(b: B) {
  for (const s of SEATS) chair(b, T(s.p[0], 0, s.p[2], s.yaw)); table(b, 3.2, 4.0, 0); table(b, 3.2, 5.15, 1); shelves(b); lights(b); umbrellas(b, -4.24, 5.72);
  plant(b, T(4.2, 0, 5.68), 0.17, 0.3, 0xfaf3e2, 'tall', 2); plant(b, T(-4.2, 0, 0.42), 0.16, 0.28, 0xbfe0ea, 'tall', 9); plant(b, T(-1.62, 0.56, 5.9), 0.065, 0.1, 0xc4704a, 'herb', 1); plant(b, T(-1.42, 0.56, 5.91), 0.055, 0.085, 0xfaf3e2, 'herb', 2); plant(b, T(3.6, 0.56, 5.9), 0.075, 0.115, 0xbfe0ea, 'bush', 3); plant(b, T(3.35, 0.56, 5.91), 0.055, 0.085, 0xc4704a, 'herb', 5);
  b.add('prints', cellUV(new THREE.PlaneGeometry(0.88, 0.528).rotateX(-Math.PI / 2).rotateY(Math.PI), PR.mat, PR.w, PR.h), 0xffffff, T(-3, 0.013, 5.02)); b.add('cloth', rbox(0.9, 0.012, 0.548, 0.005, 1), 0x23493d, T(-3, 0.006, 5.02));
  // sol duvar askılığı
  b.add('woodY', rbox(0.9, 0.08, 0.02, 0.006, 1), C.oak, on('left', 4.5, 1.72, 0.012)); for (let i = 0; i < 5; i++) b.add('brass', tube([[0, 0, 0.02], [0, -0.01, 0.055], [0, 0.03, 0.075]], 0.006, 10, 6), 0xffffff, on('left', 4.14 + i * 0.18, 1.72));
  b.add('cloth', new THREE.CylinderGeometry(0.02, 0.1, 0.62, 28, 6, true).scale(1, 1, 0.45), 0xf6d9a8, on('left', 4.32, 1.41, 0.075)); // asılı önlük/bez çanta
}

/** Kapı kanadı: menteşe yerel x=0, kanat +x'e uzanır; ± z yüzleri aynı */
export function door(b: B) {
  const w = 0.985, h = 2.18, t = 0.045, y0 = 0.018, st = 0.115, kick = 0.62, gx = w / 2, gy = (kick + h - st) / 2, gw = w - st * 2, gh = h - st - kick, P: P2[] = [[-0.002, -0.012], [0.004, 0.004], [0.018, 0.008], [0.024, 0]];
  b.add('paint', rbox(st, h - y0, t, 0.004, 1).translate(st / 2, (h + y0) / 2, 0), C.pista); b.add('paint', rbox(st, h - y0, t, 0.004, 1).translate(w - st / 2, (h + y0) / 2, 0), C.pista); b.add('paint', box(gw, st, t, gx, h - st / 2, 0), C.pista); b.add('paint', box(gw, kick - y0, t, gx, (kick + y0) / 2, 0), C.pista);
  b.add('glass', new THREE.PlaneGeometry(gw, gh).translate(gx, gy, 0));
  for (const s of [0, 1]) { const m = (x: number, y: number) => T(x, y, (s ? -1 : 1) * t / 2, s * Math.PI); b.add('paint', mould(gw, gh, P), C.pistaIn, m(gx, gy)); b.add('paint', mould(gw - 0.1, 0.3, [[-0.04, 0.01], [-0.012, 0.003], [0, 0.003], [0.004, 0.01], [0.018, 0.012], [0.022, 0]]), C.pistaIn, m(gx, 0.41)); b.add('paint', new THREE.PlaneGeometry(gw - 0.18, 0.22).translate(0, 0, 0.01), C.pistaIn, m(gx, 0.41)); b.add('brass', box(w - 0.06, 0.15, 0.003), 0xffffff, m(gx, 0.115));
    const q = s ? -1 : 1, X = w - st / 2; b.add('brass', rbox(0.05, 0.3, 0.006, 0.003, 2).translate(X, 1.04, (q * t) / 2)); b.add('brass', tube([[X, 0.95, (q * t) / 2], [X, 0.95, q * 0.06], [X, 0.98, q * 0.07], [X, 1.1, q * 0.07], [X, 1.13, q * 0.06], [X, 1.13, (q * t) / 2]], 0.0095, 30, 10)); }
  for (const y of [0.25, 1.1, 1.95]) b.add('brass', cyl(0.011, 0.011, 0.1, 10, -0.004, y, -t / 2 - 0.004));
}
/** Kapıdaki asılı tabela: iki yüzü de aynı yazar; açık/kapalı iki geometri */
export const doorSign = (c: Cell) => { const f = () => cellUV(new THREE.PlaneGeometry(0.26, 0.13).translate(0, 0, 0.003), c, PR.w, PR.h); return mergeGeometries([f(), f().rotateY(Math.PI)])!; };
export const bell = () => lathe([[0.0, 0], [0.008, -0.002], [0.016, -0.012], [0.02, -0.036], [0.03, -0.054], [0.028, -0.054], [0.018, -0.036], [0, -0.012]], 28);
