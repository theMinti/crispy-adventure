// Dokunmatik kumanda. Sol başparmak: yüzen yürüme çubuğu (dışına it = koş). Sağ başparmak: saldırı çubuğu
// (dokun = en yakına vur, sürükle = nişan, kenara it = ateş). Boş yere dokun = etkileş, iki parmak = yakınlaş/çevir.
import type { Input, Interact, Zombie } from '../core/types'; import { angDiff, clamp } from '../core/math'; import { isGun } from '../data/items'; import { h, cls, show, sty, svg, txt } from '../ui/hud/dom'; import { coarse, setTouch, touch } from '../core/touch'; import './touch.css';
export interface TouchHost {
  readonly player: { x: number; z: number; yaw: number; aiming: boolean; crouch: boolean; right?: import('../core/types').ItemInst; left?: import('../core/types').ItemInst; dead: boolean }; readonly zombies: Zombie[]; readonly yaw: number; readonly lang: 0 | 1; readonly active: boolean /*dünya girdisi açık*/; readonly placing: boolean; readonly crouch: boolean; readonly vibrate: boolean; readonly lefty: boolean;
  screen(x: number, y: number, z: number): [number, number]; interacts(): Interact[]; interact(i: Interact): void; menu(l: Interact[], x: number, y: number): void; zoom(k: number): void; rotate(d: number): void;
  act(a: 'shove' | 'reload' | 'crouch' | 'light' | 'bag' | 'pause' | 'place' | 'turn' | 'cancel' | 'uncrouch'): void; ghostAt(x: number, y: number): void;
}
/** Safari parmaklara eksi numara da verir; -1 bizde 'parmak yok' demek. Hepsini artıya taşı. */ const pos = (id: number): number => id >= 0 ? id + 1 : 4e9 - id;
const R = 54, FR = 60, RIM = .74, I = {
  shove: '<path d="M4 12h9M10 8l4 4-4 4"/><path d="M18 5v14M21 7v10"/>', reload: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/><path d="M11 9h2v6h-2z"/>', crouch: '<circle cx="13" cy="6" r="2.200"/><path d="M12 9l-4 4 5 2-2 5M8 13l-4 1M13 15l5 1v4"/>', light: '<path d="M4 9h8l4-3v12l-4-3H4zM19 9l2-1M19 12h2.500M19 15l2 1"/>',
  bag: '<path d="M6 9h12v11H6zM9 9V6a3 3 0 0 1 6 0v3M9 14h6"/>', pause: '<path d="M5 7h14M5 12h14M5 17h14"/>', atk: '<circle cx="12" cy="12" r="6.500"/><path d="M12 2.500v5M12 16.500v5M2.500 12h5M16.500 12h5"/>', place: '<path d="M5 13l5 5L20 6"/>', turn: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>', cancel: '<path d="M6 6l12 12M18 6L6 18"/>',
};
type Btn = { el: HTMLElement; cap: HTMLElement; t: [string, string] };
interface Ptr { pointerId: number; clientX: number; clientY: number; pointerType: string; button: number }
interface World { x: number; y: number; x0: number; y0: number; t: number; m: number }
export class Touch {
  readonly el: HTMLElement; firing = false; aiming = false;
  private stick = h('div', { class: 'tc-stick', hidden: true }, h('i')); private rest = h('div', { class: 'tc-rest' }, h('i', null, svg('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>')), h('small')); private fire = h('div', { class: 'tc-fire', role: 'button' }, h('u'), h('i', null, svg(I.atk))); private B: Record<string, Btn> = {}; private bar: HTMLElement; private pad: HTMLElement; private corner: HTMLElement;
  private mv = { id: -1, x0: 0, y0: 0, x: 0, y: 0, t: 0 }; private at = { id: -1, x0: 0, y0: 0, dx: 0, dy: 0, t: 0, drag: false }; private W = new Map<number, World>(); private pinch = 0; private twist = 0; private turned = false; private tap = 0 /*tek vuruş için kalan nişan süresi*/; private rep = 0; private dir = 0; private dist = 3; private lang = -1; private target: Zombie | null = null;
  constructor(cv: HTMLCanvasElement, ui: HTMLElement, private g: TouchHost) {
    const b = (k: keyof typeof I, tr: string, en: string, c = '') => { const cap = h('small'), el = h('button', { type: 'button', class: 'tc-b ' + c, 'data-k': k }, svg(I[k]), cap); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (k !== 'pause' && k !== 'bag') this.press(k); }); el.addEventListener('click', e => { if (k === 'pause' || k === 'bag' || e.detail === 0) this.press(k); }); this.B[k] = { el, cap, t: [tr, en] }; return el; };
    this.pad = h('div', { class: 'tc-pad' }, b('shove', 'İt', 'Shove', 'p1'), b('reload', 'Doldur', 'Reload', 'p2'), b('crouch', 'Çömel', 'Crouch', 'p3'), b('light', 'Fener', 'Light', 'p4'), this.fire); this.corner = h('div', { class: 'tc-corner' }, b('bag', 'Çanta', 'Bag'), b('pause', 'Menü', 'Menu')); this.bar = h('div', { class: 'tc-build', hidden: true }, b('cancel', 'Vazgeç', 'Cancel'), b('turn', 'Döndür', 'Rotate'), b('place', 'Yerleştir', 'Place', 'main'));
    this.el = h('div', { class: 'si tc', hidden: true }, this.rest, this.stick, this.pad, this.corner, this.bar); ui.append(this.el);
    // dokunuştan türeyen fare olayları tuvale düşmesin
    for (const t of ['touchstart', 'touchmove', 'touchend'] as const) cv.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); this.el.addEventListener('contextmenu', e => e.preventDefault());
    // İki yol: tarayıcı dokunma olayı veriyorsa yalnız o kullanılır (iPhone'da imleç olayları sistem hareketleriyle yarıda kesilebiliyor), yoksa imleç olayları.
    const norm = (e: PointerEvent): Ptr => ({ pointerId: pos(e.pointerId), clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType, button: e.button });
    const ptr = (f: (e: Ptr) => void) => (e: PointerEvent): void => { if (!this.raw || e.pointerType !== 'touch') f(norm(e)); };
    cv.addEventListener('pointerdown', ptr(e => this.down(e))); addEventListener('pointermove', ptr(e => this.move(e)), { passive: true }); addEventListener('pointerup', ptr(e => this.up(e, true))); addEventListener('pointercancel', ptr(e => this.up(e, false)));
    const each = (e: TouchEvent, f: (p: Ptr) => void): void => { for (const t of Array.from(e.changedTouches)) f({ pointerId: pos(t.identifier), clientX: t.clientX, clientY: t.clientY, pointerType: 'touch', button: 0 }); };
    const start = (f: (p: Ptr) => void) => (e: TouchEvent): void => { if (e.cancelable) e.preventDefault(); if (!this.raw) { this.raw = true; this.reset(); } this.sweep(e); setTouch(true); each(e, f); };
    cv.addEventListener('touchstart', start(p => this.down(p)), { passive: false }); this.fire.addEventListener('touchstart', start(p => this.grab(p)), { passive: false });
    const mv = (e: TouchEvent): void => { if (this.raw) { if (e.cancelable && (this.mv.id >= 0 || this.at.id >= 0 || this.W.size)) e.preventDefault(); each(e, p => this.move(p)); } }; addEventListener('touchmove', mv, { passive: false }); addEventListener('touchend', e => { if (this.raw) { each(e, p => this.up(p, true)); this.sweep(e); } }); addEventListener('touchcancel', e => { if (this.raw) { each(e, p => this.up(p, false)); this.sweep(e); } }); addEventListener('blur', () => this.reset());
    this.fire.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.raw || e.pointerType !== 'touch') this.grab(norm(e)); });
  }
  /** Ekranda artık olmayan parmakların kaydını sil: kaçan bir 'kalktı' olayı çubuğu kilitlemesin */
  private sweep(e: TouchEvent): void { const L = new Set(Array.from(e.touches, t => pos(t.identifier))); if (this.mv.id >= 0 && !L.has(this.mv.id)) { this.mv.id = -1; show(this.stick, false); } if (this.at.id >= 0 && !L.has(this.at.id)) this.letGo(); for (const k of [...this.W.keys()]) if (!L.has(k)) this.W.delete(k); }
  private letGo(): void { this.at.id = -1; cls(this.fire, 'on', false); cls(this.fire, 'rim', false); sty(this.fire, '--x', '0px'); sty(this.fire, '--y', '0px'); }
  private grab(e: Ptr): void { this.hits++; if (this.at.id >= 0 || !this.g.active) return; this.at = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, t: performance.now(), drag: false }; this.rep = isGun(this.g.player.right) ? .22 : 0; this.target = null;
  }
  /** Tanı satırı: hangi yol, kaç dokunuş geldi, çubuk ne diyor */ private raw = false; private hits = 0; get info(): string { const m = this.mv; return `${this.raw ? 'T' : 'P'}${this.hits} ${m.id >= 0 ? Math.round(m.x) + ',' + Math.round(m.y) : '-'}${this.at.id >= 0 ? ' V' : ''}`; }
  reset(): void { this.mv.id = this.at.id = -1; this.W.clear(); this.tap = 0; this.firing = this.aiming = false; show(this.stick, false); cls(this.fire, 'on', false); cls(this.fire, 'rim', false); sty(this.fire, '--x', '0px'); sty(this.fire, '--y', '0px'); }
  private press(k: string): void { if (!this.g.active) return; this.buzz(8); this.g.act(k as Parameters<TouchHost['act']>[0]); }
  private buzz(ms: number): void { if (this.g.vibrate) try { navigator.vibrate?.(ms); } catch { /* yok */ } }
  private down(e: Ptr): void { this.hits++;
    if (!touch.on || (e.pointerType === 'mouse' && (e.button !== 0 || !coarse())) || !this.g.active) return; const ex = this.g.lefty ? innerWidth - e.clientX : e.clientX, left = ex < innerWidth * .45 && e.clientY > innerHeight * .3; (document.activeElement as HTMLElement | null)?.blur?.();
    if (left && this.mv.id < 0 && !this.W.size) { this.mv = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0, t: performance.now() }; sty(this.stick, 'left', e.clientX + 'px'); sty(this.stick, 'top', e.clientY + 'px'); return; }
    // çubuk yeni ve oynamamışsa ikinci parmakla birlikte yakınlaştırma hareketidir
    const m = this.mv; if (m.id >= 0 && performance.now() - m.t < 220 && Math.hypot(m.x, m.y) < 10) { this.W.set(m.id, { x: m.x0 + m.x, y: m.y0 + m.y, x0: m.x0, y0: m.y0, t: m.t, m: 99 }); m.id = -1; show(this.stick, false); }
    this.W.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), m: 0 }); if (this.W.size === 2) { const [a, b] = [...this.W.values()]; a.m = b.m = 99; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); this.twist = Math.atan2(b.y - a.y, b.x - a.x); this.turned = false; } if (this.g.placing && this.W.size === 1) this.g.ghostAt(e.clientX, e.clientY - 46);
  }
  private move(e: Ptr): void {
    if (e.pointerId === this.mv.id) { const m = this.mv; m.x = e.clientX - m.x0; m.y = e.clientY - m.y0; const l = Math.hypot(m.x, m.y); if (l > 6) show(this.stick, true); if (l > R * 1.7) { const k = (l - R * 1.7) / l; m.x0 += m.x * k; m.y0 += m.y * k; m.x -= m.x * k; m.y -= m.y * k; sty(this.stick, 'left', m.x0 + 'px'); sty(this.stick, 'top', m.y0 + 'px'); } return; }
    if (e.pointerId === this.at.id) { const a = this.at; a.dx = e.clientX - a.x0; a.dy = e.clientY - a.y0; if (Math.hypot(a.dx, a.dy) > 13) a.drag = true; return; }
    const w = this.W.get(e.pointerId); if (!w) return; w.m += Math.abs(e.clientX - w.x) + Math.abs(e.clientY - w.y); w.x = e.clientX; w.y = e.clientY;
    // boş yerden sürükleme de yürütür: parmağın sol altta başlaması gerekmez
    if (this.W.size === 1 && w.m < 90 && this.mv.id < 0 && !this.g.placing && Math.hypot(w.x - w.x0, w.y - w.y0) > 16) { this.W.delete(e.pointerId); this.mv = { id: e.pointerId, x0: w.x0, y0: w.y0, x: w.x - w.x0, y: w.y - w.y0, t: w.t }; sty(this.stick, 'left', w.x0 + 'px'); sty(this.stick, 'top', w.y0 + 'px'); show(this.stick, true); return; }
    if (this.W.size === 2) { const [a, b] = [...this.W.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, t = Math.atan2(b.y - a.y, b.x - a.x); this.g.zoom(this.pinch / d); this.pinch = d; const s = angDiff(this.twist, t); if (!this.turned && Math.abs(s) > .5) { this.turned = true; this.g.rotate(s > 0 ? 1 : -1); } } else if (this.g.placing) this.g.ghostAt(w.x, w.y - 46);
  }
  private up(e: Ptr, ok: boolean): void {
    if (e.pointerId === this.mv.id) { const m = this.mv; m.id = -1; show(this.stick, false); if (ok && performance.now() - m.t < 260 && Math.hypot(m.x, m.y) < 9) this.touchAt(e.clientX, e.clientY); return; }
    if (e.pointerId === this.at.id) { const a = this.at; a.id = -1; if (ok && !a.drag && performance.now() - a.t < 300) { this.tap = isGun(this.g.player.right) ? .42 : .12; this.rep = isGun(this.g.player.right) ? .26 : 0; } cls(this.fire, 'on', false); cls(this.fire, 'rim', false); sty(this.fire, '--x', '0px'); sty(this.fire, '--y', '0px'); return; }
    const w = this.W.get(e.pointerId); if (!w) return; this.W.delete(e.pointerId); if (ok && !this.W.size && w.m < 14 && performance.now() - w.t < 400 && !this.g.placing) this.touchAt(e.clientX, e.clientY);
  }
  /** Dünyaya dokunuş: parmağa en yakın etkileşim; seçeneği çoksa menü */
  private touchAt(x: number, y: number): void {
    if (!this.g.active || this.g.placing) return; let best: Interact | null = null, bd = 64; for (const i of this.g.interacts()) { const s = this.g.screen(i.x, i.y ?? 1, i.z), d = Math.hypot(s[0] - x, s[1] - y); if (d < bd) { bd = d; best = i; } }
    if (!best) return; this.buzz(8); if (best.more?.length) this.g.menu([best], x, y); else this.g.interact(best);
  }
  /** Ekran yönü → dünya açısı (kameraya göre) */
  private world(dx: number, dy: number): number { const c = Math.cos(this.g.yaw), s = Math.sin(this.g.yaw); return Math.atan2(s * dy - c * dx, c * dy + s * dx); }
  /** Nişan yardımı: yöne yakın ve görünen en uygun zombi; yön yoksa en yakın */
  private pick(range: number, a?: number): Zombie | null {
    const p = this.g.player; let best: Zombie | null = null, bs = 1e9; for (const z of this.g.zombies) { if (z.state === 'dead' || z.seen < .35) continue; const dx = z.x - p.x, dz = z.z - p.z, d = Math.hypot(dx, dz); if (d > range) continue; let s = d; if (a !== undefined) { const o = Math.abs(angDiff(a, Math.atan2(dz, dx))), lim = clamp(.42 / Math.max(1, d) + .1, .12, .5); if (o > lim) continue; s = d * .35 + o * 14; } if (z === this.target) s *= .75; if (s < bs) { bs = s; best = z; } } return best;
  }
  feed(I: Input, dt: number): void {
    const p = this.g.player, m = this.mv, gun = isGun(p.right), range = gun ? 16 : 3; I.mx = I.mz = 0; I.run = false; let mvA: number | undefined;
    if (m.id >= 0) { const l = Math.hypot(m.x, m.y); if (l > 8) { const k = clamp((l - 8) / (R - 14), .35, 1); mvA = this.world(m.x, m.y); I.mx = Math.cos(mvA) * k; I.mz = Math.sin(mvA) * k; I.run = l > R * 1.22; if (I.run) this.g.act('uncrouch'); } const q = Math.min(1, R / Math.max(l, 1)); sty(this.stick, '--x', (m.x * q).toFixed(1) + 'px'); sty(this.stick, '--y', (m.y * q).toFixed(1) + 'px'); cls(this.stick, 'run', I.run); }
    const a = this.at, held = a.id >= 0, was = this.firing; /* kısa dokunuş, kare ne kadar uzun olursa olsun en az bir kez vurur */ const tap = this.tap > 0; this.tap = Math.max(0, this.tap - dt); this.aiming = held && (gun || a.drag) || tap && gun; this.firing = false; let want: number | undefined;
    if (held && a.drag) { const l = Math.hypot(a.dx, a.dy), k = Math.min(1, l / FR), q = Math.min(1, FR / Math.max(1, l)); want = this.world(a.dx, a.dy); this.target = this.pick(range * 1.25, want); this.dist = this.target ? Math.hypot(this.target.x - p.x, this.target.z - p.z) : gun ? 3 + 7 * k : 1.4; this.firing = k > RIM; sty(this.fire, '--x', (a.dx * q).toFixed(1) + 'px'); sty(this.fire, '--y', (a.dy * q).toFixed(1) + 'px'); }
    else if (held || tap) { this.target = this.pick(range); if (this.target) this.dist = Math.hypot(this.target.x - p.x, this.target.z - p.z); else this.dist = gun ? 6 : 1.4; this.firing = held ? performance.now() - a.t > 200 || !gun : true; }
    else { this.target = null; if (mvA !== undefined) { this.dir += angDiff(this.dir, mvA) * Math.min(1, dt * 12); this.dist = 3; } }
    if (this.target) want = Math.atan2(this.target.z - p.z, this.target.x - p.x); if (want !== undefined) this.dir = want; cls(this.fire, 'on', held); cls(this.fire, 'rim', this.firing); if (this.firing && !was && held && a.drag) { this.buzz(10); this.rep = Math.min(this.rep, .04); }
    I.aimX = p.x + Math.cos(this.dir) * this.dist; I.aimZ = p.z + Math.sin(this.dir) * this.dist; I.aim = this.aiming; I.fire = this.firing; if (this.firing) { if ((this.rep -= dt) <= 0) { I.firePress = true; this.rep = gun ? .24 : .2; } } else if (!held && !this.tap) this.rep = 0;
  }
  /** Klavye dokunmatik kipte de yürütür: beden yürüdüğü yöne baksın */
  steer(I: Input, a: number, dt: number): void { if (this.at.id >= 0 || this.tap > 0) return; const p = this.g.player; this.dir += angDiff(this.dir, a) * Math.min(1, dt * 12); I.aimX = p.x + Math.cos(this.dir) * 3; I.aimZ = p.z + Math.sin(this.dir) * 3; }
  /** Oyuncu yönünü bilgiyle eşitle (yükleme, uyanma) */
  face(yaw: number): void { this.dir = yaw; this.reset(); }
  update(): void {
    const on = touch.on && this.g.active, p = this.g.player; if (this.el.hidden === on) { this.el.hidden = !on; if (!on) this.reset(); } document.documentElement.classList.toggle('aiming', on && this.aiming); document.documentElement.classList.toggle('lefty', this.g.lefty); if (!on) return; const L = this.g.lang; if (L !== this.lang) { this.lang = L; for (const k in this.B) { txt(this.B[k].cap, this.B[k].t[L]); this.B[k].el.setAttribute('aria-label', this.B[k].t[L]); } this.fire.setAttribute('aria-label', L ? 'Attack and aim' : 'Saldır ve nişan al'); }
    const pl = this.g.placing; show(this.bar, pl); show(this.pad, !pl); show(this.rest, !pl && this.mv.id < 0); txt(this.rest.lastElementChild as HTMLElement, L ? 'Walk' : 'Yürü'); show(this.B.reload.el, isGun(p.right)); cls(this.B.crouch.el, 'on', this.g.crouch); const lit = [p.left, p.right].find(i => i && i.id.includes('flash')) ?? null; void lit;
  }
}
