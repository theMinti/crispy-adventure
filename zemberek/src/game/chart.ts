// Partisyondan oyuncu işaretleri çıkarır.
import { PATTERNS, ZONE_OF, ZONES, ZONE_IDS } from '../core/layout';
import type { ChartEvent, Difficulty, PieceData, SectionId, ZoneId } from '../core/types';

export type BeatEvent = Extract<ChartEvent, { k: 'beat' }>;
/** Tempo/ölçü haritası: q ↔ nominal saniye ↔ vuruş sayacı */
export class TimeMap {
  private tq: number[] = []; private ts: number[] = [];
  private mb: number[] = [];
  constructor(readonly p: PieceData) {
    const T = p.tempos; let s = 0; this.tq.push(T[0][0]); this.ts.push(0);
    for (let i = 1; i < T.length; i++) { const dq = T[i][0] - T[i - 1][0]; const a = T[i - 1][1], b = T[i][1]; s += dq <= 0 ? 0 : 60 * dq * (Math.abs(a - b) < 1e-6 ? 1 / a : Math.log(b / a) / (b - a)); this.tq.push(T[i][0]); this.ts.push(s); }
    let b = 0; p.meters.forEach((m, i) => { if (i) { const pm = p.meters[i - 1]; b += (m[0] - pm[0]) / pm[2]; } this.mb.push(b); });
  }
  qpm(q: number): number { const T = this.p.tempos; if (q <= T[0][0]) return T[0][1]; for (let i = T.length - 1; i >= 0; i--) if (T[i][0] <= q) { const n = T[i + 1]; return n && n[0] > T[i][0] ? T[i][1] + (n[1] - T[i][1]) * (q - T[i][0]) / (n[0] - T[i][0]) : T[i][1]; } return T[0][1]; }
  sec(q: number): number {
    const T = this.p.tempos; let i = T.length - 1; while (i > 0 && T[i][0] > q) i--; const dq = q - T[i][0]; const a = T[i][1], b = this.qpm(q);
    return this.ts[i] + 60 * dq * (Math.abs(a - b) < 1e-6 ? 1 / a : Math.log(b / a) / (b - a));
  }
  meter(q: number): [number, number, number] { const M = this.p.meters; let i = M.length - 1; while (i > 0 && M[i][0] > q + 1e-6) i--; return M[i]; }
  beat(q: number): number { const M = this.p.meters; let i = M.length - 1; while (i > 0 && M[i][0] > q + 1e-6) i--; return this.mb[i] + (q - M[i][0]) / M[i][2]; }
}

const BEAT_GAP = [0.8, 0.46, 0.36], CUE_GAP = [4.5, 2.4, 1.2], CUE_W = [3, 2, 1], SWELL_GAP = [6, 3, 1.5];

export function buildChart(p: PieceData, d: Difficulty, map = new TimeMap(p)): ChartEvent[] {
  const out: ChartEvent[] = []; const M = p.meters; const end = p.length - 0.01;
  // --- vuruşlar: çok hızlıysa üst birimden vurulur (4→2→1); bire vurulan hızlı ölçüler ikişer gruplanır
  for (let mi = 0; mi < M.length; mi++) {
    const [q0, n, bl] = M[mi]; const q1 = mi + 1 < M.length ? M[mi + 1][0] : end; let bar = 0; let prev = 0;
    for (let q = q0; q < q1 - 1e-3; q += n * bl, bar++) {
      const bs = 60 * bl / map.qpm(q); let stride = 1;
      if (n === 4) stride = bs >= BEAT_GAP[d] ? 1 : bs * 2 >= BEAT_GAP[d] ? 2 : 4; else if (n === 2) stride = bs >= BEAT_GAP[d] ? 1 : 2; else if (n === 3) stride = bs >= BEAT_GAP[d] ? 1 : 3;
      if (prev && stride !== prev && Math.abs(Math.log2(bs * Math.min(stride, prev) / BEAT_GAP[d])) < 0.08) stride = Math.max(stride, prev); prev = stride;
      if (n === 1 && bs < BEAT_GAP[d]) { if (d === 0 && bs < 0.68) { if (bar % 2 === 0) beat(q, 0, 1, true); continue; } if (bar % 2 === 0) beat(q, 0, 2, true); else beat(q, 1, 2, false); continue; }
      const of = n / stride; for (let i = 0; i < of; i++) if (q + i * stride * bl < q1 - 1e-3) beat(q + i * stride * bl, i, of, i === 0);
    }
  }
  function beat(q: number, i: number, of: number, strong: boolean) { const P = (PATTERNS[of] ?? PATTERNS[1])[i % (PATTERNS[of]?.length ?? 1)]; out.push({ k: 'beat', q, i, of, x: P[0], y: P[1], dx: P[2], dy: P[3], strong }); }
  const beats = out.slice() as BeatEvent[]; const near = (q: number) => { let b = 1e9, r = q; for (const e of beats) { const k = Math.abs(e.q - q); if (k < b) { b = k; r = e.q; } } return b * 60 / map.qpm(q) < 0.16 ? r : q; };
  // --- kesiş ve puandorg
  const holds = p.holds.filter(h => h.q < end); for (const h of holds) out.push({ k: 'hold', q: h.q, min: h.min, max: h.max });
  let lastCut = -99; for (const c of [...p.cuts].sort((a, b) => a - b)) { const t = map.sec(c); const last = c >= Math.max(...p.cuts) - 1e-3; if (holds.some(h => Math.abs(map.sec(h.q) - t) < 1.2)) continue; if (!last && (d === 0 || t - lastCut < 3)) continue; out.push({ k: 'cut', q: c }); lastCut = t; }
  const busy = out.filter(e => e.k !== 'beat').map(e => map.sec(e.q));
  // --- girişler: yakın girişler bölgede birleşir
  type G = { q: number; zone: ZoneId; s: Set<SectionId>; w: number }; const gs: G[] = [];
  for (const e of [...p.entries].sort((a, b) => a.q - b.q)) { const z = ZONE_OF[e.section]; const g = gs.findLast(g => g.zone === z && map.sec(e.q) - map.sec(g.q) < 0.5); if (g) { g.s.add(e.section); g.w = Math.max(g.w, e.w); } else gs.push({ q: e.q, zone: z, s: new Set([e.section]), w: e.w }); }
  const chosen: G[] = []; const T = (g: G) => map.sec(g.q);
  const tryAdd = (g: G) => { const t = T(g); if (t < 2.2 || t > map.sec(end) - 1.5) return; if (busy.some(b => Math.abs(b - t) < 1.0) || chosen.some(c => Math.abs(T(c) - t) < CUE_GAP[d])) return; chosen.push(g); };
  for (let w = 3; w >= CUE_W[d]; w--) gs.filter(g => g.w === w).forEach(tryAdd);
  // uzun boşluk kalmasın
  for (const g of gs) { const t = T(g); if (!chosen.some(c => Math.abs(T(c) - t) < [14, 9, 6][d])) tryAdd(g); }
  for (const g of chosen) out.push({ k: 'cue', q: near(g.q), zone: g.zone, sections: [...g.s], w: g.w });
  // --- nüans
  let lastS = -99; for (const s of p.swells) { const a = map.sec(s.q0), b = map.sec(s.q1); if (b - a < 1.4 || a < 3 || a - lastS < SWELL_GAP[d] || busy.some(t => t > a - .5 && t < b + .3)) continue; const up = s.v1 > s.v0; out.push({ k: 'swell', q: s.q0, q1: s.q1, up, v0: up ? 0.05 : 0.95, v1: up ? 0.95 : 0.05 }); lastS = b; }
  return out.sort((a, b) => a.q - b.q || (a.k === 'beat' ? -1 : 1));
}

/** Ders: Mozart üzerinde adım adım. Dönen `steps` q'ya göre ipucu metinleri. */
export function buildLesson(p: PieceData, map = new TimeMap(p)): { chart: ChartEvent[]; endQ: number; steps: { q: number; text: string; keys?: string[]; touch?: string; cam?: string }[] } {
  const base = buildChart(p, 0, map).filter(e => e.k === 'beat'); const [q0, n, bl] = p.meters[0]; const B = (bar: number, b = 0) => q0 + (bar * n + b) * bl; const chart: ChartEvent[] = base.filter(e => e.q <= B(27));
  const cue = (bar: number, zone: ZoneId) => chart.push({ k: 'cue', q: B(bar), zone, sections: ZONES[zone].sections.slice(0, 2), w: 2 });
  for (const [b, z] of [[8, 'tiz'], [10, 'tiz'], [12, 'pes'], [14, 'tiz'], [15, 'pes']] as [number, ZoneId][]) cue(b, z);
  const sw = (a: number, b: number, up: boolean) => chart.push({ k: 'swell', q: B(a), q1: B(b), up, v0: up ? .05 : .95, v1: up ? .95 : .05 }); sw(18, 20, true); sw(20.5, 22, false);
  chart.push({ k: 'cut', q: B(27) }); chart.sort((a, b) => a.q - b.q);
  return { chart, endQ: B(27), steps: [
    { q: -9, text: 'Bageti ışık telinin üstünde yürüt. Halka kapandığı anda boncuğun içinden geç.', touch: 'Ekranın sağında parmağını ışık telinin üstünde yürüt. Halka kapandığı anda boncuğun içinden geç.', cam: 'Sağ elinle ışık telini izle. Halka kapandığı anda boncuğun içinden geç.' },
    { q: B(4), text: 'Tıklamana gerek yok; akıcı ve düzenli bir kol yeter. Orkestra seni izliyor.' },
    { q: B(7), text: 'Renkli kurdele bir giriştir: halka kapanınca o bölümün tuşuna bas.', keys: ['A', 'F'], touch: 'Renkli kurdele bir giriştir: halka kapanınca sol parmağınla ona dokun.', cam: 'Renkli kurdele bir giriştir: halka kapanınca sol elinle o bölümü göster.' },
    { q: B(16.5), text: 'Soldaki şerit yükselirken boşluk tuşunu basılı tut, alçalırken bırak.', keys: ['Boşluk'], touch: 'Soldaki şeridi sol parmağınla izle: yukarı büyüt, aşağı sakinleştir.', cam: 'Sol elini şeritle birlikte yükselt, sonra yavaşça indir.' },
    { q: B(23), text: 'Son akoru sen kesersin: ışık çemberi kapanınca fareyle tıkla.', keys: ['Sol tık'], touch: 'Son akoru sen kesersin: çember kapanınca iki parmağınla dokun.', cam: 'Son akoru sen kesersin: çember kapanınca sol elini yumruk yap.' },
  ] };
}
export { ZONE_IDS };
