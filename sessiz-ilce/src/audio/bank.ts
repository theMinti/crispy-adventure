// SESSİZ İLÇE — ses bankası: reçeteleri OfflineAudioContext'te (ayrı iş parçacığı) öncelik sırasıyla, aralıklarla pişirir; varyant döndürür.
import { render, type Recipe } from './dsp';
import { GUNS } from './guns'; import { VOICES, THROATS } from './voices'; import { FOLEY } from './foley'; import { AMBIENT } from './ambient'; import { INSTRUMENTS } from './music';

interface Entry { rc: Recipe; bufs: AudioBuffer[]; asked: number; last: number; pending: number }
const MENU = ['ui_click', 'ui_open', 'ui_close', 'ui_page', 'ui_error', 'm_drone', 'm_saz3', 'm_saz2', 'm_soft0', 'm_saz4', 'm_saz1', 'm_saz5', 'm_soft1', 'm_dum'];
const FIRST = ['a_wind', 'g_9mm_m', 'g_556_m', 'g_12ga_m', 'g_9mm_m_q', 'tail_town', 'tail_room', 'st_asphalt', 'st_grass', 'st_wood', 'st_tile', 'st_dirt', 'zhit', 'hit_blunt', 'sw_light', 'sw_heavy', 'door_open', 'door_close', 'bash_wood', 'glass', 'a_room', 'heart', 'dry'];

export class Bank {
  private e = new Map<string, Entry>(); private queue: { n: string; v: number; p: number }[] = []; private busy = 0; private rest = false; private waiters: (() => void)[] = [];
  /** istenip tarifi bulunmayan adlar (tezgâh denetimi) */ unknown = new Set<string>();
  stats = { count: 0, seconds: 0, bytes: 0, failed: 0 }; readonly ok = typeof OfflineAudioContext !== 'undefined' && typeof AudioBuffer !== 'undefined';
  /** paced: acil olmayan sesler tek tek ve aralıklı pişer, oyun karesi takılmasın */
  constructor(private lanes = 3, private paced = true) { for (const s of [GUNS, VOICES, FOLEY, AMBIENT, INSTRUMENTS]) for (const n in s) this.e.set(n, { rc: s[n], bufs: [], asked: 0, last: -1, pending: 0 }); }
  names(): string[] { return [...this.e.keys()]; }
  recipe(n: string): Recipe | undefined { return this.e.get(n)?.rc; }
  /** Hazır bir varyant (üst üste aynı gelmez). Hazır değilse öne alıp null döndürür. */
  get(n: string, v = -1): AudioBuffer | null { const e = this.e.get(n); if (!e) { this.unknown.add(n); return null; } const k = e.bufs.length; if (!k || e.asked < e.rc.n) this.want(n, 9); if (!k) return null; if (v >= 0) return e.bufs[v % k]; let i = Math.floor(Math.random() * k); if (i === e.last && k > 1) i = (i + 1) % k; e.last = i; return e.bufs[i]; }
  ready(n: string): boolean { return !!this.e.get(n)?.bufs.length; }
  want(n: string, p = 0): void {
    const e = this.e.get(n); if (!e || !this.ok) return; if (e.asked >= e.rc.n) { if (e.pending && p > 0) for (const q of this.queue) if (q.n === n && q.p < p) q.p = p; return; }
    while (e.asked < e.rc.n) { const v = e.asked++; e.pending++; this.queue.push({ n, v, p: p - v * 0.5 }); } this.pump();
  }
  startMenu(): void { MENU.forEach((n, i) => this.want(n, 8 - i * 0.1)); }
  /** Oyun: çekirdek önce, kalanı boşta. Silahlar yalnız elde/çantada olunca (get/want ile) pişer. */
  startGame(): void { FIRST.forEach((n, i) => this.want(n, 6 - i * 0.05)); THROATS.forEach((_, i) => { this.want(`z_groan_${i}`, 3.2); this.want(`z_attack_${i}`, 3); this.want(`z_alert_${i}`, 3); this.want(`z_die_${i}`, 2.8); }); for (const n of this.e.keys()) if (!n.startsWith('g_')) this.want(n, 1); }
  idle(): Promise<void> { return this.busy || this.queue.length ? new Promise(r => this.waiters.push(r)) : Promise.resolve(); }
  private pump(): void {
    while (this.busy < this.lanes && this.queue.length) {
      let k = 0; for (let i = 1; i < this.queue.length; i++) if (this.queue[i].p > this.queue[k].p) k = i; const slow = this.paced && this.queue[k].p < 4.6; if (slow && (this.busy || this.rest)) return; const q = this.queue.splice(k, 1)[0], e = this.e.get(q.n)!; this.busy++;
      render(q.n, e.rc, q.v).then(b => { e.bufs.push(b); this.stats.count++; this.stats.seconds += b.duration; this.stats.bytes += b.length * b.numberOfChannels * 4; }, err => { if (this.stats.failed++ < 4) console.warn('[ses] pişirilemedi', q.n, err); }).finally(() => { this.busy--; e.pending--; if (slow) { this.rest = true; setTimeout(() => { this.rest = false; this.pump(); }, 16); } this.pump(); if (!this.busy && !this.queue.length) { const w = this.waiters; this.waiters = []; w.forEach(f => f()); } });
    }
  }
}
