// Prosedürel malzeme dokuları: her katman 256² döşenebilir. A: (ton1, ton2, oyuk, yükseklik), B: (nx, nz, pürüz, boş).
// Bu proje için yazıldı. Yükseklik "damgalama" ile kurulur (ot sapı, taş, yaprak tek tek basılır), normal sonlu farktan çıkar.
import * as THREE from 'three';
import { Rng } from '../../core/rng';

export const S = 256;
export const enum L { grass, soil, asphalt, concrete, gravel, litter, wood, fabric, sand, crack }
/** Katman başına döşeme boyu (m). */
export const TILE_M = [2.4, 3.0, 2.0, 3.2, 1.9, 2.3, 2.0, 0.9, 2.6, 6.0];
const COUNT = TILE_M.length;

interface Layer { h: Float32Array; a: Float32Array; b: Float32Array; r: Float32Array; bump: number }

const wrap = (i: number) => i & (S - 1);
const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mixTo = (arr: Float32Array, i: number, v: number, k: number) => { arr[i] += (v - arr[i]) * k; };

/** Döşenebilir fbm alanı; px,py: ilk oktavın kafes sayısı (2'nin katı). Ortalama ~0.5. */
function fbm(px: number, py: number, oct: number, seed: number, gain = 0.5): Float32Array {
  const out = new Float32Array(S * S), r = new Rng(seed * 7919 + 17); let amp = 1, sum = 0;
  for (let o = 0; o < oct && Math.max(px, py) <= S; o++, px *= 2, py *= 2, amp *= gain) {
    const g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = r.f(); sum += amp;
    for (let j = 0; j < S; j++) {
      const y = j / S * py, yi = Math.floor(y); let fy = y - yi; fy = fy * fy * (3 - 2 * fy); const r0 = (yi % py) * px, r1 = ((yi + 1) % py) * px;
      for (let i = 0; i < S; i++) { const x = i / S * px, xi = Math.floor(x); let fx = x - xi; fx = fx * fx * (3 - 2 * fx); const a = xi % px, b = (xi + 1) % px; const t = g[r0 + a] + (g[r0 + b] - g[r0 + a]) * fx, u = g[r1 + a] + (g[r1 + b] - g[r1 + a]) * fx; out[j * S + i] += (t + (u - t) * fy) * amp; }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
const layer = (bump: number, rough = 0.9): Layer => ({ h: new Float32Array(S * S), a: new Float32Array(S * S), b: new Float32Array(S * S), r: new Float32Array(S * S).fill(rough), bump });

/** Döndürülmüş elips damgası; fn(i, u, v, d²) — u boy, v en ekseni, -1..1. */
function stamp(cx: number, cy: number, rx: number, ry: number, ang: number, fn: (i: number, u: number, v: number, d2: number) => void): void {
  const c = Math.cos(ang), s = Math.sin(ang), ex = Math.ceil(Math.abs(rx * c) + Math.abs(ry * s) + 1), ey = Math.ceil(Math.abs(rx * s) + Math.abs(ry * c) + 1), x0 = Math.floor(cx), y0 = Math.floor(cy);
  for (let y = y0 - ey; y <= y0 + ey; y++) for (let x = x0 - ex; x <= x0 + ex; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry, d = u * u + v * v; if (d < 1) fn(wrap(y) * S + wrap(x), u, v, d); }
}

function grass(): Layer {
  const l = layer(2.6, 0.95), r = new Rng(11), base = fbm(8, 8, 5, 1), clump = fbm(4, 4, 3, 2);
  for (let i = 0; i < S * S; i++) { l.h[i] = base[i] * 0.3; l.a[i] = base[i] * 0.25; }
  for (let k = 0; k < 6200; k++) {
    const x = r.f() * S, y = r.f() * S, ci = wrap(y | 0) * S + wrap(x | 0); if (clump[ci] < 0.20 + r.f() * 0.2) continue;
    const top = 0.35 + 0.6 * (k / 6200) + r.r(-0.08, 0.08), straw = r.ok(0.34) ? r.r(0.55, 1) : r.r(0, 0.25), tone = r.r(0.55, 1);
    stamp(x, y, r.r(5, 13), r.r(0.8, 1.35), r.f() * 6.283, (i, u, _v, d) => { const e = 1 - d * d; if (top * e < l.h[i] - 0.06) return; l.h[i] = Math.max(l.h[i], top * (0.75 + 0.25 * u)); mixTo(l.a, i, tone, 0.85); mixTo(l.b, i, straw, 0.85); });
  }
  return l;
}
function soil(): Layer {
  const l = layer(2.4, 0.95), r = new Rng(21), f = fbm(4, 4, 6, 3, 0.58), g = fbm(16, 16, 4, 4);
  for (let i = 0; i < S * S; i++) { l.h[i] = f[i] * 0.55 + g[i] * 0.2; l.a[i] = sat((f[i] - 0.3) * 2.2); }
  for (let k = 0; k < 900; k++) { const q = r.r(1.2, k < 160 ? 5.5 : 2.6), t = r.r(-0.15, 0.2); stamp(r.f() * S, r.f() * S, q, q * r.r(0.6, 1), r.f() * 3.14, (i, _u, _v, d) => { const e = Math.sqrt(1 - d); l.h[i] += e * q * 0.032; l.a[i] = sat(l.a[i] + t * e); }); }
  for (let k = 0; k < 130; k++) { const q = r.r(1.4, 3.6), t = r.r(0.5, 1); stamp(r.f() * S, r.f() * S, q, q * r.r(0.6, 1), r.f() * 3.14, (i, _u, _v, d) => { const e = Math.sqrt(1 - d); l.h[i] = Math.max(l.h[i], 0.5 + e * 0.35); mixTo(l.b, i, t, Math.min(1, e * 1.8)); l.r[i] = 0.8; }); }
  return l;
}
function asphalt(): Layer {
  const l = layer(1.5, 0.88), r = new Rng(31), f = fbm(8, 8, 4, 5), n = fbm(64, 64, 2, 6);
  for (let i = 0; i < S * S; i++) { l.h[i] = 0.3 + f[i] * 0.2 + n[i] * 0.15; l.a[i] = sat(0.5 + (f[i] - 0.5) * 1.6 + (n[i] - 0.5) * 0.5); }
  for (let k = 0; k < 7000; k++) { const q = r.r(0.8, 2.2), t = r.r(-0.25, 0.3), lt = r.ok(0.09) ? r.r(0.4, 1) : 0; stamp(r.f() * S, r.f() * S, q, q * r.r(0.65, 1), r.f() * 3.14, (i, _u, _v, d) => { const e = Math.sqrt(1 - d); l.h[i] = Math.max(l.h[i], 0.42 + e * 0.22); l.a[i] = sat(l.a[i] + t * e); if (lt) mixTo(l.b, i, lt, e); }); }
  return l;
}
function concrete(): Layer {
  const l = layer(0.9, 0.85), r = new Rng(41), f = fbm(3, 3, 6, 7, 0.55), n = fbm(32, 32, 3, 8);
  for (let i = 0; i < S * S; i++) { l.h[i] = 0.5 + (f[i] - 0.5) * 0.4 + (n[i] - 0.5) * 0.2; l.a[i] = sat(0.5 + (f[i] - 0.5) * 2.1 + (n[i] - 0.5) * 0.5); }
  for (let k = 0; k < 420; k++) { const q = r.r(0.8, 2.4); stamp(r.f() * S, r.f() * S, q, q * r.r(0.6, 1), r.f() * 3.14, (i, _u, _v, d) => { l.h[i] -= (1 - d) * 0.22; mixTo(l.b, i, 0.8, 1 - d); }); }
  return l;
}
function gravel(): Layer {
  const l = layer(3.2, 0.85), r = new Rng(51), f = fbm(8, 8, 4, 9); for (let i = 0; i < S * S; i++) { l.h[i] = f[i] * 0.22; l.a[i] = f[i] * 0.3; }
  for (let k = 0; k < 2600; k++) { const q = k < 1400 ? r.r(2, 4) : r.r(3, 7.5), t = r.r(0.25, 1), w = r.ok(0.35) ? r.r(0.4, 1) : r.r(0, 0.2), top = r.r(0.35, 0.8); stamp(r.f() * S, r.f() * S, q, q * r.r(0.6, 0.95), r.f() * 3.14, (i, u, v, d) => { const e = Math.pow(1 - d, 0.42) * top + (u + v) * 0.05; if (e <= l.h[i]) return; l.h[i] = e; l.a[i] = t; l.b[i] = w; }); }
  return l;
}
/** Orman altı: humus + çam iğnesi + kuru yaprak */
function litter(): Layer {
  const l = layer(2.4, 0.94), r = new Rng(61), f = fbm(8, 8, 5, 10); for (let i = 0; i < S * S; i++) { l.h[i] = f[i] * 0.4; l.a[i] = f[i] * 0.35; }
  for (let k = 0; k < 3600; k++) { const t = r.r(0.4, 0.85), top = 0.3 + 0.35 * k / 3600; stamp(r.f() * S, r.f() * S, r.r(4, 10), 0.75, r.f() * 6.283, (i, _u, _v, d) => { if (top < l.h[i]) return; l.h[i] = top; mixTo(l.a, i, t, 1 - d * 0.5); }); }
  for (let k = 0; k < 330; k++) { const hue = r.r(0.3, 1), t = r.r(0.5, 1), top = r.r(0.55, 0.85), q = r.r(4, 8.5), tilt = r.r(-0.18, 0.18); stamp(r.f() * S, r.f() * S, q, q * r.r(0.45, 0.62), r.f() * 6.283, (i, u, v, d) => { if (Math.abs(v) > 1 - u * u * 0.9) return; const e = top + v * tilt + Math.abs(v) * 0.12 - d * 0.1; if (e < l.h[i]) return; l.h[i] = e; l.a[i] = t * (Math.abs(v) < 0.16 ? 0.7 : 1); l.b[i] = hue; l.r[i] = 0.75; }); }
  return l;
}
/** Damar u (x) boyunca akar. */
function wood(): Layer {
  const l = layer(0.8, 0.62), w = fbm(2, 8, 3, 12), s = fbm(4, 64, 3, 13), r = new Rng(71);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, ring = 0.5 + 0.5 * Math.sin((w[k] * 5 + j / S * 6) * Math.PI * 2); l.a[k] = sat(0.25 + ring * 0.35 + (s[k] - 0.5) * 1.5); l.h[k] = 0.6 - ring * 0.12 + (s[k] - 0.5) * 0.45; l.b[k] = sat((0.3 - s[k]) * 5); }
  for (let k = 0; k < 14; k++) { const q = r.r(2.5, 5); stamp(r.f() * S, r.f() * S, q * 1.6, q, 0, (i, _u, _v, d) => { mixTo(l.b, i, 0.9, 1 - d); l.a[i] *= 0.6 + 0.4 * d; }); }
  return l;
}
function fabric(): Layer {
  const l = layer(1.6, 0.98), f = fbm(8, 8, 4, 14), n = fbm(128, 128, 1, 15), T = Math.PI * 2 * 32 / S;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, p = 0.5 + 0.5 * Math.sin(i * T + ((j * 32 / S) | 0) * Math.PI) * Math.cos(j * T); l.h[k] = p * 0.5 + n[k] * 0.35; l.a[k] = sat(p * 0.5 + n[k] * 0.5); l.b[k] = sat((f[k] - 0.45) * 3); }
  return l;
}
function sand(): Layer {
  const l = layer(1.6, 0.94), w = fbm(3, 3, 3, 16), n = fbm(64, 64, 2, 17);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, rip = 0.5 + 0.5 * Math.sin((j / S * 9 + w[k] * 2.6) * Math.PI * 2); l.h[k] = 0.35 + rip * 0.28 + n[k] * 0.22; l.a[k] = sat(rip * 0.5 + n[k] * 0.5); l.b[k] = sat((n[k] - 0.72) * 6); }
  return l;
}
/** Çatlak alanı: a = iri ağ sınır uzaklığı, b = timsah sırtı ağı, h = ince değer gürültüsü. (Voronoi F2−F1) */
function crack(): Layer {
  const l = layer(0, 1), wx = fbm(8, 8, 4, 18), wy = fbm(8, 8, 4, 19);
  const vor = (n: number, seed: number, warp: number, out: Float32Array, gain: number) => {
    const r = new Rng(seed), P = new Float32Array(n * n * 2); for (let i = 0; i < P.length; i++) P[i] = r.f();
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const k = j * S + i, x = i / S * n + (wx[k] - 0.5) * warp, y = j / S * n + (wy[k] - 0.5) * warp, cx = Math.floor(x), cy = Math.floor(y); let a = 9, b = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = (((cy + q) % n + n) % n) * n + ((cx + p) % n + n) % n, dx = cx + p + P[c * 2] - x, dy = cy + q + P[c * 2 + 1] - y, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      out[k] = sat((b - a) * gain);
    }
  };
  vor(4, 5, 1.3, l.a, 1.6); vor(19, 6, 1.2, l.b, 1.3); l.h.set(wx); return l;
}

/** Tüm katmanları pişirir (~0.4 sn). */
export function bakeMaterials(): { A: THREE.DataArrayTexture; B: THREE.DataArrayTexture } {
  const n = S * S, A = new Uint8Array(n * 4 * COUNT), B = new Uint8Array(n * 4 * COUNT);
  [grass, soil, asphalt, concrete, gravel, litter, wood, fabric, sand, crack].forEach((fn, li) => {
    const l = fn(), o = li * n * 4, h = l.h;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const k = j * S + i, q = o + k * 4, e = h[j * S + wrap(i + 1)], w = h[j * S + wrap(i - 1)], s = h[wrap(j + 1) * S + i], t = h[wrap(j - 1) * S + i];
      const e2 = h[j * S + wrap(i + 3)], w2 = h[j * S + wrap(i - 3)], s2 = h[wrap(j + 3) * S + i], t2 = h[wrap(j - 3) * S + i], cav = sat(0.5 + (h[k] - (e2 + w2 + s2 + t2) * 0.25) * 1.6 + (h[k] - 0.5) * 0.35);
      const nx = (w - e) * l.bump, nz = (t - s) * l.bump, m = 1 / Math.sqrt(nx * nx + nz * nz + 1);
      A[q] = sat(l.a[k]) * 255; A[q + 1] = sat(l.b[k]) * 255; A[q + 2] = cav * 255; A[q + 3] = sat(h[k]) * 255;
      B[q] = (nx * m * 0.5 + 0.5) * 255; B[q + 1] = (nz * m * 0.5 + 0.5) * 255; B[q + 2] = sat(l.r[k]) * 255; B[q + 3] = 255;
    }
  });
  const tex = (d: Uint8Array) => { const t = new THREE.DataArrayTexture(d as any, S, S, COUNT); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { A: tex(A), B: tex(B) };
}
