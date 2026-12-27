// Sahne: zemin, yükseltiler, kürsü, akustik kabuk (yan duvar + kaburga + tavan), dekor ağzı çerçevesi ve dişliler, salon kemeri + ana perde.
import * as THREE from 'three';
import { PODIUM, PROSCENIUM, RISERS, STAGE } from '../../core/layout';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { PAL } from '../shared/stage';
import { arcPath, archPts, archY, planePath, surf, sweep, vine, type P2, type P3, type PathPt } from './kit';
import { GearTrain, pitchR } from './gears';
import { LAMPS } from './lamps';
const D = Math.PI / 180, W = STAGE.halfW;
export const BRASS: PrimOpts = { c: PAL.brass, metal: .85, rough: .3 }, BRASS_D: PrimOpts = { c: PAL.brassDark, metal: .8, rough: .42 }, WAL: PrimOpts = { c: PAL.walnut, paint: .7, rough: .42 }, WAL_D: PrimOpts = { c: PAL.walnutDark, paint: .6, rough: .5 };
export const SHELL = { a: W, ys: 7.5, h: 4.0, pw: 3.2 };                     // sahne kabuğu kemeri
export const ARCH = { a: 10.6, ys: 6.4, h: 3.5, pw: 3 };                     // salon-sahne kemeri
const RIBS = [-12.3, -8.7, -5.1, -1.5, 2.1];
const lipZ = (x: number) => STAGE.front + .7 * (1 - (x / W) ** 2);          // hafif bombeli sahne ağzı

export function buildFloor(): THREE.BufferGeometry {
  const g = new GeoBuilder().set({ c: 0xffffff, rough: .34 });
  surf(g, 24, 1, (u, v) => { const x = (u * 2 - 1) * W; return [x, 0, v ? lipZ(x) : -13]; }, [0, 50, 0]);
  for (const [r0, r1, a0, a1, y] of RISERS) surf(g, Math.max(6, Math.round((a1 - a0) / 3)), 1, (u, v) => { const a = (a0 + (a1 - a0) * u) * D, r = r0 + (r1 - r0) * v; return [Math.sin(a) * r, y, -Math.cos(a) * r]; }, [0, 50, 0]);
  return g.build();
}

/** Yükselti alınları + kürsü (gölge atan küçük parçalar) */
export function buildWood(): THREE.BufferGeometry {
  const g = new GeoBuilder();
  RISERS.forEach(([r0, r1, a0, a1, y], k) => {
    const yb = k === 1 ? .3 : k === 2 ? .5 : k === 3 ? .75 : 0, A0 = a0 * D, A1 = a1 * D, seg = Math.max(6, Math.round((a1 - a0) / 3)); const m = Math.min(.05, y * .2);
    const body: P2[] = [[.0, 0], [.0, y - m * 1.9], [.02, y - m * 1.2], [.035, y - m * .9]], strip: P2[] = [[.035, y - m * .9], [.05, y - m * .75], [.052, y - m * .25], [.04, y], [-.03, y + .003]], base: P2[] = [[.03, yb], [.03, yb + .05], [0, yb + .07]];
    const edge = (path: PathPt[]) => { sweep(g, path, body, WAL); sweep(g, path, strip, BRASS); };
    edge(arcPath(r0, A0, A1, seg, -1)); if (y - yb > .12) sweep(g, arcPath(r0, A0, A1, seg, -1), base, WAL_D);
    // alın panelleri: ince pirinç çubuklar
    const h = y - yb; if (h > .18) { const n = Math.round((A1 - A0) * r0 / .62); for (let i = 1; i < n; i++) { const a = A0 + (A1 - A0) * i / n; g.box(.03, h - .13, .012, Math.sin(a) * (r0 - .004), yb + .07 + (h - .13) / 2, -Math.cos(a) * (r0 - .004), { ...WAL_D, ry: -a }); } }
    for (const [a, s] of [[A0, -1], [A1, 1]] as const) { const p: PathPt[] = [r0 - .03, r1].map(r => ({ p: [Math.sin(a) * r, 0, -Math.cos(a) * r] as P3, n: [Math.cos(a) * s, 0, Math.sin(a) * s] as P3, b: [0, 1, 0] as P3 })); edge(p); }
    if (k > 2 || k === 2) edge(arcPath(r1, A0, A1, seg, 1));
  });
  // --- kürsü ---
  const { w, h, d } = PODIUM, R = .16, pts: P2[] = []; for (let c = 0; c < 4; c++) for (let i = 0; i <= 4; i++) { const a = (c + i / 4) * Math.PI / 2, sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1; pts.push([sx * (w / 2 - R) + Math.cos(a) * R, sy * (d / 2 - R) + Math.sin(a) * R]); }
  const N = pts.length, path: PathPt[] = pts.map((p, i) => { const c = Math.floor(i / 5), a = (c + (i % 5) / 4) * Math.PI / 2; return { p: [p[0], 0, p[1]], n: [Math.cos(a), 0, Math.sin(a)], b: [0, 1, 0] }; });
  sweep(g, path, [[.05, 0], [.05, .045], [.02, .07], [0, .08], [0, h - .075], [.02, h - .06]], WAL, true); sweep(g, path, [[.02, h - .06], [.045, h - .045], [.045, h - .012], [.03, h], [-.05, h + .002]], BRASS, true);
  const top = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] * .955, -p[1] * .955))); g.add(new THREE.ShapeGeometry(top), 0, h + .004, 0, { rx: -Math.PI / 2, c: PAL.petrol, paint: 2, rough: .95 });
  for (let i = 0; i < 9; i++) { const x = -.44 + i * .11; g.box(.05, .13, .012, x, .155, -d / 2 - .002, BRASS_D).box(.05, .13, .012, x, .155, d / 2 + .002, BRASS_D); } void N;
  // korkuluk (arkada): kıvrık iki dikme, iki yatay
  const rz = d / 2 - .07; for (const s of [-1, 1]) { vine(g, [[s * .5, h, rz], [s * .6, h + .3, rz + .03], [s * .52, h + .62, rz + .05], [s * .56, h + .94, rz]], .022, .018, 14, 7, BRASS); vine(g, [[s * .54, h + .3, rz + .04], [s * .36, h + .36, rz + .03], [s * .26, h + .56, rz + .02], [s * .36, h + .66, rz + .02], [s * .42, h + .56, rz + .02]], .015, .007, 16, 5, BRASS); g.ball(.036, 1, s * .56, h + .97, rz, { ...BRASS, smooth: true }).cyl(.045, .055, .03, 12, s * .5, h + .015, rz, BRASS); }
  vine(g, [[-.56, h + .93, rz], [-.3, h + .96, rz + .05], [0, h + .97, rz + .065], [.3, h + .96, rz + .05], [.56, h + .93, rz]], .024, .024, 16, 8, { c: PAL.plum, paint: 2, rough: .8 }); vine(g, [[-.58, h + .28, rz + .03], [0, h + .3, rz + .06], [.58, h + .28, rz + .03]], .013, .013, 10, 6, BRASS);
  // basamak (arkadan çıkış)
  g.box(.7, .15, .28, 0, .075, d / 2 + .16, WAL).box(.7, .012, .28, 0, .156, d / 2 + .16, { c: PAL.petrol, paint: 2 }).box(.72, .02, .015, 0, .145, d / 2 + .302, BRASS);
  // alçak nota sehpası: rahle tahtası göz hizasının iyice altında
  g.push(0, 0, -1.2); g.cyl(.014, .02, .78, 8, 0, .41, 0, { ...BRASS, smooth: true }); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + .5; vine(g, [[0, .2, 0], [Math.cos(a) * .12, .16, Math.sin(a) * .12], [Math.cos(a) * .25, .02, Math.sin(a) * .25], [Math.cos(a) * .3, .035, Math.sin(a) * .3]], .013, .009, 10, 5, BRASS); }
  g.push(0, .86, .02, 0, -1.05); g.box(.66, .4, .014, 0, 0, 0, WAL).box(.68, .02, .05, 0, -.2, .02, BRASS); for (const s of [-1, 1]) { g.box(.29, .36, .008, s * .152, .012, .012, { c: 0xb9a585, rough: 1 }); for (let l = 0; l < 5; l++) for (let k = 0; k < 5; k++) g.box(.245, .0022, .001, s * .152, .15 - l * .066 - k * .0085, .0168, { c: 0x5b4a3a, rough: 1 }); for (let l = 0; l < 5; l++) for (let k = 0; k < 7; k++) g.ball(.0052, 0, s * .152 - .1 + k * .033, .15 - l * .066 - ((k * 5 + l * 3) % 5) * .0085, .0172, { c: PAL.ink, rough: 1 }); }
  vine(g, [[-.33, -.18, .01], [-.42, .02, .0], [-.3, .22, 0], [-.12, .235, 0], [0, .27, 0], [.12, .235, 0], [.3, .22, 0], [.42, .02, 0], [.33, -.18, .01]], .011, .011, 34, 5, BRASS); g.pop().pop();
  return g.build();
}

/** Sivri tepeli oval pano hattı (x yarı genişlik a, y0..y1) */
const lancet = (a: number, y0: number, y1: number, seg = 14): P2[] => { const o: P2[] = [[a, y0]]; const ys = y1 - a * 1.05; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI; o.push([a * Math.cos(t), ys + (y1 - ys) * Math.sin(t) ** .85]); } o.push([-a, y0]); return o; };
function stageBay(g: GeoBuilder): void {
  const w = 3.6, hw = 1.5; const F: P3 = [0, 3, 50];
  // zemin üstü lambri: dikey oluklar
  g.box(w, .28, .16, 0, .14, .06, WAL_D); surf(g, 1, 1, (u, v) => [(u - .5) * w, .28 + v * 2.0, .03], F, WAL_D);
  const n = 15; for (let i = 0; i < n; i++) { const x = -hw + .1 + (i + .5) * (2 * hw - .2) / n; surf(g, 5, 1, (u, v) => { const a = u * Math.PI; return [x - Math.cos(a) * .082, .34 + v * 1.84, .03 + Math.sin(a) * .07]; }, F, { ...WAL, shade: .35 }); }
  const hp: PathPt[] = [-w / 2, w / 2].map(x => ({ p: [x, 0, .03], n: [0, 0, 1], b: [0, 1, 0] })); sweep(g, hp, [[.02, 2.2], [.09, 2.23], [.09, 2.27], [.14, 2.32], [.14, 2.36], [0, 2.4]], WAL); sweep(g, hp, [[.09, 2.225], [.105, 2.248], [.09, 2.272]], BRASS);
  // üst duvar kumaşı
  surf(g, 1, 1, (u, v) => [(u - .5) * w, 2.36 + v * 5.2, .0], F, { c: 0x0c3035, paint: 6, rough: .9 });
  // çini pano: iki yarım + orta
  const y0 = 2.72, y1 = 6.7, a = 1.02, L = lancet(a, y0, y1); const inner = (v: number) => { const ys = y1 - a * 1.05, y = y0 + (y1 - y0) * v; if (y <= ys) return a; const s = Math.min(1, ((y - ys) / (y1 - ys)) ** (1 / .85)); return a * Math.sqrt(1 - s * s); };
  surf(g, 2, 22, (u, v) => [(u * 2 - 1) * inner(1 - (1 - v) ** 1.7), y0 + (y1 - y0) * (1 - (1 - v) ** 1.7), .035], F, { paint: 5, rough: .24 }, (u, v) => { const q = 1 - (1 - v) ** 1.7; return [.5 + (u - .5) * inner(q) / a, .02 + q * .98, .0]; });
  const fp = planePath(L, .02, true); sweep(g, fp, [[.2, 0], [.18, .07], [.1, .11], [.04, .07]], WAL, true); sweep(g, fp, [[.04, .07], [.025, .095], [-.02, .085], [-.035, .01]], BRASS, true);
  // kamçı kıvrımları + tepe zambağı
  for (const s of [-1, 1]) { vine(g, [[s * 1.3, 2.45, .06], [s * 1.36, 3.6, .1], [s * 1.18, 4.7, .09], [s * 1.38, 5.7, .11], [s * 1.0, 6.6, .12], [s * .45, 6.98, .12], [s * .18, 6.78, .13], [s * .34, 6.62, .13]], .04, .016, 34, 5, BRASS); vine(g, [[s * 1.27, 4.55, .09], [s * 1.5, 4.95, .1], [s * 1.46, 5.3, .1], [s * 1.33, 5.2, .1]], .024, .01, 14, 4, BRASS); vine(g, [[s * 1.3, 5.9, .1], [s * 1.52, 6.3, .11], [s * 1.36, 6.85, .11], [s * .95, 7.2, .1], [s * .7, 7.12, .1]], .026, .01, 18, 4, BRASS); }
  for (const [r, l] of [[-.95, .3], [-.45, .4], [0, .46], [.45, .4], [.95, .3]]) g.cyl(.005, .07, l, 5, -Math.sin(r) * l * .5, 6.93 + Math.cos(r) * l * .5, .13, { rz: r, sz: .55, ...BRASS });
  sweep(g, hp, [[.02, 7.3], [.1, 7.36], [.16, 7.5], [.2, 7.52], [.2, 7.6], [0, 7.62]], WAL);
}
/** Lale biçimli aplik: yerel +Z öne */
export function tulip(g: GeoBuilder, x: number, y: number, z: number, s: number, lamp?: { k: number; size: number }): void {
  g.push(x, y, z, 0, 0, 0, s); vine(g, [[0, -.42, 0], [0, -.3, .16], [0, -.12, .24], [0, .04, .2]], .026, .02, 10, 5, BRASS); g.ball(.05, 1, 0, -.42, .02, { ...BRASS, smooth: true });
  g.cyl(.12, .05, .2, 8, 0, .13, .2, { c: 0xffe3b0, emis: .62, rough: .4 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.cyl(.004, .03, .15, 4, Math.cos(a) * .115, .24, .2 + Math.sin(a) * .115, { c: 0xffd79a, emis: .5, rz: -Math.cos(a) * .35, rx: Math.sin(a) * .35 }); }
  const p = new THREE.Vector3(0, .17, .2).applyMatrix4(g.m); if (lamp) LAMPS.push({ x: p.x, y: p.y, z: p.z, size: lamp.size, k: lamp.k }); g.pop();
}
export function buildShell(): THREE.BufferGeometry {
  const g = new GeoBuilder(), S = SHELL;
  for (let i = 0; i < 4; i++) { const zc = (RIBS[i] + RIBS[i + 1]) / 2; for (const s of [-1, 1]) { g.push(s * W, 0, zc, -s * Math.PI / 2); stageBay(g); g.pop(); } }
  // tavan: oluklu ceviz
  const ap = archPts(S.a, 0, S.ys, S.h, 40, S.pw, 1), arc = ap.slice(1, -1); surf(g, arc.length - 1, 1, (u, v) => { const p = arc[Math.round(u * (arc.length - 1))]; return [p[0], p[1], v ? 2.4 : -13]; }, [0, 6, -5], { c: 0x4a2b1b, paint: 9, rough: .55 });
  // kaburgalar
  for (const z of RIBS) { const legs = archPts(S.a, 0, S.ys, S.h, 40, S.pw, 1); const p = planePath(legs, z, false).map(q => ({ p: q.p, n: [-q.n[0], -q.n[1], 0] as P3, b: q.b })); sweep(g, p, [[0, -.27], [.16, -.24], [.2, -.17], [.32, -.12], [.32, .12], [.2, .17], [.16, .24], [0, .27]], WAL); sweep(g, p, [[.318, -.06], [.345, -.035], [.345, .035], [.318, .06]], BRASS); }
  for (const s of [-1, 1]) for (const z of RIBS) { if (z > 2 || z < -12) continue; g.push(s * W, 0, z, -s * Math.PI / 2); g.box(.62, .3, .42, 0, .15, .16, WAL_D); tulip(g, 0, 3.62, .33, 1.05, { k: .8, size: 1.7 }); g.pop(); }
  // tavan tomurcukları (kaburga tepesi)
  for (const z of RIBS) g.ball(.16, 1, 0, S.ys + S.h - .36, z, { ...BRASS, smooth: true, sy: 1.5 });
  prosceniumStatic(g); mainArch(g);
  return g.build();
}

const PR = PROSCENIUM, PX = PR.w / 2, PY0 = PR.y0, PY1 = PR.y0 + PR.h;
const rrect = (x: number, y0: number, y1: number, r: number, seg: number): P2[] => { const o: P2[] = []; for (const [sx, cy, a0] of [[1, y0 + r, -Math.PI / 2], [1, y1 - r, 0], [-1, y1 - r, Math.PI / 2], [-1, y0 + r, Math.PI]] as const) for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; o.push([sx * (x - r) + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };
/** Oyuncak tiyatronun ağzı: sabit çerçeve ve dişli yatağı. Ağzın içi dekorundur. */
function prosceniumStatic(g: GeoBuilder): void {
  const z = PR.z, S = SHELL, F: P3 = [0, 4, 60], back: PrimOpts = { c: 0x0b2a2f, paint: 6, rough: .85 };
  for (const s of [-1, 1]) surf(g, 6, 1, (u, v) => { const x = s * (PX + (W - PX) * u); return [x, v * Math.max(S.ys, archY(x, S.a, S.ys, S.h, S.pw)), z - .1]; }, F, back);
  surf(g, 30, 1, (u, v) => { const x = (u * 2 - 1) * PX; return [x, v ? archY(x, S.a, S.ys, S.h, S.pw) : PY1, z - .1]; }, F, back);
  surf(g, 1, 1, (u, v) => [(u * 2 - 1) * PX, v * PY0, z - .02], F, WAL_D); const by: PathPt[] = [-PX, PX].map(x => ({ p: [x, 0, z - .02], n: [0, 0, 1], b: [0, 1, 0] })); sweep(g, by, [[.1, 0], [.1, .1], [.02, .14]], WAL);
  // köşe dolguları (dik köşe ile yuvarlak hat arası)
  const r = .85; for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const cx = sx * (PX - r), cy = (sy > 0 ? PY1 : PY0) - sy * r, sh = new THREE.Shape(); sh.moveTo(sx * PX, cy + sy * r); sh.lineTo(sx * PX, cy); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; sh.lineTo(cx + sx * Math.cos(a) * r, cy + sy * Math.sin(a) * r); } g.add(new THREE.ShapeGeometry(sh), 0, 0, z + .0, WAL); }
  const fr = planePath(rrect(PX, PY0, PY1, r, 7), z - .02, true);
  sweep(g, fr, [[.46, 0], [.44, .1], [.36, .2], [.24, .24]], WAL, true); sweep(g, fr, [[.24, .24], [.2, .28], [.14, .26], [.12, .2]], BRASS, true); sweep(g, fr, [[.12, .2], [.05, .12], [.0, .1]], { c: PAL.petrolDark, rough: .4 }, true); sweep(g, fr, [[.0, .1], [-.02, .14], [-.07, .1], [-.08, -.1]], BRASS, true);
  // boncuk dizisi
  const peri = rrect(PX + .3, PY0 - .3, PY1 + .3, r + .3, 7); let carry = 0; for (let i = 0; i < peri.length; i++) { const a = peri[i], b = peri[(i + 1) % peri.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (carry < l) { const t = carry / l; g.add(OCT, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z + .225, { ...BRASS, sx: .055, sy: .055, sz: .045 }); carry += .36; } carry -= l; }
  // alt orta yazısız kartuş ve yan kıvrımlar
  for (const s of [-1, 1]) { vine(g, [[s * 1.1, .5, z + .06], [s * 2.6, .72, z + .08], [s * 4.2, .32, z + .08], [s * 5.8, .62, z + .08], [s * 7.2, .4, z + .08], [s * 7.7, .6, z + .08], [s * 7.3, .7, z + .08]], .05, .018, 40, 5, BRASS); vine(g, [[s * 3.1, .66, z + .08], [s * 3.7, .78, z + .08], [s * 4.1, .62, z + .08], [s * 3.85, .54, z + .08]], .026, .01, 14, 4, BRASS); }
  g.cyl(.42, .46, .1, 24, 0, .5, z + .05, { rx: Math.PI / 2, ...BRASS, smooth: true }).cyl(.32, .32, .12, 24, 0, .5, z + .06, { rx: Math.PI / 2, c: PAL.petrol, rough: .3, smooth: true });
  // dişli yatağı rayları
  for (const s of [-1, 1]) { for (const x of [9.98, 10.72]) g.box(.05, 7.4, .05, s * x, 4.5, z - .06, BRASS_D); for (let y = 1; y < 8.6; y += 1.24) g.box(.86, .06, .04, s * 10.35, y, z - .05, BRASS_D); }
}
const OCT = new THREE.OctahedronGeometry(1, 0);
export function buildGears(): THREE.BufferGeometry {
  const t = new GearTrain(), z = PR.z + .06, C1 = [PAL.brass, 0xb37a34, 0xd9b161, PAL.brassDark], C2 = [0x9c6a3a, PAL.brassDark, 0x7f8f7a];
  for (const s of [-1, 1]) {
    const L: [number, number][] = ([[20, 10.24], [12, 9.98], [26, 10.16], [10, 10.6], [18, 10.0], [10, 10.4], [12, 9.98]] as [number, number][]).map(([n, x]) => [n, s * x]);
    const o = t.chain(L, s * 10.24, 1.75, z + .24, 'up', 1, s * .5, C1); const big = o[2]; t.mainspring(big.x, big.y, z + .4, .12, pitchR(26) * .72, 6.5); t.key(big.x, big.y, z + .49, .5, big.ratio * .5);
    t.key(o[4].x, o[4].y, z + .36, .3, o[4].ratio);
    // arka plan: yavaş, koyu ikinci takım
    t.chain([[26, s * 10.1], [16, s * 10.55], [22, s * 10.0], [14, s * 10.5], [24, s * 10.1]], s * 10.1, 1.2, z - .06, 'up', 1, -s * .22, C2); t.balance(s * 9.72, 8.35, z + .34, .36);
    // üst kiriş: ortadaki kurma çarkından iki yana
    t.chain([[40, 9.95], [14, 10.5], [22, 10.65], [12, 10.4], [18, 10.45], [10, 10.3], [16, 10.2], [12, 10.0]], 0, 9.95, z + .24, 'side', s, .25, C1, true);
  }
  t.gear(40, 0, 9.95, z + .24, .25, 0, { c: PAL.brass }, 9, .1); t.key(0, 9.95, z + .5, .95, .25, .4); return t.build();
}

/** Salon-sahne kemeri (seyirciye bakan yüz) ve toplanmış ana perde */
function mainArch(g: GeoBuilder): void {
  const A = ARCH, zf = 2.62, pts = archPts(A.a, -1.1, A.ys, A.h, 36, A.pw, 4), n = pts.length - 1, top = 10.4, WX = STAGE.hallHalfW;
  const out = (p: P2): P2 => { if (p[1] <= A.ys) return [Math.sign(p[0]) * WX, p[1]]; const dx = p[0], dy = p[1] - A.ys, k = Math.min(WX / Math.max(1e-4, Math.abs(dx)), (top - A.ys) / Math.max(1e-4, dy)); return [dx * k, A.ys + dy * k]; };
  surf(g, n, 3, (u, v) => { const p = pts[Math.round(u * n)], q = out(p); return [p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v, zf]; }, [0, 4, 50], { c: 0x11444a, paint: 6, rough: .85 });
  const pa = planePath(pts, zf, false).map(q => ({ ...q, n: [q.n[0], q.n[1], 0] as P3 }));
  sweep(g, pa, [[.95, 0], [.92, .1], [.78, .16], [.7, .3], [.5, .34]], WAL); sweep(g, pa, [[.5, .34], [.46, .4], [.38, .4], [.34, .34]], BRASS); sweep(g, pa, [[.34, .34], [.2, .2], [.06, .3]], { c: PAL.petrolLight, rough: .35 }); sweep(g, pa, [[.06, .3], [.02, .36], [-.05, .34], [-.08, .2]], BRASS); sweep(g, pa, [[-.08, .2], [-.08, .02], [-.02, -.04], [-.02, -.44], [-.08, -.5]], WAL);
  sweep(g, pa, [[.78, .162], [.74, .2], [.71, .29]], BRASS_D);
  // kemer ampulleri
  let L = 0; for (let i = 1; i <= n; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const cnt = 57; let acc = 0, k = 0; for (let i = 1; i <= n; i++) { const a = pa[i - 1], b = pa[i], l = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]); while (k < cnt && (k + .5) * L / cnt <= acc + l) { const t = ((k + .5) * L / cnt - acc) / l; const nx = a.n[0] + (b.n[0] - a.n[0]) * t, ny = a.n[1] + (b.n[1] - a.n[1]) * t, x = a.p[0] + (b.p[0] - a.p[0]) * t + nx * .2, y = a.p[1] + (b.p[1] - a.p[1]) * t + ny * .2; if (y > .2) { g.ball(.065, 1, x, y, zf + .26, { c: 0xffdf9e, emis: .7 }); LAMPS.push({ x, y, z: zf + .27, size: .55, k: .55 }); } k++; } acc += l; }
  // kilit taşı: madalyon + kıvrımlar
  const ky = A.ys + A.h + .28; g.cyl(.62, .7, .26, 28, 0, ky, zf + .4, { rx: Math.PI / 2, ...BRASS, smooth: true }).cyl(.5, .5, .3, 28, 0, ky, zf + .41, { rx: Math.PI / 2, c: PAL.petrol, rough: .3, smooth: true }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.box(.035, .1, .03, Math.sin(a) * .4, ky + Math.cos(a) * .4, zf + .57, { ...BRASS, rz: -a }); } g.box(.05, .34, .03, .06, ky + .15, zf + .58, { c: PAL.ivory, rz: -.35 }).box(.05, .24, .03, -.1, ky + .04, zf + .58, { c: PAL.ivory, rz: 1.15 });
  for (const s of [-1, 1]) { vine(g, [[s * .6, ky, zf + .36], [s * 1.5, ky + .3, zf + .34], [s * 2.6, ky - .1, zf + .34], [s * 3.8, ky + .12, zf + .3], [s * 4.4, ky - .15, zf + .3], [s * 4.0, ky - .32, zf + .3]], .09, .025, 40, 6, BRASS); vine(g, [[s * 1.9, ky + .22, zf + .34], [s * 2.6, ky + .42, zf + .3], [s * 3.0, ky + .2, zf + .3], [s * 2.7, ky + .08, zf + .3]], .045, .015, 16, 5, BRASS);
    // yan niş panosu (kemer ile loca arası)
    const px = s * 12.75; surf(g, 1, 1, (u, v) => [px + (u - .5) * 1.5, 2.9 + v * 3.0, zf + .03], [0, 4, 60], { paint: 5, rough: .25 }, (u, v) => [u, v, .5]); const f = planePath([[px + .78, 2.86], [px + .78, 5.94], [px - .78, 5.94], [px - .78, 2.86]], zf, true); sweep(g, f, [[.16, 0], [.14, .1], [.02, .12], [-.03, .02]], BRASS, true); tulip(g, px, 1.95, zf + .05, 1.3, { k: .8, size: 1.9 }); }
  // sahne alnı (parterden görünen ön yüz) + ayak ışığı kabukları
  const lip: PathPt[] = []; for (let i = 0; i <= 24; i++) { const x = (i / 12 - 1) * W, dz = -1.4 * x / (W * W), l = Math.hypot(1, dz); lip.push({ p: [x, 0, lipZ(x)], n: [-dz / l, 0, 1 / l], b: [0, 1, 0] }); }
  sweep(g, lip, [[-.02, -1.1], [.06, -1.1], [.06, -.95], [0, -.9], [0, -.16], [.05, -.1]], WAL); sweep(g, lip, [[.05, -.1], [.09, -.07], [.09, -.01], [.05, .02], [-.04, .005]], BRASS);
  for (let i = 0; i < 21; i++) { const x = (i / 20 - .5) * 2 * 9.8, zz = lipZ(x); g.cyl(.02, .15, .2, 7, x, .09, zz - .06, { ...BRASS, sz: .45 }).ball(.05, 1, x, .07, zz - .17, { c: 0xffdca0, emis: .5 }); if (i < 20) { const xm = x + .49, z1 = lipZ(xm); g.box(.62, .5, .03, xm, -.53, z1 + .01, { ...WAL_D, ry: Math.atan(1.4 * xm / (W * W)) }); } }
  curtain(g);
}
/** Ana perde: yanlarda bağlanmış iki kanat + üstte salkım (kemer içinde, sahne tarafında) */
function curtain(g: GeoBuilder): void {
  const zc = 1.75, V: PrimOpts = { c: 0x14585c, paint: 2, rough: .95 }, tieY = 2.9, topY = 9.9;
  for (const s of [-1, 1]) {
    surf(g, 90, 14, (u, v) => {
      const y = topY * v + .03 * (1 - v), t = y / tieY; let w = y > tieY ? 1.0 + 2.6 * Math.pow((y - tieY) / (topY - tieY), .75) : 1.0 + .75 * (1 - t) ** .7; const pinch = Math.exp(-((y - tieY) ** 2) / .5); w *= 1 - .3 * pinch;
      const x = 10.95 - u * w - (y > tieY ? 0 : 0), ph = u * Math.PI * 2 * 9.5, amp = .12 * (1 - .45 * pinch) * (.8 + .2 * Math.sin(u * 23)); const sag = y > tieY ? -Math.sin((y - tieY) / (topY - tieY) * Math.PI) * .22 * u : 0;
      return [s * (x), y + sag, zc + Math.sin(ph + Math.sin(y * .8) * .5) * amp + .1 * Math.sin(u * 7 + y)]; }, [s * 8, 4, 60], V);
    // pirinç saçak ve kordon
    vine(g, [[s * 11, tieY + .2, zc + .1], [s * 10.6, tieY, zc + .26], [s * 10.2, tieY - .05, zc + .24], [s * 10.02, tieY + .05, zc - .1]], .055, .055, 12, 6, BRASS); g.ball(.12, 1, s * 10.45, tieY - .12, zc + .3, { ...BRASS, smooth: true }).cyl(.05, .15, .5, 10, s * 10.45, tieY - .5, zc + .3, { c: PAL.brass, metal: .3, rough: .7 });
  }
  const nS = 7; for (let k = 0; k < nS; k++) { const x0 = -10.4 + k * 20.8 / nS, w = 20.8 / nS; const sw = (u: number, v: number): P3 => { const d = Math.sin(u * Math.PI), y1 = 10.1, y0 = 8.75 - .62 * d; const y = y1 + (y0 - y1) * v; return [x0 + u * w, y, zc + .35 + .1 * Math.sin(v * 21 + d * 2.5) * d * v + .22 * d * v]; }; surf(g, 14, 12, sw, [x0, 5, 60], V); vine(g, [0, .25, .5, .75, 1].map(u => sw(u, 1)), .035, .035, 14, 5, BRASS); if (k) g.cyl(.03, .17, 1.0, 9, x0, 8.95, zc + .5, V).cyl(.06, .15, .3, 9, x0, 8.33, zc + .5, { c: PAL.brass, metal: .3, rough: .7 }).ball(.1, 1, x0, 9.45, zc + .5, { ...BRASS, smooth: true }); }
}
