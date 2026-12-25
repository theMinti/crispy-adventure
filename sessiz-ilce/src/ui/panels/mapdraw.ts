// Kadastro paftası çizimi: 32×32 karoluk parçalar halinde önbelleklenir; keşif değiştikçe yalnız ilgili parça yeniden çizilir.
import { E, G, type World } from '../../core/types';
import { hash } from '../../core/rng';
export const CH = 32, PX = 10; // parça karo sayısı, karo başına piksel
export const PAPER = '#d2d4c1'; const INK = '#2b322d', INK2 = 'rgba(43,50,45,.55)';
const FILLS: Partial<Record<G, string>> = { [G.water]: '#8fa9ad', [G.asphalt]: '#e3e3d6', [G.cobble]: '#ddd8c6', [G.sidewalk]: '#d9dacb', [G.concrete]: '#c6c8b9', [G.dirt]: '#d4c9ab', [G.gravel]: '#cdc7b3', [G.sand]: '#d9cfae', [G.field]: '#cfcba3', [G.forest]: '#b3bb9c', [G.grass]: '#c9ceb4' };
const ROAD = (g: number) => g === G.asphalt || g === G.cobble || g === G.dirt;
/** El titremesi: köşe başına sabit sapma (parça sınırında da tutar) */
const jx = (x: number, z: number) => x + (hash(x * 2 | 0, z * 2 | 0, 3) - .5) * .16, jz = (x: number, z: number) => z + (hash(x * 2 | 0, z * 2 | 0, 5) - .5) * .16;
export function drawChunk(w: World, ex: Uint8Array, cx: number, cz: number, out: HTMLCanvasElement): void {
  const N = w.N, S = CH * PX; out.width = out.height = S; const c = out.getContext('2d')!, x0 = cx * CH, z0 = cz * CH; c.fillStyle = PAPER; c.fillRect(0, 0, S, S); c.setTransform(PX, 0, 0, PX, -x0 * PX, -z0 * PX);
  const at = (a: ArrayLike<number>, x: number, z: number) => x < 0 || z < 0 || x >= N || z >= N ? 0 : a[z * N + x]; const lo = -1, hi = CH + 1; let any = false; const known = new Set<number>();
  for (let z = z0 - 12; z < z0 + CH + 12; z++) for (let x = x0 - 12; x < x0 + CH + 12; x++) if (at(ex, x, z)) { if (x >= x0 && x < x0 + CH && z >= z0 && z < z0 + CH) any = true; for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = at(w.bld, x + i, z + j); if (b) known.add(b); } }
  if (!any && !known.size) return; const vis = (x: number, z: number) => at(ex, x, z) > 0 || known.has(at(w.bld, x, z)); const each = (f: (x: number, z: number, g: number) => void) => { for (let j = lo; j < hi; j++) for (let i = lo; i < hi; i++) { const x = x0 + i, z = z0 + j; if (vis(x, z)) f(x, z, at(w.ground, x, z)); } };
  each((x, z, g) => { c.fillStyle = FILLS[g as G] ?? PAPER; c.fillRect(x - .02, z - .02, 1.04, 1.04); });
  // doku: tarla karığı, su çizgisi, ot
  c.lineWidth = .06; c.lineCap = 'round'; c.strokeStyle = 'rgba(90,82,48,.5)'; c.beginPath(); each((x, z, g) => { if (g === G.field) { c.moveTo(x, z + .3); c.lineTo(x + 1, z + .3); c.moveTo(x, z + .8); c.lineTo(x + 1, z + .8); } }); c.stroke();
  c.strokeStyle = 'rgba(40,66,76,.55)'; c.beginPath(); each((x, z, g) => { if (g === G.water && hash(x, z, 9) < .3) { c.moveTo(x + .1, z + .5); c.quadraticCurveTo(x + .4, z + .25, x + .7, z + .5); c.quadraticCurveTo(x + .9, z + .65, x + 1.2, z + .5); } }); c.stroke();
  // yol, su ve bina kenar çizgileri
  const line = (test: (ax: number, az: number, bx: number, bz: number) => boolean, lw: number, col: string, dash: number[] = []) => { c.beginPath(); for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) { const x = x0 + i, z = z0 + j; if ((vis(x, z) || vis(x, z - 1)) && test(x, z, x, z - 1)) { c.moveTo(jx(x, z), jz(x, z)); c.lineTo(jx(x + 1, z), jz(x + 1, z)); } if ((vis(x, z) || vis(x - 1, z)) && test(x, z, x - 1, z)) { c.moveTo(jx(x, z), jz(x, z)); c.lineTo(jx(x, z + 1), jz(x, z + 1)); } } c.setLineDash(dash); c.lineWidth = lw; c.strokeStyle = col; c.stroke(); c.setLineDash([]); };
  const road = (x: number, z: number) => ROAD(at(w.ground, x, z)); line((a, b, d, e) => road(a, b) !== road(d, e), .13, INK2); line((a, b, d, e) => (at(w.ground, a, b) === G.water) !== (at(w.ground, d, e) === G.water), .2, '#3d5a63'); line((a, b, d, e) => (at(w.ground, a, b) === G.field) !== (at(w.ground, d, e) === G.field), .09, 'rgba(80,72,40,.8)', [.5, .35]);
  // ağaçlar: küçük taç işareti
  c.lineWidth = .09; for (const t of w.trees) { if (t.felled !== undefined || t.x < x0 - 2 || t.z < z0 - 2 || t.x > x0 + CH + 2 || t.z > z0 + CH + 2 || !at(ex, t.x | 0, t.z | 0)) continue; const r = (t.kind === 'bush' ? .35 : .75) * t.s; c.beginPath(); if (t.kind === 'pine') { c.moveTo(t.x, t.z - r * 1.3); c.lineTo(t.x + r * .8, t.z + r * .7); c.lineTo(t.x - r * .8, t.z + r * .7); c.closePath(); } else c.arc(t.x, t.z, r, 0, 6.3); c.fillStyle = t.kind === 'dead' ? 'rgba(140,132,104,.6)' : 'rgba(112,126,88,.75)'; c.fill(); c.strokeStyle = 'rgba(48,58,38,.75)'; c.stroke(); }
  // binalar: tarama + kalın kontur
  each((x, z) => { const b = at(w.bld, x, z); if (b && known.has(b)) { const t = w.buildings[b]?.type; c.fillStyle = t === 'house' || t === 'apartment' ? '#bd9a82' : t === 'gendarmerie' || t === 'townhall' || t === 'clinic' || t === 'school' || t === 'firestation' ? '#8f9da3' : t === 'barn' || t === 'shed' || t === 'warehouse' || t === 'garage' ? '#aaa48f' : '#c2a25f'; c.fillRect(x - .02, z - .02, 1.04, 1.04); } });
  c.strokeStyle = 'rgba(43,30,22,.26)'; c.lineWidth = .06; c.beginPath(); each((x, z) => { if (known.has(at(w.bld, x, z))) { c.moveTo(x, z + 1); c.lineTo(x + 1, z); } }); c.stroke();
  line((a, b, d, e) => { const p = at(w.room, a, b), q = at(w.room, d, e); return p !== q && at(w.bld, a, b) === at(w.bld, d, e) && at(w.bld, a, b) > 0 && at(ex, a, b) > 0 && at(ex, d, e) > 0; }, .08, 'rgba(43,30,22,.65)'); line((a, b, d, e) => at(w.bld, a, b) !== at(w.bld, d, e), .26, INK);
  // bahçe duvarı, çit ve oyuncu yapıları
  const fence = (a: Uint8Array, dx: number, dz: number) => { for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) { const x = x0 + i, z = z0 + j, k = at(a, x, z); if (!vis(x, z)) continue; if (k === E.fence || k === E.low || k === E.hedge || k === E.built) { c.beginPath(); c.moveTo(x, z); c.lineTo(x + dx, z + dz); c.lineWidth = k === E.built ? .24 : .1; c.strokeStyle = k === E.built ? '#7c1f1c' : k === E.hedge ? '#5d6b44' : INK2; c.stroke(); } } }; fence(w.edgeN, 1, 0); fence(w.edgeW, 0, 1);
  // keşif sınırı: kâğıt yırtığı gibi düzensiz bitiş
  c.fillStyle = PAPER; c.beginPath(); for (let j = lo; j < hi; j++) for (let i = lo; i < hi; i++) { const x = x0 + i, z = z0 + j; if (vis(x, z)) continue; if (vis(x + 1, z) || vis(x - 1, z) || vis(x, z + 1) || vis(x, z - 1)) { const r = .55 + hash(x, z, 1) * .7; c.moveTo(x + .5 + r, z + .5); c.arc(x + .5, z + .5, r, 0, 6.3); } } c.fill();
}
