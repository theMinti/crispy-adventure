// Üst katlar ve cephe eşyası: kat silmesi, sahte iç mekânlı pencereler, balkon, çamaşır, klima, tabela, tente.
import { E, type Building, type World } from '../../core/types';
import { hash } from '../../core/rng';
import { FY, FYN, Shell, runBox, runP, runQuad, type Run, type V3 } from './shell';
import { S, SHOPS, T, VHEAD, type Look } from './palette';
import { bldAt, isShopWindow, kindAt } from './walls';
import { dish, type Edge } from './roofs';
import { SIGNS } from './signs';

const CLOTH = [0x8d8f92, 0x7a4a44, 0x4f5f70, 0xa39a80, 0x5c6a58, 0x9a7a5a, 0xa9a9a2], AWN = [0x6e3e34, 0x47584c, 0x7d6c44, 0x4a5563, 0x66574a];
/** Kenarın dış cephesindeki açıklık türü */
const openAt = (w: World, r: Run, a: number): E => { const x = r.axis ? r.c : a, z = r.axis ? a : r.c; return kindAt(w, x, z, r.axis); };

/** Ana cephe: dış kapı ve vitrini en çok olan yön */
export function frontEdge(w: World, edges: Edge[]): Edge | undefined {
  let best: Edge | undefined, bs = -1; for (const e of edges) { let k = (e.a1 - e.a0) * .05; for (let a = e.a0; a < e.a1; a++) { const t = openAt(w, e, a); if (t === E.door) k += 3; else if (t === E.garage) k += 2; else if (t === E.window) k += isShopWindow(w, e.axis ? e.c : a, e.axis ? a : e.c, e.axis) ? 2 : .5; } if (k > bs) { bs = k; best = e; } } return best;
}

export function buildUpper(s: Shell, w: World, b: Building, L: Look, edges: Edge[], front: Edge | undefined): void {
  const H = b.wallH, h = (k: number, j = 0) => hash(b.style, k, 200 + j); s.who(b.id, b.id, 1).from(0); const shop = SHOPS.has(b.type) || !!b.sign;
  if (b.storeys > 1) edges.forEach((e, ei) => {
    const a0 = e.a0 - 0, a1 = e.a1, top = H * b.storeys; s.mat(L.surf, L.col, { hex2: L.col, wear: L.wear, seed: L.seed }); runBox(s, e, a0 - e.e0 * T, a1 + e.e1 * T, H, top, T - .02, T, false, false);
    // kat silmeleri
    s.mat(S.trim, L.trim, { wear: .75, seed: L.seed }); for (let k = 1; k < b.storeys; k++) runBox(s, e, a0 - e.e0 * (T + .05), a1 + e.e1 * (T + .05), H * k - .09, H * k + .07, T, T + .05);
    const isF = !!front && e.axis === front.axis && e.sgn === front.sgn, len = a1 - a0; if (len < 2 || (!isF && h(ei, 1) < .3)) return;
    const n = Math.max(1, Math.floor((len - .5) / (isF ? 2.1 : 2.7))), step = len / n, balc = isF ? Math.floor(h(ei, 2) * n) : -1, two = isF && n >= 5;
    for (let k = 1; k < b.storeys; k++) for (let i = 0; i < n; i++) { const m = a0 + step * (i + .5), y = H * k; const seed = Math.floor(hash(b.id * 31 + ei * 7 + i, k, 9) * 255); if ((k > 1 || !shop) && (i === balc || two && i === (balc + 3) % n)) balcony(s, e, m, y, Math.min(2.5, step - .15), H, L, seed); else win(s, e, m, y + .85, .62, 1.35, L, seed, isF); }
    if (isF && h(ei, 4) < .6) dish(s, ...runP(e, a0 + .5, top - .6, T + .1), e.axis ? e.sgn : .4, e.axis ? .4 : e.sgn);
    if (!isF || h(ei, 5) < .5) { s.mat(S.metal, 0x8a7a3a, { wear: .7 }); const pa = a0 + (h(ei, 6) < .5 ? .16 : len - .16); s.beam(runP(e, pa, top - .3, T + .04), runP(e, pa, H, T + .04), .02); }
  });
  if (front) facade(s, w, b, L, front, h);
}
function win(s: Shell, r: Run, m: number, y: number, hw: number, wh: number, L: Look, seed: number, front: boolean): void {
  s.mat(S.pane, CLOTH[seed % 7], { hex2: L.win, wear: seed / 255, seed, u: 0, v: 0 }); runQuad(s, r, m - hw, m + hw, y, y + wh, T + .012); s.mat(S.trim, L.trim, { wear: .7, seed: L.seed });
  runBox(s, r, m - hw - .08, m + hw + .08, y - .08, y, T, T + .13); runBox(s, r, m - hw - .07, m - hw, y, y + wh, T, T + .05, false, false); runBox(s, r, m + hw, m + hw + .07, y, y + wh, T, T + .05, false, false); runBox(s, r, m - hw - .07, m + hw + .07, y + wh, y + wh + .08, T, T + .06);
  if (seed % 5 === 0) ac(s, r, m + (seed & 1 ? .1 : -.1), y - .72); else if (front && seed % 7 === 1) { s.mat(S.trim, 0x7d4a35, { wear: .8 }); runBox(s, r, m - .4, m + .4, y, y + .16, T + .01, T + .15); s.mat(S.hedge, 0x5a5a34, { hex2: 0x6d5d38 }); runBox(s, r, m - .36, m + .36, y + .16, y + .3, T + .02, T + .16); }
}
function ac(s: Shell, r: Run, m: number, y: number): void { s.mat(S.metal, 0xa5a59c, { wear: .7 }); runBox(s, r, m - .4, m + .4, y, y + .52, T + .08, T + .36, true); s.mat(S.trim, 0x3a3b39, { wear: .6 }); runBox(s, r, m - .3, m + .08, y + .07, y + .45, T + .36, T + .365); s.mat(S.metal, 0x5a5c58, { wear: .8 }); runBox(s, r, m - .32, m - .28, y - .06, y, T, T + .36); runBox(s, r, m + .28, m + .32, y - .06, y, T, T + .36); }

function balcony(s: Shell, r: Run, m: number, y: number, wd: number, H: number, L: Look, seed: number): void {
  const d = 1.05, a0 = m - wd / 2, a1 = m + wd / 2, solid = seed % 3 === 0, rail = 1; s.mat(S.trim, 0x8a857a, { wear: .85, seed: L.seed }); runBox(s, r, a0, a1, y - .1, y + .05, T, T + d);
  // balkon kapısı + yan pencere
  s.mat(S.pane, CLOTH[seed % 7], { hex2: L.win, wear: seed / 255, seed, u: 1, v: 0 }); runQuad(s, r, m - .8, m + .8, y + .06, y + 2.15, T + .012); s.mat(S.trim, L.trim, { wear: .7, seed: L.seed }); runBox(s, r, m - .87, m + .87, y + 2.15, y + 2.23, T, T + .05); runBox(s, r, m - .87, m - .8, y + .05, y + 2.15, T, T + .05); runBox(s, r, m + .8, m + .87, y + .05, y + 2.15, T, T + .05);
  const ends: Run[] = [{ axis: (1 - r.axis) as 0 | 1, c: a0, a0: Math.min(r.c + r.sgn * T, r.c + r.sgn * (T + d)), a1: Math.max(r.c + r.sgn * T, r.c + r.sgn * (T + d)), sgn: -1 }, { axis: (1 - r.axis) as 0 | 1, c: a1, a0: Math.min(r.c + r.sgn * T, r.c + r.sgn * (T + d)), a1: Math.max(r.c + r.sgn * T, r.c + r.sgn * (T + d)), sgn: 1 }];
  if (solid) { s.mat(L.surf, L.lower || L.col, { hex2: L.col, wear: Math.min(1, L.wear + .2), seed: L.seed }); runBox(s, r, a0, a1, y + .05, y + .92, T + d - .1, T + d, true, false); for (const q of ends) runBox(s, q, q.a0, q.a1, y + .05, y + .92, -.1, 0, true, false); s.mat(S.metal, 0x4a4c48, { wear: .7 }); runBox(s, r, a0, a1, y + .98, y + 1.02, T + d - .07, T + d - .03, true); }
  else { s.mat(S.metal, 0x3c3e3b, { wear: .7 }); runBox(s, r, a0, a1, y + rail, y + rail + .04, T + d - .05, T + d - .01, true); for (const q of ends) runBox(s, q, q.a0, q.a1, y + rail, y + rail + .04, -.05, -.01, true); for (const a of [a0 + .02, a1 - .02]) runBox(s, r, a - .02, a + .02, y + .05, y + rail, T + d - .05, T + d - .01, true); s.mat(S.bars, 0x3c3e3b, { wear: .6 }); for (const q of [{ ...r, c: r.c + r.sgn * (T + d - .03) }, ends[0], ends[1]] as Run[]) { const b0 = q.axis === r.axis ? a0 : q.a0, b1 = q.axis === r.axis ? a1 : q.a1; runQuad(s, q, b0, b1, y + .1, y + rail, -.001); runQuad(s, { ...q, sgn: -q.sgn as 1 | -1 }, b0, b1, y + .1, y + rail, .003); } }
  // çamaşır ipi
  if (seed % 5 < 3) { const o = T + d + .06, ly = y + .97; let a = a0 + .15, i = 0; while (a < a1 - .35) { const w = .28 + (seed * (i + 3) % 11) * .035, l = .45 + (seed * (i + 5) % 13) * .04; if ((seed + i * 3) % 7 !== 0) { s.mat(S.cloth, CLOTH[(seed + i * 5) % 7], { wear: .5, seed: (seed + i * 40) & 255, u: 0 }); const q = Math.min(w, a1 - a - .05), n = 2; for (const sg of [1, -1] as const) for (let k = 0; k < n; k++) { const f: Run = { ...r, sgn: sg }, off = sg === r.sgn ? o : -o; s.poly([runP(f, a, ly - l * (k + 1) / n, off), runP(f, a + q, ly - l * (k + 1) / n, off), runP(f, a + q, ly - l * k / n, off), runP(f, a, ly - l * k / n, off)], r.axis ? [sg, 0, 0] : [0, 0, sg], [[.5, k + 1 >= n ? 1 : .5], [.5, k + 1 >= n ? 1 : .5], [.5, k ? .5 : 0], [.5, k ? .5 : 0]]); } } a += w + .06; i++; } }
  if (seed % 4 === 1) ac(s, r, a1 + .5, y + .2); void H; void FY; void FYN;
}

function facade(s: Shell, w: World, b: Building, L: Look, f: Edge, h: (k: number, j?: number) => number): void {
  const len = f.a1 - f.a0, shop = SHOPS.has(b.type), eave = b.roof !== 'flat' && b.storeys === 1, name = b.sign ?? (shop ? b.name?.[0] : undefined); s.who(b.id, b.id, 1).from(0);
  const y0 = Math.max(VHEAD + .12, Math.min(b.wallH - .42, 2.6)), out = eave ? .6 : T;
  if (name) { const uv = SIGNS.slot(name, b.style, b.type), hh = shop ? .78 : .6, wd = Math.min(len - .4, hh * uv.aspect, 7.5), m = (f.a0 + f.a1) / 2, col = uv.back; s.mat(S.metal, col, { wear: .6, seed: L.seed }); runBox(s, f, m - wd / 2 - .04, m + wd / 2 + .04, y0 - .04, y0 + hh + .04, out, out + .16, eave); s.mat(S.sign, 0xffffff, { wear: .3 + h(40) * .5, seed: L.seed }); runQuad(s, f, m - wd / 2, m + wd / 2, y0, y0 + hh, out + .165, uv.uv);
    if (eave) { s.mat(S.metal, 0x4a4c48, { wear: .8 }); for (const a of [m - wd * .4, m + wd * .4]) s.beam(runP(f, a, y0 + hh, out + .04), runP(f, a, y0 + hh + .5, .1), .018); } }
  // tente: bitişik vitrinlerin üstünde
  if (shop && !eave && h(41) < .75) for (let a = f.a0; a < f.a1;) { const V = (q: number) => q < f.a1 && openAt(w, f, q) === E.window && isShopWindow(w, f.axis ? f.c : q, f.axis ? q : f.c, f.axis); if (!V(a)) { a++; continue; } let e = a; while (V(e)) e++; const x0 = a + .02, x1 = e - .02, y = VHEAD + .1, dep = 1.05 + h(42) * .3, col = AWN[Math.floor(h(43) * 5)], sag = h(a, 44) < .2 ? .35 : 0; s.mat(S.cloth, col, { hex2: 0x969080, wear: .9, seed: L.seed, u: 1, v: 0 });
    const P0 = runP(f, x0, y, T), P1 = runP(f, x1, y, T), Q0 = runP(f, x0, y - .42, T + dep), Q1 = runP(f, x1, y - .42 - sag, T + dep), up: V3 = f.axis ? [f.sgn, 2, 0] : [0, 2, f.sgn]; s.poly([Q0, Q1, P1, P0], up); s.poly([[Q0[0], Q0[1] - .012, Q0[2]], [Q1[0], Q1[1] - .012, Q1[2]], [P1[0], P1[1] - .012, P1[2]], [P0[0], P0[1] - .012, P0[2]]], [-up[0], -2, -up[2]]);
    const V0: V3 = [Q0[0], Q0[1] - .2, Q0[2]], V1: V3 = [Q1[0], Q1[1] - .2, Q1[2]]; s.poly([Q0, Q1, V1, V0], f.axis ? [f.sgn, 0, 0] : [0, 0, f.sgn]); s.poly([Q0, Q1, V1, V0], f.axis ? [-f.sgn, 0, 0] : [0, 0, -f.sgn]); s.mat(S.metal, 0x55584f, { wear: .8 }); for (const [p, q] of [[P0, Q0], [P1, Q1]]) s.beam([p[0], p[1] - .35, p[2]], [q[0], q[1] - .02, q[2]], .014); a = e; }
  // kapı üstü küçük beton saçak
  if (!shop) for (let a = f.a0; a < f.a1; a++) if (openAt(w, f, a) === E.door && bldAt(w, f.axis ? f.c - (f.sgn > 0 ? 1 : 0) : a, f.axis ? a : f.c - (f.sgn > 0 ? 1 : 0)) === b.id && !eave) { s.mat(S.trim, 0x827d72, { wear: .8, seed: L.seed }); runBox(s, f, a - .2, a + 1.2, 2.3, 2.42, T, T + .75); }
}
