import { ZONES } from '../core/layout';
import type { ZoneId } from '../core/types';
import type { HudState } from '../core/ui';
import { Cell, clamp, h, num, svg } from './dom';
import { gearPath, KEY, springStep, SPRING_STEPS, Tape } from './parts';

const DYN: [number, string][] = [[.18, 'pp'], [.34, 'p'], [.48, 'mp'], [.65, 'mf'], [.85, 'f'], [9, 'ff']];
export class Hud {
  el: HTMLElement; private yay: HTMLElement; private coil: Cell; private key: Cell; private warn: Cell; private score = new Cell(h('output', 'puan')); private multEl = h('b', 'carpan'); private mult = new Cell(this.multEl); private combo = new Cell(h('span', 'seri')); private tape = new Tape('Eser ilerlemesi', 'nese'); private marks = h('div', 'bolumler', { 'aria-hidden': 'true' }); private name = new Cell(h('p', 'bolum-adi'));
  private pin: Cell; private needle: Cell; private bpm = new Cell(h('b', 'bpm')); private pace = new Cell(h('span', 'gidis')); private lift: Cell; private notch: Cell; private dynT: Cell; private tempoEl: HTMLElement;
  private shown = 0; private target = 0; private lastMult = 1; private lastMark = ''; private lastP = 0; private danger = false; private known = false; private mode = ''; private angle = 0; private aim = 0; calm = false;
  constructor(onPause: () => void) {
    const mk = <T extends Element>(e: T) => e as T & ElementCSSInlineStyle;
    const g = svg('-60 -60 120 120', `<path class="kovan" fill-rule="evenodd" d="${gearPath(32, 58, 5, 45)}"/><circle class="yatak" r="45.5"/><path class="sarmal" d="${springStep(SPRING_STEPS)}"/><g class="anahtar">${KEY}</g><circle class="gobek" r="5"/>`);
    this.coil = new Cell(mk(g.querySelector('.sarmal')!)); this.key = new Cell(mk(g.querySelector('.anahtar')!)); const w = h('span', 'uyari'); this.warn = new Cell(w); this.yay = h('div', 'g-yay', { role: 'meter', 'aria-label': 'Zemberek', 'aria-valuemin': 0, 'aria-valuemax': 100 }, g, w);
    const pin = h('i', 'igne'); this.pin = new Cell(pin);
    const top = h('div', 'g-serit', null, h('div', 'g-bant', null, this.tape.el, this.marks, h('div', 'yol', null, pin)), this.el0(this.name));
    const puan = h('div', 'g-puan', null, this.el0(this.score), h('div', 'g-seri', null, this.multEl, this.el0(this.combo)));
    const pause = h('button', 'g-ara', { type: 'button', 'aria-label': 'Ara ver', onclick: onPause }, svg('0 0 24 24', '<rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/>'));
    const lift = h('i', 'dolu'), notch = h('i', 'hedef'), dt = h('b', 'nuans-ad'); this.lift = new Cell(lift); this.notch = new Cell(notch); this.dynT = new Cell(dt);
    const nu = h('div', 'g-nuans', { role: 'img', 'aria-label': 'Nüans: dolgu elin, çizgi istenen düzey' }, h('div', 'kama', null, lift), h('div', 'kama-yol', null, notch), dt);
    const arc = (a: number, r: number) => { const t = (a - 90) * Math.PI / 180; return `${(Math.cos(t) * r).toFixed(1)},${(Math.sin(t) * r).toFixed(1)}`; };
    let ticks = ''; for (let a = -60; a <= 60; a += 15) ticks += `M${arc(a, 50)}L${arc(a, a ? 45 : 41)}`;
    const t = svg('-60 -58 120 66', `<path class="kadran" d="M0,0L${arc(-66, 56)}A56,56 0 0 1 ${arc(66, 56)}Z"/><path class="dogru" d="M${arc(-11, 50)}A50,50 0 0 1 ${arc(11, 50)}L${arc(11, 24)}A24,24 0 0 0 ${arc(-11, 24)}Z"/><path class="cizgi" d="${ticks}"/><g class="ibre"><path d="M-2,4L-.9,-47H.9L2,4Z"/></g><circle class="mil" r="4.5"/>`);
    this.needle = new Cell(mk(t.querySelector('.ibre')!)); this.tempoEl = h('div', 'g-tempo', null, t, h('div', 'tempo-yazi', null, this.el0(this.bpm), this.el0(this.pace)));
    this.el = h('div', 'hud', { hidden: true }, this.yay, top, puan, pause, nu, this.tempoEl);
  }
  private el0(c: Cell) { return (c as unknown as { el: HTMLElement }).el; }
  reset() { this.shown = this.target = this.lastP = 0; this.lastMult = 1; this.lastMark = ''; this.angle = this.aim = 0; this.coil.attr('d', springStep(9)); this.tape.set(0); this.pin.tf('translateX(0%)'); this.name.text(''); this.mult.text(''); this.combo.text(''); this.warn.text(''); if (this.danger) { this.danger = false; this.yay.classList.remove('tehlike'); } if (!this.known) this.marks.replaceChildren(); }
  setMarks(m: { p: number; name: string }[]) { this.known = m.length > 0; this.marks.replaceChildren(...m.map(x => h('i', '', { style: `left:${(clamp(x.p) * 100).toFixed(2)}%` }))); }
  set(s: HudState) {
    if (s.progress < this.lastP - .03) this.reset(); this.lastP = s.progress;
    if (s.mode !== this.mode) { this.mode = s.mode; this.el.dataset.kip = s.mode; }
    const w = clamp(s.spring); this.coil.attr('d', springStep(Math.round(w * SPRING_STEPS))); this.key.tf(`rotate(${Math.round(w * 720 / 6) * 6}deg)`);
    const d = this.danger ? w < .32 : w < .27; if (d !== this.danger) { this.danger = d; this.yay.classList.toggle('tehlike', d); } this.warn.text(d ? (w < .1 ? 'Boşalıyor' : 'Zemberek gevşiyor') : ''); 
    const v = String(Math.round(w * 20) * 5); if (this.yay.getAttribute('aria-valuenow') !== v) this.yay.setAttribute('aria-valuenow', v);
    this.target = s.score; this.mult.text(s.mult > 1 ? `×${s.mult.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : ''); this.combo.text(s.combo > 1 ? `${s.combo} seri` : '');
    if (s.mult !== this.lastMult) { if (s.mult > this.lastMult && !this.calm) this.multEl.animate([{ transform: 'scale(1.7) rotate(-9deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.6,.4,1)' }); this.lastMult = s.mult; }
    const p = clamp(s.progress); this.tape.set(p); this.pin.tf(`translateX(${(p * 100).toFixed(1)}%)`);
    if (s.mark !== this.lastMark) { this.lastMark = s.mark; this.name.text(s.mark); if (!this.known && s.mark) this.marks.append(h('i', '', { style: `left:${(p * 100).toFixed(2)}%` })); }
    const dev = s.targetBpm > 0 ? s.bpm / s.targetBpm - 1 : 0; this.aim = clamp(dev / .25, -1, 1) * 58; this.bpm.text(String(Math.round(s.bpm))); this.pace.text(s.mode === 'serbest' ? 'vuruş/dk' : dev > .06 ? 'hızlı' : dev < -.06 ? 'ağır' : 'tempoda');
    const off = s.mode !== 'serbest' && Math.abs(dev) > .06; if (off !== this.tempoEl.classList.contains('sapma')) this.tempoEl.classList.toggle('sapma', off);
    this.lift.tf(`scaleY(${clamp(s.lift).toFixed(2)})`); this.notch.tf(`translateY(${((1 - clamp(s.dyn)) * 100).toFixed(0)}%)`); this.dynT.text(DYN.find(q => s.dyn < q[0])?.[1] ?? 'ff');
  }
  update(dt: number) {
    if (this.el.hidden) return; const gap = this.target - this.shown; this.shown = Math.abs(gap) < 2 ? this.target : this.shown + gap * Math.min(1, dt * 9); this.score.text(num(this.shown));
    this.angle += (this.aim - this.angle) * Math.min(1, dt * 7); this.needle.tf(`rotate(${this.angle.toFixed(1)}deg)`);
  }
}
/** Kaçan giriş gibi kısa bölge uyarıları */
export class ZoneTips { el = h('div', 'bolge-uyarilari', { 'aria-hidden': 'true' }); private live = new Map<ZoneId, { e: HTMLElement; t: number }>();
  show(z: ZoneId, text: string) { const Z = ZONES[z]; if (!Z) return; let r = this.live.get(z); if (!r) { r = { e: h('p', `bolge b-${z}`, { '--renk': '#' + Z.color.toString(16).padStart(6, '0') }), t: 0 }; this.live.set(z, r); } r.e.replaceChildren(h('kbd', '', null, Z.key), text); r.t = 1.7; this.el.append(r.e); }
  update(dt: number) { for (const r of this.live.values()) if (r.t > 0 && (r.t -= dt) <= 0) r.e.remove(); }
  clear() { for (const r of this.live.values()) { r.t = 0; r.e.remove(); } }
}
