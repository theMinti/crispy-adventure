// Tartı: basılı tut, dök; hedefe son %10 kala çubuk büyür. Sağda malzeme listesi, altta terazi, 3B kapların üstünde künyeler.
import type { Batch, Step } from '../../core/types'; import { ING } from '../../data/ingredients';
import { type Ctx, type View, h, setText, icon, tx, grams, num, btn, thumb, approach, lcd, segNum, holdable, setCls, setStyle, setDis, show, press, clamp, partName, cap } from './common';
type W = Extract<Step, { k: 'weigh' }>;
const short = (id: string) => (ING[id] ? tx(ING[id].name).replace(/ \(.*\)/, '') : id), r1 = (x: number) => (x < 20 ? Math.round(x * 10) / 10 : Math.round(x));
let lastSel = '';
export function weighView(c: Ctx, b: Batch, st: W): View {
  const { api, host } = c, ids = st.items.map(i => i[0]), cur = (id: string) => api.current(id), tgt = (id: string) => Math.max(0.01, api.target(id)), done = (id: string) => cur(id) >= tgt(id) * 0.97, lack = (id: string) => tgt(id) - cur(id) - (api.s.stock[id] ?? 0);
  let sel = ids.includes(lastSel) && !done(lastSel) ? lastSel : ids.find(i => !done(i)) ?? ids[0], pouring = false, advance = 0; const wasOk = new Set(ids.filter(done));
  const stop = () => { if (!pouring) return; pouring = false; api.pourStop(); if (done(sel)) advance = 0.8; }, pick = (id: string) => { stop(); sel = lastSel = id; advance = 0; upd(); };
  const start = () => { if (done(sel)) { const n = ids.find(i => !done(i)); if (n) { sel = lastSel = n; upd(); if ((api.s.stock[sel] ?? 0) <= 0) return; } else return; } pouring = true; advance = 0; api.pourStart(sel); };
  const rows = ids.map(id => { const g = h('span', { class: 'w-g' }), dv = h('span', { class: 'w-d' }), bar = h('i'), warn = h('small', { class: 'w-miss' }), el = h('button', { class: 'w-row', type: 'button', on: { click: () => { host.sfx('click'); pick(id); } } }, thumb(() => host.ing(id)), h('span', { class: 'grow' }, h('span', { class: 'w-l' }, h('b', {}, short(id)), dv), h('span', { class: 'w-l' }, g, warn), h('span', { class: 'meter' }, bar))); return { id, el, g, dv, bar, warn }; });
  const market = btn(c, 'sm', tx('Markete git', 'Go to the market'), () => host.open('market', ids.find(i => lack(i) > 0.5)), 'basket', 'page');
  const right = h('section', { class: 'card kx-panel' }, h('h2', {}, cap(partName(st.part))), h('div', { class: 'w-list' }, ...rows.map(r => r.el)), market);
  const G = lcd('8888', tx('g'), 'big'), name = h('strong', { class: 'display' }), goal = h('span', { class: 'w-goal' }), dev = h('span', { class: 'tag' }), tot = h('small'), ap = approach();
  const pour = h('button', { class: 'btn primary hold', type: 'button' }, icon('hand', 22), h('span', { class: 'bl' }, tx('Basılı tut, dök', 'Hold to pour')), h('kbd', {}, tx('Boşluk', 'Space'))), hold = holdable(pour, start, stop);
  const back = btn(c, 'sm', tx('Kaşıkla geri al', 'Spoon some out'), () => { const over = cur(sel) - tgt(sel), pc = ING[sel]?.pour === 'egg' ? ING[sel].piece ?? 0 : 0; api.scoopBack(sel, pc ? pc : over > 0.05 ? Math.min(over, Math.max(1, tgt(sel) * 0.04)) : Math.max(0.5, tgt(sel) * 0.03)); }, 'spoon');
  const exact = btn(c, 'sm', tx('Tam tart', 'Weigh exactly'), () => { api.addExact(sel); advance = 0.35; }, 'target'), all = btn(c, 'sm', tx('Hepsini tart', 'Weigh everything'), () => api.weighAll(), 'all'), fin = btn(c, 'green', tx('Tartıyı bitir', 'Finish weighing'), () => { stop(); api.finishStep(); }, 'check');
  const strip = h('section', { class: 'card kx-strip' }, h('div', { class: 'st-main' }, G.el, h('div', { class: 'grow st-mid' }, h('div', { class: 'st-top' }, name, goal, dev), ap.el, tot), pour), h('div', { class: 'st-acts' }, back, exact, all, h('span', { class: 'grow' }), fin));
  const tags = ids.map(id => { const g = h('small'), el = h('button', { class: 'w-tag off', type: 'button', tabIndex: -1, 'aria-hidden': 'true', on: { click: () => pick(id) } }, h('b', {}, short(id)), g); return { id, el, g }; }), float = h('div', { class: 'kx-float' }, ...tags.map(t => t.el));
  let by3d = false;
  function upd() {
    const P = api.s.pouring; if (P && !pouring && ids.includes(P)) { sel = lastSel = P; by3d = true; advance = 0; } else if (!P && by3d) { by3d = false; if (done(sel)) advance = 0.8; }
    if (advance < 0) { advance = 0; const n = ids.find(i => !done(i)); if (n && done(sel)) sel = lastSel = n; } let miss = false;
    for (const r of rows) {
      const x = cur(r.id), t = tgt(r.id), k = x / t, ok = k >= 0.97 && k <= 1.03, l = lack(r.id), pc = num((k - 1) * 100); miss ||= l > 0.5; setText(r.g, `${num(r1(x), t < 20 ? 1 : 0)} / ${grams(t)}`); setText(r.dv, k < 0.97 ? '' : ok ? tx('tam', 'spot on') : tx(`%${pc} fazla`, `${pc}% over`));
      setCls(r.dv, 'good', ok); setCls(r.dv, 'warn', k > 1.03 && k <= 1.1); setCls(r.dv, 'bad', k > 1.1); setStyle(r.bar, 'width', (clamp(k) * 100).toFixed(1) + '%'); setCls(r.el, 'on', r.id === sel); press(r.el, r.id === sel); setCls(r.el, 'ok', ok); show(r.warn, l > 0.5); if (l > 0.5) setText(r.warn, tx(`stokta ${grams(Math.round(l))} eksik`, `${grams(Math.round(l))} short`));
      if (ok && !wasOk.has(r.id)) { wasOk.add(r.id); host.sfx('scale-ok'); } else if (!ok) wasOk.delete(r.id);
    }
    show(market, miss); const x = cur(sel), t = tgt(sel), k = x / t, ok = k >= 0.97 && k <= 1.03; G.set(segNum(x, t < 100 ? 1 : 0)); setText(name, short(sel)); setText(goal, tx(`hedef ${grams(t)}`, `target ${grams(t)}`)); ap.set(k);
    show(dev, x > 0); setText(dev, ok ? tx('Tamam', 'Spot on') : k < 1 ? tx(`${grams(r1(t - x))} kaldı`, `${grams(r1(t - x))} to go`) : tx(`${grams(r1(x - t))} fazla`, `${grams(r1(x - t))} over`)); setCls(dev, 'good', ok); setCls(dev, 'bad', k > 1.1); setCls(dev, 'warn', k > 1.03 && k <= 1.1);
    const T = grams(Math.round(api.s.scaleG)); setText(tot, ING[sel]?.pour === 'egg' ? tx(`Tanesi ${grams(ING[sel].piece ?? 50)}. Kapta toplam ${T}`, `${grams(ING[sel].piece ?? 50)} each. ${T} in the bowl`) : tx(`Kapta toplam ${T}`, `${T} in the bowl`));
    const no = (api.s.stock[sel] ?? 0) <= 0, rdy = ids.every(done); setDis(pour, !pouring && (rdy || (no && !done(sel)))); setDis(exact, no || ok); setDis(back, x <= 0); show(all, (api.s.mastery[b.recipeId] ?? 0) >= 1 || api.s.upgrades.apprentice || api.s.mode === 'free'); setDis(fin, !api.canFinish()); setCls(fin, 'primary', rdy); setCls(fin, 'green', !rdy); setCls(pour, 'primary', !rdy);
    for (const g of tags) { const v = cur(g.id), T = tgt(g.id), d = v / T; setText(g.g, d > 1.03 ? tx('fazla', 'over') : d >= 0.97 ? tx('tam', 'done') : grams(r1(T - v))); setCls(g.el, 'on', g.id === sel); setCls(g.el, 'ok', d >= 0.97 && d <= 1.03); setCls(g.el, 'bad', d > 1.03); }
  }
  const frame = (dt: number) => {
    if (advance > 0 && !pouring) { advance -= dt; if (advance <= 0) { advance = -1; upd(); } }
    let lx = -1e9, up = false; for (const t of tags) { const p = host.screen('ingredient', t.id); setCls(t.el, 'off', !p); if (!p) continue; up = Math.abs(p.x - lx) < 96 ? !up : false; lx = p.x; setStyle(t.el, 'transform', `translate(${p.x.toFixed(0)}px, ${(p.y - (up ? 44 : 4)).toFixed(0)}px) translate(-50%, -100%)`); }
  };
  return { right, strip, float, update: upd, frame, hold, dispose: stop };
}
