// KÜL HATTI — karıştırıcı: sabit ses kanalı havuzu, kamera odağına göre uzamsallaştırma, öncelik/üst sınır, ortak yankı, sıkıştırıcı + sınırlayıcı.
import type { FrameCtx } from '../render/shared/env';
import type { Bank } from './bank';
import { impulse, type Space } from './dsp';

/** vol: taban düzey, range: duyulma uzaklığı m, prio: çalma önceliği, max: eşzamanlı üst sınır, gap: iki çalış arası en az sn, jit: perde oynaması */
export interface Snd { vol: number; range: number; prio: number; max: number; gap: number; jit: number; big?: boolean; wet?: number }
const S = (vol: number, range: number, prio: number, max: number, gap: number, jit = 0.05, o: Partial<Snd> = {}): Snd => ({ vol, range, prio, max, gap, jit, ...o });
const DEF = S(0.5, 90, 1, 2, 0.05);
export const SND: Record<string, Snd> = {
  rifle_w: S(0.5, 210, 2, 4, 0.028), rifle_e: S(0.52, 210, 2, 4, 0.028), rifle_r: S(0.55, 210, 2, 4, 0.03), smg: S(0.4, 150, 1.8, 3, 0.03), lmg: S(0.52, 240, 2.4, 4, 0.03, 0.035), coax: S(0.5, 220, 2.2, 3, 0.03, 0.03), hmg: S(0.7, 320, 3, 3, 0.04, 0.035), dmr: S(0.8, 420, 3.2, 2, 0.06, 0.03), autocannon: S(0.8, 380, 3.4, 3, 0.05, 0.03),
  far_small: S(0.5, 420, 1.2, 3, 0.05, 0.1), far_burst: S(0.45, 420, 1.2, 2, 0.2, 0.1), far_heavy: S(0.6, 520, 1.6, 2, 0.12, 0.1), far_boom: S(0.8, 900, 2, 3, 0.12, 0.14),
  cannon: S(0.72, 700, 5, 2, 0.08, 0.04, { big: true }), howitzer: S(0.78, 900, 4.8, 2, 0.1, 0.04, { big: true }), rpg: S(0.8, 380, 4, 2, 0.08), atgm: S(0.75, 380, 4, 2, 0.08), mortar82: S(0.8, 260, 3, 2, 0.1, 0.04), mlrs: S(0.85, 600, 4, 4, 0.12, 0.07), rocketpod: S(0.8, 460, 3.8, 3, 0.12, 0.07), throw: S(0.3, 45, 1, 1, 0.3), fpvlaunch: S(0.4, 110, 2, 2, 0.2),
  ex_frag: S(0.85, 420, 4.5, 3, 0.05, 0.07), ex_he: S(0.85, 800, 5.5, 3, 0.06, 0.08, { big: true }), ex_at: S(0.95, 600, 5, 2, 0.06, 0.06), ex_ied: S(1, 900, 6, 2, 0.1, 0.06, { big: true }), ex_fpv: S(0.95, 560, 5, 3, 0.05, 0.07), ex_bomb: S(1.2, 1200, 7, 3, 0.1, 0.06, { big: true }), ex_missile: S(1.45, 3000, 10, 1, 0.5, 0.02, { big: true, wet: 0.5 }), ex_cook: S(0.95, 600, 5, 2, 0.12, 0.06), splash: S(0.6, 220, 2.6, 2, 0.1), hit_ac: S(0.55, 260, 2.6, 3, 0.05, 0.08),
  hit_ground: S(0.26, 80, 0.7, 3, 0.045, 0.14), hit_wall: S(0.3, 90, 0.8, 3, 0.045, 0.14), hit_armor: S(0.4, 130, 1.5, 3, 0.05, 0.12), hit_flesh: S(0.32, 55, 1, 2, 0.06, 0.1), hit_wood: S(0.32, 80, 0.8, 2, 0.05, 0.12), hit_sand: S(0.3, 70, 0.8, 2, 0.05, 0.12), hit_water: S(0.3, 70, 0.8, 2, 0.06, 0.15), rico: S(0.26, 110, 1.4, 2, 0.16, 0.12), whiz: S(0.34, 60, 1.6, 2, 0.11, 0.15), snap: S(0.42, 60, 1.7, 3, 0.07, 0.12),
  collapse: S(0.8, 700, 6, 2, 0.4, 0.05, { big: true }), struct_hit: S(0.7, 300, 2.8, 2, 0.1, 0.08), treefall: S(0.5, 120, 1.5, 2, 0.2, 0.1), propcrash: S(0.5, 140, 1.6, 2, 0.12, 0.12), wreck: S(1, 600, 5.5, 2, 0.15, 0.05),
  dig: S(0.3, 60, 0.6, 2, 0.22, 0.1), build: S(0.3, 65, 0.6, 2, 0.16, 0.08), built: S(0.45, 90, 1.6, 1, 0.3), reload_s: S(0.26, 45, 0.6, 2, 0.25, 0.06), reload_l: S(0.3, 55, 0.7, 1, 0.4, 0.05), reload_t: S(0.4, 60, 0.9, 1, 0.6, 0.04), wire: S(0.3, 50, 0.8, 1, 0.35, 0.1), step_soft: S(0.16, 40, 0.3, 3, 0.05, 0.14), step_hard: S(0.17, 40, 0.3, 3, 0.05, 0.14), step_water: S(0.24, 45, 0.5, 2, 0.1, 0.14), bodyfall: S(0.4, 60, 1.1, 2, 0.12, 0.08), door: S(0.34, 60, 1, 1, 0.3, 0.06), hatch: S(0.42, 70, 1.1, 1, 0.3, 0.05), hiss: S(0.45, 140, 1.8, 2, 0.2, 0.06), pickup: S(0.3, 45, 0.6, 1, 0.3), heal: S(0.28, 45, 0.7, 1, 0.8), bird: S(0.1, 400, 0.2, 1, 1, 0.1), siren: S(0.34, 5000, 6, 1, 20, 0, { wet: 0.6 }), suck: S(0.8, 260, 6, 1, 1, 0),
};
export const snd = (n: string): Snd => SND[n] ?? (n.startsWith('v_') ? VO : DEF); const VO = S(0.3, 60, 1.2, 1, 1.5, 0.02);

interface Strip { src: AudioBufferSourceNode | null; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode; w: GainNode; name: string; t0: number; end: number; score: number }
export interface PlayOpt { vol?: number; rate?: number; delay?: number; hidden?: boolean; muffled?: boolean; late?: boolean }
export const spat = { g: 0, pan: 0, lp: 20000, eff: 0, d: 0, wet: 0 };
export const lis = { x: 0, y: 0, z: 0, rx: 1, rz: 0, h: 70, r: 42, detail: 0, under: false };

/** Kamera odağı dinleyicidir; kamera yüksekliği herkese ortak bir "uzaklık" ekler (yakınlaşınca sesler öne gelir). */
export function listen(ctx: FrameCtx): void {
  const m = ctx.camera.matrixWorld.elements, l = Math.hypot(m[0], m[2]) || 1; lis.rx = m[0] / l; lis.rz = m[2] / l; lis.x = ctx.focus.x; lis.y = ctx.focus.y; lis.z = ctx.focus.z;
  lis.h = Math.hypot(m[12] - lis.x, m[13] - lis.y, m[14] - lis.z); lis.r = ctx.viewRadius; lis.detail = Math.max(0, Math.min(1, (105 - lis.h) / 60)); lis.under = ctx.underground;
}
export function place(x: number, y: number, z: number, range: number, hidden = false, muffled = false): number {
  const dx = x - lis.x, dz = z - lis.z, d = Math.hypot(dx, dz), eff = Math.hypot(d, lis.h * 0.42, (y - lis.y) * 0.8), over = Math.max(0, eff - 22) / 22; let g = 1 / (1 + over * 0.8); g *= Math.max(0, Math.min(1, (range - eff) / (range * 0.35)));
  let lp = 17500 * Math.exp(-eff / 105) + 420; if (hidden) { g *= 0.75; lp *= 0.6; } if (muffled) { g *= 0.32; lp = Math.min(lp, 340); }
  const p = (dx * lis.rx + dz * lis.rz) / (lis.r * 0.95 + 6); spat.pan = Math.max(-0.88, Math.min(0.88, p / Math.sqrt(1 + p * p * 0.6))); spat.g = g; spat.lp = Math.min(20000, lp); spat.eff = eff; spat.d = d; spat.wet = Math.min(0.62, 0.09 + eff / 300) * (lis.under ? 1.7 : 1); return g;
}

export class Mixer {
  readonly master: GainNode; readonly sfx: GainNode; readonly music: GainNode; readonly musicF: BiquadFilterNode; readonly voice: GainNode; readonly ui: GainNode; readonly world: GainNode; readonly duckG: GainNode; readonly duckF: BiquadFilterNode; readonly big: GainNode; readonly rev: GainNode; readonly amb: GainNode;
  private conv: ConvolverNode; private strips: Strip[] = []; private last = new Map<string, number>(); private space: Space | '' = ''; private uiEnds: number[] = []; private ringAt = -99; private irs = new Map<Space, AudioBuffer>(); dropped = 0; stolen = 0;
  static readonly SMALL = 18; static readonly BIG = 3;
  constructor(readonly c: BaseAudioContext, private bank: Bank) {
    const G = (v: number, to?: AudioNode) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // çıkış: sınırlayıcı → yumuşak kırpıcı (tavan 0.97)
    const clip = c.createWaveShaper(), n = 2049, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.25 * Math.tanh((a - 0.72) / 0.25)); } clip.curve = cv; clip.connect(c.destination);
    const pre = G(0.5 * 0.9, clip), lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09; lim.connect(pre); // düğümün otomatik telafi kazancının (~1.39) çoğunu geri alır
    this.master = G(0.8, lim); this.sfx = G(1, this.master); this.voice = G(1, this.master); this.ui = G(0.5, this.master); this.musicF = c.createBiquadFilter(); this.musicF.type = 'lowpass'; this.musicF.frequency.value = 18000; this.musicF.connect(this.master); this.music = G(1, this.musicF);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(G(0.62, this.sfx));
    const shelf = c.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 130; shelf.gain.value = -4.5; shelf.connect(comp); this.world = G(1, shelf); // üst üste binen baslar karışımı çamurlaştırmasın
    // big sıkıştırıcıyı atlar: büyük patlamalar kalabalık çatışmanın üstünde kalsın
    this.duckF = c.createBiquadFilter(); this.duckF.type = 'lowpass'; this.duckF.frequency.value = 20000; this.duckF.connect(this.world); this.duckG = G(1, this.duckF); this.big = G(1, G(1.15, this.sfx)); this.amb = G(0.5, this.duckG);
    this.conv = c.createConvolver(); this.conv.normalize = false; this.conv.connect(G(0.9, this.world)); const rhp = c.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 95; rhp.Q.value = 0.5; rhp.connect(this.conv); this.rev = G(1, rhp);
    for (let i = 0; i < Mixer.SMALL + Mixer.BIG; i++) this.strips.push(this.strip(i < Mixer.SMALL ? this.duckG : this.big));
  }
  strip(to: AudioNode): Strip { const c = this.c, f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), w = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.4; g.gain.value = 0; w.gain.value = 0; f.connect(g); g.connect(p); p.connect(to); g.connect(w); w.connect(this.rev); return { src: null, f, g, p, w, name: '', t0: 0, end: 0, score: 0 }; }
  setSpace(s: Space): void { if (s === this.space) return; this.space = s; let b = this.irs.get(s); if (!b) this.irs.set(s, b = impulse(s, this.c.sampleRate)); this.conv.buffer = b; }
  active(): number { const t = this.c.currentTime; let n = 0; for (const s of this.strips) if (s.src && s.end > t) n++; return n + this.uiEnds.filter(e => e > t).length; }
  /** Konumlu tek atımlık ses. Duyulmayacaksa, sınır doluysa ya da banka hazır değilse sessizce atlar. */
  play(name: string, x: number, y: number, z: number, o: PlayOpt = {}): boolean {
    const d = snd(name), now = this.c.currentTime; if (place(x, y, z, d.range, o.hidden, o.muffled) < 0.012) return false; const { g, pan, lp, wet, eff } = spat, vol = g * d.vol * (o.vol ?? 1); if (vol < 0.006) return false;
    if (now + (o.delay ?? 0) - (this.last.get(name) ?? -9) < d.gap) return false; const score = d.prio * (0.25 + g);
    let same = 0, worst: Strip | null = null, slot: Strip | null = null, weak: Strip | null = null; const a = d.big ? Mixer.SMALL : 0, b = d.big ? this.strips.length : Mixer.SMALL;
    for (let i = a; i < b; i++) { const s = this.strips[i]; if (!s.src || s.end <= now) { slot ??= s; continue; } const left = s.score * (0.35 + 0.65 * Math.max(0, (s.end - now) / Math.max(0.05, s.end - s.t0))); if (s.name === name) { same++; if (!worst || s.t0 < worst.t0) worst = s; } if (!weak || left < weak.score * (0.35 + 0.65 * Math.max(0, (weak.end - now) / Math.max(0.05, weak.end - weak.t0)))) weak = s; }
    if (same >= d.max) { if (!worst || worst.score > score * 1.6 || worst.t0 > now - 0.03) { this.dropped++; return false; } slot = worst; } else if (!slot) { if (!weak || weak.score * 0.7 > score) { this.dropped++; return false; } slot = weak; }
    const buf = this.bank.get(name); if (!buf) return false; let t = now + (o.delay ?? 0) + (o.late && eff > 55 ? Math.min(1.1, (eff - 45) / 340) : 0); this.last.set(name, t);
    if (slot.src && slot.end > now) { this.stolen++; slot.g.gain.cancelScheduledValues(now); slot.g.gain.setTargetAtTime(0, now, 0.004); try { slot.src.stop(now + 0.018); } catch { } t = Math.max(t, now + 0.02); } else slot.g.gain.cancelScheduledValues(now);
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * d.jit), s = this.c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(slot.f);
    slot.g.gain.setValueAtTime(vol, t); slot.f.frequency.setValueAtTime(lp, t); slot.p.pan.setValueAtTime(pan, t); slot.w.gain.setValueAtTime(Math.min(1, wet + (d.wet ?? 0)), t); s.start(t); s.onended = () => { s.disconnect(); if (slot!.src === s) slot!.src = null; };
    slot.src = s; slot.name = name; slot.t0 = t; slot.end = t + buf.duration / rate; slot.score = score; return true;
  }
  /** Konumsuz: arayüz, telsiz, uyarı. Süre döndürür, çalmadıysa 0. */
  flat(name: string, to: AudioNode, vol = 1, o: { rate?: number; pan?: number; delay?: number } = {}): number {
    const now = this.c.currentTime; this.uiEnds = this.uiEnds.filter(e => e > now); if (to === this.ui && this.uiEnds.length >= 3) return 0; const b = this.bank.get(name); if (!b) return 0;
    const s = this.c.createBufferSource(), g = this.c.createGain(), t = now + (o.delay ?? 0); s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = vol; s.connect(g); let out: AudioNode = g; if (o.pan) { const p = this.c.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; } out.connect(to); s.start(t); s.onended = () => { s.disconnect(); g.disconnect(); out.disconnect(); }; const len = b.duration / (o.rate ?? 1); if (to === this.ui) this.uiEnds.push(t + len); return len;
  }
  /** Büyük patlama: dünya kısılır ve boğulur, sonra açılır. k 0..1 */
  duck(k: number, delay = 0): void {
    const t = this.c.currentTime + delay + 0.03, g = this.duckG.gain, f = this.duckF.frequency, hold = 0.1 + k * 0.35, back = 0.18 + k * 0.4; g.cancelScheduledValues(t); g.setTargetAtTime(1 - 0.72 * k, t, 0.02); g.setTargetAtTime(1, t + hold, back); f.cancelScheduledValues(t); f.setTargetAtTime(20000 * Math.pow(0.05, k), t, 0.02); f.setTargetAtTime(20000, t + hold, back * 1.4);
  }
  /** Hafif kulak çınlaması: iki yakın ince ton, çok düşük düzey */
  ring(k: number): void {
    const now = this.c.currentTime; if (now - this.ringAt < 9) return; this.ringAt = now; const g = this.c.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.028 * k, now + 0.12); g.gain.setTargetAtTime(0, now + 0.35, 0.75); g.connect(this.sfx); const o = this.c.createOscillator(); o.frequency.value = 4870; const am = this.c.createGain(); o.connect(am); am.connect(g); o.start(now); o.stop(now + 4.5); o.onended = () => g.disconnect();
  }
  stopWorld(fade = 0.05): void { const now = this.c.currentTime; for (const s of this.strips) if (s.src) { s.g.gain.cancelScheduledValues(now); s.g.gain.setTargetAtTime(0, now, fade / 3); try { s.src.stop(now + fade * 1.6); } catch { } s.end = now + fade * 1.6; } this.last.clear(); }
}
export type { Strip };
