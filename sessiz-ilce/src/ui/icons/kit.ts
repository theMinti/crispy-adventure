// Ortak malzeme renkleri ve sık kullanılan kap/kutu biçimleri (0..100 birim).
import { Pen, dark, light } from './pen';
export type Draw = (p: Pen) => void;
export const C = {
  steel: '#8a918e', gun: '#5c6465', black: '#474d4b', poly: '#525951', wood: '#96683f', walnut: '#7a4d2e', pale: '#b59266', bakelite: '#8a4a2c', brass: '#b8924a', copper: '#a5653f', lead: '#7c8389',
  tan: '#a5946c', cream: '#ddd5bd', white: '#e6e4d8', kraft: '#b3976a', red: '#963a30', wine: '#6d2a30', orange: '#b8672e', yellow: '#c8a23c', green: '#66764a', leaf: '#5d7340', blue: '#48657f', navy: '#33465a', teal: '#4c7371', glass: '#a9bfb8', amber: '#8a5526', leather: '#6b4628', rubber: '#3f4342', rust: '#7c4429', water: '#7fa3b3', rope: '#b09a6b', cloth: '#cfc7b1', skin: '#c99a72', blood: '#4d0f0c', paper: '#e2dcc6',
};
const n = (...a: number[]) => a.map(v => Math.round(v * 100) / 100).join(' ');
/** Silindir: gövde + üst elips */
export function cyl(p: Pen, x: number, y: number, w: number, h: number, c: string, ry = w * .16, top = light(c, .25)) { const k = ry * 1.33; p.f(`M${n(x, y)}V${y + h}C${n(x, y + h + k, x + w, y + h + k, x + w, y + h)}V${y}Z`, c); p.f(`E${n(x + w / 2, y, w / 2, ry)}`, top, { sh: .16 }); }
/** Silindir üstünde etiket kuşağı */
export function band(p: Pen, x: number, y: number, w: number, h: number, c: string, ry = w * .16) { const k = ry * 1.33; const d = `M${n(x, y)}C${n(x, y + k, x + w, y + k, x + w, y)}V${y + h}C${n(x + w, y + h + k, x, y + h + k, x, y + h)}Z`; p.d(d, c); p.d(`M${n(x + w * .7, y + k * .6)}L${n(x + w, y)}V${y + h}L${n(x + w * .7, y + h + k * .6)}Z`, dark(c)); p.l(d, .7); }
/** Eğik bakışlı kutu: ön yüz, üst, sağ yan */
export function box(p: Pen, x: number, y: number, w: number, h: number, d: number, c: string, front?: Draw) { p.f(`M${n(x, y)}l${n(d, -d * .7)}h${w}l${n(-d, d * .7)}Z`, light(c, .22), { sh: 0 }); p.f(`M${n(x + w, y)}l${n(d, -d * .7)}v${h}l${n(-d, d * .7)}Z`, dark(c, .3), { sh: 0 }); p.f(`R${n(x, y, w, h)} 0`, c, { sh: .12 }); if (front) p.at(x, y, front); }
/** Çekme halkalı konserve */
export function tin(p: Pen, x: number, y: number, w: number, h: number, label: string, pict?: Draw) { const ry = w * .15; cyl(p, x, y, w, h, C.steel, ry, '#b9bfba'); p.l(`E${n(x + w / 2, y, w * .4, ry * .72)}`, .7); p.t(`E${n(x + w * .42, y - ry * .1, w * .08, ry * .35)}`, w * .025, '#d5d8d0', { out: false, sh: 0 }); p.l(`M${n(x + w * .5, y)}l${n(w * .14, ry * .1)}`, 1.4); band(p, x, y + h * .14, w, h * .72, label, ry); if (pict) p.at(x + w / 2, y + h * .56, pict); }
/** Cam kavanoz */
export function jar(p: Pen, content: string, lid: string, bits?: Draw) { p.f('M22 26Q14 30 14 40V86Q14 94 22 94H78Q86 94 86 86V40Q86 30 78 26Z', C.glass); p.f('M18 42Q50 47 82 42V85Q82 90 77 90H23Q18 90 18 85Z', content, { ln: .6 }); if (bits) p.clip('M18 42Q50 47 82 42V85Q82 90 77 90H23Q18 90 18 85Z', bits); p.l('M22 48V78', 2.4, '#f2f0e4', .7); p.f('R19 10 62 16 3', lid); p.l('M26 14V23M34 14V23M42 14V23M50 14V23M58 14V23M66 14V23M74 14V23', .7); }
/** Kâse; içerik elipsi üstüne süs */
export function bowl(p: Pen, c: string, food: string, bits?: Draw) { p.f('M6 44C8 74 26 88 36 90H64C74 88 92 74 94 44Z', c); p.l('M12 56Q50 74 88 56', 1, dark(c, .5)); p.f('E50 44 44 15', light(c, .2), { sh: .1 }); p.f('E50 45 38 11.5', food, { sh: .18 }); bits?.(p); }
export function plate(p: Pen, c: string, bits: Draw) { p.f('E50 60 48 24', c, { sh: .14 }); p.l('E50 58 35 16', .8, dark(c, .45)); bits(p); }
export function steam(p: Pen, x = 50, y = 26) { for (const d of [-14, 0, 14]) p.l(`M${x + d} ${y}q-5 -6 0 -11t0 -11`.replace('t0 -11', 'q5 -5 0 -11'), 1.6, '#48524a', .8); }
/** Kese/çuval: üstü katlı kâğıt ya da büzgülü bez */
export function sack(p: Pen, c: string, label?: string, pict?: Draw) { p.f('M20 22L24 10H76L80 22Q88 56 83 92Q50 98 17 92Q12 56 20 22Z', c); p.f('M22 24L25 8H75L78 24Z', light(c, .18), { sh: .12 }); p.l('M24 16H76', .7); p.l('M22 30Q24 40 20 50M78 32Q75 44 79 54M26 88Q24 80 27 74', .8, INK2); if (label) { p.d('R28 38 44 40 1', label); p.l('R28 38 44 40 1', .8); } if (pict) p.at(50, 58, pict); }
export const INK2 = '#48524a';
/** Parlak folyo paket (cips, bisküvi, tohum…) */
export function pouch(p: Pen, x: number, y: number, w: number, h: number, c: string) { const z: string[] = [`M${n(x, y)}`]; const k = Math.round(w / 5); for (let i = 0; i < k; i++) z.push(`l${n(w / k / 2, 3)}l${n(w / k / 2, -3)}`); z.push(`Q${n(x + w + 3, y + h * .5, x + w, y + h)}`); for (let i = 0; i < k; i++) z.push(`l${n(-w / k / 2, -3)}l${n(-w / k / 2, 3)}`); p.f(z.join('') + `Q${n(x - 3, y + h * .5, x, y)}Z`, c); p.l(`M${n(x + 1, y + 8)}H${x + w - 1}M${n(x + 1, y + h - 8)}H${x + w - 1}`, .7); }
/** Şişe: doluluk seviyesi görünür */
export function bottle(p: Pen, o: { g: string; liq: string; lv: number; cap: string; w?: number; sh?: number; neck?: number }) {
  const w = (o.w ?? 40) / 2, s = o.sh ?? 36, nk = (o.neck ?? 13) / 2, d = `M${n(50 - nk, 12)}V${s - 12}C${n(50 - nk, s - 2, 50 - w, s - 2, 50 - w, s + 8)}V92Q${n(50 - w, 97, 50 - w + 5, 97)}H${50 + w - 5}Q${n(50 + w, 97, 50 + w, 92)}V${s + 8}C${n(50 + w, s - 2, 50 + nk, s - 2, 50 + nk, s - 12)}V12Z`;
  p.f(d, o.g); if (o.lv > .03) p.clip(d, q => { const y = 95 - o.lv * (95 - s + 2); q.d(`R0 ${y} 100 ${100 - y} 0`, o.liq); q.d(`R${50 + w * .45} ${y} 60 ${100 - y} 0`, dark(o.liq)); q.l(`M0 ${y}H100`, 1.2); }); p.l(d, 1);
  p.l(`M${n(50 - w + 5, s + 12)}V84`, 2, '#f4f2e6', .75); p.f(`R${n(50 - nk - 1.5, 4, nk * 2 + 3, 9)} 1.5`, o.cap);
}
export const dots = (p: Pen, pts: number[], r: number, c: string) => { let d = ''; for (let i = 0; i < pts.length; i += 2) d += `E${pts[i]} ${pts[i + 1]} ${r} ${r}`; p.d(d, c); };
export const lines = (x: number, y: number, w: number, k: number, dy: number) => { let d = ''; for (let i = 0; i < k; i++) d += `M${n(x, y + i * dy)}h${n(i === k - 1 ? w * .6 : w)}`; return d; };
export { n as nn };
