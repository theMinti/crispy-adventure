// Tabela atlası: tek 1024×2048 canvas, 2×32 yuva. Yazılar bina adından gelir; marka ya da arma yok.
import * as THREE from 'three';
import type { BldType } from '../../core/types';
import { hash } from '../../core/math';

const W = 1024, H = 2048, CW = 512, CH = 64;
const STYLES: [string, string, string][] = [ // [zemin, yazı, şerit]
  ['#8e2f27', '#e9dfc8', '#e0b04a'], ['#d8cfb8', '#7c2a24', '#7c2a24'], ['#2f4a3c', '#e4dcc4', '#c9a24a'], ['#c49a35', '#2a2620', '#2a2620'], ['#2f4560', '#e2ddd0', '#c8c2b0'], ['#e0d9c6', '#26405a', '#a83a2c'], ['#3a3632', '#d9b25a', '#8a6a34'], ['#6a4630', '#eadfc6', '#c79a5a']];
const FIX: Partial<Record<BldType, number>> = { pharmacy: 5, gendarmerie: 4, school: 1, firestation: 0, townhall: 7, clinic: 5, hardware: 3, gunshop: 6 };
class Signs {
  private cv?: HTMLCanvasElement; private g?: CanvasRenderingContext2D; private slots = new Map<string, number>(); private list: [string, number, number][] = []; tex: THREE.CanvasTexture | null = null;
  texture(): THREE.Texture { if (!this.tex) { this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H; this.g = this.cv.getContext('2d')!; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; document.fonts?.ready.then(() => { this.list.forEach((l, i) => this.draw(i, ...l)); if (this.tex) this.tex.needsUpdate = true; }); } return this.tex; }
  slot(text: string, style: number, type: BldType): { uv: [number, number, number, number]; aspect: number; back: number } {
    this.texture(); const st = FIX[type] ?? Math.floor(hash(style, 61) * STYLES.length), key = text + '|' + st; let i = this.slots.get(key); if (i === undefined) { i = this.list.length % 64; this.slots.set(key, i); this.list[i] = [text, st, style]; this.draw(i, text, st, style); this.tex!.needsUpdate = true; }
    const x = (i % 2) * CW, y = (i >> 1) * CH; return { uv: [(x + 2) / W, 1 - (y + CH - 2) / H, (x + CW - 2) / W, 1 - (y + 2) / H], aspect: CW / CH, back: parseInt(STYLES[st][0].slice(1), 16) };
  }
  private draw(i: number, text: string, st: number, seed: number): void {
    const g = this.g!, x = (i % 2) * CW, y = (i >> 1) * CH, [bg, fg, ln] = STYLES[st], h = (k: number) => hash(seed, k, 91); g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.fillStyle = bg; g.fillRect(x, y, CW, CH);
    const v = Math.floor(h(1) * 3); g.fillStyle = ln; if (v === 0) { g.fillRect(x, y + 4, CW, 3); g.fillRect(x, y + CH - 7, CW, 3); } else if (v === 1) { g.fillRect(x, y, 14, CH); g.fillRect(x + CW - 14, y, 14, CH); } else { g.globalAlpha = .55; g.beginPath(); g.moveTo(x, y + CH); g.lineTo(x + 70, y); g.lineTo(x + 100, y); g.lineTo(x + 30, y + CH); g.fill(); g.globalAlpha = 1; }
    const serif = h(2) < .25; let px = 44; const f = () => `${serif ? 'italic 700' : '900'} ${px}px ${serif ? 'Georgia, "Times New Roman", serif' : '"Archivo Black", "Arial Black", Arial, sans-serif'}`; g.font = f(); while (g.measureText(text).width > CW - 60 && px > 14) { px -= 2; g.font = f(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(text, x + CW / 2 + 2, y + CH / 2 + 4); g.fillStyle = fg; g.fillText(text, x + CW / 2, y + CH / 2 + 2);
    // solma, pas akıntısı, dökülme
    for (let k = 0; k < 26; k++) { const q = x + h(10 + k) * CW, l = 10 + h(40 + k) * 50; g.fillStyle = `rgba(60,42,28,${.05 + h(70 + k) * .13})`; g.fillRect(q, y, 1 + h(90 + k) * 3, l); } g.fillStyle = `rgba(120,115,100,${.1 + h(3) * .2})`; g.fillRect(x, y, CW, CH); for (let k = 0; k < 12; k++) { g.fillStyle = bg; g.globalAlpha = .6; g.fillRect(x + h(120 + k) * CW, y + h(140 + k) * CH, 3 + h(160 + k) * 16, 1 + h(180 + k) * 3); } g.restore();
  }
}
export const SIGNS = new Signs();
