// Reçete fişi: kutunun kapağındaki etiket. Etkin partinin adımları, şimdiki adım büyük, altta öteki partiler.
import type { Batch, Step } from '../../core/types';
import { type Ctx, type View, h, setText, icon, tx, num, mins, btn, thumb, stepInfo, stepMin, placeName, placeAt, GO, setStyle, setCls, clamp, show, KITCHEN } from './common';

export const waiting = (b: Batch) => b.place === 'oven' || b.place === 'room' || b.place === 'fridge' || b.place === 'freezer' || b.place === 'proof' || b.place === 'rack';
const FALLBACK: Partial<Record<Step['k'], [string, string]>> = { weigh: ['Her malzemeyi tartıda hedefe getir.', 'Bring each ingredient to its target on the scale.'], shape: ['Eşit parça, eşit pişer.', 'Even pieces bake evenly.'], bake: ['Fırın ayara gelmeden sürme.', 'Let the oven reach temperature first.'], cool: ['Sıcakken süslersen krema erir.', 'Decorate it warm and the cream melts.'], decorate: ['Döner tabla senin.', 'The turntable is yours.'] };

export function ticketView(c: Ctx): View {
  const { api, host } = c, b = api.activeBatch(), s = api.s, root = h('div', { class: 'kx-ticket' }), others = h('div', { class: 'tk-others' }); let tick = () => {};
  if (!b) {
    root.append(h('section', { class: 'card tk tk-none' }, h('header', { class: 'tk-head' }, h('h2', {}, tx('Tezgâh boş', 'Nothing on the go'))), h('p', {}, tx('Defterden bir reçete seç. Malzemeler tezgâha dizilir, adımlar burada görünür.', 'Pick a recipe from the book. The ingredients line up on the bench and the steps appear here.')), btn(c, 'primary', tx('Reçete defterini aç', 'Open the recipe book'), () => host.open('recipes'), 'book', 'page')));
  } else {
    const r = api.recipe(b.recipeId), list = h('ol', { class: 'tk-steps' }), from = r.steps.length > 8 && b.step > 2 ? b.step - 1 : 0;
    if (from) list.append(h('li', { class: 'done' }, icon('all', 16), h('span', {}, tx(`İlk ${from} adım tamam`, `First ${from} steps done`))));
    r.steps.forEach((x, i) => {
      if (i < from) return; const inf = stepInfo(x), m = stepMin(x);
      if (i !== b.step) { list.append(h('li', { class: i < b.step ? 'done' : '' }, icon(i < b.step ? 'check' : inf.icon, 16), h('span', { class: 'grow' }, inf.name), m > 0 && i > b.step && h('small', {}, mins(m)))); return; }
      const target = () => (waiting(b) ? placeAt(b) : inf.at), bar = h('i'), meter = h('div', { class: 'meter' }, bar), left = h('small'), go = btn(c, 'green sm tk-go', '', () => api.go(target())), f = FALLBACK[x.k], cue = x.k === 'bake' && b.place === 'oven' ? tx('Sürenin sonuna doğru kürdanla bak.', 'Test with a skewer near the end.') : 'cue' in x && x.cue ? tx(x.cue) : f ? tx(f[0], f[1]) : '';
      list.append(h('li', { class: 'now', 'aria-current': 'step' }, h('div', { class: 'row' }, icon(inf.icon, 24), h('strong', { class: 'display grow' }, inf.name)), cue && h('p', {}, cue), meter, left, go));
      tick = () => {
        const p = progress(c, b, x); setStyle(bar, 'width', (clamp(p.r) * 100).toFixed(1) + '%'); setText(left, p.t); show(meter, p.r >= 0); show(left, !!p.t);
        const t = target(), here = s.station === t || (x.k === 'rest' && !waiting(b) && KITCHEN.includes(s.station)); show(go, !here && !!GO[t]); if (GO[t]) setText(go.lastElementChild as HTMLElement, tx(GO[t]!));
      };
    });
    root.append(h('section', { class: 'card tk', 'aria-label': tx('Reçete fişi', 'Recipe ticket') }, h('header', { class: 'tk-head' }, h('h2', {}, tx(r.name)), b.scale !== 1 && h('span', { class: 'tk-n' }, `${num(b.scale, b.scale % 1 ? 1 : 0)}×`)), list));
    requestAnimationFrame(() => { const n = list.querySelector('.now') as HTMLElement | null; if (n) list.scrollTop = Math.max(0, n.offsetTop - 34); });
  }
  root.append(others); const rows = new Map<number, { el: HTMLElement; t: HTMLElement; bar: HTMLElement }>();
  const upd = () => {
    tick(); const seen = new Set<number>();
    for (const o of s.batches) { if (o.id === b?.id || o.place === 'done') continue; seen.add(o.id); let w = rows.get(o.id); const st = api.step(o);
      if (!w) { const r = api.recipe(o.recipeId), t = h('small'), bar = h('i'), el = h('button', { class: 'tk-o', type: 'button', on: { click: () => { host.sfx('page'); api.focus(o.id); } } }, thumb(() => host.product(r), 'thumb sm'), h('span', { class: 'grow' }, h('b', {}, tx(r.name)), t, h('span', { class: 'meter' }, bar))); w = { el, t, bar }; rows.set(o.id, w); others.append(el); }
      const m = stepMin(st), at = st?.k === 'bake' ? o.bake?.min ?? 0 : o.progress, rem = m - at, wt = waiting(o) && m > 0, due = wt && rem <= 0; setText(w.t, due ? tx(`${placeName(o.place)}, hazır`, `${placeName(o.place)}, ready`) : wt ? tx(`${placeName(o.place)}, ${mins(Math.ceil(rem))} kaldı`, `${placeName(o.place)}, ${mins(Math.ceil(rem))} left`) : st ? stepInfo(st).name : ''); setStyle(w.bar, 'width', (m ? clamp(at / m) * 100 : 0).toFixed(1) + '%'); setCls(w.el, 'due', due); }
    for (const [id, w] of rows) if (!seen.has(id)) { w.el.remove(); rows.delete(id); }
  };
  return { left: root, update: upd };
}
function progress(c: Ctx, b: Batch, x: Step): { r: number; t: string } {
  switch (x.k) {
    case 'weigh': { if (c.api.activeBatch() !== b) return { r: 0, t: '' }; let ok = 0; for (const [id] of x.items) if (c.api.current(id) >= c.api.target(id) * 0.97) ok++; return { r: ok / x.items.length, t: tx(`${x.items.length} malzemeden ${ok} tamam`, `${ok} of ${x.items.length} weighed`) }; }
    case 'shape': { const n = Math.max(1, Math.round(c.api.recipe(b.recipeId).pieces * b.scale)), k = b.pieces.length; return { r: k / n, t: tx(`${n} parçadan ${k}`, `${k} of ${n} pieces`) }; }
    case 'laminate': return { r: b.folds / x.folds, t: tx(`${x.folds} kattan ${b.folds}`, `${b.folds} of ${x.folds} folds`) };
    case 'decorate': return { r: -1, t: '' };
    default: { const m = b.place === 'oven' ? b.bake?.min ?? 0 : b.progress; return { r: m / x.min, t: m < 0.05 ? mins(x.min) : tx(`${mins(x.min)} içinden ${mins(m)}`, `${mins(m)} of ${mins(x.min)}`) }; }
  }
}
