// KÜL HATTI — telsiz "konuşması": anlamsız ama tonlaması anlaşılır heceler. Kaynak-süzgeç modeli:
// glottal dalga (PeriodicWave) → 4 paralel formant → grup kimliğine göre telsiz bandı, doyum, cızırtı, bas-konuş tıkları.
import type { FactionId, VoiceLine } from '../core/types';
import type { Recipe } from './dsp';

/** Ünlü formantları (Hz): a e i o u ı ö ü — genel fonetik ortalamalara yakın, kendi yuvarladığımız değerler */
const V: Record<string, [number, number, number]> = { a: [720, 1120, 2450], e: [520, 1820, 2500], i: [300, 2220, 2950], o: [560, 860, 2420], u: [320, 880, 2260], y: [410, 1420, 2420], q: [430, 1580, 2300], w: [310, 1750, 2250] };
interface Who { f0: number; lo: number; hi: number; drive: number; hiss: number; crackle: number; tempo: number; vowels: string; breath: number; growl: number; end: 'beep' | 'squelch' | 'cut'; form: number }
const WHO: Record<FactionId, Who> = {
  west: { f0: 122, lo: 360, hi: 3500, drive: 1.6, hiss: 0.05, crackle: 0.15, tempo: 1.04, vowels: 'eiaqoey', breath: 0.05, growl: 0.02, end: 'beep', form: 1.03 },      // temiz sayısal telsiz, düz ton
  east: { f0: 91, lo: 420, hi: 2500, drive: 4.2, hiss: 0.12, crackle: 0.5, tempo: 0.88, vowels: 'aouoyau', breath: 0.03, growl: 0.16, end: 'squelch', form: 0.94 },   // kalın, hırıltılı, dolgun bozulma
  rebel: { f0: 143, lo: 560, hi: 2150, drive: 6, hiss: 0.2, crackle: 1, tempo: 1.18, vowels: 'ayeuaow', breath: 0.12, growl: 0.06, end: 'cut', form: 1.07 },          // ucuz el telsizi, dar bant, hızlı
};
/** n: hece, rate: hece/sn, up: perde çarpanı, slope: cümle boyunca perde eğimi, last: son hece uzaması, wild: perde sıçraması, punch: ünsüz sertliği, stress: vurgulu hece */
interface Line { n: number; rate: number; up: number; slope: number; last: number; wild: number; punch: number; stress: number }
const L = (n: number, rate: number, up: number, slope: number, last: number, wild: number, punch: number, stress: number): Line => ({ n, rate, up, slope, last, wild, punch, stress });
export const LINES: Record<VoiceLine, Line> = {
  ack: L(2, 6.4, 1, -0.18, 1.1, 0.05, 0.6, 0), move: L(4, 6.2, 1, -0.2, 1.2, 0.07, 0.6, 1), attack: L(4, 6.8, 1.14, -0.1, 1.3, 0.12, 1, 0), contact: L(6, 8.6, 1.42, 0.1, 1.2, 0.22, 1.2, 4),
  suppressed: L(6, 8.2, 1.52, -0.12, 1.4, 0.28, 1.2, 2), reload: L(3, 7.2, 1.18, -0.15, 1.2, 0.1, 1, 1), grenade: L(3, 7.6, 1.5, 0.12, 2.2, 0.15, 1.2, 2), mandown: L(4, 6, 1.4, -0.28, 1.9, 0.2, 0.9, 0),
  medic: L(3, 5.2, 1.55, -0.1, 2.3, 0.14, 0.9, 0), dragging: L(5, 6, 1.14, -0.15, 1.2, 0.16, 0.8, 2), revived: L(4, 5.4, 0.98, 0.06, 1.4, 0.08, 0.5, 2), noammo: L(4, 7, 1.24, -0.22, 1.3, 0.12, 1, 0),
  rpg: L(3, 8.4, 1.62, 0.16, 2, 0.12, 1.4, 0), drone: L(4, 7.8, 1.44, 0.26, 1.7, 0.16, 1, 3), incoming: L(3, 6.6, 1.6, 0.3, 2.8, 0.1, 1.2, 1), retreat: L(5, 7.4, 1.32, -0.16, 1.6, 0.18, 1, 0),
  captured: L(5, 5.4, 1, 0.05, 1.5, 0.1, 0.6, 3), digging: L(3, 5.2, 0.94, -0.16, 1.1, 0.06, 0.6, 0), built: L(3, 5.6, 0.98, -0.08, 1.2, 0.08, 0.6, 1), mines: L(3, 6.8, 1.36, -0.05, 1.8, 0.14, 1.1, 0), tank: L(3, 6.6, 1.46, 0.2, 2, 0.14, 1.1, 1),
};
export const VOICE_VARIANTS = 3;
export const voiceName = (f: FactionId, l: VoiceLine): string => `v_${f}_${l}`;
let glottis: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] | null = null;

export function voiceRecipe(faction: FactionId, line: VoiceLine): Recipe {
  const w = WHO[faction], l = LINES[line] ?? LINES.ack, body = (l.n - 1 + l.last) / (l.rate * w.tempo) + 0.05, dur = 0.11 + body * 1.12 + 0.24;
  return {
    dur, n: VOICE_VARIANTS, peak: 0.9, build: (k, v) => {
      const c = k.c, r = k.r, speaker = [1, 0.88, 1.16][v % 3] * k.j(1, 0.04), f0 = w.f0 * speaker * l.up, form = w.form * (0.96 + speaker * 0.05);
      const post = k.filter('highpass', w.lo, 0.8, k.filter('lowpass', w.hi, 0.9)), sat = k.drive(w.drive, post, 0.8), band = k.filter('highpass', w.lo * 0.9, 0.7, k.filter('lowpass', w.hi, 0.9, k.filter('peaking', 1500, 0.8, sat, 5)));
      // kaynak
      if (!glottis) { const n = 48, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) { im[i] = 1 / Math.pow(i, 1.15); re[i] = im[i] * 0.4 * (i % 2 ? 1 : -1); } glottis = [re, im]; }
      const osc = c.createOscillator(); osc.setPeriodicWave(c.createPeriodicWave(glottis[0], glottis[1])); const voiced = k.gain(0), air = k.gain(w.breath, voiced); osc.connect(voiced); k.src('white').connect(k.filter('highpass', 1200, 0.5, air)); k.wander(osc.frequency, f0 * 0.012, 14);
      const growl = k.gain(1); growl.disconnect(); voiced.connect(growl); if (w.growl) k.lfo(growl.gain, f0 / 2, w.growl, 'triangle');
      const fs = [[1, 7], [0.62, 9], [0.36, 11], [0.16, 12]].map(([g, q]) => { const b = k.filter('bandpass', 500, q, k.gain(g * q * 0.32, band)); growl.connect(b); return b; }); fs[3].frequency.value = 3450 * form;
      // heceler
      const T = 0.1, vw = w.vowels; let t = T, prev = V[vw[0]] ?? V.a; osc.frequency.setValueAtTime(f0, 0);
      for (let i = 0; i < l.n; i++) {
        const last = i === l.n - 1, d = k.j(1 / (l.rate * w.tempo), 0.16) * (last ? l.last : i === l.stress ? 1.22 : 1), st = i === l.stress ? 1.16 : 1, u = (i + 0.5) / l.n - 0.5;
        const pit = f0 * st * (1 + l.slope * u * 2) * (1 + (r() * 2 - 1) * l.wild), to = V[vw[(r() * vw.length) | 0]] ?? V.y, cons = r(), cl = Math.min(d * 0.36, 0.055), on = t + cl, off = t + d * 0.93, amp = (i === l.stress ? 1 : 0.78) * (last && l.slope < 0 ? 0.85 : 1);
        osc.frequency.setTargetAtTime(pit * 1.05, t, 0.018); osc.frequency.setTargetAtTime(pit * (last ? 1 + l.slope * 0.9 : 0.95), on + (d - cl) * 0.35, last ? d * 0.4 : 0.035);
        // ünsüz: patlamalı / sürtünmeli / genizsi / akıcı
        if (cons < 0.36) k.noise({ t: t + cl * 0.55, d: 0.022, g: 0.55 * l.punch, type: 'bandpass', f: k.range(1400, 3000), q: 1.4, to: band });
        else if (cons < 0.62) k.noise({ t, a: cl * 0.4, d: cl * 0.9, g: 0.32 * l.punch, type: 'bandpass', f: k.range(2300, 3300), q: 1.2, to: band });
        const hold = cons >= 0.62 ? 0.4 : 0.02; voiced.gain.setTargetAtTime(hold * amp, t, 0.008); voiced.gain.setTargetAtTime(amp, on, 0.012); voiced.gain.setTargetAtTime(last ? 0.0001 : 0.12, off, last ? 0.03 : 0.014);
        const mid: [number, number, number] = cons >= 0.8 ? [280, 1150, 2300] : [prev[0] * 0.6, (prev[1] + to[1]) / 2, to[2]];
        for (let q = 0; q < 3; q++) { const p = fs[q].frequency; p.setTargetAtTime(mid[q] * form, t, 0.012); p.setTargetAtTime(to[q] * form, on - 0.008, 0.022); if (last || r() < 0.3) p.setTargetAtTime((q === 1 ? to[q] * 0.86 : to[q]) * form, on + d * 0.5, 0.06); }
        prev = to; t += d;
      }
      voiced.gain.setTargetAtTime(0, t, 0.02); osc.start();
      // telsiz: tık, taşıyıcı cızırtısı, kapanış
      const e = Math.min(t + 0.05, dur - 0.2), hiss = k.gain(0, post); hiss.gain.setValueAtTime(0, 0.012); hiss.gain.linearRampToValueAtTime(w.hiss, 0.02); hiss.gain.setValueAtTime(w.hiss, e); hiss.gain.linearRampToValueAtTime(0, e + 0.006); k.src('pink').connect(k.filter('bandpass', 1700, 0.6, hiss)); k.src('dustSparse').connect(k.gain(w.crackle * 9 * w.hiss + w.crackle * 0.3, hiss));
      k.noise({ t: 0.004, d: 0.012, g: 0.75, type: 'bandpass', f: 1900, q: 1, to: post }); k.tone({ t: 0.004, f: 640, f1: 280, d: 0.02, g: 0.4, to: post });
      if (w.end === 'beep') { k.tone({ t: e, f: 1820, h: 0.035, d: 0.02, g: 0.16, to: post }); k.noise({ t: e + 0.05, d: 0.012, g: 0.4, type: 'bandpass', f: 2100, q: 1, to: post }); }
      else if (w.end === 'squelch') { k.noise({ t: e, a: 0.004, h: 0.07, d: 0.05, g: 0.5, type: 'bandpass', f: 1500, q: 0.6, to: post }); k.noise({ t: e + 0.12, d: 0.012, g: 0.5, type: 'bandpass', f: 1300, q: 1, to: post }); }
      else { k.noise({ t: e, a: 0.002, h: 0.03, d: 0.02, g: 0.75, type: 'bandpass', f: 1300, q: 0.9, to: post }); k.tone({ t: e + 0.01, type: 'sawtooth', f: 2100, f1: 900, d: 0.05, g: 0.1, to: post }); }
    },
  };
}
