// Yaprak atlası: Canvas2D ile açılışta çizilir (hazır doku yok). 4×4 hücre.
// Kanallar: R parlaklık (damar, yaprak kıvrımı), G yaprak başına rastgele renk sırası, B kalınlık (geçirgenlik tersi), A örtü.
import * as THREE from 'three';
import { Rng } from '../../core/rng';

export const CELL = { pine: 0, oak: 1, poplar: 2, olive: 3, ovate: 4, bush: 5, twig: 6, litter: 7, corn: 8, pinnate: 9, broad: 10, cabbage: 11, onion: 12, sunflower: 13, single: 14, needles: 15 } as const;
const GRID = 4;
export const ALPHA_CUT = 0.42;

/** Hücre içi (0..1, v yukarı) → atlas uv. Kenar payı mip sızmasını önler. */
export function cellUv(cell: number, u: number, v: number): [number, number] { const m = .012; return [(cell % GRID + m + u * (1 - 2 * m)) / GRID, (Math.floor(cell / GRID) + m + v * (1 - 2 * m)) / GRID]; }

type C2 = CanvasRenderingContext2D;
const col = (r: number, g: number, b: number) => `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`;

/** Yaprak: orijinden +x yönüne L uzunluk, W yarı genişlik. kind yaprak çevresini belirler. */
function leaf(c: C2, r: Rng, x: number, y: number, a: number, L: number, W: number, kind: 'oval' | 'lance' | 'oak' | 'heart' | 'round', shade = 1): void {
  const hue = r.f(), br = Math.min(1, (.5 + r.f() * .3) * shade), th = .3 + r.f() * .4; c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0);
  if (kind === 'oak') { const n = 4; for (const s of [1, -1]) { for (let i = 0; i < n; i++) { const k = s > 0 ? i : n - 1 - i, t0 = (k + (s > 0 ? .1 : .9)) / n, t1 = (k + (s > 0 ? .9 : .1)) / n, w = W * Math.sin(Math.PI * Math.pow((k + .75) / (n + .6), 1.3)); c.quadraticCurveTo(t0 * L, s * w * 1.35, (t0 + t1) / 2 * L, s * w * 1.1); c.quadraticCurveTo(t1 * L, s * w * 1.1, t1 * L, s * w * .5); } if (s > 0) c.quadraticCurveTo(L * 1.06, W * .3, L * 1.02, 0); } }
  else if (kind === 'heart') { c.bezierCurveTo(-L * .04, W * 1.25, L * .45, W * 1.1, L, 0); c.bezierCurveTo(L * .45, -W * 1.1, -L * .04, -W * 1.25, 0, 0); }
  else if (kind === 'round') { c.bezierCurveTo(L * .1, W * 1.35, L * .95, W * 1.35, L, 0); c.bezierCurveTo(L * .95, -W * 1.35, L * .1, -W * 1.35, 0, 0); }
  else { const k = kind === 'lance' ? .45 : .35; c.bezierCurveTo(L * k, W * 1.3, L * .75, W * .9, L, 0); c.bezierCurveTo(L * .75, -W * .9, L * k, -W * 1.3, 0, 0); }
  c.closePath(); c.fillStyle = col(br, hue, th); c.fill();
  c.save(); c.clip(); c.fillStyle = col(br * .72, hue, th); c.fillRect(0, 0, L * 1.1, W * 2); // yarısı gölgeli: kıvrık yaprak izlenimi
  if (L > 14) { c.strokeStyle = col(Math.min(1, br * 1.4), hue, .75); c.lineWidth = Math.max(1, L * .03); c.beginPath(); c.moveTo(0, 0); c.lineTo(L, 0); if (L > 40) for (let i = 1; i < 7; i++) for (const s of [1, -1]) { c.moveTo(L * i / 8, 0); c.lineTo(L * (i / 8 + .14), s * W); } c.stroke(); }
  c.restore(); c.restore();
}
function twig(c: C2, x0: number, y0: number, x1: number, y1: number, w: number, br = .28): void { c.strokeStyle = col(br, .98, 1); c.lineCap = 'round'; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) * .08, (y0 + y1) / 2 - (x1 - x0) * .08, x1, y1); c.stroke(); }
/** Yaprakları arkadan öne çiz: alttakiler koyu, üsttekiler açık (kart içinde derinlik); bir kısmı eksik, kenar düzensiz. */
function layer(r: Rng, pts: [number, number, number][], keep: number, f: (x: number, y: number, a: number, shade: number) => void): void { const s = r.sh(pts.slice()), n = s.length; s.forEach((p, i) => { if (r.ok(keep)) f(p[0], p[1], p[2], .38 + .86 * Math.pow(i / n, 1.2)); }); }
/** Ortadan dışa doğru dallanan ince dallar; uçlarını geri verir */
function spray(c: C2, r: Rng, n: number, R: number, w: number): [number, number, number][] {
  const out: [number, number, number][] = [], a0 = r.f() * 6.28;
  for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + r.r(-.3, .3), L = R * r.r(.5, 1.12), x = 128 + Math.cos(a) * L, y = 128 + Math.sin(a) * L; twig(c, 128, 128, x, y, w); for (let k = 1; k <= 5; k++) { const t = k / 5; out.push([128 + Math.cos(a) * L * t, 128 + Math.sin(a) * L * t, a]); if (k > 1) for (const s of [-1, 1]) { const b = a + s * r.r(.5, .95), l = R * .34 * (1.15 - t * .6), px = 128 + Math.cos(a) * L * t * .85, py = 128 + Math.sin(a) * L * t * .85; twig(c, px, py, px + Math.cos(b) * l, py + Math.sin(b) * l, w * .6); out.push([px + Math.cos(b) * l, py + Math.sin(b) * l, b], [px + Math.cos(b) * l * .5, py + Math.sin(b) * l * .5, b]); } } }
  return out;
}
const PAINT: Record<number, (c: C2, r: Rng) => void> = {
  [CELL.pine](c, r) { // uzun iğneli sürgünler: her sürgün ucunda fırça gibi demet
    const tips: [number, number, number, number][] = []; const a0 = r.f() * 6; for (let i = 0; i < 8; i++) { const a = a0 + i / 8 * 6.283 + r.r(-.25, .25), L = r.r(48, 84); twig(c, 128, 128, 128 + Math.cos(a) * L, 128 + Math.sin(a) * L, 4); tips.push([128 + Math.cos(a) * L, 128 + Math.sin(a) * L, a, 1], [128 + Math.cos(a) * L * .5, 128 + Math.sin(a) * L * .5, a + .4, .8]); } tips.push([128, 128, 0, 1.1]);
    let ti = 0; for (const [x, y, a, k] of r.sh(tips)) { const hue = r.f(), sh = .3 + .85 * ti++ / tips.length; for (let i = 0; i < 46; i++) { const b = a + r.r(-1.75, 1.75) * (r.ok(.25) ? 1.5 : 1), L = r.r(24, 40) * k, sx = x + Math.cos(a) * r.r(-14, 6), sy = y + Math.sin(a) * r.r(-14, 6); c.strokeStyle = col(Math.min(1, (.4 + r.f() * .5) * sh), hue * .7 + r.f() * .3, .6); c.lineWidth = r.r(1.5, 2.6); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(b) * L, sy + Math.sin(b) * L); c.stroke(); } }
  },
  [CELL.oak](c, r) { layer(r, spray(c, r, 7, 92, 3.4), 0.74, (x, y, a, sh) => { for (let i = 0; i < 2; i++) leaf(c, r, x + r.r(-4, 4), y + r.r(-4, 4), a + r.r(-1.2, 1.2), r.r(22, 33), r.r(7, 10), 'oak', sh); }); },
  [CELL.poplar](c, r) { layer(r, spray(c, r, 6, 92, 2.6), 0.8, (x, y, a, sh) => { for (let i = 0; i < 2; i++) leaf(c, r, x + r.r(-6, 6), y + r.r(-6, 6), a + r.r(-1.4, 1.4), r.r(15, 23), r.r(8, 11), 'heart', sh); }); },
  [CELL.olive](c, r) { layer(r, spray(c, r, 7, 92, 2.4), 0.85, (x, y, a, sh) => { for (let i = 0; i < 3; i++) leaf(c, r, x + r.r(-5, 5), y + r.r(-5, 5), a + r.r(-1, 1), r.r(20, 31), r.r(3.2, 4.8), 'lance', sh); }); },
  [CELL.ovate](c, r) { layer(r, spray(c, r, 6, 92, 3), 0.78, (x, y, a, sh) => { for (let i = 0; i < 2; i++) leaf(c, r, x + r.r(-5, 5), y + r.r(-5, 5), a + r.r(-1.2, 1.2), r.r(20, 30), r.r(7, 9.5), 'oval', sh); }); },
  [CELL.bush](c, r) { layer(r, spray(c, r, 8, 96, 2.4), 0.8, (x, y, a, sh) => { for (let i = 0; i < 3; i++) leaf(c, r, x + r.r(-9, 9), y + r.r(-9, 9), a + r.r(-1.5, 1.5), r.r(11, 19), r.r(4, 6.5), 'oval', sh); }); },
  [CELL.twig](c, r) { const go = (x: number, y: number, a: number, L: number, w: number, d: number): void => { const x1 = x + Math.cos(a) * L, y1 = y + Math.sin(a) * L; twig(c, x, y, x1, y1, w, .4 + r.f() * .2); if (d > 0) { go(x1, y1, a + r.r(-.35, .35), L * .8, w * .72, d - 1); go(x + (x1 - x) * .6, y + (y1 - y) * .6, a + r.r(.5, 1) * (r.ok(.5) ? 1 : -1), L * .7, w * .6, d - 1); } }; go(128, 6, 1.57, 66, 7, 4); go(128, 40, 1.1, 50, 5, 3); go(128, 40, 2.05, 50, 5, 3); },
  [CELL.litter](c, r) { for (let i = 0; i < 150; i++) { const a = r.f() * 6.283, d = Math.pow(r.f(), .62) * 112; leaf(c, r, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r.f() * 6.28, r.r(11, 20), r.r(4, 7), r.pick(['oval', 'oak', 'heart'] as const)); } },
  [CELL.corn](c, r) { // tek uzun yaprak: u boyunca enlemesine, v boyunca uzunluk
    for (let y = 0; y < 256; y++) { const t = y / 255, w = 84 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + t * .88)), .7) * (1 - t * .35) + Math.sin(y * .11) * 9 + Math.sin(y * .31 + 2) * 5; for (let i = 0; i < 16; i++) { const u = (i + .5) / 16 * 2 - 1; if (r.ok(.04 + .16 * t * Math.abs(u))) continue; c.fillStyle = col(.45 + .3 * Math.sin(i * 1.9) * .5 + (Math.abs(u) < .1 ? .3 : 0) + r.f() * .08, .35 + .4 * t + .12 * Math.sin(i * 2.3), .4); c.fillRect(128 + u * w - w / 16, y, w / 8 + 1, 1.5); } } },
  [CELL.pinnate](c, r) { for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28 + r.r(-.2, .2); twig(c, 128, 128, 128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100, 4, .55); for (let i = 1; i <= 4; i++) for (const s of [-1, 1]) leaf(c, r, 128 + Math.cos(a) * 25 * i, 128 + Math.sin(a) * 25 * i, a + s * .95, 34 - i * 3, 10, 'oak'); leaf(c, r, 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88, a, 34, 12, 'oak'); } },
  [CELL.broad](c, r) { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28 + r.r(-.25, .25), d = k % 2 ? 46 : 22; twig(c, 128, 128, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 4, .5); leaf(c, r, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a, r.r(56, 72), r.r(17, 22), 'oval'); } },
  [CELL.cabbage](c, r) { c.fillStyle = col(.55, .4, .5); c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 6.283, d = 100 + Math.sin(a * 9) * 7 + Math.sin(a * 17 + 1) * 5; c.lineTo(128 + Math.cos(a) * d, 122 + Math.sin(a) * d * 1.04); } c.fill(); c.save(); c.clip(); for (let i = 0; i < 90; i++) { c.fillStyle = col(r.r(.4, .62), r.r(.2, .6), .5); c.beginPath(); c.ellipse(r.r(20, 236), r.r(20, 236), r.r(8, 18), r.r(6, 12), r.f() * 3, 0, 7); c.globalAlpha = .4; c.fill(); } c.globalAlpha = 1; c.restore(); c.strokeStyle = col(.95, .4, .8); c.lineWidth = 9; c.beginPath(); c.moveTo(128, 20); c.lineTo(128, 205); c.stroke(); c.lineWidth = 3.6; c.beginPath(); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { c.moveTo(128, 34 + i * 24); c.quadraticCurveTo(128 + s * 45, 45 + i * 26, 128 + s * 88, 78 + i * 24); } c.stroke(); },
  [CELL.onion](c, r) { for (let i = 0; i < 7; i++) { const x = 128 + (i - 3) * 10, dx = (i - 3) * 27 + r.r(-8, 8), h = r.r(170, 244), hue = r.f(); for (let k = 0; k < 40; k++) { const t = k / 40, w = 7.5 * (1 - t * .8); c.fillStyle = col(.45 + .3 * r.f(), t > .75 ? .95 : hue * .4, .5); c.fillRect(x + dx * t * t - w, t * h, w * 2, h / 40 + 1); } } },
  [CELL.sunflower](c, r) { for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + r.r(-.1, .1); leaf(c, r, 128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62, a + r.r(-.35, .35), r.r(26, 50), 8, 'lance'); } c.fillStyle = col(.3, .95, 1); c.beginPath(); c.arc(128, 128, 72, 0, 7); c.fill(); for (let i = 0; i < 420; i++) { const a = i * 2.39996, d = Math.sqrt(i / 420) * 68; c.fillStyle = col(r.r(.12, .5), r.r(.7, 1), 1); c.fillRect(126 + Math.cos(a) * d, 126 + Math.sin(a) * d, 4, 4); } },
  [CELL.single](c, r) { leaf(c, r, 14, 128, 0, 226, 74, 'oval'); },
  [CELL.needles](c, r) { for (let i = 0; i < 520; i++) { const a = r.f() * 6.283, d = Math.pow(r.f(), .6) * 112, b = r.f() * 6.283, L = r.r(9, 19), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; c.strokeStyle = col(r.r(.35, .8), r.f(), 1); c.lineWidth = 2.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * L, y + Math.sin(b) * L); c.stroke(); } for (let i = 0; i < 7; i++) { const a = r.f() * 6.283, d = r.f() * 90; c.fillStyle = col(.28, .9, 1); c.beginPath(); c.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8, 6, a, 0, 7); c.fill(); } },
};

let tex: THREE.DataTexture | null = null;
export function leafAtlas(): THREE.DataTexture {
  if (tex) return tex; const S = 256 * GRID, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true })!;
  for (let k = 0; k < GRID * GRID; k++) { c.save(); c.beginPath(); c.rect((k % GRID) * 256 + 3, Math.floor(k / GRID) * 256 + 3, 250, 250); c.clip(); c.translate((k % GRID) * 256, Math.floor(k / GRID) * 256); PAINT[k](c, new Rng(k * 977 + 5)); c.restore(); }
  const base = new Uint8Array(c.getImageData(0, 0, S, S).data.buffer), cover = new Float32Array(GRID * GRID);
  for (let k = 0; k < GRID * GRID; k++) { // saydam piksellerin rengini hücre ortalamasıyla doldur (koyu hale olmasın), örtü oranını ölç
    const x0 = (k % GRID) * 256, y0 = Math.floor(k / GRID) * 256; let r = 0, g = 0, b = 0, n = 0; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = ((y0 + y) * S + x0 + x) * 4; if (base[i + 3] > 200) { r += base[i]; g += base[i + 1]; b += base[i + 2]; n++; } }
    cover[k] = n / 65536; n = n || 1; r /= n; g /= n; b /= n; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = ((y0 + y) * S + x0 + x) * 4; if (base[i + 3] < 24) { base[i] = r; base[i + 1] = g; base[i + 2] = b; } }
  }
  // Mip zinciri: her düzeyde hücre başına alfa, kesim eşiğindeki örtü oranı korunacak biçimde ölçeklenir (yapraklar uzakta incelmesin)
  const mips: { data: Uint8Array; width: number; height: number }[] = [{ data: base, width: S, height: S }]; let src = base, s = S;
  while (s > 1) { const h = s >> 1, d = new Uint8Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const o = (y * h + x) * 4, i = (y * 2 * s + x * 2) * 4; for (let q = 0; q < 4; q++) d[o + q] = (src[i + q] + src[i + 4 + q] + src[i + s * 4 + q] + src[i + s * 4 + 4 + q] + 2) >> 2; } mips.push({ data: d, width: h, height: h }); src = d; s = h; }
  for (let l = 1; l < mips.length; l++) { const m = mips[l], cs = m.width / GRID; if (cs < 2) break; const out = new Uint8Array(m.data); for (let k = 0; k < GRID * GRID; k++) { const hist = new Uint32Array(256), x0 = (k % GRID) * cs, y0 = Math.floor(k / GRID) * cs; for (let y = 0; y < cs; y++) for (let x = 0; x < cs; x++) hist[m.data[((y0 + y) * m.width + x0 + x) * 4 + 3]]++; let need = cover[k] * cs * cs, th = 255; while (th > 1 && (need -= hist[th]) > 0) th--; const f = Math.min(3.5, ALPHA_CUT * 255 / th); for (let y = 0; y < cs; y++) for (let x = 0; x < cs; x++) { const i = ((y0 + y) * m.width + x0 + x) * 4 + 3; out[i] = Math.min(255, m.data[i] * f); } } m.data = out; }
  tex = new THREE.DataTexture(base, S, S, THREE.RGBAFormat); tex.mipmaps = mips as any; tex.generateMipmaps = false; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
}
