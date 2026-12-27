// Eldivenli el ağı: kapsül iskeletinden yumuşak birleşimli SDF → surface nets → SDF'e izdüşüm + iskelet ağırlıkları. Özgün.
// El uzayı (sağ el, metre): bilek orijinde, parmaklar -Z, avuç -Y'ye bakar, el sırtı +Y, baş parmak -X. Sol el = x aynası.
import * as THREE from 'three';

export interface FingerDef { mcp: [number, number, number]; splay: number; len: [number, number, number]; r: [number, number, number, number]; }
const mm = 0.001, D = Math.PI / 180;
/** işaret, orta, yüzük, serçe */
export const FINGERS: FingerDef[] = [
  { mcp: [-26, 0.5, -89], splay: -8, len: [44, 27, 20], r: [9.7, 8.8, 7.9, 6.7] },
  { mcp: [-5, 3.0, -92.5], splay: -1, len: [49, 31, 21], r: [9.9, 9.0, 8.0, 6.8] },
  { mcp: [15, 1.0, -86.5], splay: 6, len: [45.5, 29, 21], r: [9.4, 8.5, 7.6, 6.5] },
  { mcp: [32.5, -4.0, -77], splay: 15, len: [35, 21, 18], r: [8.4, 7.4, 6.6, 5.7] },
];
/** baş parmak eklemleri: CMC, MCP, IP, uç */
export const THUMB = { p: [[-17, -8, -20], [-43, -17, -50], [-60, -22.5, -78], [-70, -25, -101]] as [number, number, number][], r: [13.0, 11.2, 10.0, 7.6] };

// Kemikler: 0 el, 1 ön kol, 2 bilek yarım; 3 + f*6 + j*2 = ana, +1 = yarım (f: 0 baş parmak, 1..4 parmaklar)
export const BONES = 33; export const bone = (f: number, j: number) => 3 + f * 6 + j * 2;
export interface Joint { pos: THREE.Vector3; rot: THREE.Matrix4; }
/** bağlama pozundaki eklem çerçeveleri: X yan, Y sırt, Z = -yön. [parmak][eklem], eklem 3 = uç */
export function bindJoints(): Joint[][] {
  const out: Joint[][] = [];
  const frame = (dir: THREE.Vector3, up: THREE.Vector3) => { const z = dir.clone().negate().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z); };
  const T = THUMB.p.map(p => new THREE.Vector3(...p).multiplyScalar(mm)), tj: Joint[] = [];
  for (let j = 0; j < 4; j++) tj.push({ pos: T[j], rot: frame(j < 3 ? T[j + 1].clone().sub(T[j]) : T[3].clone().sub(T[2]), new THREE.Vector3(-0.72, 0.69, 0.1)) });
  out.push(tj);
  for (const f of FINGERS) {
    const dir = new THREE.Vector3(Math.sin(f.splay * D), -0.035, -Math.cos(f.splay * D)).normalize(), p = new THREE.Vector3(...f.mcp).multiplyScalar(mm), js: Joint[] = [{ pos: p.clone(), rot: frame(dir, new THREE.Vector3(0, 1, 0)) }];
    for (let j = 0; j < 3; j++) { p.addScaledVector(dir, f.len[j] * mm); js.push({ pos: p.clone(), rot: js[0].rot }); }
    out.push(js);
  }
  return out;
}
export const jointRadius = (f: number, j: number) => (f === 0 ? THUMB.r[j] : FINGERS[f - 1].r[j]) * mm;

// ---- SDF (mm cinsinden) ----
/** grup başına düz dizi: ax ay az bx by bz ra rb bel */
type Caps = number[];
const cap = (o: Caps, a: number[], b: number[], ra: number, rb: number, waist = 0) => { o.push(a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], ra, rb, waist, 1 / Math.max(1e-6, (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2)); };
const smin = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
function dCaps(c: Caps, k: number, x: number, y: number, z: number): number {
  let d = 1e9;
  for (let i = 0; i < c.length; i += 10) {
    const px = x - c[i], py = y - c[i + 1], pz = z - c[i + 2]; let t = (px * c[i + 3] + py * c[i + 4] + pz * c[i + 5]) * c[i + 9]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - c[i + 3] * t, qy = py - c[i + 4] * t, qz = pz - c[i + 5] * t; const e = Math.sqrt(qx * qx + qy * qy + qz * qz) - (c[i + 6] + (c[i + 7] - c[i + 6]) * t - c[i + 8] * 4 * t * (1 - t)); d = d > 1e8 ? e : k > 0 ? smin(d, e, k) : Math.min(d, e);
  }
  return d;
}
function buildGroups(J: Joint[][]) {
  const P = (f: number, j: number) => { const p = J[f][j].pos; return [p.x / mm, p.y / mm, p.z / mm]; };
  const palm: Caps = [], fin: Caps[] = [];
  const W = [[-10, 0, -6], [-3.5, 1, -8], [4, 0.5, -8], [11, -1, -6]];
  FINGERS.forEach((f, i) => { const m = f.mcp; cap(palm, W[i], [m[0], m[1] - 2.2, m[2] + 1], 14.5 - i * 0.4, [10.6, 10.8, 10.2, 9.4][i], 1.2); cap(palm, [m[0], m[1] + 3.6, m[2] + 2], [m[0] * 0.96, m[1] + 2.4, m[2] + 13], 7.2, 5.5); });
  cap(palm, [14, -9, -18], [27.5, -9.5, -54], 12.5, 9.5);                         // serçe altı yastığı
  cap(palm, [-19, -5.8, -79], [24, -8, -70], 8.6, 7.8); cap(palm, [-11, -4.2, -52], [17, -5, -50], 10, 9.4);   // avuç dolgusu
  for (let i = 0; i < 3; i++) { const a = P(i + 1, 0), b = P(i + 2, 0), da = P(i + 1, 1), db = P(i + 2, 1); const k = 0.3; cap(palm, a.map((v, n) => v + (da[n] - v) * k - (n === 1 ? 2.5 : 0)), b.map((v, n) => v + (db[n] - v) * k - (n === 1 ? 2.0 : 0)), 7.0, 6.6); }   // perdeler
  cap(palm, [-9, 0, 0], [-10.5, 0, 64], 16.5, 18.5); cap(palm, [9, 0, 0], [10.5, 0, 64], 16, 18.5);   // bilek
  const th: Caps = []; for (let j = 0; j < 3; j++) cap(th, P(0, j), P(0, j + 1), THUMB.r[j], THUMB.r[j + 1], 0); cap(th, [-15, -11, -22], [-32, -17, -47], 13.5, 10.5); cap(th, [-40, -13, -50], [-24, -5, -62], 5.5, 6.5);   // başparmak yastığı + ağ
  { const a = P(0, 2), b = P(0, 3); cap(th, [a[0] + (b[0] - a[0]) * 0.55 + 1.2, a[1] + (b[1] - a[1]) * 0.55 - 1.4, a[2] + (b[2] - a[2]) * 0.55], b, 8.0, 6.7); }
  fin.push(th);
  for (let f = 1; f < 5; f++) { const c: Caps = [], r = FINGERS[f - 1].r; for (let j = 0; j < 3; j++) cap(c, P(f, j), P(f, j + 1), r[j], r[j + 1], [0, 0.3, 0][j]); const q = P(f, 2), t = P(f, 3); cap(c, q.map((v, n) => v + (t[n] - v) * 0.5 - (n === 1 ? 0.9 : 0)), t, r[2] * 0.95, r[3]); fin.push(c); }
  return { palm, fin };
}

export interface HandGeo { geometry: THREE.BufferGeometry; joints: Joint[][]; }
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildHand(h = 2.9): HandGeo {
  const J = bindJoints(), { palm, fin } = buildGroups(J); const box = fin.map(c => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < c.length; i += 10) for (let n = 0; n < 3; n++) { const R = Math.max(c[i + 6], c[i + 7]); lo[n] = Math.min(lo[n], c[i + n] - R, c[i + n] + c[i + 3 + n] - R); hi[n] = Math.max(hi[n], c[i + n] + R, c[i + n] + c[i + 3 + n] + R); } return [...lo, ...hi]; });
  const boxD = (b: number[], x: number, y: number, z: number) => Math.max(b[0] - x, x - b[3], b[1] - y, y - b[4], b[2] - z, z - b[5]);
  const sdf = (x: number, y: number, z: number): number => {
    const pl = dCaps(palm, 8, x, y, z); let d = 1e9;
    for (let f = 0; f < 5; f++) { if (boxD(box[f], x, y, z) > 14) continue; const e = smin(pl, dCaps(fin[f], 0, x, y, z), f ? 6.5 : 13); d = d > 1e8 ? e : smin(d, e, 1.6); }
    if (d > 1e8) d = pl;
    d = -smin(-d, Math.sqrt((x - 1) ** 2 + (y + 74) ** 2 + ((z + 50) * 0.8) ** 2) - 58.5, 14);        // avuç çukuru
    if (z > -10) d += 0.38 * ss(-10, 8, z) * Math.sin(z * 0.48 + Math.sin(x * 0.13 + 1) * 1.9 + y * 0.12) * (0.6 + 0.4 * Math.sin(x * 0.17 + z * 0.1));   // bilekte ince kumaş kırışığı
    return Math.max(d, z - 62);
  };
  // --- surface nets ---
  const lo = [-84, -44, -204], n = [Math.ceil(146 / h), Math.ceil(68 / h), Math.ceil(272 / h)], [nx, ny, nz] = n, S = new Float32Array(nx * ny * nz).fill(99), id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const B = 4, half = B * h * 0.5;   // blokla ele
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = sdf(lo[0] + i * h + half, lo[1] + j * h + half, lo[2] + k * h + half); const fill = Math.abs(c) > half * 2.6;
    for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) S[id(ii, jj, kk)] = fill ? c : sdf(lo[0] + ii * h, lo[1] + jj * h, lo[2] + kk * h);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], I: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let cx = 0, cy = 0, cz = 0, c = 0;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = (e >> 1) & 1; const a = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0]; const b = [a[0], a[1], a[2]]; b[ax] = 1; const s0 = S[id(i + a[0], j + a[1], k + a[2])], s1 = S[id(i + b[0], j + b[1], k + b[2])]; if ((s0 < 0) === (s1 < 0)) continue; const t = s0 / (s0 - s1); cx += a[0] + (b[0] - a[0]) * t; cy += a[1] + (b[1] - a[1]) * t; cz += a[2] + (b[2] - a[2]) * t; c++; }
    if (c) { vid[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + cx / c) * h, lo[1] + (j + cy / c) * h, lo[2] + (k + cz / c) * h); }
  }
  const nb: number[][] = Array.from({ length: P.length / 3 }, () => []);
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); nb[a].push(b, d); nb[b].push(a, c); nb[c].push(b, d); nb[d].push(a, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = S[id(i, j, k)] < 0;
    if (s !== S[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
    if (s !== S[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
    if (s !== S[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
  }
  const N = P.length / 3, g = [0, 0, 0], E = 0.7;
  const grad = (x: number, y: number, z: number, e: number) => { const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e); g[0] = a - b - c + d; g[1] = -a - b + c + d; g[2] = -a + b - c + d; const l = Math.hypot(g[0], g[1], g[2]) || 1; g[0] /= l; g[1] /= l; g[2] /= l; };
  for (let it = 0; it < 2; it++) {
    const Q = P.slice();
    for (let v = 0; v < N; v++) { let x = 0, y = 0, z = 0; const L = nb[v]; for (const o of L) { x += Q[o * 3]; y += Q[o * 3 + 1]; z += Q[o * 3 + 2]; } const m = 0.55 / L.length; x = Q[v * 3] * 0.45 + x * m; y = Q[v * 3 + 1] * 0.45 + y * m; z = Q[v * 3 + 2] * 0.45 + z * m; const d = sdf(x, y, z); grad(x, y, z, 1.2); P[v * 3] = x - g[0] * d; P[v * 3 + 1] = y - g[1] * d; P[v * 3 + 2] = z - g[2] * d; }
  }
  // --- normal, AO, ağırlık, dikiş koordinatı ---
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), mat = new Float32Array(N * 4), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), seam = new Float32Array(N * 3), W = new Float64Array(BONES);
  const jp = J.map(f => f.map(j => [j.pos.x / mm, j.pos.y / mm, j.pos.z / mm])), jd = J.map(f => f.map(j => { const e = j.rot.elements; return [-e[8], -e[9], -e[10]]; }));
  const chain: Caps[] = []; for (let f = 0; f < 5; f++) { const c: Caps = []; for (let j = 0; j < 3; j++) cap(c, jp[f][j], jp[f][j + 1], jointRadius(f, j) / mm, jointRadius(f, j + 1) / mm); chain.push(c); }
  for (let v = 0; v < N; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; grad(x, y, z, E); const gx = g[0], gy = g[1], gz = g[2]; pos.set([x * mm, y * mm, z * mm], v * 3); nor.set([gx, gy, gz], v * 3);
    let ao = 0; for (const s of [2.5, 6, 12]) ao += Math.max(0, s - sdf(x + gx * s, y + gy * s, z + gz * s)) / s; ao = Math.max(0.25, 1 - ao * 0.52);
    const c = 0.35 + 0.65 * ao; col.set([0.68 * Math.pow(c, 1.0), 0.65 * Math.pow(c, 1.18), 0.59 * Math.pow(c, 1.32)], v * 3); mat.set([0.62, 0, 0, 0], v * 4);
    W.fill(0); const dt = dCaps(chain[0], 0, x, y, z), df = [0, 0, 0, 0].map((_, i) => dCaps(chain[i + 1], 0, x, y, z)); const dm = Math.min(...df); const rest = Math.min(dCaps(palm, 3, x, y, z), dm);
    let wt = 1 / (1 + Math.exp((dt - rest) / 2.6)); if (z > -14) wt *= 1 - ss(-14, 2, z); let sum = 0; const ow = df.map(d => Math.exp(-(d - dm) / 1.3)); for (const o of ow) sum += o;
    const walk = (f: number, w: number) => { let cur = w, prev = 0; for (let j = 0; j < 3; j++) { const p = jp[f][j], d = jd[f][j], s = (x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]; const b = (jointRadius(f, j) / mm) * (j === 0 ? (f === 0 ? 1.1 : 1.25) : 0.95); const a = 1 - ss(-b, 0.0, s), nx2 = ss(0, b, s); W[prev] += cur * a; W[bone(f, j) + 1] += cur * (1 - a - nx2); cur *= nx2; prev = bone(f, j); } W[prev] += cur; };
    walk(0, wt); for (let f = 0; f < 4; f++) walk(f + 1, (1 - wt) * ow[f] / sum);
    if (z > -14) { const a = ss(0, 15, z), hnd = 1 - ss(-14, 0, z), m = W[0]; W[0] = m * hnd; W[1] += m * a; W[2] += m * (1 - a - hnd); }
    let tot = 0; for (let q = 0; q < 4; q++) { let b = 0; for (let i = 1; i < BONES; i++) if (W[i] > W[b]) b = i; si[v * 4 + q] = b; sw[v * 4 + q] = W[b]; tot += W[b]; W[b] = 0; } for (let q = 0; q < 4; q++) sw[v * 4 + q] /= tot;
    // dikiş: en yakın parmağın ekseninden sırt yönünde kayma ve eksen boyu
    const thumb = dt < rest, fi = thumb ? 0 : 1 + df.indexOf(dm), o = jp[fi][0], up = J[fi][0].rot.elements, dd = jd[fi][0]; seam.set([(x - o[0]) * up[4] + (y - o[1]) * up[5] + (z - o[2]) * up[6], (x - o[0]) * dd[0] + (y - o[1]) * dd[1] + (z - o[2]) * dd[2], thumb ? 0 : 1], v * 3);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); G.setAttribute('aSeam', new THREE.BufferAttribute(seam, 3)); G.setIndex(I);
  return { geometry: G, joints: J };
}
/** Sol el: x aynası */
export function mirrorHand(src: HandGeo): HandGeo {
  const G = src.geometry.clone(); for (const k of ['position', 'normal']) { const a = G.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const I = G.index!; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, t); }
  const M = new THREE.Matrix4().makeScale(-1, 1, 1); return { geometry: G, joints: src.joints.map(f => f.map(j => ({ pos: j.pos.clone().setX(-j.pos.x), rot: M.clone().multiply(j.rot).multiply(M) }))) };
}
/** bake.ts çıktısını çöz (≈ birkaç ms) */
export function unpackHand(b64: string): HandGeo {
  const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); const v = new DataView(u.buffer), n = v.getUint32(0, true), ni = v.getUint32(4, true); let o = 8;
  const i16 = (c: number, k: number) => { const A = new Float32Array(n * c), q = new Int16Array(u.buffer, o, n * c); for (let i = 0; i < A.length; i++) A[i] = q[i] * k; o += n * c * 2; return new THREE.BufferAttribute(A, c); };
  const G = new THREE.BufferGeometry(); G.setAttribute('position', i16(3, 1 / 120000)); G.setAttribute('normal', i16(3, 1 / 32767)); G.setAttribute('aSeam', i16(3, 0.01));
  const col = new Float32Array(n * 3), mat = new Float32Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) col[i * 3 + c] = u[o + i * 4 + c] / 255; mat[i * 4] = 0.62; } o += n * 4;
  const si = Uint16Array.from(u.subarray(o, o + n * 4)); o += n * 4; for (let i = 0; i < n; i++) { let t = 0; for (let c = 0; c < 4; c++) t += u[o + i * 4 + c]; for (let c = 0; c < 4; c++) w[i * 4 + c] = u[o + i * 4 + c] / t; } o += n * 4;
  G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); G.setIndex(new THREE.BufferAttribute(new Uint16Array(u.buffer.slice(o, o + ni * 2)), 1));
  return { geometry: G, joints: bindJoints() };
}
