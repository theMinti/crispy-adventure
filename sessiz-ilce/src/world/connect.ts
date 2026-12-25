// Son güvence: ulaşılamayan bina kalırsa en ucuz geçidi açar (bahçe çitine kapı koyar, yolu kapayan dış eşyayı ya da ağacı kaldırır).
import { E, G } from '../core/types';
import { rebuildBlock } from '../core/grid';
import { O, propCells, type Gen } from './gen';

const STEP = (N: number) => [[-1, 1, 0], [1, 1, 1], [-N, 0, 0], [N, 0, N]] as const; // [komşu farkı, batı kenarı mı, kenarın karo farkı]
export function connect(g: Gen, from: number): number {
  const { w, N } = g, S = STEP(N), dead = new Set<number>(); let opened = 0; rebuildBlock(w);
  const edgeCost = (k: number) => { const e = g.edgeAt(k); if (e === E.none) return 0; if (e === E.door || e === E.gate || e === E.garage) return w.edges.get(k)?.planks ? -1 : 0; return e === E.fence || e === E.low || e === E.hedge ? 6 : -1; };
  for (let round = 0; round < 40; round++) {
    // 0..9 kovalı en ucuz yol
    const D = new Int16Array(N * N).fill(32000), P = new Int32Array(N * N).fill(-1), B: number[][] = [[from]]; D[from] = 0; let goal = -1;
    for (let c = 0; c < B.length && goal < 0; c++) { const q = B[c] ?? []; while (q.length) { const i = q.pop()!; if (D[i] !== c) continue; if (c > 0 && w.room[i] && !w.block[i]) { goal = i; break; } for (const [d, west, off] of S) { const j = i + d; if (j < 0 || j >= N * N || g.occ[j] === O.out || w.ground[j] === G.water && g.occ[j] !== O.road) continue; const ec = edgeCost((i + off) * 2 + west); if (ec < 0) continue; if (w.block[j] && w.bld[j]) continue; const n = c + ec + (w.block[j] ? 3 : 0); if (n < D[j]) { D[j] = n; P[j] = i; (B[n] ??= []).push(j); } } } }
    if (goal < 0) break;
    for (let i = goal; P[i] >= 0; i = P[i]) { const p = P[i], [, west, off] = S.find(s => s[0] === i - p)!, k = (p + off) * 2 + west, e = g.edgeAt(k); if (e === E.fence || e === E.low || e === E.hedge) { g.edge(k, E.gate, 0, 120); opened++; } if (w.block[i]) { w.trees = w.trees.filter(t => g.i(t.x, t.z) !== i); for (const q of w.props) if (!dead.has(q.id) && !w.bld[g.i(q.x, q.z)] && propCells(N, q.kind, q.x, q.z, q.rot, q.yaw).includes(i)) { dead.add(q.id); q.removed = true; opened++; } } }
    rebuildBlock(w);
  }
  if (dead.size) { // kaldırılanları dizilerden de çıkar: id = indeks kalsın
    const cs = [w.containers[0]]; w.props = w.props.filter(p => !dead.has(p.id)); w.props.forEach((p, i) => { p.id = i; if (p.cont !== undefined) { const c = w.containers[p.cont]; c.id = p.cont = cs.length; cs.push(c); } }); w.containers = cs;
  }
  return opened;
}
