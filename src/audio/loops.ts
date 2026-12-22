// KÜL HATTI — sürekli sesler: motor, palet, dron, jet, füze, düşen mermi ıslığı, yangın + ortam döngüleri. Her taramada en duyulur 9 kaynak seçilir.
import type { MapData, Unit, VehicleType } from '../core/types';
import { VEHICLE } from '../core/defs';
import type { FrameCtx } from '../render/shared/env';
import type { Bank } from './bank';
import { place, spat, lis, type Mixer, type Strip } from './mixer';

interface Cand { key: number; name: string; g: number; pan: number; lp: number; rate: number; wet: number; score: number }
interface Loop { key: number; s: Strip; rate: number }
const MAX = 9, C2 = 200; // C2: abartılı Doppler için "ses hızı"
const ENGINE: Record<VehicleType, [string, number, number]> = { tank: ['l_diesel', 0.92, 0.36], spg: ['l_diesel', 1.02, 0.32], ifv: ['l_diesel', 1.22, 0.29], mlrs: ['l_truck', 0.86, 0.26], truck: ['l_truck', 1, 0.22], technical: ['l_light', 1, 0.24], rockettruck: ['l_light', 0.9, 0.24], ugv: ['l_ugv', 1, 0.26] };
const hash = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

export class Loops {
  private cand: Cand[] = Array.from({ length: 96 }, () => ({ key: 0, name: '', g: 0, pan: 0, lp: 0, rate: 1, wet: 0, score: 0 })); private n = 0; private live: Loop[] = []; private dist = new Map<number, number>(); private seen = new Set<number>(); private sucked = -1;
  private amb: { name: string; s: AudioBufferSourceNode; g: GainNode; vol: number }[] = []; private ambWant: [string, number][] = []; private ambUnder = false; private frontAt = 0; private birdAt = 0; private birds = 0; /** yalnız test: false → ortam ve uzak cephe sesi yok */ ambient = true;
  constructor(private m: Mixer, private bank: Bank) { }
  get count(): number { return this.live.length + this.amb.length; }

  private push(key: number, name: string, vol: number, rate: number, score = 1): void {
    if (this.n >= this.cand.length || spat.g * vol < 0.012) return; const c = this.cand[this.n++]; c.key = key; c.name = name; c.g = spat.g * vol; c.pan = spat.pan; c.lp = spat.lp; c.wet = spat.wet * 0.7; c.rate = rate; c.score = c.g * score;
  }
  /** Yaklaşma hızından perde çarpanı */
  private doppler(key: number, dt: number, c = C2): number { const d = spat.eff, p = this.dist.get(key); this.dist.set(key, d); this.seen.add(key); if (p === undefined || dt <= 0) return 1; return Math.max(0.62, Math.min(1.6, 1 / (1 + Math.max(-c * 0.42, Math.min(c * 0.7, (d - p) / dt)) / c))); }

  /** ~16 Hz çağrılır. dt: gerçek sn, simDt>0 değilse sahne duruyor. */
  scan(ctx: FrameCtx, dt: number, simDt: number): void {
    this.n = 0; this.seen.clear(); const sim = ctx.sim, T = ctx.time, layer = ctx.underground ? 1 : 0;
    for (const u of sim.units) {
      if (u.kind === 'soldier') continue; const hid = !ctx.reveal && u.player !== ctx.viewer && !sim.visible(ctx.viewer, u), muf = u.layer !== layer;
      if (u.kind === 'vehicle') this.vehicle(u, T, hid, muf); else if (u.alive) this.drone(u, T, hid, muf, simDt);
    }
    let wh = 0; for (const p of sim.projectiles) {
      if (!p.alive) continue; const key = 1e7 + p.id * 4, muf = p.layer !== layer, sp = Math.hypot(p.vx, p.vy, p.vz);
      if (p.kind === 'jet') { place(p.x, p.y, p.z, 900, false, muf); this.push(key, 'l_jet', 1.25, 1.02 * this.doppler(key, simDt, 230), 4); continue; }
      if (p.kind === 'ballistic') { place(p.x, p.y, p.z, 1600, false, muf); const dop = this.doppler(key, simDt, 320); this.push(key, 'l_rocket', 1.3, 0.62 * dop, 5); const eta = p.vy < 0 ? (p.y - p.ty) / -p.vy : 9; if (eta < 1.05 && this.sucked !== p.id) { this.sucked = p.id; this.m.play('suck', p.tx, p.ty, p.tz); } continue; }
      if (p.kind === 'rocket' || p.kind === 'atgm' || p.kind === 'mlrs') { if (place(p.x, p.y, p.z, 260, false, muf) > 0.03) this.push(key, 'l_rocket', 0.5, (p.kind === 'atgm' ? 1.35 : p.kind === 'mlrs' ? 0.85 : 1.1) * (0.8 + Math.min(0.4, sp / 200)) * this.doppler(key, simDt), 1.5); }
      if ((p.kind === 'mortar' || p.kind === 'howitzer' || p.kind === 'bomb' || p.kind === 'mlrs') && p.vy < -1.5 && wh < 3) { // düşen mermi ıslığı: yere yaklaştıkça güçlenir, perdesi düşer
        const eta = (p.y - p.ty) / -p.vy; if (eta < 2.4 && eta > 0) { place(p.tx, p.ty, p.tz, 120, false, muf); const k = 1 - eta / 2.4; if (spat.g > 0.1) { wh++; this.push(key + 1, 'l_whistle', 0.42 * k * k, (p.kind === 'mortar' ? 1.12 : p.kind === 'bomb' ? 0.66 : 0.86) * (0.72 + 0.42 * (1 - k)), 3); } } }
    }
    for (const k of this.dist.keys()) if (!this.seen.has(k)) this.dist.delete(k);
    this.assign(dt, simDt > 0);
  }
  private vehicle(u: Unit, T: number, hid: boolean, muf: boolean): void {
    const key = u.id * 4; if (!u.alive || u.burning > 0) { const age = u.alive ? 0 : T - u.wreckTime; if (age < 45 && place(u.x, u.y, u.z, 90, hid, muf) > 0.05) this.push(key + 2, 'l_fire', 0.5 * (1 - age / 50), 0.95 + hash(u.id) * 0.1, 0.8); if (!u.alive) return; }
    const type = u.type as VehicleType, e = ENGINE[type] ?? ENGINE.truck, k = Math.min(1, Math.abs(u.speed) / (VEHICLE[type]?.speed ?? 8)); if (place(u.x, u.y, u.z, 170, hid, muf) < 0.02) return;
    this.push(key, e[0], e[2] * (0.34 + 0.66 * k), e[1] * (0.82 + 0.62 * k) * (0.97 + hash(u.id) * 0.06), 1); if (VEHICLE[type]?.tracked && type !== 'ugv' && k > 0.06) this.push(key + 1, 'l_tracks', 0.42 * Math.sqrt(k), 0.55 + 0.75 * k, 0.8);
  }
  private drone(u: Unit, T: number, hid: boolean, muf: boolean, simDt: number): void {
    const key = u.id * 4;
    if (u.type === 'recon') { if (place(u.x, u.y, u.z, 130, hid, muf) > 0.03) this.push(key, 'l_recon', 0.26, (0.95 + Math.sin(T * 0.9 + u.seed * 9) * 0.02) * this.doppler(key, simDt, 160), 0.9); return; }
    if (place(u.x, u.y, u.z, 170, hid, muf) < 0.02) return; const near = Math.max(0, 1 - spat.eff / 85), dive = u.pz !== undefined && simDt > 0 ? Math.max(-1, Math.min(1, (u.py - u.y) * 3)) : 0; // yaklaştıkça ve daldıkça tizleşir; pilot düzeltmeleri titretir
    const wob = Math.sin(T * 6.3 + u.seed * 40) * 0.018 + Math.sin(T * 17 + u.seed * 11) * 0.012 * (1 + near), dop = this.doppler(key, simDt, 95); this.push(key, 'l_fpv', 0.34 + 0.34 * near * near, (0.84 + 0.2 * Math.min(1, u.speed / 19) + 0.38 * near * near + 0.16 * dive + wob) * dop, 2.6);
  }
  private assign(dt: number, moving: boolean): void {
    const now = this.m.c.currentTime, c = this.cand; for (const l of this.live) for (let i = 0; i < this.n; i++) if (c[i].key === l.key) { c[i].score *= 1.35; break; } // titremeyi önle
    for (let i = 0; i < Math.min(MAX, this.n); i++) { let k = i; for (let j = i + 1; j < this.n; j++) if (c[j].score > c[k].score) k = j; if (k !== i) { const t = c[i]; c[i] = c[k]; c[k] = t; } } const top = Math.min(MAX, this.n);
    for (let i = this.live.length - 1; i >= 0; i--) { const l = this.live[i]; let keep = false; for (let k = 0; k < top; k++) if (c[k].key === l.key && c[k].name === l.s.name) keep = true; if (!keep) { this.free(l, 0.14); this.live.splice(i, 1); } }
    for (let k = 0; k < top; k++) {
      const q = c[k]; let l: Loop | undefined; for (const x of this.live) if (x.key === q.key && x.s.name === q.name) l = x;
      if (!l) { if (this.live.length >= MAX) continue; const b = this.bank.get(q.name); if (!b) continue; const s = this.spare() ?? this.m.strip(this.m.duckG), src = this.m.c.createBufferSource(); src.buffer = b; src.loop = true; src.playbackRate.value = q.rate; src.connect(s.f); s.src = src; s.name = q.name; s.g.gain.cancelScheduledValues(now); s.g.gain.setValueAtTime(0, now); s.p.pan.value = q.pan; s.f.frequency.value = q.lp; s.w.gain.value = q.wet; src.start(now, hash(q.key) * b.duration); l = { key: q.key, s, rate: q.rate }; this.live.push(l); }
      const tc = Math.max(0.05, dt * 0.9); l.s.g.gain.setTargetAtTime(q.g, now, tc); l.s.p.pan.setTargetAtTime(q.pan, now, tc); l.s.f.frequency.setTargetAtTime(q.lp, now, tc); l.s.w.gain.setTargetAtTime(q.wet, now, tc * 2); if (moving) l.s.src!.playbackRate.setTargetAtTime(q.rate, now, tc * (q.name === 'l_diesel' || q.name === 'l_truck' || q.name === 'l_light' ? 5 : 1.1));
    }
  }
  private pool: { s: Strip; at: number }[] = [];
  private spare(): Strip | null { const now = this.m.c.currentTime; for (let i = 0; i < this.pool.length; i++) if (this.pool[i].at < now) return this.pool.splice(i, 1)[0].s; return null; }
  private free(l: Loop, fade: number): void { const now = this.m.c.currentTime, src = l.s.src; l.s.g.gain.cancelScheduledValues(now); l.s.g.gain.setTargetAtTime(0, now, fade / 3); if (src) { try { src.stop(now + fade * 1.5); } catch { } src.onended = () => src.disconnect(); } l.s.src = null; this.pool.push({ s: l.s, at: now + fade * 1.6 }); }

  // ---------------------------------------------------------------- ortam
  setMap(map: MapData): void {
    const w: [string, number][] = [], night = map.time === 'night', cold = map.biome === 'winter' || map.weather === 'snow'; const wind = { steppe: 0.55, forest: 0.4, desert: 0.5, urban: 0.34, winter: 0.62 }[map.biome] ?? 0.45;
    w.push(['a_wind', wind * (map.weather === 'clear' ? 0.85 : 1.15)]); if (map.weather === 'rain') w.push(['a_rain', 0.62]); else if (map.weather === 'dust') w.push(['a_dust', 0.5]);
    if (!cold && map.weather !== 'rain' && map.weather !== 'dust') { if (night || map.time === 'dusk') w.push(['a_night', map.biome === 'urban' ? 0.14 : 0.3]); else if (map.biome !== 'urban') w.push(['a_day', map.biome === 'desert' || map.time === 'noon' ? 0.2 : 0.12]); }
    this.birds = !cold && !night && map.weather !== 'rain' && map.biome !== 'desert' ? (map.time === 'morning' ? 1 : 0.4) : 0; this.ambWant = w; this.stopAmb(0.3); for (const [n] of w) this.bank.want(n, 5); this.bank.want('a_cave', 1.5);
  }
  /** Rüzgâr/yağmur/böcek düzeyi, yeraltı geçişi ve uzak cephe gümbürtüsü. heat: müzik yoğunluğu 0..1 */
  ambience(ctx: FrameCtx, heat: number): void {
    if (!this.ambient) return;
    const now = this.m.c.currentTime, under = ctx.underground; if (under !== this.ambUnder) { this.ambUnder = under; this.stopAmb(0.5); } const want: [string, number][] = under ? CAVE : this.ambWant;
    for (const [n, v] of want) { let a = this.amb.find(x => x.name === n); if (!a) { const b = this.bank.get(n); if (!b || this.amb.length >= 3) continue; const s = this.m.c.createBufferSource(), g = this.m.c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.m.amb); s.start(now, Math.random() * b.duration); a = { name: n, s, g, vol: 0 }; this.amb.push(a); } // yüksekten rüzgâr artar, yakından böcek
      const h = Math.min(1, lis.h / 150), k = n === 'a_wind' ? 0.6 + h * 0.7 : n === 'a_night' || n === 'a_day' ? 1.2 - h * 0.7 : 1; const t = v * k * (1 - heat * 0.3); if (Math.abs(t - a.vol) > 0.01) { a.vol = t; a.g.gain.setTargetAtTime(t, now, 0.7); } }
    if (now > this.frontAt) { // görünmeyen cephe: ufuktan gelen top ve makineli
      if (this.frontAt > 0) { const an = Math.random() * 6.283, R = 170 + Math.random() * 220, x = lis.x + Math.cos(an) * R, z = lis.z + Math.sin(an) * R, r = Math.random(), v = (under ? 0.5 : 1) * (0.55 + Math.random() * 0.5); if (r < 0.55) { this.m.play('far_boom', x, 0, z, { vol: v, muffled: under }); if (r < 0.2) this.m.play('far_boom', x + 30, 0, z, { vol: v * 0.7, delay: 0.5 + Math.random(), muffled: under }); } else if (!under) this.m.play(r < 0.85 ? 'far_burst' : 'far_heavy', x, 0, z, { vol: v * 0.7 }); }
      this.frontAt = now + 3.5 + Math.random() * 9 + heat * 6;
    }
    if (this.birds && !under && now > this.birdAt) { if (this.birdAt > 0 && heat < 0.25) this.m.play('bird', lis.x + (Math.random() - 0.5) * 80, 0, lis.z + (Math.random() - 0.5) * 80, { vol: 0.7 + Math.random() * 0.5, rate: 0.9 + Math.random() * 0.3 }); this.birdAt = now + (2.5 + Math.random() * 9) / this.birds; }
  }
  stopAmb(fade: number): void { const now = this.m.c.currentTime; for (const a of this.amb) { a.g.gain.cancelScheduledValues(now); a.g.gain.setTargetAtTime(0, now, fade / 3); a.s.stop(now + fade * 1.6); const g = a.g; a.s.onended = () => g.disconnect(); } this.amb.length = 0; }
  stopAll(fade = 0.08): void { for (const l of this.live) this.free(l, fade); this.live.length = 0; this.stopAmb(fade); this.dist.clear(); }
}
const CAVE: [string, number][] = [['a_cave', 0.55]];
