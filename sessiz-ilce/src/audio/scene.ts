// SESSİZ İLÇE — süregelen dünya: hava, gece/gündüz canlıları, uzak sürü, ateş/jeneratör/buzdolabı/alarm/helikopter döngüleri, oyuncunun bedeni (kalp, nefes).
import { G, type Prop, type SimView } from '../core/types';
import { inside } from '../core/grid';
import type { Bank } from './bank';
import { spat, type Mixer, type Strip } from './mixer';

interface Amb { f: BiquadFilterNode; g: GainNode; p: StereoPannerNode; s: AudioBufferSourceNode | null; v: number; off: number }
interface Loop { key: number; s: Strip; }
interface Cand { key: number; name: string; vol: number; g: number; pan: number; lp: number; out: number; room: number; rate: number }
export interface Alarm { x: number; z: number; kind: 'l_carhorn' | 'l_bell' }
const LOOP_KIND: Record<string, string> = { fridge: 'l_fridge', drinkcooler: 'l_fridge', freezer: 'l_fridge', b_generator: 'l_gen', b_campfire: 'l_fire', stovewood: 'l_fire', oven: 'l_fire', fountain: 'l_water' }, MAX = 9;
const LV: Record<string, [number, number, number]> = { l_fridge: [0.035, 4, 11], l_gen: [0.42, 14, 90], l_fire: [0.2, 6, 28], l_water: [0.07, 5, 22], l_carhorn: [0.55, 32, 260], l_bell: [0.5, 28, 220], l_heli: [0.6, 90, 600] };
const clamp01 = (x: number): number => x < 0 ? 0 : x > 1 ? 1 : x, rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Scene {
  private amb = new Map<string, Amb>(); private live: Loop[] = []; private free: { s: Strip; at: number }[] = []; private cand: Cand[] = []; private n = 0; private props: Prop[] = []; private rev = -1; private w: unknown = null; private acc = 9; private slow = 9; private next = new Map<string, number>();
  private heart = 0; private breath = 0; private inhale = true; alarms: Alarm[] = []; heli = { on: false, x: 0, z: 0, tx: 0, tz: 0, k: 0, t: 0 }; /** uzaktaki sürünün 0..1 yoğunluğu (tezgâh ölçümü) */ horde = 0; ambient = true;
  constructor(private m: Mixer, private bank: Bank) { }
  get count(): number { return this.live.length + [...this.amb.values()].filter(a => a.s).length; }
  reset(): void { this.alarms.length = 0; this.heli.on = false; this.heli.k = 0; this.rev = -1; this.next.clear(); }

  /** dt gerçek sn. moving: oyun akıyor */
  update(sim: SimView, dt: number, moving: boolean): void {
    if (sim.world !== this.w) { this.w = sim.world; this.reset(); }
    if (moving) this.body(sim, dt); this.acc += dt; this.slow += dt; if (this.slow > 0.9) { this.slow = 0; this.space(sim); this.life(sim); } if (this.acc < 0.12) return; const step = Math.min(0.5, this.acc); this.acc = 0; this.weather(sim); this.sources(sim, step);
  }

  // ---------------------------------------------------------------- mekân: çevredeki yapı/orman oranı
  private space(sim: SimView): void {
    const w = sim.world, { x, z } = this.m.lis; let b = 0, f = 0, n = 0; for (let j = -24; j <= 24; j += 4) for (let i = -24; i <= 24; i += 4) { const X = (x + i) | 0, Z = (z + j) | 0; if (!inside(w, X, Z)) continue; const k = Z * w.N + X; n++; if (w.bld[k]) b++; if (w.ground[k] === G.forest || w.block[k] === 3) f++; }
    const r = w.rooms[inside(w, x, z) ? w.room[(z | 0) * w.N + (x | 0)] : 0]; this.m.setSpace(b / n > 0.05 ? 'town' : f / n > 0.25 ? 'forest' : 'field', r && (r.x1 - r.x0) * (r.z1 - r.z0) > 55 ? 'hall' : 'room');
  }

  // ---------------------------------------------------------------- hava ve ortam yatağı
  private set(name: string, v: number, lp = 20000, pan = 0, tc = 0.7): void {
    let a = this.amb.get(name); const c = this.m.c, now = c.currentTime; if (!a) { if (v < 0.001) return; const f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = lp; g.gain.value = 0; f.connect(g); g.connect(p); p.connect(this.m.amb); a = { f, g, p, s: null, v: 0, off: 0 }; this.amb.set(name, a); }
    if (v >= 0.001 && !a.s) { const b = this.bank.get(name); if (!b) return; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(a.f); s.start(now, Math.random() * b.duration); a.s = s; } if (v < 0.001) { v = 0; if (a.s && a.v === 0 && now > a.off) { try { a.s.stop(); } catch { /* */ } a.s.disconnect(); a.s = null; } }
    if (Math.abs(v - a.v) > 0.0015 || (v === 0 && a.v)) { if (v === 0) a.off = now + tc * 7; a.v = v; a.g.gain.setTargetAtTime(v, now, tc); } a.f.frequency.setTargetAtTime(lp, now, 0.25); a.p.pan.setTargetAtTime(pan, now, 0.6);
  }
  private weather(sim: SimView): void {
    if (!this.ambient) return; const W = sim.weather, P = sim.player, inB = !!this.m.lis.bld, h = sim.time.hour, mo = sim.time.month, wind = clamp01(W.wind), rain = clamp01(W.rain), dark = h < 6 || h > 20, st = inB ? sim.world.buildings[this.m.lis.bld]?.storeys ?? 1 : 0, sleep = P.act === 'sleep' ? 0.4 : 1;
    const gust = 0.75 + 0.25 * Math.sin(sim.time.t * 0.21) * Math.sin(sim.time.t * 0.083 + 2); this.set('a_wind', (0.018 + 0.2 * wind * wind + 0.05 * wind) * gust * (inB ? 0.42 : 1) * sleep, inB ? 420 : 9000); this.set('a_whistle', inB ? 0.07 * clamp01((wind - 0.45) / 0.5) * gust : 0.02 * clamp01((wind - 0.7) / 0.3), 3000);
    const leaf = mo >= 8 && mo <= 10 ? 1 : mo >= 3 && mo <= 7 ? 0.7 : 0.25; this.set('a_leaves', inB ? 0 : leaf * 0.11 * clamp01(wind * 1.3 - 0.1) * gust * (this.m.outSpace === 'town' ? 0.6 : 1) * (1 - rain * 0.7));
    this.set('a_rain', 0.36 * Math.pow(rain, 0.8) * (inB ? 0.24 : 1) * sleep, inB ? 850 : 16000); this.set('a_roof', inB ? 0.13 * Math.pow(rain, 0.8) * (st > 1 ? 0.35 : 1) * sleep : 0, 2600); this.set('a_room', inB ? 0.05 : 0, 1200);
    const season = mo >= 5 && mo <= 8 ? 1 : mo === 4 || mo === 9 ? 0.45 : 0, ins = dark && W.temp > 6 && rain < 0.15 ? season * clamp01((W.temp - 5) / 8) : 0; this.set('a_insect', 0.05 * ins * (this.m.outSpace === 'town' ? 0.55 : 1) * (inB ? 0.25 : 1), inB ? 2600 : 16000, 0, 2);
    // uzak sürü: görünmeyen kalabalığın yönü duyulur
    let n = 0, sx = 0, sz = 0; for (const z of sim.zombies) { if (z.state === 'dead' || z.state === 'down') continue; const dx = z.x - this.m.lis.x, dz = z.z - this.m.lis.z, d = Math.hypot(dx, dz); if (d < 12 || d > 80) continue; const k = 1 - d / 95; n += k; sx += dx / d * k; sz += dz / d * k; } this.horde = clamp01((n - 2) / 26); this.set('a_horde', 0.17 * Math.pow(this.horde, 0.8) * (inB ? 0.55 : 1) * sleep, inB ? 420 : 1100, n ? 0.75 * (sx * this.m.lis.rx + sz * this.m.lis.rz) / n : 0, 2);
  }
  /** Seyrek tek atımlar: karga, baykuş, köpek, saç çatı, gıcırtı. Uzun boşluklar bilerek. */
  private life(sim: SimView): void {
    if (!this.ambient) return; const t = this.m.c.currentTime, W = sim.weather, h = sim.time.hour, mo = sim.time.month, inB = !!this.m.lis.bld, night = h < 5.5 || h > 20.5, dusk = !night && (h < 7.5 || h > 18), L = this.m.lis, calm = 1 - clamp01(this.horde);
    const go = (n: string, a: number, b: number, ok: boolean, R0: number, R1: number, vol = 1): void => { const at = this.next.get(n); if (at === undefined) { this.next.set(n, t + rnd(a * 0.3, b)); return; } if (t < at) return; this.next.set(n, t + rnd(a, b)); if (!ok) return; const an = Math.random() * 6.283, R = rnd(R0, R1); this.m.play(n, L.x + Math.cos(an) * R, L.z + Math.sin(an) * R, { vol: vol * rnd(0.6, 1.1) }); };
    go('crow', 25, 95, !night && W.rain < 0.4, 25, 90, dusk ? 1.2 : 0.8); go('bird', 9, 40, !night && W.rain < 0.1 && mo >= 2 && mo <= 9, 12, 45, mo >= 3 && mo <= 6 ? 1.2 : 0.5); go('owl', 45, 160, night && W.rain < 0.3 && W.wind < 0.7, 30, 90); go('dog', 70, 240, (night || dusk) && calm > 0.3, 110, 260); go('howl', 160, 480, night && this.m.outSpace !== 'town', 150, 320);
    go('tin', 40, 140, W.wind > 0.45, 18, 60, W.wind); go('flap', 14, 60, W.wind > 0.5 && this.m.outSpace === 'town', 10, 40, W.wind); if (inB) { go('creak', 22, 95, true, 2, 7, 0.7 + W.wind * 0.6); go('drip', 6, 26, W.wetGround > 0.4 || W.rain > 0.2, 2, 5); }
  }

  // ---------------------------------------------------------------- konumlu döngüler
  private push(key: number, name: string, x: number, z: number, vol = 1, rate = 1, open = false): void { const [v, ref, range] = LV[name]; if (this.m.place(x, z, ref, range, open) * v * vol < 0.002) return; const c = (this.cand[this.n] ??= {} as Cand); this.n++; c.key = key; c.name = name; c.vol = v * vol * spat.g; c.g = c.vol; c.pan = spat.pan; c.lp = spat.lp; c.out = spat.out; c.room = spat.room; c.rate = rate; }
  private sources(sim: SimView, dt: number): void {
    const w = sim.world, L = this.m.lis; if (this.rev !== sim.rev.props) { this.rev = sim.rev.props; this.props = w.props.filter(p => !p.removed && LOOP_KIND[p.kind]); } this.n = 0;
    for (const p of this.props) { const name = LOOP_KIND[p.kind], dx = p.x - L.x, dz = p.z - L.z; if (p.removed || dx * dx + dz * dz > (name === 'l_gen' ? 8100 : 800)) continue; if (name === 'l_fridge') { if (!sim.power || !L.bld || this.m.bldAt(p.x, p.z) !== L.bld) continue; } else if (name === 'l_water') { if (!sim.water) continue; } else if (!p.on) continue; this.push(p.id * 4, name, p.x, p.z, p.kind === 'drinkcooler' ? 1.5 : p.kind === 'stovewood' ? 0.6 : 1, p.kind === 'drinkcooler' ? 1.19 : 0.97 + (p.seed % 7) * 0.01); }
    for (let i = 0; i < sim.fires.length && i < 12; i++) { const f = sim.fires[i]; this.push(1e7 + Math.round(f.x * 4) * 4096 + Math.round(f.z * 4), 'l_fire', f.x, f.z, 0.8 + Math.min(1, f.r / 4), 0.95); } let burn = 0; for (const z of sim.zombies) if (z.burn > 0 && z.state !== 'dead' && burn++ < 3) this.push(2e7 + z.id * 4, 'l_fire', z.x, z.z, 0.8, 1.1);
    this.alarms.forEach(a => this.push(3e7 + Math.round(a.x) * 4096 + Math.round(a.z), a.kind, a.x, a.z));
    const H = this.heli; if (H.on || H.k > 0.002) { // yaklaşırken yükselir, giderken boğulur
      H.t += dt; H.k += ((H.on ? 1 : 0) - H.k) * Math.min(1, dt / (H.on ? 5 : 6)); const a = Math.min(1, dt / 2.5); H.x += (H.tx - H.x) * a; H.z += (H.tz - H.z) * a; const wob = Math.sin(H.t * 0.13) * 22; this.push(4e7, 'l_heli', H.x + wob, H.z + Math.cos(H.t * 0.11) * 22, H.k, 0.985 + 0.02 * Math.sin(H.t * 0.4), true); }
    this.assign(dt);
  }
  private assign(dt: number): void {
    const now = this.m.c.currentTime, c = this.cand; for (let i = 0; i < Math.min(MAX, this.n); i++) { let k = i; for (let j = i + 1; j < this.n; j++) if (c[j].g > c[k].g) k = j; if (k !== i) { const t = c[i]; c[i] = c[k]; c[k] = t; } } const top = Math.min(MAX, this.n);
    for (let i = this.live.length - 1; i >= 0; i--) { const l = this.live[i]; let keep = false; for (let k = 0; k < top; k++) if (c[k].key === l.key) keep = true; if (!keep) { this.drop(l, 0.35); this.live.splice(i, 1); } }
    for (let k = 0; k < top; k++) { const q = c[k]; let l = this.live.find(x => x.key === q.key); if (!l) { const b = this.bank.get(q.name); if (!b) continue; const fi = this.free.findIndex(f => f.at < now), s = fi >= 0 ? this.free.splice(fi, 1)[0].s : this.m.strip(), src = this.m.c.createBufferSource(); src.buffer = b; src.loop = true; src.connect(s.f); s.src = src; s.name = q.name; s.g.gain.cancelScheduledValues(now); s.g.gain.setValueAtTime(0, now); s.f.frequency.value = q.lp; s.p.pan.value = q.pan; src.start(now, Math.random() * b.duration); l = { key: q.key, s }; this.live.push(l); }
      const tc = Math.max(0.09, dt * 1.2); l.s.g.gain.setTargetAtTime(q.vol, now, tc); l.s.p.pan.setTargetAtTime(q.pan, now, tc); l.s.f.frequency.setTargetAtTime(q.lp, now, tc); l.s.ro.gain.setTargetAtTime(q.out, now, tc); l.s.ri.gain.setTargetAtTime(q.room, now, tc); l.s.src!.playbackRate.setTargetAtTime(q.rate, now, tc); }
  }
  private drop(l: Loop, fade: number): void { const now = this.m.c.currentTime, src = l.s.src; l.s.g.gain.cancelScheduledValues(now); l.s.g.gain.setTargetAtTime(0, now, fade / 3); if (src) { try { src.stop(now + fade * 2); } catch { /* */ } src.onended = () => src.disconnect(); } l.s.src = null; this.free.push({ s: l.s, at: now + fade * 2.1 }); }

  // ---------------------------------------------------------------- beden: sessizlikte kendi kalbini duyarsın
  private body(sim: SimView, dt: number): void {
    const P = sim.player; if (P.dead || P.act === 'sleep') return; const f = P.look.male ? 'm' : 'f', fear = clamp01((P.panic - 30) / 60), low = clamp01((40 - P.hp) / 35), h = Math.max(fear, low); this.heart -= dt; if (h > 0.02 && this.heart <= 0) { this.heart = 60 / (72 + 74 * fear + 26 * low); this.m.flat('heart', 0.05 + 0.24 * h, this.m.body); }
    const k = Math.max(clamp01((52 - P.endurance) / 48), fear * 0.55, low * 0.5); this.breath -= dt; if (this.breath <= 0) { const c = 1.75 - 1.05 * k; if (k > 0.05) this.m.flat((this.inhale ? 'inh_' : 'exh_') + f, (this.inhale ? 0.035 : 0.05) + 0.12 * k, this.m.body, { rate: 0.85 + 0.35 * k }); this.breath = c * (this.inhale ? 0.42 : 0.58) * rnd(0.94, 1.08); this.inhale = !this.inhale; }
    if (P.sick > 45) { const t = this.m.c.currentTime, at = this.next.get('cough'); if (at === undefined) this.next.set('cough', t + rnd(6, 25)); else if (t > at) { this.next.set('cough', t + rnd(14, 45)); this.m.play('cough', P.x, P.z, { open: true, rate: P.look.male ? 1 : 1.18 }); } }
  }
  stop(): void { for (const l of this.live) this.drop(l, 0.2); this.live.length = 0; for (const n of this.amb.keys()) this.set(n, 0, 2000, 0, 0.2); this.reset(); }
}
