// Dokuma atlası (1024×1024, 2×4 göz, her göz 512×256): düğüm düğüm çizilen özgün kilimler, yorgan, muşamba, dantel, kara tahta.
// Desenlerin tamamı bu proje için yazıldı. Bir düğüm = 4 piksel → 128×64 düğümlük tezgâh.
import * as THREE from 'three';
import { Rng } from '../../core/rng';
export const CELL = { kilimRed: 0, kilimEarth: 1, kilimBlue: 2, carpet: 3, quilt: 4, oilcloth: 5, lace: 6, board: 7 } as const;
const NX = 128, NY = 64, PX = 4;
/** Basamaklı baklava uzaklığı: dx, dy düğüm; adım st */
const dia = (dx: number, dy: number, st: number) => Math.floor(Math.abs(dx) / st) + Math.floor(Math.abs(dy) / st);

function kilim(style: number, x: number, y: number): number { // → palet indeksi
  const ex = Math.min(x, NX - 1 - x), ey = Math.min(y, NY - 1 - y), e = Math.min(ex, ey), al = ex < ey ? y : x; // kenardan uzaklık, kenar boyunca konum
  if (e < 1) return 1; if (e < 3) return 4;
  if (e < 9) { const t = al % 12, h = e - 3; if (style === 0) return Math.abs(t - 6) <= h ? 2 : 1; if (style === 1) return (Math.floor(t / 3) + (h >> 1)) % 4 < 2 ? 3 : 0; return Math.abs((t + 12 - h) % 12 - 6) < 2 ? 5 : 1; } // su yolu / üçgen kenar suyu
  if (e < 10) return 4;
  const cx = x - NX / 2 + .5, cy = y - NY / 2 + .5;
  if (style === 0) { const p = 36, u = ((cx + p / 2 + p * 4) % p) - p / 2, c = Math.round(cx / p), k = dia(u, cy, 2); // üç göbek, çengelli
    if (Math.abs(cx) < p * 1.5) { if (k < 2) return 4; if (k < 4) return c ? 5 : 3; if (k < 5) return 1; if (k < 8) return c ? 3 : 5; if (k < 9) return 4; if (k === 10 && (Math.abs(cy) % 6 < 3)) return 1; if (k === 11 && (Math.abs(cy) % 6 < 2)) return 1; }
    return ((x + y * 3) % 23 === 0) ? 2 : 0; }
  if (style === 1) { const b = Math.floor((x - 10) / 12), t = (x - 10) % 12; if (t < 1) return 1; const pal = [0, 5, 3, 0, 2][b % 5]; if (b % 2) { return dia(t - 6, ((y + 200) % 12) - 6, 1) < 5 ? (dia(t - 6, ((y + 200) % 12) - 6, 1) < 2 ? pal : 4) : pal; } return (t + (y % 8 < 4 ? y % 8 : 8 - y % 8)) % 6 < 2 ? 1 : pal; } // şeritli (çul) kilim
  const z = Math.abs(((x + 400) % 24) - 12), w = Math.floor((Math.abs(cy) + z) / 4) % 6; return [0, 3, 0, 4, 5, 1][w]; // iç içe zikzak
}
const PAL: string[][] = [['#6e2a22', '#2a211d', '#a98a52', '#2f4149', '#b9a886', '#8a5a30'], ['#6b5236', '#2c241d', '#a38a5c', '#7a3a28', '#b3a283', '#4c5236'], ['#2e4350', '#1f2428', '#9c8a62', '#6e2f28', '#b0a78f', '#54707a']];

export function makeAtlas(): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d')!, r = new Rng(4711); g.clearRect(0, 0, 1024, 1024); const W = 512, H = 256;
  const at = (i: number, fn: () => void) => { g.save(); g.translate((i % 2) * W, (i >> 1) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); fn(); g.restore(); };
  /** düğüm başına renk sapması (abraj): sıra boyunca ton kayar */
  const knots = (f: (x: number, y: number) => string | null, worn = .35) => { const ab = Array.from({ length: NX }, () => r.r(-.09, .09)); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const c = f(x, y); if (!c) continue; g.fillStyle = c; g.fillRect(x * PX, y * PX, PX, PX); const v = ab[x >> 2] + r.r(-.1, .1) + (r.ok(.03) ? worn : 0); g.fillStyle = v > 0 ? `rgba(190,170,140,${v})` : `rgba(10,8,6,${-v * 1.4})`; g.fillRect(x * PX, y * PX, PX, PX); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x * PX, y * PX, PX, 1); } };
  for (const s of [0, 1, 2]) at(s, () => knots((x, y) => PAL[s][kilim(s, x, y)]));
  at(3, () => { const P = ['#5a2420', '#1e2a33', '#a58a5a', '#7d4a34', '#c0b08c']; knots((x, y) => { const e = Math.min(x, 127 - x, y, 63 - y); if (e < 2) return P[1]; if (e < 3) return P[2]; if (e < 10) { const a = Math.min(x, 127 - x) < Math.min(y, 63 - y) ? y : x, q = Math.hypot((a % 8) - 3.5, e - 6); return q < 1.6 ? P[4] : q < 3 ? P[0] : P[1]; } if (e < 11) return P[2]; // göbekli taban halısı
    const cx = x - 63.5, cy = y - 31.5, a = Math.atan2(cy, cx * .62), R = Math.hypot(cx * .62, cy), m = 13 + 2.2 * Math.cos(a * 8); if (R < 3.5) return P[4]; if (R < 6 + Math.cos(a * 6)) return P[3]; if (R < m - 1.5) return P[1]; if (R < m) return P[2]; const k = Math.hypot((x % 10) - 4.5, ((y + (x / 10 | 0) * 5) % 10) - 4.5); return k < 1 ? P[2] : k < 2.1 ? P[3] : P[0]; }); });
  at(4, () => { const C = ['#7c8a86', '#93705c', '#a89a7c', '#5f6b62', '#8a5a52', '#6a7282']; for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { g.fillStyle = C[(i * 5 + j * 3 + (i * j) % 4) % 6]; g.fillRect(i * 64, j * 64, 64, 64); const k = (i + j * 2) % 4; g.fillStyle = 'rgba(225,210,180,.42)'; for (let n = 0; n < 16; n++) { const x = i * 64 + (n % 4) * 16 + 8, y = j * 64 + (n >> 2) * 16 + 8; if (k === 0) { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); } else if (k === 1) g.fillRect(x - 8, y, 16, 3); else if (k === 2 && (n + (n >> 2)) % 2) g.fillRect(x - 8, y - 8, 16, 16); } g.strokeStyle = 'rgba(20,16,14,.55)'; g.lineWidth = 2.5; g.strokeRect(i * 64, j * 64, 64, 64); } }); // kırkyama yorgan
  at(5, () => { g.fillStyle = '#b3a98f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 32; i++) { g.fillStyle = 'rgba(120,48,38,.42)'; if (i % 2) g.fillRect(i * 16, 0, 16, H); if (i % 2 && i < 16) g.fillRect(0, i * 16, W, 16); } g.strokeStyle = '#6a2f26'; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16); }); // pötikare muşamba
  at(6, () => { g.strokeStyle = '#d8d2c0'; g.fillStyle = '#d8d2c0'; g.lineWidth = 5; for (let x = -H; x < W + H; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); } for (const [x, y] of [[128, 128], [256, 128], [384, 128]]) { for (let a = 0; a < 8; a++) { g.beginPath(); g.ellipse(x + Math.cos(a * .785) * 30, y + Math.sin(a * .785) * 30, 20, 10, a * .785, 0, 7); g.fill(); } g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); } g.clearRect(0, 0, W, 6); g.clearRect(0, H - 6, W, 6); for (let x = 0; x <= W; x += 32) for (const y of [16, H - 16]) { g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); } for (let y = 0; y <= H; y += 32) for (const x of [16, W - 16]) { g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); } }); // dantel (alfa)
  at(7, () => { g.fillStyle = '#26332c'; g.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(190,200,190,${r.r(.02, .07)})`; g.lineWidth = r.r(14, 40); g.beginPath(); const x = r.r(0, W), y = r.r(0, H); g.moveTo(x, y); g.quadraticCurveTo(x + r.r(-90, 90), y + r.r(-60, 60), x + r.r(-160, 160), y + r.r(-40, 40)); g.stroke(); }
    g.fillStyle = 'rgba(222,224,212,.82)'; g.font = 'italic 27px "Comic Sans MS", "Segoe Print", cursive, serif'; g.fillText('14 Ekim — Fen Bilgisi', 26, 44); g.font = 'italic 21px "Segoe Print", cursive, serif'; g.fillText('1. Ses nasıl yayılır?', 34, 92); g.fillText('2. Cam sesi 40 adımdan duyulur', 34, 124); g.fillStyle = 'rgba(214,150,130,.9)'; g.font = 'italic bold 40px "Segoe Print", cursive, serif'; g.fillText('SESSİZ OLUN', 40, 206);
    g.strokeStyle = 'rgba(222,224,212,.6)'; g.lineWidth = 2.5; for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(388, 122, i * 13, -.8, .8); g.stroke(); } g.strokeRect(356, 104, 22, 36); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
