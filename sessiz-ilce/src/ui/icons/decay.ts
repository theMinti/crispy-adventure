// Yıpranma, bozulma, kir ve kan: bitmiş simgenin yalnız dolu pikselleri üstüne (source-atop) leke/çatlak.
import type { ItemCat } from '../../core/types';
/** 0 yok, 1 az, 2 çok */
export interface Wear { cond: number; rot: number; dirt: number; blood: number }
const METAL = new Set<ItemCat>(['gun', 'part', 'mag', 'melee', 'tool', 'electronics', 'ammo']);
export function overlay(ctx: CanvasRenderingContext2D, id: string, cat: ItemCat | undefined, w: Wear, W: number, H: number) {
  if (!(w.cond | w.rot | w.dirt | w.blood)) return; let s = 7; for (let i = 0; i < id.length; i++) s = (s * 31 + id.charCodeAt(i)) >>> 0; const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; const u = Math.min(W, H);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-atop'; const at = () => [W / 2 + (R() - .5) * W * .72, H / 2 + (R() - .5) * H * .72];
  const blot = (n: number, r: number, c: string, a: number, drip = 0) => { ctx.fillStyle = c; ctx.globalAlpha = a; for (let i = 0; i < n; i++) { const [x, y] = at(), q = u * r * (.55 + R() * .7); ctx.beginPath(); for (let k = 0; k < 9; k++) { const t = k * .698, e = q * (.6 + R() * .55); ctx.lineTo(x + Math.cos(t) * e, y + Math.sin(t) * e); } ctx.fill(); if (drip) ctx.fillRect(x - u * .012, y, u * .028, q * (1.4 + R() * 1.6)); for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + (R() - .5) * q * 3.4, y + (R() - .5) * q * 3.4, q * .16, 0, 7); ctx.fill(); } } };
  if (w.rot) { ctx.globalAlpha = w.rot === 2 ? .42 : .2; ctx.fillStyle = '#4a4a20'; ctx.fillRect(0, 0, W, H); if (w.rot === 2) { blot(5, .1, '#2f3a24', .8); blot(4, .06, '#a9b59a', .9); } else blot(3, .06, '#43401f', .6); }
  if (w.cond) { const n = w.cond * 5; if (cat && METAL.has(cat)) blot(n, .075, '#8a4522', .62); else if (cat !== 'food' && cat !== 'drink') { // yırtık/çatlak
    ctx.globalAlpha = .9; ctx.strokeStyle = '#1d2320'; ctx.lineWidth = Math.max(.9, u * .016); for (let i = 0; i < w.cond * 2; i++) { let x = W * (.3 + R() * .4), y = H * (.25 + R() * .35); ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - .5) * u * .16; y += u * .07; ctx.lineTo(x, y); } ctx.stroke(); } } }
  if (w.dirt) blot(w.dirt * 3, .1, '#5a4630', .5); if (w.blood) blot(w.blood * 2, .1, '#5e1310', .86, 1);
  ctx.restore();
}
