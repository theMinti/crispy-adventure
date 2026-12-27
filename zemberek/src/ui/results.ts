import type { Grade, ISfx } from '../core/types';
import type { Result } from '../core/ui';
import { INK } from './art';
import { clamp, h, num, svg } from './dom';
import { gearPath, gears, springPath } from './parts';
import { LEVELS, posterCard } from './program';

const VERDICT = ['Salon sessiz kaldı', 'Birkaç çekingen alkış', 'Kibar bir alkış', 'Güzel bir gece', 'Uzun uzun alkış', 'Bütün salon ayakta'];
const GRADES: [Grade, string][] = [['parlak', 'Parlak'], ['iyi', 'İyi'], ['daginik', 'Dağınık'], ['kacti', 'Kaçtı']];
const BIG = gearPath(12, 23, 4.6, 7.5);
const HOLES = 20;
/** Delik sırası: karton çubuk; dolu payı kadar delik "basılır". */
function holes(label: string, v: number): { el: HTMLElement; set(k: number): void } {
  const pct = Math.round(clamp(v) * 100), out = h('b', '', null, '%0'), row = h('span', 'delikler', { 'aria-hidden': 'true' }); const dots = Array.from({ length: HOLES }, () => { const i = h('i', ''); row.append(i); return i; }); let last = -1;
  return { el: h('div', 'olcu', { role: 'img', 'aria-label': `${label} yüzde ${pct}` }, h('span', '', null, label), row, out), set(k) { const n = Math.round(clamp(v) * HOLES * k); if (n !== last) { last = n; dots.forEach((d, i) => d.classList.toggle('dolu', i < n)); } const t = `%${Math.round(pct * k)}`; if (out.textContent !== t) out.textContent = t; } };
}
function advice(r: Result): string[] {
  const a: [number, string][] = [[r.timing, Math.abs(r.bias) > 35 ? (r.bias > 0 ? 'Vuruşlara geç varıyorsun. Bageti ışığı görünce değil, işarete varacak biçimde önceden indir.' : 'Vuruşlara erken varıyorsun. Bagetin yukarı çıkışını uzat, inişi vuruşa sakla.') : 'Vuruşta bageti işaretin içinden geçir, üstünde durma. Her isabet zembereği biraz kurar.'], [r.cues, 'Parlayan bölgeye bak ve girişten hemen önce işaret et (A, S, D, F ya da dokunuş). Kaçan giriş bölümü uyutur.'], [r.nuance, 'Nüans elini kreşendoda yavaşça kaldır, dekreşendoda indir. Doğru gürlük zembereği korur.']];
  return a.sort((x, y) => x[0] - y[0]).slice(0, 2).map(x => x[1]);
}
export class Results {
  el: HTMLElement; private t = 0; private done = false; private fit = 0; private G: SVGSVGElement[] = []; private score = h('output', 'toplam', null, '0'); private bars: ReturnType<typeof holes>[]; private counts: [HTMLElement, number][] = []; private first: HTMLButtonElement;
  constructor(private r: Result, private sfx: ISfx, private calm: boolean, btns: HTMLButtonElement[]) {
    const n = clamp(Math.round(r.stars), 0, 5), total = Math.max(1, GRADES.reduce((s, [g]) => s + (r.counts[g] ?? 0), 0)); const [zemin, yazi] = INK[r.piece.id] ?? INK.mozart;
    const stars = h('div', 'yildizlar', { role: 'img', 'aria-label': `5 dişliden ${n}` }); for (let i = 0; i < 5; i++) { const s = svg('-25 -25 50 50', `<circle class="mil" r="4"/><path class="yuva" fill-rule="evenodd" d="${BIG}"/>` + (i < n ? `<path class="cark" fill-rule="evenodd" d="${BIG}"/>` : ''), i % 2 ? 'ters' : ''); this.G.push(s); stars.append(s); }
    this.bars = [holes('Vuruş', r.timing), holes('Giriş', r.cues), holes('Nüans', r.nuance)];
    const dl = h('dl', 'sayim'); for (const [g, ad] of GRADES) { const v = r.counts[g] ?? 0, dd = h('dd', '', null, '0'); this.counts.push([dd, v]); dl.append(h('div', `s-${g}`, { '--pay': (v / total).toFixed(3) }, h('dt', '', null, ad), dd)); } const mc = h('dd', '', null, '0'); this.counts.push([mc, r.maxCombo]); dl.append(h('div', 's-seri', null, h('dt', '', null, 'En uzun seri'), mc));
    const b = Math.round(r.bias), yon = Math.abs(b) < 8 ? 'Vuruşların tam yerinde.' : b > 0 ? `Vuruşların ortalama ${b} ms geç.` : `Vuruşların ortalama ${-b} ms erken.`;
    const egilim = h('div', 'egilim', { role: 'img', 'aria-label': yon }, h('span', '', null, 'erken'), h('span', 'cetvel', null, h('i', '', { style: `left:${50 + clamp(b / 120, -1, 1) * 48}%` })), h('span', '', null, 'geç'));
    const spring = svg('-50 -50 100 100', `<circle r="46" class="kovan"/><path class="sarmal" d="${springPath(0, 9, 41)}"/><circle r="6" class="gobek"/>`, 'bosalmis');
    const left = h('section', 'sayfa sol', null, h('div', 'afis', { '--zemin': zemin, '--yazi': yazi }, ...posterCard(r.piece, false)), h('blockquote', '', null, h('p', '', null, r.comment), h('footer', '', null, 'Salondaki eleştirmen')));
    const lvl = LEVELS[r.difficulty]?.[0] ?? '';
    const right = h('section', 'sayfa sag', null, h('header', '', null, r.broken && spring, h('div', '', null, h('h1', '', { tabindex: '-1' }, r.broken ? 'Zemberek boşaldı' : VERDICT[n]), h('p', '', null, r.broken ? `${lvl} düzeyinde eserin yüzde ${Math.round(clamp(r.brokenAt ?? 0) * 100)}’ine kadar geldin.` : `${lvl} düzeyinde tamamladın.`))),
      !r.broken && stars, h('div', 'puan-satiri', null, this.score, h('span', '', null, 'puan'), r.best && h('em', 'rekor', null, 'Yeni rekor')), r.broken && h('div', 'oneri', null, h('h2', '', null, 'Bir dahaki sefere'), h('ul', '', null, ...advice(r).map(x => h('li', '', null, x)))),
      h('div', 'olculer', null, ...this.bars.map(x => x.el)), dl, !r.broken && h('div', 'egilim-satiri', null, egilim, h('p', '', null, yon)), h('div', 'dugmeler', null, ...btns));
    this.first = btns[0]; this.el = h('div', 'kitapcik' + (r.broken ? ' bozuk' : ''), null, left, right); if (calm) this.finish(); else this.el.classList.add('aciliyor');
  }
  mounted() { this.first?.focus({ preventScroll: true }); }
  private finish() { this.done = true; this.score.textContent = num(this.r.score); this.bars.forEach(b => b.set(1)); this.counts.forEach(([e, v]) => { e.textContent = num(v); }); this.G.forEach(g => g.classList.add('takili')); this.el.classList.add('bitti'); }
  /** tıklayınca sayımı atla */ skip() { if (!this.done && this.t > .4) this.finish(); }
  update(dt: number) {
    if (this.done) return; this.t += Math.min(dt, .1); const t = this.t, e = (a: number, d: number) => { const k = clamp((t - a) / d); return 1 - (1 - k) ** 3; };
    const n = clamp(Math.round(this.r.stars), 0, 5); while (!this.r.broken && this.fit < n && t > .75 + this.fit * .38) { this.G[this.fit].classList.add('takili'); this.sfx.play('star', { rate: 1 + this.fit * .12 }); this.fit++; }
    const s = num(this.r.score * e(.6, 1.9)); if (this.score.textContent !== s) this.score.textContent = s;
    this.bars.forEach((b, i) => b.set(e(1.1 + i * .3, .9))); this.counts.forEach(([el, v], i) => { const x = num(v * e(1.7 + i * .12, .8)); if (el.textContent !== x) el.textContent = x; });
    if (t > 3.2) this.finish();
  }
}
