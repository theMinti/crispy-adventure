// Oyun içi gösterge. Yerleşim: alt 96 px şerit (solda gürültü krokisi + yaşam, ortada hızlı erişim, sağda silah), sağ üstte saat, üst ortada mesajlar.
import type { GameApi, Interact, ItemInst, MoodId, SimEvent, SkillId, T2, WearSlot } from '../../core/types';
import { ITEMS, isGun, itemName, meleeOf } from '../../data/items';
import { SKILLS, xpNeed } from '../../data/skills';
import { CALS, PLATFORMS, fits, gunStat, issues } from '../../data/weapons';
import { L, applyScale, attr, clock, cls, h, num, pct, put, show, sty, svg, txt } from './dom';
import { GLYPH, HAND_ICON, MOOD_ICON, WINS, seg7 } from './icons';
import { MODE_N, MOOD_T } from './text';
import { NoiseGauge } from './noise';
import { Cursor } from './cursor';
import { ContextMenu } from './context';
import { touch } from '../../core/touch';
const ICONS = import.meta.glob('../icons/index.ts');
const MOODS = Object.keys(MOOD_ICON) as MoodId[];
interface Slip { el: HTMLElement; t: number; key: string; n: number }
interface Gain { id: SkillId; xp: number; t: number; up: boolean; el: HTMLElement; name: HTMLElement; add: HTMLElement; bar: HTMLElement }

export class Hud {
  readonly el: HTMLElement; readonly cursor: Cursor; readonly context: ContextMenu; readonly noise: NoiseGauge;
  private visible = true; private lang: 0 | 1; private scale = 0; private a10 = 0; private a3 = 0; private frames = 0; private fpsT = performance.now(); private iconUrl?: (it: ItemInst | string, px?: number) => string;
  private veil = h('div', { class: 'hud-veil' }, h('span', { class: 'tape' })); private slips: Slip[] = []; private msgEl = h('div', { class: 'hud-msgs', role: 'log', 'aria-live': 'polite' }); private sayEl = h('div', { class: 'hud-say typed', hidden: true }); private sayT = 0;
  private moodEl = h('div', { class: 'hud-moods' }); private mood = new Map<MoodId, { el: HTMLElement; tip: HTMLElement; n: HTMLElement; lv: number }>();
  private hp = this.bar(); private en = this.bar(); private ld = this.bar(); private skills = new Map<SkillId, [number, number]>(); private gains: Gain[] = []; private gainEl = h('div', { class: 'hud-gains' });
  private ck = { el: h('div', { class: 'hud-clock hud-plate' }), day: h('span', { class: 'hud-day' }), time: h('b'), wx: h('span', { class: 'hud-wx' }), wxt: h('span', { class: 'hud-wxt' }), temp: h('span', { class: 'hud-temp' }), sp: [] as HTMLElement[], pause: h('button', { type: 'button' }, svg(GLYPH.pause)), note: h('span', { class: 'hud-sleep' }), fps: h('span', { class: 'hud-fps' }) }; private wxKey = '';
  private wp = { el: h('div', { class: 'hud-weapon hud-plate' }), name: h('b'), sub: h('span'), rounds: h('div', { class: 'hud-rounds' }), count: h('div', { class: 'hud-count' }), res: h('span'), cond: this.bar(), warn: h('span', { class: 'tape red' }), left: h('span', { class: 'hud-left' }) };
  private bar10: { el: HTMLElement; img: HTMLImageElement; n: HTMLElement; ph: HTMLElement; key: string }[] = []; private hint = { el: h('div', { class: 'hud-hint', hidden: true }), k: h('kbd'), t: h('span'), more: h('small') }; private task = { el: h('div', { class: 'hud-task hud-plate', hidden: true }), n: h('span'), r: h('span'), bar: h('i'), b: h('button', { type: 'button' }) };

  constructor(root: HTMLElement, private api: GameApi) {
    this.lang = api.lang; this.el = h('div', { class: 'si hud-root' }); root.append(this.el); this.noise = new NoiseGauge(api);
    for (const v of [1, 2, 5]) this.ck.sp.push(h('button', { type: 'button', 'data-v': v, onclick: () => { api.setPaused(false); api.cmd({ t: 'speed', v }); } }, v + '×')); this.ck.pause.onclick = () => api.setPaused(!api.paused);
    put(this.ck.el, this.ck.fps, this.ck.wx, this.ck.wxt, this.ck.temp, this.ck.day, this.ck.time, this.ck.note, h('span', { class: 'hud-speed' }, this.ck.pause, ...this.ck.sp));
    put(this.wp.el, this.wp.warn, h('div', { class: 'hud-w-top' }, this.wp.name, this.wp.count), this.wp.rounds, h('div', { class: 'hud-w-mid' }, this.wp.sub, this.wp.res), this.wp.cond.el, this.wp.left);
    this.wp.el.onclick = () => { if (touch.on) api.cmd({ t: 'firemode' }); }; put(this.hint.el, this.hint.k, this.hint.t, this.hint.more); this.hint.el.onclick = e => { const l = api.interacts(); if (!touch.on || !l[0]) return; if (e.target === this.hint.more) { const r = this.hint.el.getBoundingClientRect(); this.context.open(l, r.left, r.top - 60); } else api.cmd({ t: 'interact', it: l[0] }); }; put(this.task.el, h('div', null, this.task.n, this.task.r, this.task.b), h('div', { class: 'hud-taskbar' }, this.task.bar)); this.task.b.onclick = () => api.cmd({ t: 'cancel' });
    const hot = h('div', { class: 'hud-hotbar' }); for (let i = 0; i < 8; i++) { const img = h('img', { alt: '', draggable: 'false' }), n = h('small'), ph = h('em'), b = h('button', { class: 'hud-slot', type: 'button', onclick: () => this.useHotbar(i), oncontextmenu: (e: Event) => { e.preventDefault(); e.stopPropagation(); if (api.sim.player.hotbar[i]) api.cmd({ t: 'hotbar', slot: i, uid: 0 }); } }, h('i', null, i + 1), img, ph, n); hot.append(b); this.bar10.push({ el: b, img, n, ph, key: '?' }); }
    put(this.el, this.veil, this.away, this.side(), this.ck.el, this.moodEl, this.msgEl, this.sayEl, h('div', { class: 'hud-bl' }, this.noise.el, h('div', { class: 'hud-vitals' }, h('div', { class: 'hud-plate hud-bars' }, this.hp.el, this.en.el, this.ld.el))), h('div', { class: 'hud-bc' }, this.task.el, this.hint.el, hot), h('div', { class: 'hud-br' }, this.gainEl, this.wp.el));
    this.cursor = new Cursor(this.el, api); this.context = new ContextMenu(this.el, api);
    const load = Object.values(ICONS)[0]; if (load) void load().then(m => { this.iconUrl = (m as { iconUrl?: Hud['iconUrl'] }).iconUrl; this.bar10.forEach(b => { b.key = '?'; }); this.hands.forEach(b => { b.key = '?'; }); this.el.dataset.icons = '1'; }).catch(e => console.info('simgeler yüklenemedi', e));
    this.words();
  }
  private lcd = ''; private hands: { el: HTMLElement; img: HTMLImageElement; bar: HTMLElement; key: string }[] = []; private wins: HTMLElement[] = [];
  /** Sol sütundan pencere açma isteği (oyun kabuğu bağlar) */ onPanel?: (k: string) => void;
  private side(): HTMLElement {
    for (const hand of ['right', 'left'] as const) { const img = h('img', { alt: '', draggable: 'false', hidden: true }), bar = h('i'), el = h('button', { type: 'button', class: 'hud-hand', onclick: () => { if (this.api.sim.player[hand]) this.api.cmd({ t: 'unequip', hand }); else this.onPanel?.('inv'); } }, svg(HAND_ICON), img, bar); if (hand === 'left') el.querySelector('svg')!.style.transform = 'scaleX(-1)'; this.hands.push({ el, img, bar, key: '?' }); }
    this.wins = WINS.map(([k, , , icon]) => h('button', { type: 'button', class: 'hud-win', 'data-k': k, onclick: (e: Event) => { (e.currentTarget as HTMLElement).blur(); this.onPanel?.(k); } }, svg(icon))); return h('div', { class: 'hud-side' }, ...this.hands.map(x => x.el), ...this.wins);
  }
  private handSlots(): void {
    const p = this.api.sim.player; [p.right, p.left].forEach((it, i) => { const S = this.hands[i], key = it ? `${it.uid}|${it.id}|${it.gun ? Object.values(it.gun.parts).map(q => q.id).join() : ''}` : ''; sty(S.bar, 'transform', `scaleX(${Math.max(0, Math.min(1, it?.cond ?? 0)).toFixed(2)})`); if (S.key === key) return; S.key = key; cls(S.el, 'has', !!it); const nm = it ? L(this.api, itemName(it)) : i ? this.t('Sol el boş', 'Left hand empty') : this.t('Sağ el boş', 'Right hand empty'); S.el.title = nm; attr(S.el, 'aria-label', nm); let url = ''; if (it && this.iconUrl) try { url = this.iconUrl(it, 96); } catch { /* simge yok */ } show(S.img, !!url); if (url) S.img.src = url; });
  }
  private away = h('div', { class: 'hud-away tape', hidden: true });
  /** Klavye odağı oyunda değil: tuşlar işlemez, nedenini söyle */
  focusHint(on: boolean): void { if (this.away.hidden === !on) return; txt(this.away, this.t('Tuşlar için oyuna tıkla', 'Click the game to use the keys')); show(this.away, on); }
  // ---- dış arayüz ----
  setVisible(b: boolean): void { this.a3 = this.a10 = 9; this.visible = b; this.el.hidden = !b; if (!b) this.context.close(); }
  setCursor(x: number, y: number): void { this.cursor.set(x, y); }
  /** Kamera azimutu (kamera = odak + (cos, sin)·uzaklık) ve 1 m'nin piksel karşılığı: hasar yönü, kroki yönü ve nişan açıklığı buna göre. */
  setView(camYaw: number, pxPerMeter?: number): void { this.cursor.yaw = this.noise.yaw = camYaw; if (pxPerMeter) this.cursor.ppm = pxPerMeter; }
  /** Oyuncunun başının ekrandaki yeri: iç ses ve hasar halkası burada çıkar. */
  setAnchor(x: number, y: number): void { this.cursor.anchor = [x, y]; if (this.sayT > 0) { sty(this.sayEl, 'left', Math.round(x) + 'px'); sty(this.sayEl, 'top', Math.round(y) + 'px'); } }
  get menuOpen(): boolean { return this.context.isOpen; }
  openContext(list: Interact[], x: number, y: number): void { this.context.open(list, x, y); }
  /** 1–8 tuşları ve tıklama: silah/aleti eline alır (elindeyse bırakır), yiyecek, ilaç ve kitabı kullanır. */
  useHotbar(i: number): void {
    const p = this.api.sim.player, uid = p.hotbar[i], it = uid ? this.find(uid) : undefined; if (!it) return; const d = ITEMS[it.id];
    if (p.right?.uid === uid) return this.api.cmd({ t: 'unequip', hand: 'right' }); if (p.left?.uid === uid) return this.api.cmd({ t: 'unequip', hand: 'left' });
    if (d && ['food', 'drink', 'medical', 'book'].includes(d.cat)) return this.api.cmd({ t: 'use', uid: it.uid }); if (d?.wear) return this.api.cmd({ t: 'wear', uid: it.uid });
    this.api.cmd({ t: 'equip', uid: it.uid, hand: d?.light && !d.melee ? 'left' : (it.gun ? PLATFORMS[it.gun.plat]?.two : meleeOf(it)?.two) ? 'both' : 'right' });
  }
  private find(uid: number): ItemInst | undefined { const p = this.api.sim.player; if (p.right?.uid === uid) return p.right; if (p.left?.uid === uid) return p.left; for (const a of p.inv) { if (a.uid === uid) return a; const b = a.items?.find(x => x.uid === uid); if (b) return b; } for (const k in p.worn) { const a = p.worn[k as WearSlot]; if (a?.uid === uid) return a; const b = a?.items?.find(x => x.uid === uid); if (b) return b; } return undefined; }
  private t(a: string, b: string): string { return this.api.lang ? b : a; }
  private bar(): { el: HTMLElement; n: HTMLElement; v: HTMLElement; i: HTMLElement } { const n = h('span'), v = h('b'), i = h('i'); return { el: h('div', { class: 'hud-bar' }, n, h('div', { class: 'hud-track' }, i), v), n, v, i }; }
  /** Dil değişince sabit sözcükler */
  private words(): void { txt(this.hp.n, this.t('Can', 'Health')); txt(this.en.n, this.t('Nefes', 'Stamina')); txt(this.ld.n, this.t('Yük', 'Load')); txt(this.wp.cond.n, this.t('Durum', 'Condition')); txt(this.veil.firstElementChild!, this.t('Duraklatıldı. Yürüyünce sürer.', 'Paused. Walk to resume.')); txt(this.task.b, this.t('Bırak', 'Stop')); this.ck.pause.title = this.t('Duraklat', 'Pause'); this.ck.pause.setAttribute('aria-label', this.ck.pause.title); this.ck.sp.forEach(b => { b.title = this.t(`Zaman hızı ${b.dataset.v}×`, `Time speed ${b.dataset.v}×`); }); for (const m of this.mood.values()) m.lv = 0; this.wxKey = ''; this.bar10.forEach(b => { b.key = '?'; }); this.hands.forEach(b => { b.key = '?'; }); this.wins.forEach((b, i) => { b.title = `${L(this.api, WINS[i][1])} (${WINS[i][2]})`; b.setAttribute('aria-label', b.title); }); }

  // ---- kare ----
  update(dt: number): void {
    const { api } = this; if (!this.visible) return; if (this.lang !== api.lang) { this.lang = api.lang; this.words(); } if (this.scale !== api.settings.uiScale * innerWidth + innerHeight) { this.scale = api.settings.uiScale * innerWidth + innerHeight; applyScale(this.el, api.settings.uiScale); }
    this.cursor.update(dt); if (!api.paused) this.noise.update(dt); this.frames++; const now = performance.now(); if (now - this.fpsT > 500) { if (api.settings.fps) txt(this.ck.fps, `${Math.round(this.frames * 1000 / (now - this.fpsT))} fps`); show(this.ck.fps, api.settings.fps); this.frames = 0; this.fpsT = now; }
    cls(this.veil, 'on', api.paused);
    if (!api.paused) { for (let i = this.slips.length - 1; i >= 0; i--) { const s = this.slips[i]; if ((s.t -= dt) < .35) s.el.classList.add('out'); if (s.t < 0) { s.el.remove(); this.slips.splice(i, 1); } } if (this.sayT > 0 && (this.sayT -= dt) <= 0) show(this.sayEl, false); for (let i = this.gains.length - 1; i >= 0; i--) if ((this.gains[i].t -= dt) < 0) { this.gains[i].el.remove(); this.gains.splice(i, 1); } }
    const tk = api.sim.player.task; show(this.task.el, !!tk); if (tk) { sty(this.task.bar, 'transform', `scaleX(${Math.min(1, tk.dur ? tk.t / tk.dur : 0).toFixed(3)})`); txt(this.task.n, L(api, tk.name)); const left = Math.max(0, tk.dur - tk.t); txt(this.task.r, left >= 10 ? num(left, api.lang, 0) + this.t(' sn', ' s') : num(left, api.lang, 1) + this.t(' sn', ' s')); }
    if ((this.a10 += dt) > .1) { this.a10 = 0; this.vitals(); this.weapon(); this.hints(!!tk); this.clock(); } if ((this.a3 += dt) > .33) { this.a3 = 0; this.moods(); this.hotbar(); this.handSlots(); this.learn(); }
  }
  /** Bekletmeden hepsini yaz (tezgâh, kayıt açılışı). */
  refresh(): void { this.a10 = this.a3 = 9; this.update(0); }

  private vitals(): void {
    const p = this.api.sim.player, la = this.api.lang, set = (b: ReturnType<Hud['bar']>, v: number, s: string) => { sty(b.i, 'transform', `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`); txt(b.v, s); };
    set(this.hp, p.hp / 100, String(Math.ceil(p.hp))); cls(this.hp.el, 'low', p.hp < 35); set(this.en, p.endurance / 100, String(Math.round(p.endurance))); cls(this.en.el, 'low', p.endurance < 20); set(this.ld, p.cap ? p.load / p.cap : 0, `${num(p.load, la, p.load < 100 ? 1 : 0)}/${num(p.cap, la, 0)} kg`); cls(this.ld.el, 'low', p.load > p.cap); cls(this.ld.el, 'mid', p.load > p.cap * .8 && p.load <= p.cap);
  }
  private moods(): void {
    const { api } = this, m = api.sim.player.moods; for (const id of MOODS) {
      const lv = Math.max(0, Math.min(4, Math.round(m[id] ?? 0))); let e = this.mood.get(id); if (!lv) { if (e) { e.el.remove(); this.mood.delete(id); } continue; }
      if (!e) { const tip = h('div', { class: 'paper hud-tip', role: 'tooltip' }), n = h('span', { class: 'hud-lv' }); e = { el: h('div', { class: 'hud-mood' + (MOOD_T[id].good ? ' good' : ''), tabindex: -1, 'data-id': id }, svg(MOOD_ICON[id]), n, tip), tip, n, lv: 0 }; { const el = e.el; el.onclick = () => { const on = !el.classList.contains('tip'); for (const m of this.mood.values()) m.el.classList.remove('tip'); el.classList.toggle('tip', on && touch.on); if (on) setTimeout(() => el.classList.remove('tip'), 6000); }; } this.mood.set(id, e); this.moodEl.append(e.el); }
      if (e.lv === lv) continue; const up = lv > e.lv && e.lv > 0; e.lv = lv; e.el.dataset.lv = String(lv); e.el.style.order = String(MOOD_T[id].good ? 9 : 4 - lv); const T = MOOD_T[id]; e.tip.replaceChildren(h('b', null, L(api, T.n[lv - 1])), h('p', null, L(api, T.d))); e.el.setAttribute('aria-label', L(api, T.n[lv - 1])); if (up) { e.el.classList.remove('up'); void e.el.offsetWidth; e.el.classList.add('up'); }
    }
  }
  private clock(): void {
    const { sim, lang } = this.api, { time: T, weather: w } = sim; { const c = clock(T.hour, lang); if (c !== this.lcd) { this.lcd = c; this.ck.time.replaceChildren(...[...c].map(seg7)); this.ck.time.setAttribute('aria-label', c); } } txt(this.ck.day, lang ? `Day ${T.day}` : `${T.day}. gün`); txt(this.ck.temp, `${num(w.temp, lang, 0)}°C`);
    const night = T.hour < 6 || T.hour >= 20, s: [keyof typeof GLYPH, T2] = w.snow > .15 ? ['snow', ['Karlı', 'Snow']] : w.rain > .55 ? ['rain', ['Sağanak', 'Heavy rain']] : w.rain > .08 ? ['rain', ['Yağmurlu', 'Rain']] : w.fog > .35 ? ['fog', ['Sisli', 'Fog']] : w.cloud > .6 ? ['cloud', ['Bulutlu', 'Overcast']] : night ? ['moon', ['Açık gece', 'Clear night']] : ['sun', w.cloud > .25 ? ['Parçalı bulutlu', 'Partly cloudy'] : ['Açık', 'Clear']];
    const k = s[0] + s[1][lang]; if (k !== this.wxKey) { this.wxKey = k; this.ck.wx.replaceChildren(svg(GLYPH[s[0]])); txt(this.ck.wxt, s[1][lang]); }
    const sleep = sim.player.act === 'sleep'; show(this.ck.note, sleep); if (sleep) txt(this.ck.note, this.t(`Uyuyorsun, ${num(T.speed, 0, 0)}×`, `Asleep, ${num(T.speed, 1, 0)}×`)); cls(this.ck.pause, 'on', this.api.paused); for (const b of this.ck.sp) cls(b, 'on', !this.api.paused && !sleep && +b.dataset.v! === T.speed);
  }
  private weapon(): void {
    const { api } = this, p = api.sim.player, it = p.right, W = this.wp, la = api.lang, lf = p.left && p.left.uid !== it?.uid ? p.left : undefined; show(W.left, !!lf); if (lf) txt(W.left, this.t('Sol el: ', 'Left hand: ') + L(api, itemName(lf)) + (lf.fill !== undefined && ITEMS[lf.id]?.light ? `, ${this.t('pil', 'battery')} ${pct(lf.fill, la)}` : ''));
    cls(W.el, 'empty', !it); if (!it) { txt(W.name, this.t('Elin boş', 'Empty hands')); txt(W.sub, this.t('İtebilir, tekmeleyebilirsin', 'You can shove and stomp')); show(W.count, false); show(W.rounds, false); txt(W.res, ''); show(W.cond.el, false); show(W.warn, false); return; }
    txt(W.name, L(api, itemName(it))); show(W.cond.el, true); let c = it.cond, warn = '';
    if (isGun(it)) {
      const g = it.gun, s = gunStat(g), bad = issues(g)[0], cs = ['barrel', 'bolt', 'slide', 'trigger', 'mag', 'cylinder'].flatMap(k => g.parts[k] ? [g.parts[k].cond] : []); c = cs.length ? cs.reduce((a, b) => a + b, 0) / cs.length : it.cond;
      let loose = 0, mags = 0; const bag = [p.inv, ...Object.values(p.worn).map(x => x?.items ?? [])]; for (const l of bag) for (const x of l) { const d = ITEMS[x.id]; if (d?.ammo?.cal === s.cal) loose += x.n; else if (d?.mag?.cal === s.cal && x.fill && fits(g, x.id)) { mags++; loose += x.fill; } }
      warn = bad ? L(api, bad) : g.jam ? touch.on ? this.t('Tutukluk! Doldur’a bas', 'Jammed! Tap Reload') : this.t('Tutukluk! R ile gider', 'Jammed! Clear with R') : !g.rounds && !g.chambered ? loose ? touch.on ? this.t('Boş. Doldur’a bas', 'Empty. Tap Reload') : this.t('Boş. R ile doldur', 'Empty. Reload with R') : this.t('Boş, yedek fişek yok', 'Empty, no spare rounds') : '';
      show(W.count, true); show(W.rounds, true); this.count(W.count, g.rounds, g.chambered ? 1 : 0, s.cap); cls(W.count, 'low', g.rounds + (g.chambered ? 1 : 0) <= Math.max(1, s.cap * .2)); sty(W.rounds, '--cap', String(Math.max(1, Math.min(60, s.cap)))); sty(W.rounds, '--n', String(Math.round(g.rounds / Math.max(1, s.cap) * Math.min(60, Math.max(1, s.cap))))); cls(W.rounds, 'ch', g.chambered);
      txt(W.sub, `${L(api, MODE_N[s.modes[g.mode] ?? s.modes[0]] ?? ['Tek atış', 'Single shot'])}, ${L(api, CALS[s.cal]?.n)}`); txt(W.res, `${this.t('Yedek', 'Spare')} ${loose}${mags ? this.t(`, ${mags} şarjör`, `, ${mags} mag${mags > 1 ? 's' : ''}`) : ''}`);
    } else { const m = meleeOf(it), d = ITEMS[it.id]; show(W.count, false); show(W.rounds, false); const left = m ? Math.round(m.dur * it.cond) : 0; txt(W.sub, m ? { blade: this.t('Kesici', 'Blade'), blunt: this.t('Künt', 'Blunt'), axe: this.t('Balta', 'Axe'), spear: this.t('Mızrak', 'Spear') }[m.type] + (m.two ? this.t(', çift el', ', two-handed') : '') : it.n > 1 ? `×${it.n}` : L(api, d?.d)); txt(W.res, m ? this.t(`Yaklaşık ${left} vuruş dayanır`, `About ${left} hits left`) : ''); if (m && it.cond < .15) warn = this.t('Kırılmak üzere', 'About to break'); }
    show(W.warn, !!warn); txt(W.warn, warn); sty(W.cond.i, 'transform', `scaleX(${Math.max(0, Math.min(1, c)).toFixed(3)})`); txt(W.cond.v, pct(c, la)); cls(W.cond.el, 'low', c < .3);
  }
  private count(e: HTMLElement, n: number, ch: number, cap: number): void { const k = `${n}+${ch}/${cap}`; if (e.dataset.k === k) return; e.dataset.k = k; e.replaceChildren(h('b', null, n), h('span', null, `+${ch}`), h('small', null, `/${cap}`)); }
  private hotbar(): void {
    const { api } = this, p = api.sim.player; for (let i = 0; i < 8; i++) {
      const S = this.bar10[i], uid = p.hotbar[i], it = uid ? this.find(uid) : undefined; cls(S.el, 'on', !!it && (p.right?.uid === uid || p.left?.uid === uid)); cls(S.el, 'gone', !!uid && !it); const key = it ? `${it.uid}|${it.id}|${it.n}|${it.gun ? Object.values(it.gun.parts).map(q => q.id).join() : ''}` : uid ? 'x' : ''; if (S.key === key) continue; S.key = key;
      const nm = it ? L(api, itemName(it)) : ''; S.el.title = nm || this.t(`Boş göz. Envanterden eşya ata (${i + 1})`, `Empty slot. Assign from the inventory (${i + 1})`); attr(S.el, 'aria-label', nm || this.t(`Boş göz ${i + 1}`, `Empty slot ${i + 1}`)); txt(S.n, it && it.n > 1 ? String(it.n) : ''); let url = ''; if (it && this.iconUrl) try { url = this.iconUrl(it, 96); } catch (e) { console.info('simge', it.id, e); }
      show(S.img, !!url); if (url) S.img.src = url; txt(S.ph, it && !url ? nm.split(/[ ,]/).map(x => x[0]).join('').slice(0, 3).toLocaleUpperCase(api.lang ? 'en' : 'tr') : '');
    }
  }
  private hints(busy: boolean): void { const l = busy || this.context.isOpen ? [] : this.api.interacts(), it = l[0]; show(this.hint.el, !!it && !this.api.paused); if (!it) return; txt(this.hint.k, it.key ?? 'E'); txt(this.hint.t, L(this.api, it.label)); const n = l.length - 1 + (it.more?.length ?? 0); txt(this.hint.more, n > 0 ? touch.on ? this.t(`+${n} seçenek`, `+${n} more`) : this.t(`sağ tık: ${n} seçenek daha`, `right click: ${n} more`) : ''); }
  private learn(): void { // beceri artışı: olay yok, deneyimin farkına bak
    const p = this.api.sim.player, first = !this.skills.size; for (const s of SKILLS) { const c = p.skills[s.id]; if (!c) continue; const o = this.skills.get(s.id); this.skills.set(s.id, [c.lvl, c.xp]); if (first || !o || (o[0] === c.lvl && o[1] === c.xp)) continue; if (c.lvl < o[0]) continue; const up = c.lvl > o[0]; let add = up ? c.xp + Math.max(0, xpNeed(o[0]) - o[1]) : c.xp - o[1]; if (add <= 0) add = 0; this.gain(s.id, add, up); }
  }
  private gain(id: SkillId, xp: number, up: boolean): void {
    let g = this.gains.find(x => x.id === id); if (!g) { if (!up && this.gains.length >= 3) return; const name = h('span'), add = h('small'), bar = h('i'); g = { id, xp: 0, t: 0, up: false, name, add, bar, el: h('div', { class: 'hud-gain' }, name, add, h('div', { class: 'hud-track' }, bar)) }; this.gains.push(g); this.gainEl.append(g.el); }
    const s = this.api.sim.player.skills[id], n = SKILLS.find(x => x.id === id)!; g.xp += xp; g.t = up || g.up ? 5 : 2.6; if (up) g.up = true; cls(g.el, 'up', g.up); txt(g.name, g.up ? this.t(`${n.n[0]} ${s.lvl}. seviye`, `${n.n[1]} level ${s.lvl}`) : `${L(this.api, n.n)} ${s.lvl}`); txt(g.add, g.up ? s.pts > 0 ? this.t(touch.on ? 'Çantada Beceriler' : 'Yetenek seçebilirsin (K)', touch.on ? 'See Skills in your bag' : 'Pick a perk (K)') : '' : `+${num(g.xp, this.api.lang, g.xp < 10 ? 1 : 0)}`); sty(g.bar, 'transform', `scaleX(${Math.min(1, s.xp / xpNeed(s.lvl)).toFixed(3)})`);
  }

  // ---- olaylar ----
  onEvent(e: SimEvent): void {
    this.cursor.onEvent(e); if (e.t === 'msg') this.message(e.text, e.tone); else if (e.t === 'speech') this.say(e.text); else if (e.t === 'hurt') { this.hp.el.classList.remove('flash'); void this.hp.el.offsetWidth; this.hp.el.classList.add('flash'); }
  }
  message(text: T2, tone: 'info' | 'good' | 'bad' | 'warn' = 'info'): void { const s = L(this.api, text), old = this.slips.find(x => x.key === s); if (old) { old.n++; old.t = 4.5; old.el.classList.remove('out'); old.el.querySelector('small')!.textContent = `×${old.n}`; return; } const el = h('div', { class: 'hud-msg ' + tone }, h('span', null, s), h('small')); this.msgEl.append(el); this.slips.push({ el, t: 3.6 + s.length * .045, key: s, n: 1 }); if (this.slips.length > 4) this.slips.shift()!.el.remove(); }
  say(text: T2): void { const s = L(this.api, text); txt(this.sayEl, s); show(this.sayEl, true); this.sayT = 2.2 + s.length * .055; if (this.cursor.anchor) this.setAnchor(...this.cursor.anchor); }
}

