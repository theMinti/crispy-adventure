// KÜL HATTI — üretken müzik. Enstrümanlar bankada önceden (salon yankısı içine pişirilmiş) üretilir; parça look-ahead zamanlayıcıyla çalınır.
// Motif, armoni ve ritimler bu oyun için yazıldı. Ton merkezi Re; b2 ve #4 renkleri (Re–La–Sol#–Fa–Mib–Re).
import { impulse, rng, type Kit, type Recipe } from './dsp';
import type { Bank } from './bank';

export type MusicState = 'menu' | 'calm' | 'tension' | 'combat' | 'victory' | 'defeat' | 'none';

let HALL: AudioBuffer | null = null; const hall = () => (HALL ??= impulse('hall'));
/** Uyumsuz telli, iki teli birbirinden kaymış eski piyano */
const piano = (f0: number): Recipe => ({ dur: 5, n: 1, ch: 2, peak: 0.8, build: k => {
  const out = k.reverb(hall(), 0.5), lp = k.filter('lowpass', Math.min(5200, f0 * 14), 0.5, out), B = 0.0011;
  for (let n = 1; n <= 9; n++) { const f = f0 * n * Math.sqrt(1 + B * n * n); if (f > 9000) break; const d = 4.2 / Math.pow(n, 0.75) * Math.pow(220 / f0, 0.35), g = 0.5 / Math.pow(n, 1.15) * (n % 7 === 0 ? 0.3 : 1); k.tone({ f: f * 1.0032, d, g, a: 0.003, to: lp }); k.tone({ f: f * 0.9961, d: d * 0.85, g: g * 0.8, a: 0.004, to: lp }); }
  k.noise({ d: 0.05, g: 0.22, type: 'bandpass', f: f0 * 5, q: 0.8, to: out }); k.tone({ f: 92, f1: 60, d: 0.1, g: 0.25, to: out });
} });
export const INSTRUMENTS: Record<string, Recipe> = {
  m_pno_lo: piano(110), m_pno: piano(293.66), m_pno_hi: piano(587.33),
  m_bow: { dur: 6.5, n: 1, ch: 2, peak: 0.8, build: k => { // yaylı metal/tel: yavaş kabaran, burun sesli
    const out = k.reverb(hall(), 0.7), am = k.gain(0, out); am.gain.linearRampToValueAtTime(1, 2.1); am.gain.setValueAtTime(1, 3); am.gain.setTargetAtTime(0, 3, 0.55); const bp = k.filter('peaking', 1250, 1.2, k.filter('lowpass', 1900, 0.7, am), 7);
    for (const [m, g] of [[1, 0.3], [1.0045, 0.26], [0.9957, 0.26], [2.003, 0.1]]) { const o = k.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 146.83 * m; k.wander(o.frequency, 0.6, 4); o.connect(k.gain(g, bp)); o.start(); } k.noise({ a: 2, h: 1, d: 2, g: 0.05, type: 'bandpass', f: 2400, q: 1, to: am }); } },
  m_drone: { dur: 9, n: 1, ch: 2, loop: 2, peak: 0.75, build: k => { // 73.4 Hz kök + beşli gölgesi; süzgeç yavaş nefes alır
    for (let s = 0; s < 2; s++) { const p = k.c.createStereoPanner(); p.pan.value = s ? 0.55 : -0.55; p.connect(k.out); const lp = k.filter('lowpass', 300, 2, p); k.wander(lp.frequency, 85, 0.25); for (const [m, g] of [[1, 0.5], [s ? 1.0035 : 0.9965, 0.4], [1.5, 0.14], [2.003, 0.1]]) { const o = k.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 73.416 * m; o.connect(k.gain(g, lp)); o.start(); } }
    const s = k.c.createOscillator(); s.frequency.value = 36.708; s.connect(k.gain(0.42)); s.start(); const a = k.gain(0.05); k.wander(a.gain, 0.035, 0.4); k.src('pink').connect(k.filter('bandpass', 700, 1.2, a)); } },
  m_pluck: { dur: 1.1, n: 3, build: k => { const o = k.drive(1.6), lp = k.filter('lowpass', 1500, 2, o); lp.frequency.setValueAtTime(k.j(1700), 0); lp.frequency.exponentialRampToValueAtTime(190, 0.28); k.tone({ type: 'sawtooth', f: 73.416, d: 0.75, g: 0.6, to: lp }); k.tone({ type: 'square', f: 73.7, d: 0.4, g: 0.25, to: lp }); k.tone({ f: 73.416, d: 0.9, g: 0.5, to: o }); k.noise({ d: 0.012, g: 0.4, type: 'bandpass', f: 1800, q: 1, to: o }); } },
  m_drum: { dur: 1.5, n: 3, ch: 2, peak: 0.9, build: k => { const out = k.reverb(hall(), 0.3), o = k.drive(2, out); k.tone({ f: k.j(104, 0.04), f1: 46, ft: 0.09, d: 0.85, g: 1.2, to: o }); k.tone({ f: 171, f1: 118, d: 0.2, g: 0.4, to: o }); k.noise({ n: 'pink', d: 0.09, g: 0.9, f: 1300, f1: 260, to: o }); } },
  m_tom: { dur: 0.9, n: 3, ch: 2, peak: 0.8, build: k => { const out = k.reverb(hall(), 0.26); k.tone({ f: k.j(188, 0.05), f1: 112, ft: 0.05, d: 0.3, g: 1, to: out }); k.tone({ f: 296, d: 0.1, g: 0.3, to: out }); k.noise({ d: 0.03, g: 0.7, type: 'bandpass', f: 1100, q: 0.8, to: out }); } },
  m_snare: { dur: 0.9, n: 3, ch: 2, peak: 0.7, build: k => { const out = k.reverb(hall(), 0.28); const o = k.drive(1.8, out); k.noise({ a: 0.002, h: 0.012, d: 0.3, g: 0.7, type: 'bandpass', f: k.j(2400), q: 0.5, to: o }); k.noise({ n: 'pink', d: 0.13, g: 1.4, type: 'bandpass', f: 420, q: 1, to: o }); k.tone({ f: 215, f1: 160, d: 0.1, g: 0.5, to: o }); } },
  m_metal: { dur: 3, n: 3, ch: 2, peak: 0.7, build: k => { const out = k.reverb(hall(), 0.5); k.metal(0, k.range(290, 520), 1.6, 0.5, [1, 1.483, 2.137, 2.94, 4.21, 5.73], out); k.noise({ d: 0.02, g: 0.5, type: 'bandpass', f: 2600, q: 1, to: out }); } },
  m_tick: { dur: 0.12, n: 3, peak: 0.6, build: k => { k.noise({ d: 0.014, g: 1, type: 'bandpass', f: k.j(5200), q: 2 }); k.metal(0, k.j(3300), 0.03, 0.3, [1, 1.47]); } },
  m_heart: { dur: 0.7, n: 1, build: k => { k.tone({ f: 66, f1: 38, d: 0.2, g: 1, a: 0.008 }); k.tone({ t: 0.21, f: 58, f1: 36, d: 0.22, g: 0.7, a: 0.008 }); } },
  m_swell: { dur: 4.4, n: 1, ch: 2, peak: 0.8, build: k => { const out = k.reverb(hall(), 0.4); k.noise({ n: 'pink', a: 3.6, d: 0.3, g: 0.9, type: 'bandpass', f: 220, f1: 1700, ft: 3.6, q: 1, to: out }); for (const f of [73.4, 77.8, 110]) k.tone({ type: 'sawtooth', f, f1: f * 1.06, ft: 3.6, a: 3.6, d: 0.2, g: 0.16, to: k.filter('lowpass', 900, 1, out) }); } },
  m_impact: { dur: 5, n: 1, ch: 2, peak: 0.95, build: k => { const out = k.reverb(hall(), 0.6), o = k.drive(2.6, out); k.tone({ f: 82, f1: 30, d: 1.6, g: 1.5, to: o }); k.noise({ n: 'brown', d: 0.8, g: 2, f: 600, f1: 90, to: o }); k.metal(0, 146.8, 2.6, 0.22, [1, 1.5, 2.12, 2.98, 4.2], out); } },
};

const BPM = 58, BEAT = 60 / BPM, S16 = BEAT / 4; // 16'lık ızgara; savaş çift zamanlı hissedilir (116)
const semi = (n: number) => Math.pow(2, n / 12);
/** [başlangıç vuruşu, Re4'e göre yarım ses, güç] */
const MOTIF_A: [number, number, number][] = [[0, 0, 0.9], [1.5, 7, 0.75], [2, 6, 1], [4, 3, 0.8], [5, 1, 0.7], [6, 0, 0.85]];
const MOTIF_B: [number, number, number][] = [[0, -2, 0.85], [1.5, 5, 0.7], [2, 3, 0.95], [4, 1, 0.75], [5, -2, 0.7], [6, -5, 0.85]];
const ROOTS = [0, 0, -4, -7, 0, 1, -4, -2]; // iki ölçülük kökler: Re Re Sib Sol | Re Mib Sib Do
const KICK = ['x.....x...x.....', 'x..x......x..x..', 'x.....x.x.......', 'x...x.....x...x.'], TOM = ['....x..x....x.xx', '..x..x...x.x..x.', '....x.x....x.x..', '......xx..x..xxx'], SNR = ['........x.......', '....x.......x...', '........x.....x.', '....x...x...x...'];
const OST = [0, -99, -99, 0, -99, -99, 1, -99, 0, -99, -99, 0, -99, -99, -2, -99]; // 3+3+2 / 3+3+2

export class Music {
  state: MusicState = 'none'; forced = false; intensity = 0;
  private step = 0; private next = 0; private drone: { s: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } | null = null; private live: { s: AudioBufferSourceNode; g: GainNode; end: number }[] = []; private r = rng(20931); private stinger = 0; private lastState: MusicState = 'none';
  constructor(private c: BaseAudioContext, private bank: Bank, private out: AudioNode, private maxVoices = 9) { }
  get voices(): number { return this.live.length + (this.drone ? 1 : 0); }
  set(s: MusicState): void {
    if (s === this.state) return; const now = this.c.currentTime, old = this.state; this.state = s; this.lastState = old;
    if (s === 'none') { this.fadeAll(1.2); return; }
    if (s === 'victory' || s === 'defeat') { this.fadeAll(0.5); this.stinger = now + 0.15; this.step = 0; this.next = 0; return; }
    if (old === 'none' || old === 'menu' || s === 'menu' || old === 'victory' || old === 'defeat') { if (old !== 'none') this.fadeAll(1.5); this.step = 0; this.next = now + 0.12; }
    else if (s === 'combat' && old !== 'combat') this.note('m_impact', now + 0.03, 0.5, 1, 0);
    else if (s === 'tension' && old === 'calm') this.note('m_swell', now + 0.03, 0.35, 1, 0);
  }
  stop(): void { this.fadeAll(0.05); this.state = 'none'; }
  private fadeAll(t: number): void { const now = this.c.currentTime; for (const v of this.live) { const g = v.g; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, t / 4); try { v.s.stop(now + t * 1.5); } catch { } } if (this.drone) { this.drone.g.gain.cancelScheduledValues(now); this.drone.g.gain.setTargetAtTime(0, now, t / 3); this.drone.s.stop(now + t * 2); this.drone = null; } }
  private note(name: string, t: number, vol: number, rate = 1, pan = 0): void {
    const now = this.c.currentTime; for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].end < now) this.live.splice(i, 1); const b = this.bank.get(name); if (!b || vol < 0.004) return;
    if (this.live.length >= this.maxVoices) { let k = 0; for (let i = 1; i < this.live.length; i++) if (this.live[i].end < this.live[k].end) k = i; const o = this.live[k]; o.g.gain.setTargetAtTime(0, now, 0.02); o.s.stop(now + 0.12); this.live.splice(k, 1); } // kuyruğu en çok sönmüş olanı bırak
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g);
    if (pan) { const p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.out); } else g.connect(this.out); s.start(Math.max(t, now)); const v = { s, g, end: Math.max(t, now) + b.duration / rate }; this.live.push(v);
  }
  /** st: Re4 = 0 */
  private piano(t: number, st: number, vol: number, pan = 0): void { const [n, base] = st < -9 ? ['m_pno_lo', -17] : st < 7 ? ['m_pno', 0] : ['m_pno_hi', 12]; this.note(n as string, t + this.r() * 0.018, vol * (0.92 + this.r() * 0.16), semi(st - (base as number)) * (1 + (this.r() - 0.5) * 0.004), pan); }
  private ensureDrone(vol: number, root: number, t: number, bright: number): void {
    if (!this.drone) { const b = this.bank.get('m_drone'); if (!b) return; const s = this.c.createBufferSource(), g = this.c.createGain(), f = this.c.createBiquadFilter(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(Math.max(t, this.c.currentTime)); this.drone = { s, g, f }; }
    const d = this.drone; d.g.gain.setTargetAtTime(vol, t, 1.4); d.f.frequency.setTargetAtTime(bright, t, 1.6); d.s.playbackRate.setTargetAtTime(semi(root), t, 0.25);
  }
  /** Zamanlayıcı: now+ahead'e kadar olan 16'lıkları yaz. */
  tick(ahead = 0.4): void {
    const now = this.c.currentTime; if (this.state === 'none') return;
    if (this.stinger) { if (now + ahead >= this.stinger) { const t = Math.max(this.stinger, now + 0.02); this.stinger = 0; this.playStinger(t, this.state === 'victory'); } return; }
    if (this.state === 'victory' || this.state === 'defeat') return;
    if (this.next < now - 0.3) { const miss = Math.ceil((now - this.next) / S16); this.step += miss; this.next += miss * S16; } // sekme uyuduysa atla, yığılma yapma
    let guard = 0; while (this.next < now + ahead && guard++ < 64) { this.play(this.step, Math.max(this.next, now)); this.step++; this.next += S16; }
  }
  private play(i: number, t: number): void {
    const bar = Math.floor(i / 16), q = i % 16, root = ROOTS[Math.floor(bar / 2) % ROOTS.length], r = this.r, st = this.state, two = i % 32;
    if (st === 'menu') { // 16 ölçülük döngü: motif + yanıt, sonra yaylı ve oktav gölge
      if (q === 0) this.ensureDrone(0.32, root, t, 420 + 160 * Math.sin(bar * 0.7)); const ph = Math.floor(bar / 2) % 8;
      if (ph !== 3 && ph !== 7) for (const [b, n, g] of ph % 2 ? MOTIF_B : MOTIF_A) if (Math.round(b * 4) === two) { this.piano(t, n, 0.4 * g, -0.12); if (ph >= 4) this.piano(t + 0.03, n + 12, 0.13 * g, 0.35); }
      if (two === 0 && bar > 1) { this.piano(t, root - 24 + (root < -5 ? 12 : 0), 0.34, -0.3); if (ph >= 2) this.note('m_bow', t, 0.17, semi(root + (ph % 2 ? 7 : 3)), 0.3); } if (two === 16 && ph >= 4) this.note('m_heart', t, 0.3); if (two === 24 && ph === 3) this.note('m_metal', t, 0.12, 0.7, 0.5); return;
    }
    const k = this.intensity, combat = st === 'combat', tense = st === 'tension';
    if (q === 0) this.ensureDrone(combat ? 0.3 : tense ? 0.36 : 0.3, root, t, combat ? 900 : tense ? 620 : 380);
    // seyrek piyano: motifin parçaları, bazen ters ya da kaydırılmış
    if (!combat) { const seedBar = Math.floor(bar / 2), rr = rng(seedBar * 97 + 5), on = rr() < (tense ? 0.4 : 0.55), src = rr() < 0.6 ? MOTIF_A : MOTIF_B, cut = 2 + Math.floor(rr() * 3), inv = rr() < 0.3 ? -1 : 1, oct = rr() < 0.25 ? 12 : 0; if (on) src.slice(0, cut).forEach(([b, n, g]) => { if (Math.round(b * 4) + 4 === two) this.piano(t, n * inv + oct, (tense ? 0.2 : 0.26) * g, rr() * 0.6 - 0.3); }); }
    if (two === 0 && bar % 4 === 2) this.note('m_bow', t, combat ? 0.16 : 0.2, semi(root + [0, 3, 1, 6][Math.floor(bar / 4) % 4]), -0.35); if (tense && two === 16) this.note('m_bow', t, 0.13, semi(root + 7.1), 0.4);
    if (tense) { if (q % 8 === 0) this.note('m_heart', t, 0.36); if (q % 2 === 0 && OST[q] > -50) this.note('m_pluck', t, 0.15 + k * 0.08, semi(root + OST[q]), 0.12); if (q % 4 === 2 && r() < 0.6) this.note('m_tick', t, 0.1, 1, r() - 0.5); if (two === 31 && r() < 0.5) this.note('m_metal', t, 0.12, 0.8 + r() * 0.4, -0.5); }
    if (combat) {
      const pat = (Math.floor(bar / 2) * 3 + (bar % 2)) % 4, fill = bar % 8 === 7;
      if (KICK[pat][q] === 'x') this.note('m_drum', t, 0.42 + k * 0.12); if (TOM[fill ? 3 : pat][q] === 'x' && (fill || r() < 0.55 + k * 0.4)) this.note('m_tom', t, 0.2 + r() * 0.1, 0.85 + (q % 5) * 0.07, (q % 3 - 1) * 0.35); if (SNR[pat][q] === 'x') this.note('m_snare', t, 0.2 + k * 0.08, 1, 0.1);
      if (OST[q] > -50) this.note('m_pluck', t, 0.26, semi(root + OST[q]), -0.1); if (q % 2 === 1 && r() < 0.35 + k * 0.4) this.note('m_tick', t, 0.09, 1.1, r() - 0.5);
      if (two === 0 && bar % 4 === 0) this.note('m_metal', t, 0.2, 0.75, 0.4); if (two === 16 && bar % 4 >= 2) for (const n of [0, 6]) this.piano(t, n - 12 + root, 0.24, 0.2); // tritonlu alçak vuruş
    }
  }
  private playStinger(t: number, win: boolean): void {
    this.note('m_impact', t, win ? 0.7 : 0.8, win ? 1 : 0.84); const seq: [number, number, number][] = win ? [[0, 0, 0.9], [0.55, 7, 0.8], [0.8, 6, 0.7], [1.15, 7, 1], [1.9, 12, 0.95], [2.05, 16, 0.6]] : [[0.3, 7, 0.8], [1.2, 6, 0.75], [2.1, 3, 0.8], [3.2, 1, 0.75], [4.4, -11, 0.9]];
    for (const [b, n, g] of seq) this.piano(t + b, n, 0.5 * g, (n % 5) * 0.06); if (win) { [0, 7, 16].forEach((n, i) => this.note('m_bow', t + 0.6, 0.24, semi(n - (i ? 0 : 0)), (i - 1) * 0.4)); this.note('m_drum', t + 1.15, 0.5); this.note('m_drum', t + 1.9, 0.6); } else { [0, 1, -5].forEach((n, i) => this.note('m_bow', t + 0.9 + i * 0.5, 0.24, semi(n), (i - 1) * 0.4)); this.note('m_drum', t + 4.4, 0.6, 0.8); this.note('m_heart', t + 5.6, 0.4); this.note('m_heart', t + 6.9, 0.25); }
  }
}
