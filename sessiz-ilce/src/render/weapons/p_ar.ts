// AR-15 ailesi. Köken: üst gövdenin ön yüzü, namlu ekseni.
import { part, plat, has } from './defs'; import { P, circ, slot, rect, strip, type WB, type MatName } from './kit'; import { grip, trigger, mag, thread, oct, guard, eye, knurl } from './shapes';

plat('ar15', {
  kind: 'rifle', org: [-184, -92], left: [90, -30, 0], end: 0,
  s: () => ({ barrel: { pos: [0, 0, 0], dir: [1, 0, 0], d: 110 }, bolt: { pos: [-60, 0, 0], dir: [-.35, .94, 0], d: 95 }, trigger: { pos: [-118, -44, 0], dir: [0, -1, 0], d: 75 }, stock: { pos: [-207, 0, 0], dir: [-1, 0, 0], d: 190 }, grip: { pos: [-166, -47, 0], dir: [-.45, -.9, 0], d: 85 }, optic: { pos: [-96, 31, 0], dir: [0, 1, 0], d: 170 }, mag: { pos: [-43, -72, 0], dir: [.1, -1, 0], d: 95 } }),
  b(b) {
    const up = P(b, [-196, -15], [-196, 14, 4], [-186, 24, 5], [0, 24], [0, -15]);
    b.mat('alu').ext(up, 17, { z: -6.5, bev: 1.6 }).ext(up, 13, { z: 8.5, bev: 1.6, holes: [P(b, [-90, -9, 4], [-90, 11, 4], [-30, 11, 4], [-30, -9, 4])] }); eye(b, -90, -30, -9, 11, 2.2);
    b.mat('alu').cyl(-9, 0, 17.5, { ch: 1.5 }).rail(-193, -3, 22, 't');
    // ateşleme desteği, saptırıcı, kurma kolu, kapak
    b.at(-150, 6, 13, { ry: .5 }, () => b.cyl(-16, 14, 7, { seg: 18 })); b.mat('park').at(-150, 6, 13, { ry: .5 }, () => { b.cyl(-22, -15, 6, { seg: 18 }); knurl(b, -21, -16, 6, 16, 1.2); });
    b.mat('alu').ext(P(b, [-108, 6], [-97, -8], [-93, -8], [-93, 13], [-103, 13]), 9, { z: 17, bev: 2.5 });
    b.mat('alu').box(-202, -188, 13, 20, -9, 9).box(-201, -192, 13.5, 19.5, -23, 23, 1.5);
    if (b.hi) { b.mat('park').at(0, -10, 15.5, { rx: -.35 }, () => b.box(-90, -30, -21, 0, 0, 1.4, .4)); b.rod([-94, -10, 16.5], [-26, -10, 16.5], 1.4); }
    // alt gövde
    b.mat('alu').ext(P(b, [-206, -10, 5], [-206, -27, 6], [-190, -48, 4], [-149, -50, 3], [-147, -45], [-78, -45, 3], [-77, -75, 2], [-12, -70, 2], [-9, -28, 3], [-9, -15], [-196, -15]), 23, { bev: 1.6 });
    b.ext(P(b, [-78, -40, 4], [-78, -77, 2], [-11, -72, 2], [-8, -34, 5]), 29, { bev: 2 }); if (b.hi) for (let i = 0; i < 2; i++) for (const z of [14.6, -14.6]) b.box(-70, -16, -64 + i * 7, -61.5 + i * 7, z - .5, z + .5, .3);
    b.mat('park').pin(-12, -21, -13, 13, 4).pin(-188, -22, -13, 13, 4).pin(-104, -31, -12.4, 12.4, 2).pin(-126, -33, -12.4, 12.4, 2); b.mat('alu').pin(-85, -34, 10, 15, 5.5); b.mat('park').ext(P(b, [-92, -18, 3], [-82, -12, 3], [-78, -30, 3], [-84, -38, 3]), 3, { z: -13 });
    guard(b, 'alu', [[-79, -66, 0], [-88, -75, 0], [-115, -76, 0], [-142, -72, 0], [-152, -58, 0]], 10, 2.2);
    // tampon borusu
    b.mat('alu').cyl(-214, -200, 18, { ch: 2 }); b.mat('park').cyl(-220, -213, 17.5, { seg: 22 }); if (b.hi) for (let i = 0; i < 5; i++) b.at(0, 0, 0, { rx: i / 5 * 6.283 }, () => b.box(-219.5, -213.5, 16, 18.6, -2.5, 2.5)); b.mat('alu').cyl(-362, -219, 14.6).box(-355, -222, -19, -12, -4, 4); if (b.hi) for (let i = 0; i < 6; i++) { b.mat('void').post(-245 - i * 20, -19.3, -18, 2.4); }
  },
});
const barrel = (id: string, len: number, o: { m?: MatName; r?: number; r2?: number; bore: number }): void => part(id, (b, v) => {
  const e = len - 15, m = o.m ?? 'park', r = o.r ?? 9.6, r2 = o.r2 ?? 8.2; b.mat('alu').lathe([[0, 0], [0, 15], [1, 16], [18, 16], [19, 15], [19, 0]]); if (b.hi) { b.mat('void'); for (let i = 0; i < 12; i++) b.at(0, 0, 0, { rx: i / 12 * 6.283 }, () => b.box(6, 17, 14, 16.2, -1.8, 1.8, 0)); }
  b.mat(m).lathe([[-14, 0], [-14, 8.5], [19, 8.5], [19, r + 1], [40, r + 1], [44, r], [172, r], [196, r], [200, r2], [e - 14, r2], [e - 14, 0]]); b.mat('bright').rod([-6, 15.5, 0], [180, 14.5, 0], 2.3);
  if (v) { b.mat('park').ext(P(b, [176, -13, 3], [196, -13, 3], [196, 18], [191, 22], [189, 58, 2], [180, 58, 2], [177, 22], [176, 18]), 15, { bev: 1.4, holes: [P(b, [181, 26, 2], [187.5, 26, 2], [186.5, 44, 2], [182, 44, 2])] }); b.box(178, 191, 56, 64, 5, 7.4).box(178, 191, 56, 64, -7.4, -5).post(184.5, 56, 63.5, 1.3); b.box(180, 192, -20, -12, -3.5, 3.5); if (b.hi) b.wire([[184, -18, -8], [184, -25, -6], [184, -27, 0], [184, -25, 6], [184, -18, 8]], 1.5); }
  else b.mat('park').cyl(176, 197, 13).box(177, 196, 6, 19, -6, 6);
  thread(b, e - 14, e, 6.2, o.bore);
}, { v0: 1, vary: g => has(g, 'handguard', 'ar_hg_mlok') ? 0 : 1, end: len - 15, s: () => ({ handguard: { pos: [20, 0, 0], dir: [0, -1, 0], d: 85 }, muzzle: { pos: [len - 29, 0, 0], dir: [1, 0, 0], d: 80 } }) });
barrel('ar_b105', 267, { bore: 2.9 }); barrel('ar_b145', 368, { bore: 2.9 }); barrel('ar_b18', 457, { m: 'stainless', r: 11.5, r2: 10.5, bore: 2.9 }); barrel('ar_b300', 229, { bore: 3.9, r: 10.5, r2: 9.5 });

const bolt = (lite: boolean) => (b: WB) => { const m: MatName = lite ? 'bright' : 'park'; b.mat(m).lathe([[-105, 0], [-105, 11.4], [-104, 12], [-78, 12], [-76, lite ? 9.5 : 10.8], [-52, lite ? 9.5 : 10.8], [-50, 12], [22, 12], [23, 11.4], [23, 0]]); b.mat('park').ext(P(b, [-34, 11], [6, 11], [2, 18], [-30, 18]), 9); b.mat('bright').cyl(22, 34, 8.6, { seg: 20 }); if (b.hi) { for (let i = 0; i < 7; i++) b.at(0, 0, 0, { rx: i / 7 * 6.283 }, () => b.box(33, 40, 4.5, 9.2, -2.3, 2.3)); b.mat('brass').cyl(32, 41, 4.6, { seg: 16 }); b.mat('void'); if (lite) for (let i = 0; i < 4; i++) b.at(0, 0, 0, { rx: .6 }, () => b.box(-44 + i * 14, -36 + i * 14, -3, 3, 11.4, 12.2, 0)); else for (let i = 0; i < 8; i++) b.box(-6 + i * 3.4, -4.4 + i * 3.4, -4, 4, 10.8, 12.1, 0); } };
part('ar_bolt556', bolt(false)); part('ar_bolt_lite', bolt(true));

const fcg = (blade: MatName, flat: boolean, auto: boolean) => (b: WB) => { b.mat('park').ext(P(b, [-30, 2], [26, 2], [26, 14], [8, 20], [-24, 18]), 9); b.ext(P(b, [6, 12], [14, 12], [16, 26, 3], [30, 32, 2], [27, 37, 2], [10, 34, 4]), 8); trigger(b, blade, 25, flat); if (b.hi) b.mat('bright').helix(-4, 4, 7, 4, .8, { y: 15, z: 0 });
  // seçici mandal, sağ/sol
  b.mat('park').pin(-32, 15, -13.4, 13.4, 5.5); b.at(-32, 15, 12.6, { rz: auto ? .9 : 0 }, () => b.ext(P(b, [-4, -4, 3], [18, -2.4, 2], [18, 2.4, 2], [-4, 4, 3]), 3, { z: 1.5, bev: .8 })); if (auto) b.mat('red').pin(-44, 22, 11.7, 12.1, 1.8); };
part('ar_trig_mil', fcg('park', false, false)); part('ar_trig_auto', fcg('park', false, true)); part('ar_trig_match', fcg('bright', true, false));

part('ar_st_m4', b => {
  b.mat('poly').loft([{ x: -56, y: 0, w: 37, h: 39, n: 3 }, { x: -80, y: 0, w: 38, h: 41, n: 3 }, { x: -206, y: 0, w: 38, h: 43, n: 3 }]); b.ext(P(b, [-60, -14], [-70, -34, 6], [-118, -44, 14], [-176, -104, 10], [-196, -114, 5], [-213, -110, 3], [-213, 20, 5], [-190, 21], [-190, -14]), 26, { bev: 3, holes: [P(b, [-128, -30, 6], [-176, -80, 8], [-184, -76, 4], [-184, -30, 6])] });
  b.ext(P(b, [-82, -30, 3], [-86, -42, 4], [-124, -48, 4], [-118, -30]), 14, { bev: 2 }); b.mat('rubber').ext(P(b, [-212, -114, 4], [-222, -110, 5], [-220, 18, 6], [-212, 22, 3]), 33, { bev: 2.5 }); if (b.hi) for (let i = 0; i < 12; i++) b.box(-222.3, -219, -100 + i * 9.5, -96.5 + i * 9.5, -13, 13, .6); b.mat('park').pin(-176, 2, -20, 20, 4);
});
part('ar_st_prs', b => {
  b.mat('polyT').ext(P(b, [-52, 20, 4], [-52, -22, 4], [-96, -30, 10], [-150, -78, 12], [-214, -92, 5], [-214, 20, 3]), 33, { bev: 5, holes: [P(b, [-126, -28, 7], [-160, -62, 7], [-196, -68, 6], [-196, -28, 7])] }); b.ext(P(b, [-92, 26, 5], [-206, 26, 5], [-206, 43, 8], [-92, 41, 8]), 30, { bev: 6 }); b.mat('bright').post(-112, 14, 30, 4).post(-188, 14, 30, 4); b.mat('park').pin(-150, 8, 14, 24, 10, 20); knurlPin(b, -150, 8, 24, 10); b.pin(-206, -40, 14, 22, 8);
  b.mat('bright').rod([-212, 0, 0], [-232, 0, 0], 5).rod([-212, -60, 0], [-232, -60, 0], 5); b.mat('polyT').ext(P(b, [-222, -96, 3], [-230, -96, 3], [-230, 24, 3], [-222, 24, 3]), 36, { bev: 2 }); b.mat('rubber').ext(P(b, [-230, -98, 4], [-246, -92, 8], [-243, 18, 10], [-230, 26, 4]), 38, { bev: 4 }); b.mat('alu').rail(-205, -160, 92, 'b');
});
function knurlPin(b: WB, x: number, y: number, z: number, r: number): void { if (b.hi) b.at(x, y, 0, { ry: -Math.PI / 2 }, () => knurl(b, z - 9, z - 1, r, 18, 1.8)); }
part('ar_st_skel', b => { b.mat('alu').cyl(-206, -58, 17.4, { seg: 24 }); b.mat('void'); if (b.hi) for (let i = 0; i < 5; i++) for (const z of [17.2, -17.2]) b.ext(slot(-88 - i * 26, -68 - i * 26, 0, 5), .8, { z, bev: 0 }); b.mat('alu').ext(P(b, [-64, -12], [-74, -30, 6], [-198, -112, 6], [-216, -112, 4], [-216, 17, 4], [-200, 17]), 13, { bev: 2, holes: [P(b, [-96, -26, 6], [-198, -92, 6], [-202, -26, 6]), P(b, [-150, -17, 3], [-202, -17, 3], [-202, -21, 2], [-150, -21, 2])] }); b.mat('rubber').ext(P(b, [-215, -115, 3], [-226, -112, 4], [-224, 17, 5], [-215, 20, 3]), 28, { bev: 3 }); b.mat('park').pin(-80, -20, -9, 9, 3); });

part('ar_gr_a2', b => { b.mat('poly'); grip(b, 0, 2, -40, -92, [[0, 46, 24, 2, 4], [.15, 44, 26, 0, 3.2], [.42, 45, 29, 1, 2.8], [.5, 48, 29, 3, 2.8], [.6, 44, 29, 1, 2.8], [.88, 47, 30, 1, 3], [1, 47, 29, 1, 3.4]]); b.ext(P(b, [-14, -2], [-34, -6, 6], [-39, 8, 3], [-24, 12]), 20, { bev: 3 }); if (b.hi) for (let i = 0; i < 9; i++) b.at(-43 - i * .8, -18 - i * 8, 0, { rz: -.42 }, () => b.box(0, 2.6, -2, 2, -10, 10, .8)); });
part('ar_gr_ergo', b => { b.mat('rubber'); grip(b, 0, 2, -34, -98, [[0, 48, 25, 2, 3.6], [.12, 47, 29, 0, 3], [.3, 43, 33, 1], [.45, 47, 34, 3], [.6, 43, 34, 1], [.75, 47, 33, 3], [.9, 46, 33, 2], [1, 54, 34, 4, 3]]); b.ext(P(b, [-14, 0], [-38, -8, 8], [-46, 10, 4], [-26, 13]), 24, { bev: 5 }); b.mat('polyD').at(-37, -99, 0, { rz: .33 }, () => b.box(-24, 26, -4, 0, -15, 15, 2)); });

part('ar_hg_poly', b => { // deltahalka + oval kundak
  b.mat('alu').cyl(0, 7, 25, { r2: 23 }); b.mat('poly').loft([{ x: 6, y: 0, w: 50, h: 52, n: 2.6 }, { x: 14, y: -1, w: 58, h: 60, n: 2.6 }, { x: 60, y: -1, w: 55, h: 57, n: 2.6 }, { x: 140, y: 0, w: 47, h: 49, n: 2.5 }, { x: 153, y: 0, w: 43, h: 44, n: 2.4 }]); b.mat('park').cyl(151, 156, 20.5);
  if (b.hi) { b.mat('poly'); for (let i = 0; i < 9; i++) { const x = 28 + i * 13, k = 1 - i * .021; b.loft([{ x: x - 3.4, y: -1, w: 56.5 * k, h: 58.5 * k, n: 2.6 }, { x: x - 1.5, y: -1, w: 60.5 * k, h: 62 * k, n: 2.6 }, { x: x + 1.5, y: -1, w: 60.2 * k, h: 61.8 * k, n: 2.6 }, { x: x + 3.4, y: -1, w: 56 * k, h: 58 * k, n: 2.6 }], { sub: 1 }); } b.mat('void'); for (let i = 0; i < 6; i++) for (const s of [1, -1]) b.at(33.5 + i * 19, 0, 0, { rx: s > 0 ? 0 : Math.PI }, () => b.box(-2, 6, 24, 29.4 - i * .9 - (s < 0 ? -.8 : 1.2), -2.4, 2.4, 0)); }
}, { hold: [85, -30, 0] });
part('ar_hg_quad', b => { b.mat('alu').xs(oct(37, -18, 23, 8), 0, 152, { bev: 1.2 }); b.rail(4, 150, 22, 't').rail(4, 150, 17.5, 'b').rail(4, 150, 18, 'r').rail(4, 150, 18, 'l'); b.mat('void'); if (b.hi) for (let i = 0; i < 6; i++) for (const a of [.78, 2.36, 3.93, 5.5]) b.at(16 + i * 24, 2, 0, { rx: a }, () => b.at(0, 0, 0, { rx: Math.PI / 2 }, () => b.ext(slot(-8, 8, 0, 3), .6, { z: a > 2 && a < 5 ? 21.3 : 21.6, bev: 0 }))); b.mat('park').cyl(-1, 5, 22); }, { hold: [80, -30, 0], s: () => ({ under: { pos: [92, -26.5, 0], dir: [0, -1, 0], d: 85 }, side: { pos: [116, 0, 27], dir: [.35, .2, .9], d: 90 } }) });
part('ar_hg_mlok', (b, L) => {
  const w = b.hi ? 2.6 : 3, sl: [number, number][][] = []; const n = Math.max(2, Math.floor((L - 34) / 46)); for (let i = 0; i < n; i++) sl.push(slot(L - 22 - (i + 1) * 46 + 8, L - 22 - i * 46, 0, 4.4, 5));
  b.mat('alu'); for (const s of [1, -1]) b.ext(rect(0, L, -12, 12), w, { z: s * 20.5, bev: .3, holes: sl }); // yan yüzler
  b.at(0, 0, 0, { rx: Math.PI / 2 }, () => b.ext(rect(0, L, -9, 9), w, { z: 24, bev: .3, holes: sl })); for (const s of [1, -1]) { b.xs([[s * 21.8, -12], [s * 9, -25.3], [s * 9, -22.6], [s * 19.2, -12]], 0, L, { bev: .2 }).xs([[s * 21.8, 12], [s * 9, 25], [s * 9, 22], [s * 19.2, 12]], 0, L, { bev: .2 }); }
  b.box(0, L, 21, 24, -10, 10, .3).rail(2, L - 2, 22, 't'); b.mat('void').cyl(1, L - 1.5, 18.6, { seg: 12, open: true }); b.mat('alu').cyl(-1, 14, 19.5); b.mat('park'); for (const s of [1, -1]) for (const x of [7, 18]) b.screw(x, 3, s * 22, 3); b.mat('alu').rail(L * .55 - 32, L * .55 + 32, 24.5, 'b').rail(L * .72 - 20, L * .72 + 20, 20.5, 'r');
}, { v0: 300, vary: g => { const l = { ar_b105: 267, ar_b18: 457, ar_b300: 229 }[g.parts.barrel?.id ?? ''] ?? 368; return Math.min(l - 72, 340); }, hold: [120, -28, 0], s: L => ({ under: { pos: [L * .55, -33.5, 0], dir: [0, -1, 0], d: 85 }, side: { pos: [L * .72, 0, 29.5], dir: [.35, .2, .9], d: 90 } }) });

const stanag = (len: number, bend: number, m: MatName) => (b: WB) => mag(b, m, { w: 61, d: 22.5, len, a0: .1, bend, up: 62, base: 6, ribs: [[.03, .93, 9], [.03, .93, 24]] });
part('ar_mag20', stanag(52, .02, 'parkG')); part('ar_mag30', stanag(112, .26, 'parkG'));
part('ar_mag300', b => { stanag(112, .26, 'polyT')(b); if (b.hi) b.mat('white').ext(strip(b, 0, 0, .1, .26, 112, 40, .3, .42), 25.4, { bev: .2 }); });
part('ar_mag60', b => { mag(b, 'polyG', { w: 61, d: 22.5, len: 26, a0: .08, up: 62, base: 1, brass: true }); b.mat('polyG').at(2, -18, 0, {}, () => { b.xs([[-11, 0], [11, 0], [21, -26], [-21, -26]], -31, 31, { bev: 2 }); b.at(0, -22, 0, {}, () => mag(b, 'polyG', { w: 62, d: 42, len: 98, a0: .1, bend: .22, up: 2, base: 8, ribs: [[.05, .92, 8], [.05, .92, 26]], brass: false })); }); });
export { rect, circ };
