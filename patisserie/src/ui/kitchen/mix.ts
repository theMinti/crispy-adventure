// Mikser: takım, hız, süre; sağda kıvam/hava/gluten ölçerleri ve kâseye bakınca ne göründüğünü söyleyen durum.
import type { Batch, MixGoal, MixState, Step, ToolId } from '../../core/types';
import { type Ctx, type View, type L, h, setText, icon, tx, num, btn, gauge, lcd, segTime, setCls, setDis, show, press, curPart, partName, cap, setLabel } from './common';
type M = Extract<Step, { k: 'mix' }>;
const TOOLS: [ToolId, L, L][] = [
  ['paddle', { tr: 'Yaprak', en: 'Paddle' }, { tr: 'Tereyağıyla şekeri kabartır, hamuru havaya boğmadan birleştirir.', en: 'Creams butter and sugar, combines batter without beating in too much air.' }],
  ['whisk', { tr: 'Tel', en: 'Whisk' }, { tr: 'Hava katar: yumurta, krema, beze.', en: 'Beats in air: eggs, cream, meringue.' }],
  ['hook', { tr: 'Kanca', en: 'Hook' }, { tr: 'Yoğurur, gluteni geliştirir. Mayalı hamurun işi.', en: 'Kneads and builds gluten. For yeast doughs.' }],
  ['spatula', { tr: 'Spatula', en: 'Spatula' }, { tr: 'Elde, alttan üste. Köpüğü söndürmez.', en: 'By hand, from the bottom up. Keeps the foam alive.' }],
];
/** Süre/hedef oranına göre altı evre: <.25 <.55 <.85 ≤1.3 ≤1.7 üstü */
const PHASE: Record<MixGoal, [string, string][]> = {
  whip: [['Hâlâ sıvı', 'Still liquid'], ['Köpüklü', 'Frothy'], ['Tel iz bırakıyor', 'The whisk leaves trails'], ['Yumuşak tepe', 'Soft peaks'], ['Pütürlendi', 'Turning grainy'], ['Tereyağı oldu', 'That is butter now']],
  foam: [['Sıvı', 'Liquid'], ['İri köpük', 'Coarse foam'], ['Yumuşak tepe', 'Soft peaks'], ['Kurdele gibi, parlak', 'Glossy, falls in ribbons'], ['Kuruyor', 'Drying out'], ['Topak topak', 'Clumpy']],
  knead: [['Un topakları', 'Shaggy lumps'], ['Kaba, yapışkan', 'Rough and sticky'], ['Toparlanıyor', 'Coming together'], ['Pürüzsüz, esnek', 'Smooth and elastic'], ['Sıkılaştı', 'Getting tight'], ['Gluten koptu', 'The gluten broke']],
  cream: [['Taneli', 'Sandy'], ['Macun gibi', 'Paste-like'], ['Rengi açılıyor', 'Turning paler'], ['Soluk, kabarık', 'Pale and fluffy'], ['Yağı parlıyor', 'Looking greasy'], ['Yağı ayrıldı', 'The butter split']],
  fold: [['Un çizgileri var', 'Streaks of flour'], ['Yarı yarıya', 'Halfway there'], ['Az kaldı', 'Nearly there'], ['Tek renk, hacimli', 'One colour, still airy'], ['Köpük sönüyor', 'Losing its air'], ['Söndü', 'Gone flat']],
  combine: [['Kuru un görünüyor', 'Dry flour showing'], ['Topaklı', 'Lumpy'], ['Az kaldı', 'Nearly there'], ['Pürüzsüz', 'Smooth'], ['Sakız gibi uzuyor', 'Getting stretchy'], ['Fazla karıştı', 'Overmixed']],
};
const AIR: Partial<Record<MixGoal, [number, number]>> = { cream: [0.5, 1], foam: [0.88, 1], whip: [0.88, 1], fold: [0.6, 1] }, GLU: Partial<Record<MixGoal, [number, number]>> = { knead: [0.88, 1], combine: [0, 0.12] };
export function mixPhase(st: M, m: MixState): { i: number; w: string } { const x = m.mixMin / st.min, i = x < 0.25 ? 0 : x < 0.55 ? 1 : x < 0.85 ? 2 : x <= 1.3 ? 3 : x <= 1.7 ? 4 : 5, p = PHASE[st.goal][i]; return { i, w: tx(p[0], p[1]) }; }
const D0: MixState = { homog: 0, air: 0, gluten: 0, over: 0, tempC: 21, mixMin: 0 };
export function mixView(c: Ctx, b: Batch, st: M): View {
  const { api } = c, s = api.s, A = AIR[st.goal], U = GLU[st.goal], R = 1.9; const word = h('strong', { class: 'display mx-word', 'aria-live': 'polite' }), g1 = gauge(tx('Kıvam', 'Consistency')), g2 = gauge(tx('Hava', 'Air')), g3 = gauge(tx('Gluten', 'Gluten')), warn = h('p', { class: 'note' }, icon('alert', 18), h('span', {})), temp = h('small');
  const right = h('section', { class: 'card kx-panel' }, h('h2', {}, cap(partName(st.part))), word, g1.el, A && g2.el, U && g3.el, h('small', { class: 'legend' }, h('u'), tx('hedef aralığı', 'target range')), warn, temp);
  const T = lcd('88:88', tx('dk', 'min')), segs: HTMLButtonElement[] = [], sp = h('div', { class: 'mx-speed', role: 'group', 'aria-label': tx('Hız', 'Speed') });
  for (let i = 1; i <= 10; i++) { const e = h('button', { type: 'button', class: i === st.speed ? 'rec' : '', 'aria-label': tx(`Hız ${i}`, `Speed ${i}`), on: { click: () => { c.host.sfx('click'); api.mixer({ speed: i }); } } }, h('i', { style: `height:${20 + i * 5}%` }), h('span', {}, String(i))); segs.push(e); sp.append(e); }
  const toggle = () => { c.host.sfx('click'); api.mixer({ on: !s.mixer.on }); }, run = h('button', { class: 'btn primary hold', type: 'button', on: { click: toggle } }, h('span', { class: 'ki2' }, icon('play', 22), icon('pause', 22)), h('span', { class: 'bl' }), h('kbd', {}, tx('Boşluk', 'Space')));
  const tools = TOOLS.map(([id, n, d]) => ({ id, d, el: h('button', { class: 'mx-tool' + (id === st.tool ? ' rec' : ''), type: 'button', title: tx(d), on: { click: () => { c.host.sfx('place'); api.mixer({ tool: id }); } } }, icon(id, 26), h('span', {}, tx(n))) })), desc = h('small', { class: 'grow mx-desc' });
  const fin = btn(c, 'green', tx('Kâseyi al', 'Take the bowl'), () => { if (s.mixer.on) api.mixer({ on: false }); api.finishStep(); }, 'check'), toolName = tx(TOOLS.find(t => t[0] === st.tool)![1]);
  const strip = h('section', { class: 'card kx-strip' }, h('div', { class: 'st-main' }, T.el, h('div', { class: 'grow' }, h('div', { class: 'st-top' }, h('b', {}, tx('Hız', 'Speed')), h('small', {}, tx(`reçetede ${st.speed}, yaklaşık ${num(st.min, st.min % 1 ? 1 : 0)} dk`, `recipe says ${st.speed}, about ${num(st.min, st.min % 1 ? 1 : 0)} min`))), sp), run), h('div', { class: 'st-acts' }, h('div', { class: 'mx-tools', role: 'group', 'aria-label': tx('Uç', 'Attachment') }, ...tools.map(t => t.el)), desc, fin));
  const pc = (v: number) => tx(`%${num(Math.min(1, v) * 100)}`, `${num(Math.min(1, v) * 100)}%`);
  const upd = () => {
    const m = curPart(b, st)?.mix ?? D0, x = s.mixer, p = mixPhase(st, m), good = p.i === 3; setText(word, p.w); setCls(word, 'good', good); setCls(word, 'bad', p.i > 3);
    g1.set(m.mixMin / st.min / R, 0.85 / R, 1.3 / R, good ? tx('tam', 'just right') : p.i > 3 ? tx('fazla', 'too far') : tx('devam', 'keep going')); if (A) g2.set(m.air, A[0], A[1], pc(m.air)); if (U) g3.set(m.gluten, U[0], U[1], pc(m.gluten)); setText(temp, tx(`Karışım ${num(m.tempC)} °C`, `Mixture at ${num(m.tempC)} °C`));
    const wrong = x.tool !== st.tool, near = good && x.on; show(warn, p.i > 3 || wrong || near); setCls(warn, 'bad', p.i > 3); setCls(warn, 'ok', near && !wrong); setText(warn.lastElementChild as HTMLElement, p.i > 3 ? tx('Fazla karışıyor. Hemen durdur.', 'Overworked. Stop now.') : wrong ? tx(`Reçete bu iş için ${toolName.toLocaleLowerCase('tr')} ucu istiyor.`, `The recipe wants the ${toolName.toLowerCase()} for this.`) : tx('Kıvamı buldu. Durdurup kâseyi al.', 'It is there. Stop and take the bowl.'));
    T.set(segTime(m.mixMin)); segs.forEach((e, i) => { setCls(e, 'on', i < x.speed); press(e, i + 1 === x.speed); }); for (const t of tools) { setCls(t.el, 'on', t.id === x.tool); press(t.el, t.id === x.tool); if (t.id === x.tool) setText(desc, tx(t.d)); }
    const cf = api.canFinish(), pf = p.i >= 3; setCls(run, 'on', x.on); setLabel(run, x.on ? tx('Durdur', 'Stop') : tx('Çalıştır', 'Start')); setDis(fin, !cf); setCls(run, 'primary', !(pf && !x.on)); setCls(fin, 'primary', pf && !x.on); setCls(fin, 'green', !(pf && !x.on));
  };
  return { right, strip, update: upd, hold: { start: toggle, stop() {} }, dispose: () => { if (s.mixer.on && api.s.station !== 'mixer') api.mixer({ on: false }); } };
}
