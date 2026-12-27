// Salonun boyalı yüzeyleri: çini zambak panosu, kumaş (damask) deseni, tavan rozeti. Tümü tuvalde çizilir (özgün desenler).
import * as THREE from 'three';
type C = CanvasRenderingContext2D;
const canvas = (w: number, h: number): [HTMLCanvasElement, C] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };
const rng = (s: number) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
function tex(c: HTMLCanvasElement, srgb: boolean, repeat: boolean): THREE.CanvasTexture { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t; }
/** taç yaprağı: tabandan uca, w yarı genişlik, bükülme k */
function petal(g: C, x: number, y: number, ang: number, len: number, w: number, k: number, fill: string, line = '#17474a', lw = 4) {
  g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, -len * .25, -w * .9 + k, -len * .7, k, -len); g.bezierCurveTo(w * .9 + k, -len * .7, w, -len * .25, 0, 0); g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = line; g.lineJoin = 'round'; g.stroke();
  g.beginPath(); g.moveTo(0, -len * .1); g.quadraticCurveTo(k * .2, -len * .5, k * .85, -len * .82); g.lineWidth = lw * .5; g.stroke(); g.restore();
}
export function lilyPanel(): THREE.Texture {
  const W = 512, H = 1024, [c, g] = canvas(W, H), r = rng(7);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#c3dccf'); bg.addColorStop(.55, '#9fc9bd'); bg.addColorStop(1, '#6fa79f'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // bordür
  g.strokeStyle = '#1d5558'; g.lineWidth = 10; g.strokeRect(22, 22, W - 44, H - 44); g.lineWidth = 3; g.strokeRect(38, 38, W - 76, H - 76);
  const half = (m: 1 | -1) => { g.save(); g.translate(W / 2, 0); g.scale(m, 1);
    const stem = (w: number, col: string, f: (g: C) => void) => { g.lineCap = 'round'; g.strokeStyle = '#17474a'; g.lineWidth = w + 7; g.beginPath(); f(g); g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); f(g); g.stroke(); };
    // uzun kamçı yapraklar
    petal(g, 20, 985, .42, 470, 34, 60, '#4d8f84'); petal(g, 34, 985, .8, 300, 30, 46, '#3b7a74'); petal(g, 12, 985, .14, 560, 26, 40, '#5fa093');
    stem(9, '#6fb09e', g => { g.moveTo(8, 985); g.bezierCurveTo(30, 760, 210, 700, 178, 520); g.bezierCurveTo(158, 420, 60, 470, 96, 560); });
    stem(8, '#6fb09e', g => { g.moveTo(6, 985); g.bezierCurveTo(-4, 700, 150, 560, 120, 330); });
    stem(5, '#6fb09e', g => { g.moveTo(178, 540); g.bezierCurveTo(226, 420, 214, 250, 150, 130); g.bezierCurveTo(120, 78, 60, 90, 74, 138); });
    // yan çiçek
    for (const [a, l, k] of [[-1.0, 88, -22], [.95, 88, 22], [-.5, 112, -12], [.5, 112, 12]] as const) petal(g, 120, 330, a + .25, l, 24, k, '#efe6d2'); petal(g, 120, 330, .25, 124, 26, 0, '#e2a08c');
    for (const [a, l] of [[-.7, 54], [.7, 54], [0, 66]] as const) petal(g, 98, 560, a + 2.7, l, 15, 0, '#8c5a78', '#17474a', 3);
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(196 + Math.sin(i) * 10, 330 - i * 46, 7 - i, 0, 7); g.fillStyle = '#d9a24a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#17474a'; g.stroke(); }
    g.restore(); };
  half(1); half(-1);
  // orta çiçek
  g.strokeStyle = '#17474a'; g.lineWidth = 17; g.beginPath(); g.moveTo(W / 2, 985); g.lineTo(W / 2, 250); g.stroke(); g.strokeStyle = '#6fb09e'; g.lineWidth = 10; g.stroke();
  for (const [a, l, w, k, f] of [[-1.25, 120, 28, -34, '#e9dcc4'], [1.25, 120, 28, 34, '#e9dcc4'], [-.72, 160, 34, -24, '#f4ecdb'], [.72, 160, 34, 24, '#f4ecdb'], [-.3, 176, 32, -8, '#e8b3a0'], [.3, 176, 32, 8, '#e8b3a0'], [0, 190, 34, 0, '#d98a78']] as const) petal(g, W / 2, 270, a, l, w, k, f, '#17474a', 5);
  // çini derzleri + karo ton farkı + sır çatlağı
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { g.fillStyle = r() < .5 ? `rgba(8,40,44,${r() * .16})` : `rgba(255,250,230,${r() * .12})`; g.fillRect(x * 128, y * 128, 128, 128); }
  g.strokeStyle = 'rgba(14,42,44,.55)'; g.lineWidth = 3; g.beginPath(); for (let x = 1; x < 4; x++) { g.moveTo(x * 128, 0); g.lineTo(x * 128, H); } for (let y = 1; y < 8; y++) { g.moveTo(0, y * 128); g.lineTo(W, y * 128); } g.stroke();
  g.strokeStyle = 'rgba(30,60,60,.13)'; g.lineWidth = 1; for (let i = 0; i < 220; i++) { let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x += (r() - .5) * 46, y += (r() - .5) * 46); g.stroke(); }
  return tex(c, true, false);
}
/** R: motif, 512 px = bir tekrar */
export function damask(): THREE.Texture {
  const S = 512, [c, g] = canvas(S, S); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const motif = (ox: number, oy: number) => { g.save(); g.translate(ox, oy);
    g.strokeStyle = '#8c8c8c'; g.lineWidth = 9; for (const m of [1, -1]) { g.beginPath(); g.moveTo(0, 250); g.bezierCurveTo(m * 30, 170, m * 128, 130, m * 122, 0); g.bezierCurveTo(m * 128, -130, m * 30, -170, 0, -250); g.stroke(); }
    for (const [a, l, w, k, v] of [[-1.3, 84, 20, -26, 120], [1.3, 84, 20, 26, 120], [-.75, 104, 24, -16, 170], [.75, 104, 24, 16, 170], [0, 128, 27, 0, 235]] as const) petal(g, 0, 36, a, l, w, k, `rgb(${v},${v},${v})`, '#000', 5);
    for (const m of [1, -1]) petal(g, 0, 40, Math.PI - m * .5, 96, 16, m * 26, '#9c9c9c', '#000', 5); g.beginPath(); g.arc(0, 40, 13, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); };
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) motif(x, y);
  return tex(c, false, true);
}
/** Tavan rozeti: tavus gözü taç yaprakları, dişli kuşak, yıldızlar */
export function rosette(): THREE.Texture {
  const S = 1024, R = S / 2, [c, g] = canvas(S, S), r = rng(3); g.fillStyle = '#0f3b40'; g.fillRect(0, 0, S, S); g.translate(R, R);
  const ring = (rad: number, w: number, col: string) => { g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  g.beginPath(); g.arc(0, 0, 500, 0, 7); g.fillStyle = '#123f45'; g.fill();
  for (let i = 0; i < 260; i++) { const a = r() * 6.283, q = 330 + r() * 130; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, 1 + r() * 2.4, 0, 7); g.fillStyle = '#e3c08a'; g.fill(); }
  const N = 16; for (let L = 0; L < 2; L++) for (let i = 0; i < N; i++) { const a = (i + L * .5) / N * Math.PI * 2, len = L ? 330 : 430; g.save(); g.rotate(a); petal(g, 0, -100, 0, len - 100, L ? 62 : 66, 0, L ? '#2b6d70' : '#1d5558', '#c9963e', 6);
      const y = -len + (L ? 74 : 84); g.beginPath(); g.ellipse(0, y, 26, 36, 0, 0, 7); g.fillStyle = L ? '#efe2c6' : '#9fc9bd'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#c9963e'; g.stroke(); g.beginPath(); g.ellipse(0, y + 7, 14, 20, 0, 0, 7); g.fillStyle = L ? '#b5654f' : '#4a2036'; g.fill(); g.restore(); }
  ring(482, 26, '#7d5722'); ring(482, 16, '#c9963e'); for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * Math.PI * 2); g.fillStyle = '#c9963e'; g.fillRect(-9, -474, 18, 20); g.restore(); }
  g.beginPath(); g.arc(0, 0, 128, 0, 7); g.fillStyle = '#c9963e'; g.fill(); g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fillStyle = '#123f45'; g.fill(); for (let i = 0; i < 12; i++) { g.save(); g.rotate(i / 12 * Math.PI * 2); petal(g, 0, -28, 0, 78, 17, 0, '#efe2c6', '#c9963e', 4); g.restore(); }
  return tex(c, true, false);
}
