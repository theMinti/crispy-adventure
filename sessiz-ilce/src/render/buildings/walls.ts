// Zemin kat duvarları (kapı/pencere boşluklarıyla) ve bahçe çitleri: kenar ızgarasından parçalı geometri.
import { E, type Building, type World } from '../../core/types';
import { hash } from '../../core/math';
import { ALL, FX, FXN, FY, FYN, FZ, FZN, Shell, runBox, runP, runQuad, type Run } from './shell';
import { DOORH, GARH, HEAD, INDUSTRIAL, S, SHOPS, SILL, T, VHEAD, VSILL, bldLook, roomFinish, type Finish, type Look } from './palette';

export const structural = (k: E): boolean => k === E.wall || k === E.window || k === E.door || k === E.garage;
export interface Ctx { w: World; look: (id: number) => Look }
export const kindAt = (w: World, x: number, z: number, ax: 0 | 1): E => x < 0 || z < 0 || x >= w.N || z >= w.N ? E.none : (ax ? w.edgeW : w.edgeN)[z * w.N + x];
export const bldAt = (w: World, x: number, z: number): number => x < 0 || z < 0 || x >= w.N || z >= w.N ? 0 : w.bld[z * w.N + x];
export const roomAt = (w: World, x: number, z: number): number => x < 0 || z < 0 || x >= w.N || z >= w.N ? 0 : w.room[z * w.N + x];
/** Oyuncunun kurduğu kapı/çit de aynı kenar türlerini kullanır; bunlar örneklerle çizilir. */
export const isBuiltEdge = (w: World, key: number): boolean => { const e = w.edges.get(key); return !!e && (e.kind === E.built || e.tier !== undefined); };

/** Kenarın iki yanı: [- yanı karo, + yanı karo] */
const sides = (x: number, z: number, ax: 0 | 1): [number, number, number, number] => ax ? [x - 1, z, x, z] : [x, z - 1, x, z];
/** Vitrin mi (dükkân cephesi)? */
export function isShopWindow(w: World, x: number, z: number, ax: 0 | 1): boolean {
  const [nx, nz, px, pz] = sides(x, z, ax), bn = bldAt(w, nx, nz), bp = bldAt(w, px, pz); if (bn && bp) return false; const b = w.buildings[bn || bp]; if (!b || !SHOPS.has(b.type) && b.type !== 'gas') return false; const r = w.rooms[bn ? roomAt(w, nx, nz) : roomAt(w, px, pz)]; return !!r && (r.type === 'shop' || r.type === 'dining');
}
const wallTop = (w: World, a: number, b: number): number => Math.max(w.buildings[a]?.wallH ?? 0, w.buildings[b]?.wallH ?? 0) || 2.2;

export function buildWalls(s: Shell, c: Ctx, cx0: number, cz0: number, cx1: number, cz1: number): void {
  const { w } = c, k = (x: number, z: number, ax: 0 | 1): E => { const e = kindAt(w, x, z, ax); return structural(e) && !isBuiltEdge(w, (z * w.N + x) * 2 + ax) ? e : E.none; };
  for (const ax of [0, 1] as const) {
    const L0 = ax ? cx0 : cz0, L1 = ax ? cx1 : cz1, A0 = ax ? cz0 : cx0, A1 = ax ? cz1 : cx1;
    for (let l = L0; l < L1; l++) for (let a = A0; a < A1;) {
      const X = (q: number) => ax ? l : q, Z = (q: number) => ax ? q : l, e = k(X(a), Z(a), ax); if (!e) { a++; continue; }
      const sig = (q: number): string => { const t = k(X(q), Z(q), ax), [nx, nz, px, pz] = sides(X(q), Z(q), ax); return `${t === E.window && isShopWindow(w, X(q), Z(q), ax) ? 99 : t}|${bldAt(w, nx, nz)}|${bldAt(w, px, pz)}|${roomAt(w, nx, nz)}|${roomAt(w, px, pz)}`; };
      const k0 = sig(a); let b = a + 1; while (b < A1 && k(X(b), Z(b), ax) && sig(b) === k0) b++;
      emitRun(s, c, k, ax, l, a, b, e, k0.startsWith('99')); a = b;
    }
  }
}

function setSide(s: Shell, id: number, room: number, other: number, c: Ctx): void {
  const { w } = c; if (id && room) { const f: Finish = roomFinish(w.rooms[room]); s.mat(f.surf, f.col, { hex2: f.col2, wear: f.wear, seed: f.seed, u: f.v }); return; }
  const o = other || id; if (!o) { s.mat(S.plaster, 0x9c9384, { hex2: 0x9c9384, wear: .75, seed: 40 }); return; } const L = c.look(o); s.mat(L.surf, L.col, { hex2: L.lower || L.col, wear: L.wear, seed: L.seed, u: L.lower ? 1 : 0, v: w.buildings[o].type === 'house' ? 0 : 1 });
}

function emitRun(s: Shell, c: Ctx, k: (x: number, z: number, ax: 0 | 1) => E, ax: 0 | 1, l: number, a0: number, a1: number, e: E, shop: boolean): void {
  const { w } = c, x = ax ? l : a0, z = ax ? a0 : l, [nx, nz, px, pz] = sides(x, z, ax), idN = bldAt(w, nx, nz), idP = bldAt(w, px, pz), rN = roomAt(w, nx, nz), rP = roomAt(w, px, pz), H = wallTop(w, idN, idP);
  s.who(idN, idP, 0, ax); const X = (q: number, d = 0) => ax ? l + d : q, Z = (q: number, d = 0) => ax ? q : l + d;
  // uç birleşimleri: düz devam → 0; tek dik duvar (köşe) → yarı kalınlık kadar uza; T → duvarın içine gömül
  const end = (v: number, dir: -1 | 1): { ext: number; cap: number } => {
    const cont = k(X(dir > 0 ? v : v - 1), Z(dir > 0 ? v : v - 1), ax); const pN = k(ax ? l - 1 : v, ax ? v : l - 1, (1 - ax) as 0 | 1), pP = k(ax ? l : v, ax ? v : l, (1 - ax) as 0 | 1);
    if (cont) return { ext: 0, cap: 1 }; if (pN && pP) return { ext: 0, cap: 1 }; return { ext: T, cap: pN || pP ? 2 : 1 };
  };
  const lo = end(a0, -1), hi = end(a1, 1), p0 = a0 - lo.ext, p1 = a1 + hi.ext;
  const piece = (y0: number, y1: number): void => {
    if (y1 - y0 < .02) return; s.from(y0); const B = (q0: number, q1: number, c0: number, c1: number, m: number) => ax ? s.box(c0, y0, q0, c1, y1, q1, m) : s.box(q0, y0, c0, q1, y1, c1, m);
    setSide(s, idN, rN, idP, c); B(p0, p1, l - T, l + T, ax ? FXN : FZN); setSide(s, idP, rP, idN, c); B(p0, p1, l - T, l + T, (ax ? FX : FZ) | FY | (y0 > 0 ? FYN : 0));
    // uç kapakları: köşede dış taraftaki karonun kaplaması
    for (const [q, d, E0] of [[p0, -1, lo], [p1, 1, hi]] as const) { const t = d < 0 ? a0 - 1 : a1; if (E0.cap === 2) { const tn = [ax ? l - 1 : t, ax ? t : l - 1] as const, tp = [ax ? l : t, ax ? t : l] as const, bn = bldAt(w, tn[0], tn[1]), bp = bldAt(w, tp[0], tp[1]), useN = !!k(ax ? l - 1 : (d < 0 ? a0 : a1), ax ? (d < 0 ? a0 : a1) : l - 1, (1 - ax) as 0 | 1); setSide(s, useN ? bn : bp, useN ? roomAt(w, tn[0], tn[1]) : roomAt(w, tp[0], tp[1]), idN || idP, c); }
      B(d < 0 ? q : q - .001, d < 0 ? q + .001 : q, l - T, l + T, ax ? (d < 0 ? FZN : FZ) : (d < 0 ? FXN : FX)); }
  };
  if (e === E.wall) piece(0, H); else if (e === E.window) { piece(0, shop ? VSILL : SILL); piece(shop ? VHEAD : HEAD, H); } else if (e === E.garage) piece(GARH, H); else piece(DOORH, H);
  // dış süpürgelik
  if ((idN === 0) !== (idP === 0) && (e === E.wall || e === E.window)) {
    const id = idN || idP, L = c.look(id), r: Run = { axis: ax, c: l, a0, a1, sgn: idN === 0 ? -1 : 1 }, tall = INDUSTRIAL.has(w.buildings[id].type) ? .22 : .34; s.from(0).mat(S.trim, L.plinth, { wear: .8, seed: L.seed });
    const cv = (v: number, dir: -1 | 1): number => { const o = r.sgn > 0 ? l : l - 1, i = r.sgn > 0 ? l - 1 : l, t = dir > 0 ? v : v - 1; const outB = bldAt(w, ax ? o : t, ax ? t : o), inB = bldAt(w, ax ? i : t, ax ? t : i); return outB ? -T : inB === id ? 0 : T + .035; };
    runBox(s, r, a0 - cv(a0, -1), a1 + cv(a1, 1), 0, Math.min(tall, e === E.window && shop ? VSILL - .04 : tall), T, T + .035, false, false);
  }
}

// ---------- Bahçe ----------
type FenceStyle = 'iron' | 'wire' | 'low' | 'picket';
/** En yakın binanın türü ve üslubuna göre çit biçimi */
function fenceStyle(w: World, x: number, z: number, kind: E): { st: FenceStyle; seed: number } {
  let bd = 16, bb: Building | null = null; for (const b of w.buildings) { if (!b) continue; const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1), d = dx + dz; if (d < bd) { bd = d; bb = b; } }
  const t = bb?.type, h = hash(bb?.style ?? 5, 31), seed = Math.floor(hash(bb?.style ?? 9, 33) * 255); if (kind === E.fence) return { st: !t || INDUSTRIAL.has(t) || t === 'gendarmerie' || t === 'gas' || h < .3 ? 'wire' : 'iron', seed }; return { st: t === 'barn' || h < .35 ? 'picket' : 'low', seed };
}
export function buildFences(s: Shell, c: Ctx, cx0: number, cz0: number, cx1: number, cz1: number): void {
  const { w } = c, ok = (e: E, x: number, z: number, ax: 0 | 1) => (e === E.fence || e === E.low || e === E.hedge) && !isBuiltEdge(w, (z * w.N + x) * 2 + ax);
  for (const ax of [0, 1] as const) { const L0 = ax ? cx0 : cz0, L1 = ax ? cx1 : cz1, A0 = ax ? cz0 : cx0, A1 = ax ? cz1 : cx1;
    for (let l = L0; l < L1; l++) for (let a = A0; a < A1;) { const e = kindAt(w, ax ? l : a, ax ? a : l, ax); if (!ok(e, ax ? l : a, ax ? a : l, ax)) { a++; continue; } let b = a + 1; while (b < A1 && kindAt(w, ax ? l : b, ax ? b : l, ax) === e && ok(e, ax ? l : b, ax ? b : l, ax)) b++;
      const r: Run = { axis: ax, c: l, a0: a, a1: b, sgn: 1 }, f = fenceStyle(w, ax ? l : (a + b) / 2, ax ? (a + b) / 2 : l, e); s.who(0, 0, 2, ax).from(0); if (e === E.hedge) hedge(s, r); else fence(s, r, f.st, f.seed); a = b; } }
}
function fence(s: Shell, r: Run, st: FenceStyle, seed: number): void {
  const wall = (h: number, col: number, surf: number): void => { s.mat(surf, col, { wear: .7, seed }); runBox(s, r, r.a0 - T, r.a1 + T, 0, h, -T, T, true, false); s.mat(S.trim, 0x7f796d, { wear: .8, seed }); runBox(s, r, r.a0 - T - .02, r.a1 + T + .02, h, h + .06, -T - .03, T + .03, true); };
  const cols = [0x8d8471, 0x7a7264, 0x8a7a68], col = cols[seed % 3], surf = seed & 4 ? S.stone : S.plaster;
  if (st === 'low') { wall(.72, col, surf); return; }
  if (st === 'picket') { s.mat(S.wood, 0x6d5a44, { wear: .8, seed }); for (let a = r.a0; a <= r.a1; a += 2) runBox(s, r, a - .05, a + .05, 0, .95, -.05, .05, true); for (const y of [.28, .66]) runBox(s, r, r.a0, r.a1, y, y + .07, -.02, .02, true);
    for (let a = r.a0 + .1, i = 0; a < r.a1 - .03; a += .2, i++) { const q = hash(i, r.c, r.a0 + r.axis * 7); if (q < .06) continue; const h = .78 + q * .14, lean = (hash(i, 3, r.c) - .5) * .08, p = (d: number, y: number, o: number) => runP(r, a + d + lean * y, y, o), n: [number, number, number] = r.axis ? [1, 0, 0] : [0, 0, 1]; s.poly([p(-.05, .06, .035), p(.05, .06, .035), p(.05, h, .035), p(-.05, h, .035)], n); s.poly([p(-.05, .06, -.035), p(.05, .06, -.035), p(.05, h, -.035), p(-.05, h, -.035)], [-n[0], 0, -n[2]]); } return; }
  if (st === 'iron') { wall(.34, col, surf); s.mat(S.metal, 0x3a3d3a, { wear: .6, seed }); for (let a = r.a0; a <= r.a1; a += 2) runBox(s, r, a - .03, a + .03, .4, 1.5, -.03, .03, true); for (const y of [.5, 1.36]) runBox(s, r, r.a0, r.a1, y, y + .035, -.018, .018, true); s.mat(S.bars, 0x3a3d3a, { wear: .6, seed }); runQuad(s, r, r.a0, r.a1, .4, 1.52, .004); runQuad(s, { ...r, sgn: -1 }, r.a0, r.a1, .4, 1.52, .004); return; }
  s.mat(S.trim, 0x7b776d, { wear: .7, seed }); for (let a = r.a0; a <= r.a1; a += 2.5) runBox(s, r, a - .05, a + .05, 0, 1.95, -.05, .05, true); s.mat(S.metal, 0x6d716d, { wear: .6, seed }); runBox(s, r, r.a0, r.a1, 1.78, 1.81, -.012, .012, true); s.mat(S.mesh, 0x7d817c, { wear: .5, seed }); runQuad(s, r, r.a0, r.a1, .04, 1.8, .003); runQuad(s, { ...r, sgn: -1 }, r.a0, r.a1, .04, 1.8, .003);
}
function hedge(s: Shell, r: Run): void {
  // düzensiz budanmış şimşir: 0.5 m'lik dilimlerden örülü kabuk
  const n = (r.a1 - r.a0) * 2, prof: [number, number][] = [[-.3, 0], [-.36, .5], [-.33, 1.15], [-.16, 1.42], [.16, 1.42], [.33, 1.15], [.36, .5], [.3, 0]]; s.mat(S.hedge, 0x4c5236, { hex2: 0x6a6440, wear: .5, seed: 7 });
  const P = (i: number, j: number) => { const h = (q: number) => hash(Math.round((r.a0 * 2 + i) * 13 + j), r.c * 2 + r.axis, q) - .5; const e = i === 0 ? .12 : i === n ? -.12 : 0; return runP(r, r.a0 + i / 2 + h(1) * .16 + e, Math.max(0, prof[j][1] + (prof[j][1] > 0 ? h(2) * .2 : 0)), prof[j][0] + h(3) * .12); };
  for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) { const m = j < 3 ? -1 : j > 3 ? 1 : 0; s.poly([P(i, j), P(i + 1, j), P(i + 1, j + 1)], r.axis ? [m, m ? .2 : 1, 0] : [0, m ? .2 : 1, m]); s.poly([P(i, j), P(i + 1, j + 1), P(i, j + 1)], r.axis ? [m, m ? .2 : 1, 0] : [0, m ? .2 : 1, m]); }
  for (const i of [0, n]) for (let j = 0; j < 7; j++) { const c0 = runP(r, i ? r.a1 - .06 : r.a0 + .06, .6, 0), d = i ? 1 : -1; s.poly([P(i, j), P(i, j + 1), c0], r.axis ? [0, 0, d] : [d, 0, 0]); }
}
export { ALL };
