// Menü kabuğu: ana menü, duraklat, ayarlar, ölüm tutanağı, künye, tuşlar, yükleniyor. Yeni oyun formu newgame.ts'te.
import type { GameApi, Settings, T2 } from '../../core/types';
import { OCCS, SKILLS } from '../../data/skills';
import { L, applyScale, clock, h, num, pct, put, type Kid } from './dom';
import { NewGameForm } from './newgame';
import { SIGN_H, SIGN_W, drawSign } from './sign';
import { keyTable } from './text';
import { touch } from '../../core/touch';
export type MenuKind = 'main' | 'new' | 'pause' | 'settings' | 'dead' | 'credits' | 'load' | 'help';
const CREDITS = import.meta.glob('../../../docs/credits/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const CREDIT_N: Record<string, T2> = { terrain: ['Zemin', 'Terrain'], buildings: ['Binalar', 'Buildings'], interior: ['İç mekân', 'Interiors'], street: ['Sokak', 'Street'], foliage: ['Bitki örtüsü', 'Foliage'], characters: ['Karakterler', 'Characters'], weapons: ['Silahlar', 'Weapons'], fx: ['Efektler', 'Effects'], light: ['Işık', 'Light'], post: ['Son işlem ve hava', 'Post and weather'], audio: ['Ses ve müzik', 'Sound and music'], hud: ['Menüler', 'Menus'], panels: ['Paneller', 'Panels'], bench: ['Silah tezgâhı', 'Weapon bench'], icons: ['Simgeler', 'Icons'], world: ['İlçe haritası', 'District map'] };

export class Menus {
  current: string | null = null; readonly el: HTMLElement; /** arayüz sesi bağlamak için */ onUi?: (k: 'open' | 'close' | 'click' | 'error' | 'page') => void;
  private back: MenuKind | null = null; private form?: NewGameForm; private signRun = 0;
  constructor(root: HTMLElement, private api: GameApi) {
    this.el = h('div', { class: 'si hud-menus', hidden: true }); root.append(this.el);
    addEventListener('keydown', e => this.key(e), true); addEventListener('resize', () => { if (this.current) { applyScale(this.el, api.settings.uiScale); if (this.current === 'main') this.sign(); this.form?.resize(); } });
    for (const t of ['keydown', 'keyup'] as const) this.el.addEventListener(t, e => e.stopPropagation());
    this.el.addEventListener('contextmenu', e => e.preventDefault());
  }
  show(k: MenuKind | null): void {
    const was = this.current as MenuKind | null; if ((k === 'settings' || k === 'credits' || k === 'help') && was && was !== k && !['settings', 'credits', 'help', 'load'].includes(was)) this.back = was;
    if (was === 'new' && k !== 'new') this.form?.leave(); if (was !== k) this.onUi?.(k ? 'open' : 'close'); this.current = k; this.render(true);
  }
  /** Her karede çağrılabilir (canlı portre). Çağrılmazsa form kendi döngüsünü kurar. */
  private render(focus = false): void {
    const k = this.current as MenuKind | null; this.el.hidden = !k; this.el.replaceChildren(); this.el.className = `si hud-menus hud-m-${k}`; if (!k) return; applyScale(this.el, this.api.settings.uiScale); this.el.lang = this.api.lang ? 'en' : 'tr';
    const v = k === 'main' ? this.main() : k === 'pause' ? this.pause() : k === 'settings' ? this.settings() : k === 'credits' ? this.credits() : k === 'help' ? this.help() : k === 'dead' ? this.dead() : k === 'load' ? this.load() : this.newGame(); this.el.append(...v);
    if (k === 'main') this.sign(); if (k === 'new') this.form!.enter(); if (focus) requestAnimationFrame(() => this.el.querySelector<HTMLElement>('[data-first]')?.focus({ focusVisible: false } as FocusOptions));
  }
  private t(tr: string, en: string): string { return this.api.lang ? en : tr; }
  private go(k: MenuKind | null): void { this.onUi?.('click'); this.show(k); }
  private goBack(): void { this.go(this.back ?? 'main'); }
  private resume(): void { this.show(null); this.api.setPaused(false); }
  private key(e: KeyboardEvent): void {
    const k = this.current; if (!k) return; const typing = e.target instanceof HTMLInputElement && e.target.type === 'text';
    if (e.key === 'Escape') { if (typing) (e.target as HTMLElement).blur(); else if (k === 'pause') this.resume(); else if (k === 'new') this.form!.escape() || this.go('main'); else if (['settings', 'credits', 'help'].includes(k)) this.goBack(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ['main', 'pause', 'dead'].includes(k)) { const b = [...this.el.querySelectorAll<HTMLElement>('.hud-row:not(:disabled)')], i = b.indexOf(document.activeElement as HTMLElement); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus(); e.preventDefault(); }
    if (!this.el.contains(e.target as Node) && !e.ctrlKey && !e.metaKey && !/^F\d+$/.test(e.key)) e.stopPropagation(); // menü açıkken tuşlar oyuna geçmesin
  }
  private row(label: string, on: () => void, o: { first?: boolean; dis?: boolean; note?: string } = {}): HTMLElement { return h('button', { class: 'hud-row', type: 'button', disabled: o.dis, 'data-first': o.first, onclick: on }, h('span', null, label), o.note && h('small', null, o.note)); }
  private sheet(title: string, cls: string, body: Kid[], foot: Kid[] = []): HTMLElement { return h('section', { class: `paper hud-sheet ${cls}`, role: 'dialog', 'aria-label': title }, h('header', { class: 'hud-sheet-h' }, h('h2', null, title)), h('div', { class: 'hud-sheet-b' }, ...body), h('footer', { class: 'hud-sheet-f' }, ...foot, h('button', { class: 'btn', type: 'button', 'data-first': true, onclick: () => this.goBack() }, this.t('Geri dön', 'Go back')))); }

  private keysN(): string { return touch.on ? this.t('Kumanda', 'Controls') : this.t('Tuşlar', 'Controls'); }
  /** Telefonda tam ekran (tarayıcı izin veriyorsa); ekranı yatay kilitlemeyi de dener */
  private full(): Kid { return touch.on && document.fullscreenEnabled && this.row(document.fullscreenElement ? this.t('Tam ekrandan çık', 'Leave full screen') : this.t('Tam ekran', 'Full screen'), () => { const d = document, on = !d.fullscreenElement; (on ? d.documentElement.requestFullscreen({ navigationUI: 'hide' }) : d.exitFullscreen()).then(() => { if (on) (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => { }); this.render(); }).catch(() => { }); }); }

  // ---- ana menü ----
  private main(): Node[] {
    const { api } = this, save = api.hasSave(), lang = (l: 0 | 1, s: string, full: string) => h('button', { class: 'btn' + (api.lang === l ? ' on' : ''), type: 'button', 'aria-pressed': api.lang === l ? 'true' : 'false', title: full, onclick: () => { api.setSettings({ lang: l }); this.onUi?.('click'); this.render(); } }, s);
    return [h('div', { class: 'hud-post' },
      h('i', { class: 'hud-pole' }), h('i', { class: 'hud-pole r' }),
      h('h1', { class: 'hud-sign', 'aria-label': 'SESSİZ İLÇE' }, h('canvas', { 'aria-hidden': 'true' })),
      h('nav', { class: 'paper hud-notice' },
        h('p', { class: 'hud-lead' }, this.t('Ses ölüleri çeker. Sessiz kal.', 'Sound draws the dead. Stay quiet.')),
        save && this.row(this.t('Devam et', 'Continue'), () => this.cont(), { first: true }),
        this.row(this.t('Yeni oyun', 'New game'), () => this.go('new'), { first: !save }),
        this.row(this.t('Ayarlar', 'Settings'), () => this.go('settings')), this.row(this.keysN(), () => this.go('help')), this.full(), this.row(this.t('Künye', 'Credits'), () => this.go('credits')),
        h('div', { class: 'hud-lang' }, lang(0, 'Türkçe', 'Türkçe'), lang(1, 'English', 'English')), this.diag()))];
  }
  private diag(): Node | null { const d = this.api.diag?.(); return d ? h('p', { class: 'hud-diag' }, d) : null; }
  private sign(): void { const c = this.el.querySelector<HTMLCanvasElement>('.hud-sign canvas'); if (!c) return; const run = ++this.signRun; const s = c.getBoundingClientRect().width / SIGN_W || 1; c.style.aspectRatio = `${SIGN_W}/${SIGN_H}`; const tmp = document.createElement('canvas'); void drawSign(tmp, s, this.api.lang, this.api.hasSave() ? 1 : 0).then(() => { if (run !== this.signRun || !c.isConnected) return; c.width = tmp.width; c.height = tmp.height; c.getContext('2d')!.drawImage(tmp, 0, 0); c.classList.add('in'); this.el.dataset.sign = '1'; }); }
  private cont(): void { this.busy(() => { if (!this.api.load()) { this.show('main'); this.el.querySelector('.hud-lead')!.replaceChildren(h('span', { class: 'tape red' }, this.t('Kayıt açılamadı. Yeni oyun başlat.', 'The save could not be opened. Start a new game.'))); this.onUi?.('error'); } else if (this.current === 'load') this.show(null); }); }
  /** Yükleniyor ekranını boyat, sonra ağır işi yap. */
  private busy(f: () => void): void { this.show('load'); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(f, 30))); }

  // ---- yeni oyun ----
  private newGame(): Node[] { this.form ??= new NewGameForm(this.api, { cancel: () => this.go('main'), start: g => this.busy(() => { try { this.api.newGame(g); if (this.current === 'load') this.show(null); } catch (e) { console.error('yeni oyun', e); this.show('new'); this.onUi?.('error'); } }), ui: k => this.onUi?.(k) }); return [this.form.build()]; }

  // ---- duraklat ----
  private pause(): Node[] {
    const { api } = this, p = api.sim.player, save = this.row(this.t('Kaydet', 'Save'), () => { api.save(); this.onUi?.('click'); save.querySelector('small')?.remove(); save.append(h('small', null, this.t('Kaydedildi', 'Saved'))); });
    return [h('nav', { class: 'paper hud-notice hud-pause' }, h('h2', null, this.t('Duraklatıldı', 'Paused')), h('p', { class: 'hud-lead' }, `${p.name}, ${this.t(`${api.sim.time.day}. gün`, `day ${api.sim.time.day}`)} ${clock(api.sim.time.hour, api.lang)}`),
      this.row(this.t('Oyuna dön', 'Resume'), () => this.resume(), { first: true, note: touch.on ? '' : 'Esc' }), save, this.row(this.t('Ayarlar', 'Settings'), () => this.go('settings')), this.row(this.keysN(), () => this.go('help')), this.full(),
      this.row(this.t('Kaydet ve ana menüye dön', 'Save and quit to menu'), () => { api.save(); api.quit(); if (this.current === 'pause') this.go('main'); }), this.diag())];
  }

  // ---- ayarlar ----
  private settings(): Node[] {
    const { api } = this, s = api.settings, set = (o: Partial<Settings>) => api.setSettings(o), T = (a: string, b: string) => this.t(a, b);
    const slider = (k: 'master' | 'sfx' | 'ambience' | 'music' | 'shake' | 'gore' | 'grain' | 'uiScale', name: string, min = 0, max = 1, step = .05, late = false) => { const o = h('output', null, pct(s[k], api.lang)); const i = h('input', { type: 'range', class: 'hud-range', min, max, step, value: s[k], 'aria-label': name, style: `--p:${(s[k] - min) / (max - min)}` }); i.oninput = () => { i.style.setProperty('--p', String((+i.value - min) / (max - min))); o.textContent = pct(+i.value, api.lang); if (!late) set({ [k]: +i.value }); }; if (late) i.onchange = () => { set({ [k]: +i.value }); applyScale(this.el, +i.value); }; return h('label', { class: 'hud-opt' }, h('span', null, name), i, o); };
    const seg = (name: string, cur: unknown, opts: [unknown, string][], on: (v: never) => void) => h('div', { class: 'hud-opt wide', role: 'group', 'aria-label': name }, h('span', null, name), h('div', { class: 'hud-seg' }, ...opts.map(([v, n]) => { const b = h('button', { class: 'btn' + (v === cur ? ' on' : ''), type: 'button', 'aria-pressed': String(v === cur) }, n); b.onclick = () => { for (const x of b.parentElement!.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); } on(v as never); this.onUi?.('click'); }; return b; })));
    const yn = (k: 'fps' | 'edgePan', name: string) => seg(name, s[k], [[true, T('Açık', 'On')], [false, T('Kapalı', 'Off')]], v => set({ [k]: v }));
    return [this.sheet(T('Ayarlar', 'Settings'), 'hud-settings', [
      h('div', { class: 'hud-col' }, h('h3', null, T('Görüntü', 'Display')), seg(T('Kalite', 'Quality'), s.quality, [['low', T('Düşük', 'Low')], ['medium', T('Orta', 'Medium')], ['high', T('Yüksek', 'High')], ['ultra', T('Azami', 'Ultra')]], v => set({ quality: v })), seg(T('Piksel dokusu', 'Pixel texture'), String(s.pixel ?? 1) as '0' | '1' | '2', [['0', T('Kapalı', 'Off')], ['1', T('İnce', 'Fine')], ['2', T('Kalın', 'Coarse')]], v => set({ pixel: +v as 0 | 1 | 2 })), slider('uiScale', T('Arayüz boyutu', 'Interface size'), .8, 1.4, .05, true), slider('grain', T('Film greni', 'Film grain')), slider('shake', T('Kamera sarsıntısı', 'Camera shake')), slider('gore', T('Kan miktarı', 'Blood')), yn('fps', T('Kare hızını göster', 'Show frame rate'))),
      h('div', { class: 'hud-col' }, h('h3', null, T('Ses', 'Sound')), slider('master', T('Ana ses', 'Master')), slider('sfx', T('Efektler', 'Effects')), slider('ambience', T('Ortam', 'Ambience')), slider('music', T('Müzik', 'Music')), h('h3', null, T('Oynanış', 'Play')), touch.on ? seg(T('Kumanda düzeni', 'Control layout'), !!s.lefty, [[false, T('Sağ elle vur', 'Right-handed')], [true, T('Sol elle vur', 'Left-handed')]], v => set({ lefty: v })) : yn('edgePan', T('Kenara gelince kamerayı kaydır', 'Pan at screen edges')), seg(T('Dil', 'Language'), api.lang, [[0, 'Türkçe'], [1, 'English']], v => { set({ lang: v }); this.render(); }))])];
  }

  // ---- ölüm tutanağı ----
  private dead(): Node[] {
    const { api } = this, p = api.sim.player, w = api.sim.world, tm = api.sim.time, T = (a: string, b: string) => this.t(a, b), z = w.zones.find(q => q.kind !== 'road' && p.x >= q.x0 && p.x < q.x1 && p.z >= q.z0 && p.z < q.z1), b = w.buildings[p.inBld], occ = OCCS.find(o => o.id === p.occ);
    const where = [b?.name && L(api, b.name), z && L(api, z.name)].filter(Boolean).join(', ') || T('Karaçam', 'Karaçam'), days = Math.max(p.days, 0), top = SKILLS.map(s => [s, p.skills[s.id]?.lvl ?? 0] as const).filter(x => x[1] > 0).sort((a, c) => c[1] - a[1]).slice(0, 5), perma = !!(api.sim.opts.permadeath ?? 1), can = !perma && api.hasSave();
    const f = (n: string, v: Kid, c = '') => h('div', { class: 'hud-field ' + c }, h('dt', null, n), h('dd', { class: 'typed' }, v));
    return [h('section', { class: 'paper hud-sheet hud-dead', role: 'dialog', 'aria-label': T('Karantina tutanağı', 'Quarantine record') },
      h('header', { class: 'hud-sheet-h' }, h('h2', null, T('Karantina tutanağı', 'Quarantine record')), h('span', { class: 'typed' }, T(`Kayıt ${w.seed}`, `File ${w.seed}`))),
      h('div', { class: 'hud-sheet-b' }, h('dl', null, f(T('Adı soyadı', 'Name'), p.name), f(T('Mesleği', 'Occupation'), L(api, occ?.n) || '—'), f(T('Ölüm nedeni', 'Cause of death'), L(api, p.deadCause) || T('Bilinmiyor', 'Unknown'), 'wide big'), f(T('Bulunduğu yer', 'Found at'), where), f(T('Saat', 'Time'), clock(tm.hour, api.lang)), f(T('Hayatta kaldığı süre', 'Survived'), T(`${num(days, 0)} gün`, days === 1 ? '1 day' : `${num(days, 1)} days`), 'big'), f(T('Öldürdüğü zombi', 'Zombies killed'), String(p.kills), 'big')),
        h('h3', null, T('En iyi bildiği işler', 'What they knew best')), top.length ? h('ul', { class: 'hud-best' }, ...top.map(([s, l]) => h('li', null, h('span', null, L(api, s.n)), pips(l), h('b', null, l)))) : h('p', null, T('Bir şey öğrenmeye vakti olmadı.', 'There was no time to learn anything.')),
        h('p', { class: 'typed hud-pop' }, T('İlçe nüfusu: ', 'District population: '), h('s', null, '1'), ' 0'), h('div', { class: 'hud-stamp', 'aria-hidden': 'true' }, h('b', null, T('KAYIT KAPANDI', 'FILE CLOSED')), h('span', null, T('Karaçam Karantina Bürosu', 'Karaçam Quarantine Office')))),
      h('footer', { class: 'hud-sheet-f' }, h('button', { class: 'btn', type: 'button', onclick: () => { api.quit(); if (this.current === 'dead') this.go('main'); } }, T('Ana menüye dön', 'Main menu')), can && h('button', { class: 'btn', type: 'button', onclick: () => this.cont() }, T('Son kaydı aç', 'Load last save')), h('button', { class: 'btn main', type: 'button', 'data-first': true, onclick: () => this.go('new') }, T('Yeni karakterle başla', 'Start a new character'))))];
  }

  // ---- künye ----
  private credits(): Node[] {
    const T = (a: string, b: string) => this.t(a, b), body: Kid[] = [h('p', { class: 'hud-lead' }, T('Ticari olmayan bir demo. Kod, modeller, sesler ve arayüz Claude ile yapıldı. Aşağıdakiler başkalarının emeğidir.', 'A non-commercial demo. Code, models, sound and interface were made with Claude. The work below belongs to others.'), ' ', h('a', { href: 'licenses/third-party.txt', target: '_blank', rel: 'noopener' }, T('Lisans metinleri', 'Licence texts'))),
      h('h3', null, T('Altyapı', 'Foundations')), table([['three.js', 'https://threejs.org', 'three.js authors', 'MIT', ''], ['N8AO', 'https://github.com/N8python/n8ao', 'N8python', 'CC0', ''], ['postprocessing', 'https://github.com/pmndrs/postprocessing', 'Raoul van Rüschen', 'Zlib', ''], ['Archivo Narrow, Archivo Black', 'https://fonts.google.com/?query=Archivo', 'Omnibus-Type', 'OFL 1.1', ''], ['PT Sans', 'https://fonts.google.com/specimen/PT+Sans', 'ParaType', 'OFL 1.1', '']], T)];
    for (const path of Object.keys(CREDITS).sort()) { const id = path.split('/').pop()!.replace('.md', ''), rows = parseTable(CREDITS[path]); if (rows.length) body.push(h('h3', null, CREDIT_N[id] ? L(this.api, CREDIT_N[id]) : id), table(rows, T)); }
    return [this.sheet(T('Künye', 'Credits'), 'hud-credits', body)];
  }

  // ---- tuşlar ----
  private help(): Node[] {
    const { api } = this; return [this.sheet(this.keysN(), 'hud-help', keyTable().map(g => h('div', { class: 'hud-col' }, h('h3', null, L(api, g.g)), ...g.rows.map(([k, n]) => h('div', { class: 'hud-key' }, h('span', null, ...k.map((x, i) => [i && k[0] === '1' ? h('i', null, '–') : null, h('kbd', null, typeof x === 'string' ? x : L(api, x))]).flat().filter(Boolean) as Node[]), h('em', null, L(api, n)))))))];
  }
  private load(): Node[] { return [h('div', { class: 'hud-load', role: 'status' }, h('span', { class: 'tape' }, this.t('Karaçam hazırlanıyor', 'Preparing Karaçam')), h('p', null, this.t('Kapıları kapalı tut. Koşma.', 'Keep doors shut. Do not run.')))]; }
}
export const pips = (l: number, max = 10): HTMLElement => h('span', { class: 'hud-pips', 'aria-label': String(l), style: `--n:${l};--m:${max}` });
/** Markdown tablosundaki satırları ayıkla (başlık ve ayraç hariç). */
export function parseTable(md: string): string[][] { const rows = md.split('\n').filter(l => /^\s*\|/.test(l)).map(l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim())); const out: string[][] = []; rows.forEach((r, i) => { if (r.every(c => /^:?-+:?$/.test(c)) || rows[i + 1]?.every(c => /^:?-+:?$/.test(c))) return; out.push(r); }); return out; }
function rich(s: string): Node[] { // [metin](url), çıplak url, `kod` ve ** ** — HTML üretmeden
  const out: Node[] = []; let last = 0; for (const m of s.matchAll(/\[([^\]]+)\]\((https?:[^)\s]+)\)|(https?:\/\/[^\s,;)<>]+)/g)) { if (m.index > last) out.push(document.createTextNode(clean(s.slice(last, m.index)))); const u = m[2] ?? m[3]; out.push(h('a', { href: u, target: '_blank', rel: 'noreferrer' }, clean(m[1] ?? u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')))); last = m.index + m[0].length; } if (last < s.length) out.push(document.createTextNode(clean(s.slice(last)))); return out;
}
const clean = (s: string) => s.replace(/[`*]|<\/?[a-z]+>/g, '').replace(/[<>]/g, '');
function table(rows: string[][], T: (a: string, b: string) => string): HTMLElement { return h('table', { class: 'hud-table' }, h('thead', null, h('tr', null, ...[T('Ne', 'What'), T('Kaynak', 'Source'), T('Yazar', 'Author'), T('Lisans', 'Licence')].map(x => h('th', null, x)))), h('tbody', null, ...rows.map(r => { const tr = h('tr'); for (let i = 0; i < 4; i++) { const td = h('td'); put(td, ...rich(r[i] ?? '')); tr.append(td); } return tr; }))); }

