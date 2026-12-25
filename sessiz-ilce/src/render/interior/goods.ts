// Ortak ufak eşya ve mobilya parçaları: raf dolgusu, kap kacak, kapak, ayak, musluk…
import { at, cd, ce, cl, dim, en, glow, lb, me, pl, P, wd, type Ctx, type Kit, type Mat } from './kit';
import { CELL } from './atlas';
import type { Rng } from '../../core/rng';

export const C = { dark: 0x4a3423, mid: 0x6b4c33, light: 0x8a6a48, pale: 0xa08760, formica: 0xa89e86, cream: 0xb9ae94, white: 0xc4c0b2, iron: 0x3b3936, steel: 0x8b8d8c, brass: 0x8f6f38, black: 0x1c1b1a };
/** Solgun ambalaj renkleri */
export const PK = [0x8c2f26, 0xa8803a, 0x3d5a63, 0x55663f, 0xb3a684, 0x7a4a2e, 0x9a9488, 0x2f3e4a, 0xa55a2f, 0x6d2f3a, 0x46705e, 0xc2b48c];
export const BOOK = [0x5a2a22, 0x2f3d46, 0x4a4a2e, 0x7a6440, 0x3a2a22, 0x8a8064, 0x26352e, 0x6a3b2a];
export const CL = [0x4b5157, 0x6a4a3a, 0x3c4a44, 0x7d6f58, 0x2e3440, 0x72383a, 0x8b8678, 0x55503a, 0x3a3330];
export const chrome = me(0xa3a6a6, .3, .4), iron = me(C.iron, .7, .45), brass = me(0xa07a3c, .4, .35);
const enc = (c: number) => en(c, .3);

export function legs(k: Kit, x: number, z: number, y1: number, t: number, m: Mat, o: { round?: boolean; splay?: number; y0?: number } = {}): void { for (const a of [-1, 1]) for (const b of [-1, 1]) { const s = o.splay ?? 0; if (o.round || s) k.beam([a * (x + s), o.y0 ?? 0, b * (z + s)], [a * x, y1, b * z], t / 2, m, o.round ? 6 : 4); else k.b(a * x - t / 2, a * x + t / 2, o.y0 ?? 0, y1, b * z - t / 2, b * z + t / 2, m, { no: 'ud' }); } }
/** +X yüzünde kapak/çekmece: z0..z1, y0..y1; aç: menteşe z0'da (hinge -1) ya da z1'de (1) */
export function door(k: Kit, x: number, y0: number, y1: number, z0: number, z1: number, m: Mat, o: { open?: number; hinge?: 1 | -1; knob?: Mat | null; panel?: boolean; t?: number; bar?: boolean } = {}): void {
  const h = o.hinge ?? -1, w = z1 - z0 - .012, t = o.t ?? .02, kn = o.knob === undefined ? brass : o.knob; k.push(x, 0, h < 0 ? z0 + .006 : z1 - .006, h < 0 ? (o.open ?? 0) : -(o.open ?? 0)); const a = h < 0 ? 0 : -w, b = h < 0 ? w : 0; k.b(0, t, y0 + .006, y1 - .006, a, b, m);
  if (o.panel) { const i = Math.min(.07, w * .18); k.b(t, t + .008, y0 + i, y1 - i, a + i, b - i, m, { k: .8, no: 'l' }); } if (kn) { const kz = h < 0 ? w - .05 : -w + .05; if (o.bar) k.b(t + .012, t + .03, (y0 + y1) / 2 - .09, (y0 + y1) / 2 + .09, kz - .009, kz + .009, kn, { no: 'l' }); else k.c(.028, .028, .028, t + .014, y1 - y0 > .5 ? (y0 + y1) / 2 : (y0 + y1) / 2, y1 - y0 > .3 ? kz : (a + b) / 2, kn, { no: 'l' }); } k.pop();
}
export function drawer(k: Kit, x: number, y0: number, y1: number, z0: number, z1: number, m: Mat, o: { out?: number; depth?: number; knob?: Mat } = {}): void { const s = o.out ?? 0, d = o.depth ?? .35; k.b(x + s, x + s + .02, y0 + .006, y1 - .006, z0 + .006, z1 - .006, m); k.c(.018, .02, Math.min(.12, (z1 - z0) * .4), x + s + .03, (y0 + y1) / 2, (z0 + z1) / 2, o.knob ?? brass, { no: 'l' }); if (s > .02) { const i = { ...m, c: dim(m.c, .45), p: 0 }; if (m.p) i.c = 0x4a3a2a; k.b(x + s - d, x + s, y0 + .02, y0 + .03, z0 + .02, z1 - .02, i); for (const z of [z0 + .02, z1 - .032]) k.b(x + s - d, x + s, y0 + .02, y1 - .03, z, z + .012, i); } }
/** Açık önlü sandık gövde (sırt, yan, üst, alt, raflar). ys: raf yükseklikleri */
export function carcass(k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Mat, ys: number[] = [], t = .025, back = .42): void { const i = { ...m }; k.b(x0, x0 + .012, y0, y1, z0, z1, i, { k: back }); k.b(x0, x1, y0, y1, z0, z0 + t, m); k.b(x0, x1, y0, y1, z1 - t, z1, m); k.b(x0, x1, y1 - t, y1, z0 + t, z1 - t, m); k.b(x0, x1, y0, y0 + t, z0 + t, z1 - t, m, { k: .7 }); for (const y of ys) k.b(x0 + .012, x1 - .012, y - t * .8, y, z0 + t, z1 - t, m, { k: .85 }); }

// --- kap kacak ---
export function bottle(k: Kit, x: number, y: number, z: number, h: number, m: Mat, cap = 0x7a2a22, r = h * .15): void { k.lathe([[r, 0], [r, h * .6], [r * .38, h * .8], [r * .38, h * .94]], 6, x, y, z, m); k.cyl(r * .45, y + h * .92, y + h, x, z, pl(cap), 5); }
export function jar(k: Kit, x: number, y: number, z: number, h: number, m: Mat, lid = 0x8a7a50): void { k.cyl(h * .34, y, y + h * .84, x, z, m, 7); k.cyl(h * .32, y + h * .84, y + h, x, z, me(lid, .5, .4), 7); }
export function can(k: Kit, x: number, y: number, z: number, m: Mat, h = .11, r = .038): void { k.cyl(r, y, y + h, x, z, m, 7, { open: true }); k.lathe([[r, 0], [0, .0001]], 7, x, y + h, z, chrome); }
export function mug(k: Kit, x: number, y: number, z: number, m: Mat): void { k.lathe([[.034, 0], [.038, .085], [.031, .085], [.028, .03], [0, .03]], 7, x, y, z, m); k.c(.008, .045, .014, x + .046, y + .045, z, m); }
export function plate(k: Kit, x: number, y: number, z: number, r = .11, m: Mat = ce(), tilt = 0): void { k.push(x, y, z, x * 9, tilt); k.lathe([[r * .55, 0], [r, .018], [r * .62, .01], [0, .009]], 9, 0, 0, 0, m); k.pop(); }
/** ince belli bardak + tabak */
export function tea(k: Kit, x: number, y: number, z: number, full = true): void { k.lathe([[.034, 0], [.048, .008], [0, .009]], 7, x, y, z, ce(0xb9a99a)); k.lathe([[.021, .008], [.024, .035], [.016, .06], [.026, .098], [0, full ? .082 : .02]], 7, x, y, z, pl(full ? 0x6e2a10 : 0x77807a, .1)); }
export function pot(k: Kit, x: number, y: number, z: number, r: number, h: number, m: Mat, lid = true): void { k.lathe([[r * .92, 0], [r, h * .15], [r, h], ...(lid ? [[r * .5, h + .022], [0, h + .03]] as [number, number][] : [[r * .93, h], [r * .9, h * .25], [0, h * .25]] as [number, number][])], 9, x, y, z, m, { sm: true }); if (lid) k.c(.03, .025, .03, x, y + h + .04, z, pl(C.black)); for (const s of [-1, 1]) k.c(.03, .018, .06, x, y + h * .8, z + s * (r + .02), pl(C.black)); }
/** çaydanlık takımı (altta büyük, üstte demlik) */
export function caydanlik(k: Kit, x: number, y: number, z: number, m: Mat, s = 1): void { k.push(x, y, z, .6, 0, 0, s); k.lathe([[.085, 0], [.105, .03], [.1, .1], [.06, .135]], 9, 0, 0, 0, m, { sm: true }); k.beam([.09, .05, 0], [.17, .13, 0], .013, m, 5); k.pipe([[-.09, .12, 0], [-.15, .12, 0], [-.15, .04, 0], [-.1, .04, 0]], .009, pl(C.black), 4); k.lathe([[.06, .135], [.07, .16], [.062, .215], [.025, .235], [0, .24]], 9, 0, 0, 0, m, { sm: true }); k.beam([.06, .17, 0], [.115, .225, 0], .009, m, 5); k.c(.022, .025, .022, 0, .25, 0, pl(C.black)); k.pop(); }
export function tap(k: Kit, x: number, y: number, z: number, reach = .16): void { k.pipe([[x, y, z], [x, y + .16, z], [x + reach * .5, y + .2, z], [x + reach, y + .15, z]], .012, chrome, 5); for (const s of [-1, 1]) k.c(.03, .025, .03, x + .01, y + .05, z + s * .07, chrome); }
export function book(k: Kit, x: number, y: number, z: number, ry: number, c: number, s = 1): void { k.push(x, y, z, ry, 0, 0, s); k.b(-.1, .1, 0, .028, -.07, .07, pl(c, .85)); k.b(-.094, .104, .005, .023, -.066, .066, pl(0xa89c80, .95)); k.pop(); }
export function papers(k: Kit, g: Rng, x: number, y: number, z: number, sx: number, sz: number, n: number): void { for (let i = 0; i < n; i++) { k.push(x + g.r(-sx, sx), y + .001 + i * .0015, z + g.r(-sz, sz), g.r(0, 3)); k.b(-.105, .105, 0, .002, -.075, .075, pl(g.pick([0xb4ab94, 0xa59a80, 0xbdb8a8]), .95), { no: 'd' }); for (let l = 0; l < 3; l++) k.b(-.06 + l * .035, -.052 + l * .035, .002, .0025, -.055, g.r(.01, .055), pl(0x4f4a40), { no: 'dlrfb' }); k.pop(); } }
export function lace(k: Kit, x0: number, x1: number, y: number, z0: number, z1: number): void { k.b(x0, x1, y, y + .003, z0, z1, at(CELL.lace), { no: 'd' }); k.b(x1, x1 + .003, y - .1, y, z0, z1, at(CELL.lace), { no: 'l' }); }
export function plant(k: Kit, g: Rng, x: number, y: number, z: number, s: number, c: number, n = 9): void { for (let i = 0; i < n; i++) { const a = i * 2.4 + g.r(-.3, .3), l = s * g.r(.6, 1), e = g.r(.35, 1.1); k.push(x, y, z, a, e); k.b(0, l * .55, -.004, .004, -l * .07, l * .07, pl(c, .9), { k: g.r(.6, 1.1) }); k.push(l * .55, 0, 0, 0, -.9); k.b(0, l * .5, -.004, .004, -l * .06, l * .06, pl(c, .9), { k: g.r(.55, 1), tp: [1, .8] }); k.pop(); k.pop(); } }

// --- raf dolgusu ---
export type Good = 'box' | 'can' | 'bottle' | 'jar' | 'bag' | 'carton' | 'med' | 'ammo' | 'book' | 'cloth' | 'tool' | 'bread';
/** z0..z1 boyunca tek sıra ürün; full değilse seyrek ve devrik. Aynı ürün birkaç adet yan yana gelir (market düzeni). */
export function row(k: Kit, g: Rng, x: number, y: number, z0: number, z1: number, H: number, kinds: Good[], full: boolean, dep = .16): void {
  let z = z0 + .015; while (z < z1 - .05) { const t = g.pick(kinds), n = g.i(2, 5), c = g.pick(t === 'book' ? BOOK : t === 'cloth' ? CL : PK), h = H * g.r(.55, .92), w = t === 'med' ? g.r(.05, .09) : t === 'ammo' ? g.r(.08, .12) : t === 'book' ? g.r(.022, .045) : t === 'can' ? .085 : t === 'bottle' ? .09 : t === 'jar' ? .1 : t === 'carton' ? .09 : t === 'bag' ? g.r(.14, .2) : t === 'cloth' ? .26 : t === 'bread' ? .17 : t === 'tool' ? .12 : g.r(.08, .18);
    for (let i = 0; i < (t === 'book' ? n * 2 : n) && z + w < z1; i++, z += w + .006) { if (!full && !g.ok(.13)) continue; if (full && g.ok(.05)) continue; const zc = z + w / 2, xx = x + g.r(-.015, .015), fall = !full && g.ok(.6), cc = t === 'book' ? g.pick(BOOK) : c;
      if (fall && t !== 'cloth' && t !== 'bread') { k.push(xx, y + w * .5, zc, g.r(-.9, .9), Math.PI / 2); if (t === 'can' || t === 'bottle' || t === 'jar') k.cyl(w * .42, -h * .5, h * .4, 0, 0, lb(cc), 6, { bot: true }); else k.b(-w / 2, w / 2, -h / 2, h / 2, -dep * .4, dep * .4, lb(cc)); k.pop(); continue; }
      switch (t) {
        case 'can': { const q = Math.min(.12, H * .45); can(k, xx, y, zc, lb(cc)); if (H > .24 && full && g.ok(.7)) can(k, xx, y + q, zc, lb(cc)); break; }
        case 'bottle': bottle(k, xx, y, zc, Math.min(.31, H * .92), { ...lb(cc), r: .25 }, dim(cc, .6)); break; case 'jar': jar(k, xx, y, zc, Math.min(.16, H * .8), { ...lb(cc), r: .25 }); break;
        case 'bag': k.soft(xx - dep * .4, xx + dep * .4, y, y + h, z, z + w, lb(cc, .5), { n: 2, p: 4, no: 'dl' }); break;
        case 'cloth': { const m = g.i(2, 4); for (let j = 0; j < m; j++) k.soft(xx - dep * .5, xx + dep * .5, y + j * .045, y + j * .045 + .05, z, z + w, cl(g.pick(CL)), { n: 2, p: 6, no: 'dl' }); break; }
        case 'bread': k.soft(xx - .14, xx + .14, y, y + .1, z, z + w, pl(g.pick([0x8a5a2c, 0x7a4c24, 0x9a6b38]), .9), { n: 2, p: 2.6, no: 'd' }); break;
        case 'book': k.push(0, 0, 0, 0, 0); k.b(xx - dep * .45, xx + dep * .45, y, y + h, z, z + w, pl(cc, .8), { no: 'dl' }); k.b(xx + dep * .45, xx + dep * .455, y + h * .7, y + h * .8, z + .003, z + w - .003, pl(0xa08a55), { no: 'ldfbu' }); k.pop(); break;
        case 'ammo': k.b(xx - dep * .45, xx + dep * .45, y, y + .055, z, z + w, lb(cc), { no: 'dl' }); if (g.ok(.75)) k.b(xx - dep * .43, xx + dep * .43, y + .055, y + .11, z, z + w, lb(cc), { no: 'dl' }); if (g.ok(.4)) k.b(xx - dep * .43, xx + dep * .42, y + .11, y + .165, z, z + w, lb(cc), { no: 'dl' }); break;
        case 'med': { const q = g.r(.05, .1); k.b(xx - dep * .4, xx + dep * .4, y, y + q, z, z + w, lb(g.pick([0xb8b4a6, 0xa9b2ac, 0xb0a48e, cc])), { no: 'dl' }); if (H > .2 && g.ok(.6)) k.b(xx - dep * .4, xx + dep * .38, y + q, y + q * 1.9, z, z + w, lb(g.pick([0xb8b4a6, 0x8fa39c, cc])), { no: 'dl' }); break; }
        case 'tool': if (g.ok(.5)) k.b(xx - dep * .3, xx + dep * .3, y, y + h * .5, z, z + w, en(cc)); else k.beam([xx - .1, y + .02, zc], [xx + .1, y + .02, zc + .03], .018, me(0x6a6864)); break;
        default: k.b(xx - dep * .45, xx + dep * .45, y, y + h, z, z + w, t === 'carton' ? { ...lb(cc), r: .5 } : lb(cc), { no: 'dl' });
      } }
    z += g.r(0, .05); }
}
export function carton(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, ry: number, open: boolean, c = 0x8d6f4c): void { k.push(x, y, z, ry); if (!open) k.b(-w / 2, w / 2, 0, h, -d / 2, d / 2, cd(c)); else { k.b(-w / 2, w / 2, 0, h, -d / 2, d / 2, cd(c), { no: 'u' }); k.b(-w / 2 + .01, w / 2 - .01, h * .4, h * .42, -d / 2 + .01, d / 2 - .01, cd(dim(c, .35))); for (const s of [-1, 1]) { k.push(s * w / 2, h, 0, 0, s * -.5); k.b(s > 0 ? 0 : -w * .4, s > 0 ? w * .4 : 0, -.004, .004, -d / 2, d / 2, cd(c), { k: 1.1 }); k.pop(); k.push(0, h, s * d / 2, 0, 0, s * .9); k.b(-w / 2, w / 2, -.004, .004, s > 0 ? 0 : -d * .4, s > 0 ? d * .4 : 0, cd(c), { k: 1.05 }); k.pop(); } } k.pop(); }
export function lampshade(k: Kit, x: number, y: number, z: number, r0: number, r1: number, h: number, c = 0xa8946a): void { k.lathe([[r0, 0], [r1, h]], 10, x, y, z, { ...cl(c), e: .5 }, { sm: true }); k.lathe([[r1 * .96, h], [r0 * .96, 0]], 10, x, y, z, { ...cl(c), e: .7 }, { sm: true, k: .8 }); }
export function radioSet(k: Kit, x: number, y: number, z: number, ry: number, c = 0x5a3a24): void { k.push(x, y, z, ry); k.b(-.06, .06, 0, .17, -.15, .15, wd(c)); k.b(.06, .066, .015, .155, -.135, .04, cl(0x7a6a48), { no: 'l' }); k.b(.06, .066, .09, .15, .05, .14, { ...glow(0xa8986a, .25) }, { no: 'l' }); for (const q of [.07, .12]) k.c(.02, .025, .025, .07, .045, q, brass); k.beam([-.03, .17, .12], [-.06, .42, .2], .004, chrome, 4); k.pop(); }
export const paintWood = (c = 0xffffff, r = .6) => P(wd(c, r)), paintEn = (c = 0xffffff) => P(enc(c));
export type { Ctx };
