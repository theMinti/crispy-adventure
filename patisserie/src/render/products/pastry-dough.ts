// Çiğ hamur yardımcıları: pay edilen top ve kruvasan laminasyon tabakası (mektup katlama).
import * as THREE from 'three';
import { food } from '../food';
import { mesh } from '../shared/geo';
import { clamp, lerp, mulberry, smooth } from '../../core/rng';
import type { FoodKind, FoodMaterial } from '../contracts';
import { fbm, noise, rings } from './pastry-geo';
const mats = new Map<string, FoodMaterial>(); // aynı renkteki hamurlar malzeme paylaşır
const mat = (kind: FoodKind, color: string, gloss: number) => { const k = kind + color; let m = mats.get(k); if (!m) mats.set(k, (m = food(kind, { color, gloss, bake: 0, vertexColors: true }))); return m; };
let ballN = 0;
/** Pay edilmiş hamur parçası; g gerçek gram (yoğunluk ~1,15). Tabanı y=0. */
export function createDoughBall(color: string, g: number): THREE.Object3D {
  const s = ++ballN % 7, R = Math.cbrt((3 * Math.max(4, g)) / (4 * Math.PI * 1.15)) / 100, NR = 20, NS = 34, q = rings(NR, NS), P = new Float32Array(q.n * 3), C = new Float32Array(q.n * 3), rnd = mulberry(s * 71 + 3), ca = rnd() * 6.28;
  for (let i = 0; i < q.n; i++) { const t = i === 0 ? 0 : i === q.n - 1 ? 1 : (Math.floor((i - 1) / NS) + 1) / (NR + 1), a = i === 0 ? 0 : ((i - 1) % NS) / NS * Math.PI * 2, f = Math.PI * (1 - t), x = Math.cos(a) * Math.sin(f), y = Math.cos(f), z = Math.sin(a) * Math.sin(f), fold = smooth(0.12, 0, Math.abs(x * Math.cos(ca) + z * Math.sin(ca) + 0.25 * noise(x * 2, y * 2, z * 2, s))) * smooth(0.1, 0.7, y), r = R * (1 + 0.13 * fbm(x * 1.7, y * 1.7, z * 1.7, s, 3) - 0.07 * fold);
    const k = 1 - 0.14 * fold; P[i * 3] = x * r * 1.07; P[i * 3 + 1] = Math.max(0, y * r * 0.9 + R * 0.7); P[i * 3 + 2] = z * r * 1.07; C[i * 3] = k; C[i * 3 + 1] = k * 0.99; C[i * 3 + 2] = k * 0.96; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(q.index); geo.computeVertexNormals(); const o = mesh(geo, mat('dough', color, 0.3)); o.name = 'dough-ball'; return o;
}

export const SHEET_L = 0.42, SHEET_W = 0.24;
const TH = 0.011, BT = 0.0055, NL = 72, NW = 14;
/** Hamur tabakası. folds: bitmiş tur; progress 0..1: sağ üçte bir kapanır, sonra sol üstüne gelir.
 *  Tek nesneyi canlandırmak için: obj.userData.setProgress(p). Uzun kenar x; taban y=0. */
export function createDoughSheet(color: string, folds: number, progress: number): THREE.Object3D {
  const group = new THREE.Group(), L = SHEET_L, F = Math.max(0, Math.round(folds)), open = F === 0, gap = open ? BT : 0, r1 = (TH * 1.05 + gap) / 2, r2 = TH * 1.08 + gap;
  // menteşeler: kıvrım payı düşülünce kanat uçları karşı kenara tam oturur
  const A = L / 2 - Math.PI * r1, B = L / 2 - Math.PI * r2, h1 = (2 * A - B) / 3, h2 = (2 * B - A) / 3;
  // dış zarf: üst/alt yüz + kenar; kenarda her tur 3 katına çıkan katman çizgisi
  const lines = Math.min(27, 3 ** F), rows = open ? 3 : Math.min(54, lines * 6), prof: [number, number][] = []; // [w −1..1, h −1..1] kapalı kesit
  for (let i = 0; i <= NW; i++) prof.push([-1 + 2 * i / NW, 1]); for (let i = 1; i < rows; i++) prof.push([1, 1 - 2 * i / rows]); for (let i = 0; i <= NW; i++) prof.push([1 - 2 * i / NW, -1]); for (let i = 1; i < rows; i++) prof.push([-1, -1 + 2 * i / rows]);
  const strip = (s0: number, s1: number, half: number, th: number, off: number, pts: [number, number][], nl: number, layered: boolean) => {
    const M = pts.length, caps = layered ? rows + 1 : 0, CW = 10, n = (nl + 1) * M + 2 * caps * (CW + 1), P = new Float32Array(n * 3), C = new Float32Array(n * 3).fill(1), ix: number[] = [], v = (i: number, j: number) => i * M + (j % M);
    for (let i = 0; i < nl; i++) for (let j = 0; j < M; j++) ix.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1));
    if (!layered) for (const [i, f] of [[0, 1], [nl, 0]]) for (let j = 1; j < M - 1; j++) ix.push(v(i, 0), f ? v(i, j + 1) : v(i, j), f ? v(i, j) : v(i, j + 1));
    for (let e = 0; e < 2 && caps; e++) { const o = (nl + 1) * M + e * caps * (CW + 1); for (let i = 0; i < rows; i++) for (let j = 0; j < CW; j++) { const a = o + i * (CW + 1) + j, b = a + 1, c = a + CW + 1, d = c + 1; if (e) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); } }
    const butter = (h: number, w: number, s: number): number => { if (!layered || open) return 0; const f = ((h * 0.5 + 0.5) * lines + 0.06 * noise(w * 9, s * 30, F, 3)) % 1; return smooth(0.3, 0.42, f) * smooth(0.72, 0.6, f) * smooth(0.98, 0.85, Math.abs(h)) * lerp(1, 0.6, smooth(3, 27, lines)); };
    const put = (k: number, s: number, w: number, h: number, edge: boolean) => {
      // merkez çizgisi: önce sağ (1), sonra sol (2) kanat menteşesinde kıvrılır
      const pr = prog, f1 = Math.PI * smooth(0, 0.5, pr), f2 = Math.PI * smooth(0.5, 1, pr), right = s > h1, left = s < -h2, hg = right ? h1 : h2, sg = right ? 1 : -1, f = right ? f1 : left ? f2 : 0, r = right ? r1 : r2, d = right ? s - h1 : left ? -s - h2 : 0, base = TH / 2 + (open ? gap / 2 : 0);
      let x = s, y = base, an = 0; if (f > 1e-4 && d > 0) { const arc = f * r, u = Math.min(d, arc); an = u / r; x = sg * (hg + Math.sin(an) * r); y = base + r * (1 - Math.cos(an)); if (d > arc) { x += sg * Math.cos(an) * (d - arc); y += Math.sin(an) * (d - arc); } }
      const cr = 1 - 0.035 * Math.abs(noise(s * 24, w * 3, F, 5)), wd = half * cr * (1 + 0.004 * Math.sin(s * 60)), z = w * wd, H = off - (open ? gap / 2 : 0) + h * th / 2 * (1 + 0.05 * noise(s * 28, w * 4, 2, 5)) * (Math.abs(w) > 0.99 && Math.abs(h) > 0.99 ? 0.82 : 1);
      P[k * 3] = x - sg * Math.sin(an) * H; P[k * 3 + 1] = Math.max(0.0001, y + Math.cos(an) * H); P[k * 3 + 2] = z;
      if (layered) { const b = edge ? butter(h, w, s) : 0, fl = 1 - 0.05 * Math.max(0, noise(s * 60, w * 9, 1, 5)), but = open ? 0 : 0.09 * smooth(0.1, 0.5, noise(s * 16, w * 3.5, 8, 5)); C[k * 3] = fl * lerp(1, 1.03, b); C[k * 3 + 1] = fl * lerp(1, 0.8, b) * (1 - but * 0.3); C[k * 3 + 2] = fl * lerp(1, 0.2, b) * (1 - but * 1.6); } };
    let prog = 0; const run = (p: number) => { prog = p; for (let i = 0; i <= nl; i++) { const s = lerp(s0, s1, i / nl); for (let j = 0; j < M; j++) put(v(i, j), s, pts[j][0], pts[j][1], Math.abs(pts[j][0]) > 0.999); } for (let e = 0; e < 2 && caps; e++) for (let i = 0; i <= rows; i++) for (let j = 0; j <= CW; j++) put((nl + 1) * M + e * caps * (CW + 1) + i * (CW + 1) + j, e ? s1 : s0, -1 + 2 * j / CW, 1 - 2 * i / rows, true); };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setIndex(ix); return { geo, run(p: number) { run(p); geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); } };
  };
  const dough = strip(-L / 2, L / 2, SHEET_W / 2, TH, 0, prof, NL, true), list = [dough]; group.add(mesh(dough.geo, mat('dough', color, 0.3)));
  if (open) { const bp: [number, number][] = []; for (let i = 0; i <= 8; i++) bp.push([-1 + i / 4, 1]); for (let i = 0; i <= 8; i++) bp.push([1 - i / 4, -1]); const b = strip(-L / 2 + 0.012, h1 - 0.004, SHEET_W / 2 - 0.012, BT, TH / 2 + BT / 2, bp, 48, false); list.push(b); group.add(mesh(b.geo, mat('butter', '#f9dc6e', 0.45))); }
  let cur = -1; const setProgress = (p: number) => { p = clamp(p); if (Math.abs(p - cur) < 0.002) return; cur = p; for (const q of list) q.run(p); }; setProgress(progress);
  group.name = 'dough-sheet'; group.userData = { setProgress, dispose() { for (const q of list) q.geo.dispose(); } }; return group;
}
