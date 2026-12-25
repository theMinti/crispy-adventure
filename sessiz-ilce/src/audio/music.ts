// SESSİZ İLÇE — müzik: tezeneli telli çalgı (bağlama/cura tınısı, Karplus–Strong), dem (drone), seyrek vurma. Ezgi her seferinde kuraldan üretilir; var olan bir eser alıntılanmaz.
// Fikir: ilçe boş, saz uzakta bir evde çalınıyor gibi. Cümle biter, uzun sessizlik kalır. Tehlike büyüyünce ezgi susar; yalnız dem ve kasnak kalır.
import { pluck, impulse, type Kit, type Recipe } from './dsp';
import type { Bank } from './bank';

/** Pişirilen tel perdeleri: re3'e (146,83 Hz) göre yarım ses */
const D3 = 146.83, BASES = [-12, -7, -2, 3, 8, 13, 18];
const str = (semi: number, dur: number, o: Parameters<typeof pluck>[2]): Recipe => ({ dur, n: 3, build: k => {
  const f = D3 * Math.pow(2, semi / 12), hi = Math.max(0, semi) / 18, d = pluck(f, dur, { decay: 2.6 - hi * 1.1, pos: k.range(0.1, 0.16), ...o }, k.r);
  // tekne: dut ağacı oyma gövde + ladin kapak rezonansları; tezene tıkırtısı
  const hp = k.filter('highpass', 90, 0.6), a = k.filter('peaking', 285, 2.2, hp, 6), b = k.filter('peaking', 620, 2.6, a, 4.5), c = k.filter('peaking', 2350, 1.3, b, 5), e = k.filter('highshelf', 5200, 0.7, c, -5); k.play(d, 0.002, 0.5, e); k.noise({ d: 0.012, g: 0.1 * (o.bright ?? 0.6), type: 'bandpass', f: k.j(2600), q: 1, to: hp });
} });
export const INSTRUMENTS: Record<string, Recipe> = {};
BASES.forEach((s, i) => { INSTRUMENTS[`m_saz${i}`] = str(s, 3.4, { bright: 0.62, buzz: 0.25 }); INSTRUMENTS[`m_soft${i}`] = str(s, 3, { bright: 0.25, soft: 0.004 }); });
const drone = (dur: number, f: (k: Kit, to: AudioNode, s: number) => void): Recipe => ({ dur, n: 1, ch: 2, loop: 2.5, build: k => { const m = k.c.createChannelMerger(2); m.connect(k.out); for (let s = 0; s < 2; s++) { const g = k.c.createGain(); g.connect(m, 0, s); f(k, g, s); } } });
const osc = (k: Kit, f: number, type: OscillatorType, to: AudioNode, wob = 0.002): void => { const o = k.c.createOscillator(); o.type = type; o.frequency.value = f; k.wander(o.frequency, f * wob, 0.7); o.connect(to); o.start(); };
Object.assign(INSTRUMENTS, {
  m_drone: drone(16, (k, to, s) => { const lp = k.filter('lowpass', 330, 1.2, to); k.wander(lp.frequency, 130, 0.18); for (const [m, g] of [[0.25, 0.5], [0.5, 0.42], [0.501, 0.3], [0.75, 0.12], [1.002, 0.1]]) { const a = k.gain(g, lp); k.wander(a.gain, g * 0.4, 0.22); osc(k, D3 * m * (1 + s * 0.0016), 'sawtooth', a); } k.src('pink').connect(k.filter('bandpass', D3 * 2, 9, k.gain(0.12, to))); }),
  // gerilim: birbirine sürtünen yakın perdeler, tel üstünde yavaş yay
  m_tense: drone(14, (k, to, s) => { const lp = k.filter('lowpass', 900, 0.8, to); for (const [semi, g] of [[-12, 0.4], [-11, 0.3], [-5, 0.16], [1, 0.12]]) { const a = k.gain(g, lp); k.wander(a.gain, g * 0.7, 0.5); osc(k, D3 * Math.pow(2, semi / 12) * (1 + s * 0.002), 'sawtooth', a, 0.004); } const h = k.gain(0.05, to); k.wander(h.gain, 0.06, 0.4); k.src('white').connect(k.filter('bandpass', D3 * 7.55, 45, h)); k.src('white').connect(k.filter('bandpass', D3 * 8.02, 45, h)); }),
  m_dum: { dur: 1.6, n: 3, build: k => { k.tone({ f: 104, f1: 56, ft: 0.09, d: 0.85, g: 1, a: 0.002 }); k.tone({ f: 163, f1: 118, d: 0.25, g: 0.3 }); k.noise({ n: 'pink', d: 0.06, g: 0.5, f: 700, f1: 200 }); } }, m_tek: { dur: 0.5, n: 4, build: k => { k.tone({ f: k.j(410, 0.03), d: 0.09, g: 0.5 }); k.tone({ f: 655, d: 0.06, g: 0.3 }); k.noise({ d: 0.03, g: 0.8, type: 'bandpass', f: 2100, q: 0.8 }); } },
  m_bow: { dur: 6, n: 3, ch: 1, build: (k, v) => { const f = D3 * [0.5, 0.5612, 0.749][v], am = k.gain(0.8); k.wander(am.gain, 0.3, 5); const lp = k.filter('lowpass', 1300, 1, am); for (const m of [1, 1.004, 2.003]) k.tone({ type: 'sawtooth', f: f * m, a: 2.2, h: 0.8, d: 2.6, g: 0.3 / m, to: lp }); k.noise({ n: 'pink', a: 2.2, h: 0.6, d: 2.4, g: 0.25, type: 'bandpass', f: f * 6, q: 4 }); } },
  m_sting: { dur: 4, n: 2, build: k => { k.tone({ f: 73.4, f1: 69, d: 2.8, g: 0.8, a: 0.004, type: 'triangle' }); const lp = k.filter('lowpass', 1400, 0.8); for (const m of [1, 1.0595, 1.498]) k.tone({ type: 'sawtooth', f: 73.4 * m, a: 0.35, d: 2.4, g: 0.22, to: lp }); k.tone({ f: 104, f1: 50, d: 0.8, g: 0.9 }); } },
  ui_level: { dur: 2.6, n: 1, build: k => { [0, 7, 12].forEach((s, i) => { const o = k.filter('peaking', 285, 2, k.out, 5); k.play(pluck(D3 * Math.pow(2, s / 12), 2, { bright: 0.5, decay: 1.8 }, k.r), i * 0.13, 0.4 - i * 0.05, o); }); } },
} satisfies Record<string, Recipe>);
INSTRUMENTS.m_drone.peak = INSTRUMENTS.m_tense.peak = 0.8;

export type Mood = 'off' | 'menu' | 'explore' | 'night' | 'safe';
/** Diziler (sent). Hüseynî/uşşak rengi: ikinci perde yarım ile tam arasında. */
const SCALE = { menu: [0, 150, 300, 500, 700, 860, 1000, 1200, 1350], explore: [0, 150, 300, 500, 700, 860, 1000, 1200, 1350], night: [0, 100, 300, 500, 700, 800, 1000, 1200, 1300], safe: [0, 200, 355, 500, 700, 900, 1050, 1200, 1400] };
/** cümle arası en az/en çok sn, dem, tel düzeyi, vuruş süresi sn */
const MOOD: Record<Exclude<Mood, 'off'>, { gap: [number, number]; drone: number; saz: number; beat: number; oct: number }> = { menu: { gap: [2.5, 6], drone: 0.17, saz: 0.32, beat: 0.4, oct: 0 }, explore: { gap: [45, 120], drone: 0, saz: 0.2, beat: 0.46, oct: 0 }, night: { gap: [60, 150], drone: 0.045, saz: 0.13, beat: 0.56, oct: 12 }, safe: { gap: [35, 90], drone: 0.02, saz: 0.17, beat: 0.36, oct: 0 } };
interface N { d: number; b: number; orn: 0 | 1 | 2 /*çarpma, titretim*/ }

export class Music {
  mood: Mood = 'off'; private tension = 0; private want = 0; private next = 0; private phrase: { g: GainNode; end: number } | null = null; private loops = new Map<string, { g: GainNode; v: number }>(); private beatAt = 0; private beatI = 0; private sting = -99; private motif: number[] = []; private bowAt = 0; readonly out: GainNode; private wet: GainNode; phrases = 0;
  constructor(private c: BaseAudioContext, private bank: Bank, dest: AudioNode, private rnd: () => number = Math.random) { this.out = c.createGain(); this.out.connect(dest); const cv = c.createConvolver(); cv.normalize = false; cv.buffer = impulse('hall', c.sampleRate); const w = c.createGain(); w.gain.value = 0.42; cv.connect(w); w.connect(dest); this.wet = c.createGain(); this.wet.connect(cv); this.out.connect(this.wet); }
  /** mood: sakin katman; tension 0..1: kovalayan zombi baskısı */
  set(m: Mood, tension: number): void { if (m !== this.mood) { const now = this.c.currentTime, was = this.mood; this.mood = m; if (m === 'off' || m === 'menu' || was === 'menu') this.fadePhrase(m === 'menu' ? 0.4 : 1.2); this.next = now + (m === 'menu' ? 1.2 : m === 'off' ? 1e9 : was === 'off' || was === 'menu' ? 14 + this.rnd() * 14 : Math.max(6, Math.min(this.next - now, this.pickGap()))); } this.want = tension; }
  private pickGap(): number { const m = this.mood; if (m === 'off') return 1e9; const [a, b] = MOOD[m].gap; return a + (b - a) * this.rnd(); }
  private fadePhrase(t: number): void { const p = this.phrase; if (!p) return; const now = this.c.currentTime; p.g.gain.cancelScheduledValues(now); p.g.gain.setTargetAtTime(0, now, t / 3); this.phrase = null; }
  private layer(name: string, v: number, tc: number): void {
    let l = this.loops.get(name); if (!l) { if (v < 0.002) return; const b = this.bank.get(name); if (!b) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.out); s.start(this.c.currentTime, this.rnd() * b.duration); l = { g, v: 0 }; this.loops.set(name, l); }
    if (Math.abs(l.v - v) > 0.003 || (v === 0 && l.v)) { l.v = v; l.g.gain.setTargetAtTime(v, this.c.currentTime, tc); }
  }
  update(dt: number): void {
    const now = this.c.currentTime, up = this.want > this.tension; this.tension += (this.want - this.tension) * Math.min(1, dt / (up ? 1.3 : 7)); if (this.tension < 0.004) this.tension = 0; const T = this.mood === 'off' || this.mood === 'menu' ? 0 : this.tension, M = this.mood === 'off' ? null : MOOD[this.mood];
    const playing = !!this.phrase && this.phrase.end > now; this.layer('m_drone', (M ? M.drone : 0) * (1 - T) + (playing && this.mood !== 'menu' ? 0.035 : 0) + T * 0.16, T > 0.1 ? 1.2 : 3); this.layer('m_tense', 0.2 * Math.pow(Math.max(0, T - 0.12) / 0.88, 1.3), 1.4);
    if (up && this.want > 0.3 && this.tension < 0.14 && T > 0 && now - this.sting > 50) { this.sting = now; this.hit('m_sting', now + 0.02, 0.2); }
    if (T > 0.22 && playing) this.fadePhrase(1.4);
    if (T > 0.22) this.drums(now, T); else { this.beatAt = 0; if (this.mood !== 'off' && now > this.next && !playing && T < 0.05) { this.play(now + 0.12); this.next = (this.phrase?.end ?? now) + this.pickGap(); } }
    if (this.mood === 'night' && T < 0.1 && now > this.bowAt) { if (this.bowAt) this.hit('m_bow', now + 0.05, 0.05); this.bowAt = now + 40 + this.rnd() * 60; }
  }
  /** Kasnak: 9 zamanlı (2+2+2+3) seyrek kalıp; gerilimle sıklaşır */
  private drums(now: number, T: number): void { const step = 60 / (76 + T * 62) / 2; if (this.beatAt < now) this.beatAt = now + 0.08; while (this.beatAt < now + 0.35) { const i = this.beatI++ % 9, t = this.beatAt + (this.rnd() - 0.5) * 0.008; if (i === 0) this.hit('m_dum', t, 0.2 + T * 0.22); else if (i === 6 && T > 0.4) this.hit('m_dum', t, 0.12 + T * 0.14); if ((i === 2 || i === 4) && T > 0.5) this.hit('m_tek', t, 0.05 + T * 0.07); if ((i === 7 || i === 8) && T > 0.72) this.hit('m_tek', t, 0.05 * T + 0.02); if (i === 0 && T > 0.6 && this.rnd() < 0.35) this.note(-12, t, 0.13, 'saz', this.out); this.beatAt += step; } }
  private hit(n: string, t: number, v: number): void { const b = this.bank.get(n); if (!b) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; g.gain.value = v; s.playbackRate.value = 1 + (this.rnd() - 0.5) * 0.03; s.connect(g); g.connect(this.out); s.start(t); s.onended = () => g.disconnect(); }
  private note(semi: number, t: number, v: number, kind: 'saz' | 'soft', to: AudioNode, stop = 0): void { let k = 0; for (let i = 1; i < BASES.length; i++) if (Math.abs(BASES[i] - semi) < Math.abs(BASES[k] - semi)) k = i; const b = this.bank.get(`m_${kind}${k}`); if (!b) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.playbackRate.value = Math.pow(2, (semi - BASES[k]) / 12); g.gain.setValueAtTime(v, t); if (stop) g.gain.setTargetAtTime(0, stop, 0.07); s.connect(g); g.connect(to); s.start(t); if (stop) s.stop(stop + 0.6); s.onended = () => g.disconnect(); }
  /** İnici cümle: tizden açılır, karar perdesine iner. Kısa bir hücre (motif) oyun boyunca değişerek geri döner. */
  private compose(): N[] {
    const r = this.rnd, out: N[] = [], safe = this.mood === 'safe'; if (!this.motif.length || r() < 0.12) this.motif = Array.from({ length: 3 + Math.floor(r() * 2) }, () => [-1, -1, 1, -2, 2, 0][Math.floor(r() * 6)]);
    let d = [4, 4, 5, 7, 3][Math.floor(r() * 5)], first = true; const lines = this.mood === 'menu' ? 2 : 1 + (r() < 0.45 ? 1 : 0);
    for (let l = 0; l < lines; l++) { const goal = l === lines - 1 ? 0 : [1, 3, 4][Math.floor(r() * 3)], len = 5 + Math.floor(r() * 5), cells = safe ? [1, 1, 1, 1.5] : [1, 0.5, 0.5, 1.5, 1]; if (l) d = Math.min(8, goal + 3 + Math.floor(r() * 3));
      out.push({ d, b: first ? 2.5 : 1.5, orn: r() < 0.5 ? 2 : 1 }); first = false; for (const m of this.motif) { d = Math.max(0, Math.min(8, d + m)); out.push({ d, b: cells[Math.floor(r() * cells.length)], orn: r() < 0.25 ? 1 : 0 }); }
      for (let i = 0; i < len && d !== goal; i++) { d += r() < 0.74 ? Math.sign(goal - d) : -Math.sign(goal - d); d = Math.max(0, Math.min(8, d)); out.push({ d, b: cells[Math.floor(r() * cells.length)], orn: r() < 0.22 ? 1 : 0 }); }
      out.push({ d: Math.min(8, goal + 1), b: 0.75, orn: 0 }, { d: goal, b: l === lines - 1 ? 4 : 2.75, orn: r() < 0.35 ? 2 : 0 }); }
    return out;
  }
  private play(t0: number): void {
    const M = MOOD[this.mood as Exclude<Mood, 'off'>], sc = SCALE[this.mood as Exclude<Mood, 'off'>], g = this.c.createGain(), r = this.rnd; g.connect(this.out); this.phrases++; const ns = this.compose(); let t = t0;
    ns.forEach((n, i) => { const free = this.mood === 'safe' ? 0.04 : 0.16, len = n.b * M.beat * (1 + (r() - 0.5) * free), s = sc[n.d] / 100 + M.oct, arc = 0.72 + 0.28 * Math.sin(Math.PI * (i + 1) / (ns.length + 1)), v = M.saz * arc * (0.85 + r() * 0.3), next = i < ns.length - 1 ? t + len + 0.03 : 0; let at = t;
      if (n.orn === 1) { this.note(sc[Math.min(8, n.d + 1)] / 100 + M.oct, t, v * 0.7, 'saz', g, t + 0.065); at = t + 0.07; } this.note(s, at, n.orn === 1 ? v * 0.85 : v, n.orn === 1 ? 'soft' : 'saz', g, next);
      if (n.orn === 2 && len > 0.55) { let u = at + 0.17, k = 0.62, gap = 0.125; while (u < t + len * 0.8) { this.note(s, u, v * k, 'saz', g, u + 0.3); k *= 0.88; gap *= 1.05; u += gap * (0.95 + r() * 0.1); } } // tezene titretimi
      if (i === 0 || n.b >= 2 || r() < 0.1) { this.note(-12 + M.oct, at + 0.012, v * 0.55, 'soft', g); if (r() < 0.5) this.note(-5 + M.oct, at + 0.03, v * 0.35, 'soft', g); } // boş dem teli
      t += len; });
    if (this.mood === 'menu' && r() < 0.6) this.hit('m_dum', t0, 0.12); this.phrase = { g, end: t + 2.5 };
  }
  /** Ölüm: ezgi susar, tek dem iner, bir tel */
  death(): void { this.fadePhrase(0.5); this.mood = 'off'; this.want = this.tension = 0; const now = this.c.currentTime; this.hit('m_sting', now + 0.5, 0.26); this.note(-12, now + 2.6, 0.3, 'saz', this.out); this.note(-11, now + 4.4, 0.16, 'soft', this.out); this.note(-12, now + 5.6, 0.24, 'saz', this.out); this.hit('m_bow', now + 3, 0.12); this.next = 1e9; }
  stop(fade = 0.4): void { this.fadePhrase(fade); this.mood = 'off'; this.want = this.tension = 0; for (const n of this.loops.keys()) this.layer(n, 0, fade); }
}
