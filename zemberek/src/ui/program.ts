import type { Difficulty, ISfx, PieceId } from '../core/types';
import type { PieceCard } from '../core/ui';
import { INK, poster } from './art';
import { h, num, sure, svg } from './dom';
import { gears, MOTIF, slots } from './parts';

export const LEVELS: [string, string][] = [['Çırak', 'Zamanlama hoşgörülü, yalnız önemli girişler.'], ['Kalfa', 'Her bölüm giriş bekler, zamanlama daralır.'], ['Usta', 'Zemberek çabuk boşalır, hata pahalıdır.']];
export const MODES: ['konser' | 'serbest', string, string][] = [['konser', 'Konser', 'Kalıbı izle, girişleri ver, zembereği kurulu tut.'], ['serbest', 'Serbest kürsü', 'Puan yok, zemberek boşalmaz. Orkestra bagetine uyar.']];
const surname = (s: string) => s.trim().split(/\s+/).pop() ?? s;
export const art = (id: PieceId) => svg('0 0 300 360', poster(id), 'afis-resim');
/** Afiş: resim + aynı kâğıtta süren künye */
export function posterCard(c: PieceCard, full = true): HTMLElement[] {
  const best = Math.max(0, ...(c.stars ?? [0]));
  const hard = h('span', 'zor', { role: 'img', 'aria-label': `zorluk 5 üzerinden ${c.hard}` }); for (let i = 0; i < 5; i++) hard.append(h('i', i < c.hard ? 'var' : ''));
  return [h('span', 'afis-cerceve', null, art(c.id)), h('span', 'afis-kunye', null, h('strong', '', null, c.title), h('span', 'kim', null, `${surname(c.composer)}, ${c.year}`), full && h('span', 'satir', null, h('span', '', null, sure(c.seconds)), hard), full && gears(best))];
}
export interface ProgramOpts { cards: PieceCard[]; selected?: PieceId; level: Difficulty; mode: 'konser' | 'serbest'; sfx: ISfx; calm: () => boolean; onPick(c: PieceCard): void; onLevel(d: Difficulty): void; onMode(m: 'konser' | 'serbest'): void; onStart(): void; }
export class Program {
  el: HTMLElement; private cards: HTMLButtonElement[] = []; private serit: HTMLElement; private rulo: HTMLElement; private alt: HTMLElement; private kanat: HTMLElement; private info = h('p', 'tanit'); private work = h('p', 'eser'); private ezgi = h('span', 'ezgi-serit', { 'aria-hidden': 'true' }); private desc = h('p', 'aciklama', { 'aria-live': 'polite' }); private start: HTMLButtonElement; private levels: { best: HTMLElement; row: HTMLElement }[] = [];
  private mq = matchMedia('(max-width: 640px) and (orientation: portrait)'); private i = 0; private timer = 0; private lock = 0;
  constructor(private o: ProgramOpts) {
    const radio = (name: string, value: string, label: string, on: boolean, extra: HTMLElement | null, change: () => void) => { const inp = h('input', '', { type: 'radio', name, value, onchange: change }) as HTMLInputElement; inp.checked = on; return h('label', 'secim', null, inp, h('span', '', null, h('b', '', null, label), extra)); };
    const lv = h('fieldset', 'secimler', null, h('legend', 'gizli', null, 'Zorluk')); LEVELS.forEach(([n], d) => { const row = h('span', 'mini'), best = h('small', ''); this.levels.push({ row, best }); lv.append(radio('zorluk', String(d), n, d === o.level, row, () => { o.level = d as Difficulty; o.sfx.play('ui-click', { rate: .9 + d * .12 }); o.onLevel(o.level); this.describe('level'); })); });
    const md = h('fieldset', 'secimler', null, h('legend', 'gizli', null, 'Kip')); MODES.forEach(([m, n]) => md.append(radio('kip', m, n, m === o.mode, null, () => { o.mode = m; o.sfx.play('ui-click'); o.onMode(m); this.describe('mode'); })));
    this.start = h('button', 'dugme ana', { type: 'button', onclick: () => o.onStart() });
    this.kanat = h('section', 'kanat', { 'aria-label': 'Seçili eser' }, this.ezgi, this.work, this.info, lv, md, this.desc, this.start);
    this.rulo = h('div', 'rulo', { role: 'group', 'aria-label': 'Eserler, sağ ve sol okla gez' });
    o.cards.forEach((c, i) => { const [zemin, yazi] = INK[c.id] ?? INK.mozart; const b = h('button', 'kart', { type: 'button', '--zemin': zemin, '--yazi': yazi, 'aria-label': `${c.title}, ${c.composer}, ${c.year}. ${sure(c.seconds)}. Zorluk ${c.hard}/5. En iyi ${Math.max(0, ...c.stars)} dişli.`, onclick: () => { if (i !== this.i) this.pick(i, true); } }, h('span', 'afis', null, ...posterCard(c))); this.cards.push(b); this.rulo.append(b); });
    this.serit = h('div', 'serit', null, this.rulo); this.alt = h('div', 'alt-kanat'); this.el = h('div', 'program-govde', null, this.serit, this.alt);
    this.serit.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { this.serit.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    this.serit.addEventListener('scroll', () => { if (!this.mq.matches) return; clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (performance.now() < this.lock) return; const r = this.serit.getBoundingClientRect(), m = r.left + r.width / 2; let k = this.i, d = 1e9; this.cards.forEach((c, i) => { const q = c.getBoundingClientRect(), e = Math.abs(q.left + q.width / 2 - m); if (e < d) { d = e; k = i; } }); if (k !== this.i) this.pick(k, false, false); }, 110); }, { passive: true });
    this.mq.addEventListener('change', this.place); addEventListener('resize', this.recenter);
    const at = Math.max(0, o.cards.findIndex(c => c.id === o.selected)); this.pick(at, false, true, true);
  }
  get card(): PieceCard { return this.o.cards[this.i]; }
  /** ekrana eklendikten sonra çağrılır */
  mounted() { this.recenter(); this.cards[this.i]?.focus({ preventScroll: true }); }
  dispose() { this.mq.removeEventListener('change', this.place); removeEventListener('resize', this.recenter); clearTimeout(this.timer); }
  private recenter = () => this.center(false);
  private place = () => { if (this.mq.matches) this.alt.append(this.kanat); else this.cards[this.i]?.after(this.kanat); this.center(false); };
  private center(smooth: boolean) { const b = this.cards[this.i]; if (!b || !b.isConnected) return; const wide = this.mq.matches ? b.offsetWidth : b.offsetWidth + this.kanat.offsetWidth; this.lock = performance.now() + (smooth ? 650 : 200); this.serit.scrollTo({ left: b.offsetLeft + wide / 2 - this.serit.clientWidth / 2, behavior: smooth && !this.o.calm() ? 'smooth' : 'auto' }); }
  step(d: number) { const n = this.cards.length; if (n) { this.pick((this.i + d + n) % n, true); } }
  to(i: number) { this.pick(Math.max(0, Math.min(this.cards.length - 1, i)), true); }
  focused() { return this.cards.includes(document.activeElement as HTMLButtonElement); }
  private pick(i: number, focus: boolean, scroll = true, first = false) {
    const c = this.o.cards[i]; if (!c) return; this.i = i;
    this.cards.forEach((b, k) => { b.classList.toggle('secili', k === i); b.setAttribute('aria-pressed', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    this.work.textContent = `${c.composer}, ${c.work}`; this.info.textContent = c.blurb; this.ezgi.style.setProperty('--ezgi', slots(MOTIF[c.id] ?? MOTIF.nese, 300, 34, 4.4));
    this.levels.forEach((l, d) => { l.row.replaceChildren(gears(c.stars[d] ?? 0, 5, 'disliler ufak')); l.row.title = c.best[d] ? `En iyi puan ${num(c.best[d])}` : ''; });
    this.describe('mode'); this.place();
    if (!first && !this.o.calm()) this.kanat.animate([{ clipPath: 'inset(-20px 100% -20px 0)', transform: 'perspective(900px) rotateY(-38deg)' }, { clipPath: 'inset(-20px -20px -20px 0)', transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.25,1)' });
    if (focus) this.cards[i].focus({ preventScroll: true }); if (scroll) this.center(!first);
    if (!first) this.o.sfx.play('ui-hover', { rate: .8 + i * .08 }); this.o.onPick(c);
  }
  private describe(k: 'level' | 'mode') { const free = this.o.mode === 'serbest'; const c = this.card, d = this.o.level; this.desc.textContent = k === 'level' ? LEVELS[d][1] + (c?.best[d] ? ` En iyi puanın ${num(c.best[d])}.` : '') : (MODES.find(m => m[0] === this.o.mode) ?? MODES[0])[2]; this.start.textContent = free ? 'Kürsüye çık' : 'Konsere başla'; }
}
