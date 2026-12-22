// Ses tezgâhı. ?sheet=rifle_w,ex_he → spektrogram tablosu; ?bank → yalnız ölçüm.
import { Bank } from '../audio/bank'; import { measure, similarity, drawCell, type Meas } from '../audio/analyze';
const q = new URLSearchParams(location.search), W = window as unknown as Record<string, unknown>; document.body.style.cssText = 'margin:0;background:#1a1c1e;color:#ddd;font:12px monospace';
const bank = new Bank(); W.__bank = bank;
async function build(names: string[]): Promise<Meas[]> {
  names.forEach(n => bank.want(n)); await bank.idle(); const out: Meas[] = []; for (const n of names) { const rc = bank.recipe(n)!; for (let v = 0; v < rc.n; v++) out.push(measure(n, v, bank.get(n, v)!, !!rc.loop)); } return out;
}
W.__measure = async (names?: string[]) => { const l = names ?? bank.names(); const a = performance.now(), m = await build(l); return { ms: performance.now() - a, stats: bank.stats, m }; };
W.__sim = (a: Meas, b: Meas) => similarity(a, b);
if (q.has('sheet')) {
  const names = q.get('sheet')!.split(','), all = +(q.get('v') ?? 1), cells: [string, number][] = names.flatMap(n => Array.from({ length: Math.min(all, bank.recipe(n)?.n ?? 0) }, (_, v) => [n, v] as [string, number])); await build(names);
  const cols = +(q.get('cols') ?? 6), cw = Math.floor(innerWidth / cols), ch = +(q.get('h') ?? 170), cv = document.createElement('canvas'); cv.width = innerWidth; cv.height = Math.ceil(cells.length / cols) * ch; document.body.append(cv); const c = cv.getContext('2d')!; cells.forEach(([n, v], i) => drawCell(c, (i % cols) * cw + 1, Math.floor(i / cols) * ch + 1, cw - 3, ch - 3, bank.get(n, v)!, `${n}#${v}`)); W.__ready = true;
} else if (q.has('bank')) W.__ready = true;
else W.__ready = true;
