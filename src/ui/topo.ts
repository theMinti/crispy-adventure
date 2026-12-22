// Topoğrafik pafta çizici: MapData → baskı kâğıdı görünümlü harita. Minimap tabanı ve maç kurulumu önizlemesi aynı kodu kullanır.
// Teknik kendi yazımımız: renk tablosu + tepe gölgesi + gradyanla kenarı yumuşatılmış eşyükselti çizgisi.
import { Surface, type MapData, type MapId, type TerrainView } from '../core/types';
import { FOOTPRINT } from '../core/layout';
import { fbm, Rng } from '../core/rng';
import { clamp } from './dom';

const RGB = (h: number): [number, number, number] => [h >> 16 & 255, h >> 8 & 255, h & 255];
const PAL: [number, number, number][] = []; const set = (s: Surface, h: number) => { PAL[s] = RGB(h); };
set(Surface.Grass, 0xc3cba2); set(Surface.Dirt, 0xd6caa4); set(Surface.Mud, 0xbfb08d); set(Surface.Road, 0xf1ecd6); set(Surface.Concrete, 0xcac9bd); set(Surface.Sand, 0xe0d3a6); set(Surface.Water, 0x8cb7c0); set(Surface.Field, 0xd8cd8a); set(Surface.Rubble, 0xb6ae9c); set(Surface.Floor, 0xb0aa9a);
const SNOW = RGB(0xdde0d8), DUSTY = RGB(0xd9cda0);
const TREES = new Set(['pine', 'birch', 'oak', 'palm', 'burnttree', 'deadtree', 'bush']);
type Src = Pick<MapData, 'size' | 'biome' | 'height' | 'props'> & { surface: Uint8Array; dig: Float32Array; crater?: Float32Array };

export class TopoSheet {
  readonly canvas = document.createElement('canvas'); private g: CanvasRenderingContext2D; private lo = 1e9; private step = 1; readonly px: number;
  constructor(private src: Src, px = 2) {
    this.px = px; const n = src.size; this.canvas.width = this.canvas.height = n * px; this.g = this.canvas.getContext('2d')!;
    let hi = -1e9; for (const v of src.height) { if (v < this.lo) this.lo = v; if (v > hi) hi = v; }
    const r = (hi - this.lo) / 8; this.step = [0.5, 0.75, 1, 1.5, 2, 3, 5].find(s => s >= r) ?? 6; this.redraw(0, 0, n - 1, n - 1);
  }
  static live(map: MapData, t: TerrainView, px = 2) { return new TopoSheet({ size: map.size, biome: map.biome, height: map.height, props: map.props, surface: t.surface, dig: t.dig, crater: t.crater }, px); }
  /** Hücre dikdörtgenini (dahil) yeniden bas. */
  redraw(x0: number, z0: number, x1: number, z1: number): void {
    const { size: n, height: H, surface: S, dig: D, crater: K, biome } = this.src, p = this.px, w1 = n + 1;
    x0 = clamp(x0 - 1, 0, n - 1); z0 = clamp(z0 - 1, 0, n - 1); x1 = clamp(x1 + 1, 0, n - 1); z1 = clamp(z1 + 1, 0, n - 1);
    const W = (x1 - x0 + 1) * p, Z = (z1 - z0 + 1) * p, im = this.g.createImageData(W, Z), o = im.data; let q = 0;
    for (let v = 0; v < Z; v++) { const fz = z0 + (v + .5) / p, j = fz | 0, b = fz - j; for (let u = 0; u < W; u++, q += 4) {
      const fx = x0 + (u + .5) / p, i = fx | 0, a = fx - i, k = j * n + i, e = j * w1 + i;
      const h00 = H[e], h10 = H[e + 1], h01 = H[e + w1], h11 = H[e + w1 + 1];
      const y = (h00 * (1 - a) + h10 * a) * (1 - b) + (h01 * (1 - a) + h11 * a) * b, gx = (h10 - h00) * (1 - b) + (h11 - h01) * b, gz = (h01 - h00) * (1 - a) + (h11 - h10) * a;
      const s = S[k]; let c = PAL[s] ?? PAL[0]; if (s === Surface.Grass) { if (biome === 'winter') c = SNOW; else if (biome === 'desert') c = DUSTY; }
      const sh = 1 + clamp((gx + gz) * -.32, -.17, .13); let R = c[0] * sh, G = c[1] * sh, B = c[2] * sh;
      if (s === Surface.Field && ((i + j * 2) % 6 === 0)) { R *= .93; G *= .93; B *= .9; }
      if (s !== Surface.Water && s !== Surface.Road) { // eşyükselti
        const f = (y - this.lo) / this.step, gr = Math.hypot(gx, gz) / this.step / p, d = Math.abs(f - Math.round(f)) / Math.max(gr, 1e-4), l = clamp(1.05 - d, 0, 1) * (gr > .004 ? .62 : 0);
        if (l > 0) { R += (150 - R) * l; G += (98 - G) * l; B += (58 - B) * l; }
      }
      if (s === Surface.Road && p > 1) { // yol kenarı
        const L = a < .5 ? (i > 0 ? S[k - 1] : s) : (i < n - 1 ? S[k + 1] : s), T = b < .5 ? (j > 0 ? S[k - n] : s) : (j < n - 1 ? S[k + n] : s);
        if (L !== s || T !== s) { R = 122; G = 108; B = 82; }
      }
      if (K && K[k] > .25) { const t = Math.min(.55, K[k] * .5); R *= 1 - t; G *= 1 - t; B *= 1 - t * .9; }
      if (D[k] > .4) { R = 44; G = 47; B = 36; }
      o[q] = R; o[q + 1] = G; o[q + 2] = B; o[q + 3] = 255;
    } }
    this.g.putImageData(im, x0 * p, z0 * p);
    const g = this.g; g.save(); g.beginPath(); g.rect(x0 * p, z0 * p, W, Z); g.clip(); g.fillStyle = 'rgba(88,112,62,.72)';
    for (const t of this.src.props) if (TREES.has(t.type) && t.x > x0 - 2 && t.x < x1 + 3 && t.z > z0 - 2 && t.z < z1 + 3) { g.beginPath(); g.arc(t.x * p, t.z * p, (t.type === 'bush' ? .7 : 1.25) * p * (t.scale ?? 1), 0, 7); g.fill(); }
    g.restore();
  }
}
/** Gerçek harita verisinden kurulum önizlemesi. Ana oturum: `ui.setMapPreview(id, renderMapSheet(map))`. */
export function renderMapSheet(map: MapData, px = 4): HTMLCanvasElement {
  const s = new TopoSheet(map, px), g = s.canvas.getContext('2d')!; g.fillStyle = '#45402f';
  for (const b of map.buildings) { const f = FOOTPRINT[b.type]; if (!f) continue; g.save(); g.translate(b.x * px, b.z * px); g.rotate(b.yaw); g.fillRect(-f.w * px / 2, -f.d * px / 2, f.w * px, f.d * px); g.restore(); }
  g.strokeStyle = '#45402f'; g.lineWidth = px * .7;
  for (const p of map.points) { g.beginPath(); g.arc(p.x * px, p.z * px, p.r * px, 0, 7); g.setLineDash([px * 2, px * 1.4]); g.stroke(); }
  g.setLineDash([]); return s.canvas;
}
/** Gerçek önizleme gelene kadar gösterilen, harita kimliğine göre uydurulmuş pafta. */
export function placeholderMap(id: MapId): HTMLCanvasElement {
  const n = 96, seed = { steppe: 3, city: 9, desert: 21, forest: 34, factory: 55 }[id] ?? 1, amp = { steppe: 7, city: 3, desert: 9, forest: 13, factory: 3 }[id] ?? 6, r = new Rng(seed);
  const height = new Float32Array((n + 1) * (n + 1)), surface = new Uint8Array(n * n), dig = new Float32Array(n * n); const props: MapData['props'] = [], buildings: MapData['buildings'] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) height[j * (n + 1) + i] = fbm(i * .034, j * .034, 3, seed) * amp;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = fbm(i * .07, j * .07, 2, seed + 5); let s = id === 'desert' ? Surface.Sand : Surface.Grass; if (q > .6) s = Surface.Dirt;
    if (id === 'steppe' && ((i > 56 && j < 34) || (i < 34 && j > 62))) s = Surface.Field;
    if (id === 'factory' && i > 24 && i < 74 && j > 20 && j < 76) s = Surface.Concrete;
    if (id === 'forest' && Math.abs(i - 48 - Math.sin(j * .09) * 10) < 3) s = Surface.Water;
    const grid = id === 'city' ? (i % 26 < 5 || j % 24 < 5) : Math.abs(j - 50 - Math.sin(i * .06) * 7) < 2; if (grid && s !== Surface.Water) s = Surface.Road; surface[j * n + i] = s;
    if (id === 'steppe' || id === 'forest') for (const c of [34, 62]) if (Math.abs(i - c - (Math.floor(j / 7) % 2 ? 2 : 0)) < 1 && j > 14 && j < 82 && s !== Surface.Road) dig[j * n + i] = 1;
  }
  const trees = { steppe: 90, city: 12, desert: 14, forest: 330, factory: 26 }[id] ?? 40; for (let i = 0; i < trees; i++) { const x = id === 'steppe' ? 48 + r.gauss() * 4 : r.range(2, 94), z = r.range(2, 94), s = surface[(z | 0) * n + (x | 0)]; if (s === Surface.Grass || s === Surface.Sand || s === Surface.Dirt) props.push({ type: 'pine', x, z, yaw: 0, scale: 1 }); }
  if (id === 'city') for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) buildings.push({ type: r.pick(['apartment', 'office', 'shop'] as const), x: 15 + a * 26, z: 14 + b * 24, yaw: 0 });
  if (id === 'desert') for (let a = 0; a < 16; a++) buildings.push({ type: 'compound', x: r.range(30, 68), z: r.range(16, 44) + (a % 2) * 40 - (a % 2) * 4, yaw: r.int(0, 1) * Math.PI / 2 });
  if (id === 'factory') for (const [x, z] of [[36, 32], [62, 32], [36, 66], [62, 66]]) buildings.push({ type: 'warehouse', x, z, yaw: 0 });
  if (id === 'steppe' || id === 'forest') buildings.push({ type: 'house_a', x: 18, z: 42, yaw: 0 }, { type: 'barn', x: 78, z: 62, yaw: 0 }, { type: 'house_b', x: 70, z: 40, yaw: 0 });
  return renderMapSheet({ id, name: '', desc: '', size: n, biome: id === 'factory' ? 'winter' : id === 'desert' ? 'desert' : 'steppe', weather: 'clear', time: 'noon', height, surface, dig, tunnel: new Uint8Array(n * n), props, buildings, forts: [], points: [], starts: [] }, 4);
}
/** Menü kâğıdının arka baskısı: soluk eşyükselti çizgileri (saydam PNG). */
export function contourPrint(w = 1300, hgt = 800): string {
  const c = document.createElement('canvas'); c.width = w; c.height = hgt; const g = c.getContext('2d')!, im = g.createImageData(w, hgt), o = im.data, st = 5, cw = Math.ceil(w / st) + 2, ch = Math.ceil(hgt / st) + 2, H = new Float32Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) H[j * cw + i] = fbm(i * .021 + 4, j * .021 + 9, 3, 77) * 26;
  for (let y = 0, q = 0; y < hgt; y++) for (let x = 0; x < w; x++, q += 4) {
    const fx = x / st, fy = y / st, i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, e = j * cw + i, A = H[e], B = H[e + 1], C = H[e + cw], D = H[e + cw + 1], v = (A * (1 - a) + B * a) * (1 - b) + (C * (1 - a) + D * a) * b;
    const gr = Math.hypot((B - A) * (1 - b) + (D - C) * b, (C - A) * (1 - a) + (D - B) * a) / st, n = Math.round(v), thick = n % 5 === 0 ? 1.7 : 1.05, d = Math.abs(v - n) / Math.max(gr, 1e-4), l = clamp(thick - d, 0, 1) * clamp(gr * 60 - .25, 0, 1);
    o[q] = 139; o[q + 1] = 98; o[q + 2] = 62; o[q + 3] = l * 255 * (n % 5 === 0 ? .5 : .34);
  }
  g.putImageData(im, 0, 0); return c.toDataURL();
}
