// İşaret yazıları ve simgeleri: tek 1024×512 doku. R = dolgu, G = yumuşak koyu kontur. Özgün çizim.
import * as THREE from 'three';
/** yazı hücreleri 256×128 (üst iki sıra) */
export const WORDS = ['Parlak', 'İyi', 'Erken', 'Geç', 'Kaçtı', 'Zayıf', '', ''] as const;
/** simge hücreleri 128×128 (alt iki sıra): 0-3 tuş, 4-7 bölge simgesi, 8-11 vuruş sayısı, 12 yumruk, 13 fare (sol tuş dolu) */
const KEYS = ['A', 'S', 'D', 'F'], NUM = ['1', '2', '3', '4'];
const FONT = '"Alegreya Sans", "Gill Sans", "Trebuchet MS", sans-serif';

export function makeAtlas(aniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = aniso; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const draw = () => { paint(g); tex.needsUpdate = true; }; draw();
  // yazı tipi sonradan gelirse yeniden çiz; init'i bekletme
  document.fonts?.load(`700 72px "Alegreya Sans"`, 'Parlak İyi Geç Kaçtı').then(f => { if (f.length) draw(); }, () => { });
  return tex;
}
function paint(g: CanvasRenderingContext2D) {
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.globalCompositeOperation = 'lighter'; g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const cell = (x: number, y: number, w: number, h: number, f: (mode: 'fill' | 'halo') => void) => {
    g.save(); g.beginPath(); g.rect(x + 2, y + 2, w - 4, h - 4); g.clip(); g.translate(x + w / 2, y + h / 2);
    g.globalCompositeOperation = 'lighten'; g.strokeStyle = g.fillStyle = '#0f0'; g.shadowColor = '#0f0'; g.shadowBlur = 10; f('halo'); g.shadowBlur = 0; g.shadowColor = 'transparent';
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = g.fillStyle = '#f00'; f('fill'); g.restore();
  };
  const text = (s: string, px: number, dy: number) => (m: 'fill' | 'halo') => { g.font = `700 ${px}px ${FONT}`; if (m === 'halo') { g.lineWidth = px * .16; g.strokeText(s, 0, dy); } g.fillText(s, 0, dy); };
  WORDS.forEach((w, i) => { if (w) cell((i % 4) * 256, (i >> 2) * 128, 256, 128, text(w, 76, 24)); });
  KEYS.forEach((k, i) => cell(i * 128, 256, 128, 128, text(k, 104, 35)));
  ICONS.forEach((f, i) => cell((4 + i) * 128, 256, 128, 128, m => f(g, m === 'halo' ? 12 : 0)));
  NUM.forEach((k, i) => cell(i * 128, 384, 128, 128, text(k, 96, 32)));
  cell(512, 384, 128, 128, m => fist(g, m === 'halo' ? 12 : 0)); cell(640, 384, 128, 128, m => mouse(g, m === 'halo' ? 12 : 0));
}
type Icon = (g: CanvasRenderingContext2D, grow: number) => void;
const line = (g: CanvasRenderingContext2D, w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
const violin: Icon = (g, k) => {
  g.save(); g.rotate(.6); g.lineWidth = 4 + k; g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(24, -8, 24, 10, 13, 16); g.bezierCurveTo(32, 22, 28, 48, 0, 48); g.bezierCurveTo(-28, 48, -32, 22, -13, 16); g.bezierCurveTo(-24, 10, -24, -8, 0, -6); g.fill(); g.stroke();
  line(g, 7 + k, 0, -4, 0, -44); line(g, 5 + k, -8, -38, 8, -38); g.restore(); line(g, 5 + k, -46, -34, 34, 42);
};
const clarinet: Icon = (g, k) => { g.save(); g.rotate(.72); line(g, 11 + k, 0, -46, 0, 30); g.lineWidth = 4 + k; g.beginPath(); g.moveTo(-6, 26); g.lineTo(-16, 48); g.lineTo(16, 48); g.lineTo(6, 26); g.closePath(); g.fill(); g.stroke(); for (let i = 0; i < 4; i++) line(g, 6 + k, 6, -26 + i * 14, 15, -26 + i * 14); g.restore(); };
const trumpet: Icon = (g, k) => { line(g, 8 + k, -48, -6, 22, -6); g.lineWidth = 4 + k; g.beginPath(); g.moveTo(14, -10); g.quadraticCurveTo(38, -12, 48, -32); g.lineTo(48, 20); g.quadraticCurveTo(38, 0, 14, -2); g.closePath(); g.fill(); g.stroke(); g.lineWidth = 7 + k; g.beginPath(); g.moveTo(-26, -6); g.bezierCurveTo(-44, 26, -20, 24, -6, 24); g.bezierCurveTo(18, 24, 24, 10, 14, -4); g.stroke(); for (let i = 0; i < 3; i++) line(g, 7 + k, -18 + i * 12, -26, -18 + i * 12, 18); };
const bassClef: Icon = (g, k) => { g.lineWidth = 9 + k; g.beginPath(); g.arc(-18, -8, 5, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-28, -10); g.bezierCurveTo(-28, -46, 20, -46, 20, -12); g.bezierCurveTo(20, 16, 0, 34, -28, 46); g.stroke(); for (const y of [-22, 4]) { g.lineWidth = 2 + k; g.beginPath(); g.arc(38, y, 5.5, 0, 7); g.fill(); g.stroke(); } };
const ICONS: Icon[] = [violin, clarinet, trumpet, bassClef];
const fist: Icon = (g, k) => { for (let i = 0; i < 4; i++) line(g, 15 + k, -26 + i * 17, -22, -26 + i * 17, 2); line(g, 26 + k, -20, 16, 18, 16); line(g, 13 + k, -30, 4, 2, 12); };
const mouse: Icon = (g, k) => { g.lineWidth = 8 + k; g.beginPath(); g.moveTo(-28, -12); g.arc(0, -12, 28, Math.PI, 0); g.lineTo(28, 18); g.arc(0, 18, 28, 0, Math.PI); g.closePath(); g.stroke(); line(g, 6 + k, -28, -4, 28, -4); g.beginPath(); g.moveTo(-3, -6); g.lineTo(-26, -6); g.lineTo(-26, -14); g.arc(0, -12, 26, Math.PI, Math.PI * 1.46); g.closePath(); g.fill(); };
