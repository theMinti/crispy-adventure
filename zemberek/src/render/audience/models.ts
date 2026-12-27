// Seyirci modelleri (özgün, prosedürel). Bütün türler TEK dokuya pişirilir; köşe gölgelendiricisi türü örnek özniteliğinden seçip çeker (vertex pulling),
// böylece on tür tek çizim çağrısına sığar. Parça uzayları figure.ts içindeki iskeletle eşleşir.
import * as THREE from 'three';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { PAL } from '../shared/stage';

/** İskelet parçaları (gölgelendirici ile aynı numaralar) */
export const P = { lower: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, hat: 7, prop: 8, key: 9, eye: 10 } as const;
type Part = (typeof P)[keyof typeof P];
/** Örnek rengi yuvası: 0 sabit, 1 kumaş, 2 aksan, 3 ten/kürk */
type Tint = 0 | 1 | 2 | 3;
export const KINDS = ['bey', 'fesli', 'hanim', 'nine', 'cocuk', 'tilki', 'baykus', 'kedi', 'ayi', 'tavsan'] as const;
export type Kind = (typeof KINDS)[number];

const W = 0xffffff, INK = 0x15100f, PINK = 0xd9705f, IV = PAL.ivory, BR = PAL.brass;
const VEL: PrimOpts = { rough: .9, paint: 2 }, PORC: PrimOpts = { rough: .3, paint: 3 }, GLOSS: PrimOpts = { rough: .12 }, METAL: PrimOpts = { c: BR, rough: .28, metal: 1 };
const sph = (r: number, w: number, h: number, th = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, th);
const lathe = (p: [number, number][], seg: number) => new THREE.LatheGeometry(p.map(a => new THREE.Vector2(a[0], a[1])), seg);
/** iki yüzlü şerit: orta çizgi + genişlik yönü */
function ribbon(c: [number, number, number][], w: [number, number, number][]): THREE.BufferGeometry {
  const pos: number[] = []; const tri = (a: number[], b: number[], d: number[]) => { pos.push(...a, ...b, ...d, ...a, ...d, ...b); };
  for (let i = 0; i < c.length - 1; i++) { const s = (k: number, e: number) => [c[k][0] + w[k][0] * e, c[k][1] + w[k][1] * e, c[k][2] + w[k][2] * e]; const a = s(i, -1), b = s(i, 1), d = s(i + 1, 1), f = s(i + 1, -1); tri(a, b, d); tri(a, d, f); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

class Fig {
  layers: { part: Part; tint: Tint; b: GeoBuilder }[] = [];
  readonly hi: boolean; readonly lo: boolean;
  constructor(lod: number) { this.hi = lod === 0; this.lo = lod === 2; }
  on(part: Part, tint: Tint = 0): GeoBuilder { let l = this.layers.find(l => l.part === part && l.tint === tint); if (!l) this.layers.push(l = { part, tint, b: new GeoBuilder().set({ c: W, rough: .6 }) }); return l.b; }
  ball(part: Part, tint: Tint, r: number, x: number, y: number, z: number, o: PrimOpts = {}, big = 1): void { const h = this.hi, l = this.lo; if (l && r * Math.max(o.sx ?? 1, o.sy ?? 1) < .03) return; this.on(part, tint).add(big === 2 ? sph(r, h ? 16 : l ? 6 : 8, h ? 11 : l ? 4 : 5) : big === 1 ? sph(r, h ? 8 : l ? 3 : 5, h ? 5 : l ? 2 : 3) : sph(r, h ? 6 : l ? 3 : 4, h ? 4 : 2), x, y, z, o); }
}

// ---- gövdeler ----
function limbs(f: Fig, sleeve: Tint, glove: { tint: Tint; o: PrimOpts }, long: boolean): void {
  const n = f.hi ? 7 : f.lo ? 3 : 4;
  for (const [a, b] of [[P.armL, P.foreL], [P.armR, P.foreR]] as [Part, Part][]) {
    f.on(a, sleeve).add(lathe(f.hi ? [[.034, -.27], [.044, -.2], [.05, -.08], [.05, 0], [.03, .04]] : [[.04, -.27], [.05, 0]], n), 0, 0, 0, sleeve === 3 ? PORC : VEL);
    f.on(b, long ? glove.tint : sleeve).add(lathe(f.hi ? [[.028, -.2], [.036, -.1], [.04, 0], [.02, .035]] : [[.03, -.2], [.04, 0]], n), 0, 0, 0, long ? glove.o : VEL);
    if (f.hi) { f.ball(b, 0, .036, 0, 0, 0, METAL, 0); if (!long) f.on(b).cyl(.036, .036, .03, 8, 0, -.2, 0, { c: IV, rough: .6, smooth: true }); }
    // el: ince yassı eldiven + başparmak
    f.ball(b, glove.tint, .043, 0, -.255, 0, { ...glove.o, sx: .5, sy: 1.35, sz: .95 }, f.lo ? 0 : 1);
    if (f.hi) f.ball(b, glove.tint, .017, 0, -.235, .042, { ...glove.o, sy: 1.8, rx: .5 }, 0);
  }
}
function trousers(f: Fig, c: number): void {
  const b = f.on(P.lower), n = f.hi ? 8 : f.lo ? 3 : 5;
  for (const s of [-1, 1]) {
    b.add(lathe(f.hi ? [[.05, -.84], [.05, -.7], [.06, -.5], [.064, -.42], [.068, -.34], [.078, -.18], [.085, -.06], [.07, .04]] : [[.05, -.84], [.064, -.42], [.085, 0]], n), s * .085, 0, 0, { c, rough: .85 });
    if (f.hi) b.add(sph(.055, 8, 5), s * .085, -.845, .04, { c: INK, rough: .15, sz: 1.9, sy: .75 });
  }
}
function skirt(f: Fig, hem: number): void {
  const p: [number, number][] = f.hi ? [[hem, -.86], [hem * .96, -.74], [hem * .86, -.58], [.2, -.45], [.19, -.36], [.18, -.22], [.17, -.1], [.12, .04]] : f.lo ? [[hem, -.86], [.19, -.42], [.15, 0]] : [[hem, -.86], [.2, -.45], [.17, -.08], [.12, .04]];
  f.on(P.lower, 1).add(lathe(p, f.hi ? 14 : f.lo ? 5 : 7), 0, 0, 0, { ...VEL, shade: .35 });
  if (f.hi) f.on(P.lower, 2).add(lathe([[hem + .008, -.87], [hem + .006, -.81]], 16), 0, 0, 0, VEL);
}
function key(f: Fig): void {
  if (f.lo) return; const b = f.on(P.key); if (!f.hi) { b.box(.13, .05, .012, 0, 0, -.08, METAL); return; }
  b.cyl(.012, .012, .09, 6, 0, 0, -.04, { ...METAL, rx: Math.PI / 2, smooth: true }); for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(.032, .011, 4, 8), s * .036, 0, -.085, METAL);
}
function coat(f: Fig, o: { belly?: number; tie?: 'bow' | 'cravat'; vest?: Tint } = {}): void {
  const hi = f.hi, k = o.belly ?? 1;
  const pts: [number, number][] = hi ? [[.12 * k, -.06], [.142 * k, .03], [.148 * k, .14], [.156 * k, .26], [.168, .38], [.165, .46], [.13, .53], [.07, .575], [.045, .6]] : f.lo ? [[.14 * k, 0], [.165, .4], [.045, .6]] : [[.13 * k, -.05], [.15 * k, .16], [.168, .4], [.12, .54], [.045, .6]];
  f.on(P.torso, 1).add(lathe(pts, hi ? 14 : f.lo ? 5 : 7), 0, 0, 0, { ...VEL, sz: .84, shade: .25 });
  for (const s of [-1, 1]) if (hi) f.ball(P.torso, 1, .066, s * .158, .49, 0, VEL);
  // yelek ve kolalı gömlek: gövde üstüne sarılmış ön paneller
  const panel = (t: Tint, a: number, p: [number, number][], q: PrimOpts) => f.on(P.torso, t).add(new THREE.LatheGeometry(p.map(v => new THREE.Vector2(v[0], v[1])), hi ? 5 : 1, -a, a * 2), 0, 0, 0, { sz: .84, ...q });
  if (!f.lo) panel(o.vest ?? 2, .62, hi ? [[.15 * k, .03], [.156 * k, .14], [.164 * k, .26], [.176, .36]] : [[.16 * k, .03], [.178, .37]], { rough: .5, shade: .3 });
  panel(0, hi ? .44 : .55, hi ? [[.17, .3], [.178, .38], [.174, .46], [.138, .535], [.07, .585]] : [[.18, .3], [.18, .42], [.13, .55]], { c: IV, rough: .45 });
  if (hi) {
    for (const s of [-1, 1]) f.on(P.torso, 1).box(.05, .27, .014, s * .078, .4, .134, { c: 0xb8b8b8, rough: .3, rz: s * .24, rx: -.06, ry: s * .42 });
    for (let i = 0; i < 3; i++) f.ball(P.torso, 0, .009, 0, .1 + i * .075, .137 * (k - 1) + .139, METAL, 0);
    f.on(P.torso).cyl(.052, .058, .05, 10, 0, .6, 0, { c: IV, rough: .5, smooth: true });
    if (o.tie === 'cravat') { f.ball(P.torso, 2, .035, 0, .535, .118, { rough: .3, sy: 1.5, sz: .6 }, 0); f.ball(P.torso, 0, .009, 0, .54, .142, { c: 0xffffff, rough: .1 }, 0); }
    else for (const s of [-1, 1]) f.on(P.torso, 2).cyl(.03, .008, .06, 6, s * .032, .565, .098, { rough: .35, rz: -s * Math.PI / 2, sz: .5 });
  } else if (!f.lo) f.on(P.torso, 2).box(.09, .035, .02, 0, .56, .1, { rough: .4 });
  key(f);
}
function gown(f: Fig, skin: PrimOpts, sash = true): void {
  const hi = f.hi;
  f.on(P.torso, 1).add(lathe(hi ? [[.13, -.06], [.118, .04], [.1, .13], [.108, .22], [.134, .32], [.142, .39], [.128, .435]] : f.lo ? [[.11, .1], [.142, .37], [.12, .435]] : [[.13, -.05], [.1, .13], [.142, .37], [.12, .435]], hi ? 14 : f.lo ? 5 : 7), 0, 0, 0, { ...VEL, sz: .84, shade: .2 });
  f.on(P.torso, 3).add(lathe(hi ? [[.125, .42], [.128, .47], [.1, .52], [.05, .56], [.04, .62]] : [[.125, .42], [.1, .52], [.04, .62]], hi ? 14 : f.lo ? 5 : 7), 0, 0, 0, { ...skin, sz: .82 });
  if (hi) {
    f.on(P.torso, 2).add(lathe([[.132, .405], [.15, .425], [.14, .455], [.122, .45]], 16), 0, 0, 0, { rough: .7, sz: .86 });
    for (const s of [-1, 1]) { f.ball(P.torso, 1, .075, s * .15, .47, 0, { ...VEL, sy: .9 }); }
    if (sash) f.on(P.torso, 2).cyl(.105, .106, .05, 14, 0, .12, 0, { rough: .4, sz: .86, smooth: true });
    for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.5; f.ball(P.torso, 0, .011, Math.sin(a) * .082, .535 - Math.cos(a) * .035, Math.cos(a) * .088, { c: IV, rough: .15 }, 0); }
  }
  key(f);
}

// ---- insan başı: merkez (0,.15,0), R=.135 ----
const R = .135, CY = .15; const fz = (x: number, y: number) => Math.sqrt(Math.max(0, R * R - x * x - ((y - CY) / 1.08) ** 2));
function face(f: Fig, skin: PrimOpts, o: { brow: number; stache?: number; lip?: number; lash?: boolean }): void {
  f.ball(P.head, 3, R, 0, CY, 0, { ...skin, sy: 1.08 }, 2);
  if (!f.hi) {
    for (const s of [-1, 1]) f.on(P.eye).add(new THREE.CircleGeometry(.024, f.lo ? 3 : 5), s * .05, .165, fz(.05, .165) + .006, { c: INK, rough: .3, sy: 1.25, ry: s * .3 }), f.on(P.head).add(new THREE.CircleGeometry(.03, f.lo ? 3 : 5), s * .078, .118, fz(.078, .118) + .006, { c: PINK, rough: .5, ry: s * .6 });
    if (o.stache !== undefined) f.on(P.head).add(new THREE.CircleGeometry(.05, 4), 0, .11, .142, { c: o.stache, sy: .3 }); else f.on(P.head).add(new THREE.CircleGeometry(.016, 4), 0, .092, .13, { c: o.lip ?? 0xa83a38 }); return;
  }
  f.ball(P.head, 3, .02, 0, .142, .139, { ...skin, sy: 1.15, sz: 1.3 }, 0);
  for (const s of [-1, 1]) {
    f.ball(P.eye, 0, .025, s * .05, .165, fz(.05, .165) - .008, { c: 0xfbf6ea, rough: .2, sy: 1.25, sz: .6, ry: s * .3 }, 1);
    f.ball(P.eye, 0, .0155, s * .048, .165, fz(.048, .165) + .004, { ...GLOSS, c: 0x1d1512, sy: 1.25, sz: .6 }, 0);
    f.on(P.eye).add(new THREE.CircleGeometry(.0048, 5), s * .048 + .006, .172, fz(.048, .165) + .0145, { c: 0xffffff, rough: .2, emis: .12 });
    const n = 4; const c: [number, number, number][] = [], w: [number, number, number][] = []; for (let i = 0; i <= n; i++) { const u = i / n, x = s * (.022 + u * .056), y = .211 + Math.sin(u * Math.PI) * .01 - u * .013; c.push([x, y, fz(x, y) + .004]); w.push([0, .0065 * Math.sin((u * .8 + .15) * Math.PI), 0]); } f.on(P.head).add(ribbon(c, w), 0, 0, 0, { c: o.brow, rough: .5 });
    if (o.lash) for (let i = 0; i < 3; i++) f.on(P.head).box(.004, .017, .004, s * (.056 + i * .009), .194 - i * .004, fz(.06 + i * .009, .19) + .006, { c: INK, rz: -s * (.35 + i * .3) });
    f.ball(P.head, 0, .031, s * .08, .117, fz(.08, .117) - .003, { c: PINK, rough: .35, sz: .28, ry: s * .65 }, 1);
    f.ball(P.head, 3, .026, s * .134, .15, -.005, { ...skin, sx: .5, sy: 1.3 }, 0);
  }
  if (o.stache !== undefined) for (const s of [-1, 1]) { f.on(P.head).cyl(.004, .019, .075, 6, s * .035, .112, .131, { c: o.stache, rough: .5, rz: -s * (Math.PI / 2 - .12), ry: s * -.35, smooth: true }); f.ball(P.head, 0, .008, s * .073, .124, .118, { c: o.stache, rough: .5 }, 0); }
  f.ball(P.head, 0, .017, 0, .088, fz(0, .088) - .002, { c: o.lip ?? 0xa83a38, rough: .25, sx: 1.25, sy: .55, sz: .5 }, 0);
}
function hair(f: Fig, c: number, tilt = .45, th = .55): void { f.on(P.head).add(sph(R * 1.09, f.hi ? 13 : f.lo ? 5 : 7, f.hi ? 6 : f.lo ? 2 : 3, Math.PI * th), 0, CY, -.004, { c, rough: .55, sy: 1.08, rx: -tilt, paint: .5 }); }
function topHat(f: Fig, x: number, y: number, z: number, s: number, rz = 0): void {
  const n = f.hi ? 14 : f.lo ? 5 : 7; f.on(P.hat, 1).push(x, y, z, 0, -.06, rz, s).add(lathe(f.hi ? [[.104, .006], [.172, -.004], [.178, .006], [.17, .014], [.108, .012], [.1, .1], [.114, .2], [.108, .208], [0, .21]] : f.lo ? [[.17, 0], [.1, .014], [.114, .205], [0, .21]] : [[.17, 0], [.17, .012], [.1, .014], [.114, .205], [0, .21]], n), 0, 0, 0, { c: 0x6a6a70, rough: .3, paint: 2 }).pop();
  f.on(P.hat, 2).push(x, y, z, 0, -.06, rz, s).add(lathe([[.112, .012], [.107, .055]], n), 0, 0, 0, { rough: .35 }).pop();
}
function bowler(f: Fig, x: number, y: number, z: number, s: number, rz = 0): void {
  const n = f.hi ? 14 : f.lo ? 5 : 7; f.on(P.hat, 1).push(x, y, z, 0, 0, rz, s).add(lathe(f.hi ? [[.1, .004], [.155, .012], [.162, .024], [.152, .024], [.112, .014], [.114, .06], [.1, .105], [.06, .135], [0, .142]] : f.lo ? [[.155, .01], [.112, .02], [.09, .11], [0, .142]] : [[.155, .01], [.155, .022], [.112, .02], [.09, .11], [0, .142]], n), 0, 0, 0, { c: 0x8a8a90, rough: .55, paint: 2 }).pop();
  f.on(P.hat, 2).push(x, y, z, 0, 0, rz, s).add(lathe([[.117, .014], [.1165, .045]], n), 0, 0, 0, { rough: .35 }).pop();
}
function feather(f: Fig, part: Part, tint: Tint, x: number, y: number, z: number, h: number, bend: number, side: number, w = .034): void {
  const n = f.hi ? 6 : f.lo ? 2 : 3, c: [number, number, number][] = [], v: [number, number, number][] = [];
  for (let i = 0; i <= n; i++) { const u = i / n; c.push([x + side * u * h * .5 + side * u * u * .05, y + h * (u - bend * u * u * u * .55), z - bend * h * u * u * .55]); v.push([w * Math.sin(Math.PI * Math.min(1, .12 + u * .9)) ** .8, 0, w * .25 * side]); }
  f.on(part, tint).add(ribbon(c, v), 0, 0, 0, { rough: .8, paint: 2 });
}
function monocle(f: Fig, x: number, y: number, z: number, r = .032): void { if (!f.hi) return; f.on(P.head).add(new THREE.TorusGeometry(r, .0045, 4, 12), x, y, z, METAL); f.on(P.head).beam([x + r, y - .004, z], [x + r + .02, y - .14, z - .03], .0018, 3, METAL); }

// ---- el eşyaları: el orijinde, +Z ileri ----
function binoculars(f: Fig): void {
  const b = f.on(P.prop), n = f.hi ? 9 : 5; if (f.lo) { b.box(.1, .05, .06, 0, 0, 0, { c: IV }); return; } for (const s of [-1, 1]) { b.cyl(.03, .021, .07, n, s * .034, 0, .01, { c: IV, rough: .25, paint: 3, rx: Math.PI / 2, smooth: true }); if (f.hi) { b.cyl(.033, .033, .012, n, s * .034, 0, .045, { ...METAL, rx: Math.PI / 2, smooth: true }); b.cyl(.024, .024, .01, n, s * .034, 0, -.026, { ...METAL, rx: Math.PI / 2, smooth: true }); b.add(new THREE.CircleGeometry(.027, n), s * .034, 0, .052, { c: 0x9fd8e0, rough: .05, emis: .1 }); } }
  if (f.hi) { b.box(.045, .012, .03, 0, 0, .005, METAL); b.beam([-.06, 0, 0], [-.075, -.14, -.01], .005, 5, METAL); }
}
function fan(f: Fig): void {
  const n = f.hi ? 10 : f.lo ? 2 : 5, A = 2.3; const r = (r0: number, r1: number, z: number) => { const g = new THREE.BufferGeometry(), p: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n - .5) * A, b = ((i + 1) / n - .5) * A, za = i % 2 ? .008 : 0, zb = i % 2 ? 0 : .008; const v = (t: number, q: number, zz: number) => [Math.sin(t) * q, Math.cos(t) * q, zz + z]; const a0 = v(a, r0, za), a1 = v(a, r1, za), b0 = v(b, r0, zb), b1 = v(b, r1, zb); p.push(...a0, ...b1, ...a1, ...a0, ...b0, ...b1, ...a0, ...a1, ...b1, ...a0, ...b1, ...b0); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  f.on(P.prop, 2).add(r(.07, .185, 0), 0, 0, 0, { rough: .6 }); if (!f.lo) f.on(P.prop).add(r(.185, .2, 0), 0, 0, 0, { c: IV, rough: .4 });
  if (f.hi) for (let i = 0; i <= 6; i++) { const a = (i / 6 - .5) * A; f.on(P.prop).beam([0, 0, .002], [Math.sin(a) * .18, Math.cos(a) * .18, .004], .0032, 3, { c: BR, rough: .3, metal: 1 }); }
}

function build(kind: Kind, lod: number): Fig {
  const f = new Fig(lod), hi = f.hi; const n = hi ? 12 : f.lo ? 4 : 5; const glove = { tint: 0 as Tint, o: { c: IV, rough: .5 } as PrimOpts }, skin: PrimOpts = { rough: .3 }, fur: PrimOpts = { rough: .55, paint: .55 }; const paw = { tint: 3 as Tint, o: fur };
  const H = P.head;
  const inner = (x: number, y: number, z: number, rz: number, w: number, h: number, c: number) => f.lo ? f : f.on(H).cyl(0, w, h, 3, x, y, z, { c, rz, sz: .3, rough: .6 });
  switch (kind) {
    case 'bey': coat(f, { tie: 'bow' }); trousers(f, 0x1b2024); limbs(f, 1, glove, false); face(f, skin, { brow: 0x2e1c12, stache: 0x2e1c12 }); hair(f, 0x2e1c12, .5, .5); topHat(f, 0, .262, -.012, 1.12); monocle(f, .05, .165, .137); binoculars(f); break;
    case 'fesli': coat(f, { tie: 'cravat', belly: 1.18 }); trousers(f, 0x3a3f42); limbs(f, 1, { tint: 3, o: skin }, false); face(f, skin, { brow: 0x17110f, stache: 0x17110f }); hair(f, 0x17110f, .7, .5);
      f.on(P.hat).add(lathe([[.118, 0], [.098, .13], [.09, .138], [0, .14]], hi ? 14 : f.lo ? 5 : 7), 0, .235, -.012, { c: 0x8e2a26, rough: .85, paint: 2, rx: -.08 }); if (hi) { f.on(P.hat).beam([0, .375, -.02], [-.085, .37, -.05], .004, 4, { c: INK }); f.on(P.hat).cyl(.006, .015, .1, 6, -.1, .315, -.055, { c: INK, rough: .8 }); } else if (!f.lo) f.on(P.hat).box(.02, .1, .02, -.1, .32, -.05, { c: INK }); binoculars(f); break;
    case 'hanim': gown(f, skin); skirt(f, .27); limbs(f, 3, glove, true); face(f, skin, { brow: 0x5a2c18, lip: 0xb8323a, lash: true }); hair(f, 0x6b341b, .62, .58);
      if (hi) { f.ball(H, 0, .075, 0, .275, -.075, { c: 0x6b341b, rough: .5, paint: .5, sy: .85 }); for (const s of [-1, 1]) f.ball(H, 0, .035, s * .118, .19, -.03, { c: 0x6b341b, rough: .5, paint: .5, sy: 1.4 }); f.on(P.hat).add(new THREE.TorusGeometry(.128, .008, 4, 14), 0, .225, -.02, { ...METAL, rx: Math.PI / 2 - .5 }); f.ball(P.hat, 2, .022, 0, .282, .094, { rough: .08 }, 1); for (const s of [-1, 1]) f.ball(H, 2, .012, s * .137, .105, .01, { rough: .1, sy: 1.6 }, 0); }
      feather(f, P.hat, 2, 0, .28, .05, .3, .75, 0, .042); feather(f, P.hat, 2, .02, .28, .045, .24, .7, .55, .034); feather(f, P.hat, 0, -.02, .28, .045, .24, .7, -.55, .034); fan(f); break;
    case 'nine': gown(f, skin, false); skirt(f, .25); limbs(f, 1, glove, false); face(f, skin, { brow: 0xb9b2a8, lip: 0xa8514a }); hair(f, 0xd9d3c8, .55, .58);
      f.ball(H, 0, .07, 0, .31, -.05, { c: 0xd9d3c8, rough: .6, paint: .5 }, 1); if (hi) { for (const s of [-1, 1]) f.on(H).add(new THREE.TorusGeometry(.036, .0045, 4, 12), s * .05, .163, .137, METAL); f.on(H).beam([-.016, .166, .139], [.016, .166, .139], .004, 4, METAL); f.on(P.torso, 2).add(lathe([[.175, .4], [.165, .47], [.1, .545], [.06, .57]], 16), 0, 0, 0, { rough: .9, paint: 2, sz: .86 }); } else f.on(P.torso, 2).add(lathe([[.175, .4], [.1, .55]], f.lo ? 5 : 7), 0, 0, 0, { rough: .9, paint: 2, sz: .86 });
      f.ball(P.hat, 2, .034, .05, .355, -.03, { rough: .7, paint: 2 }, 1); feather(f, P.hat, 2, .05, .36, -.03, .15, .6, .5, .026); binoculars(f); break;
    case 'cocuk': gown(f, skin); skirt(f, .24); limbs(f, 1, { tint: 3, o: skin }, false); face(f, skin, { brow: 0x8a5526, lip: 0xc04a44 }); hair(f, 0xb97a35, .42, .57);
      for (const s of [-1, 1]) { for (let i = 0; i < (hi ? 4 : 1); i++) f.ball(H, 0, .038 - i * .005, s * (.135 + i * .012), .12 - i * .052, -.015, { c: 0xb97a35, rough: .5, paint: .5, sy: hi ? 1 : 2.2 }, 0); f.ball(P.hat, 2, .06, s * .058, .315, -.01, { rough: .4, sx: 1.15, sy: .75, sz: .5, rz: s * .35 }, hi ? 1 : 0); }
      f.ball(P.hat, 2, .024, 0, .305, 0, { rough: .4 }, 0); fan(f); break;
    case 'tilki': coat(f, { tie: 'bow' }); trousers(f, 0x1d2426); limbs(f, 1, glove, false);
      f.ball(H, 3, .145, 0, .15, 0, { ...fur, sx: 1.08, sy: .95 }, 2);
      for (const s of [-1, 1]) { f.ball(H, 0, .075, s * .072, .105, .068, { c: IV, rough: .6, sz: .85, sy: .85 }, hi ? 1 : 0); f.on(H, 3).cyl(.004, .06, .15, hi ? 8 : f.lo ? 3 : 4, s * .09, .3, -.01, { ...fur, rz: -s * .22, sz: .5, smooth: hi }); inner(s * .088, .285, .022, -s * .22, .036, .1, 0x2a1512); if (hi) f.on(H).cyl(.002, .021, .05, 6, s * .1015, .352, -.01, { c: 0x2a1512, rz: -s * .22, sz: .5 }); }
      f.on(H, 3).cyl(.024, .078, .14, n, 0, .128, .165, { ...fur, rx: Math.PI / 2 + .12, sx: .95, smooth: true }); f.ball(H, 0, .034, 0, .096, .19, { c: IV, rough: .6, sz: 1.7, sy: .7 }, 0); f.ball(H, 0, .025, 0, .125, .24, { c: INK, ...GLOSS }, 0); eyes(f, .062, .117, .02, 0x3a2410); topHat(f, 0, .275, -.02, .78, -.1); binoculars(f); break;
    case 'baykus': coat(f, { tie: 'cravat', belly: 1.15 }); trousers(f, 0x33291f); limbs(f, 1, paw, false);
      f.ball(H, 3, .155, 0, .155, 0, { ...fur, sx: 1.08, sy: .98 }, 2);
      for (const s of [-1, 1]) { f.ball(H, 0, .082, s * .064, .165, .088, { c: 0xe9d7b2, rough: .7, sz: .72, ry: s * .25 }, 1); if (hi) f.on(H).add(new THREE.TorusGeometry(.044, .007, 4, 12), s * .064, .165, .146, { ...METAL, ry: s * .22 }); f.ball(P.eye, 0, .038, s * .064, .165, .135, { c: 0xffb52e, rough: .1, sz: .4 }, hi ? 1 : 0); f.ball(P.eye, 0, .025, s * .062, .165, .145, { ...GLOSS, c: 0x0c0a09, sz: .5 }, hi ? 1 : 0); if (hi) f.on(P.eye).add(new THREE.CircleGeometry(.007, 6), s * .062 + .009, .176, .1585, { c: W, emis: .15 }); f.on(H, 3).cyl(0, .038, .12, hi ? 6 : 3, s * .115, .31, 0, { ...fur, rz: -s * .45, sz: .6 }); }
      f.on(H).cyl(.002, .024, .07, 5, 0, .118, .163, { c: 0xe09a35, rough: .3, rx: Math.PI - .35 }); bowler(f, 0, .275, -.02, .82, .08); binoculars(f); break;
    case 'kedi': gown(f, fur); skirt(f, .27); limbs(f, 3, glove, true);
      f.ball(H, 3, .145, 0, .15, 0, { ...fur, sx: 1.1, sy: .92 }, 2);
      for (const s of [-1, 1]) { f.on(H, 3).cyl(.004, .058, .115, hi ? 8 : f.lo ? 3 : 4, s * .092, .285, 0, { ...fur, rz: -s * .3, sz: .5, smooth: hi }); inner(s * .09, .276, .024, -s * .3, .036, .08, 0xd98a80); f.ball(H, 0, .035, s * .026, .108, .125, { c: IV, rough: .6, sy: .85 }, hi ? 1 : 0); f.ball(P.eye, 0, .03, s * .06, .165, .116, { c: 0xa7d94a, rough: .1, sz: .5, sy: 1.05, rz: s * .25 }, hi ? 1 : 0); f.ball(P.eye, 0, .018, s * .06, .165, .127, { ...GLOSS, c: 0x0c0a09, sx: .5, sy: 1.45, sz: .5 }, 0); if (hi) for (let i = 0; i < 3; i++) f.on(H).beam([s * .04, .108, .15], [s * .17, .125 - i * .022, .12], .0014, 3, { c: IV }); }
      f.ball(H, 0, .013, 0, .13, .152, { c: 0xc25a5a, rough: .2, sx: 1.4 }, 0); feather(f, P.hat, 2, .03, .275, .03, .24, .8, .35, .036); f.ball(P.hat, 2, .02, .03, .28, .05, { rough: .1 }, 0); fan(f); break;
    case 'ayi': coat(f, { tie: 'bow', belly: 1.22 }); trousers(f, 0x3b2a1e); limbs(f, 1, paw, false);
      f.ball(H, 3, .158, 0, .155, 0, { ...fur, sx: 1.06, sy: .96 }, 2);
      for (const s of [-1, 1]) { f.ball(H, 3, .055, s * .122, .272, -.01, { ...fur, sz: .6 }, 1); if (hi) f.ball(H, 0, .035, s * .122, .272, .018, { c: 0xd9a26a, sz: .4 }, 1); }
      f.ball(H, 0, .07, 0, .115, .118, { c: 0xe3bd8a, rough: .6, sx: 1.1, sy: .85 }, 1); f.ball(H, 0, .025, 0, .138, .182, { c: INK, ...GLOSS, sx: 1.3, sy: .85 }, 0); if (hi) f.ball(H, 0, .012, 0, .098, .185, { c: 0x5a2018, sx: 1.6, sy: .5 }, 0); eyes(f, .06, .137, .018, 0x241510); bowler(f, 0, .283, -.01, .78, -.12); monocle(f, .06, .165, .15); binoculars(f); break;
    case 'tavsan': coat(f, { tie: 'cravat' }); trousers(f, 0x6a5a48); limbs(f, 1, glove, false);
      f.ball(H, 3, .14, 0, .15, 0, { ...fur, sx: 1.03, sy: 1.02 }, 2);
      for (const s of [-1, 1]) { const fold = s > 0; f.on(H, 3).push(s * .055, .27, -.02, 0, -.1, -s * .16).add(sph(.036, hi ? 8 : f.lo ? 4 : 5, hi ? 6 : f.lo ? 3 : 4), 0, fold ? .06 : .12, 0, { ...fur, sy: fold ? 2.4 : 4, sz: .55 }).pop(); if (!f.lo) f.on(H).push(s * .055, .27, -.02, 0, -.1, -s * .16).add(sph(.023, 6, 4), 0, fold ? .055 : .12, .012, { c: 0xe09a8d, sy: fold ? 2.6 : 4.6, sz: .5 }).pop(); if (fold && !f.lo) f.on(H, 3).push(.088, .4, .0, 0, 0, -1.9).add(sph(.035, hi ? 8 : 5, hi ? 6 : 4), 0, .055, .01, { ...fur, sy: 2, sz: .5 }).pop(); f.ball(H, 0, .034, s * .025, .108, .118, { c: IV, rough: .6 }, hi ? 1 : 0); f.ball(H, 0, .028, s * .085, .115, .103, { c: PINK, sz: .3, ry: s * .7 }, 0); }
      f.ball(H, 0, .014, 0, .132, .148, { c: 0xc8626a, rough: .2, sx: 1.3 }, 0); if (hi) f.on(H).box(.024, .024, .008, 0, .078, .135, { c: W, rough: .2 }); eyes(f, .056, .122, .021, 0x3a1a18); binoculars(f); break;
  }
  return f;
  function eyes(f: Fig, x: number, z: number, r: number, c: number): void { for (const s of [-1, 1]) { if (f.lo) { f.on(P.eye).add(new THREE.CircleGeometry(r * 1.3, 3), s * x, .165, z + r * .5, { c }); continue; } f.ball(P.eye, 0, r, s * x, .165, z, { ...GLOSS, c, sy: 1.25, sz: .6 }, f.hi ? 1 : 0); if (f.hi) { f.on(P.eye).add(new THREE.CircleGeometry(r * .3, 5), s * x + .006, .173, z + r * .6 + .001, { c: W, emis: .15 }); f.on(P.head).box(r * 2.2, .006, .008, s * x, .204, z - .006, { c: INK, rz: -s * .22, ry: s * .3 }); } } }
}

export interface Pool { tex: THREE.DataTexture; verts: number; tris: number[] }
export const TEXW = 1536;
/** Köşe başına 3 texel: (konum, parça) (normal, renk yuvası) (renk, paketli malzeme) */
export function bakePool(lod: number): Pool {
  const figs = KINDS.map(k => build(k, lod)); const count = figs.map(f => f.layers.reduce((a, l) => a + l.b.vertexCount, 0)); const verts = Math.max(...count);
  const total = verts * 3 * KINDS.length, h = Math.ceil(total / TEXW), d = new Float32Array(TEXW * h * 4);
  figs.forEach((f, k) => { let o = k * verts * 12; for (const l of f.layers) { const g = l.b.build(), A = g.attributes, p = A.position.array, n = A.normal.array, c = A.color.array, m = A.aMat.array;
    for (let i = 0; i < A.position.count; i++, o += 12) { d.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], l.part, n[i * 3], n[i * 3 + 1], n[i * 3 + 2], l.tint, c[i * 3], c[i * 3 + 1], c[i * 3 + 2], Math.round(m[i * 4] * 15) + 16 * Math.round(m[i * 4 + 1] * 15) + 256 * Math.round(m[i * 4 + 3] * 20) + 16384 * Math.round(Math.min(1, m[i * 4 + 2]) * 15)], o); } } });
  const tex = new THREE.DataTexture(d, TEXW, h, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  return { tex, verts, tris: count.map(v => v / 3) };
}

/** Kadife koltuk: oturma üstü y≈.43, sırt üstü ≈1.0; yerel +Z sahneye. Arkasında pirinç numara plakası. */
export function chairGeo(lod: number): THREE.BufferGeometry {
  const b = new GeoBuilder().set({ rough: .5 }), wood: PrimOpts = { c: PAL.walnut, paint: .8, rough: .4 }, vel: PrimOpts = { c: 0x14484c, paint: 2, rough: .95 };
  const hi = lod === 0; const arch = (w: number, h: number, n: number): [number, number][] => { const p: [number, number][] = [[w, 0]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; p.push([Math.cos(a) * w, h - .1 + Math.sin(a) * .1]); } p.push([-w, 0]); return p; };
  const tilt = -.14;
  if (hi) {
    b.push(0, .36, -.235, 0, tilt).extrude(arch(.275, .68, 8), .05, 0, 0, 0, { ...wood, bevel: .01 }).extrude(arch(.235, .6, 8), .05, 0, .02, .03, { ...vel, bevel: .022 }).extrude(arch(.22, .56, 8), .02, 0, .05, -.028, { ...vel, bevel: .008, c: 0x0f383c });
    b.cyl(.034, .034, .008, 12, 0, .5, -.042, { ...METAL, rx: Math.PI / 2 }); b.add(new THREE.TorusGeometry(.04, .006, 4, 10), 0, .655, -.004, METAL); for (let i = 0; i < 2; i++) for (const s of [-1, 1]) b.ball(.011, 0, s * .08, .22 + i * .16, .062, { ...METAL }); b.pop();
    b.box(.5, .05, .46, 0, .33, .01, wood).add(new THREE.SphereGeometry(.25, 12, 6), 0, .375, .02, { ...vel, sy: .28, sz: .98 }).box(.47, .06, .42, 0, .372, .01, { ...vel, taper: [.94, .94] });
  } else if (lod === 2) { b.push(0, .36, -.235, 0, tilt).box(.54, .64, .05, 0, .32, 0, wood).box(.47, .56, .03, 0, .3, .03, vel).pop(); b.box(.5, .13, .46, 0, .36, .01, vel); for (const s of [-1, 1]) b.box(.045, .6, .04, s * .283, .33, .17, wood); return b.build(); }
  else { b.push(0, .36, -.235, 0, tilt).extrude(arch(.275, .68, 4), .05, 0, 0, 0, wood).extrude(arch(.235, .6, 4), .03, 0, .02, .036, vel); b.box(.4, .42, .01, 0, .3, -.03, { ...vel, c: 0x0f383c }).pop(); b.box(.5, .13, .46, 0, .36, .01, { ...vel, taper: [.94, .94] }); }
  for (const s of [-1, 1]) { b.box(.045, .035, .4, s * .283, .63, .0, wood); if (hi) { b.box(.036, .016, .3, s * .283, .655, -.01, vel).cyl(.026, .026, .05, 8, s * .283, .632, .2, { ...METAL, rx: Math.PI / 2 }); } b.box(.035, .64, .035, s * .283, .31, .17, wood).box(.035, .36, .04, s * .25, .18, -.22, wood); }
  return b.build();
}

/** Uzun saplı gül (sap -Y, çiçek üstte), orijin ağırlık merkezinde */
export function roseGeo(): THREE.BufferGeometry {
  const b = new GeoBuilder().set({ rough: .6 }), G = 0x3f7a45; b.beam([0, -.24, 0], [.012, -.02, 0], .006, 4, { c: G }).beam([.012, -.02, 0], [0, .16, 0], .006, 4, { c: G });
  for (const [y, s] of [[-.06, 1], [.03, -1]] as const) b.add(ribbon([[0, y, 0], [s * .04, y + .03, .01], [s * .085, y + .035, 0]], [[0, .003, .003], [0, .01, .022], [0, .001, .001]]), 0, 0, 0, { c: G });
  b.ball(.03, 0, 0, .185, 0, { c: 0xdddddd, sy: 1.15 });
  for (const [n, r, h, o] of [[3, .034, .055, 0], [5, .056, .05, .5]] as const) for (let i = 0; i < n; i++) { const a = (i + o) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = r * Math.sin(Math.PI / n) * 1.25; b.add(ribbon([[c * .008, .158, s * .008], [c * r * .85, .172, s * r * .85], [c * r, .172 + h * .6, s * r], [c * r * 1.18, .172 + h, s * r * 1.18]], [[-s * .006, 0, c * .006], [-s * w * .8, 0, c * w * .8], [-s * w, 0, c * w], [-s * w * .55, 0, c * w * .55]]), 0, 0, 0, { c: n === 3 ? 0xdedede : 0xffffff, rough: .7, paint: 2 }); }
  return b.build();
}
