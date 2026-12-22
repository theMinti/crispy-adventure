// Kâğıt pafta üstündeki ekranlar: ana menü, maç kurulumu, ayarlar, yardım, künye, duraklat, maç sonu, yükleniyor.
import { FACTION, MAPS, MAP_ORDER, MODES, MODE_ORDER } from '../core/defs';
import { FACTIONS, type Difficulty, type FactionId, type MapId, type MatchConfig, type ModeId, type TimeOfDay, type Weather } from '../core/types';
import type { Settings } from '../game/controller';
import { h, mmss, css } from './dom';
import { icon } from './icons';
import { ds, HELP, KEYNAME, KEYS, nm, pick, PROSCONS, TIME, TIPS, WEATHER } from './i18n';
import { emblem, logo, trace } from './logo';
import { btn, seg, type Ctx } from './shared';
import { placeholderMap } from './topo';

const sheet = (ctx: Ctx, cls: string, ...k: (Node | null)[]) => { const e = h('section', { class: `sheet ${cls}` }, ...k); e.style.setProperty('--print', `url(${ctx.print})`); return e; };
const head = (ctx: Ctx, title: string, mid?: Node) => h('header', { class: 'sh-head' }, h('h2', null, title), mid, btn(ctx, ctx.t('back'), () => ctx.back(), 'plain'));

// ------------------------------------------------------------------ ana menü
export function mainMenu(ctx: Ctx): HTMLElement {
  const { t } = ctx, item = (ic: string, s: string, act: () => void, big = false) => h('button', { type: 'button', class: `mi${big ? ' big' : ''}`, html: `${icon(ic)}<span>${s}</span>`, onclick: () => { ctx.game.uiSound('open'); act(); }, onpointerenter: () => ctx.game.uiSound('hover') });
  const s = sheet(ctx, 'mainsheet', h('div', { class: 'lg lg-in', html: logo('', 1500) }),
    h('nav', { class: 'mnav' }, item('attackMove', t('newMatch'), () => ctx.go('setup'), true), item('sheet', t('howTo'), () => ctx.go('help')), item('build', t('settings'), () => ctx.go('settings')), item('flag', t('credits'), () => ctx.go('credits'))),
    h('p', { class: 'made' }, t('made')));
  return h('div', { class: 'scr main' }, h('div', { class: 'neat', 'aria-hidden': 'true' }), h('div', { class: 'lg lg-out', 'aria-hidden': 'true', html: logo('', 1500) }), s);
}

// ------------------------------------------------------------------ maç kurulumu
interface Cfg { mode: ModeId; map: MapId; faction: FactionId; enemies: FactionId[]; difficulty: Difficulty; attacker: boolean; weather: Weather | 'map'; time: TimeOfDay | 'map' }
const KEY = 'kulhatti.setup'; const TWO: ModeId[] = ['skirmish', 'defend'];
const DEF: Cfg = { mode: 'skirmish', map: 'steppe', faction: 'west', enemies: ['east'], difficulty: 'normal', attacker: true, weather: 'map', time: 'map' };
function load(): Cfg { try { const c = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Cfg; if (MODES[c.mode] && MAPS[c.map] && FACTION[c.faction] && Array.isArray(c.enemies) && c.enemies.length && c.enemies.every(f => FACTION[f] && f !== c.faction)) return c; } catch { /* bozuk kayıt */ } return { ...DEF, enemies: [...DEF.enemies] }; }
export function setup(ctx: Ctx): HTMLElement & { refresh?: () => void } {
  const { t, lang, game } = ctx, c = load(), save = () => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* özel mod */ } };
  const col = (cls: string, ...k: (Node | null)[]) => h('div', { class: `col ${cls}` }, ...k), lab = (s: string) => h('h3', null, s);
  // mod
  const modes = MODE_ORDER.map(m => h('button', { type: 'button', role: 'radio', class: 'row mode', onclick: () => { game.uiSound('click'); c.mode = m; if (!TWO.includes(m)) c.enemies = c.enemies.slice(0, 1); sync(); } }, h('b', null, nm(lang, MODES[m])), h('span', null, ds(lang, MODES[m]))));
  const role = h('div', { class: 'role' }, lab(t('role')), seg(ctx, t('role'), [{ v: 'a', label: t('attacker') }, { v: 'd', label: t('defender') }], c.attacker ? 'a' : 'd', v => { c.attacker = v === 'a'; save(); }));
  // harita
  const big = h('canvas', { width: 640, height: 640, 'aria-hidden': 'true' }), mapName = h('b'), mapDesc = h('span'), src = (id: MapId) => { let p = ctx.previews.get(id) ?? cache.get(id); if (!p) cache.set(id, p = placeholderMap(id)); return p; };
  const draw = (cv: HTMLCanvasElement, id: MapId) => { const s = src(id), g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, s.width, s.height, 0, 0, cv.width, cv.height); };
  const thumbs = MAP_ORDER.map(id => h('canvas', { width: 128, height: 128, 'aria-hidden': 'true' }));
  const maps = MAP_ORDER.map((m, i) => h('button', { type: 'button', role: 'radio', class: 'row map', onclick: () => { game.uiSound('click'); c.map = m; sync(); } }, thumbs[i], h('b', null, nm(lang, MAPS[m]))));
  const cond = h('div', { class: 'cond' }, h('div', null, lab(t('time')), seg(ctx, t('time'), [{ v: 'map', label: t('byMap') }, ...(['morning', 'noon', 'dusk', 'night'] as const).map(v => ({ v, label: pick(lang, TIME[v]), icon: v }))], c.time, v => { c.time = v; save(); }, 'ic')),
    h('div', null, lab(t('weather')), seg(ctx, t('weather'), [{ v: 'map', label: t('byMap') }, ...(['clear', 'overcast', 'rain', 'snow', 'dust'] as const).map(v => ({ v, label: pick(lang, WEATHER[v]), icon: v }))], c.weather, v => { c.weather = v; save(); }, 'ic')));
  // grup
  const facs = FACTIONS.map(f => h('button', { type: 'button', role: 'radio', class: `fac f-${f}`, html: `${emblem(f)}<span>${lang === 'en' ? FACTION[f].sideEn : FACTION[f].side}</span>`, onclick: () => { game.uiSound('click'); const was = c.faction; c.faction = f; c.enemies = c.enemies.map(e => e === f ? was : e).filter((e, i, a) => e !== f && a.indexOf(e) === i); sync(); } }));
  const info = h('div', { class: 'finfo' });
  const foeLab = lab(''), foes = FACTIONS.map(f => h('button', { type: 'button', class: `foe f-${f}`, html: `${emblem(f)}<span>${nm(lang, FACTION[f])}</span>${icon('check', 'ck')}`, onclick: () => {
    if (TWO.includes(c.mode)) { const has = c.enemies.includes(f); if (has && c.enemies.length === 1) { game.uiSound('error'); return; } c.enemies = has ? c.enemies.filter(e => e !== f) : [...c.enemies, f]; } else c.enemies = [f]; game.uiSound('click'); sync();
  } }));
  const diff = h('div', null, lab(t('difficulty')), seg(ctx, t('difficulty'), (['easy', 'normal', 'hard'] as const).map(v => ({ v, label: t(v) })), c.difficulty, v => { c.difficulty = v; save(); }));
  const go = h('button', { type: 'button', class: 'btn go', onclick: () => { game.uiSound('open'); const { weather, time, ...r } = c, cfg: MatchConfig = { ...r, enemies: [...c.enemies], seed: 1 + Math.floor(Math.random() * 1e6) }; if (weather !== 'map') cfg.weather = weather; if (time !== 'map') cfg.time = time; game.startMatch(cfg); } }, t('start'));
  function sync() {
    save(); const ck = (b: Element, v: boolean) => b.setAttribute('aria-checked', String(v)); modes.forEach((b, i) => ck(b, MODE_ORDER[i] === c.mode)); maps.forEach((b, i) => ck(b, MAP_ORDER[i] === c.map)); facs.forEach((b, i) => ck(b, FACTIONS[i] === c.faction));
    foes.forEach((b, i) => { b.hidden = FACTIONS[i] === c.faction; b.setAttribute('aria-pressed', String(c.enemies.includes(FACTIONS[i]))); }); role.hidden = c.mode !== 'snd'; foeLab.textContent = TWO.includes(c.mode) ? t('enemyUpTo2') : t('enemy');
    draw(big, c.map); mapName.textContent = nm(lang, MAPS[c.map]); mapDesc.textContent = ds(lang, MAPS[c.map]);
    const F = FACTION[c.faction], pc = PROSCONS[c.faction], li = (ic: string, k: string) => (p: readonly [string, string]) => `<li class="${k}">${icon(ic)}<span>${pick(lang, p)}</span></li>`; info.className = `finfo f-${c.faction}`;
    info.innerHTML = `<b>${nm(lang, F)}</b><em>${lang === 'en' ? F.mottoEn : F.motto}</em><ul aria-label="${t('strengths')}">${pc.pro.map(li('plus', 'pro')).join('')}</ul><ul aria-label="${t('weaknesses')}">${pc.con.map(li('minus', 'con')).join('')}</ul>`;
  }
  const s: HTMLElement & { refresh?: () => void } = h('div', { class: 'scr' }, sheet(ctx, 'setup', head(ctx, t('newMatch')), h('div', { class: 'cols' },
    col('c-mode', lab(t('mode')), h('div', { role: 'radiogroup', 'aria-label': t('mode'), class: 'rows' }, modes), role),
    col('c-map', lab(t('map')), h('div', { class: 'mapw' }, h('figure', { class: 'bigmap' }, big, h('figcaption', null, mapName, mapDesc)), h('div', { role: 'radiogroup', 'aria-label': t('map'), class: 'rows' }, maps)), cond),
    col('c-side', lab(t('yourSide')), h('div', { role: 'radiogroup', 'aria-label': t('yourSide'), class: 'facs' }, facs), info, foeLab, h('div', { class: 'foes' }, foes), diff, go))));
  s.refresh = () => { thumbs.forEach((cv, i) => draw(cv, MAP_ORDER[i])); sync(); }; s.refresh(); return s;
}
const cache = new Map<MapId, HTMLCanvasElement>();

// ------------------------------------------------------------------ ayarlar
export function settings(ctx: Ctx): HTMLElement {
  const { t, game } = ctx, s = game.settings, up = (p: Partial<Settings>) => game.updateSettings(p);
  const row = (label: string, c: Node) => h('div', { class: 'srow' }, h('span', null, label), c);
  const slider = (label: string, k: 'master' | 'sfx' | 'music' | 'voice' | 'shake') => { const out = h('output', null, `${Math.round(s[k] * 100)}`), i = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(s[k] * 100), 'aria-label': label }); css(i, '--v', String(s[k])); i.addEventListener('input', () => { const v = +i.value / 100; css(i, '--v', String(v)); out.textContent = i.value; up({ [k]: v }); }); i.addEventListener('change', () => game.uiSound('click')); return row(label, h('div', { class: 'sld' }, i, out)); };
  const tog = (label: string, k: 'edgeScroll' | 'grain') => row(label, seg(ctx, label, [{ v: '1', label: t('on') }, { v: '0', label: t('off') }], s[k] ? '1' : '0', v => up({ [k]: v === '1' })));
  const blk = (title: string, ...k: Node[]) => h('div', { class: 'sblk' }, h('h3', null, title), ...k);
  return h('div', { class: 'scr' }, sheet(ctx, 'orta', head(ctx, t('settings')), h('div', { class: 'sgrid' },
    blk(t('picture'), row(t('quality'), seg(ctx, t('quality'), (['low', 'medium', 'high', 'ultra'] as const).map(v => ({ v, label: t(`q_${v}`) })), s.quality, v => up({ quality: v }))), tog(t('grain'), 'grain'), slider(t('shake'), 'shake')),
    blk(t('sound'), slider(t('master'), 'master'), slider(t('sfx'), 'sfx'), slider(t('voice'), 'voice'), slider(t('music'), 'music')),
    blk(t('play'), row(t('lang'), seg(ctx, t('lang'), [{ v: 'tr', label: 'Türkçe' }, { v: 'en', label: 'English' }], s.lang, v => up({ lang: v }))), tog(t('edge'), 'edgeScroll'), row(t('bars'), seg(ctx, t('bars'), (['always', 'selected', 'damaged'] as const).map(v => ({ v, label: t(`bar_${v}`) })), s.friendlyBars, v => up({ friendlyBars: v })))))));
}

// ------------------------------------------------------------------ yardım, künye
export function help(ctx: Ctx): HTMLElement {
  const { t, lang } = ctx;
  const rules = h('div', { class: 'hblk' }, HELP.map(b => h('article', null, h('div', { class: 'hi', html: icon(b.icon) }), h('div', null, h('h3', null, pick(lang, b.h)), h('p', null, pick(lang, b.p))))));
  const keys = h('div', { class: 'keys', hidden: true }, KEYS.map(g => h('section', null, h('h3', null, pick(lang, g.h)), h('dl', null, g.rows.map(k => h('div', null, h('dt', { html: k.k.map(x => `<kbd>${KEYNAME[x] ? pick(lang, KEYNAME[x]) : x}</kbd>`).join('') }), h('dd', null, pick(lang, k.d))))))));
  const tabs = seg(ctx, t('howTo'), [{ v: 'r', label: t('tabPlay') }, { v: 'k', label: t('tabKeys') }], 'r', v => { rules.hidden = v !== 'r'; keys.hidden = v === 'r'; });
  return h('div', { class: 'scr' }, sheet(ctx, 'wide help', head(ctx, t('howTo'), tabs), h('div', { class: 'body', tabindex: 0 }, rules, keys)));
}
export function credits(ctx: Ctx): HTMLElement {
  return h('div', { class: 'scr' }, sheet(ctx, 'wide', head(ctx, ctx.t('credits')), h('p', { class: 'lead' }, ctx.t('made')), h('div', { class: 'cred', tabindex: 0, html: ctx.credits || `<p>${ctx.t('noCredits')}</p>` })));
}

// ------------------------------------------------------------------ duraklat, maç sonu, yükleniyor
export function pause(ctx: Ctx): HTMLElement {
  const { t, game } = ctx, sim = game.sim, b = [btn(ctx, t('resume'), () => { ctx.go('none'); game.setPaused(false); }, 'go'), btn(ctx, t('settings'), () => ctx.go('settings')), btn(ctx, t('howTo'), () => ctx.go('help')), btn(ctx, t('restart'), () => { ctx.go('none'); game.restart(); }), btn(ctx, t('quit'), () => game.quitToMenu())];
  return h('div', { class: 'scr' }, sheet(ctx, 'narrow', h('header', { class: 'sh-head' }, h('h2', null, t('paused'))), sim ? h('p', { class: 'lead' }, `${nm(ctx.lang, MAPS[sim.map.id])}, ${nm(ctx.lang, MODES[sim.mode.id]).toLocaleLowerCase(ctx.lang)}. ${mmss(sim.time)}`) : null, h('div', { class: 'stack' }, b)));
}
export function over(ctx: Ctx): HTMLElement {
  const { t, game, lang } = ctx, sim = game.sim; if (!sim) return h('div', { class: 'scr' });
  const me = sim.players[game.me], w = sim.mode.winner, win = w === me?.team, m = sim.mode.id, title = w < 0 ? t('draw') : win ? t('victory') : t('defeat');
  const rows = sim.players.map(p => h('tr', { class: `f-${p.faction}${p.id === game.me ? ' me' : ''}` }, h('th', { scope: 'row', html: `<div>${emblem(p.faction)}<span>${nm(lang, FACTION[p.faction])}${p.id === game.me ? ` (${t('you')})` : ''}</span></div>` }), h('td', null, String(p.kills)), h('td', null, String(p.losses)), h('td', null, String(p.built)), sim.points.length ? h('td', null, String(sim.points.filter(q => q.owner === p.id).length)) : null));
  return h('div', { class: 'scr' }, sheet(ctx, `end ${win ? 'win' : 'lose'}`, h('h2', { class: 'res' }, title), w < 0 ? null : h('p', { class: 'lead' }, t(m !== 'skirmish' ? `${win ? 'win' : 'lose'}_${m}` : win ? (sim.players.every(p => p.team === me.team || !sim.structure(p.hq)?.alive) ? 'win_skirmish' : 'win_resolve') : sim.structure(me.hq)?.alive ? 'lose_resolve' : 'lose_skirmish')),
    h('table', null, h('thead', null, h('tr', null, h('th', null, t('group')), h('th', null, t('s_kills')), h('th', null, t('s_losses')), h('th', null, t('s_built')), sim.points.length ? h('th', null, t('s_points')) : null)), h('tbody', null, rows)),
    h('footer', null, h('span', null, `${t('duration')}: ${mmss(sim.time)}`), btn(ctx, t('quit'), () => game.quitToMenu()), btn(ctx, t('again'), () => { ctx.go('none'); game.restart(); }, 'go'))));
}
export function loading(ctx: Ctx): HTMLElement & { set(p: number, s?: string): void } {
  const line = trace(0, 900, 40, 46, 26), msg = h('p', { class: 'lead' }, ctx.t('loading')), tip = pick(ctx.lang, TIPS[Math.floor(Math.random() * TIPS.length)]);
  const e = h('div', { class: 'scr load' }, sheet(ctx, 'full', h('div', { class: 'lg', html: logo() }), h('div', { class: 'prog', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, html: `<svg viewBox="0 0 900 56" aria-hidden="true"><path class="bg" d="${line}" pathLength="1"/><path class="fg" d="${line}" pathLength="1"/></svg>` }), msg, h('p', { class: 'tipline' }, tip))) as unknown as HTMLElement & { set(p: number, s?: string): void };
  const fg = e.querySelector<SVGPathElement>('.fg')!, bar = e.querySelector('.prog')!; e.set = (p, s) => { (bar as HTMLElement).style.visibility = p < 0 ? 'hidden' : ''; fg.style.strokeDashoffset = String(1 - Math.max(0, Math.min(1, p))); bar.setAttribute('aria-valuenow', String(Math.round(p * 100))); if (s) msg.textContent = s; }; e.set(0); return e;
}
