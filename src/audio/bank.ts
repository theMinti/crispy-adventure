// KÜL HATTI — ses bankası: reçeteleri ses iş parçacığında (OfflineAudioContext) öncelik sırasıyla üretir, varyant döndürür.
import type { FactionId, VoiceLine } from '../core/types';
import { render, type Recipe } from './dsp';
import { RECIPES } from './recipes';
import { INSTRUMENTS } from './music';
import { LINES, voiceName, voiceRecipe } from './radio';

interface Entry { rc: Recipe; bufs: AudioBuffer[]; asked: number; last: number; pending: number }
/** Açılışta hemen üretilenler (ilk çatışmanın çekirdeği); kalanlar boşta. Sıra = öncelik. */
const CORE = ['ui_click', 'ui_hover', 'ui_open', 'ui_close', 'ui_select', 'ui_order', 'ui_error', 'ui_buy', 'ui_place'];
const MENU = ['m_drone', 'm_pno', 'm_pno_lo', 'm_pno_hi', 'm_bow', 'm_heart', 'm_metal'];
const MATCH = ['rifle_w', 'rifle_e', 'rifle_r', 'lmg', 'hmg', 'dmr', 'smg', 'coax', 'autocannon', 'cannon', 'rpg', 'atgm', 'mortar82', 'ex_frag', 'ex_he', 'ex_fpv', 'ex_at', 'hit_ground', 'hit_wall', 'hit_armor', 'snap', 'whiz', 'far_small', 'far_boom', 'l_fpv', 'l_diesel', 'l_tracks', 'l_light', 'l_truck'];

export class Bank {
  private e = new Map<string, Entry>(); private queue: { n: string; v: number; p: number }[] = []; private busy = 0; private rest = false; private waiters: (() => void)[] = [];
  /** ölçüm: üretilen tampon sayısı, toplam ses sn, ilk→son üretim süresi ms */
  stats = { count: 0, seconds: 0, bytes: 0, failed: 0 }; readonly ok = typeof OfflineAudioContext !== 'undefined';
  /** paced: acil olmayan (öncelik < 3.4) sesler tek tek ve aralıklı üretilir, oyun karesi takılmasın */
  constructor(private lanes = 3, private paced = true) {
    for (const src of [RECIPES, INSTRUMENTS]) for (const n in src) this.add(n, src[n]);
    for (const f of ['west', 'east', 'rebel'] as FactionId[]) for (const l in LINES) this.add(voiceName(f, l as VoiceLine), voiceRecipe(f, l as VoiceLine));
  }
  private add(n: string, rc: Recipe): void { this.e.set(n, { rc, bufs: [], asked: 0, last: -1, pending: 0 }); }
  names(): string[] { return [...this.e.keys()]; }
  recipe(n: string): Recipe | undefined { return this.e.get(n)?.rc; }
  /** Hazır bir varyant ver (üst üste aynı gelmez). Hazır değilse öne alıp null döndür. */
  get(n: string, v = -1): AudioBuffer | null {
    const e = this.e.get(n); if (!e) return null; if (e.asked < e.rc.n) this.want(n, 9); const k = e.bufs.length; if (!k) return null;
    if (v >= 0) return e.bufs[v % k]; let i = Math.floor(Math.random() * k); if (i === e.last && k > 1) i = (i + 1) % k; e.last = i; return e.bufs[i];
  }
  count(n: string): number { return this.e.get(n)?.bufs.length ?? 0; }
  ready(n: string): boolean { return (this.e.get(n)?.bufs.length ?? 0) > 0; }
  want(n: string, p = 0): void {
    const e = this.e.get(n); if (!e || !this.ok) return;
    if (e.asked >= e.rc.n) { if (e.pending && p > 0) for (const q of this.queue) if (q.n === n && q.p < p) q.p = p; return; }
    while (e.asked < e.rc.n) { const v = e.asked++; e.pending++; this.queue.push({ n, v, p: p - v * 0.5 }); } this.pump(); // önce her sesin ilk varyantı
  }
  startMenu(): void { CORE.forEach((n, i) => this.want(n, 8 - i * 0.01)); MENU.forEach((n, i) => this.want(n, 7 - i * 0.1)); }
  startMatch(f: FactionId): void {
    MATCH.forEach((n, i) => this.want(n, 6 - i * 0.02)); for (const l of ['ack', 'move', 'attack', 'contact'] as VoiceLine[]) this.want(voiceName(f, l), 4.5);
    for (const n in RECIPES) if (!n.startsWith('a_')) this.want(n, 2); for (const n in INSTRUMENTS) this.want(n, 3); for (const l in LINES) this.want(voiceName(f, l as VoiceLine), 1);
  }
  /** Kuyruk boşalınca çözülür (tezgâh/test için) */
  idle(): Promise<void> { return this.busy || this.queue.length ? new Promise(r => this.waiters.push(r)) : Promise.resolve(); }
  private pump(): void {
    while (this.busy < this.lanes && this.queue.length) {
      let k = 0; for (let i = 1; i < this.queue.length; i++) if (this.queue[i].p > this.queue[k].p) k = i; const slow = this.paced && this.queue[k].p < 3.4; if (slow && (this.busy || this.rest)) return; const q = this.queue.splice(k, 1)[0], e = this.e.get(q.n)!; this.busy++;
      render(q.n, e.rc, q.v).then(b => { e.bufs.push(b); this.stats.count++; this.stats.seconds += b.duration; this.stats.bytes += b.length * b.numberOfChannels * 4; }, err => { this.stats.failed++; if (this.stats.failed < 4) console.warn('[ses] üretilemedi', q.n, err); }).finally(() => { this.busy--; e.pending--; if (slow) { this.rest = true; setTimeout(() => { this.rest = false; this.pump(); }, 14); } this.pump(); if (!this.busy && !this.queue.length) { const w = this.waiters; this.waiters = []; w.forEach(f => f()); } });
    }
  }
}
