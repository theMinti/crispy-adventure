// Seyirci salonu: parter zemini, at nalı duvar, iki kat loca/balkon, tavan eteği + rozet, arka kapı; avize geometrisi.
import * as THREE from 'three';
import { STAGE } from '../../core/layout';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { PAL } from '../shared/stage';
import { planePath, surf, sweep, vine, type P2, type P3, type PathPt } from './kit';
import { BALCONIES, balconyPoint, BOXES, HORSE, houseFloorY, RAIL } from './seating';
import { BRASS, BRASS_D, WAL, WAL_D, tulip } from './stageParts';
import { LAMPS } from './lamps';
const C: P3 = [0, 4, 12], BAYS = 11;
/** At nalı yolu; d: korkuluktan geriye, n = salonun içine */
function horsePath(d: number, zs: number, seg = 40): PathPt[] {
  const o: PathPt[] = []; const st = (s: 1 | -1, z: number): PathPt => ({ p: [s * (HORSE.ax + d), 0, z], n: [-s, 0, 0], b: [0, 1, 0] });
  o.push(st(1, zs)); for (let i = 0; i <= seg; i++) { const q = balconyPoint(i / seg, d); o.push({ p: [q.x, 0, q.z], n: [-q.nx, 0, -q.nz], b: [0, 1, 0] }); } o.push(st(-1, zs)); return o;
}
const wallPt = (t: number): [number, number] => { const a = t * Math.PI; return [HORSE.wallAx * Math.cos(a), HORSE.z0 + HORSE.wallBz * Math.sin(a)]; };
function wallPath(zs: number, seg = 44): PathPt[] { const o: PathPt[] = [{ p: [HORSE.wallAx, 0, zs], n: [-1, 0, 0], b: [0, 1, 0] }]; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI, [x, z] = wallPt(i / seg); let nx = Math.cos(a) / HORSE.wallAx, nz = Math.sin(a) / HORSE.wallBz; const l = Math.hypot(nx, nz); o.push({ p: [x, 0, z], n: [-nx / l, 0, -nz / l], b: [0, 1, 0] }); } o.push({ p: [-HORSE.wallAx, 0, zs], n: [1, 0, 0], b: [0, 1, 0] }); return o; }

export function buildHouse(): THREE.BufferGeometry {
  const g = new GeoBuilder(), zs = 2.6, WP = wallPath(zs), H0 = 10;
  // zemin
  surf(g, 26, 34, (u, v) => { const z = 2.4 + (STAGE.hallBack - 2.4) * Math.sin(v * Math.PI / 2), w = z <= HORSE.z0 ? HORSE.wallAx : HORSE.wallAx * Math.sqrt(Math.max(0, 1 - ((z - HORSE.z0) / HORSE.wallBz) ** 2)); const x = (u * 2 - 1) * w; return [x, houseFloorY(x, z), z]; }, [0, 60, 12], { c: 0xffffff, paint: 8, rough: .85 });
  // dış duvar: her katta süpürgelik, lambri, kumaş, silme
  const lev = [[-1.1, BALCONIES[0].under], [BALCONIES[0].floorY, BALCONIES[1].under], [BALCONIES[1].floorY, H0]];
  lev.forEach(([a, b], k) => { const d0 = k ? a + .95 : 1.15; sweep(g, WP, [[.05, a], [.05, d0 - .12], [.0, d0 - .1]], { ...WAL_D, paint: .5 }); sweep(g, WP, [[.0, d0 - .1], [.1, d0 - .07], [.1, d0], [.0, d0 + .02]], WAL); sweep(g, WP, [[.0, d0 + .02], [.0, b]], { c: k === 1 ? 0x3d1c30 : 0x0f3f45, paint: 6, rough: .85 }); });
  // döşeme altları ve üstleri
  const DP = horsePath(0, HORSE.zStart - .1, 44), ring = (y: number, up: boolean, o: PrimOpts, i0 = 0) => surf(g, WP.length - 1 - i0 * 2, 1, (u, v) => { const i = Math.round(u * (WP.length - 1 - i0 * 2)) + i0, w = WP[i].p, a = DP[i].p; const zz = i === 0 || i === WP.length - 1 ? HORSE.zStart - .1 : 0; return [a[0] + (w[0] - a[0]) * v, y, zz ? zz : a[2] + (w[2] - a[2]) * v]; }, [0, up ? 80 : -80, 12], o);
  for (const b of BALCONIES) { ring(b.under, false, { c: 0x5b7d76, rough: .7 }); ring(b.floorY, true, { c: PAL.plum, paint: 0, rough: .95 }); }
  ring(H0, false, { c: 0x5b7d76, rough: .7 });
  // balkon ikinci sıra basamağı
  const SP: PathPt[] = []; for (let i = 0; i <= 40; i++) { const q = balconyPoint(i / 40, 1.32); SP.push({ p: [q.x, 0, q.z], n: [-q.nx, 0, -q.nz], b: [0, 1, 0] }); }
  for (const b of BALCONIES) { sweep(g, SP, [[0, b.floorY], [0, b.floorY + RAIL.rowStep]], WAL_D); surf(g, 40, 1, (u, v) => { const p = SP[Math.round(u * 40)].p, w = wallPt(u); return [p[0] + (w[0] - p[0]) * v, b.floorY + RAIL.rowStep, p[2] + (w[1] - p[2]) * v]; }, [0, 80, 12], { c: PAL.plum, rough: .95 }); }
  // korkuluk göğsü: şişkin profil, lake petrol, pirinç silmeler
  for (const b of BALCONIES) { const f = b.floorY, u = b.under; const P = (a: P2[], o: PrimOpts) => sweep(g, DP, a, o);
    P([[-.05, u], [.06, u], [.1, u + .06], [.05, u + .14]], BRASS_D); P([[.05, u + .14], [.2, u + .2], [.24, u + .34], [.16, f + .04]], { c: 0x7fa69c, rough: .5 }); P([[.16, f + .04], [.2, f + .06], [.2, f + .1], [.13, f + .13]], BRASS);
    P([[.13, f + .13], [.22, f + .24], [.25, f + .38], [.2, f + .54], [.1, f + .64]], { c: 0x1d5b60, rough: .32 }); P([[.1, f + .64], [.15, f + .67], [.15, f + .72], [.12, f + .74]], BRASS); P([[.12, f + .74], [.14, b.railTop - .03], [.1, b.railTop], [-.1, b.railTop], [-.12, b.railTop - .06]], { c: PAL.plum, paint: 2, rough: .9 }); P([[-.12, b.railTop], [-.12, f]].reverse() as P2[], WAL_D); }
  // saçak (üst kat başlığı)
  sweep(g, DP, [[-.2, H0 - .5], [.02, H0 - .5], [.06, H0 - .42], [.02, H0 - .34], [.02, H0 - .12], [.14, H0 - .02], [.2, H0 + .12], [.32, H0 + .22], [.32, H0 + .3], [0, H0 + .42]], { c: 0x7fa69c, rough: .5 }); sweep(g, DP, [[.055, H0 - .45], [.08, H0 - .42], [.055, H0 - .39]], BRASS); sweep(g, DP, [[.315, H0 + .215], [.35, H0 + .26], [.315, H0 + .305]], BRASS);
  // sütunlar + korkuluk madalyonları + lambalar + salkım perdeler
  type Q = { x: number; z: number; ry: number; nx: number; nz: number }; const posts: Q[] = [];
  for (let i = 0; i <= BOXES.perSide; i++) posts.push({ x: HORSE.ax, z: BOXES.z0 + i * BOXES.width, ry: -Math.PI / 2, nx: -1, nz: 0 });
  for (let k = 1; k < BAYS; k++) { const q = balconyPoint(k / BAYS); posts.push({ x: q.x, z: q.z, ry: Math.atan2(-q.nx, -q.nz), nx: -q.nx, nz: -q.nz }); }
  for (let i = BOXES.perSide; i >= 0; i--) posts.push({ x: -HORSE.ax, z: BOXES.z0 + i * BOXES.width, ry: Math.PI / 2, nx: 1, nz: 0 });
  const colm = (y0: number, y1: number) => { const h = y1 - y0; g.cyl(.05, .062, h - .34, 8, 0, y0 + h / 2 - .02, 0, { c: 0xa9c4b6, rough: .3, smooth: true }).cyl(.075, .09, .12, 8, 0, y0 + .06, 0, BRASS).cyl(.15, .06, .24, 8, 0, y1 - .12, 0, { ...BRASS, smooth: true }); };
  for (const p of posts) {
    g.push(p.x, 0, p.z, p.ry); g.push(0, 0, -.05); colm(BALCONIES[0].railTop, BALCONIES[1].under); colm(BALCONIES[1].railTop, H0 - .48); g.pop();
    for (const b of BALCONIES) { g.push(0, b.floorY + .4, .24); g.cyl(.17, .19, .07, 12, 0, 0, 0, { rx: Math.PI / 2, ...BRASS, smooth: true }); for (const s of [-1, 1]) vine(g, [[s * .14, 0, .02], [s * .34, .14, .02], [s * .56, -.08, .0], [s * .72, .06, -.01], [s * .62, .14, -.01]], .024, .008, 12, 4, BRASS); g.ball(.085, 1, 0, .0, .09, { c: 0xffdf9e, emis: .7, smooth: true }); g.pop(); LAMPS.push({ x: p.x + p.nx * .36, y: b.floorY + .4, z: p.z + p.nz * .36, size: 1.0, k: .7 }); }
    g.pop();
    // parter sütunları biraz geride
    const fx = p.x - p.nx * .35, fz = p.z - p.nz * .35; g.push(fx, 0, fz, p.ry); colm(houseFloorY(fx, fz), BALCONIES[0].under); g.pop();
  }
  const V: PrimOpts = { c: 0x14585c, paint: 2, rough: .95 }, V2: PrimOpts = { c: PAL.plum, paint: 2, rough: .95 };
  for (let i = 0; i < posts.length - 1; i++) { const a = posts[i], b = posts[i + 1]; if (Math.abs(a.x - b.x) > 6) continue; [BALCONIES[1].under, H0 - .48].forEach((y, k) => { surf(g, 10, 4, (u, v) => { const d = Math.sin(u * Math.PI), nx = a.nx + (b.nx - a.nx) * u, nz = a.nz + (b.nz - a.nz) * u, o = -.02 + .07 * Math.sin(v * 13) * d; return [a.x + (b.x - a.x) * u + nx * o, y - v * (.24 + .4 * d), a.z + (b.z - a.z) * u + nz * o]; }, C, k ? V : V2); surf(g, 10, 1, (u, v) => { const d = Math.sin(u * Math.PI); return [a.x + (b.x - a.x) * u + a.nx * .03, y - (.24 + .4 * d) - v * .07 + .02, a.z + (b.z - a.z) * u + a.nz * .03]; }, C, { c: PAL.brass, metal: .4, rough: .6 }); }); }
  // loca bölmeleri
  for (const s of [-1, 1]) for (let i = 0; i <= BOXES.perSide; i++) for (const b of BALCONIES) { const z = BOXES.z0 + i * BOXES.width, sh: [number, number][] = [[.1, 0], [2.8, 0], [2.8, 2.6], [2.2, 2.5], [1.5, 1.75], [.7, 1.3], [.1, 1.2]]; g.push(s * HORSE.ax, b.floorY, z, s > 0 ? 0 : Math.PI); g.extrude(sh, .07, 0, 0, 0, V2); g.pop(); }
  // duvar aplikleri (balkonların arkasında, parterde)
  const sconce = (x: number, y: number, z: number, ry: number) => { g.push(x, y, z, ry); tulip(g, 0, 0, .02, .8, { k: .55, size: 1.3 }); g.pop(); };
  for (const [y, k0] of [[1.75, 0], [4.9, 1], [8.3, 2]] as const) { for (const s of [-1, 1]) for (let i = 0; i < BOXES.perSide; i++) sconce(s * HORSE.wallAx, y, BOXES.z0 + (i + .5) * BOXES.width, -s * Math.PI / 2); for (let k = 0; k < BAYS; k++) { if (!k0 && k === 5) continue; const t = (k + .5) / BAYS, [x, z] = wallPt(t), a = t * Math.PI; sconce(x, y, z, Math.atan2(-Math.cos(a) / HORSE.wallAx, -Math.sin(a) / HORSE.wallBz)); } }
  // tavan eteği (yıldızlı) → çember → kubbe rozeti
  const plan: P2[] = []; const E = horsePath(0, zs, 40); for (const p of E) plan.push([p.p[0], p.p[2]]); for (let i = 1; i < 10; i++) plan.push([-HORSE.ax + 2 * HORSE.ax * i / 10, zs]); plan.push(plan[0]);
  const RC = 6.3, cz = 13.5, cy = 12.9; surf(g, plan.length - 1, 8, (u, v) => { const [x, z] = plan[Math.round(u * (plan.length - 1))], a = Math.atan2(z - cz, x), t = v * Math.PI / 2, kh = 1 - Math.cos(t), ky = Math.sin(t); return [x + (Math.cos(a) * RC - x) * kh, 10.4 + (cy - 10.4) * ky, z + (cz + Math.sin(a) * RC - z) * kh]; }, [0, 5, 13], { c: 0x092830, paint: 10, rough: .95 });
  // kaburga telleri
  for (let i = 0; i < 16; i++) { const a = (i + .5) / 16 * Math.PI * 2; let best = plan[0], bd = 9; for (const q of plan) { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(q[1] - cz, q[0]) - a), Math.cos(Math.atan2(q[1] - cz, q[0]) - a))); if (d < bd) { bd = d; best = q; } } const pts: P3[] = []; for (let k = 0; k <= 6; k++) { const t = k / 6 * Math.PI / 2, kh = 1 - Math.cos(t); pts.push([best[0] + (Math.cos(a) * RC - best[0]) * kh, 10.4 + (cy - 10.4) * Math.sin(t) - .05, best[1] + (cz + Math.sin(a) * RC - best[1]) * kh]); } vine(g, pts, .07, .05, 14, 5, BRASS); }
  const circ = (r: number, s = 48): PathPt[] => { const o: PathPt[] = []; for (let i = 0; i < s; i++) { const a = i / s * Math.PI * 2; o.push({ p: [Math.cos(a) * r, 0, cz + Math.sin(a) * r], n: [-Math.cos(a), 0, -Math.sin(a)], b: [0, 1, 0] }); } return o; };
  sweep(g, circ(RC), [[-.3, cy - .05], [-.1, cy - .22], [.1, cy - .2], [.16, cy - .06], [.05, cy + .1]], BRASS, true);
  surf(g, 48, 8, (u, v) => { const a = u * Math.PI * 2, r = RC * (1 - v); return [Math.cos(a) * r, cy + 1.9 * Math.sqrt(1 - (r / RC) ** 2 * .98) - .27, cz + Math.sin(a) * r]; }, [0, 0, cz], { c: 0xffffff, paint: 7, rough: .8 });
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, x = Math.cos(a) * (RC - .02), z = cz + Math.sin(a) * (RC - .02); g.ball(.09, 1, x, cy - .2, z, { c: 0xffdf9e, emis: .7 }); LAMPS.push({ x, y: cy - .22, z, size: .8, k: .5 }); }
  door(g);
  return g.build();
}
function door(g: GeoBuilder): void {
  const y = houseFloorY(0, 26.9), z = STAGE.hallBack - .12; g.push(0, y, z, Math.PI); const F: P3 = [0, 1.2, 60];
  void F; const arch: P2[] = [[1.25, 0], [1.25, 1.5]]; for (let i = 1; i < 14; i++) { const a = i / 14 * Math.PI; arch.push([1.25 * Math.cos(a), 1.5 + .85 * Math.sin(a)]); } arch.push([-1.25, 1.5], [-1.25, 0]);
  g.extrude(arch, .1, 0, 0, 0, WAL_D); const p = planePath(arch, .04, false); sweep(g, p, [[.24, 0], [.22, .1], [.12, .14], [.04, .1]], WAL); sweep(g, p, [[.04, .1], [.0, .13], [-.05, .02]], BRASS);
  for (const s of [-1, 1]) { g.box(1.14, 1.5, .07, s * .6, .78, .06, WAL); const oval: P2[] = []; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; oval.push([s * .6 + Math.cos(a) * .34, 1.02 + Math.sin(a) * .46]); } g.extrude(oval, .03, 0, 0, .09, { c: 0xffd08a, emis: .3, rough: .2 }); sweep(g, planePath(oval, .09, true), [[.05, 0], [.03, .04], [-.02, .03], [-.02, 0]], BRASS, true); vine(g, [[s * .6, .57, .12], [s * .74, .85, .12], [s * .48, 1.1, .12], [s * .64, 1.46, .12]], .016, .012, 12, 4, BRASS); g.box(.7, .26, .03, s * .6, .28, .1, WAL_D); vine(g, [[s * .1, .62, .1], [s * .13, .75, .2], [s * .13, 1.05, .2], [s * .1, 1.2, .1]], .022, .022, 10, 6, BRASS); }
  for (let i = 1; i < 6; i++) { const a = i / 6 * Math.PI; g.beam([Math.cos(a) * .2, 1.58, .07], [Math.cos(a) * 1.15, 1.58 + Math.sin(a) * .7, .07], .018, 4, BRASS); } surf(g, 16, 1, (u, v) => { const a = u * Math.PI; return [Math.cos(a) * 1.14 * v, 1.58 + Math.sin(a) * .7 * v, .055]; }, [0, 1, 60], { c: 0x9fd0c0, emis: .16, rough: .2 });
  for (const s of [-1, 1]) tulip(g, s * 1.85, 1.75, .02, .9, { k: .8, size: 1.5 }); g.pop();
}

/** Avize: üç pirinç çark halkası, küre lambalar, kristal askılar. Orijin gövde ortası, askı yukarı. */
export function buildChandelier(): { geo: THREE.BufferGeometry; lamps: P3[] } {
  const g = new GeoBuilder(), lamps: P3[] = [], cr: PrimOpts = { c: 0xcfe6e0, rough: .08, metal: .3, emis: .09 }, oct = new THREE.OctahedronGeometry(1, 0);
  const strand = (a: P3, b: P3, sag: number, n: number, s: number) => { for (let i = 1; i < n; i++) { const t = i / n; g.add(oct, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t, { ...cr, sx: s * .75, sy: s * 1.35, sz: s * .75, ry: i }); } };
  const tier = (r: number, y: number, n: number, s: number) => {
    g.add(new THREE.TorusGeometry(r, .035 * s, 6, 48), 0, y, 0, { ...BRASS, rx: Math.PI / 2 }).add(new THREE.TorusGeometry(r - .1 * s, .018 * s, 5, 48), 0, y + .05, 0, { ...BRASS, rx: Math.PI / 2 });
    for (let i = 0; i < n * 3; i++) { const a = i / (n * 3) * Math.PI * 2; g.box(.07 * s, .07 * s, .05 * s, Math.cos(a) * (r + .045 * s), y, Math.sin(a) * (r + .045 * s), { ...BRASS, ry: -a }); }
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), z = Math.sin(a), p: P3 = [c * (r + .22 * s), y + .22 * s, z * (r + .22 * s)]; vine(g, [[c * r, y, z * r], [c * (r + .16 * s), y - .1 * s, z * (r + .16 * s)], [c * (r + .24 * s), y + .02, z * (r + .24 * s)], [p[0], p[1] - .08 * s, p[2]]], .018 * s, .014 * s, 8, 4, BRASS); g.cyl(.07 * s, .03 * s, .05 * s, 8, p[0], p[1] - .07 * s, p[2], BRASS).ball(.085 * s, 1, p[0], p[1] + .02, p[2], { c: 0xffe6b8, emis: .95, smooth: true }); lamps.push([p[0], p[1] + .02, p[2]]);
      const a2 = (i + 1) / n * Math.PI * 2; strand([c * r, y - .03, z * r], [Math.cos(a2) * r, y - .03, Math.sin(a2) * r], .2 * s, 7, .03 * s); g.add(oct, c * r, y - .13 * s, z * r, { ...cr, sx: .035 * s, sy: .09 * s, sz: .035 * s }); } };
  tier(1.35, 0, 14, 1); tier(.88, .52, 9, .9); tier(.45, .95, 6, .8);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = Math.cos(a), z = Math.sin(a); vine(g, [[c * 1.35, 0, z * 1.35], [c * 1.05, .3, z * 1.05], [c * .88, .52, z * .88], [c * .6, .75, z * .6], [c * .45, .95, z * .45], [c * .16, 1.35, z * .16], [0, 1.6, 0]], .028, .02, 22, 5, BRASS); strand([c * 1.35, 0, z * 1.35], [c * .2, -.62, z * .2], .2, 13, .036); strand([c * .88, .5, z * .88], [c * 1.35, 0, z * 1.35], .12, 8, .028); }
  // orta gövde: kurma yayı kovanı + sarkıt
  g.cyl(.2, .26, .5, 14, 0, .55, 0, { ...BRASS, smooth: true }).cyl(.1, .2, .3, 14, 0, .95, 0, { ...BRASS, smooth: true }).ball(.24, 2, 0, .2, 0, { ...BRASS, smooth: true, sy: .8 }).cyl(.22, .05, .55, 12, 0, -.3, 0, { ...cr, emis: .12 }).ball(.12, 1, 0, -.64, 0, cr).add(oct, 0, -.88, 0, { ...cr, sx: .06, sy: .15, sz: .06 });
  g.cyl(.03, .03, 4, 6, 0, 3.55, 0, BRASS_D).cyl(.3, .42, .16, 14, 0, 2.86 - 0, 0, { ...BRASS, sx: .4, sz: .4 });
  return { geo: g.build(), lamps };
}
