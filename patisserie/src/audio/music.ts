// VANİLYA SOKAĞI — müzik çalıcı: Composer'ın ölçülerini örneklenmiş çalgılarla zamanlar. Ruh hâli değişimi bir sonraki ölçü başında olur; her havanın bestesi kaldığı bölümden sürer.
import type { Bank } from './bank'; import { Composer, type Ev, type Mood } from './compose'; import { NOTES, PERC, type Inst } from './instruments';
const GAIN: Record<Inst, number> = { ep: 0.62, gtr: 0.62, bass: 0.56, clar: 0.6, acc: 0.52, cel: 0.6, perc: 1.25 }, WETM: Record<Inst, number> = { ep: 0.16, gtr: 0.15, bass: 0.03, clar: 0.3, acc: 0.26, cel: 0.34, perc: 0.1 };
const REL: Record<Inst, number> = { ep: 0.12, gtr: 0.16, bass: 0.05, clar: 0.045, acc: 0.055, cel: 0.35, perc: 1 };
export const musicKeys = (): string[] => [...PERC.map(p => 'p:' + p), ...(Object.keys(NOTES) as (keyof typeof NOTES)[]).flatMap(i => NOTES[i].map(n => `n:${i}:${n}`))];
export class Music {
  want: Mood | 'none' = 'none'; now: Mood | 'none' = 'none'; muted = false; private songs = new Map<Mood, Composer>(); private at = 0; private bus = new Map<string, GainNode>(); private wet: ConvolverNode | null = null; private ready = false; private k = 0;
  onBar: ((s: string) => void) | null = null;
  constructor(readonly c: BaseAudioContext, readonly bank: Bank, readonly out: AudioNode, private ir: AudioBuffer, private seed = Math.random() * 1e6 | 0) {}
  tick(): void { if (!this.ready) { if (!musicKeys().every(k => this.bank.has(k))) return; this.ready = true; } this.fill(this.c.currentTime + 0.35); }
  /** Belirtilen ana kadar ölçü zamanlar (testte çevrimdışı üretim için de kullanılır) */
  fill(until: number): void {
    const t = this.c.currentTime; if (this.muted) { this.at = 0; return; } if (this.at < t) this.at = t + 0.06; // geç kalındıysa toparla
    for (let guard = 0; this.at < until && guard < 400; guard++) {
      if (this.want !== this.now) { this.now = this.want; if (this.now !== 'none') this.songs.get(this.now)?.settle(); } if (this.now === 'none') return;
      let s = this.songs.get(this.now); if (!s) this.songs.set(this.now, s = new Composer(this.now, this.seed)); const b = s.next(), spb = 60 / (b.bpm * (1 + 0.008 * Math.sin(this.k++ * 0.37))); for (const e of b.ev) this.note(e, this.at + e.t * spb, spb); this.onBar?.(`${this.now} ${b.sec}${b.idx}`); this.at += b.beats * spb;
    }
  }
  private dest(i: Inst, pan: number): GainNode {
    const q = Math.round(pan * 10), k = i + q, h = this.bus.get(k); if (h) return h; const c = this.c, g = c.createGain(); g.gain.value = GAIN[i]; let o: AudioNode = g; if (q) { const p = c.createStereoPanner(); p.pan.value = q / 10; g.connect(p); o = p; } o.connect(this.out);
    if (!this.wet) { const w = this.wet = c.createConvolver(); w.normalize = false; w.buffer = this.ir; w.connect(this.out); } const s = c.createGain(); s.gain.value = WETM[i]; o.connect(s); s.connect(this.wet); this.bus.set(k, g); return g;
  }
  private note(e: Ev, t: number, spb: number): void {
    let key: string, rate = 1; if (e.i === 'perc') key = 'p:' + e.p; else { let best = 0, bd = 99; for (const n of NOTES[e.i]) { const d = Math.abs(n - e.n); if (d < bd) { bd = d; best = n; } } key = `n:${e.i}:${best}`; rate = 2 ** ((e.n - best) / 12); }
    const b = this.bank.get(key); if (!b) return; const c = this.c, s = c.createBufferSource(), g = c.createGain(), v = Math.max(0, e.v) ** 1.25, end = t + Math.max(0.05, e.d * spb), p = g.gain, wind = e.i === 'clar' || e.i === 'acc'; s.buffer = b; s.playbackRate.value = rate; if (wind) { p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + 0.018); } else p.setValueAtTime(v, t);
    s.connect(g); g.connect(this.dest(e.i, e.pan)); s.start(t); if (e.i !== 'perc') { p.setTargetAtTime(0, end, REL[e.i]); s.stop(end + REL[e.i] * 6); } s.onended = () => g.disconnect();
  }
}
