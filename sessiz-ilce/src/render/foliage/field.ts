// Tarla karolarını (G.field) parsellere ayırır, kurumuş mısır/ayçiçeği sıralarını dizer. Yalnız başlangıç dünyasından; oyuncunun sonradan sürdüğü karoya dokunmaz.
import { G, type World } from '../../core/types';
import { hash } from '../../core/rng';
/** xz, dönüş, boy, tohum, kind(0..2) — parça (chunk) başına düz dizi */
export const FSTRIDE = 6;
export function layoutField(w: World, cs: number, cn: number): { chunks: [number[], number[]][] } {
  const N = w.N, lab = new Int32Array(N * N), chunks: [number[], number[]][] = Array.from({ length: cn * cn }, () => [[], []]); let id = 0; const st: number[] = [];
  const noise = (x: number, z: number, s: number) => { const xi = Math.floor(x), zi = Math.floor(z); let a = x - xi, b = z - zi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hash(xi, zi, s) * (1 - a) + hash(xi + 1, zi, s) * a) * (1 - b) + (hash(xi, zi + 1, s) * (1 - a) + hash(xi + 1, zi + 1, s) * a) * b; };
  for (let i = 0; i < N * N; i++) { if (w.ground[i] !== G.field || lab[i]) continue; id++; lab[i] = id; st.push(i); const tiles: number[] = []; let x0 = N, x1 = 0, z0 = N, z1 = 0;
    while (st.length) { const k = st.pop()!, x = k % N, z = (k / N) | 0; tiles.push(k); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz, q = Z * N + X; if (X >= 0 && Z >= 0 && X < N && Z < N && w.ground[q] === G.field && !lab[q]) { lab[q] = id; st.push(q); } } }
    if (tiles.length < 40) continue; // küçük bostan: oyuncuya kalsın
    const type = hash(id, 5, w.seed) < .62 ? 0 : 1, alongX = x1 - x0 >= z1 - z0, sp = type ? .62 : .46;
    for (const k of tiles) { const x = k % N, z = (k / N) | 0; if (w.bld[k] || w.block[k]) continue; const ch = chunks[Math.floor(z / cs) * cn + Math.floor(x / cs)][type];
      const n = Math.round(1 / sp); for (let j = 0; j < n; j++) { const u = (j + .5) / n, px = x + (alongX ? u : .5) + (hash(k, j, 1) - .5) * .16, pz = z + (alongX ? .5 : u) + (hash(k, j, 2) - .5) * .16; const d = noise(px * .17, pz * .17, 3) * .65 + noise(px * .5, pz * .5, 4) * .35; if (d < .4 || hash(k, j, 6) < .16) continue; const broken = hash(k, j, 7) < (d < .5 ? .75 : .2), tall = noise(px * .12, pz * .12, 9) > .66 ? 1.38 : 1; ch.push(px, pz, hash(k, j, 8) * 6.283, (.78 + .34 * hash(k, j, 9)) * (broken ? 1 : tall), hash(k, j, 10), broken ? 2 : hash(k, j, 11) < .5 ? 0 : 1); } } }
  return { chunks };
}
