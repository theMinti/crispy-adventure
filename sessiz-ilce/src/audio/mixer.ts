// SESSİZ İLÇE — karıştırıcı: sabit kanal havuzu, dinleyiciye göre uzamsallaştırma (mesafe + duvar), öncelik, mekân yankısı, "kulak" süzgeci, sınırlayıcı.
import type { World } from '../core/types';
import { inside, los } from '../core/grid';
import type { Bank } from './bank';
import { impulse, type Space } from './dsp';
import { snd, UI } from './levels';

export interface Strip { src: AudioBufferSourceNode | null; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode; ro: GainNode; ri: GainNode; name: string; grp: string; t0: number; end: number; score: number }
export interface PlayOpt { vol?: number; rate?: number; delay?: number; /** duvar hesabını atla (oyuncunun kendi sesi, gök) */ open?: boolean; /** azami frekans */ lp?: number }
/** place() çıktısı */
export const spat = { g: 0, pan: 0, lp: 20000, d: 0, out: 0, room: 0 };
type OutSpace = 'town' | 'field' | 'forest';
const LISTEN_SPREAD = 11; // m: bu kadar yandaki ses yarıya yakın kayar

export class Mixer {
  readonly master: GainNode; readonly sfx: GainNode; readonly ui: GainNode; readonly amb: GainNode; readonly music: GainNode; readonly duckM: GainNode; readonly world: GainNode; readonly body: GainNode; private ear: BiquadFilterNode; private earG: GainNode; private outIn: GainNode; private roomIn: GainNode; private sp = new Map<Space, GainNode>(); private strips: Strip[] = []; private last = new Map<string, number>(); private uiEnds: number[] = []; private earK = 0; private earAt = 0; private ringAt = -99;
  outSpace: OutSpace = 'town'; roomSpace: 'room' | 'hall' = 'room'; dropped = 0; stolen = 0;
  lis = { x: 0, z: 0, rx: 1, rz: 0, bld: 0, w: null as World | null };
  static readonly N = 30; static readonly GRP: Record<string, number> = { z: 10, bash: 6, imp: 6 };
  constructor(readonly c: BaseAudioContext, private bank: Bank) {
    const G = (v: number, to?: AudioNode): GainNode => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // çıkış: sınırlayıcı → yumuşak kırpıcı (tavan 0,97). Sessiz sesler sıkıştırılmaz; yalnız atış ve patlama sınırlanır.
    const clip = c.createWaveShaper(), n = 2049, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.25 * Math.tanh((a - 0.72) / 0.25)); } clip.curve = cv; clip.connect(c.destination);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 14; lim.attack.value = 0.001; lim.release.value = 0.12; lim.connect(G(0.5 * 0.74, clip)); // 0.5: kırpıcı ±2 girişe göre; 0.74: düğümün kendi telafi kazancını geri alır
    this.master = G(0.8, lim); this.sfx = G(1, this.master); this.ui = G(1, this.sfx); this.body = G(1, this.sfx); this.duckM = G(1, this.master); this.music = G(1, this.duckM);
    this.earG = G(1, this.sfx); this.ear = c.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.frequency.value = 20000; this.ear.Q.value = 0.4; this.ear.connect(this.earG); this.world = G(1, this.ear); this.amb = G(1, G(1, this.master));
    const hp = (f: number): BiquadFilterNode => { const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = f; h.Q.value = 0.5; return h; }; const ho = hp(110), hr = hp(140); this.outIn = G(1, ho); this.roomIn = G(1, hr); this.bus(ho, ['town', 'field', 'forest'], 0.85); this.bus(hr, ['room', 'hall'], 0.8); this.setSpace('town', 'room', true);
    for (let i = 0; i < Mixer.N; i++) this.strips.push(this.strip());
  }
  private bus(from: AudioNode, names: Space[], wet: number): void { for (const s of names) { const g = this.c.createGain(), cv = this.c.createConvolver(), w = this.c.createGain(); g.gain.value = 0; w.gain.value = wet; cv.normalize = false; cv.buffer = impulse(s, this.c.sampleRate); from.connect(g); g.connect(cv); cv.connect(w); w.connect(this.world); this.sp.set(s, g); } }
  setSpace(o: OutSpace, r: 'room' | 'hall', now = false): void { if (!now && o === this.outSpace && r === this.roomSpace) return; this.outSpace = o; this.roomSpace = r; const t = this.c.currentTime; for (const [s, g] of this.sp) { const v = s === o || s === r ? 1 : 0; if (now) g.gain.value = v; else g.gain.setTargetAtTime(v, t, 0.3); } }
  strip(): Strip { const c = this.c, f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), ro = c.createGain(), ri = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.4; g.gain.value = ro.gain.value = ri.gain.value = 0; f.connect(g); g.connect(p); p.connect(this.world); g.connect(ro); g.connect(ri); ro.connect(this.outIn); ri.connect(this.roomIn); return { src: null, f, g, p, ro, ri, name: '', grp: '', t0: 0, end: 0, score: 0 }; }

  listen(w: World, x: number, z: number, camYaw: number): void { const l = this.lis; l.w = w; l.x = x; l.z = z; l.rx = Math.sin(camYaw); l.rz = -Math.cos(camYaw); l.bld = inside(w, x, z) ? w.bld[(z | 0) * w.N + (x | 0)] : 0; }
  bldAt(x: number, z: number): number { const w = this.lis.w; return w && inside(w, x, z) ? w.bld[(z | 0) * w.N + (x | 0)] : 0; }
  /** Mesafe, yön, duvar. Sonuç spat'ta. */
  place(x: number, z: number, ref: number, range: number, open = false): number {
    const l = this.lis, dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz), s = spat; s.d = d; if (d > range) return s.g = 0;
    let g = ref / (ref + Math.max(0, d - 3)) * Math.min(1, (range - d) / (range * 0.35)), lp = 19000 * Math.exp(-d / 62) + 420, out = 0, room = 0; const sb = open ? l.bld : this.bldAt(x, z);
    if (!open && d > 1.2 && l.w && !los(l.w, l.x, l.z, x, z)) { if (sb === l.bld && sb) { g *= 0.62; lp = Math.min(lp, 1700); } else if (sb === l.bld) { g *= 0.72; lp = Math.min(lp, 1900); } else { g *= 0.42; lp = Math.min(lp, 760); } } else if (sb !== l.bld) { g *= 0.85; lp = Math.min(lp, 5200); } // pencere/kapı aralığından
    if (sb) { room = sb === l.bld ? 0.3 : 0.08; out = sb === l.bld ? 0 : 0.05; } else { out = 0.045 + Math.min(0.3, d / 240); if (l.bld) out *= 0.5; }
    const p = (dx * l.rx + dz * l.rz) / LISTEN_SPREAD; s.pan = 0.9 * p / Math.sqrt(1 + p * p); s.g = g; s.lp = lp; s.out = out; s.room = room; return g;
  }
  active(): number { const t = this.c.currentTime; let n = 0; for (const s of this.strips) if (s.src && s.end > t) n++; return n; }
  /** Konumlu tek atımlık ses. Duyulmayacaksa, sınır doluysa ya da pişmemişse sessizce atlar. */
  play(name: string, x: number, z: number, o: PlayOpt = {}): boolean {
    const d = snd(name), now = this.c.currentTime, at = now + (o.delay ?? 0); if (at - (this.last.get(name) ?? -9) < d.gap && at >= (this.last.get(name) ?? -9)) return false; if (this.place(x, z, d.ref, d.range, o.open) <= 0) return false; const vol = spat.g * d.vol * (o.vol ?? 1); if (vol < 0.0025) return false;
    const { pan, lp, out, room } = spat, score = d.prio * (0.3 + spat.g), cap = d.grp ? Mixer.GRP[d.grp] ?? 99 : 99; let same = 0, grp = 0, slot: Strip | null = null, oldest: Strip | null = null, weakG: Strip | null = null, weak: Strip | null = null; const left = (s: Strip): number => s.score * (0.35 + 0.65 * Math.max(0, (s.end - now) / Math.max(0.05, s.end - s.t0)));
    for (const s of this.strips) { if (!s.src || s.end <= now) { slot ??= s; continue; } if (s.name === name) { same++; if (!oldest || s.t0 < oldest.t0) oldest = s; } if (d.grp && s.grp === d.grp) { grp++; if (!weakG || left(s) < left(weakG)) weakG = s; } if (!weak || left(s) < left(weak)) weak = s; }
    if (same >= d.max) { if (!oldest || left(oldest) > score * 1.3) { this.dropped++; return false; } slot = oldest; } else if (grp >= cap) { if (!weakG || left(weakG) > score) { this.dropped++; return false; } slot = weakG; } else if (!slot) { if (!weak || left(weak) > score * 1.2) { this.dropped++; return false; } slot = weak; }
    const buf = this.bank.get(name); if (!buf) return false; let t = at; this.last.set(name, t); const G = slot.g.gain; G.cancelScheduledValues(now);
    if (slot.src && slot.end > now) { this.stolen++; G.setTargetAtTime(0, now, 0.004); try { slot.src.stop(now + 0.018); } catch { /* zaten durmuş */ } t = Math.max(t, now + 0.022); }
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * d.jit), s = this.c.createBufferSource(), st = slot; s.buffer = buf; s.playbackRate.value = rate; s.connect(st.f); G.setValueAtTime(vol, t); st.f.frequency.setValueAtTime(Math.min(lp, o.lp ?? 20000), t); st.p.pan.setValueAtTime(pan, t); st.ro.gain.setValueAtTime(out + (out ? d.wet : 0), t); st.ri.gain.setValueAtTime(room, t); s.start(t); s.onended = () => { s.disconnect(); if (st.src === s) st.src = null; };
    st.src = s; st.name = name; st.grp = d.grp ?? ''; st.t0 = t; st.end = t + buf.duration / rate; st.score = score; return true;
  }
  /** Konumsuz: arayüz, kalp, nefes */
  flat(name: string, vol = UI[name] ?? 0.15, to: AudioNode = this.ui, o: { rate?: number; delay?: number; pan?: number } = {}): boolean {
    const now = this.c.currentTime; if (to === this.ui) { this.uiEnds = this.uiEnds.filter(e => e > now); if (this.uiEnds.length >= 4 || now - (this.last.get(name) ?? -9) < 0.035) return false; this.last.set(name, now); } const b = this.bank.get(name); if (!b) return false;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (0.985 + Math.random() * 0.03); g.gain.value = vol; s.connect(g); g.connect(to); s.start(now + (o.delay ?? 0)); s.onended = () => { s.disconnect(); g.disconnect(); }; if (to === this.ui) this.uiEnds.push(now + b.duration); return true;
  }
  /** Yakın atış/patlama: işitme eşiği kayar (dünya boğulur, sonra açılır). k 0..1; ring: çınlama */
  deafen(k: number, ring: boolean): void {
    const now = this.c.currentTime; this.earK = Math.min(1, Math.max(this.earK * Math.exp(-(now - this.earAt) / 2), k)); this.earAt = now; const e = this.earK, t = now + 0.16, f = this.ear.frequency, g = this.earG.gain; f.cancelScheduledValues(now); g.cancelScheduledValues(now); f.setValueAtTime(20000, now); f.setTargetAtTime(20000 * Math.pow(0.045, e), t, 0.05); f.setTargetAtTime(20000, t + 0.35 + e * 1.1, 0.5 + e * 0.9); g.setValueAtTime(1, now); g.setTargetAtTime(1 - 0.45 * e, t, 0.05); g.setTargetAtTime(1, t + 0.35 + e * 1.1, 0.5 + e * 0.9);
    if (ring && now - this.ringAt > 2.5) { this.ringAt = now; const o = this.c.createGain(); o.gain.setValueAtTime(0, now); o.gain.linearRampToValueAtTime(0.016 * k, now + 0.25); o.gain.setTargetAtTime(0, now + 0.9, 0.9); o.connect(this.sfx); for (const [hz, v] of [[5120, 1], [5133, 0.5]]) { const s = this.c.createOscillator(), a = this.c.createGain(); s.frequency.value = hz; a.gain.value = v; s.connect(a); a.connect(o); s.start(now); s.stop(now + 5.5); s.onended = () => a.disconnect(); } }
  }
  /** Kalıcı boğulma (ölüm, uyku): 0 açık, 1 kapalı */
  smother(k: number, tc: number): void { const t = this.c.currentTime; this.ear.frequency.cancelScheduledValues(t); this.earG.gain.cancelScheduledValues(t); this.ear.frequency.setTargetAtTime(20000 * Math.pow(0.02, k), t, tc); this.earG.gain.setTargetAtTime(1 - 0.72 * k, t, tc); }
  duckMusic(to: number, hold: number): void { const g = this.duckM.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.03); g.setTargetAtTime(1, t + hold, 0.9); }
}
