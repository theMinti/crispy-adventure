// Paketleme dokuları: hepsi çalışma anında üretilir (dış dosya yok), türe göre önbelleklenir.
import * as THREE from 'three';
import { SCRIPT } from '../decor/scriptfont';
export const TILE = 0.12; // baskı deseninin bir karosu (metre)
type C2D = CanvasRenderingContext2D;
const canvas = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const texOf = (c: HTMLCanvasElement, srgb: boolean, repeat = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// ── Kâğıt: RG buruşma eğimi, B lif, A kraft beneği ──
// "getCrumpleDetail" ve "getFiber" işlevlerinden uyarlandı: Paper Shaders (paper-texture), https://github.com/paper-design/shaders
// Copyright 2026 Paper, Apache-2.0. Değişiklikler: GLSL → tek seferlik CPU pişirme, karolanır hücreler, iki ölçek, eğim çıktısı.
let paper: THREE.DataTexture | null = null;
export function paperTex() {
  if (paper) return paper;
  const N = 384, out = new Uint8Array(N * N * 4), rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(), acc = new Float32Array(N * N * 2);
  for (const [F, amp] of [[5, 0.62], [13, 0.38]] as const) {
    const S = Array.from({ length: F * F }, () => { const a = rnd() * 6.2832, m = rnd(), k = 0.3 + 1.4 * m * m; return [0.06 + 0.88 * rnd(), 0.06 + 0.88 * rnd(), Math.cos(a) * k, Math.sin(a) * k, 0.05 + (rnd() < 0.4 ? 0.12 : 0)]; });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const vx = (x / N) * F, vy = (y / N) * F, bx = Math.floor(vx), by = Math.floor(vy); let n1 = 9, n2 = 9, q1 = S[0], q2 = S[0], x1 = 0, y1 = 0, x2 = 0, y2 = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = S[((by + j + F) % F) * F + ((bx + i + F) % F)], sx = bx + i + q[0], sy = by + j + q[1], dx = vx - sx, dy = vy - sy, d = dx * dx + dy * dy; if (d < n1) { n2 = n1; q2 = q1; x2 = x1; y2 = y1; n1 = d; q1 = q; x1 = sx; y1 = sy; } else if (d < n2) { n2 = d; q2 = q; x2 = sx; y2 = sy; } }
      const toEdge = (n2 - n1) / (2 * Math.max(1e-4, Math.hypot(x1 - x2, y1 - y2))); let b = Math.min(1, toEdge / (q1[4] + q2[4])); b = b * b * (3 - 2 * b);
      const d1 = Math.max(1e-4, Math.sqrt(n1)), d2 = Math.max(1e-4, Math.sqrt(n2)), sh = Math.max(0, 1 - toEdge / 0.42) * b * 0.9, k = (y * N + x) * 2;
      for (const c of [0, 1]) { const a = q1[2 + c], e = q2[2 + c], mid = 0.5 * (a + e), s = c ? (vy - y2) / d2 - (vy - y1) / d1 : (vx - x2) / d2 - (vx - x1) / d1; acc[k + c] += amp * (mid + (a - mid) * b + sh * s); }
    }
  }
  const L = Array.from({ length: 4 }, (_, o) => { const f = [24, 40, 68, 116][o]; return { f, v: Float32Array.from({ length: f * f }, rnd), a: [1, 0.8, 0.62, 0.5][o] }; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let gx = 0, gy = 0; for (const { f, v, a } of L) { const px = (x / N) * f, py = (y / N) * f, ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, jx = (ix + 1) % f, jy = (iy + 1) % f, A = v[iy * f + ix], B = v[iy * f + jx], C = v[jy * f + ix], D = v[jy * f + jx], ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy); gx += a * 8 * fx * (1 - fx) * (B - A + (D - C - B + A) * uy); gy += a * 8 * fy * (1 - fy) * (C - A + (D - B - C + A) * ux); }
    const k = y * N + x, fib = Math.min(1, 0.333 * Math.hypot(gx, gy)); out[k * 4] = THREE.MathUtils.clamp(128 + acc[k * 2] * 62, 0, 255); out[k * 4 + 1] = THREE.MathUtils.clamp(128 + acc[k * 2 + 1] * 62, 0, 255); out[k * 4 + 2] = fib * 255;
  }
  // kraft benekleri: kısa eğri lifler
  const [c, g] = canvas(N); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); for (let i = 0; i < 900; i++) { const x = rnd() * N, y = rnd() * N, a = rnd() * 6.28, l = 2 + rnd() * 9; g.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.6})`; g.lineWidth = 0.4 + rnd() * 0.8; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox < -12 || x + ox > N + 12 || y + oy < -12 || y + oy > N + 12) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l, x + ox + Math.cos(a + 0.7) * l * 1.5, y + oy + Math.sin(a + 0.7) * l * 1.5); g.stroke(); } }
  const px = g.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) out[i * 4 + 3] = px[i * 4];
  paper = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.magFilter = THREE.LinearFilter; paper.minFilter = THREE.LinearMipmapLinearFilter; paper.generateMipmaps = true; paper.anisotropy = 4; paper.needsUpdate = true; return paper;
}

// ── Minik pasta motifleri (tek çizgi baskı) ── s: boy (px), merkez (0,0)
type Motif = 'cake' | 'cupcake' | 'croissant' | 'cherry' | 'whisk' | 'macaron';
const MOTIFS: Record<Motif, (g: C2D) => void> = {
  cake(g) { g.beginPath(); g.moveTo(-0.38, 0.34); g.lineTo(-0.38, -0.02); g.bezierCurveTo(-0.38, -0.14, 0.38, -0.14, 0.38, -0.02); g.lineTo(0.38, 0.34); g.stroke(); g.beginPath(); g.moveTo(-0.5, 0.36); g.lineTo(0.5, 0.36); g.stroke(); g.beginPath(); g.moveTo(-0.38, 0.02); for (let i = 0; i < 4; i++) g.arc(-0.285 + i * 0.19, 0.02, 0.095, Math.PI, 0, true); g.stroke(); g.beginPath(); g.arc(0, -0.24, 0.09, 0, 7); g.fill(); g.beginPath(); g.moveTo(0, -0.33); g.quadraticCurveTo(0.03, -0.43, 0.13, -0.45); g.stroke(); },
  cupcake(g) { g.beginPath(); g.moveTo(-0.27, 0.05); g.lineTo(-0.19, 0.42); g.lineTo(0.19, 0.42); g.lineTo(0.27, 0.05); g.stroke(); for (const x of [-0.09, 0.09]) { g.beginPath(); g.moveTo(x * 1.1, 0.08); g.lineTo(x * 0.8, 0.4); g.stroke(); } g.beginPath(); g.moveTo(-0.3, 0.05); g.bezierCurveTo(-0.46, -0.1, -0.22, -0.2, -0.22, -0.2); g.bezierCurveTo(-0.26, -0.36, -0.02, -0.38, 0.02, -0.46); g.bezierCurveTo(0.1, -0.36, 0.28, -0.34, 0.22, -0.2); g.bezierCurveTo(0.22, -0.2, 0.46, -0.1, 0.3, 0.05); g.closePath(); g.stroke(); },
  croissant(g) { g.beginPath(); g.moveTo(-0.46, 0.24); g.bezierCurveTo(-0.46, -0.16, -0.2, -0.32, 0, -0.32); g.bezierCurveTo(0.2, -0.32, 0.46, -0.16, 0.46, 0.24); g.bezierCurveTo(0.36, 0.3, 0.28, 0.2, 0.24, 0.12); g.bezierCurveTo(0.12, 0.02, -0.12, 0.02, -0.24, 0.12); g.bezierCurveTo(-0.28, 0.2, -0.36, 0.3, -0.46, 0.24); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.1, -0.31); g.quadraticCurveTo(s * 0.15, -0.12, s * 0.07, 0.03); g.moveTo(s * 0.3, -0.2); g.quadraticCurveTo(s * 0.3, -0.05, s * 0.2, 0.08); g.stroke(); } },
  cherry(g) { for (const [x, y] of [[-0.2, 0.24], [0.2, 0.18]]) { g.beginPath(); g.arc(x, y, 0.16, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, y - 0.14); g.quadraticCurveTo(x * 0.6, -0.18, 0.08, -0.4); g.stroke(); } g.beginPath(); g.moveTo(0.08, -0.4); g.quadraticCurveTo(0.3, -0.5, 0.42, -0.28); g.quadraticCurveTo(0.2, -0.2, 0.08, -0.4); g.stroke(); },
  whisk(g) { g.save(); g.rotate(0.7); g.beginPath(); g.moveTo(0, 0.08); g.lineTo(0, 0.5); g.stroke(); for (const w of [0.05, 0.13, 0.22]) { g.beginPath(); g.moveTo(-0.03, 0.08); g.bezierCurveTo(-w, -0.1, -w * 1.25, -0.44, 0, -0.46); g.bezierCurveTo(w * 1.25, -0.44, w, -0.1, 0.03, 0.08); g.stroke(); } g.restore(); },
  macaron(g) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-0.36, s * 0.09); g.bezierCurveTo(-0.36, s * 0.38, 0.36, s * 0.38, 0.36, s * 0.09); g.closePath(); g.stroke(); } g.beginPath(); g.moveTo(-0.34, 0); g.lineTo(0.34, 0); g.stroke(); },
};
export const motif = (g: C2D, m: Motif, x: number, y: number, s: number, rot = 0, lw = 0.055) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; MOTIFS[m](g); g.restore(); };

// ── Baskı deseni karoları: R mürekkep, G yaldız ──
export type Pattern = 'stripe' | 'scallop' | 'motif' | 'stamp' | 'none';
const pats = new Map<Pattern, THREE.Texture>();
export function patternTex(p: Pattern) {
  let t = pats.get(p); if (t) return t; const N = p === 'none' ? 4 : 512, [c, g] = canvas(N), INK = '#f00', FOIL = '#0f0'; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter'; g.fillStyle = g.strokeStyle = INK;
  const wrap = (x: number, y: number, f: (x: number, y: number) => void) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) f(x + ox, y + oy); };
  if (p === 'stripe') { for (let i = 0; i < 8; i++) { g.fillRect(i * 64, 0, 32, N); g.fillStyle = FOIL; g.fillRect(i * 64 + 46.5, 0, 3, N); g.fillStyle = INK; } }
  if (p === 'scallop') { const r = 32; for (let j = 0; j < 17; j++) for (let i = -1; i < 9; i++) { const x = i * 64 + (j & 1) * 32, y = j * 32; g.lineWidth = 3; g.strokeStyle = INK; for (const k of [1, 0.62]) { g.beginPath(); g.arc(x, y, (r - 1.5) * k, 0, Math.PI); g.stroke(); } g.fillStyle = FOIL; g.beginPath(); g.arc(x, y + 7, 3.4, 0, 7); g.fill(); } }
  if (p === 'motif' || p === 'stamp') {
    const L: [Motif, number, number, number][] = [['cake', 90, 84, -0.1], ['whisk', 262, 96, 0.2], ['cupcake', 428, 74, 0.15], ['croissant', 170, 250, 0.25], ['cherry', 344, 238, -0.12], ['macaron', 20, 268, -0.3], ['cupcake', 86, 420, -0.18], ['croissant', 262, 402, -0.35], ['cake', 424, 408, 0.14]];
    for (const [m, x, y, r] of L) wrap(x, y, (a, b) => motif(g, m, a, b, 84, r, 0.05));
    g.fillStyle = p === 'motif' ? FOIL : INK; for (const [x, y, r] of [[178, 150, 5], [340, 146, 7], [22, 176, 4], [80, 330, 6], [250, 316, 4], [430, 300, 7], [170, 474, 5], [346, 330, 4], [346, 486, 7], [500, 170, 5]]) wrap(x, y, (a, b) => { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); });
  }
  t = texOf(c, false, true); pats.set(p, t); return t;
}

// ── Renk yardımcıları ──
const hsl = { h: 0, s: 0, l: 0 };
/** Zemin rengine uygun ton-sür-ton mürekkep */
export const inkOf = (c: THREE.ColorRepresentation, k = 1) => { const o = new THREE.Color(c); o.getHSL(hsl, THREE.SRGBColorSpace); return hsl.l > 0.5 ? o.setHSL(hsl.h, Math.min(1, hsl.s * 1.1 + 0.08), hsl.l - 0.2 * k * (hsl.l > 0.9 ? 0.8 : 1), THREE.SRGBColorSpace) : o.setHSL(hsl.h, hsl.s * 0.8, hsl.l + 0.2 * k, THREE.SRGBColorSpace); };
const deep = (c: THREE.ColorRepresentation) => { const o = new THREE.Color(c); o.getHSL(hsl, THREE.SRGBColorSpace); return '#' + o.setHSL(hsl.s < 0.12 ? 0.44 : hsl.h, Math.max(0.45, Math.min(0.75, hsl.s)), Math.min(0.27, hsl.l), THREE.SRGBColorSpace).getHexString(); };
const FONT = '"Sansita Swashed", "Georgia", serif';
/** Yazı tipi geç yüklenirse dokuyu yeniden çizer */
const whenFont = (draw: () => void, t: THREE.Texture[]) => { draw(); const f = `800 40px "Sansita Swashed"`; if (document.fonts && !document.fonts.check(f, 'AağВаґ')) document.fonts.load(f, 'AaĞğŞşİıВаґєї').then(r => { if (r.length) { draw(); t.forEach(x => { x.needsUpdate = true; }); } }).catch(() => {}); };
function arcText(g: C2D, s: string, r: number, size: number, maxA: number, up: boolean) {
  const f = (z: number) => { g.font = `800 ${z}px ${FONT}`; return [...s].map(ch => g.measureText(ch).width + z * 0.03); }; let w = f(size), tot = w.reduce((a, b) => a + b, 0); if (tot / r > maxA) { size *= (maxA * r) / tot; w = f(size); tot = w.reduce((a, b) => a + b, 0); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; let a = -tot / r / 2; [...s].forEach((ch, i) => { const m = a + w[i] / r / 2; g.save(); g.rotate(up ? m : -m); g.fillText(ch, 0, up ? -r : r); g.restore(); a += w[i] / r; });
}
// ── Yuvarlak etiket ── albedo + (G pürüz, B metal) maskesi
const labels = new Map<string, { map: THREE.Texture; mr: THREE.Texture }>();
export function labelTex(shop: string, color: string) {
  const key = shop + color; let e = labels.get(key); if (e) return e; const N = 512, [c, g] = canvas(N), [m, k] = canvas(256), dk = deep(color), map = texOf(c, true), mr = texOf(m, false);
  whenFont(() => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, N, N); g.translate(256, 256); k.setTransform(1, 0, 0, 1, 0, 0); k.fillStyle = 'rgb(0,140,0)'; k.fillRect(0, 0, 256, 256); k.setTransform(0.5, 0, 0, 0.5, 128, 128);
    g.fillStyle = dk; g.fillRect(-256, -256, 512, 512); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(0, 0, 214, 0, 7); g.fill();
    const foil = (f: (q: C2D) => void) => { g.strokeStyle = g.fillStyle = '#e2b85f'; f(g); k.strokeStyle = k.fillStyle = 'rgb(0,62,255)'; f(k); };
    foil(q => { q.lineWidth = 6; q.beginPath(); q.arc(0, 0, 206, 0, 7); q.stroke(); q.lineWidth = 2.5; q.beginPath(); q.arc(0, 0, 118, 0, 7); q.stroke(); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832; q.beginPath(); q.arc(Math.cos(a) * 232, Math.sin(a) * 232, 5, 0, 7); q.fill(); } for (const s of [-1, 0, 1]) { const a = Math.PI / 2 + s * 0.2; q.beginPath(); q.arc(Math.cos(a) * 161, Math.sin(a) * 161, s ? 5 : 8, 0, 7); q.fill(); } });
    g.fillStyle = g.strokeStyle = dk; arcText(g, shop, 160, 62, 4.4, true); motif(g, 'cake', 0, -4, 176, 0, 0.045);
  }, [map, mr]); if (labels.size > 24) { const [o, v] = labels.entries().next().value!; v.map.dispose(); v.mr.dispose(); labels.delete(o); } e = { map, mr }; labels.set(key, e); return e;
}
/** Teneke kapağının üst baskısı */
export function lidTex(shop: string, color: string) {
  const N = 512, [c, g] = canvas(N), [m, k] = canvas(256), map = texOf(c, true), mr = texOf(m, false), ink = '#' + inkOf(color).getHexString(), dk = deep(color), base = '#' + new THREE.Color(color).getHexString();
  whenFont(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = base; g.fillRect(0, 0, N, N); g.translate(256, 256); k.setTransform(1, 0, 0, 1, 0, 0); k.fillStyle = 'rgb(0,90,0)'; k.fillRect(0, 0, 256, 256); k.setTransform(0.5, 0, 0, 0.5, 128, 128);
    const foil = (f: (q: C2D) => void) => { g.strokeStyle = g.fillStyle = '#e2b85f'; f(g); k.strokeStyle = k.fillStyle = 'rgb(0,55,255)'; f(k); }; const n = 24;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; g.save(); g.rotate(a); g.fillStyle = i & 1 ? '#fff8ec' : ink; g.beginPath(); g.arc(0, -214, 29, Math.PI, 0); g.lineTo(26, -178); g.lineTo(-26, -178); g.fill(); g.restore(); }
    g.fillStyle = '#fff8ec'; g.beginPath(); g.arc(0, 0, 186, 0, 7); g.fill(); foil(q => { q.lineWidth = 5; for (const r of [250, 184]) { q.beginPath(); q.arc(0, 0, r, 0, 7); q.stroke(); } q.lineWidth = 2; q.beginPath(); q.arc(0, 0, 174, 0, 7); q.stroke(); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832; q.beginPath(); q.arc(Math.cos(a) * 214, Math.sin(a) * 214, 5, 0, 7); q.fill(); } });
    g.fillStyle = g.strokeStyle = dk; arcText(g, shop, 140, 50, 4.6, true); (['cherry', 'croissant', 'macaron'] as Motif[]).forEach((x, i) => { const a = Math.PI / 2 + (i - 1) * 0.52; motif(g, x, Math.cos(a) * 138, Math.sin(a) * 138, 54, 0, 0.07); }); motif(g, 'cake', 0, -4, 180, 0, 0.04);
  }, [map, mr]); return { map, mr };
}
/** Koyu kumaşa beyaz dükkân baskısı (saydam zemin) */
export function printTex(shop: string, color: string) {
  const [c, g] = canvas(512, 256), t = texOf(c, true); whenFont(() => { g.clearRect(0, 0, 512, 256); g.fillStyle = g.strokeStyle = color; motif(g, 'cake', 256, 82, 128, 0, 0.05); let s = 74; do { g.font = `800 ${s}px ${FONT}`; s -= 3; } while (g.measureText(shop).width > 490 && s > 20); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(shop, 256, 200); }, [t]); return t;
}
// ── El yazısı kart: Hershey Script tek çizgi harfleri (veri ve lisans: ../decor/scriptfont.ts) ──
const MARK: Record<string, (x: number, top: number) => number[][]> = { '\u0308': (x, t) => [[x - 14, t + 18, x - 13, t + 25], [x + 12, t + 20, x + 13, t + 27]], '\u0307': (x, t) => [[x, t + 18, x + 1, t + 25]], '\u0306': (x, t) => [[x - 16, t + 28, x - 6, t + 17, x + 6, t + 18, x + 16, t + 30]], '\u0327': x => [[x - 4, -2, x - 8, -16, x + 6, -22, x + 2, -34, x - 14, -36]], '\u0302': (x, t) => [[x - 14, t + 16, x, t + 28, x + 14, t + 16]] };
function glyph(ch: string): { w: number; s: number[][] } {
  if (ch === 'ı') { const g = glyph('i'); return { w: g.w, s: [[...g.s].sort((a, b) => b.length - a.length)[0]] }; } const [b, ...marks] = SCRIPT[ch] ? [ch] : [...ch.normalize('NFD')], d = SCRIPT[b] ?? SCRIPT['-'] ?? '80|'; const [w, ...st] = d.split('|'); const s = st.filter(Boolean).map(q => (q.match(/-?\d+/g) ?? []).map(Number)); let x0 = 1e9, x1 = -1e9, top = 0; for (const q of s) for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); top = Math.max(top, q[i + 1]); }
  for (const m of marks) if (MARK[m] && s.length) s.push(...MARK[m]((x0 + x1) / 2, top)); return { w: +w, s };
}
export function cardTex(text: string, color: string) {
  const W = 512, H = 336, [c, g] = canvas(W, H), t = texOf(c, true), acc = deep(color); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, W, H); g.strokeStyle = '#d3a24c'; g.lineWidth = 3; g.strokeRect(18, 18, W - 36, H - 36); g.fillStyle = g.strokeStyle = acc; motif(g, 'cherry', W - 58, H - 58, 58, 0.1, 0.06);
  const words = text.trim().slice(0, 120).split(/\s+/), wid = (s: string) => [...s].reduce((a, ch) => a + glyph(ch).w, 0); let k = 0.46, lines: string[] = [];
  for (; k > 0.16; k *= 0.92) { lines = []; let cur = ''; for (const w of words) { const n = cur ? cur + ' ' + w : w; if (wid(n) * k > W - 84 && cur) { lines.push(cur); cur = w; } else cur = n; } lines.push(cur); if (lines.length * 190 * k < H - 60 && lines.every(l => wid(l) * k < W - 70)) break; }
  g.strokeStyle = '#2b2a4a'; g.lineCap = g.lineJoin = 'round'; let sd = 3; const j = () => ((sd = (sd * 16807) % 2147483647) / 2147483647 - 0.5);
  lines.forEach((l, li) => { let x = (W - wid(l) * k) / 2; const y0 = H / 2 + (li - (lines.length - 1) / 2) * 185 * k + 50 * k; for (const ch of l) { const q = glyph(ch), dy = j() * 7 * k, r = j() * 0.05; for (const s of q.s) { g.lineWidth = Math.max(2.2, (9 + j() * 3) * k); g.beginPath(); for (let i = 0; i < s.length; i += 2) { const px = x + (s[i] + s[i + 1] * (0.05 + r)) * k, py = y0 + dy - s[i + 1] * k - (x - W / 2) * 0.03; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); } x += q.w * k; } }); t.needsUpdate = true; return t;
}
/** Dantel altlık: alfa delikli */
let lace: THREE.Texture | null = null;
export function doilyTex() {
  if (lace) return lace; const N = 512, [c, g] = canvas(N); g.translate(256, 256); g.fillStyle = '#fffdf8'; const n = 24; g.beginPath(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; g.moveTo(0, 0); g.arc(Math.cos(a) * 224, Math.sin(a) * 224, 31, 0, 7); } g.fill(); g.beginPath(); g.arc(0, 0, 226, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out';
  const ring = (cnt: number, r: number, s: number, off = 0, st = 1) => { for (let i = 0; i < cnt; i++) { const a = ((i + off) / cnt) * 6.2832; g.save(); g.rotate(a); g.beginPath(); g.ellipse(0, -r, s, s * st, 0, 0, 7); g.fill(); g.restore(); } }; ring(24, 232, 10); ring(24, 208, 6, 0.5, 1.8); ring(48, 182, 5); ring(24, 160, 9, 0.5, 1.4); ring(24, 160, 4); ring(48, 138, 3.6);
  lace = texOf(c, true); return lace;
}
