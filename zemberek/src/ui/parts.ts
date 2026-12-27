// Oyuncakçının parçaları: dişli, zemberek (ana yay), delikli kartondaki ezgiler. Hepsi özgün çizim.
import type { PieceId } from '../core/types';
import { h, svg } from './dom';

/** Ortası delik dişli; evenodd ile doldurulur. */
export function gearPath(teeth: number, r: number, depth: number, hole: number, cx = 0, cy = 0): string {
  const p: string[] = []; const f = (a: number, q: number) => `${(cx + Math.cos(a) * q).toFixed(2)},${(cy + Math.sin(a) * q).toFixed(2)}`;
  for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2 - Math.PI / 2, s = Math.PI * 2 / teeth; p.push(f(a - s * .3, r - depth), f(a - s * .17, r), f(a + s * .17, r), f(a + s * .3, r - depth)); }
  return `M${p.join('L')}Z` + (hole ? `M${cx + hole},${cy}a${hole},${hole} 0 1 0 ${-2 * hole},0a${hole},${hole} 0 1 0 ${2 * hole},0Z` : '');
}
const STAR = gearPath(10, 11, 2.6, 3.6);
export function gears(n: number, total = 5, cls = 'disliler'): HTMLElement {
  const s = h('span', cls, { role: 'img', 'aria-label': `${total} dişliden ${n}` });
  for (let i = 0; i < total; i++) s.append(svg('-12 -12 24 24', `<path fill-rule="evenodd" d="${STAR}"/>`, i < n ? 'disli dolu' : 'disli'));
  return s;
}
/**
 * Zemberek kovanı. w=1: yay göbeğe sıkı sarılı; w=0: gevşemiş, kovanın duvarına yaslanmış (gerçek saat zembereği gibi).
 */
export function springPath(w: number, r0: number, r1: number, turns0 = 4, turns1 = 6.5): string {
  const p = Math.exp((w - .42) * 2.5), T = turns0 + (turns1 - turns0) * w, N = 210; let d = '';
  for (let i = 0; i <= N; i++) { const u = i / N, a = -u * T * Math.PI * 2 - Math.PI * .5, r = r0 + (r1 - r0) * Math.pow(u, p); d += (i ? 'L' : 'M') + (Math.cos(a + T * Math.PI * 2) * r).toFixed(1) + ',' + (Math.sin(a + T * Math.PI * 2) * r).toFixed(1); }
  return d;
}
export const SPRING_STEPS = 72;
const cache: string[] = [];
export const springStep = (i: number) => cache[i] ??= springPath(i / SPRING_STEPS, 9, 41);

/** Eserlerin açılış ezgileri: [başlangıç, uzunluk, basamak] (sekizlik; kartondaki delikler, yaklaşık). */
export const MOTIF: Record<PieceId, [number, number, number][]> = {
  mozart: [[0, 2, 4], [3, 1, 1], [4, 2, 4], [7, 1, 1], [8, 1, 4], [9, 1, 1], [10, 1, 4], [11, 1, 6], [12, 3, 8]],
  carmen: [[0, 2, 5], [2, 1.5, 6], [3.5, .8, 5], [4.4, 2, 3], [6.4, 2, 3], [8.4, 1.5, 3], [9.9, .8, 2], [10.8, 1.5, 3], [12.3, .8, 4], [13.2, 3, 3]],
  nese: [[0, 1, 3], [1, 1, 3], [2, 1, 4], [3, 1, 5], [4, 1, 5], [5, 1, 4], [6, 1, 3], [7, 1, 2], [8, 1, 1], [9, 1, 1], [10, 1, 2], [11, 1, 3], [12, 1.5, 3], [13.5, .6, 2], [14.2, 2, 2]],
  grieg: [[0, 1, 0], [1, 1, 1], [2, 1, 2], [3, 1, 3], [4, 1, 4], [5, 1, 2], [6, 2, 4], [8, 1, 3.6], [9, 1, 1], [10, 2, 3.6], [12, 1, 3], [13, 1, 0.6], [14, 2, 3]],
  yedi: [[0, 2, 3], [2, 1, 3], [3, 1, 3], [4, 2, 3], [6, 2, 3], [8, 2, 3], [10, 1, 3], [11, 1, 3], [12, 2, 3], [14, 2, 3]],
  dvorak: [[0, 2, 1], [2, 2, 2], [4, 3, 3], [7, 1, 2], [8, 2, 1], [10, 2, 1], [12, 1, 0], [13, 3, 1]],
  bes: [[0, 1, 5], [1, 1, 5], [2, 1, 5], [3, 5, 3], [8.5, 1, 4], [9.5, 1, 4], [10.5, 1, 4], [11.5, 4.5, 2]],
};
/** Ezgiyi CSS maskesi olarak verir: karton bu yarıklardan gerçekten delinir, arkadaki salon görünür. */
export function slots(m: [number, number, number][], w = 160, hgt = 40, th = 3.4): string {
  const lo = Math.min(...m.map(n => n[2])), hi = Math.max(...m.map(n => n[2])), end = Math.max(...m.map(n => n[0] + n[1])), k = w / end, rows = Math.max(4, hi - lo), mid = (hi + lo) / 2;
  const r = m.map(([s, l, y]) => `<rect x="${(s * k + 1).toFixed(1)}" y="${(hgt / 2 - (y - mid) / rows * (hgt - th - 2) - th / 2).toFixed(1)}" width="${Math.max(3.4, l * k - 3).toFixed(1)}" height="${th}" rx="${th / 2}"/>`).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none">${r}</svg>`)}")`;
}
/** Kurma anahtarı (kelebek) */
export const KEY = '<path fill-rule="evenodd" d="M-3,-3 C-10,-15 -25,-14 -25,0 C-25,14 -10,15 -3,3 L3,3 C10,15 25,14 25,0 C25,-14 10,-15 3,-3Z M-19,0a5,5.5 0 1 0 10,0a5,5.5 0 1 0 -10,0Z M9,0a5,5.5 0 1 0 10,0a5,5.5 0 1 0 -10,0Z"/>';
/** Dolan delikli bant: açılış, yükleme ve ilerleme için ortak. */
export class Tape { el: HTMLElement; private fill: HTMLElement; private p = -1;
  constructor(label: string, id: PieceId = 'nese') { this.fill = h('i', ''); this.el = h('div', 'bant', { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, '--ezgi': slots(MOTIF[id], 320, 26, 4) }, this.fill, h('b', '')); }
  set(p: number) { const v = Math.round(Math.min(1, Math.max(0, p)) * 200) / 200; if (v === this.p) return; this.p = v; this.fill.style.transform = `scaleX(${v})`; this.el.setAttribute('aria-valuenow', String(Math.round(v * 100))); }
}
