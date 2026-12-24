// Kabuk: zemin, duvarlar, lambri, pervazlar, tavan, ön cephe içi, tablolar, kara tahtalar.
import * as THREE from 'three';
import { PASS, ROOM } from '../../core/layout';
import { rbox } from '../shared/geo';
import { Batch, box, cellUV, mould, on, strip, T, type P2, type Wall } from './build';
import { BOARD, PR, type Cell } from './prints';
import type { MatKey } from './mats';
export const C = { cream: 0xfdf5e4, trim: 0xfaf5ea, wains: 0x3f7a66, wainsIn: 0x4a8873, pista: 0xa9cda4, pistaIn: 0xb9d8b3, dark: 0x1f5b4c, cherry: 0xa81029, butter: 0xffd35c, oak: 0xffffff, walnut: 0x9a7a66 };
type B = Batch<MatKey>;
const H = ROOM.h, LAM = 1.02;
const CASING: P2[] = [[0, -0.04], [0, 0.014], [0.012, 0.022], [0.055, 0.022], [0.062, 0.034], [0.078, 0.034], [0.084, 0]];
const PANEL: P2[] = [[-0.03, 0.004], [-0.012, 0.012], [0, 0.014], [0.01, 0.006], [0.016, 0.016], [0.026, 0.016], [0.03, 0]];
export const frame = (b: B, m: THREE.Matrix4, w: number, h: number, key: MatKey, color: number, t = 0.03) => b.add(key, mould(w, h, [[-0.004, 0.004], [-0.002, 0.014], [t * 0.3, 0.016], [t * 0.55, 0.026], [t, 0.024], [t, 0]]), color, m);

export function lambri(b: B, wall: Wall, a0: number, a1: number, top = LAM) {
  const len = a1 - a0, mid = (a0 + a1) / 2; if (len < 0.05) return; const n = Math.max(1, Math.round(len / 0.6)), pw = len / n, y0 = 0.15, y1 = top - 0.09;
  b.add('paint', new THREE.PlaneGeometry(len, top), C.wains, on(wall, mid, top / 2, 0.012));
  b.add('paint', strip(len, [[0.03, 0], [0.03, 0.105], [0.022, 0.12], [0.012, 0.128]]), C.wains, on(wall, mid, 0));
  if (top >= LAM) b.add('paint', strip(len, [[0.012, top - 0.06], [0.02, top - 0.045], [0.022, top - 0.02], [0.044, top - 0.008], [0.046, top + 0.008], [0, top + 0.014]]), C.wains, on(wall, mid, 0));
  const w = pw - 0.13, h = y1 - y0 - 0.05; if (w < 0.1 || h < 0.1) return;
  for (let i = 0; i < n; i++) { const m = () => on(wall, a0 + pw * (i + 0.5), (y0 + y1) / 2, 0.012); b.add('paint', mould(w, h, PANEL), C.wains, m()); b.add('paint', new THREE.PlaneGeometry(w - 0.06, h - 0.06).translate(0, 0, 0.004), C.wainsIn, m()); }
}
const face = (b: B, w: Wall, a0: number, a1: number, y0: number, y1: number, out = 0) => b.add('wall', new THREE.PlaneGeometry(a1 - a0, y1 - y0), C.cream, on(w, (a0 + a1) / 2, (y0 + y1) / 2, out));

export function poster(b: B, wall: Wall, a: number, y: number, h: number, c: Cell, key: MatKey = 'woodY', col = C.oak) { const w = (h * c[2]) / c[3]; b.add('prints', cellUV(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.008), c, PR.w, PR.h), 0xffffff, on(wall, a, y)); frame(b, on(wall, a, y), w, h, key, col, 0.026); }
export function slate(b: B, wall: Wall, a: number, y: number, w: number, h: number, c: Cell, key: MatKey = 'woodY', out = 0) { b.add('board', cellUV(new THREE.PlaneGeometry(w, h).translate(0, 0, 0.01), c, BOARD.w, BOARD.h), 0xffffff, on(wall, a, y, out)); frame(b, on(wall, a, y, out), w, h, key, C.oak, 0.045); }

export function shell(b: B) {
  const { x0, x1, sz1: Z } = ROOM, W = x1 - x0;
  b.add('floor', new THREE.PlaneGeometry(W, Z + 0.05).rotateX(-Math.PI / 2).translate(0, 0, (Z + 0.05) / 2));
  b.add('brass', box(1.0, 0.012, 0.09, -3, 0.004, Z + 0.03)); // kapı eşiği
  // tavan, çerçeveli
  b.add('wall', new THREE.PlaneGeometry(W, Z).rotateX(Math.PI / 2).translate(0, H, Z / 2), 0xfffaf0);
  b.add('paint', mould(W, Z, [[-0.17, 0], [-0.17, 0.016], [-0.155, 0.022], [-0.12, 0.028], [-0.075, 0.055], [-0.045, 0.095], [-0.032, 0.105], [-0.03, 0.13], [-0.012, 0.142], [0, 0.146]]), C.trim, T(0, H, Z / 2, 0, Math.PI / 2));
  for (const [cx, w] of [[-2.2, 3.5], [2.2, 3.5]] as const) b.add('paint', mould(w, Z - 1.1, PANEL), C.trim, T(cx, H, Z / 2, 0, Math.PI / 2));
  // yan duvarlar
  for (const w of ['left', 'right'] as const) { face(b, w, 0, Z, 0, H); lambri(b, w, 0, Z); }
  // bölme duvarının dükkân yüzü + PASS çerçevesi
  face(b, 'div', x0, PASS.x0, 0, H, 0.004); face(b, 'div', PASS.x1, x1, 0, H, 0.004); face(b, 'div', PASS.x0, PASS.x1, PASS.h, H, 0.004); // kitchen'ın sıvasının 4 mm önünde
  lambri(b, 'div', x0, PASS.x0 - 0.12); lambri(b, 'div', PASS.x1 + 0.12, x1);
  // PASS söveleri ve ahşap lento kitchen modülünde (z 0.055'e dek taşar)
  // ön cephe içi: kapı, vasistas ve vitrin boşlukları
  const D0 = -3.5, D1 = -2.5, DH = 2.2, V0 = 2.28, V1 = 2.75, P0 = -1.9, P1 = 3.9, S0 = 0.55, S1 = 2.6;
  face(b, 'front', x0, D0, 0, H); face(b, 'front', D0, D1, V1, H); face(b, 'front', D1, P0, 0, H); face(b, 'front', P0, P1, S1, H); face(b, 'front', P0, P1, 0, S0); face(b, 'front', P1, x1, 0, H);
  lambri(b, 'front', x0, D0 - 0.09); lambri(b, 'front', D1 + 0.09, P0 - 0.09); lambri(b, 'front', P1 + 0.09, x1); lambri(b, 'front', P0 - 0.09, P1 + 0.09, S0 - 0.03);
  b.add('paint', mould(D1 - D0, V1 + 0.4, CASING), C.trim, on('front', -3, (V1 - 0.4) / 2)); b.add('paint', box(1, V0 - DH, 0.07, -3, (V0 + DH) / 2, Z + 0.005), C.trim);
  b.add('paint', mould(P1 - P0, S1 - S0, CASING), C.trim, on('front', (P0 + P1) / 2, (S0 + S1) / 2));
  b.add('marble', rbox(P1 - P0 + 0.16, 0.03, 0.27, 0.008, 2).translate((P0 + P1) / 2, S0 - 0.005, Z - 0.085)); // iç denizlik
  // keten valans: pirinç korniş, pilili, fistolu
  b.add('brass', new THREE.CylinderGeometry(0.009, 0.009, P1 - P0 - 0.02, 10).rotateZ(Math.PI / 2).translate((P0 + P1) / 2, S1 - 0.05, Z - 0.045));
  { const n = 348, p: number[] = [], c: number[] = [], ix: number[] = [], w = P1 - P0 - 0.04, sc = w / 29; for (let i = 0; i <= n; i++) { const x = P0 + 0.02 + (w * i) / n, u = ((x - P0) / sc) % 1, d = 0.2 + 0.045 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)), st = Math.floor((x - P0) / sc) % 2; for (let j = 0; j <= 3; j++) { const t = j / 3; p.push(x, S1 - 0.035 - t * d, Z - 0.045 - Math.sin((x / sc) * Math.PI * 2) * 0.011 * (0.3 + t)); const k = new THREE.Color(st ? 0xfdf8ec : 0xa9cda4); c.push(k.r * 1.4, k.g * 1.4, k.b * 1.4); } if (i) for (let j = 0; j < 3; j++) { const a = (i - 1) * 4 + j, e = i * 4 + j; ix.push(a, e, a + 1, e, e + 1, a + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); b.add('cloth', g); }
  // kara tahtalar
  slate(b, 'div', 0, 2.785, 4.3, 0.478, BOARD.head, 'woodY', 0.066); b.add('woodY', box(4.38, 0.556, 0.062, 0, 2.785, 0.035), C.walnut); slate(b, 'div', -3.7, 1.92, 1.05, 1.343, BOARD.side); slate(b, 'front', -4.02, 1.83, 0.72, 1.118, BOARD.small);
  b.add('woodY', box(0.5, 0.012, 0.04, -3.7, 1.22, 0.03)); // tebeşirlik
  // posterler
  poster(b, 'front', -2.2, 1.78, 0.52, PR.p0, 'brass'); poster(b, 'right', 3.15, 1.85, 0.66, PR.p1); poster(b, 'right', 4.02, 1.85, 0.66, PR.p2); poster(b, 'right', 4.89, 1.85, 0.66, PR.p3); poster(b, 'left', 3.4, 1.8, 0.8, PR.p3, 'brass'); poster(b, 'left', 2.5, 1.8, 0.8, PR.p0, 'brass');
}
