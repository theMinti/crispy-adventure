// Kurmalı ahşap müzisyenin parçaları (özgün). Her parça kendi eklem kökenine göre: kollar/bacaklar eklemden -Y'ye uzanır, +Z ön.
// Renk yuvaları: 0 sabit, 1 ceket/elbise, 2 aksesuar, 3 saç, 4 ahşap ten, 5 gömlek, 6 pantolon/etek, 7 ayakkabı, 8 şapka, 9 yaka (saten)
import * as THREE from 'three';
import { GeoBuilder } from '../shared/geo';
import { PAL } from '../shared/stage';
import { PartBuilder, type Part } from './skin';

export const HR = 0.12;                       // baş yarıçapı (yüz boyası bu birimde)
export type Lod = 0 | 1 | 2;                  // 2 = ön sıra
const VEL = { rough: .92, paint: 2 }, WOOD = { rough: .28, paint: .55 }, SATIN = { rough: .38 }, BRASS = { c: PAL.brass, rough: .24, metal: 1 };
type P2 = [number, number];
const lathe = (pr: P2[], seg: number, a0 = 0, a = Math.PI * 2) => new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(p[0], p[1])), seg, a0, a);
const ZS = .76;                               // gövde basıklığı
/** gövde profili: [yarıçap, y (kalçadan)] */
const TORSO_M: P2[] = [[0, -.075], [.15, -.075], [.158, -.06], [.146, .0], [.132, .08], [.128, .16], [.138, .25], [.156, .34], [.166, .42], [.160, .48], [.135, .53], [.092, .565], [.050, .585], [0, .59]];
const TORSO_F: P2[] = [[0, -.075], [.155, -.075], [.160, -.05], [.146, .02], [.118, .10], [.108, .16], [.122, .23], [.150, .31], [.158, .37], [.152, .45], [.139, .51], [.098, .556], [.046, .582], [0, .59]];
function rAt(pr: P2[], y: number): number { for (let i = 1; i < pr.length - 1; i++) if (y <= pr[i + 1][1]) { const a = pr[i], b = pr[i + 1], t = (y - a[1]) / Math.max(1e-5, b[1] - a[1]); return a[0] + (b[0] - a[0]) * Math.min(1, Math.max(0, t)); } return pr[pr.length - 2][0]; }
/** Gövde önüne oturan şerit: a0(y)..a1(y) açı aralığı (0 = tam ön, + = figürün solu) */
function patch(pr: P2[], y0: number, y1: number, a0: (t: number) => number, a1: (t: number) => number, off: number, ny = 8, na = 4): THREE.BufferGeometry {
  const p: number[] = [], id: number[] = []; for (let j = 0; j <= ny; j++) { const t = j / ny, y = y0 + (y1 - y0) * t, r = rAt(pr, y) + off; for (let i = 0; i <= na; i++) { const a = a0(t) + (a1(t) - a0(t)) * i / na; p.push(Math.sin(a) * r, y, Math.cos(a) * r * ZS + (off > 0 ? off * .3 : 0)); } }
  for (let j = 0; j < ny; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + 1, c = a + na + 1, d = c + 1; id.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals(); return g;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (l: Lod, a: number, b: number, c: number) => l === 2 ? a : l === 1 ? b : c;

export function torsoMale(l: Lod, vest: boolean): Part {
  const S = seg(l, 18, 12, 8), n = seg(l, 7, 4, 3);
  return new PartBuilder()
    .add(1, g => { g.add(lathe(TORSO_M, S), 0, 0, 0, { sz: ZS, ...VEL, shade: .25 });
      for (const s of [-1, 1]) { g.add(patch(TORSO_M, -.075, .03, t => s * (.12 + .16 * (1 - t)) - .0, t => s * (.12 + .16 * (1 - t)) + .02, .004, 2, 1), 0, 0, 0, VEL); g.extrude([[-.075, 0], [.075, 0], [.055, -.27], [-.03, -.27]], .014, s * .066, -.05, -.118, { rx: .16, ry: s * .2, sx: s, ...VEL }); } })
    .add(5, g => g.add(patch(TORSO_M, .20, .57, t => -.10 - .56 * t, t => .10 + .56 * t, .008, n, l ? 4 : 2), 0, 0, 0, { rough: .6 }))
    .add(vest ? 2 : 5, g => g.add(patch(TORSO_M, .115, .33, t => -.05 - .36 * t, t => .05 + .36 * t, .011, n, 2), 0, 0, 0, vest ? { rough: .7, paint: 2 } : { rough: .6 }))
    .add(9, g => { for (const s of [-1, 1]) { const inn = (t: number) => .055 + .58 * t, wid = (t: number) => (t < .72 ? .10 + .42 * t : .40 - .9 * (t - .72)); const a = (t: number) => s * inn(t), b = (t: number) => s * (inn(t) + wid(t)); g.add(patch(TORSO_M, .125, .565, s > 0 ? a : b, s > 0 ? b : a, .015, n + 1, 2), 0, 0, 0, SATIN); } })
    .add(0, g => { for (const y of [.085, .13]) for (const s of [-1, 1]) g.ball(.0095, 1, s * .045, y, rAt(TORSO_M, y) * ZS + .001, { ...BRASS, sz: .6, smooth: l === 2 }); if (vest) for (const y of [.18, .23, .28]) g.ball(.0065, 1, 0, y, rAt(TORSO_M, y) * ZS + .006, { ...BRASS, sz: .6 });
      if (vest && l > 0) g.add(new THREE.TorusGeometry(.045, .0026, 4, 12, Math.PI), .045, .165, rAt(TORSO_M, .16) * ZS + .008, { ...BRASS, rx: .1, rz: Math.PI, sy: .7 }); })
    .add(4, g => { g.cyl(.036, .040, .10, 8, 0, .60, 0, { ...WOOD, smooth: true }).ball(.045, l, 0, .640, 0, { ...WOOD, smooth: true }); })
    .add(5, g => { g.add(lathe([[.056, .572], [.054, .605], [.050, .622], [.046, .606]], S), 0, 0, .004, { rough: .55 }); for (const s of [-1, 1]) g.extrude([[0, 0], [.034, .006], [.010, -.026]], .005, s * .006, .612, .052, { sx: s, rx: -.35, ry: s * .35, rough: .55 }); })
    .add(2, g => { for (const s of [-1, 1]) g.add(new THREE.SphereGeometry(.03, 7, 5), s * .027, .588, .066, { sx: 1.0, sy: .78, sz: .42, rz: s * .12, rough: .5, paint: 2 }); g.ball(.012, 1, 0, .588, .073, { smooth: true, sz: .8, rough: .5 }); })
    .build();
}
export function torsoFemale(l: Lod, collar: number): Part {
  const S = seg(l, 18, 12, 8), n = seg(l, 7, 4, 3);
  return new PartBuilder()
    .add(1, g => { g.add(lathe(TORSO_F, S), 0, 0, 0, { sz: ZS, ...VEL, shade: .2 }); })
    .add(2, g => { g.add(lathe([[.112, .135], [.1175, .145], [.1175, .175], [.114, .186]], S), 0, 0, 0, { sz: ZS + .02, rough: .4 }); g.add(new THREE.SphereGeometry(.03, 7, 5), .035, .16, -.105, { sy: .8, sz: .5, rough: .4 }).add(new THREE.SphereGeometry(.03, 7, 5), -.035, .16, -.105, { sy: .8, sz: .5, rough: .4 }); })
    .add(5, g => { if (collar === 0) { g.add(patch(TORSO_F, .43, .575, t => -.05 - .75 * t, t => .05 + .75 * t, .013, n, l ? 4 : 2), 0, 0, 0, { rough: .6 }); g.add(lathe([[.052, .57], [.050, .60], [.047, .618], [.043, .60]], S), 0, 0, .003, { rough: .55 }); }
      else { const k = seg(l, 28, 20, 14), G = lathe([[.045, .592], [.080, .597], [.118, .572], [.112, .560], [.06, .575]], k); const P = G.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.round(Math.atan2(P.getX(i), P.getZ(i)) / (Math.PI * 2) * k); if (Math.hypot(P.getX(i), P.getZ(i)) > .09) P.setY(i, P.getY(i) + (a & 1 ? .011 : -.009)); } G.computeVertexNormals(); g.add(G, 0, 0, 0, { sz: .86, rough: .6 }); } })
    .add(0, g => { g.ball(.015, 1, 0, collar === 0 ? .585 : .575, collar === 0 ? .066 : .09, { c: 0xe08a78, rough: .3, sz: .5, smooth: true }).add(new THREE.TorusGeometry(.016, .0038, 5, 12), 0, collar === 0 ? .585 : .575, collar === 0 ? .066 : .09, BRASS); if (l > 0 && collar === 0) for (const y of [.25, .31, .37]) g.ball(.0065, 1, 0, y, rAt(TORSO_F, y) * ZS + .012, { ...BRASS }); })
    .add(4, g => { g.cyl(.031, .036, .10, 8, 0, .605, 0, { ...WOOD, smooth: true }).ball(.042, l, 0, .642, 0, { ...WOOD, smooth: true }); })
    .build();
}

// ---- baş ----
export function head(l: Lod, female: boolean, ears = true): Part {
  const S = seg(l, 20, 14, 10); const pb = new PartBuilder();
  pb.add(0, g => {
    const G = new THREE.SphereGeometry(HR, S, Math.round(S * .7)); const P = G.attributes.position; // çeneye doğru hafif daralan yumurta, dolgun yanak
    for (let i = 0; i < P.count; i++) { let x = P.getX(i) / HR, y = P.getY(i) / HR, z = P.getZ(i) / HR; const k = y < 0 ? 1 - .17 * y * y * (female ? 1.15 : 1) : 1 - .04 * y * y; const ch = .055 * Math.exp(-((Math.abs(x) - .5) ** 2 + (y + .25) ** 2) / .09) * (z > 0 ? 1 : 0); x *= k + ch; z = z * (y < 0 ? 1 - .09 * y * y : 1) + ch * 1.1; y *= 1.07; P.setXYZ(i, x * HR, y * HR, z * HR); }
    G.computeVertexNormals(); g.add(G, 0, 0, 0, { c: 0xf3d2b8, rough: .24, paint: 4 });
  }, (x, y, z) => { const w = z > 0 ? Math.exp(-(((Math.abs(x) - .056) / .034) ** 2 + ((y + .036) / .032) ** 2)) : 0; return w > .03 ? [9, w] : [0, 0]; });
  pb.add(0, g => { g.ball(.0175, seg(l, 2, 1, 1), 0, -.018, .121, { c: 0xf0c3ab, rough: .24, sx: .85, sy: .95, smooth: true }).ball(.0115, 1, 0, .000, .1185, { c: 0xf3cfb8, rough: .24, sy: 1.6, smooth: true });
    if (ears) for (const s of [-1, 1]) g.ball(.026, l ? 1 : 0, s * .1165, -.006, -.004, { c: 0xf0c9b2, rough: .26, sx: .5, sy: 1.15, sz: .8, smooth: true }); });
  return pb.build();
}
/** Saç kabuğu: yüz açıklığında başın içine çekilir, saç çizgisi kesişimden doğar. */
interface Hl { az: number; el: number; low: number; vol: number; part?: number; bot?: number }
function shell(l: Lod, o: Hl): THREE.BufferGeometry {
  const S = seg(l, 26, 18, 12), T = seg(l, 16, 11, 8); const G = new THREE.SphereGeometry(1, S, T), P = G.attributes.position; const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const az = Math.atan2(x, z), el = Math.asin(Math.max(-1, Math.min(1, y))); const pa = o.part ?? 0;
    const top = o.el + (pa ? .20 * Math.cos((az - pa) * 1.5) - .16 * Math.exp(-(((az - pa) / .16) ** 2)) * -1 : 0) - .10 * Math.max(0, Math.abs(az) - .55);
    const w = Math.max(ss(o.az - .13, o.az + .13, Math.abs(az)), ss(top - .09, top + .09, el)) * ss(o.low - .16, o.low + .16, el);
    const comb = 1 + .010 * Math.sin((pa ? (az - pa) : az) * 11 + el * 5) - (pa && el > .3 ? .035 * Math.exp(-(((x - Math.sin(pa) * .55) / .07) ** 2)) * (z > -.2 ? 1 : 0) : 0);
    const r = HR * (.90 + w * (.15 + o.vol + (o.bot ?? 0) * ss(.1, -.7, el))) * (w > .5 ? comb : 1); P.setXYZ(i, x * r, y * r * 1.07, z * r);
  }
  G.computeVertexNormals(); return G;
}
const HAIR = { rough: .36, paint: .12 };
function stache(g: GeoBuilder, kind: number, l: Lod): void {
  const U = seg(l, 10, 7, 5), W = seg(l, 5, 4, 3);
  // 1 pala, 2 fırça, 3 ince kıvrık
  for (const s of [-1, 1]) {
    if (kind === 2) { g.add(new THREE.SphereGeometry(.024, 8, 6), s * .017, -.040, .117, { sx: 1, sy: .55, sz: .5, rz: -s * .22, ry: s * .2, ...HAIR }); continue; }
    const th = kind === 1 ? 1 : .62; const pts: [number, number, number, number][] = [[.004, -.037, .124, .010], [.020, -.043, .122, .0125], [.038, -.046, .115, .010], [.053, -.040, .106, .0072], [.062, -.028, .100, .0045], [.060, -.018, .101, .002]];
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(s * p[0], p[1], p[2]))); const G = new THREE.TubeGeometry(c, U, 1, W), P = G.attributes.position, N = G.attributes.normal; // yarıçapı eğri boyunca elle uygula
    for (let i = 0; i < P.count; i++) { const k = Math.floor(i / (W + 1)) / U * 5, a = Math.min(4, Math.floor(k)), f = k - a, r = (pts[a][3] + (pts[a + 1][3] - pts[a][3]) * f) * th; P.setXYZ(i, P.getX(i) + N.getX(i) * (r - 1), P.getY(i) + N.getY(i) * (r - 1), P.getZ(i) + N.getZ(i) * (r - 1)); }
    g.add(G, 0, 0, 0, HAIR);
  }
}
function brimHat(g: GeoBuilder, pr: P2[], S: number, y: number, rx: number, rz: number, o: object): void { g.add(lathe(pr, S), 0, y, -.008, { rx, rz, ...o }); }
export const STYLES = 10;
/** 0 yandan ayrık+?bıyık, 1 topuz, 2 küt, 3 kıvırcık, 4 kel+tutam+gözlük, 5 fes+pala bıyık, 6 melon, 7 örgü+fiyonk, 8 bere+küt, 9 geriye taralı+keçi sakal */
export const FEMALE = [false, true, true, true, false, false, false, true, true, false];
export function hair(style: number, l: Lod, extra: number): Part {
  const S = seg(l, 20, 14, 10); const pb = new PartBuilder(); const sm = { smooth: true, ...HAIR };
  const lens = (g: GeoBuilder) => { for (const s of [-1, 1]) g.add(new THREE.TorusGeometry(.0275, .0026, 4, seg(l, 18, 12, 9)), s * .0415, .003, .122, { ...BRASS, ry: s * .28 }); g.beam([-.016, .006, .127], [.016, .006, .127], .0022, 4, BRASS); for (const s of [-1, 1]) g.beam([s * .067, .006, .112], [s * .118, .008, .01], .0018, 4, BRASS); };
  switch (style) {
    case 0: pb.add(3, g => { g.add(shell(l, { az: 1.30, el: .62, low: -.42, vol: .035, part: .55 }), 0, 0, 0, HAIR); g.add(new THREE.SphereGeometry(.05, 10, 7), -.022, .118, .068, { sx: 1.25, sy: .5, sz: .75, rz: .25, rx: .5, ...HAIR }); if (extra === 1) stache(g, 2, l); if (extra === 2) stache(g, 3, l); }); break;
    case 1: pb.add(3, g => { g.add(shell(l, { az: 1.32, el: .66, low: -.62, vol: .03 }), 0, 0, 0, HAIR); g.ball(.054, l + 1, 0, .150, -.045, { ...sm, sy: .85 }); g.add(new THREE.TorusGeometry(.038, .015, 6, S), 0, .125, -.036, { rx: 1.25, ...HAIR }); for (const s of [-1, 1]) g.ball(.018, 1, s * .108, -.03, .035, { ...sm, sx: .6, sy: 1.6 }); });
      pb.add(0, g => { for (const s of [-1, 1]) g.ball(.0085, 1, s * .119, -.046, .004, BRASS); g.beam([-.075, .165, -.05], [.075, .148, -.04], .0032, 5, BRASS).ball(.009, 1, .077, .148, -.04, { c: PAL.coral, rough: .3 }); }); break;
    case 2: pb.add(3, g => { g.add(shell(l, { az: .98, el: .40, low: -.72, vol: .05, bot: .16 }), 0, 0, 0, HAIR); }); pb.add(2, g => g.add(new THREE.TorusGeometry(HR * 1.10, .007, 4, S + 4), 0, .022, -.014, { rx: Math.PI / 2 - .95, sy: 1.02, rough: .45 }).add(new THREE.SphereGeometry(.022, 8, 6), .098, .080, .034, { rough: .45, sx: .7 })); break;
    case 3: pb.add(3, g => { g.add(shell(l, { az: 1.20, el: .60, low: -.62, vol: .04 }), 0, 0, 0, HAIR); const n = seg(l, 22, 16, 13); for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = 1 - t * 1.5, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)); const x = Math.sin(a) * r, z = Math.cos(a) * r; if (z > .35 && y < .62) continue; const k = HR * 1.07; g.ball(.036 + .010 * ((i * 7 % 5) / 5), l ? 1 : 0, x * k, y * k * 1.05, z * k - .006, { ...HAIR, smooth: l > 0 }); } }); break;
    case 4: pb.add(3, g => { for (const s of [-1, 1]) { g.ball(.034, l, s * .108, .012, -.026, { ...sm, sx: .62, sy: 1.0, sz: 1.15 }).ball(.030, l, s * .118, .028, -.040, { ...sm, sx: .7, sy: .8 }).ball(.030, l, s * .102, -.010, -.050, { ...sm, sx: .7 }); } g.add(shell(l, { az: 1.75, el: 3, low: -.45, vol: .03 }), 0, -.012, 0, { ...HAIR, sy: .72 }); stache(g, extra === 1 ? 1 : 2, l); }); pb.add(0, lens); break;
    case 5: pb.add(3, g => { g.add(shell(l, { az: 1.32, el: .62, low: -.40, vol: .015 }), 0, 0, 0, HAIR); stache(g, 1, l); }); pb.add(8, g => brimHat(g, [[.106, .062], [.108, .064], [.083, .168], [.079, .172], [0, .174]], S, 0, -.10, .06, VEL)); pb.add(0, g => { g.ball(.006, 1, -.008, .176, -.026, { c: PAL.ink }).beam([-.008, .177, -.026], [-.082, .160, .012], .0025, 4, { c: PAL.ink, rough: .7 }).beam([-.082, .160, .012], [-.098, .105, .020], .0028, 4, { c: PAL.ink, rough: .7 }).cyl(.004, .0105, .040, 6, -.099, .088, .021, { c: PAL.ink, rough: .7 }); }); break;
    case 6: pb.add(3, g => { g.add(shell(l, { az: 1.30, el: .60, low: -.45, vol: .02 }), 0, 0, 0, HAIR); if (extra) stache(g, 3, l); }); pb.add(8, g => brimHat(g, [[.112, .052], [.150, .056], [.163, .070], [.161, .074], [.148, .064], [.117, .064], [.114, .100], [.098, .140], [.062, .164], [0, .172]], S + 2, 0, -.08, -.07, { rough: .75, paint: 2 })); pb.add(2, g => brimHat(g, [[.1185, .064], [.1185, .084]], S, 0, -.08, -.07, { rough: .4 })); break;
    case 7: pb.add(3, g => { g.add(shell(l, { az: 1.22, el: .52, low: -.62, vol: .035, part: -.001 }), 0, 0, 0, HAIR); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) g.ball(.026 - i * .0028, l ? 1 : 0, s * (.104 + .010 * Math.sin(i * 1.3)), -.055 - i * .034, -.006 + i * .008, { ...HAIR, smooth: l > 0, sy: .9 }); }); pb.add(2, g => { for (const s of [-1, 1]) { g.add(new THREE.SphereGeometry(.018, 7, 5), s * .098, -.205, .034, { sx: .6, rough: .45 }); for (const k of [-1, 1]) g.add(new THREE.SphereGeometry(.02, 7, 5), s * .10 + k * .017, -.200, .040, { sx: 1, sy: .7, sz: .4, rz: k * .5, rough: .45 }); } }); break;
    case 8: pb.add(3, g => { g.add(shell(l, { az: 1.02, el: .44, low: -.60, vol: .045, bot: .10 }), 0, 0, 0, HAIR); }); pb.add(8, g => { g.add(new THREE.SphereGeometry(.142, S, 10), .020, .098, -.018, { sy: .40, rz: -.30, rx: -.16, ...VEL }); g.cyl(.005, .006, .022, 5, .040, .160, -.026, VEL); }); break;
    default: pb.add(3, g => { g.add(shell(l, { az: 1.36, el: .78, low: -.50, vol: .05 }), 0, 0, 0, HAIR); stache(g, 3, l); g.ball(.026, 1, 0, -.110, .068, { rx: .3, sx: .85, sy: 1.35, sz: .7, ...HAIR }); }); if (extra === 1) pb.add(0, lens); break;
  }
  return pb.build();
}

// ---- kollar ----
export function upperArm(l: Lod, puff: boolean): Part {
  const S = seg(l, 12, 8, 6), pb = new PartBuilder();
  pb.add(1, g => { if (puff) g.add(new THREE.SphereGeometry(.078, S, l ? 7 : 5), 0, -.028, 0, { sy: 1.05, ...VEL }).add(lathe([[.052, -.27], [.050, -.18], [.052, -.09]], S), 0, 0, 0, VEL).ball(.050, l ? 1 : 0, 0, -.29, 0, { smooth: true, ...VEL }); else g.add(new THREE.SphereGeometry(.063, S, l ? 6 : 4), 0, -.008, 0, VEL).add(lathe([[.047, -.29], [.049, -.2], [.054, -.1], [.060, -.02]], S), 0, 0, 0, VEL).ball(.0475, l ? 1 : 0, 0, -.29, 0, { smooth: true, ...VEL }); });
  if (puff) pb.add(2, g => g.add(new THREE.TorusGeometry(.053, .007, 5, S), 0, -.098, 0, { rx: Math.PI / 2, rough: .45 }));
  return pb.build();
}
export function foreArm(l: Lod, bare: boolean): Part {
  const S = seg(l, 12, 8, 6), pb = new PartBuilder();
  if (bare) pb.add(1, g => g.add(lathe([[.053, -.105], [.050, -.09], [.046, 0]], S), 0, 0, 0, VEL)).add(5, g => g.add(lathe([[.040, -.118], [.057, -.126], [.055, -.104], [.046, -.098]], S), 0, 0, 0, { rough: .6 })).add(4, g => g.add(lathe([[.021, -.262], [.026, -.21], [.035, -.13], [.034, -.09]], S), 0, 0, 0, WOOD).ball(.025, l === 2 ? 1 : 0, 0, -.268, 0, { smooth: true, ...WOOD }));
  else pb.add(1, g => g.add(lathe([[.036, -.215], [.0445, -.218], [.0445, -.17], [.046, -.1], [.046, 0]], S), 0, 0, 0, VEL)).add(5, g => g.add(lathe([[.028, -.240], [.0385, -.242], [.0385, -.205]], S), 0, 0, 0, { rough: .55 })).add(0, g => g.ball(.0075, 1, .037, -.229, .008, BRASS)).add(4, g => g.cyl(.023, .021, .05, S, 0, -.25, 0, { smooth: true, ...WOOD }).ball(.025, l === 2 ? 1 : 0, 0, -.270, 0, { smooth: true, ...WOOD }));
  return pb.build();
}
/**
 * El: köken tutuş merkezi. +Z bilekten parmaklara, -Y avuç içi, X parmak sırası (başparmak tarafı: sol elde -X... `thumb` işareti).
 * Bilek yerelde WRIST noktasında. Parmaklar X boyunca geçen çubuğun üstünden kıvrılır.
 */
export const WRIST: [number, number, number] = [0, .024, -.088];
/** Boğumlu parmak: noktalar boyunca süpürülen, eklemde şişen boru + sivri uç */
function finger(pts: V[], r: number[], S: number): THREE.BufferGeometry {
  const Q = pts.map(p => new THREE.Vector3(...p)), p: number[] = [], id: number[] = [], n = Q.length, t = new THREE.Vector3(), u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let k = 0; k < n; k++) { t.subVectors(Q[Math.min(n - 1, k + 1)], Q[Math.max(0, k - 1)]).normalize(); w.copy(u).addScaledVector(t, -u.dot(t)).normalize(); v.crossVectors(t, w); for (let j = 0; j < S; j++) { const a = j / S * Math.PI * 2, c = Math.cos(a) * r[k], d = Math.sin(a) * r[k]; p.push(Q[k].x + w.x * c + v.x * d, Q[k].y + w.y * c + v.y * d, Q[k].z + w.z * c + v.z * d); } }
  t.subVectors(Q[n - 1], Q[n - 2]).normalize(); p.push(Q[n - 1].x + t.x * r[n - 1] * .8, Q[n - 1].y + t.y * r[n - 1] * .8, Q[n - 1].z + t.z * r[n - 1] * .8);
  for (let k = 0; k < n - 1; k++) for (let j = 0; j < S; j++) { const a = k * S + j, b = k * S + (j + 1) % S; id.push(a, b, b + S, a, b + S, a + S); } for (let j = 0; j < S; j++) id.push((n - 1) * S + j, (n - 1) * S + (j + 1) % S, n * S);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals(); return g;
}
const mid = (a: V, b: V, t = .5): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function hand(l: Lod, left: boolean, grip: boolean): Part {
  const S = seg(l, 7, 5, 4), pb = new PartBuilder(), th = left ? -1 : 1, base = left ? 1 : 5; // başparmak +X (sağ el, avuç aşağı → içe)
  const F = (g: GeoBuilder, a: V, b: V, c: V, d: V, k: number) => l === 2 ? g.add(finger([a, mid(a, b), b, mid(b, c), c, d], [.0118 * k, .0090 * k, .0112 * k, .0084 * k, .0102 * k, .0078 * k], S), 0, 0, 0, WOOD) : l === 1 ? g.add(finger([a, b, c, d], [.0112 * k, .0108 * k, .0098 * k, .0078 * k], S), 0, 0, 0, WOOD) : g.add(finger([a, b, c], [.0115 * k, .0112 * k, .0088 * k], S), 0, 0, 0, WOOD);
  pb.add(4, g => { g.add(new THREE.SphereGeometry(.040, seg(l, 12, 9, 7), seg(l, 8, 6, 4)), 0, .026, -.040, { sx: 1.0, sy: .52, sz: 1.12, ...WOOD }).ball(.023, l ? 1 : 0, WRIST[0], WRIST[1], WRIST[2], WOOD); F(g, [th * .024, .020, -.056], [th * .042, -.002, -.026], [th * .036, -.016, -.006], [th * .029, -.021, .008], 1.08); });
  for (let f = 0; f < 4; f++) {
    const x = (f - 1.5) * .0185 * (left ? 1 : -1), ln = [.94, 1.06, 1, .84][f]; const A: V = [x * .92, .030, -.012], Bp: V = grip ? [x, .024, .026 * ln] : [x * 1.08, .032, .024 * ln], C: V = grip ? [x, -.012, .034 * ln] : [x * 1.12, .010, .046 * ln], D: V = grip ? [x, -.026, .012] : [x * 1.12, -.010, .040 * ln];
    pb.add(4, g => { F(g, A, Bp, C, D, 1); }, (_x, _y, z) => [base + f, Math.min(1, Math.max(0, (z + .012) / .05))]);
  }
  return pb.build();
}
type V = [number, number, number];

// ---- bacaklar ----
export function pelvis(l: Lod, skirt: boolean): Part { const S = seg(l, 10, 8, 6); return new PartBuilder().add(6, g => { if (skirt) g.add(new THREE.SphereGeometry(.165, S, 5), 0, -.02, .02, { sy: .55, sz: .9, ...VEL }); else g.add(new THREE.SphereGeometry(.142, S, 5), 0, -.015, .0, { sy: .55, sz: .86, rough: .85, paint: 2 }); }).build(); }
/** Etek TEK parçadır: sol uyluk/baldır kemiğine bağlı, figür ortasına kaydırılmış pileli torna (bacaklar birlikte hareket eder). */
function pleats(pr: P2[], S: number, n: number, amp: (y: number) => number): THREE.BufferGeometry { const G = lathe(pr, S), P = G.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(x, z), k = 1 + amp(P.getY(i)) * Math.cos(a * n); P.setX(i, x * k); P.setZ(i, z * k); } G.computeVertexNormals(); return G; }
const SKX = -.082;
export function thigh(l: Lod, skirt: boolean): Part { const S = seg(l, 12, 8, 6); return new PartBuilder().add(6, g => { if (skirt) g.add(lathe([[0, -.535], [.05, -.528], [.088, -.505], [.108, -.465], [.114, -.42], [.116, -.32], [.115, -.18], [.108, -.04], [.09, .03]], S + 4), SKX, 0, -.028, { sx: 1.62, sz: .98, ...VEL }); else g.add(lathe([[.058, -.42], [.064, -.3], [.074, -.12], [.078, 0]], S), 0, 0, 0, { rough: .85, paint: 2 }).ball(.060, l ? 1 : 0, 0, -.42, 0, { smooth: true, rough: .85, paint: 2 }); }).build(); }
export function shin(l: Lod, skirt: boolean): Part {
  const S = seg(l, 12, 8, 6), pb = new PartBuilder();
  if (skirt) { const K = seg(l, 40, 24, 14), n = l === 2 ? 10 : l ? 8 : 5; pb.add(6, g => g.add(pleats([[.112, -.372], [.150, -.374], [.140, -.26], [.126, -.12], [.100, .0], [.06, .05]], K, n, y => .045 * clamp01((-y - .02) / .3)), SKX, 0, .005, { sx: 1.42, sz: 1.02, ...VEL, shade: .25 })).add(5, g => g.add(pleats([[.118, -.392], [.153, -.394], [.150, -.366]], K, n, () => .045), SKX, 0, .005, { sx: 1.42, sz: 1.02, rough: .6 }));
    for (const x of [0, SKX * 2]) pb.add(4, g => g.cyl(.026, .021, .07, S - 2, x, -.385, 0, { smooth: true, ...WOOD })).add(7, g => g.add(new THREE.SphereGeometry(.036, S, l ? 5 : 4), x, -.424, .040, { sx: .95, sy: .78, sz: 1.9, rough: .22 }).cyl(.017, .012, .045, 6, x, -.44, -.030, { rough: .25 })); }
  else pb.add(6, g => g.add(lathe([[.045, -.362], [.054, -.365], [.050, -.24], [.054, -.1], [.058, 0]], S), 0, 0, 0, { rough: .85, paint: 2, shade: .15 })).add(5, g => g.add(lathe([[.058, -.418], [.044, -.390], [.036, -.355]], S), 0, 0, .010, { sz: 1.25, rough: .6 }))
    .add(7, g => g.add(new THREE.SphereGeometry(.045, S, l ? 4 : 3, 0, Math.PI * 2, 0, Math.PI / 2), 0, -.452, .040, { sx: .98, sy: 1.0, sz: 2.05, rough: .2 }).box(.080, .012, .172, 0, -.456, .038, { rough: .5 }).box(.066, .018, .05, 0, -.458, -.028, { rough: .5 }));
  return pb.build();
}

// ---- sırt anahtarı ve sandalye ----
export function key(l: Lod): Part {
  const S = seg(l, 13, 9, 7); return new PartBuilder().add(0, g => {
    g.set({ ...BRASS }); g.cyl(.013, .013, .11, 6, 0, 0, -.045, { rx: Math.PI / 2 }).cyl(.030, .034, .014, 10, 0, 0, .004, { rx: Math.PI / 2 }).ball(.022, 1, 0, 0, -.102, { smooth: true });
    for (const s of [-1, 1]) { g.add(new THREE.TorusGeometry(.058, .0135, seg(l, 5, 4, 3), S), s * .108, 0, -.102, { sz: .75, sy: .92 }).box(.045, .024, .014, s * .034, 0, -.102); }
  }).build();
}
export function chair(l: Lod, tint: number): Part {
  const S = seg(l, 11, 8, 6), W = { c: PAL.walnut, rough: .34, paint: .7 }; return new PartBuilder().add(0, g => {
    g.add(lathe([[0, .385], [.175, .385], [.186, .392], [.186, .405], [.17, .412]], S), 0, 0, .02, W); g.add(lathe([[.176, .410], [.176, .424], [.15, .436], [0, .440]], S), 0, 0, .02, { c: tint, ...VEL });
    for (const s of [-1, 1]) { g.beam([s * .125, .39, .145], [s * .150, 0, .185], .0135, l === 2 ? 5 : 4, W); g.beam([s * .118, .39, -.10], [s * .145, 0, -.165], .0135, l === 2 ? 5 : 4, W); }
    if (l > 0) g.add(new THREE.TorusGeometry(.125, .008, 3, S), 0, .22, .015, { rx: Math.PI / 2, ...W });
    g.add(new THREE.TorusGeometry(.145, .0125, 5, S, Math.PI), 0, .66, -.185, { rx: -.08, ...W }); for (const s of [-1, 1]) g.beam([s * .145, .66, -.185], [s * .128, .39, -.135], .0125, l === 2 ? 5 : 4, W); if (l > 1) g.add(new THREE.TorusGeometry(.088, .008, 4, S - 3, Math.PI), 0, .62, -.180, { rx: -.08, ...W }).beam([.088, .62, -.180], [.074, .40, -.140], .008, 4, W).beam([-.088, .62, -.180], [-.074, .40, -.140], .008, 4, W);
  }).build();
}
