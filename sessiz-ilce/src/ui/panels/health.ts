// Sağlık: muayene fişi. Numaralı yara işaretleri şemada ve listede aynıdır.
import type { BodyPart, ItemInst, MoodId, Player, SimEvent, T2, Wound } from '../../core/types';
import { ITEMS } from '../../data/items';
import { icon } from './icons';
import { carried } from './loc';
import { CENTER, PARTS_ORDER, figure, svg } from './figure';
import { MOOD_N, PART_N, WOUND_N } from './words';
import { Sig, clamp01, fill, h, head, name, num, pct, type Ctx, type View } from './util';

/** Zombi enfeksiyonu yalnız belirtiyle anlatılır; hastalıkla aynı dili kullanır, teşhis koymaz. */
const SYMPTOMS: [number, T2][] = [[.08, ['Hafif bir ürperti. Belki yorgunluktan.', 'A slight chill. Tiredness, perhaps.']], [.25, ['Ateşin var, ağzın metal tadı veriyor.', 'You have a temperature and a taste of metal.']], [.45, ['Ateş düşmüyor. Yaranın çevresinde damarlar koyulaşmış.', 'The fever holds. The veins around the wound have darkened.']], [.65, ['Işık gözünü yakıyor. Yemeğin kokusu mideni kaldırıyor.', 'Light hurts. The smell of food turns your stomach.']], [.85, ['Kendi adını hatırlamak zaman alıyor. Vaktin varsa iyi kullan.', 'It takes a while to recall your own name. Use what time you have.']]];
const bleedW = (b: number): T2 => b > .6 ? ['ağır kanıyor', 'bleeding heavily'] : b > .25 ? ['kanıyor', 'bleeding'] : b > .02 ? ['sızıyor', 'oozing'] : ['kanama yok', 'not bleeding'];
const sevW = (s: number): T2 => s > .7 ? ['ağır', 'severe'] : s > .35 ? ['orta', 'moderate'] : ['hafif', 'minor'];
type Treat = { label: T2; with: number | 'stitch' | 'splint' | 'remove'; it?: ItemInst; note?: string; dis?: T2 };

export class HealthView implements View {
  els: HTMLElement[]; private hd = h('div'); private fig = figure('pn-body-fig'); private left = h('div.pn-hl'); private right = h('div.pn-hr'); private part: BodyPart | null = null; private vit = h('div.pn-vit'); private flash = 0;
  constructor(private ctx: Ctx) {
    const box = h('div.pn-figbox', null, h('small.a'), this.fig.el as unknown as HTMLElement, h('small.b')); this.left.append(box, this.vit); this.els = [h('section.pn-panel.pn-l.pn-wide.pn-health.paper', null, this.hd, h('div.pn-two', null, this.left, this.right))];
    for (const k of PARTS_ORDER) { const e = this.fig.part[k]; e.setAttribute('tabindex', '0'); e.setAttribute('role', 'button'); const pick = () => { this.part = this.part === k ? null : k; this.render(); }; e.onclick = pick; e.onkeydown = ev => { if (ev.key === 'Enter') { pick(); ev.preventDefault(); ev.stopPropagation(); } }; }
  }
  onEvent(e: SimEvent): void { if (e.t === 'hurt') { const el = this.fig.part[e.part]; el.classList.add('hit'); clearTimeout(this.flash); this.flash = window.setTimeout(() => { for (const k of PARTS_ORDER) this.fig.part[k].classList.remove('hit'); }, 450); } }
  sig(): number { const p = this.ctx.api.sim.player, g = new Sig(); for (const w of p.wounds) g.s(w.kind + w.part).n(Math.round(w.sev * 20)).n(Math.round(w.bleed * 20)).n(Math.round(w.bandage * 20)).n(+w.stitched + +w.splint * 2 + +w.dis * 4).n(Math.round(w.infect * 20)).n(Math.floor(w.age)); for (const v of [p.hp, p.blood, p.endurance, p.hunger, p.thirst, p.fatigue, p.stress, p.sad, p.bored, p.panic, p.pain, p.sick, p.temp * 5, p.wet * 20, p.infection * 40, p.drunk]) g.n(Math.round(v)); for (const k in p.moods) g.s(k).n(p.moods[k as MoodId]!); for (const { it } of carried(p)) if (ITEMS[it.id]?.med || it.id === 'tweezers' || it.id === 'branch') g.n(it.uid).n(it.n); g.s(p.task?.name[0]); return g.v; }

  private treats(w: Wound, items: ItemInst[]): Treat[] {
    const { lang: l } = this.ctx, o: Treat[] = [], seen = new Set<string>(); const each = (f: (it: ItemInst) => boolean) => items.filter(i => f(i) && !seen.has(i.id) && seen.add(i.id)); const no = (label: T2, need: T2): Treat => ({ label, with: 'remove', dis: [`${need[0]} gerekir`, `Needs ${need[1]}`] });
    if (w.kind === 'glass' || w.kind === 'bullet') { const t = items.find(i => i.id === 'tweezers'); o.push(t ? { label: w.kind === 'glass' ? ['Camı çıkar', 'Remove glass'] : ['Kurşunu çıkar', 'Remove bullet'], with: t.uid, it: t } : no(w.kind === 'glass' ? ['Camı çıkar', 'Remove glass'] : ['Kurşunu çıkar', 'Remove bullet'], ['Cımbız', 'tweezers'])); }
    if (!w.dis && w.kind !== 'fracture') { const a = each(i => !!ITEMS[i.id].med?.disinfect); for (const i of a) o.push({ label: ['Dezenfekte et', 'Disinfect'], with: i.uid, it: i, note: pct(ITEMS[i.id].med!.disinfect!, l) }); if (!a.length) o.push(no(['Dezenfekte et', 'Disinfect'], ['Kolonya, tentürdiyot ya da rakı', 'cologne, iodine or rakı'])); }
    if (!w.stitched && (w.kind === 'deep' || w.kind === 'cut')) { const t = items.find(i => i.id === 'suture'); o.push(t ? { label: ['Dikiş at', 'Stitch'], with: 'stitch', it: t } : no(['Dikiş at', 'Stitch'], ['Dikiş seti', 'a suture kit'])); }
    if (!w.splint && w.kind === 'fracture') { const t = items.find(i => i.id === 'splint'); o.push(t ? { label: ['Atele al', 'Splint'], with: 'splint', it: t } : no(['Atele al', 'Splint'], ['Atel', 'a splint'])); }
    if (w.kind === 'burn') { const t = items.find(i => i.id === 'burncream'); if (t) o.push({ label: ['Merhem sür', 'Apply cream'], with: t.uid, it: t }); }
    if (w.bandage > 0) o.push({ label: ['Sargıyı aç', 'Remove dressing'], with: 'remove' }); else if (w.kind !== 'fracture') { const a = each(i => !!ITEMS[i.id].med?.bleed); for (const i of a) o.push({ label: ['Sar', 'Bandage'], with: i.uid, it: i, note: L2(l, ['kanama ', 'bleeding ']) + '−' + pct(ITEMS[i.id].med!.bleed!, l) }); if (!a.length) o.push(no(['Sar', 'Bandage'], ['Sargı bezi ya da bez parçası', 'a bandage or rag'])); }
    return o;
  }
  private desc(w: Wound): (HTMLElement | false)[] {
    const { L, lang: l } = this.ctx; const c = (t: T2, cls = '') => h('span', { class: cls }, L(t)); return [c(sevW(w.sev), w.sev > .7 ? 'bad' : ''), c(bleedW(w.bleed), w.bleed > .25 ? 'bad' : ''),
      w.kind === 'fracture' ? c(w.splint ? ['atelde', 'splinted'] : ['sabitlenmemiş', 'not splinted'], w.splint ? 'ok' : 'warn') : w.bandage > 0 ? c(w.bandage > .6 ? ['sargı temiz', 'clean dressing'] : w.bandage > .25 ? ['sargı kirlenmiş', 'dressing soiled'] : ['sargı pis, değiştir', 'filthy dressing, change it'], w.bandage > .6 ? 'ok' : w.bandage > .25 ? 'warn' : 'bad') : c(['sarılmamış', 'not dressed'], 'warn'), w.stitched && c(['dikişli', 'stitched'], 'ok'), w.dis && c(['dezenfekte', 'disinfected'], 'ok'),
      w.infect > .05 && c(w.infect > .6 ? ['iltihap yayılıyor', 'infection spreading'] : w.infect > .25 ? ['iltihaplı', 'infected'] : ['kızarık, sıcak', 'red and hot'], w.infect > .25 ? 'bad' : 'warn'), h('span.t', null, w.age < 1 ? L(['yeni', 'fresh']) : w.age < 48 ? `${num(w.age, 0)} ${l ? 'h ago' : 'saat önce'}` : `${num(w.age / 24, 0)} ${l ? 'days ago' : 'gün önce'}`)];
  }
  render(): void {
    const { api, L, lang: l } = this.ctx, p = api.sim.player, items = carried(p).map(c => c.it), W = p.wounds.map((w, i) => ({ w, i })); fill(this.hd, head(L(['Sağlık', 'Health']), W.length ? L([`${W.length} yara`, W.length > 1 ? `${W.length} wounds` : '1 wound']) : L(['Yara yok', 'No wounds'])));
    // şema
    const [a, , b] = [...this.left.firstElementChild!.children] as HTMLElement[]; a.textContent = L(['sağ', 'right']); b.textContent = L(['sol', 'left']); this.fig.over.textContent = ''; const per: Partial<Record<BodyPart, number>> = {};
    for (const k of PARTS_ORDER) { const e = this.fig.part[k], ws = p.wounds.filter(w => w.part === k), worst = Math.max(0, ...ws.map(w => w.sev)); const st = !ws.length ? '' : ws.some(w => w.bleed > .02 && !w.bandage) ? 'bleed' : ws.some(w => w.infect > .25) ? 'inf' : ws.every(w => w.bandage > 0 || w.splint) ? 'band' : worst > .5 ? 'hurt2' : 'hurt'; e.setAttribute('class', `pn-bp ${st}${this.part === k ? ' sel' : ''}`); e.setAttribute('aria-label', `${L(PART_N[k])}${ws.length ? ': ' + ws.map(w => L(WOUND_N[w.kind])).join(', ') : ''}`); }
    for (const { w, i } of W) { const c = CENTER[w.part], n = per[w.part] = (per[w.part] ?? 0) + 1, x = c[0] + (n % 2 ? 0 : 14), y = c[1] + (n - 1) * 13 - 6; this.fig.over.append(svg('circle', { cx: x, cy: y, r: 9.5 }), svg('text', { x, y: y + 4.2, 'text-anchor': 'middle' }, String(i + 1))); }
    this.vitals(p, l);
    // sağ sütun
    const sel = this.part, show = sel ? W.filter(x => x.w.part === sel) : [...W].sort((x, y) => y.w.bleed * 2 + y.w.sev + y.w.infect - x.w.bleed * 2 - x.w.sev - x.w.infect); const top = this.right.scrollTop, busy = !!p.task;
    const wounds = show.map(({ w, i }) => h('article.pn-wound', { class: w.bleed > .02 && !w.bandage ? 'bleed' : '' }, h('header', null, h('i.pn-wn', null, String(i + 1)), h('b', null, `${L(PART_N[w.part])}, ${L(WOUND_N[w.kind]).toLocaleLowerCase(l ? 'en' : 'tr')}`)), h('p.pn-wd', null, this.desc(w)),
      h('div.pn-tr', null, this.treats(w, items).map(t => h('button', { disabled: !!t.dis || busy, title: t.dis ? L(t.dis) : '', onclick: () => { api.cmd({ t: 'treat', wound: i, with: t.with }); this.ctx.soon(); } }, t.it && icon(t.it, 22), h('span', null, L(t.label), h('small', null, t.dis ? L(t.dis) : t.it ? name(t.it, l) + (t.note ? `, ${t.note}` : '') : ''))))) ));
    const meds: ItemInst[] = [], ids = new Set<string>(); for (const i of items) { const m = ITEMS[i.id]?.med; if (m && ITEMS[i.id].cat === 'medical' && (m.pain || m.antibiotic || m.panic || m.heals?.some(x => x === 'fatigue' || x === 'infection')) && !ids.has(i.id)) { ids.add(i.id); meds.push(i); } }
    const sym = this.symptoms(p); fill(this.right,
      sel && h('div.pn-back', null, h('b', null, L(PART_N[sel])), h('button', { onclick: () => { this.part = null; this.render(); } }, L(['Bütün vücut', 'Whole body']))),
      wounds.length ? wounds : h('p.pn-none', null, sel ? L(['Burada yara yok.', 'No wound here.']) : L(['Üstünde yara yok. Böyle kalsın.', 'No wounds on you. Keep it that way.'])),
      meds.length > 0 && [h('h4', null, L(['Yanındaki ilaçlar', 'Medicine you carry'])), h('div.pn-tr', null, meds.map(i => { const m = ITEMS[i.id].med!; const e = [m.pain && L(['ağrı ', 'pain ']) + '−' + m.pain, m.panic && L(['panik ', 'panic ']) + '−' + m.panic, m.antibiotic && L(['iltihaba karşı', 'fights infection']), m.heals?.includes('fatigue') && L(['yorgunluğa karşı', 'fights fatigue']), m.heals?.includes('infection') && L(['deneysel', 'experimental'])].filter(Boolean).join(', '); return h('button', { disabled: busy, onclick: () => { api.cmd({ t: 'use', uid: i.uid }); this.ctx.soon(); } }, icon(i, 22), h('span', null, name(i, l) + (i.n > 1 ? ` ×${i.n}` : ''), h('small', null, e))); }))],
      sym.length > 0 && [h('h4', null, L(['Belirtiler', 'Symptoms'])), sym.map(s => h('p.pn-sym.typed', null, s))], this.moods(p)); this.right.scrollTop = top;
  }
  private symptoms(p: Player): string[] {
    const { L, lang: l } = this.ctx, o: string[] = []; const lost = 100 - p.blood; if (p.temp > 37.4 || p.temp < 35.8) o.push(`${L(['Vücut ısısı', 'Body temperature'])} ${num(p.temp, 1, l)} °C`); if (lost > 12) o.push(L(lost > 45 ? ['Çok kan kaybettin. Başın dönüyor, görüşün kararıyor.', 'You have lost a lot of blood. Dizzy, vision dimming.'] : lost > 25 ? ['Kan kaybından üşüyorsun, ellerin soluk.', 'Cold from blood loss, hands pale.'] : ['Biraz kan kaybettin.', 'You have lost some blood.']));
    if (p.pain > 20) o.push(L(p.pain > 65 ? ['Ağrıdan düşünemiyorsun.', 'You cannot think for the pain.'] : p.pain > 40 ? ['Ağrı her adımda vuruyor.', 'Pain with every step.'] : ['Ağrın var, dayanılır.', 'It hurts, but you can bear it.'])); const v = Math.max(p.infection, p.sick / 100 * .4); let s: T2 | null = null; for (const [k, t] of SYMPTOMS) if (v >= k) s = t; if (s) o.push(L(s)); return o;
  }
  private vitals(p: Player, l: 0 | 1): void {
    const { L } = this.ctx; const good = (t: T2, v: number) => [t, v / 100, v < 30 ? 'bad' : v < 55 ? 'warn' : ''] as const, need = (t: T2, v: number) => [t, v / 100, v > 75 ? 'bad' : v > 50 ? 'warn' : ''] as const; const row = ([t, v, c]: readonly [T2, number, string]) => h('div', { title: pct(clamp01(v), l) }, h('span', null, L(t)), h('div.meter', { class: c }, h('i', { style: `width:${clamp01(v) * 100}%` })));
    fill(this.vit, h('h4', null, L(['Dolu olması iyi', 'Higher is better'])), [good(['Can', 'Health'], p.hp), good(['Kan', 'Blood'], p.blood), good(['Nefes', 'Breath'], p.endurance)].map(row), h('h4', null, L(['Boş olması iyi', 'Lower is better'])), [need(['Açlık', 'Hunger'], p.hunger), need(['Susuzluk', 'Thirst'], p.thirst), need(['Yorgunluk', 'Fatigue'], p.fatigue), need(['Ağrı', 'Pain'], p.pain), need(['Panik', 'Panic'], p.panic), need(['Stres', 'Stress'], p.stress), need(['Keder', 'Sadness'], p.sad), need(['Sıkıntı', 'Boredom'], p.bored), need(['Islaklık', 'Wetness'], p.wet > 1 ? p.wet : p.wet * 100)].map(row));
  }
  private moods(p: Player): (HTMLElement | false)[] {
    const { L } = this.ctx, a = Object.entries(p.moods).filter(([k, v]) => v && MOOD_N[k as MoodId]).sort((x, y) => y[1]! - x[1]!) as [MoodId, number][]; if (!a.length) return [h('h4', null, L(['Hâlin', 'How you feel'])), h('p.pn-none', null, L(['Yerinde. Böylesi az bulunur.', 'Fine. That is rare these days.']))];
    return [h('h4', null, L(['Hâlin', 'How you feel'])), h('dl.pn-moods', null, a.map(([k, v]) => { const m = MOOD_N[k], n = Math.max(1, Math.min(4, Math.round(v))); return h('div', { class: m.good ? 'good' : 'l' + n }, h('dt', null, L(m.n[n - 1]), h('i', { 'aria-hidden': 'true' }, '▮'.repeat(n))), h('dd', null, L(m.d))); }))];
  }
}
const L2 = (l: 0 | 1, t: T2) => t[l];
