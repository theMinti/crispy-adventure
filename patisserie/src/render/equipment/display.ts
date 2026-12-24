// 7 parçalı gösterge: canvas doku + ışıyan ekran. Yazı tipi yok, haneler çokgen.
import * as THREE from 'three';
const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
export class Screen {
  readonly canvas = document.createElement('canvas'); readonly g: CanvasRenderingContext2D; readonly tex: THREE.CanvasTexture; readonly mat: THREE.MeshStandardMaterial;
  constructor(readonly w: number, readonly h: number, public bg = '#07100e', intensity = 1.25) { this.canvas.width = w; this.canvas.height = h; this.g = this.canvas.getContext('2d')!; this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.mat = new THREE.MeshStandardMaterial({ color: 0x050606, roughness: 0.1, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: intensity }); }
  clear(): void { const { g, w, h } = this; g.globalAlpha = 1; g.shadowBlur = 0; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, this.bg); gr.addColorStop(1, '#020303'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  /** Sağa yaslı sayı; genişliği döner */
  num(text: string, right: number, top: number, H: number, color: string, digits = text.replace('.', '').length): void {
    const { g } = this, W = H * 0.54, T = H * 0.13, gap = H * 0.17, sk = 0.1; let x = right; const chars = text.split(''); const cells: { ch: string; dot: boolean }[] = []; for (const ch of chars) ch === '.' ? (cells[cells.length - 1].dot = true) : cells.push({ ch, dot: false }); while (cells.length < digits) cells.unshift({ ch: ' ', dot: false });
    const poly = (p: number[][], on: boolean) => { g.beginPath(); p.forEach(([a, b], i) => { const X = x - W + a + (H - b) * sk, Y = top + b; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.globalAlpha = on ? 1 : 0.07; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = on ? H * 0.12 : 0; g.fill(); };
    const e = H * 0.018, m = H / 2, t = T / 2; const hz = (y: number) => [[t + e, y], [T + e, y - t], [W - T - e, y - t], [W - t - e, y], [W - T - e, y + t], [T + e, y + t]], vt = (xx: number, a: number, b: number) => [[xx, a + e], [xx + t, a + t + e], [xx + t, b - t - e], [xx, b - e], [xx - t, b - t - e], [xx - t, a + t + e]];
    const S: Record<string, number[][]> = { a: hz(t), g: hz(m), d: hz(H - t), f: vt(t, t, m), b: vt(W - t, t, m), e: vt(t, m, H - t), c: vt(W - t, m, H - t) };
    for (let i = cells.length - 1; i >= 0; i--) { const { ch, dot } = cells[i], on = SEG[ch] ?? ''; for (const k of 'abcdefg') if (!on.includes(k)) poly(S[k], false); for (const k of on) poly(S[k], true); if (dot) { g.globalAlpha = 1; g.beginPath(); g.arc(x + gap * 0.38, top + H - t, T * 0.52, 0, 7); g.fill(); } x -= W + gap; } g.shadowBlur = 0; g.globalAlpha = 1;
  }
  label(t: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = 'left'): void { const { g } = this; g.font = `600 ${px}px system-ui, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, x, y); }
  commit(): void { this.tex.needsUpdate = true; }
}
