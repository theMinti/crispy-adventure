// Topoğrafik pafta görünümlü harita önizlemesi (2B canvas). Çizim tekniği özgün: yumuşatılmış maske eşikleme + marching squares.
import { FOOTPRINT } from '../core/layout';
import { hash2 } from '../core/rng';
import { Surface, type MapData, type PropType } from '../core/types';
import { PROP_DIM, isWall, mapRoads, type P } from './kit';

interface Ink { paper: [number, number, number]; line: string; wood: [number, number, number]; }
const INK: Record<MapData['biome'], Ink> = {
  steppe: { paper: [231, 222, 194], line: '#a5794a', wood: [150, 164, 104] }, desert: { paper: [236, 222, 188], line: '#b07c45', wood: [158, 164, 104] },
  forest: { paper: [222, 222, 197], line: '#93714a', wood: [140, 164, 116] }, urban: { paper: [227, 222, 208], line: '#9b7a58', wood: [152, 168, 120] }, winter: { paper: [228, 230, 226], line: '#8b7f78', wood: [150, 168, 150] },
};
const TREE = new Set<PropType>(['pine', 'birch', 'oak', 'deadtree', 'burnttree', 'palm']);

/** n×n maskeyi iki kez kutu bulanıklığından geçirir. */
function soften(a: Float32Array, n: number, r: number): Float32Array {
  let src: Float32Array = a, out: Float32Array = new Float32Array(n * n); const pass = (dx: number, dz: number) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let q = -r; q <= r; q++) { const x = i + q * dx, z = j + q * dz; if (x >= 0 && z >= 0 && x < n && z < n) { s += src[z * n + x]; c++; } } out[j * n + i] = s / c; } const t = src === a ? new Float32Array(n * n) : src; src = out; out = t; };
  pass(1, 0); pass(0, 1); return src;
}
function sampler(a: Float32Array, n: number) { return (x: number, z: number) => { x = Math.min(n - 1.001, Math.max(0, x - 0.5)); z = Math.min(n - 1.001, Math.max(0, z - 0.5)); const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * n + i; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + n] * (1 - u) + a[k + n + 1] * u) * v; }; }

/** Eş yükselti parçaları (marching squares). fn(seviye, x0, z0, x1, z1) */
export function contours(m: MapData, step: number, cell: number, fn: (l: number, x0: number, z0: number, x1: number, z1: number) => void): void {
  const n = m.size, w = n + 1, g = Math.floor(n / cell), H = new Float32Array((g + 1) * (g + 1));
  for (let j = 0; j <= g; j++) for (let i = 0; i <= g; i++) { let s = 0, c = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = Math.min(n, Math.max(0, i * cell + a)), z = Math.min(n, Math.max(0, j * cell + b)); s += m.height[z * w + x]; c++; } H[j * (g + 1) + i] = s / c; }
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
    const a = H[j * (g + 1) + i], b = H[j * (g + 1) + i + 1], c = H[(j + 1) * (g + 1) + i + 1], d = H[(j + 1) * (g + 1) + i], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    for (let l = Math.ceil(lo / step); l * step < hi; l++) {
      const L = l * step + 1e-5, p: number[] = []; const e = (v0: number, v1: number, x0: number, z0: number, x1: number, z1: number) => { if ((v0 < L) !== (v1 < L)) { const t = (L - v0) / (v1 - v0); p.push((i + x0 + (x1 - x0) * t) * cell, (j + z0 + (z1 - z0) * t) * cell); } };
      e(a, b, 0, 0, 1, 0); e(b, c, 1, 0, 1, 1); e(c, d, 1, 1, 0, 1); e(d, a, 0, 1, 0, 0); for (let q = 0; q + 3 < p.length; q += 4) fn(l, p[q], p[q + 1], p[q + 2], p[q + 3]);
    }
  }
}

export function drawSheet(m: MapData, canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d'); if (!g) return; const W = canvas.width || 256, H = canvas.height || 256, n = m.size, sc = Math.max(W, H) / n, ox = (W - n * sc) / 2, oz = (H - n * sc) / 2; // kareyi doldur (cover)
  const ink = INK[m.biome], X = (x: number) => ox + x * sc, Z = (z: number) => oz + z * sc, big = Math.min(W, H) >= 340, u = Math.max(0.7, Math.min(W, H) / 420);
  // --- maskeler
  const mk = (fn: (k: number) => number) => { const a = new Float32Array(n * n); for (let k = 0; k < a.length; k++) a[k] = fn(k); return a; };
  const wood = new Float32Array(n * n); for (const p of m.props) if (TREE.has(p.type)) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const x = (p.x | 0) + i, z = (p.z | 0) + j; if (x >= 0 && z >= 0 && x < n && z < n && i * i + j * j < 11) wood[z * n + x] = 1; }
  const wS = sampler(soften(wood, n, 2), n), waS = sampler(soften(mk(k => m.surface[k] === Surface.Water ? 1 : 0), n, 1), n), coS = sampler(soften(mk(k => m.surface[k] === Surface.Concrete || m.surface[k] === Surface.Floor ? 1 : 0), n, 1), n), fiS = sampler(soften(mk(k => m.surface[k] === Surface.Field ? 1 : 0), n, 1), n), ruS = sampler(soften(mk(k => m.surface[k] === Surface.Rubble ? 1 : 0), n, 1), n), diS = sampler(soften(mk(k => m.dig[k]), n, 0), n), saS = sampler(soften(mk(k => m.biome !== 'desert' && m.surface[k] === Surface.Sand || m.surface[k] === Surface.Mud ? 1 : 0), n, 1), n);
  const hs = (x: number, z: number) => { const w = n + 1, i = Math.min(n - 2, Math.max(1, x | 0)), j = Math.min(n - 2, Math.max(1, z | 0)), k = j * w + i, h = m.height; return (h[k + 1] - h[k - 1]) * 0.5 + (h[k + w] - h[k - w]) * 0.35; };
  // --- kâğıt ve dolgu
  const im = g.createImageData(W, H), D = im.data; const [pr, pg, pb] = ink.paper;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i - ox) / sc, z = (j - oz) / sc; let r = pr, gg = pg, b = pb; const mul = (R: number, G: number, B: number, t: number) => { r += (R - r) * t; gg += (G - gg) * t; b += (B - b) * t; };
    const s = hs(x, z); if (s > 0) mul(255, 250, 232, Math.min(0.5, s * 1.1)); else mul(118, 98, 78, Math.min(0.34, -s * 0.8));
    if (saS(x, z) > 0.55 && ((i + j) % Math.max(3, Math.round(4 * u))) === 0) mul(140, 112, 76, 0.4);
    if (fiS(x, z) > 0.5) { mul(214, 190, 128, 0.35); if ((i * 0.45 + j * 0.9) % (3.6 * u) < 0.9 * u) mul(150, 116, 66, 0.4); }
    if (wS(x, z) > 0.42) mul(ink.wood[0], ink.wood[1], ink.wood[2], 0.72);
    if (coS(x, z) > 0.5) mul(206, 202, 192, 0.7); if (ruS(x, z) > 0.5 && hash2(i >> 1, j >> 1, 3) > 0.62) mul(96, 84, 74, 0.55);
    const wa = waS(x, z); if (wa > 0.42) { mul(126, 168, 186, 0.92); if (wa < 0.62) mul(52, 96, 122, 0.8); }
    const grain = (hash2(i, j, 1) - 0.5) * 9 + (hash2(i >> 2, j >> 2, 2) - 0.5) * 5; const k = (j * W + i) * 4; D[k] = r + grain; D[k + 1] = gg + grain; D[k + 2] = b + grain * 0.8; D[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); g.save(); g.lineJoin = g.lineCap = 'round';
  // --- kare ağ
  g.strokeStyle = 'rgba(60,84,110,.22)'; g.lineWidth = 0.8 * u; g.beginPath(); for (let q = 20; q < n; q += 40) { g.moveTo(X(q), Z(0)); g.lineTo(X(q), Z(n)); g.moveTo(X(0), Z(q)); g.lineTo(X(n), Z(q)); } g.stroke();
  // --- eş yükselti
  const thin = new Path2D(), thick = new Path2D(); contours(m, big ? 0.75 : 1, 2, (l, a, b, c, d) => { const p = l % 4 === 0 ? thick : thin; p.moveTo(X(a), Z(b)); p.lineTo(X(c), Z(d)); });
  g.strokeStyle = ink.line; g.globalAlpha = 0.55; g.lineWidth = 0.75 * u; g.stroke(thin); g.globalAlpha = 0.85; g.lineWidth = 1.35 * u; g.stroke(thick); g.globalAlpha = 1;
  // --- yollar: koyu kenar + açık dolgu; toprak yol kesik kenar
  const roads = mapRoads(m), trace = (p: readonly P[]) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(X(q[0]), Z(q[1])) : g.moveTo(X(q[0]), Z(q[1]))); g.stroke(); };
  g.lineCap = 'butt'; for (const r of roads) { const hard = r.surf === Surface.Road; g.strokeStyle = hard ? '#5d4a3a' : 'rgba(93,74,58,.7)'; g.lineWidth = r.w * sc * 0.82 + 1.5 * u; if (!hard) g.setLineDash([5 * u, 2.6 * u]); trace(r.path); g.setLineDash([]); }
  for (const pass of [0, 1]) for (const r of roads) { const hard = r.surf === Surface.Road; if (hard !== (pass === 1)) continue; g.strokeStyle = hard ? (r.w > 9 ? '#e9b978' : '#f4ead2') : '#efe3c4'; g.lineWidth = Math.max(1, r.w * sc * 0.82 - 0.6 * u); trace(r.path); }
  // --- ağaç noktaları, duvarlar, büyük nesneler
  if (big) { g.fillStyle = 'rgba(72,92,48,.8)'; for (const p of m.props) if (TREE.has(p.type)) { g.beginPath(); g.arc(X(p.x), Z(p.z), 0.95 * u, 0, 7); g.fill(); } }
  g.strokeStyle = '#4a3d33'; g.lineWidth = 0.9 * u; g.fillStyle = '#6d6157';
  for (const p of m.props) { const d = PROP_DIM[p.type], c = Math.cos(p.yaw), s = Math.sin(p.yaw); if (isWall(p.type)) { g.beginPath(); g.moveTo(X(p.x - c * d.w / 2), Z(p.z - s * d.w / 2)); g.lineTo(X(p.x + c * d.w / 2), Z(p.z + s * d.w / 2)); g.stroke(); } else if (p.type === 'silo' || p.type === 'watertower') { g.beginPath(); g.arc(X(p.x), Z(p.z), 2.3 * sc, 0, 7); g.fill(); } else if (p.type === 'container' || p.type === 'bus_wreck' || p.type === 'pipes') { g.save(); g.translate(X(p.x), Z(p.z)); g.rotate(p.yaw); g.fillRect(-d.w * sc / 2, -d.d * sc / 2, d.w * sc, d.d * sc); g.restore(); } }
  // --- binalar
  for (const b of m.buildings) { const f = FOOTPRINT[b.type]; g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.yaw); g.fillStyle = f.floors > 2 ? '#3b322c' : '#574739'; g.fillRect(-f.w * sc / 2, -f.d * sc / 2, f.w * sc, f.d * sc); if (big) { g.strokeStyle = 'rgba(255,245,225,.35)'; g.lineWidth = 0.7 * u; g.strokeRect(-f.w * sc / 2 + u, -f.d * sc / 2 + u, f.w * sc - 2 * u, f.d * sc - 2 * u); } g.restore(); }
  // --- siperler: kırmızı-kahve bant (piksel eşik)
  g.fillStyle = '#9c2f22'; const q = Math.max(1, Math.round(sc / 3)); for (let j = 0; j < H; j += q) for (let i = 0; i < W; i += q) { const x = (i + q / 2 - ox) / sc, z = (j + q / 2 - oz) / sc; if (x > 0 && z > 0 && x < n && z < n && diS(x, z) > 0.52) g.fillRect(i, j, q, q); }
  g.strokeStyle = '#7a2a20'; g.lineWidth = 0.8 * u; if (big) for (const f of m.forts) if (f.type === 'wire') { const s = Math.sin(f.yaw), c = Math.cos(f.yaw); for (let t = -2; t <= 2; t += 2) { const x = X(f.x - s * t), z = Z(f.z + c * t), e = 1.7 * u; g.beginPath(); g.moveTo(x - e, z - e); g.lineTo(x + e, z + e); g.moveTo(x + e, z - e); g.lineTo(x - e, z + e); g.stroke(); } }
  // --- başlangıçlar ve bölgeler
  const label = (t: string, x: number, z: number, px: number, col: string, w = 600) => { g.font = `${w} ${px}px "Barlow Condensed","Arial Narrow",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = px * 0.28; g.strokeStyle = `rgba(${ink.paper.join(',')},.88)`; g.strokeText(t, x, z); g.fillStyle = col; g.fillText(t, x, z); };
  m.starts.forEach((s, i) => { const x = X(s.x), z = Z(s.z), e = 7 * u; g.save(); g.translate(x, z); g.rotate(s.yaw); g.beginPath(); g.moveTo(e * 1.25, 0); g.lineTo(-e * 0.8, e); g.lineTo(-e * 0.4, 0); g.lineTo(-e * 0.8, -e); g.closePath(); g.fillStyle = '#24384c'; g.fill(); g.restore(); if (big) label('ABC'[i] ?? '?', x, z + 14 * u, 11 * u, '#24384c', 700); });
  // etiket yeri: üst, alt, sağ, sol sırasıyla ilk çakışmayan
  const taken = m.points.map(p => ({ x: X(p.x), z: Z(p.z), w: p.r * sc * 1.44, h: p.r * sc * 1.44 })), put = (t: string, x: number, z: number, r: number) => {
    const px = 9.5 * u; g.font = `700 ${px}px "Barlow Condensed","Arial Narrow",system-ui,sans-serif`; const w = g.measureText(t).width + 4 * u, h = px * 1.15; let best = { x, z: z - r - 6.5 * u }, bs = 1e9;
    for (const [dx, dz, c] of [[0, -r - 6.5 * u, 0], [0, r + 6.5 * u, 1], [r + w / 2 + 2 * u, 0, 2], [-r - w / 2 - 2 * u, 0, 2]]) { const cx = x + dx, cz = z + dz; let s = c; for (const q of taken) { const ox = (w + q.w) / 2 - Math.abs(cx - q.x), oz = (h + q.h) / 2 - Math.abs(cz - q.z); if (ox > 0 && oz > 0) s += 5 + ox * oz * 0.1; } if (cx - w / 2 < 2 || cx + w / 2 > W - 2 || cz < h || cz > H - h) s += 40; if (s < bs) { bs = s; best = { x: cx, z: cz }; } }
    taken.push({ ...best, w, h }); label(t, best.x, best.z, px, '#7d2517', 700);
  };
  for (const p of m.points) { const x = X(p.x), z = Z(p.z), r = Math.max(4 * u, p.r * sc * 0.72); g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = 'rgba(190,58,36,.13)'; g.fill(); g.strokeStyle = '#b23a26'; g.lineWidth = 1.7 * u; g.stroke(); g.beginPath(); g.arc(x, z, 1.9 * u, 0, 7); g.fillStyle = '#b23a26'; g.fill(); }
  if (big) for (const p of m.points) put(p.name.toLocaleUpperCase('tr'), X(p.x), Z(p.z), Math.max(4 * u, p.r * sc * 0.72));
  // --- pafta kenarı, kat izi
  const gr = g.createLinearGradient(W / 2 - 5 * u, 0, W / 2 + 5 * u, 0); gr.addColorStop(0, 'rgba(70,50,30,0)'); gr.addColorStop(0.48, 'rgba(70,50,30,.13)'); gr.addColorStop(0.52, 'rgba(255,250,235,.22)'); gr.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = gr; g.fillRect(W / 2 - 5 * u, 0, 10 * u, H);
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.76); v.addColorStop(0, 'rgba(80,58,34,0)'); v.addColorStop(1, 'rgba(80,58,34,.3)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  if (big) { g.fillStyle = g.strokeStyle = '#4a3d33'; const bx = 14 * u, bz = H - 14 * u, m50 = 50 * sc; g.lineWidth = 1.4 * u; g.beginPath(); g.moveTo(bx, bz - 4 * u); g.lineTo(bx, bz); g.lineTo(bx + m50, bz); g.lineTo(bx + m50, bz - 4 * u); g.stroke(); g.font = `600 ${9 * u}px "Barlow Condensed","Arial Narrow",system-ui,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText('50 m', bx + 4 * u, bz - 2 * u); }
  g.restore();
}
