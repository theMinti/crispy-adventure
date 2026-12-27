// ZEMBEREK arayüzü. Fikir: delikli müzik kutusu kartonu (delikler gerçek: arkadaki 3B salon görünür) ve konser programı kitapçığı.
import './ui.css';
import type { Difficulty, ISfx, PieceId, ZoneId } from '../core/types';
import type { HudState, IUI, PieceCard, Result, Settings, UICallbacks } from '../core/ui';
import { h, svg } from './dom';
import { creditsBody } from './credits';
import { Hud, ZoneTips } from './hud';
import { KEY, MOTIF, slots, springPath, Tape } from './parts';
import { posterCard, Program } from './program';
import { INK } from './art';
import { Results } from './results';
import { loadSettings, saveSettings, SettingsPanel } from './settings';

type Screen = IUI['screen']; type Over = 'pause' | 'settings' | 'credits';
interface Live { el: HTMLElement; update?(dt: number): void; dispose?(): void; mounted?(): void; }
const FONTS = 'https://fonts.googleapis.com/css2?family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;0,800;1,500&family=Limelight&display=swap';
const TIPS = ['Bageti işaretin içinden, halka kapanırken geçir.', 'Parlayan bölge giriş bekler: hemen önce işaret et.', 'Nüans elin yükselince orkestra da yükselir.', 'İyi vuruşlar zembereği kurar, hatalar boşaltır.', 'Son akoru sen kesersin: elini savurup durdur.'];

export class UI implements IUI {
  settings: Settings = loadSettings();
  private base: Screen = 'none'; private stack: Over[] = []; private live: Live | null = null; private overs = new Map<Over, Live & { back: Element | null }>();
  private stage = h('main', 'ekran-yeri'); private overHost = h('div', 'ust-yeri'); private hudc: Hud; private zones = new ZoneTips();
  private ban = h('div', 'sahne-yazisi', { role: 'status' }); private banT = 0; private hin = h('div', 'ipucu', { role: 'status', hidden: true }); private hinKey = ''; private cam = h('div', 'kamera', { hidden: true, 'aria-label': 'Kamera görüntün' });
  private cards: PieceCard[] = []; private level: Difficulty = 0; private mode: 'konser' | 'serbest' = 'konser'; private last?: PieceId; private bootUI?: { tape: Tape; label: HTMLElement; go: HTMLButtonElement }; private loadUI?: { id: PieceId; tape: Tape }; private time = 0; private busy = 0;

  constructor(private root: HTMLElement, private cb: UICallbacks, private sfx: ISfx) {
    if (!document.querySelector('link[data-zemberek]')) for (const [rel, href, x] of [['preconnect', 'https://fonts.googleapis.com', false], ['preconnect', 'https://fonts.gstatic.com', true], ['stylesheet', FONTS, false]] as const) document.head.append(h('link', '', { rel, href, crossorigin: x && 'anonymous', 'data-zemberek': true }));
    try { const s = JSON.parse(localStorage.getItem('zemberek.program') ?? '{}'); if ([0, 1, 2].includes(s.level)) this.level = s.level; if (s.mode === 'serbest') this.mode = 'serbest'; if (typeof s.last === 'string') this.last = s.last; } catch { /* depo kapalı */ }
    root.classList.add('zemberek-ui'); this.hudc = new Hud(() => { this.sfx.play('ui-open'); this.cb.onPause(); });
    root.append(this.hudc.el, this.zones.el, this.cam, this.stage, this.ban, this.hin, this.overHost); this.applyMotion();
    addEventListener('keydown', this.onKey, true);
  }
  get screen(): Screen { return this.stack[this.stack.length - 1] ?? this.base; }
  dispose() { removeEventListener('keydown', this.onKey, true); this.live?.dispose?.(); this.overs.forEach(o => o.dispose?.()); this.root.replaceChildren(); }

  // ---- yapı taşları ----
  private btn(text: string, fn: () => void, cls = 'dugme', snd: 'ui-click' | 'ui-back' | 'ui-open' = 'ui-click'): HTMLButtonElement { return h('button', cls, { type: 'button', onclick: () => { this.sfx.play(snd); fn(); }, onpointerenter: (e: PointerEvent) => { if (e.pointerType === 'mouse') this.sfx.play('ui-hover'); } }, text); }
  /** Yelpaze katlı karton: her kat bir düğme, sağında gerçek delikler */
  private folds(items: [string, () => void][], label: string): HTMLElement {
    const M: PieceId[] = ['nese', 'mozart', 'yedi', 'dvorak']; const ul = h('ul', 'katlar', { 'aria-label': label });
    items.forEach(([t, fn], i) => ul.append(h('li', '', null, h('button', 'kat', { type: 'button', '--ezgi': slots(MOTIF[M[i % 4]], 120, 34, 4.2), '--i': i, onclick: () => { this.sfx.play('ui-click', { rate: 1 + i * .1 }); fn(); }, onpointerenter: (e: PointerEvent) => { if (e.pointerType === 'mouse') this.sfx.play('ui-hover', { rate: .85 + i * .12 }); } }, h('span', '', null, t))))); return ul;
  }
  private show(name: Screen, live: Live | null) {
    this.live?.dispose?.(); this.live = live; this.base = name; this.bootUI = name === 'boot' ? this.bootUI : undefined; this.loadUI = name === 'loading' ? this.loadUI : undefined; this.busy = 0;
    this.stage.replaceChildren(...(live ? [live.el] : [])); if (name !== 'play') { this.hudc.el.hidden = true; this.zones.clear(); this.hint(null); this.banner(''); } for (const o of [...this.stack]) this.closeOver(o, false);
    this.root.dataset.ekran = name; this.sync(); live?.mounted?.();
  }
  private openOver(o: Over, l: Live) { this.overs.set(o, Object.assign(l, { back: document.activeElement })); this.stack.push(o); this.overHost.append(l.el); this.sync(); l.mounted?.(); }
  private closeOver(o: Over, refocus = true) { const l = this.overs.get(o); if (!l) return; l.dispose?.(); l.el.remove(); this.overs.delete(o); this.stack = this.stack.filter(x => x !== o); this.sync(); if (refocus && l.back instanceof HTMLElement && l.back.isConnected) l.back.focus({ preventScroll: true }); }
  private sync() { const top = this.stack[this.stack.length - 1]; this.stage.inert = !!top; this.hudc.el.inert = !!top; this.overs.forEach((l, k) => { l.el.inert = k !== top; }); this.root.classList.toggle('ustte', !!top); }
  private applyMotion() { this.root.classList.toggle('az-hareket', this.settings.reducedMotion); this.hudc.calm = this.settings.reducedMotion; }
  private changed = () => { this.applyMotion(); saveSettings(this.settings); this.cb.onSettings(this.settings); };
  private once(fn: () => void) { if (this.busy) return; this.busy = 1; fn(); setTimeout(() => { this.busy = 0; }, 500); }
  private sheet(title: string, body: HTMLElement, close: () => void, cls = ''): HTMLElement { const x = this.btn('Kapat', close, 'dugme', 'ui-back'); return h('div', 'perde', { onclick: (e: MouseEvent) => { if (e.target === e.currentTarget) close(); } }, h('section', `levha ${cls}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', '', null, h('h1', '', { tabindex: '-1' }, title), x), h('div', 'levha-ic', null, body))); }

  // ---- ekranlar ----
  boot(p: number, label: string) {
    if (!this.bootUI || this.base !== 'boot') { const tape = new Tape('Yükleniyor', 'nese'), l = h('p', 'acilis-etiket', { role: 'status' }), go = this.btn('Sahneye çık', () => this.once(() => { this.cb.onEnter(); if (this.base === 'boot') this.title(); }), 'dugme ana buyuk'); go.hidden = true; const mark = this.wordmark(); const ui = { tape, label: l, go };
      this.show('boot', { el: h('div', 'acilis', null, mark.el, h('div', 'acilis-alt', null, tape.el, l, go)), update: mark.update }); this.bootUI = ui; }
    const b = this.bootUI!; b.tape.set(p); if (b.label.textContent !== label) b.label.textContent = label; if (p >= 1 && b.go.hidden) { b.go.hidden = false; b.go.focus({ preventScroll: true }); }
  }
  /** Ad: harflerin altındaki çizgi sağda gerçek bir zembereğe sarılır */
  private wordmark() {
    const s = svg('-60 -60 120 120', `<path class="sarmal" d="${springPath(.8, 9, 46)}"/><g class="anahtar">${KEY}</g>`, 'ad-yay'); const coil = s.querySelector('.sarmal')!, key = s.querySelector<SVGGElement>('.anahtar')!; let last = -1, t = 0;
    const el = h('div', 'ad', null, h('h1', '', null, 'ZEMBEREK'), h('div', 'ad-alt', { 'aria-hidden': 'true' }, h('i', ''), s));
    return { el, update: (dt: number) => { if (this.settings.reducedMotion) return; t += dt; const f = (t % 9) / 9, w = f < .22 ? .35 + .5 * Math.floor(f / .22 * 4 + Math.min(1, (f / .22 * 4 % 1) * 2.4)) / 4 : .85 - .5 * ((f - .22) / .78), k = Math.round(w * 160); if (k !== last) { last = k; coil.setAttribute('d', springPath(k / 160, 9, 46)); key.style.transform = `rotate(${(k / 160 * 900).toFixed(0)}deg)`; } } };
  }
  /** İsteğe bağlı: onQuit programı açmazsa kullanılacak eser listesi. */
  setCards(c: PieceCard[]) { this.cards = c; }
  /** Bölüm başlangıçları (0..1) biliniyorsa ilerleme şeridine baştan işlenir. */
  setMarks(m: { p: number; name: string }[]) { this.hudc.setMarks(m); }
/** Programı oyun açar (yıldızlar güncel gelsin): sözleşmede ayrı çağrı yok, bu yüzden başlıktan çıkıp onQuit deriz. */
  private toProgram() { this.base = 'none'; this.cb.onQuit(); if (this.base === 'none') { if (this.cards.length) this.program(this.cards, this.last); else this.base = 'title'; } }
  title() {
    const w = this.wordmark(); const menu = this.folds([['Konsere başla', () => this.once(() => this.toProgram())], ['Şeflik dersi', () => this.once(() => this.cb.onLearn())], ['Ayarlar', () => this.settingsOpen(true)], ['Künye', () => this.credits(true)]], 'Ana menü');
    this.show('title', { el: h('div', 'baslik', null, h('div', 'baslik-ad', null, w.el, h('p', 'alt-satir', null, 'Kurmalı orkestrayı yönet')), h('nav', '', null, menu)), update: w.update, mounted: () => menu.querySelector('button')?.focus({ preventScroll: true }) });
  }
  program(cards: PieceCard[], selected?: PieceId) {
    this.cards = cards; const save = () => { try { localStorage.setItem('zemberek.program', JSON.stringify({ level: this.level, mode: this.mode, last: this.last })); } catch { /* depo kapalı */ } };
    const p = new Program({ cards, selected: selected ?? this.last, level: this.level, mode: this.mode, sfx: this.sfx, calm: () => this.settings.reducedMotion, onPick: c => { this.last = c.id; save(); this.cb.onPreview(c.id); }, onLevel: d => { this.level = d; save(); }, onMode: m => { this.mode = m; save(); }, onStart: () => this.once(() => { this.sfx.play('ui-open'); this.cb.onStart(p.card.id, this.level, this.mode); }) });
    const bar = h('header', 'program-ust', null, this.btn('Geri', () => this.leaveProgram(), 'dugme sade', 'ui-back'), h('h1', '', null, 'Bu gecenin programı'), this.btn('Ayarlar', () => this.settingsOpen(true), 'dugme sade', 'ui-open'));
    this.show('program', { el: h('div', 'program', null, bar, p.el), dispose: () => p.dispose(), mounted: () => p.mounted() }); this.prog = p;
  }
  private prog?: Program;
  private leaveProgram() { this.cb.onQuit(); if (this.base === 'program') { this.cb.onPreview(null); this.title(); } }
  loading(card: PieceCard, p: number) {
    if (this.base !== 'loading' || this.loadUI?.id !== card.id) { const tape = new Tape('Eser hazırlanıyor', card.id), [z, y] = INK[card.id] ?? INK.mozart; const tip = TIPS[Math.floor(this.time * 7) % TIPS.length]; const ui = { id: card.id, tape };
      this.show('loading', { el: h('div', 'yukleme', { role: 'status' }, h('div', 'afis', { '--zemin': z, '--yazi': y }, ...posterCard(card, false)), h('div', 'yukleme-yan', null, h('h1', '', null, 'Orkestra yerini alıyor'), tape.el, this.settings.hints && h('p', '', null, tip))) }); this.loadUI = ui; }
    this.loadUI!.tape.set(p);
  }
  hud(on: boolean) {
    if (on) { if (this.base !== 'play') { this.show('play', null); this.hudc.reset(); } this.hudc.el.hidden = false; if (document.activeElement instanceof HTMLElement && this.root.contains(document.activeElement) && !this.stack.length) document.activeElement.blur(); }
    else { this.hudc.el.hidden = true; this.zones.clear(); if (this.base === 'play') this.show('none', null); }
  }
  hudUpdate(s: HudState) { this.hudc.set(s); }
  banner(text: string, sub?: string, seconds = 2.2) {
    if (!text) { this.banT = 0; this.ban.replaceChildren(); return; } this.banT = seconds; const b = h('div', '', null, h('strong', '', null, text), sub && h('span', '', null, sub)); this.ban.replaceChildren(b); this.ban.classList.toggle('kucuk', !sub && this.base === 'play');
    if (!this.settings.reducedMotion) b.animate([{ opacity: 0, transform: 'scaleX(.72)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.25,1)' });
  }
  hint(text: string | null, keys?: string[]) { const k = text === null ? '' : text + '\u0001' + (keys ?? []).join('\u0001'); if (k === this.hinKey) return; this.hinKey = k; this.hin.hidden = !text; this.hin.replaceChildren(); if (text) this.hin.append(...(keys?.length ? [h('span', 'tuslar', null, ...keys.map(x => h('kbd', '', null, x)))] : []), h('p', '', null, text)); }
  zoneHint(z: ZoneId, text: string) { this.zones.show(z, text); }
  pause(on: boolean) {
    if (!on) { this.closeOver('pause', false); return; } if (this.stack.includes('pause')) return;
    const m = this.folds([['Devam et', () => this.resume()], ['Baştan başla', () => { this.pause(false); this.cb.onRestart(); }], ['Ayarlar', () => this.settingsOpen(true)], ['Programa dön', () => { this.pause(false); this.cb.onQuit(); }]], 'Ara menüsü');
    this.openOver('pause', { el: h('div', 'perde ara', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ara' }, h('div', 'ara-ic', null, h('h1', '', null, 'Ara'), m)), mounted: () => m.querySelector('button')?.focus({ preventScroll: true }) });
  }
  private resume() { this.pause(false); this.cb.onResume(); }
  results(r: Result) {
    const next = this.btn('Sıradaki', () => this.once(() => this.cb.onNext()), 'dugme'), again = this.btn('Yeniden', () => this.once(() => this.cb.onRestart()), 'dugme'), prog = this.btn('Program', () => this.once(() => this.cb.onQuit()), 'dugme', 'ui-back'); const good = !r.broken && r.stars >= 3; (good ? next : again).classList.add('ana');
    const R = new Results(r, this.sfx, this.settings.reducedMotion, good ? [next, again, prog] : [again, next, prog]); this.show('results', { el: h('div', 'perde sonuc', { onclick: () => R.skip() }, R.el), update: dt => R.update(dt), mounted: () => R.mounted() }); this.sfx.play('ui-open');
  }
  settingsOpen(on: boolean) {
    if (!on) { this.closeOver('settings'); return; } if (this.stack.includes('settings')) return;
    const P = new SettingsPanel(this.settings, this.sfx, this.changed, (o, p) => this.cb.onCamera(o, p)); const el = this.sheet('Ayarlar', P.el, () => this.settingsOpen(false)); this.openOver('settings', { el, update: () => P.update(), dispose: () => P.dispose(), mounted: () => el.querySelector('h1')?.focus({ preventScroll: true }) });
  }
  credits(on: boolean) { if (!on) { this.closeOver('credits'); return; } if (this.stack.includes('credits')) return; const el = this.sheet('Künye', creditsBody(), () => this.credits(false), 'dar'); this.openOver('credits', { el, mounted: () => el.querySelector('h1')?.focus({ preventScroll: true }) }); }
  cameraView(v: HTMLVideoElement | null) { this.cam.replaceChildren(); this.cam.hidden = !v; if (v) { v.muted = true; v.playsInline = true; this.cam.append(v); v.play?.().catch(() => { /* akış hazır olunca oynar */ }); } }
  update(dt: number) {
    this.time += dt; this.hudc.update(dt); this.zones.update(dt); this.live?.update?.(dt); for (const o of this.overs.values()) o.update?.(dt);
    if (this.banT > 0 && (this.banT -= dt) <= 0) { const b = this.ban.firstElementChild; if (b && !this.settings.reducedMotion) b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(() => b.remove(), () => { /* iptal */ }); else b?.remove(); }
  }
  // ---- klavye ---- (yakalama evresi: arayüzün tükettiği tuş oyuna gitmez)
  private onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const s = this.screen; const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); }; const k = e.key;
    if (k === 'Escape') { if (s === 'settings') { eat(); this.sfx.play('ui-back'); this.settingsOpen(false); } else if (s === 'credits') { eat(); this.sfx.play('ui-back'); this.credits(false); } else if (s === 'pause') { eat(); this.resume(); } else if (s === 'program') { eat(); this.sfx.play('ui-back'); this.leaveProgram(); } return; }
    const a = document.activeElement; const field = a instanceof HTMLInputElement;
    if (s === 'program' && this.prog && !field) { if (k === 'ArrowRight' || k === 'ArrowLeft') { eat(); this.prog.step(k === 'ArrowRight' ? 1 : -1); } else if (k === 'Home' || k === 'End') { eat(); this.prog.to(k === 'Home' ? 0 : 99); } else if (k === 'Enter' && !e.repeat && (this.prog.focused() || a === document.body)) { eat(); this.once(() => { this.sfx.play('ui-open'); this.cb.onStart(this.prog!.card.id, this.level, this.mode); }); } return; }
    if ((s === 'title' || s === 'pause' || s === 'results') && /^Arrow/.test(k)) { const box = s === 'pause' ? this.overHost : this.stage, L = [...box.querySelectorAll<HTMLButtonElement>(s === 'results' ? '.dugmeler button' : '.kat')], i = L.indexOf(a as HTMLButtonElement), d = k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1; if (s === 'results' && (k === 'ArrowUp' || k === 'ArrowDown')) return; if (L.length) { eat(); L[i < 0 ? 0 : (i + d + L.length) % L.length].focus(); this.sfx.play('ui-hover', { rate: .85 + Math.max(0, i + d) * .1 }); } }
  };
}
export type { PieceCard, Result, Settings } from '../core/ui';
