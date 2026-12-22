// KÜL HATTI — ses ve müzik motoru. Dış ses dosyası yok; her şey WebAudio ile üretilir.
// Kullanım: const a = new AudioEngine(); (ilk tıklama) a.resume(); a.setMusic('menu'); maç: a.init(sim); olay: a.onEvent(e, ctx); kare: a.update(ctx).
import { Anim, Surface, type SimEvent, type SimView, type Unit, type VoiceLine, type WeaponId, type Biome } from '../core/types';
import type { FrameCtx } from '../render/shared/env';
import { Bank } from './bank';
import type { Space } from './dsp';
import { Loops } from './loops';
import { Mixer, listen, lis, place, spat } from './mixer';
import { Music, type MusicState } from './music';
import { voiceName } from './radio';

export type { MusicState };
export interface Volumes { master: number; sfx: number; music: number; voice: number }
type UiName = 'click' | 'hover' | 'open' | 'close' | 'error' | 'buy' | 'place' | 'select' | 'order';
const UIV: Record<UiName, number> = { click: 0.5, hover: 0.16, open: 0.5, close: 0.45, error: 0.5, buy: 0.5, place: 0.65, select: 0.34, order: 0.42 };
/** silah → [yakın ses, uzak ses, yoğunluk katkısı] */
const GUN: Partial<Record<WeaponId, [string, string, number]>> = { rifle_w: ['rifle_w', 'far_small', 1], rifle_e: ['rifle_e', 'far_small', 1], rifle_r: ['rifle_r', 'far_small', 1], lmg: ['lmg', 'far_small', 1], coax: ['coax', 'far_small', 1], smg: ['smg', 'far_small', 0.8], hmg: ['hmg', 'far_heavy', 1.6], dmr: ['dmr', 'dmr', 2], autocannon: ['autocannon', 'far_heavy', 3] };
const LAUNCH: Partial<Record<WeaponId, string>> = { rpg: 'rpg', atgm: 'atgm', mortar82: 'mortar82', cannon: 'cannon', howitzer: 'howitzer', mlrs: 'mlrs', rocketpod: 'rocketpod', grenade: 'throw', smokegren: 'throw', fpvwar: 'fpvlaunch' };
const BOOM: Record<string, [string, number]> = { frag: ['ex_frag', 0.35], he: ['ex_he', 0.6], at: ['ex_at', 0.5], ied: ['ex_ied', 0.95], fpv: ['ex_fpv', 0.5], bomb: ['ex_bomb', 1], missile: ['ex_missile', 1.6], cookoff: ['ex_cook', 0.6] };
const HIT: Record<string, string> = { ground: 'hit_ground', flesh: 'hit_flesh', armor: 'hit_armor', wall: 'hit_wall', sandbag: 'hit_sand', water: 'hit_water', wood: 'hit_wood' };
const SPACE: Record<Biome, Space> = { steppe: 'field', forest: 'forest', desert: 'desert', urban: 'urban', winter: 'field' };
/** telsiz: öncelik ve aynı cümlenin yinelenme aralığı (sn) */
const SAY: Record<VoiceLine, [number, number]> = { ack: [1.3, 1.6], move: [1.3, 1.6], attack: [1.4, 1.6], contact: [2, 9], suppressed: [1.5, 12], reload: [0.8, 14], grenade: [1.8, 7], mandown: [2.2, 8], medic: [1.9, 9], dragging: [1.2, 12], revived: [1.1, 10], noammo: [1.6, 14], rpg: [2.3, 7], drone: [2.4, 7], incoming: [2.6, 6], retreat: [1.7, 8], captured: [1.6, 6], digging: [0.9, 14], built: [1, 9], mines: [2, 9], tank: [2.2, 10] };
const ALERT: Record<string, [string, number]> = { attack: ['al_attack', 0.4], hq: ['al_hq', 0.55], point: ['al_point', 0.4], incoming: ['al_incoming', 0.5], squadlost: ['al_squadlost', 0.4], reinforce: ['al_reinforce', 0.36], lowtickets: ['al_low', 0.45], wave: ['al_wave', 0.6], ballistic: ['al_ballistic', 0.6] };
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export class AudioEngine {
  readonly bank: Bank; mixer: Mixer | null = null; music: Music | null = null; loops: Loops | null = null;
  private c: BaseAudioContext | null = null; private sim: SimView | null = null; private vol: Volumes = { master: 0.8, sfx: 0.9, music: 0.6, voice: 0.8 }; private want: MusicState = 'none'; private auto = false; private hold = 0; private since = 0; private heat = 0; private paused = false; private under = false; private dead = false; private timer = 0;
  private acc = 0; private simAcc = 0; private slow = 0; private stepAt = 0; private wires: { x: number; z: number; r: number }[] = []; private relAt = new Map<number, number>(); private voiceEnd = 0; private unitSaid = new Map<number, number>(); private lineSaid = new Map<string, number>(); private alertAt = new Map<string, number>(); private worldMul = 1; private foeSaid = 0;

  /** ctx ve bank yalnız test içindir (OfflineAudioContext, paylaşılan banka); oyunda boş bırakın, bağlam ilk resume() ile açılır. */
  constructor(ctx?: BaseAudioContext, bank?: Bank) { this.bank = bank ?? new Bank(); if (ctx) this.open(ctx); this.bank.startMenu(); }
  /** İlk kullanıcı tıklamasında (ve istenirse her tıklamada) çağrılır. */
  resume(): void {
    if (this.dead) return; // WebAudio yok ya da açılamadı: oyun sessiz sürer
    try {
      if (!this.c) { const A = typeof AudioContext !== 'undefined' ? AudioContext : (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!A) { this.dead = true; return; } this.open(new A({ latencyHint: 'interactive' })); this.timer = window.setInterval(() => this.tickMusic(), 110); document.addEventListener('visibilitychange', () => { const c = this.c as AudioContext; if (document.hidden) void c.suspend().catch(() => { }); else void c.resume().catch(() => { }); }); }
      const c = this.c as AudioContext; if (c.state !== 'running' && typeof c.resume === 'function' && !document.hidden) void c.resume().catch(() => { });
    } catch (e) { this.dead = true; this.c = null; this.mixer = null; this.music = null; this.loops = null; console.warn('[ses] kapalı:', e); }
  }
  private open(c: BaseAudioContext): void { this.c = c; this.mixer = new Mixer(c, this.bank); this.music = new Music(c, this.bank, this.mixer.music); this.loops = new Loops(this.mixer, this.bank); this.applyVol(0); if (this.sim) this.enter(this.sim); if (this.want !== 'none') this.music.set(this.want); }

  init(sim: SimView): void {
    this.sim = sim; this.heat = 0; this.acc = this.simAcc = 0; this.relAt.clear(); this.unitSaid.clear(); this.lineSaid.clear(); this.alertAt.clear(); this.voiceEnd = 0; this.paused = false; this.bank.startMatch(sim.cfg.faction); if (this.want === 'none') this.setMusic('calm'); if (this.mixer) this.enter(sim);
  }
  private enter(sim: SimView): void { const m = this.mixer!; m.stopWorld(); this.loops!.stopAll(); this.loops!.setMap(sim.map); m.setSpace(SPACE[sim.map.biome] ?? 'field'); this.under = false; this.applyVol(0.05); }

  setVolumes(v: Partial<Volumes>): void { Object.assign(this.vol, v); this.applyVol(0.03); }
  private applyVol(tc: number): void {
    const m = this.mixer; if (!m) return; const t = m.c.currentTime, f = (x: number) => { const y = clamp(Number.isFinite(x) ? x : 0); return y * Math.sqrt(y); }, set = (p: AudioParam, v: number, k = tc) => { p.cancelScheduledValues(t); if (k > 0) p.setTargetAtTime(v, t, k); else p.setValueAtTime(v, t); }; const v = this.vol;
    set(m.master.gain, f(v.master)); set(m.sfx.gain, f(v.sfx) * 1.05); set(m.voice.gain, f(v.voice) * 0.62); set(m.ui.gain, f(v.sfx) * 0.7); set(m.music.gain, f(v.music) * (this.paused ? 0.42 : 0.8)); set(m.musicF.frequency, this.paused ? 850 : 18000); this.worldMul = this.want === 'menu' ? 0.4 : 1; for (const g of [m.world.gain, m.big.gain]) set(g, this.paused ? 0 : this.worldMul, Math.max(tc, 0.05));
  }
  /** Oyun duraklatıldı/menü açıldı: dünya sesi kısılıp döngüler durur, müzik boğuk ve alçak sürer, arayüz sesleri çalışır. */
  suspend(on: boolean): void { if (on === this.paused) return; this.paused = on; this.applyVol(0.09); if (on) { this.loops?.stopAll(0.25); this.mixer?.stopWorld(0.3); } }
  stopAll(): void { this.loops?.stopAll(); this.mixer?.stopWorld(); this.music?.stop(); this.want = 'none'; this.auto = false; this.heat = 0; this.sim = null; }
  /** Sayfadan tamamen ayrılırken (isteğe bağlı) */
  dispose(): void { this.stopAll(); clearInterval(this.timer); const c = this.c as AudioContext | null; if (c && typeof c.close === 'function') void c.close().catch(() => { }); this.c = null; this.mixer = null; this.music = null; this.loops = null; this.dead = true; }

  ui(name: UiName | string): void { const m = this.mixer; if (!m) { this.bank.want('ui_' + name, 9); return; } m.flat('ui_' + name, m.ui, UIV[name as UiName] ?? 0.45, { rate: 0.98 + Math.random() * 0.04 }); }

  /** calm: maç müziği, olaylara göre calm↔tension↔combat kendiliğinden geçer. tension/combat: en az 20 sn zorlar, sonra yine otomatik. Diğerleri değiştirilene dek sürer. */
  setMusic(s: MusicState): void {
    const live = s === 'calm' || s === 'tension' || s === 'combat'; if (this.want === s && !live) return; const wasLive = this.auto; this.auto = live; this.want = s; const now = this.c?.currentTime ?? 0; if (live && s !== 'calm') { this.hold = now + 20; this.heat = Math.max(this.heat, s === 'combat' ? 5 : 1.6); } if (s === 'calm' && wasLive && this.music && this.music.state !== 'none') return; // zaten otomatik kipte
    this.since = now; this.music?.set(s); if (!this.paused) this.applyVol(0.3);
  }
  private tickMusic(): void { try { this.music?.tick(0.45); } catch { /* müzik oyunu durdurmasın */ } }
  private steer(dt: number): void {
    this.heat *= Math.exp(-dt / 7); const m = this.music; if (!m) return; const E = this.heat, now = this.c?.currentTime ?? 0, held = now - this.since; m.intensity = clamp((E - 1) / 7); if (!this.auto || now < this.hold) return; const st = m.state; let n: MusicState = st;
    if (st === 'calm') { if (E > 3.6) n = 'combat'; else if (E > 0.9) n = 'tension'; } else if (st === 'tension') { if (E > 3.6) n = 'combat'; else if (E < 0.3 && held > 14) n = 'calm'; } else if (st === 'combat' && E < 1.5 && held > 12) n = 'tension'; if (n !== st) { this.since = now; m.set(n); }
  }

  // ------------------------------------------------------------------ olaylar
  onEvent(e: SimEvent, ctx: FrameCtx): void { if (!this.mixer || this.paused || !this.loops) return; try { listen(ctx); this.event(e, ctx, this.mixer); } catch (err) { if (!this.warned) { this.warned = true; console.warn('[ses] olay', e.t, err); } } }
  private warned = false;
  private cell(ctx: FrameCtx, x: number, z: number): boolean { if (ctx.reveal) return true; const N = ctx.sim.map.size, i = x | 0, j = z | 0; return i >= 0 && j >= 0 && i < N && j < N && ctx.sim.fog(ctx.viewer)[j * N + i] === 2; }
  private event(e: SimEvent, ctx: FrameCtx, m: Mixer): void {
    const sim = ctx.sim, layer = ctx.underground ? 1 : 0; if (this.want === 'menu' && (e.t === 'alert' || e.t === 'captured' || e.t === 'power' || e.t === 'structCaptured' || e.t === 'voice' || e.t === 'gameover')) return; // menü arkasındaki gösteri maçı yalnız uzak dünya sesi verir
    switch (e.t) {
      case 'shot': {
        const g = GUN[e.weapon], muf = e.layer !== layer; if (!g) { const l = LAUNCH[e.weapon]; if (l) this.launch(l, e.weapon, e.x, e.y, e.z, muf, ctx); break; }
        const hid = !this.cell(ctx, e.x, e.z); place(e.x, e.y, e.z, 400, hid, muf); const eff = spat.eff, prox = clamp(1.15 - spat.d / 110, 0.12); this.heat += 0.034 * g[2] * prox; const far = eff > 82 + Math.random() * 38; m.play(far ? g[1] : g[0], e.x, e.y, e.z, { hidden: hid, muffled: muf, late: true, vol: far ? 0.9 : 1 });
        if (muf) break; const tHit = Math.min(0.3, Math.hypot(e.tx - e.x, e.tz - e.z) / 420); if (e.weapon === 'autocannon') m.play('hit_ac', e.tx, e.ty, e.tz, { delay: tHit }); else { const h = HIT[e.hit]; if (h && Math.random() < 0.75) m.play(h, e.tx, e.ty, e.tz, { delay: tHit, vol: e.weapon === 'hmg' || e.weapon === 'dmr' ? 1.35 : 1, rate: e.weapon === 'hmg' ? 0.86 : 1 }); if ((e.hit === 'armor' && Math.random() < 0.4) || ((e.hit === 'wall' || e.hit === 'ground') && Math.random() < 0.07)) m.play('rico', e.tx, e.ty, e.tz, { delay: tHit + 0.01 }); }
        this.flyby(e.x, e.z, e.tx, e.tz, e.weapon, m); break;
      }
      case 'launch': { const l = LAUNCH[e.weapon]; if (l) this.launch(l, e.weapon, e.x, e.y, e.z, e.layer !== layer, ctx); break; }
      case 'explosion': this.boom(e, ctx, m, e.layer !== layer); break;
      case 'smoke': if (this.cell(ctx, e.x, e.z)) m.play('hiss', e.x, e.y, e.z); break;
      case 'death': case 'downed': { const u = sim.unit(e.unit); if (u && u.kind === 'soldier') { if (this.cell(ctx, e.x, e.z)) m.play('bodyfall', e.x, e.y, e.z, { muffled: u.layer !== layer, delay: 0.25, vol: 0.5 + lis.detail * 0.6 }); } else if (u && u.kind === 'drone') m.play('propcrash', e.x, e.y, e.z, { rate: 1.5, vol: 0.6 }); this.heat += 0.12; break; }
      case 'wreck': m.play('wreck', e.x, e.y, e.z, { late: true, hidden: !this.cell(ctx, e.x, e.z) }); this.heat += 0.7; break;
      case 'collapse': m.play('collapse', e.x, e.y, e.z, { late: true }); if (place(e.x, e.y, e.z, 300) > 0.4) m.duck(0.4, 0.15); this.heat += 0.6; break;
      case 'structHit': m.play(e.big ? 'struct_hit' : 'hit_wall', e.x, e.y, e.z, { late: e.big }); break;
      case 'propDown': { const p = sim.props[e.prop]?.id === e.prop ? sim.props[e.prop] : sim.props.find(q => q.id === e.prop); if (!p) break; const t = p.type; m.play(/pine|birch|oak|tree|palm|log|pole|fence_wood|stall/.test(t) ? 'treefall' : /bush|reed|grave|hay/.test(t) ? 'hit_wood' : 'propcrash', p.x, ctx.focus.y, p.z, { rate: 0.85 + 0.3 / Math.max(0.6, p.scale), hidden: !this.cell(ctx, p.x, p.z) }); break; }
      case 'dig': { const u = sim.unit(e.unit); if (this.cell(ctx, e.x, e.z)) m.play('dig', e.x, ctx.focus.y, e.z, { muffled: (u?.layer ?? 0) !== layer }); break; }
      case 'built': { const s = sim.structure(e.structure); if (s && (e.player === ctx.viewer || this.cell(ctx, s.x, s.z))) m.play(s.type === 'wire' ? 'wire' : 'built', s.x, s.y, s.z); break; }
      case 'garrison': { const s = sim.structure(e.structure); if (s && this.cell(ctx, s.x, s.z)) m.play(s.isBuilding ? 'door' : 'hatch', s.x, s.y, s.z, { vol: 0.8 }); break; }
      case 'tunnelUse': { const s = sim.structure(e.structure), u = sim.unit(e.unit); if (s && (u?.player === ctx.viewer || this.cell(ctx, s.x, s.z))) m.play('hatch', s.x, s.y, s.z); break; }
      case 'captured': { const a = this.team(sim, ctx.viewer); if (ctx.reveal && ctx.viewer < 0) break; if (e.player >= 0 && this.team(sim, e.player) === a) m.flat('cap_good', m.ui, 0.75); else if (e.prev >= 0 && this.team(sim, e.prev) === a) m.flat('cap_bad', m.ui, 0.75); break; }
      case 'structCaptured': { const s = sim.structure(e.structure); if (s) m.play('built', s.x, s.y, s.z); if (e.player === ctx.viewer) m.flat('al_point', m.ui, 0.4); break; }
      case 'voice': this.say(e.unit, e.line, e.x, e.y, e.z, ctx, m); break;
      case 'power': this.power(e.power, e.player, e.x, e.z, ctx, m); break;
      case 'alert': { const a = ALERT[e.kind], now = m.c.currentTime; if (!a || (e.player >= 0 && e.player !== ctx.viewer) || now - (this.alertAt.get(e.kind) ?? -99) < 6) break; this.alertAt.set(e.kind, now); m.flat(a[0], m.ui, a[1] * 1.3); if (e.kind === 'ballistic') m.play('siren', lis.x + lis.rx * 90 - lis.rz * 120, 0, lis.z + lis.rz * 90 + lis.rx * 120, { delay: 0.8 }); this.heat += e.kind === 'reinforce' ? 0 : 0.6; break; }
      case 'gameover': if (ctx.viewer >= 0) this.setMusic(this.team(sim, ctx.viewer) === e.winner ? 'victory' : 'defeat'); break;
    }
  }
  private team(sim: SimView, p: number): number { return sim.players[p]?.team ?? -9; }
  private launch(name: string, w: WeaponId, x: number, y: number, z: number, muf: boolean, ctx: FrameCtx): void {
    const m = this.mixer!, hid = !this.cell(ctx, x, z), heavy = name === 'cannon' || name === 'howitzer'; place(x, y, z, 900, hid, muf); const eff = spat.eff, near = clamp(1.1 - spat.d / 130, 0.1); this.heat += (w === 'grenade' || w === 'smokegren' ? 0.1 : heavy ? 0.5 : 0.28) * near;
    if (heavy && eff > 175) m.play('far_boom', x, y, z, { hidden: hid, muffled: muf, late: true }); else { m.play(name, x, y, z, { hidden: hid, muffled: muf, late: true }); if (heavy && !muf && eff < 48) m.duck(0.3); }
    if (heavy && lis.detail > 0.2 && !hid) m.play('reload_t', x, y, z, { delay: 2.4, vol: lis.detail }); if (name === 'mortar82' && lis.detail > 0.2) m.play('reload_t', x, y, z, { delay: 1.6, vol: lis.detail * 0.4, rate: 1.6 });
  }
  private boom(e: Extract<SimEvent, { t: 'explosion' }>, ctx: FrameCtx, m: Mixer, muf: boolean): void {
    const b = BOOM[e.kind] ?? BOOM.he, small = e.size < 0.75 && e.kind === 'he', hid = !this.cell(ctx, e.x, e.z), k = clamp(0.5 + e.size * 0.12, 0.55, 1.25); place(e.x, e.y, e.z, 3000, hid, muf); const eff = spat.eff, d = spat.d; this.heat += b[1] * clamp(1.15 - d / 130, 0.12);
    if (small) { m.play('hit_ac', e.x, e.y, e.z, { late: true }); return; } const far = e.kind !== 'missile' && eff > (e.kind === 'bomb' || e.kind === 'ied' ? 190 : 118); m.play(far ? 'far_boom' : b[0], e.x, e.y, e.z, { late: true, hidden: hid, muffled: muf, vol: 0.72 + k * 0.32, rate: far ? 1 : e.kind === 'missile' ? 1 : 1.16 - k * 0.16 }); if (e.surface === Surface.Water && !muf) m.play('splash', e.x, e.y, e.z, { late: true });
    if (muf) return; const big = e.kind === 'missile' ? 1 : e.kind === 'bomb' ? 0.8 : e.kind === 'ied' ? 0.7 : e.kind === 'he' ? 0.5 * k : 0.25, close = clamp(1.25 - eff / (e.kind === 'missile' ? 220 : 75)), q = big * close; if (q > 0.12) { m.duck(Math.min(1, q), e.kind === 'missile' ? 0.2 : 0); if (q > 0.42) m.ring(clamp(q * 1.1)); }
  }
  /** Mermi kamera odağının yakınından geçiyorsa şaklama/vınlama */
  private flyby(x: number, z: number, tx: number, tz: number, w: WeaponId, m: Mixer): void {
    const dx = tx - x, dz = tz - z, L2 = dx * dx + dz * dz; if (L2 < 100 || lis.h > 115) return; const u = clamp(((lis.x - x) * dx + (lis.z - z) * dz) / L2, 0, 1), px = x + dx * u, pz = z + dz * u, d = Math.hypot(px - lis.x, pz - lis.z), R = 6 + lis.h * 0.09; if (u < 0.15 || d > R || Math.random() > 0.45) return;
    const t = Math.hypot(px - x, pz - z) / 480; m.play(w === 'smg' || Math.random() < 0.4 ? 'whiz' : 'snap', px, lis.y + 2, pz, { delay: t, vol: (1.1 - d / R * 0.6) * (0.5 + lis.detail * 0.6), rate: w === 'hmg' || w === 'dmr' ? 0.8 : 1 });
  }
  private power(p: string, player: number, x: number, z: number, ctx: FrameCtx, m: Mixer): void {
    const own = player === ctx.viewer; if (own) m.flat('power', m.ui, 0.6); const hq = ctx.sim.structure(ctx.sim.players[player]?.hq ?? -1), dx = (hq?.x ?? ctx.sim.map.size / 2) - x, dz = (hq?.z ?? 0) - z, l = Math.hypot(dx, dz) || 1, bx = x + dx / l * 210, bz = z + dz / l * 210; // harita dışı bataryanın yönü
    if (p === 'artillery') for (let i = 0; i < 4; i++) m.play('far_boom', bx, 0, bz, { delay: 0.5 + i * 0.55 + Math.random() * 0.2, vol: 0.9 }); else if (p === 'mortars' || p === 'smoke') for (let i = 0; i < 4; i++) m.play('mortar82', x + dx / l * 90, 0, z + dz / l * 90, { delay: 0.4 + i * 0.42, vol: 0.6, hidden: true }); else if (p === 'ambush') m.play('hatch', x, ctx.focus.y, z); else if (p === 'fpvswarm') for (let i = 0; i < 3; i++) m.play('fpvlaunch', x + dx / l * 60, 0, z + dz / l * 60, { delay: 0.3 + i * 0.35 }); else if (p === 'detonate' && own) m.flat('ui_click', m.ui, 0.8);
  }
  private say(id: number, line: VoiceLine, x: number, y: number, z: number, ctx: FrameCtx, m: Mixer): void {
    const u = ctx.sim.unit(id); if (!u || !SAY[line]) return; const now = m.c.currentTime, name = voiceName(u.faction, line);
    if (u.player !== ctx.viewer) { if (lis.detail < 0.25 || now - this.foeSaid < 5 || SAY[line][0] < 1.5 || !this.cell(ctx, x, z)) return; if (m.play(name, x, y, z, { vol: lis.detail, hidden: true })) this.foeSaid = now; return; } // düşman telsizi: yalnız yakındayken, kısık
    const [pr, gap] = SAY[line], reply = line === 'ack' || line === 'move' || line === 'attack', key = reply ? 'reply' : line; if (now < this.voiceEnd + (pr >= 2 ? 0.25 : reply ? 0.35 : 1.6)) return; if (now - (this.lineSaid.get(key) ?? -99) < gap || (!reply && now - (this.unitSaid.get(id) ?? -99) < 8)) return;
    const seed = Math.floor(u.seed * 997), off = clamp(((x - lis.x) * lis.rx + (z - lis.z) * lis.rz) / (lis.r * 2), -0.35, 0.35), len = m.flat(name, m.voice, 0.8 + (pr >= 2 ? 0.15 : 0), { pan: off, rate: 0.95 + (seed % 11) * 0.01 }); if (len) { this.voiceEnd = now + len; this.lineSaid.set(key, now); this.unitSaid.set(id, now); }
  }

  // ------------------------------------------------------------------ kare
  update(ctx: FrameCtx): void {
    const m = this.mixer; if (!m || !this.loops) return; try {
      listen(ctx); this.acc += ctx.dt; this.simAcc += ctx.simDt; this.slow += ctx.dt; if (this.timer === 0) this.tickMusic(); if (this.acc < 0.055) return; const dt = this.acc, sdt = this.simAcc; this.acc = this.simAcc = 0; this.steer(dt); if (this.paused || !this.sim) return;
      if (ctx.underground !== this.under) { this.under = ctx.underground; m.setSpace(this.under ? 'tunnel' : SPACE[ctx.sim.map.biome] ?? 'field'); m.rev.gain.setTargetAtTime(this.under ? 1.25 : 1, m.c.currentTime, 0.1); }
      this.loops.scan(ctx, dt, sdt); this.loops.ambience(ctx, clamp(this.heat / 6)); if (sdt > 0) this.foley(ctx, m, dt); if (this.slow > 1) { this.slow = 0; this.wires.length = 0; for (const s of ctx.sim.structures) if (s.type === 'wire' && s.alive && s.built >= 1) this.wires.push({ x: s.x, z: s.z, r: Math.max(s.w, s.d) / 2 + 0.3 }); }
    } catch (err) { if (!this.warned) { this.warned = true; console.warn('[ses] kare', err); } }
  }
  /** Yakınlaşınca duyulan ayrıntılar: adım, su, tel, şarjör, kazma, çekiç, sargı */
  private foley(ctx: FrameCtx, m: Mixer, dt: number): void {
    const det = lis.detail; if (det <= 0.02) return; const now = m.c.currentTime, layer = ctx.underground ? 1 : 0; let n = 0, mover: Unit | null = null;
    for (const u of ctx.sim.units) {
      if (u.kind !== 'soldier' || !u.alive || u.layer !== layer) continue; const dx = u.x - lis.x, dz = u.z - lis.z; if (dx * dx + dz * dz > 1600) continue; const own = u.player === ctx.viewer || ctx.reveal; if (!own && !ctx.sim.visible(ctx.viewer, u)) continue;
      if (u.speed > 0.6 && !u.downed) { n++; if (Math.random() < 1 / n) mover = u; }
      if (u.anim === Anim.Reload) { if (now - (this.relAt.get(u.id) ?? -99) > 3.5) { this.relAt.set(u.id, now); m.play(u.weapon === 'lmg' || u.weapon === 'hmg' ? 'reload_l' : 'reload_s', u.x, u.y, u.z, { vol: det, rate: 0.94 + u.seed * 0.12 }); } }
      else if (u.anim === Anim.Build) { if (Math.random() < dt * 1.7) m.play('build', u.x, u.y, u.z, { vol: 0.4 + det * 0.6 }); } else if (u.anim === Anim.Dig) { if (Math.random() < dt * 1.1) m.play('dig', u.x, u.y, u.z, { vol: 0.4 + det * 0.6 }); } else if (u.anim === Anim.Heal) { if (Math.random() < dt * 0.5) m.play('heal', u.x, u.y, u.z, { vol: det }); } else if (u.anim === Anim.Pickup) { if (Math.random() < dt * 1.4) m.play('pickup', u.x, u.y, u.z, { vol: det }); }
    }
    if (!mover || now < this.stepAt) return; const s = ctx.sim.terrain.surfaceAt(mover.x, mover.z), hard = s === Surface.Road || s === Surface.Concrete || s === Surface.Floor || s === Surface.Rubble; m.play(s === Surface.Water && layer === 0 ? 'step_water' : hard || layer === 1 ? 'step_hard' : 'step_soft', mover.x, mover.y, mover.z, { vol: det * (mover.speed > 2.4 ? 1.15 : 0.75) }); this.stepAt = now + (mover.speed > 2.4 ? 0.3 : 0.48) / Math.sqrt(n) + Math.random() * 0.05;
    for (const w of this.wires) if (Math.abs(w.x - mover.x) < w.r && Math.abs(w.z - mover.z) < w.r) { m.play('wire', mover.x, mover.y, mover.z, { vol: det }); break; }
  }
  /** Hata ayıklama: o an çalan kaynak sayısı (tavan 48) */
  voices(): number { return (this.mixer?.active() ?? 0) + (this.loops?.count ?? 0) + (this.music?.voices ?? 0) + (this.c && this.c.currentTime < this.voiceEnd ? 1 : 0); }
}
