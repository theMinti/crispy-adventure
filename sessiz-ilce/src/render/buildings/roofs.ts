// Çatılar: maske → en büyük dikdörtgenler → kırma/beşik/sundurma yüzeyleri (birleşimleri üst zarfı verir); düz çatıda parapet ve çatı eşyası.
import { type Building, type World } from '../../core/types';
import { hash } from '../../core/rng';
import { ALL, FY, FYN, Shell, runBox, runP, runQuad, type Run, type V3 } from './shell';
import { S, T, type Look } from './palette';
import { bldAt } from './walls';

export interface Rect { x0: number; z0: number; x1: number; z1: number }
/** Bina maskesini örten en büyük dikdörtgenler (L plan → iki kol). */
export function maxRects(w: World, b: Building): Rect[] {
  const W = b.x1 - b.x0, D = b.z1 - b.z0, all: Rect[] = [], col = new Uint8Array(W);
  for (let r0 = 0; r0 < D; r0++) { col.fill(1); for (let r1 = r0; r1 < D; r1++) { for (let i = 0; i < W; i++) if (bldAt(w, b.x0 + i, b.z0 + r1) !== b.id) col[i] = 0; for (let i = 0; i < W;) { if (!col[i]) { i++; continue; } let j = i; while (j < W && col[j]) j++; all.push({ x0: b.x0 + i, x1: b.x0 + j, z0: b.z0 + r0, z1: b.z0 + r1 + 1 }); i = j; } } }
  all.sort((p, q) => (q.x1 - q.x0) * (q.z1 - q.z0) - (p.x1 - p.x0) * (p.z1 - p.z0)); const cov = new Uint8Array(W * D), out: Rect[] = [];
  for (const r of all) { let nw = 0; for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) if (!cov[(z - b.z0) * W + x - b.x0]) nw++; if (nw < 2) continue; for (let z = r.z0; z < r.z1; z++) cov.fill(1, (z - b.z0) * W + r.x0 - b.x0, (z - b.z0) * W + r.x1 - b.x0); out.push(r); if (out.length >= 6) break; } return out;
}
/** Örtüşmeyen dikdörtgenler (düz çatı döşemesi) */
function tiles(w: World, b: Building): Rect[] { const out: Rect[] = [], open = new Map<string, Rect>(); for (let z = b.z0; z < b.z1; z++) { const next = new Map<string, Rect>(); for (let x = b.x0; x < b.x1;) { if (bldAt(w, x, z) !== b.id) { x++; continue; } let e = x; while (e < b.x1 && bldAt(w, e, z) === b.id) e++; const k = x + '|' + e, o = open.get(k); if (o) { o.z1 = z + 1; next.set(k, o); } else { const r = { x0: x, x1: e, z0: z, z1: z + 1 }; out.push(r); next.set(k, r); } x = e; } open.clear(); next.forEach((v, k) => open.set(k, v)); } return out; }
/** Maskenin dış hattı: her düz parça bir Run; e0/e1 = +1 dış köşe, -1 iç köşe */
export interface Edge extends Run { e0: number; e1: number }
export function outline(w: World, b: Building): Edge[] {
  const out: Edge[] = [], I = (x: number, z: number) => bldAt(w, x, z) === b.id;
  for (const ax of [0, 1] as const) for (const sgn of [1, -1] as const) { const L0 = ax ? b.x0 : b.z0, L1 = ax ? b.x1 : b.z1, A0 = ax ? b.z0 : b.x0, A1 = ax ? b.z1 : b.x1;
    for (let l = L0; l <= L1; l++) { const ins = sgn > 0 ? l - 1 : l, ous = sgn > 0 ? l : l - 1, at = (q: number, a: number) => ax ? I(q, a) : I(a, q); for (let a = A0; a < A1;) { if (!(at(ins, a) && !at(ous, a))) { a++; continue; } let e = a; while (e < A1 && at(ins, e) && !at(ous, e)) e++; out.push({ axis: ax, c: l, a0: a, a1: e, sgn, e0: at(ous, a - 1) ? -1 : 1, e1: at(ous, e) ? -1 : 1 }); a = e; } } } return out;
}

export function buildRoof(s: Shell, w: World, b: Building, L: Look, edges: Edge[]): void {
  const H = b.storeys * b.wallH, h = (k: number) => hash(b.style, k, 71); s.who(b.id, b.id, 1).from(0);
  if (b.roof === 'flat') { flat(s, w, b, L, edges, H, h); return; }
  const metal = L.roof === S.rsheet, ov = metal ? .3 : .48, k = b.roof === 'shed' ? .2 : metal ? .26 : .5 + h(1) * .12, th = metal ? .06 : .13, rects = maxRects(w, b), roofM = () => s.mat(L.roof, L.roofCol, { hex2: 0x4c5236, wear: L.wear, seed: L.seed, u: h(2) });
  // tavan: çatı altı düz levha (pencereden bakınca ve gölge için)
  s.mat(S.trim, 0x8c867a, { wear: .5, seed: L.seed }); for (const r of tiles(w, b)) s.box(r.x0, H - .06, r.z0, r.x1, H - .02, r.z1, FYN | FY);
  let main: { along: boolean; lo: number; hi: number } | null = null;
  rects.forEach((r, ri) => {
    const x0 = r.x0 - ov, x1 = r.x1 + ov, z0 = r.z0 - ov, z1 = r.z1 + ov, W = r.x1 - r.x0, D = r.z1 - r.z0, along = b.roof === 'shed' || rects.length < 2 && Math.abs(W - D) < 4 ? b.ridge === 'x' : W >= D;
    const ye = H - k * ov + th; // saçak üst kotu
    const P = (a: number, y: number, o: number): V3 => along ? [a, y, o] : [o, y, a], O0 = along ? z0 : x0, O1 = along ? z1 : x1, span = O1 - O0, om = (O0 + O1) / 2, up = (o: number): V3 => along ? [0, 1, o] : [o, 1, 0], wood = 0x5a4836;
    // beşik çatıda yan kol ana mahyada biter; yoksa karşı yamaçtan kalkan duvarı çıkar
    let A0 = along ? x0 : z0, A1 = along ? x1 : z1, cut0 = false, cut1 = false; if (!main) main = { along, lo: O0 + ov, hi: O1 - ov }; else if (b.roof !== 'hip' && b.roof !== 'shed' && main.along !== along) { const a0 = A0 + ov, a1 = A1 - ov, m = (main.lo + main.hi) / 2; if (a0 >= main.lo && a0 < m && a1 > main.hi) { A0 = m; cut0 = true; } else if (a1 <= main.hi && a1 > m && a0 < main.lo) { A1 = m; cut1 = true; } }
    const edge = (a: V3, c: V3, n: V3, d = th + .05): void => { s.poly([a, c, [c[0], c[1] - d, c[2]], [a[0], a[1] - d, a[2]]], n); };
    if (b.roof === 'shed') { const y1 = ye + k * span; roofM(); s.poly([P(A0, ye, O0), P(A1, ye, O0), P(A1, y1, O1), P(A0, y1, O1)], up(-.2)); s.mat(S.trim, wood, { wear: .8 }); edge(P(A0, ye, O0), P(A1, ye, O0), up(-9)); edge(P(A0, y1, O1), P(A1, y1, O1), up(9)); edge(P(A0, ye, O0), P(A0, y1, O1), along ? [-1, 0, 0] : [0, 0, -1]); edge(P(A1, ye, O0), P(A1, y1, O1), along ? [1, 0, 0] : [0, 0, 1]);
      s.mat(L.surf, L.col, { hex2: L.col, wear: L.wear, seed: L.seed }); const r0 = O0 + ov, r1 = O1 - ov, t = T; for (const [a, d] of [[A0 + ov - t, -1], [A1 - ov + t, 1]] as const) s.poly([P(a, H, r0 - t), P(a, H, r1 + t), P(a, H + k * (r1 - r0), r1 + t)], along ? [d, 0, 0] : [0, 0, d]); s.poly([P(A0 + ov - t, H, r1 + t), P(A1 - ov + t, H, r1 + t), P(A1 - ov + t, H + k * (r1 - r0), r1 + t), P(A0 + ov - t, H + k * (r1 - r0), r1 + t)], up(9)); return; }
    const yr = ye + k * span / 2, hip = b.roof === 'hip', ins = hip ? span / 2 : 0, R0 = Math.min(A0 + ins, (A0 + A1) / 2), R1 = Math.max(A1 - ins, (A0 + A1) / 2);
    roofM(); s.poly([P(A0, ye, O0), P(A1, ye, O0), P(R1, yr, om), P(R0, yr, om)], up(-1)); s.poly([P(A0, ye, O1), P(A1, ye, O1), P(R1, yr, om), P(R0, yr, om)], up(1));
    if (hip) { s.poly([P(A0, ye, O0), P(A0, ye, O1), P(R0, yr, om)], along ? [-1, 1, 0] : [0, 1, -1]); s.poly([P(A1, ye, O0), P(A1, ye, O1), P(R1, yr, om)], along ? [1, 1, 0] : [0, 1, 1]); }
    // alın tahtaları
    s.mat(S.trim, metal ? 0x5d615e : wood, { wear: .85, seed: L.seed }); edge(P(A0, ye, O0), P(A1, ye, O0), up(-9)); edge(P(A0, ye, O1), P(A1, ye, O1), up(9));
    for (const [a, d] of [[A0, -1], [A1, 1]] as const) { if (d < 0 ? cut0 : cut1) continue; const n: V3 = along ? [d, 0, 0] : [0, 0, d]; if (hip) edge(P(a, ye, O0), P(a, ye, O1), n); else { edge(P(a, ye, O0), P(a, yr, om), n); edge(P(a, ye, O1), P(a, yr, om), n); // üçgen kalkan duvarı
        const g = d < 0 ? A0 + ov - T : A1 - ov + T, o0 = O0 + ov - T, o1 = O1 - ov + T; s.mat(L.surf === S.stone && h(5) < .5 ? S.wood : L.surf, L.surf === S.stone && h(5) < .5 ? 0x665140 : L.col, { hex2: L.col, wear: L.wear, seed: L.seed }); s.poly([P(g, H, o0), P(g, H, o1), P(g, H + k * (o1 - o0) / 2, om)], n);
        if (span > 6 && !metal) { s.mat(S.pane, 0x2c2a26, { hex2: L.win, wear: .9, seed: L.seed, u: 0, v: 1 }); const q: Run = { axis: along ? 1 : 0, c: along ? g : g, a0: 0, a1: 0, sgn: d as 1 | -1 }; runQuad(s, q, om - .35, om + .35, H + .45, H + 1.05, .02); s.mat(S.trim, L.trim, { wear: .8 }); runBox(s, q, om - .42, om + .42, H + .38, H + .45, 0, .06); } s.mat(S.trim, metal ? 0x5d615e : wood, { wear: .85 }); } }
    // mahya: örtüşen yarım kiremitler / sac kapak
    s.mat(metal ? S.metal : S.trim, metal ? 0x6c716f : dim(L.roofCol, .68), { wear: .7, seed: L.seed }); const cap = (a: V3, c: V3): void => { const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = metal ? 1 : Math.max(1, Math.round(len / .42)); for (let i = 0; i < n; i++) { const q = (t: number, dy: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + dy, a[2] + (c[2] - a[2]) * t]; s.beam(q(i / n, .0), q((i + 1) / n, metal ? 0 : .035), metal ? .06 : .085, metal ? 4 : 5); } };
    if (R1 - R0 > .2) cap(P(R0, yr, om), P(R1, yr, om)); if (hip) { cap(P(A0, ye, O0), P(R0, yr, om)); cap(P(A0, ye, O1), P(R0, yr, om)); cap(P(A1, ye, O0), P(R1, yr, om)); cap(P(A1, ye, O1), P(R1, yr, om)); }
    // oluk ve iniş borusu
    if (ri === 0) { s.mat(S.metal, 0x767872, { wear: .75, seed: L.seed }); for (const [o, d] of [[O0, -1], [O1, 1]] as const) { const q: Run = { axis: along ? 0 : 1, c: o, a0: A0, a1: A1, sgn: d as 1 | -1 }; runBox(s, q, A0, A1, ye - .16, ye - .05, 0, .11); const pa = h(6 + d) < .5 ? A0 + ov + .22 : A1 - ov - .22, wc: Run = { ...q, c: o - d * ov }; s.beam(runP(q, pa, ye - .14, .05), runP(wc, pa, ye - .42, T + .05), .035); if (H > b.wallH + .1) s.beam(runP(wc, pa, ye - .4, T + .05), runP(wc, pa, b.wallH, T + .05), .035);
        s.who(q.sgn < 0 ? 0 : b.id, q.sgn < 0 ? b.id : 0, 0, q.axis); s.beam(runP(wc, pa, Math.min(ye - .4, b.wallH), T + .05), runP(wc, pa, .12, T + .05), .035); s.who(b.id, b.id, 1); } }
    // baca
    if (ri === 0 && !metal && b.type !== 'shed') { const n = b.type === 'bakery' ? 2 : 1 + (h(9) < .3 ? 1 : 0); for (let i = 0; i < n; i++) { const a = R0 + (R1 - R0) * (i ? .15 : .8) + (R1 - R0 < 1 ? (i ? -1 : 1) : 0), o = om + (h(11 + i) < .5 ? -1 : 1) * span * .16, y = yr - k * span * .16, big = b.type === 'bakery' ? .36 : .24, p = P(a, 0, o); s.mat(S.brick, 0x74483a, { wear: .7, seed: L.seed }); s.box(p[0] - big, y - .4, p[2] - big, p[0] + big, yr + .55, p[2] + big, ALL & ~FYN); s.mat(S.trim, 0x6d665c, { wear: 1 }); s.box(p[0] - big - .06, yr + .55, p[2] - big - .06, p[0] + big + .06, yr + .63, p[2] + big + .06); s.mat(S.trim, 0x1c1a18, { wear: 1 }); s.box(p[0] - big * .55, yr + .63, p[2] - big * .55, p[0] + big * .55, yr + .8, p[2] + big * .55); } }
    if (ri === 0 && !metal && (b.type === 'house' || b.type === 'apartment') && h(20) < .6) { const a = R0 + (R1 - R0) * .3, p = P(a, 0, om); antenna(s, p[0], yr, p[2], h(21) * 3); }
    if (ri === 0 && metal && span > 7) for (let i = 0; i < 2; i++) { const p = P(A0 + (A1 - A0) * (.3 + i * .4), 0, om); s.mat(S.metal, 0x707472, { wear: .8 }); s.beam([p[0], yr - .1, p[2]], [p[0], yr + .5, p[2]], .22, 6); s.beam([p[0], yr + .5, p[2]], [p[0], yr + .62, p[2]], .32, 6); }
  });
}
const dim = (c: number, k: number): number => ((c >> 16) * k) << 16 | ((c >> 8 & 255) * k) << 8 | (c & 255) * k;
export function antenna(s: Shell, x: number, y: number, z: number, a: number): void { s.mat(S.metal, 0x7a7d7a, { wear: .5 }); s.beam([x, y - .3, z], [x, y + 1.9, z], .022); const c = Math.cos(a), q = Math.sin(a); s.beam([x - c * .5, y + 1.75, z - q * .5], [x + c * .8, y + 1.75, z + q * .8], .014); for (let i = 0; i < 6; i++) { const t = -.4 + i * .22, l = .34 - i * .035; s.beam([x + c * t - q * l, y + 1.75, z + q * t + c * l], [x + c * t + q * l, y + 1.75, z + q * t - c * l], .01); } }
export function dish(s: Shell, x: number, y: number, z: number, dx: number, dz: number): void { s.mat(S.metal, 0x9a9c96, { wear: .7 }); s.beam([x, y - .3, z], [x + dx * .12, y, z + dz * .12], .02); s.beam([x + dx * .1, y, z + dz * .1], [x + dx * .2, y + .08, z + dz * .2], .36, 8); s.beam([x + dx * .2, y - .1, z + dz * .2], [x + dx * .6, y + .2, z + dz * .6], .012); }

function flat(s: Shell, w: World, b: Building, L: Look, edges: Edge[], H: number, h: (k: number) => number): void {
  const T0 = tiles(w, b); s.mat(S.flat, L.roofCol, { hex2: 0x6b675d, wear: L.wear, seed: L.seed }); for (const r of T0) s.box(r.x0, H - .1, r.z0, r.x1, H + .04, r.z1, FY | FYN);
  const ph = b.storeys > 1 ? .62 : .4; for (const e of edges) { const a0 = e.a0 - e.e0 * T, a1 = e.a1 + e.e1 * T; s.mat(L.surf === S.sheet ? S.sheet : L.surf, L.col, { hex2: L.col, wear: Math.min(1, L.wear + .15), seed: L.seed }); runBox(s, e, a0, a1, H, H + ph, -T, T, true, false); s.mat(S.trim, 0x7f7a6f, { wear: .8, seed: L.seed }); runBox(s, e, a0 - .04 * e.e0, a1 + .04 * e.e1, H + ph, H + ph + .07, -T - .04, T + .05, true); }
  const R = maxRects(w, b)[0], W = R.x1 - R.x0, D = R.z1 - R.z0; let slot = 0; const spots: [number, number][] = h(3) < .5 ? [[.24, .26], [.74, .3], [.28, .74], [.72, .74], [.5, .5]] : [[.74, .28], [.26, .72], [.74, .74], [.26, .26], [.5, .5]], spot = (): [number, number] => { const q = spots[slot++ % 5]; return [R.x0 + W * q[0], R.z0 + D * q[1]]; };
  if (b.storeys > 2 && W > 5 && D > 5) { const [x, z] = spot(); s.mat(L.surf, L.col, { hex2: L.col, wear: .7, seed: L.seed }); s.box(x - 1.2, H, z - 1.2, x + 1.2, H + 2.1, z + 1.2, ALL & ~FYN); s.mat(S.flat, 0x4f4c46, { wear: .7 }); s.box(x - 1.32, H + 2.1, z - 1.32, x + 1.32, H + 2.22, z + 1.32); s.mat(S.metal, 0x5a4a3c, { wear: .9 }); s.box(x - .4, H + .05, z + 1.2, x + .4, H + 1.85, z + 1.24); antenna(s, x + .8, H + 2.1, z - .8, h(8) * 3); dish(s, x - .9, H + 2.6, z + .9, .6, .8); }
  const home = b.type === 'apartment' || b.storeys > 1 || b.type === 'house';
  if (home) { // güneş enerjisi: eğik panel + yatık tank
    const [x, z] = spot(); s.mat(S.metal, 0x5f625f, { wear: .7 }); for (const d of [-.8, .8]) { s.beam([x + d, H, z - .5], [x + d, H + 1.25, z - .5], .025); s.beam([x + d, H, z + .7], [x + d, H + 1.25, z - .5], .025); } s.mat(S.pane, 0x1c2630, { hex2: 0x6f7472, wear: .7, seed: 3, u: 0, v: 1 }); s.poly([[x - .9, H + .15, z + .75], [x + .9, H + .15, z + .75], [x + .9, H + 1.15, z - .4], [x - .9, H + 1.15, z - .4]], [0, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); s.mat(S.metal, 0xa3a59f, { wear: .55 }); s.beam([x - .95, H + 1.45, z - .5], [x + .95, H + 1.45, z - .5], .25, 8);
    if (h(12) < .7) { const [q, r] = spot(); s.mat(S.trim, h(13) < .5 ? 0x3f5a78 : 0x8a8a80, { wear: .6 }); s.beam([q, H + .45, r], [q, H + 1.5, r], .52, 8); s.beam([q, H + 1.5, r], [q, H + 1.62, r], .2, 6); s.mat(S.metal, 0x5a4a3c, { wear: .9 }); for (const [i, j] of [[-.4, -.4], [.4, -.4], [.4, .4], [-.4, .4]]) s.beam([q + i, H, r + j], [q + i, H + .46, r + j], .03); }
    if (h(14) < .55) for (const [i, j] of [[.35, .35], [W - .35, .35], [W - .35, D - .35], [.35, D - .35]]) { const x = R.x0 + i, z = R.z0 + j; s.mat(S.trim, 0x7d7a72, { wear: .9 }); s.box(x - .17, H, z - .17, x + .17, H + .75, z + .17, ALL & ~FYN); s.mat(S.metal, 0x6d3f2a, { wear: 1 }); for (const [u, v] of [[-.1, -.1], [.1, -.1], [.1, .1], [-.1, .1]]) s.beam([x + u, H + .7, z + v], [x + u * 1.5 + (h(u * 50 + i) - .5) * .2, H + 1.4 + h(v * 40 + j) * .3, z + v * 1.5], .012); }
  } else { const [x, z] = spot(); s.mat(S.metal, 0x8a8c86, { wear: .75 }); s.box(x - .7, H + .1, z - .5, x + .7, H + .9, z + .5); s.mat(S.trim, 0x2a2a28, { wear: .7 }); s.beam([x, H + .9, z], [x, H + .93, z], .36, 8); const [q, r] = spot(); s.mat(S.metal, 0x777a75, { wear: .8 }); s.beam([q, H, r], [q, H + .7, r], .14, 6); s.beam([q, H + .7, r], [q, H + .8, r], .22, 6); }

}
