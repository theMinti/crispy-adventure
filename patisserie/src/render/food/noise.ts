// Döşenebilir 3B gürültü dokuları: R = değer, GBA = ANALİTİK gradyan (hücre biriminde). Tek örneklemeyle yükseklik + normal gelir,
// mip zinciri uzakta titremeyi önler. Tekrar görünmesin diye shader'da örnekleme uzayı döndürülür (kafesin eğik kesiti yarı-periyodiktir).
// Perlin gradyan gürültüsünün analitik türevi ve Worley F1/F2 fikri: K. Perlin 2002, S. Worley 1996; kod bu oyun için yazıldı.
import * as THREE from 'three';
export const PN = 3, WN = 5; // döşeme başına hücre
const N = 48;
const hash = (x: number, y: number, z: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 506952113) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function half(src: Float32Array): THREE.Data3DTexture {
  const F16 = (globalThis as any).Float16Array; let d: Uint16Array;
  if (F16) d = new Uint16Array(new F16(src).buffer); else { d = new Uint16Array(src.length); for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(src[i]); }
  const t = new THREE.Data3DTexture(d as any, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
function perlin(): Float32Array {
  const out = new Float32Array(N * N * N * 4);
  for (const [cells, amp, seed] of [[PN, 1, 1], [PN * 2, 0.45, 2], [PN * 4, 0.2, 3]] as const) {
    const G = new Float32Array(cells ** 3 * 3); for (let i = 0; i < cells ** 3; i++) { const z = hash(i, 1, 7, seed) * 2 - 1, a = hash(i, 2, 9, seed) * Math.PI * 2, r = Math.sqrt(1 - z * z); G[i * 3] = r * Math.cos(a); G[i * 3 + 1] = r * Math.sin(a); G[i * 3 + 2] = z; }
    const I = new Int32Array(N), I1 = new Int32Array(N), F = new Float32Array(N), U = new Float32Array(N), D = new Float32Array(N); for (let i = 0; i < N; i++) { const q = ((i + 0.5) / N) * cells; I[i] = Math.floor(q); I1[i] = (I[i] + 1) % cells; const f = (F[i] = q - I[i]); U[i] = f * f * f * (f * (f * 6 - 15) + 10); D[i] = 30 * f * f * (f * (f - 2) + 1); }
    const A = amp * 1.55, B = A * (cells / PN); let o = 0; const v = new Float32Array(8);
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
      const u = U[i], w = U[j], t = U[k]; let gx = 0, gy = 0, gz = 0;
      for (let c = 0; c < 8; c++) { const cx = c & 1, cy = (c >> 1) & 1, cz = c >> 2, n = ((cx ? I1[i] : I[i]) + cells * ((cy ? I1[j] : I[j]) + cells * (cz ? I1[k] : I[k]))) * 3, W = (cx ? u : 1 - u) * (cy ? w : 1 - w) * (cz ? t : 1 - t); v[c] = G[n] * (F[i] - cx) + G[n + 1] * (F[j] - cy) + G[n + 2] * (F[k] - cz); gx += W * G[n]; gy += W * G[n + 1]; gz += W * G[n + 2]; }
      const x00 = v[0] + u * (v[1] - v[0]), x10 = v[2] + u * (v[3] - v[2]), x01 = v[4] + u * (v[5] - v[4]), x11 = v[6] + u * (v[7] - v[6]), y0 = x00 + w * (x10 - x00), y1 = x01 + w * (x11 - x01);
      gx += D[i] * ((1 - t) * ((1 - w) * (v[1] - v[0]) + w * (v[3] - v[2])) + t * ((1 - w) * (v[5] - v[4]) + w * (v[7] - v[6]))); gy += D[j] * ((1 - t) * (x10 - x00) + t * (x11 - x01)); gz += D[k] * (y1 - y0);
      out[o] += A * (y0 + t * (y1 - y0)); out[o + 1] += B * gx; out[o + 2] += B * gy; out[o + 3] += B * gz;
    }
  } return out;
}
function worley(): [Float32Array, Float32Array] {
  const f1 = new Float32Array(N * N * N * 4), fe = new Float32Array(N * N * N * 4), C = WN, P = new Float32Array(C * C * C * 3);
  for (let i = 0; i < C * C * C; i++) for (let a = 0; a < 3; a++) P[i * 3 + a] = 0.12 + 0.76 * hash(i, a, 3, 11);
  let o = 0; for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const x = ((i + 0.5) / N) * C, y = ((j + 0.5) / N) * C, z = ((k + 0.5) / N) * C, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = 9, b = 9, ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
    for (let c = -1; c < 2; c++) for (let e = -1; e < 2; e++) for (let d = -1; d < 2; d++) { const n = (((X + d + C) % C) + C * (((Y + e + C) % C) + C * ((Z + c + C) % C))) * 3, dx = x - X - d - P[n], dy = y - Y - e - P[n + 1], dz = z - Z - c - P[n + 2], r = dx * dx + dy * dy + dz * dz; if (r < a) { b = a; bx = ax; by = ay; bz = az; a = r; ax = dx; ay = dy; az = dz; } else if (r < b) { b = r; bx = dx; by = dy; bz = dz; } }
    const A = Math.sqrt(a) + 1e-5, B = Math.sqrt(b) + 1e-5; f1[o] = A; f1[o + 1] = ax / A; f1[o + 2] = ay / A; f1[o + 3] = az / A; fe[o] = B - A; fe[o + 1] = bx / B - ax / A; fe[o + 2] = by / B - ay / A; fe[o + 3] = bz / B - az / A;
  } return [f1, fe];
}
let U: Record<'uNP' | 'uNW' | 'uNE', { value: THREE.Data3DTexture }> | null = null;
export const noiseUniforms = () => { if (!U) { const [a, b] = worley(); U = { uNP: { value: half(perlin()) }, uNW: { value: half(a) }, uNE: { value: half(b) } }; } return U; };
