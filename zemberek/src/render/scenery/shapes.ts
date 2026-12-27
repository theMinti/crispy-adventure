// Kâğıt kesme siluetleri için 2B çokgen yardımcıları (özgün). Birim: perde ağzı düzleminde metre ("tasarım uzayı").
export type Pt = [number, number];
const { sin, cos, PI, abs, max, min } = Math;
export const TAU = PI * 2;
export function rng(seed: number): () => number { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const ell = (x: number, y: number, rx: number, ry = rx, n = 28, a0 = 0): Pt[] => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU; return [x + cos(a) * rx, y + sin(a) * ry] as Pt; });
/** yay (a0→a1, derece) */
export const arc = (x: number, y: number, rx: number, ry: number, a0: number, a1: number, n = 12): Pt[] => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n) * PI / 180; return [x + cos(a) * rx, y + sin(a) * ry] as Pt; });
/** kapı/kemer boşluğu: alt orta (x,y), genişlik w, toplam yükseklik h; pt>0 sivri kemer */
export const arch = (x: number, y: number, w: number, h: number, pt = 0, n = 8): Pt[] => { const r = w / 2, s = h - r * (1 + pt); return [[x - r, y], [x + r, y], ...(pt > 0 ? [...Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x + r * (1 - t ** 1.7), y + s + r * (1 + pt) * sin(t * PI / 2) ** .85] as Pt; }), ...Array.from({ length: n }, (_, i) => { const t = 1 - (i + 1) / n; return [x - r * (1 - t ** 1.7), y + s + r * (1 + pt) * sin(t * PI / 2) ** .85] as Pt; })] : arc(x, y + s, r, r, 0, 180, n))]; };
export function star(x: number, y: number, r1: number, r2: number, n = 5, a0 = PI / 2): Pt[] { const o: Pt[] = []; for (let i = 0; i < n * 2; i++) { const a = a0 + i * PI / n, r = i % 2 ? r2 : r1; o.push([x + cos(a) * r, y + sin(a) * r]); } return o; }
export function gear(x: number, y: number, r: number, teeth = 12, d = r * .16): Pt[] { const o: Pt[] = []; for (let i = 0; i < teeth; i++) { const a = i / teeth * TAU, s = TAU / teeth; for (const [f, R] of [[-.3, r - d], [-.18, r], [.18, r], [.3, r - d]] as Pt[]) o.push([x + cos(a + f * s) * R, y + sin(a + f * s) * R]); } return o; }
/** dişli gövde delikleri (kollu çark) */
export function spokes(x: number, y: number, r0: number, r1: number, n: number, gap = .22): Pt[][] { return Array.from({ length: n }, (_, i) => { const a = i / n * 360, s = 360 / n; return [...arc(x, y, r1, r1, a + s * gap * .5, a + s * (1 - gap * .5), 5), ...arc(x, y, r0, r0, a + s * (1 - gap), a + s * gap, 3)]; }); }
/** pürüzsüz kapalı/açık eğri (Catmull-Rom) */
export function curve(p: Pt[], closed = true, seg = 5): Pt[] {
  const o: Pt[] = [], n = p.length, g = (i: number) => closed ? p[(i + n) % n] : p[max(0, min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); for (let k = 0; k < seg; k++) { const t = k / seg, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)) as Pt); } }
  if (!closed) o.push(p[n - 1]); return o;
}
/** kalın çizgi → çokgen; w sabit ya da t→genişlik */
export function strip(p: Pt[], w: number | ((t: number) => number)): Pt[] {
  const L: Pt[] = [], R: Pt[] = []; const n = p.length;
  for (let i = 0; i < n; i++) { const a = p[max(0, i - 1)], b = p[min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const h = (typeof w === 'number' ? w : w(i / (n - 1))) / 2; L.push([p[i][0] - dy * h, p[i][1] + dx * h]); R.unshift([p[i][0] + dy * h, p[i][1] - dx * h]); }
  return [...R, ...L];
}
/** üst kenarı f(x), altı düz olan şerit */
export function ridge(f: (x: number) => number, x0: number, x1: number, step: number, yb: number): Pt[] { const o: Pt[] = [[x0, yb], [x1, yb]]; const n = Math.ceil((x1 - x0) / step); for (let i = n; i >= 0; i--) { const x = lerp(x0, x1, i / n); o.push([x, f(x)]); } return o; }
/** tırtıklı bulut: altı basık, üstü lobe'lu */
export function cloud(x: number, y: number, w: number, h: number, seed = 1, lobes = 9): Pt[] {
  const r = rng(seed), o: Pt[] = [], ph = r() * 6; const amp = Array.from({ length: lobes }, () => .75 + r() * .5);
  const N = lobes * 7; for (let i = 0; i < N; i++) { const t = i / N, a = t * TAU, k = Math.floor(t * lobes), f = t * lobes - k; const b = 1 + .2 * amp[k] * Math.sqrt(sin(f * PI)) + .1 * sin(a * 2 + ph); let py = sin(a) * h / 2 * b; if (py < 0) py *= .45; o.push([x + cos(a) * w / 2 * b * (.9 + .1 * abs(sin(a))), y + py]); } return o;
}
export function tf(p: Pt[], x: number, y: number, s = 1, rot = 0, flip = false): Pt[] { const c = cos(rot), d = sin(rot); return p.map(([a, b]) => { if (flip) a = -a; a *= s; b *= s; return [x + a * c - b * d, y + a * d + b * c]; }); }
/** deterministik tepe gürültüsü */
export function hills(seed: number, amp: number, freq: number, oct = 3): (x: number) => number { const r = rng(seed), P = Array.from({ length: oct }, () => [r() * 9, .8 + r() * .4]); return x => { let v = 0, a = amp, f = freq; for (const [p, q] of P) { v += a * sin(x * f * q + p); a *= .45; f *= 2.1; } return v; }; }
