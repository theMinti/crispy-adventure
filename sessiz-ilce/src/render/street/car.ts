// Kutu gövdeli araç kurucusu: tek tanımdan (profil + kabin + donanım) gövde, cam, iç silueti, jant ve hasar varyantı üretir.
// Önü +X, sürücü -Z (soldan direksiyon). Bütün siluetler özgün; marka ve logo yok.
import { Kit, K, KG, C, arc, mix, type V2, type V3 } from './kit';
import { CELLS, type Cell } from './atlas';

/** Hasar/duruş varyantı. door: açık kapılar (bit: 1 sol ön, 2 sağ ön, 4 sol arka, 8 sağ arka) */
export interface Var { i: number; door: number; hood: boolean; trunk: boolean; flat: number /*-1 yok, 0 sol ön,1 sağ ön,2 sol arka,3 sağ arka*/; miss: number /*eksik cam oranı*/; load: number }
export const VARS: Var[] = [
  { i: 0, door: 0, hood: false, trunk: false, flat: -1, miss: 0, load: 0 }, { i: 1, door: 1, hood: false, trunk: false, flat: 3, miss: .2, load: 1 }, { i: 2, door: 0, hood: true, trunk: true, flat: -1, miss: .1, load: 0 }, { i: 3, door: 6, hood: false, trunk: false, flat: 0, miss: .45, load: 2 },
];
export interface Cabin { yB: number; yT: number /*cam üstü*/; yR: number /*tavan*/; f0: number; f1: number; r0: number; r1: number; wB: number; wT: number; posts: [number, number][] /*0..1 oran, yarı genişlik*/; solid?: number[] /*panel olan yan bölmeler*/; rear?: 'glass' | 'panel' | 'split'; roof?: number /*0 boya, 1 ayrı renk*/; roofCol?: number; seats?: number[] /*x*/; bench?: number[]; inner?: number }
export interface CarSpec {
  L: number; W: number; yS: number; top: V2[] /*burun altından kuyruk altına üst hat*/; wr: number; ww: number; xF: number; xR: number; arch?: number; cab: Cabin; doors: [number, number][] /*x ön menteşe, x arka*/; rim?: 'steel' | 'cap' | 'dark'; trim?: number | null; own?: number /*0 örnek rengi, 1 sabit*/; col?: number;
  hood?: [number, number, number, number] /*x0,y0 (cam dibi), x1,y1 (burun)*/; trunk?: [number, number, number, number];
}
const FR = (x: number) => Math.max(0, Math.min(1, (x + 8) / 16)); // çamurluk sınırı kodu
export const paint = (k: Kit, xDoor = -99, bias = 0, own = 0): Kit => k.k(K.paint, xDoor < -50 ? 0 : FR(xDoor), bias, own);

/** Lastik + jant. z: tekerlek merkezi, s: dış yön (±1). flat: patlak */
export function wheel(k: Kit, x: number, z: number, r: number, w: number, s: number, o: { rim?: CarSpec['rim']; flat?: boolean; seg?: number; bare?: boolean } = {}): void {
  const seg = o.seg ?? 16, y = o.flat ? r * .86 : r, sq = o.flat ? .86 : 1; if (!o.bare) {
    k.k(K.tyre).push(x, y, z); k.cz(r, w * .74, seg, 0, 0, 0, { c: C.rubber, sz: sq }); // sz: yerel z → dönmeden önce Z = silindirde y/z karışmasın diye hafif basıklık yeterli
    k.cz(r * .88, w * .13, seg, 0, 0, s * w * .43, { c: 0x232324, r2: undefined }); if (o.flat) k.box(r * 1.35, r * .16, w * 1.3, 0, -y + r * .08, 0, { c: C.rubber }); k.pop(); }
  k.k(K.iron, 0, .22, 0).push(x, y, z + s * w * .5); const c = o.rim === 'dark' ? 0x33352c : o.rim === 'cap' ? C.chrome : 0x6a6c6a;
  k.cz(r * .62, .02, seg, 0, 0, -s * .004, { c: 0x2a2a2a, rough: .8 }).cz(r * .5, .03, 12, 0, 0, s * .004, { c, rough: .5, metal: .4 }).cz(r * (o.rim === 'cap' ? .34 : .2), .05, 8, 0, 0, s * .012, { c, rough: .4, metal: .5 });
  if (o.rim !== 'cap') for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .3; k.box(r * .1, r * .1, .012, Math.cos(a) * r * .36, Math.sin(a) * r * .36, s * .02, { c: 0x141414, rz: a }); } k.pop();
}
/** Yan cam/arka cam: dörtgen. miss ise kenarda kırık parçalar kalır. */
export function pane(k: Kit, a: V3, b: V3, c: V3, d: V3, id: number, o: { miss?: boolean; screen?: boolean; tint?: number } = {}): void {
  const g = k.glass.k(KG.glass, (id * 37 % 101) / 101, o.screen ? 1 : 0), col = { c: o.tint ?? 0x1d2624, rough: .14 }; if (!o.miss) { g.quad(a, b, c, d, col); return; }
  const P = (u: number, v: number): V3 => [0, 1, 2].map(i => mix(mix(a[i], b[i], u), mix(d[i], c[i], u), v)) as V3; const sh = [[0, 0, .22, 0, .03, .3], [.2, 0, .45, 0, .34, .16], [.45, 0, .8, 0, .7, .2], [.8, 0, 1, 0, 1, .42], [1, 1, .8, 1, 1, .7], [0, 1, 0, .72, .16, 1], [.4, 1, .3, .86, .6, 1]];
  for (const s of sh) g.tris([P(s[0], s[1]), P(s[2], s[3]), P(s[4], s[5])], [[.02, .02], [.05, .02], [.03, .05]], col);
}
export function seat(k: Kit, x: number, y: number, z: number, c: number = C.seat, w = .46): void { k.k(K.gen); k.box(.13, .56, w, x - .02, y + .22, z, { c, rz: .16, rough: .95, taper: [.8, .86] }).box(.1, .15, w * .5, x - .1, y + .56, z, { c, rz: .16, rough: .95 }); }

/** Kabin (direkler, camlar, tavan, koltuklar) */
export function cabin(k: Kit, c: Cabin, v: Var, own = 0, idBase = 0, skipDoor: [number, number][] = []): void {
  const xb = (s: number) => mix(c.f0, c.r0, s), xt = (s: number) => mix(c.f1, c.r1, s), H = c.yT - c.yB; const pc = own ? { c: c.roofCol ?? C.white } : {}; const inn = c.inner ?? .055;
  const rnd = (i: number) => ((Math.sin((i + 1) * 12.9898 + v.i * 78.233) * 43758.5453) % 1 + 1) % 1;
  for (const s of [-1, 1]) {
    c.posts.forEach(([f, hw], i) => { paint(k, -99, .1, own); const a = i === 0 ? 0 : i === c.posts.length - 1 ? -2 * hw : -hw; const x0 = xb(f) + (i === 0 ? 0 : i === c.posts.length - 1 ? 2 * hw : hw), x1 = xt(f) + (i === 0 ? 0 : i === c.posts.length - 1 ? 2 * hw : hw); void a; const w2 = 2 * hw, z0 = s * c.wB, z1 = s * c.wT;
      k.hexa([[x0, c.yB, z0], [x0 - w2, c.yB, z0], [x0 - w2, c.yB, z0 - s * inn], [x0, c.yB, z0 - s * inn]], [[x1, c.yT + .01, z1], [x1 - w2, c.yT + .01, z1], [x1 - w2, c.yT + .01, z1 - s * inn], [x1, c.yT + .01, z1 - s * inn]], { rough: .5, ...pc }); });
    for (let i = 0; i < c.posts.length - 1; i++) { const A = c.posts[i], B = c.posts[i + 1], a0 = xb(A[0]) - (i === 0 ? 2 : 1) * A[1], a1 = xt(A[0]) - (i === 0 ? 2 : 1) * A[1], b0 = xb(B[0]) + (i + 2 === c.posts.length ? 2 : 1) * B[1], b1 = xt(B[0]) + (i + 2 === c.posts.length ? 2 : 1) * B[1];
      const e = -s * .018, z0 = s * c.wB + e, z1 = s * c.wT + e; const L: V3[] = [[a0, c.yB, z0], [b0, c.yB, z0], [b1, c.yT, z1], [a1, c.yT, z1]]; const Q = s > 0 ? [L[1], L[0], L[3], L[2]] : L;
      const mid = (a0 + b0) / 2, op = skipDoor.some(d => d[1] === s && Math.abs(d[0] - mid) < .3); if (op) continue;
      if (c.solid?.includes(i)) { paint(k, -99, .05, own); k.quad(Q[0], Q[1], Q[2], Q[3], { rough: .5, ...pc }); } else pane(k, Q[0], Q[1], Q[2], Q[3], idBase + i * 2 + (s > 0 ? 1 : 0), { miss: rnd(i * 3 + s + idBase) < v.miss });
    }
    k.k(K.gen).beam([c.f0 - .06, c.yB + .012, s * (c.wB + .004)], [c.r0 + .06, c.yB + .012, s * (c.wB + .004)], .013, 4, { c: C.black }); // cam fitili
  }
  const wb = c.wB - inn, wt = c.wT - inn; pane(k, [c.f0 - .01, c.yB, wb], [c.f0 - .01, c.yB, -wb], [c.f1 - .01, c.yT, -wt], [c.f1 - .01, c.yT, wt], idBase + 40, { screen: true, miss: v.i === 3 });
  k.k(K.gen).beam([c.f0 + .005, c.yB + .02, .06], [mix(c.f0, c.f1, .62) + .015, mix(c.yB, c.yT, .62), .34], .009, 4, { c: C.black }).beam([c.f0 + .005, c.yB + .02, -wb * .72], [mix(c.f0, c.f1, .55) + .015, mix(c.yB, c.yT, .55), -wb * .38], .009, 4, { c: C.black });
  if (c.rear !== 'panel') pane(k, [c.r0 + .01, c.yB, -wb], [c.r0 + .01, c.yB, wb], [c.r1 + .01, c.yT, wt], [c.r1 + .01, c.yT, -wt], idBase + 41, { miss: rnd(77) < v.miss * .8 });
  else { paint(k, -99, .1, own); k.quad([c.r0, c.yB, -wb], [c.r0, c.yB, wb], [c.r1, c.yT, wt], [c.r1, c.yT, -wt], { rough: .5, ...pc }); }
  // tavan: alt halka + pahlı üst
  paint(k, -99, .02, own); const e = .03, r = Math.min(.14, (c.yR - c.yT) * 1.6), ym = mix(c.yT, c.yR, .45); const ring = (y: number, d: number): V3[] => [[c.f1 + e - d, y, -c.wT - .01 + d], [c.f1 + e - d, y, c.wT + .01 - d], [c.r1 - e + d, y, c.wT + .01 - d], [c.r1 - e + d, y, -c.wT - .01 + d]];
  k.hexa(ring(c.yT, 0), ring(ym, 0), { rough: .5, ...pc }).hexa(ring(ym, 0), ring(c.yR, r), { rough: .5, ...pc });
  // iç: karanlık taban, gösterge, direksiyon, koltuk
  k.k(K.gen); const L = c.f0 - c.r0; k.box(L - .12, .02, c.wB * 2 - .1, (c.f0 + c.r0) / 2, c.yB + .004, 0, { c: 0x0d0d0d, rough: 1 }); k.box(.2, .1, c.wB * 2 - .16, c.f0 - .2, c.yB + .04, 0, { c: 0x1e1c19, rough: .9 });
  k.push(c.f0 - .42, c.yB + .1, -c.wB * .48, 0, 0, .5); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, b = (i + 1) / 8 * 6.283; k.beam([0, Math.cos(a) * .17, Math.sin(a) * .17], [0, Math.cos(b) * .17, Math.sin(b) * .17], .014, 4, { c: C.black }); } k.pop();
  for (const x of c.seats ?? []) for (const s of [-1, 1]) seat(k, x, c.yB - .12, s * c.wB * .48, own ? C.seat : C.seatBr, Math.min(.5, c.wB * .62)); for (const x of c.bench ?? []) { k.k(K.gen).box(.16, .44, c.wB * 1.62, x, c.yB + .06, 0, { c: own ? C.seat : C.seatBr, rz: .2, rough: .95 }); }
}

/** Gövde alt kabuğu: üst hat + çamurluk oyukları */
export function shell(k: Kit, s: CarSpec, o: { bevel?: number; w?: number } = {}): void {
  const ar = s.arch ?? s.wr + .055, ay = s.wr + .015, h = Math.asin(Math.min(.95, Math.max(-.9, (s.yS - ay) / ar))) * 180 / Math.PI; const bot: V2[] = [...arc(s.xR, ay, ar, 180 - h, h, 8), ...arc(s.xF, ay, ar, 180 - h, h, 8)]; const B = o.bevel ?? .045;
  const pts = [...s.top, ...bot]; paint(k, s.doors[0]?.[0] ?? -99, 0, s.own ?? 0); k.slab(pts, o.w ?? s.W, B, 0, 0, 0, { rough: .45, ...(s.col !== undefined ? { c: s.col } : { c: 0xffffff }) });
  k.k(K.gen).box(s.L * .8, .16, s.W - s.ww * 2 - .16, 0, s.yS + .02, 0, { c: 0x121110, rough: 1 }); for (const x of [s.xF, s.xR]) k.box(ar * 2 + .02, ar + .02, s.W - s.ww * 2 - .14, x, s.wr + ar * .5 - .02, 0, { c: 0x0c0c0c, rough: 1 });
}
export const strip2 = (k: Kit, x0: number, y0: number, x1: number, y1: number, z: number): Kit => k.k(K.gen).beam([x0, y0, z], [x1, y1, z], .008, 4, { c: 0x151413, rough: 1 }) as Kit;
const strip = (k: Kit, x0: number, y0: number, x1: number, y1: number, z: number, t = .008, c = 0x151413) => k.beam([x0, y0, z], [x1, y1, z], t, 4, { c, rough: 1 });

/** Tam araç (binek, hafif ticari) */
export function car(k: Kit, s: CarSpec, v: Var, x: { front?: (k: Kit) => void; rear?: (k: Kit) => void; after?: (k: Kit) => void } = {}): void {
  const hw = s.W / 2, own = s.own ?? 0, pc = own ? { c: s.col ?? C.white } : { c: 0xffffff }; k.contact(s.L * .94, s.W * .96, .85); const f = v.flat; const roll = f < 0 ? 0 : (f & 1 ? 1 : -1) * .016, pit = f < 0 ? 0 : (f < 2 ? -1 : 1) * .01;
  for (const [i, wx, sd] of [[0, s.xF, -1], [1, s.xF, 1], [2, s.xR, -1], [3, s.xR, 1]] as const) wheel(k, wx, sd * (hw - s.ww / 2 - .035), s.wr, s.ww, sd, { rim: s.rim, flat: f === i });
  k.push(0, f < 0 ? 0 : -.02, 0, 0, roll, pit); shell(k, s);
  // kapılar
  const open: [number, number][] = []; const yTop = s.cab.yB, yLo = s.yS + .1; s.doors.forEach(([a, b], i) => { for (const sd of [-1, 1]) { const bit = 1 << (i * 2 + (sd > 0 ? 1 : 0)); const z = sd * (hw + .001); k.k(K.gen);
    if (v.door & bit) { open.push([(a + b) / 2, sd]); k.box(a - b - .02, yTop - yLo, .02, (a + b) / 2, (yTop + yLo) / 2, sd * (hw - .006), { c: 0x0b0a09, rough: 1 }).box((a - b) * .55, .1, .03, (a + b) / 2 - .1, yLo + .24, sd * (hw - .004), { c: C.seat });
      const w = a - b - .03, h = yTop - yLo; k.push(a - .01, 0, sd * (hw - .02), sd * (i ? 1.05 : .95)); paint(k, -99, .15, own); k.bbox(w, h, .07, -w / 2, yLo + h / 2, 0, .02, { ...pc, rough: .45 }); k.k(K.gen).box(w * .86, h * .72, .012, -w / 2, yLo + h * .55, -sd * .038, { c: C.seatBr, rough: 1 }).box(.22, .05, .05, -w * .55, yLo + h * .7, -sd * .05, { c: C.black });
      paint(k, -99, 0, own); const H = s.cab.yT - yTop - .02; k.beam([-.03, yTop, 0], [-.03 + (s.cab.f1 - s.cab.f0) * (i ? 0 : .55), yTop + H, -sd * .05], .018, 4, pc).beam([-w + .02, yTop, 0], [-w + .02, yTop + H, -sd * .05], .018, 4, pc).beam([-.03 + (s.cab.f1 - s.cab.f0) * (i ? 0 : .55), yTop + H, -sd * .05], [-w + .02, yTop + H, -sd * .05], .018, 4, pc); k.pop();
    } else { strip(k, a, yLo, a, yTop, z); strip(k, b, yLo, b, yTop, z); strip(k, a, yLo, b, yLo, z); } k.k(K.gen); if (!(v.door & bit)) k.box(.13, .028, .03, b + .14, yTop - .1, sd * (hw + .012), { c: C.chrome, rough: .35, metal: .6 }); } });
  if (s.trim !== null) { const y = s.trim ?? (s.yS + yTop) / 2 + .02; k.k(K.gen); for (const sd of [-1, 1]) for (const [a, b] of [[s.L / 2 - .1, s.xF + s.wr + .08], [s.xF - s.wr - .08, s.xR + s.wr + .08], [s.xR - s.wr - .08, -s.L / 2 + .08]]) if (a - b > .1) k.box(a - b, .035, .016, (a + b) / 2, y, sd * (hw + .006), { c: C.black, rough: .7 }); }
  // kaput / bagaj
  const lid = (q: [number, number, number, number], op: boolean, rear: boolean) => { const [x0, y0, x1, y1] = q, len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, Math.abs(x1 - x0)), w = s.W - .16; k.k(K.gen);
    if (op) { k.push(x0, y0, 0, rear ? Math.PI : 0, 0, a); k.box(len - .06, .02, w - .06, len / 2, .004, 0, { c: 0x0b0b0b, rough: 1 }); if (!rear) { k.k(K.iron, 0, .5).box(len * .4, .1, w * .32, len * .45, .03, .05, { c: 0x44443f }).cx(.07, .3, 8, len * .45, .09, .05, { c: 0x2a2a2a }).box(.2, .13, .16, len * .25, .04, w * .34, { c: 0x202020 }).box(.05, .1, w * .7, len * .86, .03, 0, { c: 0x2b2b2b }); } else k.k(K.tyre).cyl(.27, .27, .1, 12, len * .45, .03, .1, { c: C.rubber }).k(K.gen).box(.3, .2, .35, len * .5, .06, -.4, { c: C.seatBr });
      k.push(0, .01, 0, 0, 0, rear ? 1.15 : .92); paint(k, -99, .1, own); k.bbox(len, .035, w, len / 2, .02, 0, .012, { ...pc, rough: .45 }); k.k(K.gen).box(len * .86, .01, w * .86, len / 2, -.004, 0, { c: 0x1a1917 }); k.pop(); k.pop(); }
    else { for (const sd of [-1, 1]) k.beam([x0, y0 + .001, sd * w / 2], [x1, y1 + .001, sd * w / 2], .007, 4, { c: 0x151413 }); k.beam([x0, y0 + .001, -w / 2], [x0, y0 + .001, w / 2], .008, 4, { c: 0x151413 }); if (!rear) for (const sd of [-1, 1]) k.beam([x0 - .05 + .0, y0 + .002, sd * w * .24], [x1, y1 + .002, sd * w * .2], .006, 4, { c: 0x3a3834 }); } };
  if (s.hood) lid(s.hood, v.hood, false); if (s.trunk) lid(s.trunk, v.trunk, true);
  cabin(k, s.cab, v, own, 0, open);
  // aynalar
  k.k(K.gen); for (const sd of [-1, 1]) if (!(v.i === 3 && sd > 0)) k.box(.07, .11, .17, s.cab.f0 - .16, s.cab.yB + .09, sd * (hw + .1), { c: C.black }).beam([s.cab.f0 - .14, s.cab.yB + .03, sd * (hw - .02)], [s.cab.f0 - .15, s.cab.yB + .07, sd * (hw + .06)], .014, 4, { c: C.black });
  x.front?.(k); x.rear?.(k); x.after?.(k); k.pop();
}
// ---------- ön/arka yüz takımları ----------
export function lamp(k: Kit, x: number, y: number, z: number, w: number, h: number, dir: number, kind: 'head' | 'round' | 'tail' | 'amber' | 'rev'): void {
  const c = { head: 0xbfc0b4, round: 0xc4c4b8, tail: C.tail, amber: C.amber, rev: 0xa8a69a }[kind]; k.k(K.gen); if (kind === 'round') { k.cx(h / 2 + .022, .05, 14, x - dir * .012, y, z, { c: C.chrome, rough: .35, metal: .6 }); k.k(K.lens).cx(h / 2, .05, 14, x + dir * .004, y, z, { c, rough: .2 }); return; }
  if (kind === 'head') k.box(.05, h + .035, w + .035, x - dir * .012, y, z, { c: C.black }); k.k(kind === 'amber' ? K.blink : K.lens).box(.05, h, w, x, y, z, { c, rough: .2 }); if (kind === 'head') k.k(K.gen).box(.052, .012, w * .9, x, y, z, { c: 0x8a8a80 });
}
export function grille(k: Kit, x: number, y: number, w: number, h: number, n: number, o: { c?: number; vert?: boolean; dir?: number } = {}): void { k.k(K.gen).box(.04, h, w, x, y, 0, { c: 0x0e0e0e, rough: 1 }); for (let i = 0; i < n; i++) { const t = (i + .5) / n - .5; if (o.vert) k.box(.05, h, .02, x + (o.dir ?? 1) * .006, y, t * w, { c: o.c ?? C.plastic, rough: .5 }); else k.box(.05, h / n * .42, w, x + (o.dir ?? 1) * .006, y + t * h, 0, { c: o.c ?? C.plastic, rough: .5 }); } }
export function bumper(k: Kit, x: number, y: number, w: number, dir: number, o: { h?: number; c?: number; metal?: boolean; plate?: number; wrap?: number } = {}): void {
  const h = o.h ?? .13, c = o.c ?? (o.metal ? C.chrome : C.plastic); k.k(o.metal ? K.iron : K.gen, 0, .15); k.bbox(.1, h, w, x, y, 0, .025, { c, rough: o.metal ? .35 : .8, metal: o.metal ? .5 : 0 }); for (const s of [-1, 1]) k.box(o.wrap ?? .32, h * .9, .05, x - dir * (o.wrap ?? .32) / 2, y, s * (w / 2 - .01), { c, rough: o.metal ? .35 : .8, metal: o.metal ? .5 : 0 }).k(K.gen).box(.03, h * 1.25, .05, x + dir * .045, y, s * w * .3, { c: C.black }).k(o.metal ? K.iron : K.gen, 0, .15);
  if (o.plate !== undefined) k.decal((CELLS as unknown as Record<string, Cell>)['pl' + o.plate], .5, .115, x + dir * .056, y, 0, dir > 0 ? 0 : Math.PI);
}
export function roofRack(k: Kit, x0: number, x1: number, w: number, y: number, load: number): void { // tavan bagajı + yük
  k.k(K.iron, 0, .3); for (const s of [-1, 1]) { k.beam([x0, y + .09, s * w / 2], [x1, y + .09, s * w / 2], .014, 4, { c: C.steel }); for (const x of [x0, (x0 + x1) / 2, x1]) k.beam([x, y - .02, s * w / 2], [x, y + .09, s * w / 2], .013, 4, { c: C.steel }); } const n = Math.max(3, Math.round((x0 - x1) / .22)); for (let i = 0; i <= n; i++) { const x = mix(x0, x1, i / n); k.beam([x, y + .08, -w / 2], [x, y + .08, w / 2], .01, 4, { c: C.steel }); } if (!load) return; const L = x0 - x1, m = (x0 + x1) / 2;
  k.k(K.gen); k.bbox(L * .42, .22, w * .55, m + L * .22, y + .2, -w * .14, .03, { c: 0x5a3a2a, rough: .9, ry: .08 }).bbox(L * .3, .17, w * .4, m + L * .18, y + .39, -w * .1, .03, { c: 0x3f4a3c, rough: .9, ry: -.1 }).ball(.24, 1, m - L * .22, y + .24, -w * .2, { c: C.burlap, jitter: .04, sy: .75, sx: 1.2 }).ball(.22, 1, m - L * .2, y + .23, w * .22, { c: 0x6e6148, jitter: .04, sy: .8 }).cz(.12, w * .8, 9, m - L * .42, y + .2, 0, { c: 0x6a3a34 });
  for (const x of [m + L * .32, m + L * .08, m - L * .22]) k.beam([x, y + .1, -w / 2], [x + .03, y + .5 - Math.abs(x - m) * .1, -w * .1], .008, 3, { c: C.burlap }).beam([x + .03, y + .5 - Math.abs(x - m) * .1, -w * .1], [x, y + .1, w / 2], .008, 3, { c: C.burlap });
}
/** Işık çubuğu (mavi/kırmızı mercek; alarm çalınca yanıp söner) */
export function lightBar(k: Kit, x: number, y: number, w: number, a = 0x2c4468, b = 0x6e1a14): void { k.k(K.gen).box(.2, .05, w, x, y + .03, 0, { c: C.black }); for (const s of [-1, 1]) k.k(K.blink, 0, 0, 1).box(.17, .12, w * .4, x, y + .11, s * w * .27, { c: s < 0 ? a : b, rough: .2, taper: [.75, .95] }); k.k(K.gen).box(.15, .1, w * .12, x, y + .1, 0, { c: 0x9a9a92 }); }
