// Girdi sınamaları (tarayıcısız): npx tsx tools/input/test.ts [-v]
import { batonPath, PATTERNS } from '../../src/core/layout';
import { IctusDetector } from '../../src/input/ictus';
import { Trail, nearestOnPath, pathAt } from '../../src/input/path';
const V = process.argv.includes('-v'); let bad = 0; const ok = (c: boolean, m: string) => { if (!c) bad++; if (!c || V) console.log(c ? '  geçti ' : '✗ KALDI ', m); };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());

function run(of: number, bpm: number, hz: number, noise: number, win: number, path = (u: number) => batonPath(of, u)) {
  const hits: number[] = [], sp = 60 / bpm; const d = new IctusDetector(i => hits.push(i.t / sp), win, win > .07 ? 1.7 : 1.25); const beats = 24;
  for (let t = 0; t < beats * sp + .3; t += (1 / hz) * (1 + (rnd() - .5) * .3)) { const [x, y] = path(t / sp); d.push(t, x + gauss() * noise, y + gauss() * noise); }
  let miss = 0, max = 0, late = 0, sum = 0, n = 0; const used = new Set<number>();
  for (let b = 2; b < beats; b++) { let bi = -1, be = 1; hits.forEach((h, i) => { const e = Math.abs(h - b); if (e < be) { be = e; bi = i; } }); if (be * sp > .08) { miss++; continue; } used.add(bi); const e = (hits[bi] - b) * sp * 1000; max = Math.max(max, Math.abs(e)); if (Math.abs(e) > 25) late++; sum += e; n++; }
  const extra = hits.filter((h, i) => h > 1.5 && h < beats - .5 && !used.has(i)).length; if (V && extra) console.log('   fazlalar', hits.filter((h, i) => h > 1.5 && !used.has(i)).map(h => h.toFixed(2)).join(' ')); return { late, miss, extra, max, mean: sum / Math.max(1, n) };
}
console.log('ictus: batonPath, fare (her vuruş ±25 ms, fazlasız)');
for (const [name, hz] of [['fare125', 125], ['fare500', 500], ['fare1000', 1000]] as const)
  for (const of of [1, 2, 3, 4]) for (const bpm of [60, 80, 100, 126, 150, 170]) { const r = run(of, bpm, hz, .002, .045); ok(r.miss === 0 && r.extra === 0 && r.max <= 25, `${name} ${of}'li ${bpm} bpm: kaçan ${r.miss} fazla ${r.extra} en büyük ${r.max.toFixed(1)} ms ort ${r.mean.toFixed(1)} ms`); }
// Kamerada nokta gürültüsü ~1 piksel (0.006 birim) ve 30/60 Hz: tek tek değil oranla ölçülür
console.log('ictus: batonPath, kamera gürültüsü (toplam oranlar ≤ %3)');
for (const hz of [60, 30]) { let N = 0, miss = 0, extra = 0, late = 0; for (let k = 0; k < 4; k++) for (const of of [1, 2, 3, 4]) for (const bpm of [60, 80, 100, 126, 150, 170]) { const r = run(of, bpm, hz, .006, .075); N += 22; miss += r.miss; extra += r.extra; late += r.late; } const pc = (v: number) => v / N * 100; ok(pc(miss) <= 3 && pc(extra) <= 3 && pc(late) <= 3, `kam${hz}: ${N} vuruş`); console.log(`  kam${hz}: ${N} vuruş, kaçan %${pc(miss).toFixed(1)}, fazla %${pc(extra).toFixed(1)}, 25 ms'yi aşan %${pc(late).toFixed(1)}`); }
console.log('ictus: yumuşak insan dibi (sinüs), ±30 ms');
for (const bpm of [60, 90, 120, 160]) { const r = run(1, bpm, 125, .002, .045, u => [.2 * Math.sin(Math.PI * u), -.1 - .35 * Math.cos(6.28318 * u)]); ok(r.miss === 0 && r.extra === 0 && r.max <= 30, `sinüs ${bpm} bpm: kaçan ${r.miss} fazla ${r.extra} en büyük ${r.max.toFixed(1)} ms`); }
{ let n = 0; const d = new IctusDetector(() => n++); for (let t = 0; t < 10; t += .008) d.push(t, .3 + gauss() * .002, gauss() * .002); ok(n === 0, `duran el: ${n} vuruş`); }
{ let n = 0; const d = new IctusDetector(() => n++); for (let t = 0; t < 10; t += .008) d.push(t, Math.cos(t * 2) * .5, Math.sin(t * 2) * .5); ok(n === 0, `yavaş daire: ${n} vuruş`); }
{ const h: number[] = []; const d = new IctusDetector(i => h.push(i.t)); for (let t = 0; t < 2; t += .008) d.push(t, 0, t < 1 ? .5 - Math.max(0, t - .7) * 3 : -.4); ok(h.length === 1 && Math.abs(h[0] - 1) < .025, `vurup durma: ${h.map(v => v.toFixed(3))}`); }
{ const h: number[] = []; const d = new IctusDetector(i => h.push(i.t)); for (let t = 0; t < 3; t += .008) d.push(t, 0, -.4 * Math.abs(((t * 10) % 2) - 1)); let m = 9; for (let i = 1; i < h.length; i++) m = Math.min(m, h[i] - h[i - 1]); ok(m >= .18, `ölü zaman: en kısa ara ${m.toFixed(3)} sn`); }
console.log('yol tamponu');
{ const p = new Trail(); for (let i = 0; i < 4000; i++) p.push(i / 8000, i / 4000, 0); const span = p.t[p.head] - p.t[(p.head - p.n + 1 + p.cap) % p.cap]; ok(span > .25, `8 kHz farede kapsam ${span.toFixed(3)} sn`); const o = { x: 0, y: 0 }; pathAt(p, .4, o); ok(Math.abs(o.x - .8) < .005, `pathAt ${o.x.toFixed(3)}`); }
{ const p = new Trail(); p.push(1, -1, .1); p.push(1.02, 1, .1); const n = { d: 0, t: 0, vx: 0, vy: 0 }; nearestOnPath(p, .9, 1.1, 0, 0, n); ok(Math.abs(n.d - .1) < 1e-4 && Math.abs(n.t - 1.01) < 1e-4, `örnek arası hedef d=${n.d.toFixed(3)} t=${n.t.toFixed(3)}`); }
void PATTERNS;
console.log(bad ? `${bad} sınama kaldı` : 'hepsi geçti'); process.exitCode = bad ? 1 : 0;
