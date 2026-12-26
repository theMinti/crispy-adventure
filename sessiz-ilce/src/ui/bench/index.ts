// Silah tezgâhı ekranı. Bench: open(uid) / close() / update(dt). Oyunla yalnız GameApi üstünden konuşur; durumu her komuttan sonra yeniden okur.
import { onPinch, touch } from '../../core/touch';
import '../theme.css';
import './bench.css';
import type { GameApi, GunState, ItemInst, T2 } from '../../core/types';
import { PARTS, PLATFORMS, fits, gunName, gunStat, issues, meleeStat, stdGun, type Slot } from '../../data/weapons';
import { ITEMS, hasTag, itemName } from '../../data/items';
import { countBuilds, randomBuild, suggest, type Goal, type Move, type Plan } from './builds';
import { icon } from './icons';
import { Labels, type LabelInfo } from './labels';
import { MODE_N, TYPE_N, calName, carried, cloneGun, fitsKey, gunsOf, isMelee, keyName, lacks, num, orderedSlots, partsOf, reqMissing, rows, skillLvl, swapped, whyNot, type Gun, type Owned } from './logic';
import { noiseSketch, swingSketch } from './sketch';
import { Stage } from './stage';

/** Listedeki aday parça. uid yoksa yalnız katalogda var. */
interface Cand { rid: string; id: string; uid?: number; cond: number; n: number; key: string | null; lack: T2[]; why?: T2; own: boolean; it?: ItemInst }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const GOAL_N: Record<Goal, T2> = { quiet: ['En sessiz', 'Quietest'], accurate: ['En isabetli', 'Most accurate'], light: ['En hafif', 'Lightest'] }, GOAL_M: Record<Goal, T2> = { quiet: ['En seri', 'Fastest'], accurate: ['En yıkıcı', 'Hardest hitting'], light: ['En hafif', 'Lightest'] };

export class Bench {
  isOpen = false; onClose?: () => void;
  private el: HTMLElement | null = null; private stage: Stage | null = null; private labels: Labels | null = null; private q = <T extends HTMLElement = HTMLElement>(s: string) => this.el!.querySelector(s) as T;
  private own: Owned[] = []; private guns: Gun[] = []; private uid = 0; private key: string | null = null; private rid: string | null = null; private hover: string | null = null; private pull = false /*Sök düğmesi üstünde*/; private cat = false; private draft: GunState = stdGun('ar15'); private plan: Plan | null = null;
  private cands: Cand[] = []; private sig = ''; private poll = 0; private queue: { gun: number; moves: Move[]; wait: number; sig: string } | null = null; private toastT = 0; private shown = ''; private drag: { c: Cand; x: number; y: number; on: boolean; el: HTMLElement | null } | null = null; private ghostSig = '';
  private onKey = (e: KeyboardEvent) => this.key_(e); private onSize = () => this.layout();
  constructor(private root: HTMLElement, private api: GameApi) { }
  private t(p: T2): string { return p[this.api.lang] ?? p[0]; }
  /** Yüzde: Türkçede işaret önde. */ private pct(v: number, dp = 0): string { const n = num(v, dp, this.L); return this.L ? n + '%' : '%' + n; }
  private get L(): 0 | 1 { return this.api.lang; }

  // ---------- yaşam döngüsü ----------
  open(uid?: number): void {
    if (this.isOpen) { if (uid !== undefined) { this.pick(uid); } return; } this.isOpen = true; this.cat = false; this.plan = null; this.queue = null; this.rid = this.hover = null; this.key = null; this.sig = this.shown = this.ghostSig = ''; this.read();
    this.uid = this.guns.find(g => g.uid === uid)?.uid ?? this.guns[0]?.uid ?? 0; if (!this.guns.length) this.cat = true;
    const el = this.el = document.createElement('div'); el.className = 'si bn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', this.t(['Silah tezgâhı', 'Weapon bench'])); el.tabIndex = -1;
    el.innerHTML = `<div class="bn-stage"></div><div class="bn-vig"></div><div class="bn-over"></div><header class="bn-top"></header><section class="bn-left paper"><div class="bn-guns" role="listbox"></div><div class="bn-slot"></div><div class="bn-parts" role="listbox"></div></section><section class="bn-right paper"></section><div class="bn-plan paper" hidden></div><div class="bn-toast tape" role="status" aria-live="polite" hidden></div><footer class="bn-bar"></footer>`;
    this.root.append(el); this.labels = new Labels(this.q('.bn-over'));
    try { this.stage = new Stage(this.api.settings.quality); this.q('.bn-stage').append(this.stage.canvas); } catch (e) { console.warn('bench: WebGL yok', e); this.stage = null; }
    this.bind(el); addEventListener('keydown', this.onKey, true); addEventListener('resize', this.onSize); this.draw(); this.layout(); el.focus();
  }
  close(): void {
    if (!this.isOpen) return; this.isOpen = false; removeEventListener('keydown', this.onKey, true); removeEventListener('resize', this.onSize); this.drag?.el?.remove(); this.drag = null; this.queue = null; this.stage?.dispose(); this.stage = null; this.labels = null; this.el?.remove(); this.el = null; this.onClose?.();
  }
  update(dt: number): void {
    if (!this.isOpen || !this.el) return; if ((this.poll -= dt) <= 0) { this.poll = .12; this.sync(); this.pump(); } if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.q('.bn-toast').hidden = true;
    if (this.stage) { this.stage.update(Math.min(dt, .1)); const an = this.stage.anchors(), b = this.box, ys = an.map(a => a.y), far = b.y1 - b.y0 > 640 ? 210 : 1e4; this.labels!.place(an, { ...b, y0: Math.max(b.y0, Math.min(...ys) - far), y1: Math.min(b.y1, Math.max(...ys) + far) }, dt); }
  }
  private box = { x0: 0, x1: 1, y0: 0, y1: 1 };
  private layout(): void {
    if (!this.el) return; const r = this.el.getBoundingClientRect(), a = this.q('.bn-left').getBoundingClientRect(), b = this.q('.bn-right').getBoundingClientRect(), t = this.q('.bn-top').getBoundingClientRect(), f = this.q('.bn-bar').getBoundingClientRect();
    const low = a.top - r.top > r.height * .4, s = this.q('.bn-stage').getBoundingClientRect(); /* dikey telefon: paneller altta, silah üstte */
    this.box = { x0: low ? 10 : a.right - r.left + 12, x1: low ? r.width - 10 : b.left - r.left - 12, y0: t.bottom - r.top + 10, y1: f.top - r.top - 10 }; this.stage?.setSize(s.width, s.height, (this.box.x1 - this.box.x0) / r.width);
  }

  // ---------- durum ----------
  private read(): void { this.own = carried(this.api); this.guns = gunsOf(this.own); }
  private makeSig(): string { const p = this.api.sim.player; return this.L + '|' + skillLvl(this.api) + '|' + this.own.map(o => { const i = o.it, d = ITEMS[i.id]; return i.gun ? `${i.uid}g${i.name ?? ''}${i.gun.rounds},${i.gun.dirt.toFixed(2)},${i.cond.toFixed(2)},${Object.keys(i.gun.parts).sort().map(k => k + i.gun!.parts[k].id + i.gun!.parts[k].cond.toFixed(2)).join()}` : PARTS[i.id] || d?.ammo || d?.mag || d?.cat === 'tool' ? `${i.uid}:${i.id}:${i.n}:${i.fill ?? ''}:${i.cond.toFixed(2)}` : ''; }).join(';') + (p.right?.uid ?? 0); }
  /** Oyun durumu değiştiyse ekranı tazele. Silah kaybolduysa bir başkasına, o da yoksa kataloğa geç. */
  private sync(): void { this.read(); const s = this.makeSig(); if (s === this.sig) return; this.draw(); }
  private get gunItem(): Gun | undefined { return this.guns.find(g => g.uid === this.uid); }
  /** Ekranda gösterilen kurulum. */
  private get gun(): GunState | null { return this.cat ? this.draft : this.gunItem?.gun ?? null; }
  private pick(uid: number): void { this.cat = false; this.uid = uid; this.key = null; this.rid = this.hover = null; this.plan = null; this.queue = null; this.draw(); }
  private setKey(k: string | null): void { this.key = k; this.rid = this.hover = null; this.plan = null; this.draw(); }
  private toast(m: T2, bad = false): void { const e = this.q('.bn-toast'); e.textContent = this.t(m); e.className = 'bn-toast tape' + (bad ? ' red' : ''); e.hidden = false; this.toastT = 3.2; }

  private candidates(g: GunState): Cand[] {
    const sk = skillLvl(this.api), out: Cand[] = [], seen = new Map<string, Cand>();
    const add = (id: string, it?: ItemInst, bag?: number) => {
      const d = PARTS[id]; if (this.key && this.key.replace('2', '') !== d.slot) return; const key = fitsKey(g, id, this.key); if (this.cat && (!key || g.parts[key]?.id === id)) return; const tag = `${id}|${it ? Math.round(it.cond * 20) : ''}|${it?.fill ?? ''}|${bag ?? ''}`, old = seen.get(tag); if (old) { old.n++; return; }
      const c: Cand = { rid: it ? 'u' + it.uid : 'p' + id, id, uid: it?.uid, cond: it?.cond ?? 1, n: it?.n ?? 1, key, lack: lacks(d, this.own, sk), why: key ? undefined : whyNot(g, d), own: !!it, it }; seen.set(tag, c); out.push(c);
    };
    if (this.cat) { const have = new Map<string, Owned>(); for (const o of partsOf(this.own)) if (!have.has(o.it.id)) have.set(o.it.id, o); for (const id in PARTS) add(id, have.get(id)?.it); } else for (const o of partsOf(this.own)) add(o.it.id, o.it, o.bag);
    return out.sort((a, b) => +!a.key - +!b.key || +!!a.lack.length - +!!b.lack.length || PARTS[a.id].tier - PARTS[b.id].tier);
  }
  private cand(rid: string | null): Cand | undefined { return rid ? this.cands.find(c => c.rid === rid) : undefined; }

  // ---------- komutlar ----------
  private attach(c: Cand | undefined): void {
    const g = this.gun; if (!c || !g) return; if (!c.key) return this.toast(c.why!, true); if (g.parts[c.key]?.id === c.id && this.cat) return;
    if (this.cat) { this.draft = swapped(g, c.key, { id: c.id, cond: 1 }).gun; this.rid = this.hover = null; this.draw(); return; }
    if (c.lack.length) return this.toast(c.lack[0], true); const it = this.gunItem!; this.send(it.uid, { key: c.key, id: c.id, uid: c.uid, cond: c.cond }); this.rid = this.hover = null; this.key = c.key; this.sync();
  }
  private send(gun: number, m: Move): boolean {
    if (!m.id) { this.api.cmd({ t: 'detach', gun, slot: m.key }); return true; } const o = this.own.find(x => x.it.uid === m.uid && x.it.id === m.id) ?? this.own.find(x => x.it.id === m.id); if (!o) return false;
    if (o.bag !== undefined) this.api.cmd({ t: 'move', uid: o.it.uid, from: { bag: o.bag }, to: 'inv' }); this.api.cmd({ t: 'attach', gun, slot: m.key, uid: o.it.uid }); return true;
  }
  private detach(): void {
    const g = this.gun, k = this.key; if (!g || !k || !g.parts[k]) return; if (this.cat) { this.draft = swapped(g, k, null).gun; this.pull = false; this.draw(); return; }
    const l = lacks(PARTS[g.parts[k].id], this.own, 99, true); if (l.length) return this.toast(l[0], true); this.pull = false; this.api.cmd({ t: 'detach', gun: this.uid, slot: k }); this.sync();
  }
  private propose(goal: Goal): void {
    const g = this.gun; if (!g || this.cat) return; const p = suggest(g, this.own, skillLvl(this.api), goal); this.rid = this.hover = null; this.plan = p; if (!p) this.toast(['Elindeki parçalarla daha iyisi kurulmuyor', 'Your parts cannot improve on this'] as T2); this.draw();
  }
  private apply(): void { if (!this.plan || !this.gunItem) return; this.queue = { gun: this.uid, moves: [...this.plan.moves], wait: 0, sig: '' }; this.plan = null; this.key = null; this.draw(); this.pump(); }
  /** Öneri adımlarını sırayla yollar; oyun önceki adımı işlemeden sonrakine geçmez. */
  private pump(): void {
    const q = this.queue; if (!q) return; const it = this.guns.find(g => g.uid === q.gun); if (!it) { this.queue = null; return; } const s = JSON.stringify(it.gun.parts); if (q.sig === s && q.wait > 0) { q.wait -= .12; if (q.wait <= 0) { this.queue = null; this.toast(['Kurulum yarıda kaldı', 'The build stopped halfway'], true); } return; }
    let m = q.moves.shift(); while (m && (m.id ? it.gun.parts[m.key]?.id === m.id : !it.gun.parts[m.key])) m = q.moves.shift(); if (!m) { this.queue = null; this.toast(['Kurulum tamam', 'Build complete']); return; } q.sig = s; q.wait = 5; this.poll = .3; if (!this.send(q.gun, m)) { this.queue = null; this.toast(['Parça bulunamadı', 'Part not found'], true); } this.sync();
  }
  private act(a: string): void {
    const g = this.gun, it = this.gunItem; switch (a) {
      case 'close': return this.close(); case 'inv': if (this.cat && this.guns.length) { this.cat = false; this.key = this.rid = null; this.draw(); } return;
      case 'cat': if (!this.cat) { if (g) this.draft = cloneGun(g); this.cat = true; this.plan = null; this.rid = this.hover = null; this.draw(); } return;
      case 'explode': this.stage?.explode(!this.stage.exploded); this.drawBar(); return this.layout(); case 'view': return this.stage?.resetView(); case 'attach': return this.attach(this.cand(this.rid)); case 'detach': return this.detach();
      case 'quiet': case 'accurate': case 'light': return this.propose(a); case 'apply': return this.apply(); case 'cancel': this.plan = null; return this.draw();
      case 'random': this.draft = randomBuild(this.draft.plat); this.key = this.rid = null; return this.draw(); case 'std': this.draft = stdGun(this.draft.plat); this.key = this.rid = null; return this.draw(); case 'strip': this.draft = { ...this.draft, parts: {} }; this.key = this.rid = null; return this.draw();
      case 'autoname': if (it?.name) { this.api.cmd({ t: 'rename', uid: it.uid, name: '' }); this.sync(); } return;
      case 'clean': if (it) this.api.cmd({ t: 'clean', gun: it.uid }); return this.sync(); case 'repair': if (it) this.api.cmd({ t: 'repair', uid: it.uid }); return this.sync(); case 'load': if (it) this.api.cmd({ t: 'loadmag', mag: it.uid }); return this.sync(); case 'unload': if (it) this.api.cmd({ t: 'unloadmag', mag: it.uid }); return this.sync();
      case 'loadpart': { const c = this.cand(this.rid); if (c?.uid) this.api.cmd({ t: 'loadmag', mag: c.uid }); return this.sync(); }
    }
  }

  // ---------- girdi ----------
  private bind(el: HTMLElement): void {
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-gun],[data-plat],[data-slot]'); if (!b || (b as HTMLButtonElement).disabled) return; const d = b.dataset; if (d.act) this.act(d.act); else if (d.gun) this.pick(+d.gun); else if (d.plat) { this.draft = stdGun(d.plat); this.key = this.rid = null; this.draw(); } else if (d.slot) this.setKey(this.key === d.slot ? null : d.slot); if (this.el && !(document.activeElement instanceof HTMLInputElement)) this.el.focus({ preventScroll: true }); });
    const parts = this.q('.bn-parts'), row = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('[data-rid]')?.dataset.rid ?? null;
    parts.addEventListener('pointerover', e => { const r = row(e); if (r !== this.hover && !this.drag?.on) { this.hover = r; this.preview(); } }); parts.addEventListener('pointerleave', () => { if (!this.drag?.on) { this.hover = null; this.preview(); } });
    parts.addEventListener('dblclick', e => { const r = row(e); if (r) this.attach(this.cand(r)); });
    parts.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('button')) return; const c = this.cand(row(e)); if (c && e.button === 0) { if (e.pointerType !== 'touch') this.drag = { c, x: e.clientX, y: e.clientY, on: false, el: null }; if (this.rid !== c.rid) { this.rid = c.rid; this.plan = null; this.markRows(); this.preview(); } } });
    el.addEventListener('pointermove', e => {
      const d = this.drag; if (!d) return; if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) { d.on = true; const g = d.el = document.createElement('div'); g.className = 'bn-drag' + (d.c.key && (this.cat || !d.c.lack.length) ? '' : ' no'); g.innerHTML = icon(d.c.it ?? d.c.id, 40) + `<span>${esc(this.t(PARTS[d.c.id].n))}</span>`; el.append(g); el.classList.add('bn-dragging'); }
      if (d.on) { d.el!.style.transform = `translate(${e.clientX - el.getBoundingClientRect().left + 10}px,${e.clientY - el.getBoundingClientRect().top + 8}px)`; e.preventDefault(); }
    });
    const drop = (e: PointerEvent, ok: boolean) => { const d = this.drag; this.drag = null; if (!d?.on) return; d.el?.remove(); el.classList.remove('bn-dragging'); const r = el.getBoundingClientRect(), x = e.clientX - r.left; if (ok && x > this.box.x0 && x < this.box.x1) this.attach(d.c); else { this.hover = null; this.preview(); } };
    el.addEventListener('pointerup', e => drop(e, true)); el.addEventListener('pointercancel', e => drop(e, false));
    const left = this.q('.bn-slot'); left.addEventListener('pointerover', e => { const p = !!(e.target as HTMLElement).closest('[data-act=detach]'); if (p !== this.pull) { this.pull = p; this.preview(); } }); left.addEventListener('pointerleave', () => { if (this.pull) { this.pull = false; this.preview(); } });
    // sahne: sürükle döndür, tekerlek yaklaş, tık yuva seç
    const st = this.q('.bn-stage'); let sx = 0, sy = 0, moved = 0, down = false; st.addEventListener('pointerdown', e => { down = true; moved = 0; sx = e.clientX; sy = e.clientY; st.setPointerCapture(e.pointerId); }); st.addEventListener('pointermove', e => { if (!down) { return; } const dx = e.clientX - sx, dy = e.clientY - sy; sx = e.clientX; sy = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (moved > 4) this.stage?.rotate(dx, dy); });
    st.addEventListener('pointerup', e => { down = false; if (moved > 4 || !this.stage) return; const r = st.getBoundingClientRect(), k = this.stage.pick(e.clientX - r.left, e.clientY - r.top); this.setKey(k && k !== 'body' ? k : null); }); st.addEventListener('pointercancel', () => { down = false; }); onPinch(st, k => this.stage?.dolly(1 / k)); st.addEventListener('dblclick', () => this.stage?.resetView()); st.addEventListener('wheel', e => { e.preventDefault(); this.stage?.dolly(Math.exp(e.deltaY * .0011)); }, { passive: false });
    this.q('.bn-right').addEventListener('change', e => { const i = e.target as HTMLInputElement; if (i.name === 'gunname') this.rename(i.value); });
  }
  private rename(v: string): void { const it = this.gunItem; if (!it) return; const n = v.trim().slice(0, 40); if (n === this.t(itemName(it))) return; this.api.cmd({ t: 'rename', uid: it.uid, name: n === this.t(gunName(it.gun)) ? '' : n }); this.sync(); }
  private key_(e: KeyboardEvent): void {
    if (!this.isOpen) return; e.stopPropagation(); const inp = document.activeElement instanceof HTMLInputElement ? document.activeElement : null, stop = () => e.preventDefault();
    if (inp) { if (e.key === 'Enter') { stop(); inp.blur(); this.el?.focus(); } else if (e.key === 'Escape') { stop(); inp.value = inp.defaultValue; inp.blur(); this.el?.focus(); } return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    const g = this.gun, step = (d: number) => { if (!g) return; const s = orderedSlots(g), i = this.key ? s.indexOf(this.key) : d > 0 ? -1 : 0; this.setKey(s[(i + d + s.length) % s.length]); }, line = (d: number) => { const L = this.cands; if (!L.length) return; const i = this.rid ? L.findIndex(c => c.rid === this.rid) : d > 0 ? -1 : 0; this.rid = L[(i + d + L.length) % L.length].rid; this.hover = null; this.plan = null; this.markRows(); this.preview(); this.el?.querySelector('.bn-part.sel')?.scrollIntoView({ block: 'nearest' }); };
    switch (e.key) {
      case 'Escape': stop(); if (this.plan) this.act('cancel'); else this.close(); break; case 'Tab': stop(); step(e.shiftKey ? -1 : 1); break; case 'ArrowRight': stop(); step(1); break; case 'ArrowLeft': stop(); step(-1); break; case 'ArrowDown': stop(); line(1); break; case 'ArrowUp': stop(); line(-1); break;
      case 'Enter': stop(); if (this.plan) this.apply(); else if (this.rid) this.attach(this.cand(this.rid)); break; case 'Delete': case 'Backspace': stop(); this.detach(); break;
      default: { const k = e.key.toLowerCase(); const m: Record<string, string> = { x: 'explode', k: this.cat ? 'inv' : 'cat', '1': 'quiet', '2': 'accurate', '3': 'light', r: this.cat ? 'random' : 'view' }; if (m[k]) { stop(); this.act(m[k]); } }
    }
  }

  // ---------- çizim ----------
  private draw(): void {
    if (!this.el) return; this.read(); this.sig = this.makeSig(); if (!this.cat && !this.gunItem) { this.uid = this.guns[0]?.uid ?? 0; this.key = null; if (!this.uid) this.cat = true; } const g = this.gun!; if (this.key && !orderedSlots(g).includes(this.key)) this.key = null;
    this.cands = this.candidates(g); if (!this.cand(this.rid)) this.rid = null; if (!this.cand(this.hover)) this.hover = null;
    const id = this.cat ? 'cat' + g.plat : 'u' + this.uid, vs = id + JSON.stringify(g.parts); if (vs !== this.shown) { this.stage?.setGun(cloneGun(g), !this.shown.startsWith(id + '{')); this.shown = vs; this.ghostSig = ''; } this.stage?.select(this.key);
    this.drawTop(g); this.drawGuns(); this.drawSlot(g); this.drawParts(g); this.drawBar(); this.drawPlan(g); this.layout(); this.preview();
  }
  private drawTop(g: GunState): void {
    const n = countBuilds(g.plat); this.q('.bn-top').innerHTML = `<h1 class="tape">${this.t(['Silah tezgâhı', 'Weapon bench'])}</h1><div class="bn-mode" role="group"><button type="button" class="btn${this.cat ? '' : ' on'}" data-act="inv"${this.guns.length ? '' : ' disabled'} title="K">${this.t(['Elimdekiler', 'My parts'])}</button><button type="button" class="btn${this.cat ? ' on' : ''}" data-act="cat" title="K">${this.t(['Atölye kataloğu', 'Workshop catalogue'])}</button></div><p class="bn-count"><b>${num(n, 0, this.L)}</b> ${this.t([`farklı kurulum: ${PLATFORMS[g.plat].n[0].replace(/ gövdesi$/, '')}`, `working builds: ${PLATFORMS[g.plat].n[1].replace(/ (receiver|frame)$/, '')}`])}</p><button type="button" class="btn bn-x" data-act="close">${this.t(touch.on ? ['Tezgâhtan kalk', 'Leave bench'] : ['Tezgâhtan kalk (Esc)', 'Leave bench (Esc)'])}</button>`;
  }
  private drawGuns(): void {
    const box = this.q('.bn-guns'), y = box.scrollTop, p = this.api.sim.player;
    box.innerHTML = this.cat ? Object.values(PLATFORMS).map(P => `<button type="button" class="bn-gun${P.id === this.draft.plat ? ' sel' : ''}" data-plat="${P.id}">${icon('gun_' + P.id, 40)}<span><b>${esc(this.t(P.n))}</b><small>${num(countBuilds(P.id), 0, this.L)} ${this.t(['kurulum', 'builds'])}</small></span></button>`).join('')
      : this.guns.map(g => { const bad = issues(g.gun).length; return `<button type="button" class="bn-gun${g.uid === this.uid ? ' sel' : ''}" data-gun="${g.uid}">${icon(g, 40)}<span><b>${esc(this.t(itemName(g)))}</b><small>${g === p.right || g === p.left ? this.t(['elde', 'in hand']) : this.t(['çantada', 'carried'])} · ${this.pct(g.cond * 100)}${bad ? ` · <i>${this.t(['eksik', 'incomplete'])}</i>` : ''}</small></span></button>`; }).join(''); box.scrollTop = y;
    const s = box.querySelector<HTMLElement>('.sel'); if (s && (s.offsetTop < box.scrollTop || s.offsetTop + s.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = s.offsetTop - 30;
  }
  private drawSlot(g: GunState): void {
    const b = this.q('.bn-slot'), k = this.key; if (!k) { b.innerHTML = `<h2>${this.t(['Uyan bütün parçalar', 'Every part that fits'])}</h2><p class="bn-note">${this.t(['Bir yuva seç: etikete ya da silahın üstüne dokun.', 'Pick a slot: click a tag or the weapon itself.'])}</p>`; return; }
    const s = g.parts[k], d = s && PARTS[s.id], l = d && !this.cat ? lacks(d, this.own, 99, true) : [], dr = d ? swapped(g, k, null).drops : []; b.innerHTML = `<h2>${esc(this.t(keyName(k)))}</h2>${d ? `<div class="bn-inst"><span><b>${esc(this.t(d.n))}</b><small>${this.cat ? this.stars(d.tier) : `${this.t(['takılı', 'fitted'])} · ${this.pct(s.cond * 100)}`}</small></span><button type="button" class="btn" data-act="detach"${l.length ? ' disabled' : ''} title="Delete">${this.t(['Sök', 'Remove'])}</button></div>${l.map(x => `<p class="bn-lack">${esc(this.t(x))}</p>`).join('')}${dr.length ? `<p class="bn-note bn-fall">${this.t(['Sökersen birlikte düşer: ', 'Removing it also drops: '])}${esc(dr.map(x => this.t(PARTS[g.parts[x].id].n)).join(', '))}</p>` : ''}` : `<p class="bn-note${reqMissing(g, k) ? ' bn-lack' : ''}">${reqMissing(g, k) ? this.t(['Boş. Bu parça olmadan çalışmaz.', 'Empty. It will not work without this.']) : this.t(['Boş yuva', 'Empty slot'])}</p>`}`;
  }
  private stars(t: number): string { return this.t([['', 'yaygın', 'seyrek', 'nadir', 'çok nadir'][t], ['', 'common', 'uncommon', 'rare', 'very rare'][t]] as unknown as T2); }
  /** Satırda gösterilecek en belirgin iki fark. */
  private gist(g: GunState, h: GunState): string {
    const a = rows(g), b = rows(h), o: { s: string; good: boolean; w: number }[] = []; a.forEach((r, i) => { const d = b[i].v - r.v, w = Math.abs(d) / Math.max(1e-3, Math.abs(r.v) || r.max); if (w > .02 && Math.abs(d) >= .5 * 10 ** -r.dp) o.push({ s: `${this.t(r.n).replace(/ \(.*/, '').toLocaleLowerCase(this.L ? 'en' : 'tr')} ${d > 0 ? '+' : '−'}${num(Math.abs(d), r.dp, this.L)}`, good: d * r.better > 0, w }); });
    if (!isMelee(g)) { const d = gunStat(h).noise - gunStat(g).noise; if (Math.abs(d) > .5) o.push({ s: `${this.t(['ses', 'noise'])} ${d > 0 ? '+' : '−'}${num(Math.abs(d), 0, this.L)} m`, good: d < 0, w: 9 }); } return o.sort((x, y) => y.w - x.w).slice(0, 2).map(x => `<em class="${x.good ? 'ok' : 'bad'}">${x.s}</em>`).join(' ');
  }
  private drawParts(g: GunState): void {
    const box = this.q('.bn-parts'), y = box.scrollTop, fit = this.cands.filter(c => c.key), no = this.cands.filter(c => !c.key);
    const line = (c: Cand) => {
      const d = PARTS[c.id], on = c.key ? g.parts[c.key]?.id === c.id : false, mag = c.it && ITEMS[c.id]?.mag, meta = !c.key ? `<small class="bn-why">${esc(this.t(c.why!))}</small>` : `<small>${on && this.cat ? this.t(['takılı', 'fitted']) : this.gist(g, swapped(g, c.key, { id: c.id, cond: c.cond }).gun) || (this.key ? this.t(['fark yok', 'no change']) : esc(this.t(keyName(c.key))))}</small>`;
      const side = this.cat ? (c.own ? `<i class="own">${this.t(['sende', 'owned'])}</i>` : `<i>${this.stars(d.tier)}</i>`) : `<i>${mag ? `${Math.round(c.it!.fill ?? 0)}/${ITEMS[c.id].mag!.cap}` : this.pct(c.cond * 100)}${c.n > 1 ? ` ×${c.n}` : ''}</i>`;
      const lack = c.key ? c.lack.map(x => `<small class="bn-lack">${esc(this.t(x))}</small>`).join('') : ''; const blocked = !this.cat && c.lack.length > 0;
      return `<div class="bn-part${c.key ? '' : ' no'}${blocked ? ' lack' : ''}${this.cat && !c.own ? ' ghost' : ''}" role="option" data-rid="${c.rid}">${icon(c.it ?? c.id, 40)}<span><b>${esc(this.t(d.n))}</b>${meta}${lack}</span>${side}${c.key ? `<div class="bn-do"><button type="button" class="btn main" data-act="attach"${blocked ? ' disabled' : ''}>${this.cat ? this.t(['Kurguya tak', 'Fit to draft']) : g.parts[c.key] ? this.t(['Değiştir', 'Swap in']) : this.t(['Tak', 'Fit'])}</button>${mag ? `<button type="button" class="btn" data-act="loadpart">${this.t(['Fişek doldur', 'Load rounds'])}</button>` : ''}</div>` : ''}</div>`;
    };
    box.innerHTML = (fit.length ? fit.map(line).join('') : `<p class="bn-note bn-empty">${this.t(['Üstünde bu yuvaya uyan parça yok. Av bayii, karakol ya da sanayiye bak.', 'You carry nothing that fits here. Try the gun shop, the station or the workshops.'])}</p>`) + (no.length ? `<h3>${this.t(['Uymayanlar', 'Does not fit'])}</h3>${no.map(line).join('')}` : ''); box.scrollTop = y; this.markRows();
  }
  private markRows(): void { this.el?.querySelectorAll<HTMLElement>('.bn-part').forEach(e => { const s = e.dataset.rid === this.rid; e.classList.toggle('sel', s); e.setAttribute('aria-selected', String(s)); }); if (this.plan === null && this.el) this.q('.bn-plan').hidden = true; }
  private drawBar(): void {
    const b = this.q('.bn-bar'), it = this.gunItem, g = this.gun!, btn = (a: string, n: T2, o: { dis?: boolean; tip?: T2; on?: boolean } = {}) => `<button type="button" class="btn${o.on ? ' on' : ''}" data-act="${a}"${o.dis ? ' disabled' : ''}${o.tip ? ` title="${esc(this.t(o.tip))}"` : ''}>${this.t(n)}</button>`; const ex = btn('explode', this.stage?.exploded ? ['Topla', 'Reassemble'] : ['Parçala', 'Explode'], { on: this.stage?.exploded, tip: ['X', 'X'] });
    if (this.cat) { const miss = Object.values(g.parts).filter(p => !partsOf(this.own).some(o => o.it.id === p.id)).length; b.innerHTML = `<div>${ex}${btn('random', ['Rastgele kur', 'Random build'], { tip: ['R', 'R'] })}${btn('std', ['Standart kurulum', 'Factory build'])}${btn('strip', ['Hepsini sök', 'Strip all'])}</div><p>${this.t([`Kurgu: gerçek silahın değişmez. Bu kurulum için ${miss} parça sende yok.`, `Draft only: your real weapon is untouched. You are missing ${miss} parts for this build.`])}</p>`; }
    else if (it) {
      const melee = isMelee(g), s = melee ? null : gunStat(g), ammo = s ? this.own.filter(o => ITEMS[o.it.id]?.ammo?.cal === s.cal).reduce((a, o) => a + o.it.n, 0) : 0, kit = this.own.some(o => hasTag(o.it, 'clean')), dirty = Math.round(g.dirt * 100), worn = it.cond < .985 || Object.values(g.parts).some(p => p.cond < .985), G = melee ? GOAL_M : GOAL_N;
      b.innerHTML = `<div>${ex}${melee ? '' : btn('clean', [`Temizle`, `Clean`], { dis: !kit || dirty < 1, tip: kit ? [`Kir %${dirty}`, `Dirt ${dirty}%`] : ['Silah yağı ya da temizlik kiti gerekir', 'Needs gun oil or a cleaning kit'] })}${btn('repair', ['Onar', 'Repair'], { dis: !worn })}${melee ? '' : btn('load', [`Doldur ${g.rounds}/${s!.cap}`, `Load ${g.rounds}/${s!.cap}`], { dis: !ammo || !s!.cap || g.rounds >= s!.cap, tip: [`${ammo} adet ${calName(s!.cal)[0]} fişeğin var`, `You have ${ammo} rounds of ${calName(s!.cal)[1]}`] }) + btn('unload', ['Boşalt', 'Unload'], { dis: !g.rounds })}</div><div class="bn-goals"><span>${this.t(['Kendin kur:', 'Build me:'])}</span>${(['quiet', 'accurate', 'light'] as Goal[]).map((k, i) => btn(k, G[k], { tip: [`${i + 1}`, `${i + 1}`], on: this.plan?.goal === k })).join('')}</div>`;
    }
    b.insertAdjacentHTML('beforeend', `<p class="bn-hint">${this.t(['Sürükle: döndür. Tekerlek: yaklaş. ←→ yuva, ↑↓ parça, Enter tak, Del sök', 'Drag: rotate. Wheel: zoom. ←→ slot, ↑↓ part, Enter fit, Del remove'])}</p>`);
  }
  private drawPlan(g: GunState): void {
    const b = this.q('.bn-plan'), p = this.plan; b.hidden = !p; if (!p) return; const m = isMelee(g), G = (m ? GOAL_M : GOAL_N)[p.goal], u = m ? (p.goal === 'light' ? ' kg' : p.goal === 'quiet' ? this.t([' sn', ' s']) : '') : p.goal === 'quiet' ? ' m' : p.goal === 'accurate' ? ' MOA' : ' kg', dp = p.goal === 'quiet' && !m ? 0 : p.goal === 'light' || m ? 2 : 1;
    b.innerHTML = `<h2>${this.t(G)}: <span>${num(Math.abs(p.before), dp, this.L)}${u} → <b>${num(Math.abs(p.after), dp, this.L)}${u}</b></span></h2><ol>${p.moves.map(x => `<li>${esc(this.t(keyName(x.key)))}: ${x.id ? `<b>${esc(this.t(PARTS[x.id].n))}</b>` : `<i>${this.t(['sök', 'remove'])}</i>`}</li>`).join('')}</ol><div><button type="button" class="btn main" data-act="apply">${this.t([`${p.moves.length} adımı uygula (Enter)`, `Apply ${p.moves.length} steps (Enter)`])}</button><button type="button" class="btn" data-act="cancel">${this.t(['Vazgeç', 'Cancel'])}</button></div>`;
  }
  /** Üzerine gelinen/seçilen adayın etkisi: hayalet parça, düşecekler, sağdaki farklar. */
  private preview(): void {
    if (!this.el) return; const g = this.gun; if (!g) return; const c = this.cand(this.hover) ?? this.cand(this.rid); let next: GunState | null = null, ghost: string | null = null, falls: string[] = [];
    if (this.plan) next = this.plan.gun; else if (this.pull && this.key && g.parts[this.key]) { const s = swapped(g, this.key, null); next = s.gun; falls = [this.key, ...s.drops]; } else if (c?.key && !(this.cat && g.parts[c.key]?.id === c.id)) { const s = swapped(g, c.key, { id: c.id, cond: c.cond }); next = s.gun; falls = s.drops; ghost = c.key; }
    const gs = ghost ? this.shown + ghost + c!.id : ''; if (gs !== this.ghostSig) { this.ghostSig = gs; this.stage?.setGhost(ghost ? next : null, ghost, !this.cat && !!c?.lack.length); } this.stage?.warn(falls);
    const have = this.cat ? new Set(this.own.map(o => o.it.id)) : null; this.labels?.set(orderedSlots(g).map((k): LabelInfo => { const s = g.parts[k], req = reqMissing(g, k); return { key: k, name: this.t(keyName(k)), part: s ? this.t(PARTS[s.id].n) : req ? this.t(['Eksik, şart', 'Missing, required']) : this.t(['boş', 'empty']), state: s ? (have && !have.has(s.id) ? 'miss' : 'full') : req ? 'req' : 'empty' }; }), this.key ?? ghost, falls); this.drawForm(g, next, falls);
  }
  private drawForm(g: GunState, next: GunState | null, falls: string[]): void {
    const box = this.q('.bn-right'); if (box.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement) return; const it = this.gunItem, melee = isMelee(g), a = rows(g), b = next ? rows(next) : a, P = PLATFORMS[g.plat], is = issues(next ?? g), sh = next ?? g; const name = this.t(this.cat ? gunName(g) : itemName(it!)), auto = this.t(gunName(sh));
    const line = a.map((r, i) => { const v = b[i].v, d = v - r.v, show = Math.abs(d) >= .5 * 10 ** -r.dp, good = d * r.better > 0, w = (x: number) => Math.max(0, Math.min(100, x / r.max * 100)), lo = Math.min(w(r.v), w(v)), hi = Math.max(w(r.v), w(v)); return `<tr><th>${esc(this.t(b[i].n))}</th><td class="${show ? good ? 'ok' : 'bad' : ''}">${show ? (d > 0 ? '+' : '−') + num(Math.abs(d), r.dp, this.L) : ''}</td><td>${r.unit[0] === '%' ? this.pct(v, r.dp) : `${num(v, r.dp, this.L)}<small> ${this.t(r.unit)}</small>`}</td></tr><tr class="bn-m"><td colspan="3"><div class="meter"><i style="width:${lo}%"></i>${show ? `<u class="${good ? 'ok' : 'bad'}" style="left:${lo}%;width:${Math.max(.8, hi - lo)}%"></u>` : ''}</div></td></tr>`; }).join('');
    let tags = '', head = ''; if (melee) { const m = meleeStat(sh); tags = `<dt>${this.t(['Tür', 'Type'])}</dt><dd>${this.t(TYPE_N[m.type])}, ${m.two ? this.t(['iki elle', 'two-handed']) : this.t(['tek elle', 'one-handed'])}</dd>`; if (sh.parts.head && !sh.parts.bind) tags += `<dt>${this.t(['Uyarı', 'Note'])}</dt><dd class="bad">${this.t(['Bağ yok, başlık çabuk gevşer', 'No binding, the head works loose'])}</dd>`; head = `<h2>${this.t(['Savurma alanı', 'Swing area'])}</h2>${swingSketch(g, next, this.L)}`; }
    else { const s = gunStat(g), n = gunStat(sh), dn = n.noise - s.noise, x: T2[] = []; if (n.sup) x.push(['susturuculu', 'suppressed']); if (n.zoom > 1) x.push([`${num(n.zoom, 1, 0)}× görüş`, `${num(n.zoom, 1, 1)}× view`]); if (n.light) x.push(['fener', 'light']); if (n.laser) x.push(['lazer', 'laser']); if (n.bay) x.push([`süngü ${n.bay}`, `bayonet ${n.bay}`]);
      tags = `<dt>${this.t(['Kalibre', 'Calibre'])}</dt><dd${n.cal !== s.cal ? ' class="chg"' : ''}>${sh.parts.barrel ? this.t(calName(n.cal)) : '—'}</dd><dt>${this.t(['Atış', 'Fire'])}</dt><dd${n.modes.join() !== s.modes.join() ? ' class="chg"' : ''}>${n.modes.map(m => this.t(MODE_N[m] ?? [m, m])).join(', ')}</dd>${x.length ? `<dt>${this.t(['Donanım', 'Gear'])}</dt><dd>${x.map(q => this.t(q)).join(', ')}</dd>` : ''}`; head = `<h2>${this.t(['Duyulma yarıçapı', 'Heard within'])}<span>${Math.abs(dn) > .5 ? `<em class="${dn < 0 ? 'ok' : 'bad'}">${dn > 0 ? '+' : '−'}${num(Math.abs(dn), 0, this.L)}</em> ` : ''}<b>${num(n.noise, 0, this.L)} m</b></span></h2>${noiseSketch(g, next, this.L)}`; }
    const stamp = is.length ? is.map(i => `<span class="bn-stamp">${esc(this.t(i))}</span>`).join('') : `<span class="bn-stamp ok">${melee ? this.t(['Kullanılır', 'Serviceable']) : this.t(['Ateşe hazır', 'Fit to fire'])}</span>`, gd = !this.cat && !melee ? Math.round(g.dirt * 100) : 0;
    box.innerHTML = `<div class="bn-name">${this.cat ? `<b class="typed">${esc(name)}</b>` : `<label><small>${this.t(['Silahın adı (yazıp değiştir)', 'Weapon name (type to change)'])}</small><input class="typed" name="gunname" maxlength="40" value="${esc(name)}" spellcheck="false" autocomplete="off"></label>${it?.name ? `<button type="button" class="btn" data-act="autoname" title="${esc(this.t(gunName(g)))}">${this.t(['Eski adı', 'Default'])}</button>` : ''}`}<p>${next && auto !== this.t(gunName(g)) ? `→ ${esc(auto)}` : esc(this.t(P.d))}</p></div><div class="bn-stamps">${stamp}${!this.cat ? `<small>${this.t(['Durum', 'Condition'])} ${this.pct(it!.cond * 100)}${melee ? '' : `<br>${this.t(['Kir', 'Dirt'])} ${this.pct(gd)}`}</small>` : ''}</div><div class="bn-sketch">${head}</div><table class="bn-stats"><tbody>${line}</tbody></table><dl>${tags}</dl>${falls.length ? `<p class="bn-lack">${this.t(['Düşer: ', 'Drops: '])}${esc(falls.map(k => this.t(PARTS[g.parts[k].id].n)).join(', '))}</p>` : ''}`;
  }
}
