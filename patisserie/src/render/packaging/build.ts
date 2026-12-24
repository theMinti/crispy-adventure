// Karton parçaları, hareket yardımcıları ve ürün dizilimi
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE } from './textures';
export type V3 = [number, number, number]; export interface Size { w: number; d: number; h: number }
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x); export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a)); export const smooth = (x: number) => x * x * (3 - 2 * x); export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** hafif taşmalı yaylanma */ export const back = (x: number, k = 1.2) => 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
export const outCubic = (x: number) => 1 - (1 - x) ** 3;
export const xf = (p: V3, r: V3 = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(s, s, s));
export const join = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map(x => (x.index ? x.toNonIndexed() : x)))!;
export const fill = (g: THREE.BufferGeometry, name: string, v: number[]) => { const n = g.attributes.position.count, a = new Float32Array(n * v.length); for (let i = 0; i < n; i++) a.set(v, i * v.length); g.setAttribute(name, new THREE.BufferAttribute(a, v.length)); return g; };

// ── şekiller (XY düzlemi) ──
export const rect = (x0: number, y0: number, x1: number, y1: number) => new THREE.Shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);
export function rrect<T extends THREE.Path>(p: T, x0: number, y0: number, x1: number, y1: number, r: number): T { r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2); p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false); p.lineTo(x1, y1 - r); p.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false); p.lineTo(x0 + r, y1); p.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false); p.lineTo(x0, y0 + r); p.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false); return p; }
/** Karton levha: XY düzleminde, kalınlık +z. print: baskılı yüz (+z ise 'f'), değer 1 baskı 2 yaldız */
export function board(s: THREE.Shape, th: number, m?: THREE.Matrix4, print: 'f' | 'b' | 'n' = 'f', u0 = 0, v0 = 0, val = 1, seg = 8): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: seg }); if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + u0) / TILE; uv[i * 2 + 1] = (p.getY(i) + v0) / TILE; const z = n.getZ(i); a[i] = (print === 'f' && z > 0.5) || (print === 'b' && z < -0.5) ? val : 0; }
  g.clearGroups(); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aPrint', new THREE.BufferAttribute(a, 1)); if (m) g.applyMatrix4(m); return g;
}
/** Yaldızlı ince çerçeve (pencere kenarı) */
export const frame = (x0: number, y0: number, x1: number, y1: number, r: number, w: number, th: number, m?: THREE.Matrix4) => { const s = rrect(new THREE.Shape(), x0 - w, y0 - w, x1 + w, y1 + w, r + w); s.holes.push(rrect(new THREE.Path(), x0, y0, x1, y1, r)); return board(s, 0.0003, new THREE.Matrix4().multiplyMatrices(m ?? new THREE.Matrix4(), xf([0, 0, th])), 'f', 0, 0, 2); };
export const film = (w: number, h: number, m: THREE.Matrix4) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / TILE, (uv.getY(i) * h) / TILE); return g.applyMatrix4(m); };
/** Dönel yüzey: uv = metre/TILE (çevreye tam sayı karo), prof [r,y,...] alttan üste/dıştan içe */
export function revolve(prof: [number, number, number?][], seg: number, o: { ruffle?: (r: number, a: number, i: number) => V3; print?: number } = {}) {
  const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(Math.max(1e-5, p[0]), p[1])), seg), n = prof.length, pos = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute, pr = new Float32Array(pos.count), R = Math.max(...prof.map(p => p[0])), k = Math.max(1, Math.round((R * 6.2832) / TILE)); let len = 0; const L = prof.map((p, i) => (len += i ? Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0));
  for (let i = 0; i < pos.count; i++) { const j = i % n; uv.setXY(i, (Math.floor(i / n) / seg) * k, L[j] / TILE); pr[i] = prof[j][2] ?? o.print ?? 1; if (o.ruffle) { const a = Math.atan2(pos.getX(i), pos.getZ(i)); pos.setXYZ(i, ...o.ruffle(prof[j][0], a, j)); } } g.setAttribute('aPrint', new THREE.BufferAttribute(pr, 1)); if (o.ruffle) smoothSeam(g, n, seg); return g;
}
const smoothSeam = (g: THREE.BufferGeometry, n: number, seg: number) => { g.computeVertexNormals(); const N = g.attributes.normal as THREE.BufferAttribute, a = new THREE.Vector3(), b = new THREE.Vector3(); for (let j = 0; j < n; j++) { a.fromBufferAttribute(N, j); b.fromBufferAttribute(N, seg * n + j); a.add(b).normalize(); N.setXYZ(j, a.x, a.y, a.z); N.setXYZ(seg * n + j, a.x, a.y, a.z); } };
/** Izgara yüzey: f(u,v) → nokta; index'li */
export function grid(nu: number, nv: number, f: (u: number, v: number, out: THREE.Vector3) => void, uvf?: (u: number, v: number) => [number, number]) {
  const g = new THREE.BufferGeometry(), P = new Float32Array((nu + 1) * (nv + 1) * 3), T = new Float32Array((nu + 1) * (nv + 1) * 2), I: number[] = [], o = new THREE.Vector3(); let k = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { f(i / nu, j / nv, o); P.set([o.x, o.y, o.z], k * 3); T.set(uvf ? uvf(i / nu, j / nv) : [i / nu, j / nv], k * 2); if (i < nu && j < nv) { const a = k, b = k + 1, c = k + nu + 1, d = c + 1; I.push(a, b, c, b, d, c); } }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ── Dizilim ── ürünün yerel tabanı y=0; rx ile yatırılan yassı ürünler birbirine yaslanır
export interface Spot { x: number; y: number; z: number; ry: number; rx: number; rz: number }
export interface Arr { w: number; d: number; h: number; spots: Spot[]; /** komşuya değmeden dönebileceği açı */ j?: number }
const GAP = 0.004; export const flatItem = (s: Size) => s.h < 0.72 * Math.min(s.w, s.d) && s.h <= 0.036 && s.w < 0.115 && !(s.w > 0.058 && s.w < 0.078);
const jit = (i: number, k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) * 0.5;
/** Yassı ürünleri sıra sıra yaslar. axis: sıraların yönü (z: öne bakar, x: uzun kutu) */
export function shingle(n: number, s: Size, rows: number, tilt: number, axis: 'x' | 'z'): Arr {
  const across = axis === 'z' ? s.w : s.d, along = axis === 'z' ? s.d : s.w, per = Math.ceil(n / rows), step = (s.h + 0.0012) / Math.sin(tilt), c = Math.cos(tilt), sn = Math.sin(tilt), len = (per - 1) * step + along * c + s.h * sn, w = rows * (across + GAP) - GAP, spots: Spot[] = [];
  for (let i = 0; i < n; i++) { const r = Math.floor(i / per), k = i % per, cnt = Math.min(per, n - r * per), off = ((per - cnt) * step) / 2, a = -len / 2 + (along / 2) * c + off + k * step, b = -w / 2 + across / 2 + r * (across + GAP), y = (along / 2) * sn; spots.push(axis === 'z' ? { x: b, y, z: a, rx: tilt, rz: 0, ry: 0 } : { x: a, y, z: b, rx: 0, rz: -tilt, ry: 0 }); }
  const h = along * sn + s.h * c; return axis === 'z' ? { w, d: len, h, spots } : { w: len, d: w, h, spots };
}
/** Izgara; `stack` ise üst kat alt katın aralarına oturur */
export function rows(n: number, s: Size, aspect = 1.4, stack = false, gap = GAP): Arr {
  const cw = s.w + gap, cd = s.d + gap; let best: { c: number; r: number; two: boolean; q: number } | null = null;
  for (let c = 1; c <= n; c++) for (let r = 1; r <= Math.ceil(n / c); r++) for (const two of stack && n > 6 ? [true] : [false]) { const cap = c * r + (two ? (c - 1) * (r - 1) : 0); if (cap < n) continue; const w = c * cw, d = r * cd, q = w * d * (1 + 0.55 * Math.abs(Math.log(w / d / aspect))); if (!best || q < best.q) best = { c, r, two, q }; }
  const { c, r } = best!, low = Math.min(n, c * r), up = n - low, spots: Spot[] = []; for (let i = 0; i < low; i++) { const row = Math.floor(i / c), cnt = Math.min(c, low - row * c); spots.push({ x: ((i % c) - (cnt - 1) / 2) * cw, y: 0, z: (row - (r - 1) / 2) * cd, rx: 0, rz: 0, ry: 0 }); }
  for (let i = 0; i < up; i++) { const row = Math.floor(i / (c - 1)), rr = Math.ceil(up / (c - 1)), cnt = Math.min(c - 1, up - row * (c - 1)); spots.push({ x: ((i % (c - 1)) - (cnt - 1) / 2) * cw, y: s.h + 0.001, z: (row - (rr - 1) / 2) * cd, rx: 0, rz: 0, ry: 0 }); }
  return { w: c * cw - gap, d: r * cd - gap, h: s.h * (up ? 2 : 1), spots, j: Math.min(0.06, (gap * 0.9) / Math.max(s.w, s.d)) };
}
/** Kutu için en doğal dizilim */
export function boxed(n: number, s: Size, aspect = 1.4): Arr { if (flatItem(s) && n > 2) { const r = n <= 4 ? 1 : Math.max(2, Math.round(Math.sqrt((n * s.h * 2.2 * aspect) / s.w))); return shingle(n, s, Math.min(r, n), 0.62, 'z'); } return rows(n, s, aspect, s.h < 0.062 && s.w <= 0.15); }
/** Yuvarlak kap: iç içe halkalar, gerekirse kat kat. Yarıçap döner (w=d=2R) */
export function rounded(n: number, s: Size, maxR: number): Arr {
  const disc = Math.abs(s.w - s.d) < 0.004 && !(s.w > 0.058 && s.w < 0.078 && s.h < 0.041), u = (disc ? s.w : Math.hypot(s.w, s.d)) / 2 + GAP / 2, memo = new Map<number, { R: number; rings: [number, number][] }>();
  const pack = (k: number): { R: number; rings: [number, number][] } => { if (memo.has(k)) return memo.get(k)!; let b: { R: number; rings: [number, number][] } = k === 1 ? { R: 1, rings: [[1, 0]] } : { R: 1e9, rings: [] }; for (let o = Math.max(2, Math.ceil(k / 2)); o <= k; o++) { const inn = k - o ? pack(k - o) : null, r = Math.max(1 / Math.sin(Math.PI / o), inn ? inn.R + 1 : 0); if (r + 1 < b.R - 1e-6) b = { R: r + 1, rings: [[o, r], ...(inn?.rings ?? [])] }; } memo.set(k, b); return b; };
  let k = n; while (k > 1 && pack(k).R * u > maxR) k--; const layers: number[] = []; for (let left = n; left > 0;) { const m = Math.min(left, k); layers.push(m); left -= m; } const spots: Spot[] = [], R = pack(layers[0]).R * u;
  layers.forEach((m, l) => pack(m).rings.forEach(([c, r], ri) => { for (let i = 0; i < c; i++) { const a = ((i + (l & 1) * 0.5 + ri * 0.35) / c) * 6.2832 + 0.5; spots.push({ x: Math.sin(a) * r * u, z: Math.cos(a) * r * u, y: l * (s.h + 0.0008), ry: r ? a : 0, rx: 0, rz: 0 }); } })); return { w: 2 * R, d: 2 * R, h: layers.length * s.h, spots };
}
export const toSlots = (a: Arr, base: number, vary = 1): THREE.Object3D[] => a.spots.map((p, i) => { const o = new THREE.Object3D(); o.position.set(p.x, p.y + base, p.z); o.rotation.set(p.rx, p.ry + (p.rx || p.rz ? 0 : jit(i, 1) * 2 * (a.j ?? 0.03) * vary), p.rz); o.name = 'slot' + i; return o; });
