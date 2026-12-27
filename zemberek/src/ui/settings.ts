import type { ISfx } from '../core/types';
import type { Settings } from '../core/ui';
import { clamp, h } from './dom';
import { Tape } from './parts';

const KEY = 'zemberek.ayarlar';
export function loadSettings(): Settings {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; const d: Settings = { volume: .85, sfx: .7, latency: 0, quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high', reducedMotion: calm, hints: true, camera: false, mirror: true };
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (s && typeof s === 'object') { const n = (k: 'volume' | 'sfx' | 'latency', a: number, b: number) => { if (Number.isFinite(s[k])) d[k] = clamp(s[k], a, b); }; n('volume', 0, 1); n('sfx', 0, 1); n('latency', -200, 400); if (s.quality === 'low' || s.quality === 'high') d.quality = s.quality; for (const k of ['reducedMotion', 'hints', 'mirror'] as const) if (typeof s[k] === 'boolean') d[k] = s[k]; } } catch { /* depo kapalı */ }
  return d;   // kamera izni oturumluktur: her açılışta kapalı başlar
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* depo kapalı */ } }

const PERIOD = .75;
export class SettingsPanel {
  el: HTMLElement; private test = false; private next = 0; private beats: number[] = []; private taps: number[] = []; private msg = h('p', 'deneme-sonuc', { 'aria-live': 'polite' }); private toggle: HTMLButtonElement; private pad: HTMLButtonElement; private apply: HTMLButtonElement; private lamp = h('i', 'lamba'); private lat!: HTMLInputElement; private latOut!: HTMLElement; private found = 0; private n = 0;
  constructor(private s: Settings, private sfx: ISfx, private changed: () => void, camera: (on: boolean, p: (p: number, l: string) => void) => Promise<void>) {
    const range = (ad: string, k: 'volume' | 'sfx' | 'latency', min: number, max: number, step: number, f: (v: number) => string, after?: () => void) => {
      const out = h('output', '', null, f(s[k])), inp = h('input', '', { type: 'range', min, max, step }) as HTMLInputElement; inp.value = String(s[k]); const paint = () => inp.style.setProperty('--d', `${(+inp.value - min) / (max - min) * 100}%`); paint();
      inp.addEventListener('input', () => { s[k] = +inp.value; out.textContent = f(s[k]); paint(); changed(); }); if (after) inp.addEventListener('change', after); if (k === 'latency') { this.lat = inp; this.latOut = out; }
      return h('label', 'ayar kaydirma', null, h('span', '', null, ad), out, inp);
    };
    const pct = (v: number) => `%${Math.round(v * 100)}`, ms = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)} ms`;
    const sw = (ad: string, not: string, on: boolean, f: (v: boolean, i: HTMLInputElement) => void) => { const i = h('input', '', { type: 'checkbox', role: 'switch' }) as HTMLInputElement; i.checked = on; i.addEventListener('change', () => { sfx.play('ui-click', { rate: i.checked ? 1.1 : .9 }); f(i.checked, i); }); return h('label', 'ayar anahtarli', null, h('span', '', null, ad, h('small', '', null, not)), i); };
    const q = h('fieldset', 'secimler', null, h('legend', '', null, 'Görüntü niteliği')); for (const [v, ad] of [['low', 'Hafif'], ['high', 'Zengin']] as const) { const i = h('input', '', { type: 'radio', name: 'nitelik', value: v }) as HTMLInputElement; i.checked = s.quality === v; i.addEventListener('change', () => { s.quality = v; sfx.play('ui-click'); changed(); }); q.append(h('label', 'secim', null, i, h('span', '', null, h('b', '', null, ad)))); }
    this.toggle = h('button', 'dugme', { type: 'button', onclick: () => this.run(!this.test) }, 'Denemeyi başlat');
    this.pad = h('button', 'tik-alan', { type: 'button', disabled: true, 'aria-label': 'Tıkı duyunca bas' }, this.lamp, h('span', '', null, 'Tıkı duyunca bas')); this.pad.addEventListener('pointerdown', () => this.tap()); this.pad.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); this.tap(); } });
    this.apply = h('button', 'dugme ana', { type: 'button', hidden: true, onclick: () => { s.latency = this.found; this.lat.value = String(this.found); this.lat.style.setProperty('--d', `${(this.found + 200) / 600 * 100}%`); this.latOut.textContent = ms(this.found); changed(); sfx.play('wind-full'); this.run(false); this.msg.textContent = `Gecikme ${ms(this.found)} olarak ayarlandı.`; } });
    const cp = new Tape('Kamera hazırlanıyor', 'dvorak'), cm = h('p', 'kamera-durum', { role: 'status' }); cp.el.hidden = true; let job = 0;
    const cam = sw('Kamerayla oyna', 'Elini kameraya göster, bageti elin tutar. Görüntü cihazından çıkmaz.', s.camera, async (on, i) => { const id = ++job; i.disabled = on; cm.className = 'kamera-durum'; cp.set(0); cp.el.hidden = !on; cm.textContent = on ? 'Kamera izni bekleniyor' : ''; try { await camera(on, (p, l) => { if (id === job) { cp.set(p); cm.textContent = l; } }); if (id === job) { s.camera = on; cm.textContent = on ? 'Kamera hazır. Sağ elin bageti, sol elin nüansı yönetir.' : ''; } } catch (e) { if (id === job) { i.checked = s.camera = false; cm.className = 'kamera-durum hata'; cm.textContent = (e instanceof Error && e.message) || 'Kamera açılamadı. Tarayıcı iznini denetleyip yeniden dene.'; } } finally { i.disabled = false; cp.el.hidden = true; changed(); } });
    this.el = h('div', 'ayarlar', null,
      h('section', '', null, h('h2', '', null, 'Ses'), range('Orkestra', 'volume', 0, 1, .01, pct), range('Efektler', 'sfx', 0, 1, .01, pct, () => sfx.play('wind-click')), h('h2', '', null, 'Görüntü'), q, sw('Az hareket', 'Sarsıntı, parlama ve geçişleri kısar.', s.reducedMotion, v => { s.reducedMotion = v; changed(); }), sw('İpuçları', 'Çalarken kısa yönlendirmeler gösterir.', s.hints, v => { s.hints = v; changed(); })),
      h('section', '', null, h('h2', '', null, 'Zamanlama'), range('Gecikme', 'latency', -200, 400, 5, ms), h('p', 'not', null, 'Kablosuz kulaklıkta ses geç gelir. Denemeyi başlat, tıkları duydukça bas; farkı biz ölçelim.'), h('div', 'deneme', null, this.toggle, this.pad), this.msg, this.apply, h('h2', '', null, 'Kamera'), cam, cp.el, cm, sw('Ayna görüntüsü', 'Sağ elin ekranda da sağda görünür.', s.mirror, v => { s.mirror = v; changed(); })));
  }
  private run(on: boolean) { this.test = on; this.pad.disabled = !on; this.toggle.textContent = on ? 'Denemeyi bitir' : 'Denemeyi başlat'; this.taps = []; this.beats = []; this.n = 0; this.apply.hidden = true; this.next = performance.now() / 1000 + .5; this.msg.textContent = on ? 'Birkaç tık dinle, sonra her tıkta bas.' : ''; this.lamp.style.opacity = ''; if (on) this.pad.focus(); }
  private tap() {
    if (!this.test) return; const t = performance.now() / 1000; let d = 9; for (const b of this.beats) if (Math.abs(t - b - .08) < Math.abs(d - .08)) d = t - b; if (Math.abs(d) > .42) return; this.taps.push(d * 1000); if (this.taps.length > 12) this.taps.shift();
    const k = this.taps.length; if (k < 6) { this.msg.textContent = `${6 - k} vuruş daha`; return; } const a = [...this.taps].sort((x, y) => x - y), m = a.slice(1, -1); this.found = clamp(Math.round(m.reduce((x, y) => x + y, 0) / m.length / 5) * 5, -200, 400); const yay = m[m.length - 1] - m[0];
    this.msg.textContent = yay > 130 ? 'Vuruşların dağınık, biraz daha sürdür.' : `Ortalama fark ${this.found} ms.`; this.apply.hidden = yay > 130; this.apply.textContent = `${this.found} ms olarak ayarla`;
  }
  update() {
    if (!this.test) return; const t = performance.now() / 1000; if (t - this.next > 1) this.next = t + .1;
    while (this.next - t < .12) { this.sfx.play('wind-click', { delay: Math.max(0, this.next - t), rate: this.n % 4 ? 1 : 1.35 }); this.beats.push(this.next); if (this.beats.length > 6) this.beats.shift(); this.next += PERIOD; this.n++; }
    const L = this.s.latency / 1000; let a = 9; for (const b of this.beats) { const d = t - b - L; if (d >= 0 && d < a) a = d; } const o = Math.max(.12, 1 - a * 5).toFixed(2); if (this.lamp.style.opacity !== o) this.lamp.style.opacity = o;
  }
  dispose() { this.test = false; }
}
