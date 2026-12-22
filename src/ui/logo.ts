// KÜL HATTI yazı-logosu ve grup amblemleri. Harfler elle çizilmiş çokgenler; font gelmese de logo aynı kalır.
import type { FactionId } from '../core/types';
type G = { w: number; d: string };
const L: Record<string, G> = {
  K: { w: 84, d: 'M0 0h25v100H0zM29 47L53 0h29L52 51zM29 53l23 2 32 45H55L29 62z' },
  'Ü': { w: 80, d: 'M0 0h25v68l8 8h14l8-8V0h25v79l-20 21H20L0 79zM12-26h20v17H12zM48-26h20v17H48z' },
  L: { w: 62, d: 'M0 0h25v72h-25zM0 76h62v24H0z' },
  H: { w: 80, d: 'M0 0h25v100H0zM55 0h25v100H55zM29 38h22v24H29z' },
  A: { w: 84, d: 'M0 100V25L23 0h17v24h-8l-7 8v68zM44 0h17l23 25v75H59V32l-7-8h-8zM29 57h26v22H29z' },
  T: { w: 76, d: 'M0 0h76v25H0zM25.500 29h25v71h-25z' },
  I: { w: 25, d: 'M0 0h25v100H0z' },
};
const GAP = 11;
function word(s: string, y: number): { g: string; w: number } { let x = 0, g = ''; for (const c of s) { const l = L[c]; g += `<path transform="translate(${x} ${y})" d="${l.d}"/>`; x += l.w + GAP; } return { g, w: x - GAP }; }
/** Siper izi: harita sembolündeki dişli hat. Logo içinden kesik, dışından çizgi olarak geçer. */
export function trace(x0: number, x1: number, y: number, step = 34, up = 13): string { let d = `M${x0} ${y}`, x = x0, hi = false; while (x < x1) { const n = Math.min(x + (hi ? step * .6 : step), x1); d += `H${n}`; x = n; if (x < x1) { hi = !hi; d += `V${hi ? y - up : y}`; } } return d; }
/** Harflerin içinden düz bir yarık olarak geçen hat, dışarıda dişli siper izine dönüşür. */
export function logo(cls = '', tail = 0): string {
  const a = word('KÜL', 28), b = word('HATTI', 142), W = Math.max(a.w, b.w), vw = W + tail, y = 142 + 87;
  return `<svg class="logo ${cls}" viewBox="0 0 ${vw} 244" role="img" aria-label="KÜL HATTI" fill="currentColor"><g>${a.g}</g><g clip-path="url(#kh-ust)">${b.g}</g><g clip-path="url(#kh-alt)">${b.g}</g><defs><clipPath id="kh-ust"><path d="M-5 0H${W + 5}V${y - 2.5}H-5z"/></clipPath><clipPath id="kh-alt"><path d="M-5 ${y + 2.5}H${W + 5}V260H-5z"/></clipPath></defs>${tail ? `<path class="tail" d="${trace(W + 12, vw, y)}" fill="none" stroke="currentColor" stroke-width="5" pathLength="1"/>` : ''}</svg>`;
}
export const LOGO_W = word('HATTI', 0).w;
/** Özgün, kurgusal amblemler. */
export function emblem(f: FactionId, cls = ''): string {
  const b = f === 'west'
    // Meridyen: boylam merceği ve ufuk kesiği
    ? '<path d="M32 3a29 29 0 0 1 29 26h-9A20 20 0 0 0 32 12zM3 29A29 29 0 0 1 28 3v9a20 20 0 0 0-16 17zM61 35A29 29 0 0 1 36 61v-9a20 20 0 0 0 16-17zM28 61A29 29 0 0 1 3 35h9a20 20 0 0 0 16 17z"/><path d="M32 17c5 5 7 9 7 13H25c0-4 2-8 7-13zM32 47c-5-5-7-9-7-13h14c0 4-2 8-7 13z"/>'
    : f === 'east'
      // Voskar: üç kat ağır kama, namlu ağzı
      ? '<path d="M32 2l28 17v11L32 13 4 30V19z"/><path d="M32 18l28 17v11L32 29 4 46V35z"/><path d="M32 34l28 17v11H42V52H22v10H4V51z"/>'
      // Kül Ağı: toprak çizgisi, üstünde kor, altında tünel düğümleri
      : '<path d="M32 2c8 8 10 14 6 22h-4c1-5 0-8-2-11-2 3-3 6-2 11h-4C22 16 24 10 32 2z"/><path d="M2 27h60v6H2z"/><path d="M29.500 35h5v9l13 8-2.600 4.200L32 48.500l-12.900 7.700L16.500 52l13-8zM10 35h5v12h-5zM49 35h5v8h-5z"/><circle cx="12.500" cy="54" r="6"/><circle cx="51.500" cy="54" r="6"/><circle cx="32" cy="46.500" r="5.500"/>';
  return `<svg class="emb ${cls}" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">${b}</svg>`;
}
