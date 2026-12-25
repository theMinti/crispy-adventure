// Eşya simgeleri: iconUrl (veri URL'si, önbellekli) ve drawIcon (canvas'a). Tüm çizimler bu proje için yazıldı.
import type { ItemInst } from '../../core/types'; import { ITEMS } from '../../data/items'; import { PARTS, PLATFORMS, stdGun } from '../../data/weapons';
import { Pen, State, fit, hex, paint } from './pen'; import { FOOD, DRINK, SEED } from './food'; import { MED } from './medical'; import { TOOL, MELEE, NOT_LONG } from './tools'; import { MAT, THROW, AMMO } from './material'; import { WEAR, BAG } from './wear'; import { BOOKS, JUNK, skillBook } from './book'; import { drawGun, drawPart } from './guns'; import { drawMelee, drawMeleePart } from './melee'; import { overlay, Wear } from './decay';
export { CAT_ICONS, CAT_VIEWBOX, catSvg } from './cats';
export interface IconOpts { /** 2:1 yatay (HUD'daki silah); px = genişlik, yükseklik px/2 */ wide?: boolean }
const PLAIN = { ...MELEE, ...FOOD, ...DRINK, ...SEED, ...MED, ...TOOL, ...MAT, ...THROW, ...AMMO, ...BOOKS, ...JUNK };
const LONG = new Set([...Object.keys(MELEE).filter(k => !NOT_LONG.has(k)), 'handle_short', 'handle_long']);
const CLOTH = { ...WEAR, ...BAG };
/** Çizimi olmayan eşya: soru işaretli koli etiketi (denetim bunu sayar) */
const fallback = (p: Pen) => { p.f('R10 18 80 64 2', '#b3976a'); p.l('M10 34H90', 1); p.l('M40 48Q40 40 50 40Q60 40 60 48Q60 54 50 58V62M50 70h.1', 4); };
/** Kaydı doldurur; false: çizim yok */
function record(p: Pen, id: string, it?: ItemInst): boolean {
  if (it?.gun || PLATFORMS[id.replace('gun_', '')]) { const g = it?.gun ?? (PLATFORMS[id.slice(4)] ? stdGun(id.slice(4)) : null); return !!g && (PLATFORMS[g.plat]?.kind === 'melee' ? drawMelee(p, g) : drawGun(p, g)); }
  if (PARTS[id]) return drawMeleePart(p, id) || drawPart(p, id, p.st.fill);
  const b = /^book_([a-z]+)(\d)$/.exec(id); if (b) { skillBook(p, b[1], +b[2]); return true; }
  const w = CLOTH[id]; if (w) { w(p, hex(ITEMS[id]?.wear?.color ?? 0x8a8778)); return true; } const d = PLAIN[id]; if (!d) return false; d(p); return true;
}
/** Kare simgede çevirme açısı: uzun eşya çapraz (uç sağ üstte) */
function angle(id: string, p: Pen, wide: boolean): number {
  if (wide) return 0; if (LONG.has(id)) return -42; if (!id.startsWith('gun_') && !PARTS[id]) return 0;
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const o of p.ops) if (o.g && o.out) { const m = o.m, q = o.g.pts; for (let i = 0; i < q.length; i += 2) { const x = m[0] * q[i] + m[2] * q[i + 1] + m[4], y = m[1] * q[i] + m[3] * q[i + 1] + m[5]; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } }
  const r = (c - a) / Math.max(1, d - b); return r > 1.75 ? -40 : r > 1.62 && id.startsWith('gun_') ? -14 : 0;
}
interface Look { key: string; st: State; w: Wear }
function look(it: ItemInst | string): Look {
  const id = typeof it === 'string' ? it : it.id, d = ITEMS[id]; if (typeof it === 'string' || !d) return { key: id, st: { fill: 1, cond: 1, full: true }, w: { cond: 0, rot: 0, dirt: 0, blood: 0 } };
  let k = id, cond = it.cond ?? 1, fill = 1; if (it.gun) { const v = Object.keys(it.gun.parts).sort(); k += '|' + it.gun.plat; let s = 0; for (const q of v) { k += ',' + q + ':' + it.gun.parts[q].id; s += it.gun.parts[q].cond; } if (v.length) cond = s / v.length; }
  if (d.mag) fill = it.fill ? 1 : 0; else if (it.fill !== undefined) fill = it.fill <= .02 ? 0 : Math.ceil(it.fill * 5) / 5;
  const b = (v: number | undefined) => !v || v < .15 ? 0 : v < .55 ? 1 : 2, days = d.food?.days ?? 0, r = days && it.age ? it.age / days : 0; const w: Wear = { cond: cond < .22 ? 2 : cond < .5 ? 1 : 0, rot: r >= 1 ? 2 : r > .6 ? 1 : 0, dirt: b(it.dirty), blood: b(it.blood) };
  return { key: `${k}|${fill}|${w.cond}${w.rot}${w.dirt}${w.blood}`, st: { fill, cond, full: fill > 0 }, w };
}
let scr: HTMLCanvasElement | null = null, sctx: CanvasRenderingContext2D;
/** Ortak çalışma tuvaline çizer (yazılımsal 2B: hızlı kodlama için GPU'dan geri okuma yok) */
function raster(it: ItemInst | string, L: Look, W: number, H: number, wide: boolean): HTMLCanvasElement {
  if (!scr) { scr = document.createElement('canvas'); sctx = scr.getContext('2d', { willReadFrequently: true })!; } if (scr.width !== W || scr.height !== H) { scr.width = W; scr.height = H; } else { sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, W, H); }
  const id = typeof it === 'string' ? it : it.id, p = new Pen(); p.st = L.st; if (!record(p, id, typeof it === 'string' ? undefined : it)) { p.ops = []; fallback(p); }
  const px = wide ? H * 1.25 : W; paint(sctx, p, fit(p, W, H, Math.max(2, px * .045 + .6), angle(id, p, wide)), px); overlay(sctx, id, ITEMS[id]?.cat, L.w, W, H); return scr;
}
const urls = new Map<string, string>(), pics = new Map<string, HTMLCanvasElement>(); const LIM = 4000, LIMP = 400;
export function iconUrl(it: ItemInst | string, px = 64, o: IconOpts = {}): string {
  px = Math.max(8, Math.round(px)); const L = look(it), wide = !!o.wide, k = `${L.key}|${px}${wide ? 'w' : ''}`; let u = urls.get(k); if (u) return u;
  u = raster(it, L, px, wide ? Math.round(px / 2) : px, wide).toDataURL(); if (urls.size >= LIM) urls.delete(urls.keys().next().value!); urls.set(k, u); return u;
}
/** size: çağıranın birimiyle kare kenarı; ctx ölçeği (devicePixelRatio) hesaba katılır */
export function drawIcon(ctx: CanvasRenderingContext2D, it: ItemInst | string, x: number, y: number, size: number): void {
  const t = ctx.getTransform(), px = Math.max(8, Math.min(512, Math.round(size * Math.hypot(t.a, t.b)))), L = look(it), k = L.key + '|' + px; let c = pics.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d')!.drawImage(raster(it, L, px, px, false), 0, 0); if (pics.size >= LIMP) pics.delete(pics.keys().next().value!); pics.set(k, c); } ctx.drawImage(c, x, y, size, size);
}
/** Denetim: kendi çizimi olmayan eşya kimlikleri (boş olmalı) */
export const missingIcons = (): string[] => Object.keys(ITEMS).filter(id => { const p = new Pen(); try { return !record(p, id) || !p.ops.length; } catch { return true; } });
export const clearIcons = () => { urls.clear(); pics.clear(); };
