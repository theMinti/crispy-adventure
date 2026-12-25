// SESSİZ İLÇE — ses motoru. Sim olaylarını sese çevirir; bütün sesler çalışma anında sentezlenir, dosya yok.
// Kullanım: a = new Audio(); ilk tıkta a.resume(); her karede a.update({...}); her SimEvent için a.onEvent(e); menüde a.menuMusic(true).
// camYaw: hedeften kameraya bakan yatay açı (harness/env.uCut ile aynı): cam = odak + (cos yaw, sin yaw)·R.
import { E, type Settings, type SimEvent, type SimView } from '../core/types';
import { hash } from '../core/rng'; import { edgeKind } from '../core/grid'; import { ITEMS } from '../data/items'; import { PROPS } from '../data/props'; import { gunStat, PLATFORMS } from '../data/weapons';
import { Bank } from './bank'; import { CAL, FAM, gunName } from './guns'; import { Mixer } from './mixer'; import { Music, type Mood } from './music'; import { Scene } from './scene'; import { THROATS } from './voices';

export interface AudioCtx { sim: SimView; dt: number; lx: number; lz: number; camYaw: number; paused: boolean; settings: Settings }
type Ev<T extends SimEvent['t']> = Extract<SimEvent, { t: T }>;
const CHASE: Record<string, number> = { chase: 1, attack: 1.4, bash: 0.7, investigate: 0.25 }, AUTO = new Set(['ar', 'ak', 'hk', 'pistol', 'r22']), clamp01 = (x: number): number => x < 0 ? 0 : x > 1 ? 1 : x;
const MALE = [0, 1, 3, 5], FEMALE = [2, 4];

export class Audio {
  bank: Bank | null = null; m: Mixer | null = null; music: Music | null = null; scene: Scene | null = null; private c: BaseAudioContext | null = null; private failed = 0; private menu = false; private sim: SimView | null = null; private set: Settings | null = null; private started = false; private paused = false; private lastUpd = -9; private watch = 0; private dead = false; private sleeping = false; private timer: ReturnType<typeof setInterval> | null = null; private menuT = 0; private gone = false;
  /** ctx yalnız tezgâh/ölçüm içindir (OfflineAudioContext) */
  constructor(ctx?: BaseAudioContext, bank?: Bank) { if (bank) this.bank = bank; if (ctx) this.safe(() => this.boot(ctx)); }
  private safe(f: () => void): void { if (this.gone) return; try { f(); } catch (e) { if (this.failed++ < 5) console.warn('[ses]', e); } }
  private boot(c: BaseAudioContext): void { this.c = c; this.bank ??= new Bank(); this.m = new Mixer(c, this.bank); this.music = new Music(c, this.bank, this.m.music); this.scene = new Scene(this.m, this.bank); if (this.set) this.volumes(this.set); if (this.menu) this.menuMusic(true); }
  /** İlk kullanıcı tıklamasında çağır; tekrar çağırmak zararsız. */
  resume(): void {
    this.safe(() => {
      if (!this.c) { const A = typeof AudioContext !== 'undefined' ? AudioContext : (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!A) return; this.boot(new A({ latencyHint: 'interactive' })); document.addEventListener('visibilitychange', this.vis); this.bank!.startMenu(); }
      if (this.c instanceof AudioContext && this.c.state !== 'running' && !document.hidden) this.c.resume().catch(() => { /* tarayıcı izin vermedi; sonraki tıkta */ });
    });
  }
  private vis = (): void => { const c = this.c; if (!(c instanceof AudioContext)) return; (document.hidden ? c.suspend() : c.resume()).catch(() => { }); };
  private volumes(s: Settings): void { const m = this.m; if (!m) return; const t = m.c.currentTime, v = (g: GainNode, x: number): void => { const y = Number.isFinite(x) ? Math.max(0, Math.min(1.5, x)) : 1; if (Math.abs(g.gain.value - y * y) > 1e-3) g.gain.setTargetAtTime(y * y, t, 0.05); }; v(m.master, s.master); v(m.sfx, s.sfx); v(m.music, s.music); this.ambV = Math.max(0, Math.min(1.5, s.ambience || 0)) ** 2; }
  private ambV = 1; private gate = -1;
  setVolumes(s: Settings): void { this.set = s; this.safe(() => this.volumes(s)); }

  update(x: AudioCtx): void {
    this.safe(() => {
      const m = this.m; this.set = x.settings; if (!m || !this.c) return; const sim = x.sim, P = sim.player, dt = Math.min(0.25, Math.max(0, x.dt)); this.lastUpd = performance.now(); if (sim !== this.sim || (this.dead && !P.dead)) { this.sim = sim; if (this.dead) { this.dead = false; m.smother(0, 0.3); } }
      if (!this.started) { this.started = true; this.bank!.startGame(); } this.volumes(x.settings); this.paused = x.paused; m.listen(sim.world, x.lx, x.lz, x.camYaw); const now = m.c.currentTime, gate = this.menu ? 0 : x.paused ? 0 : sim.time.speed > 3 ? 0.35 : 1, key = gate + this.ambV * 10; if (key !== this.gate) { this.gate = key; m.world.gain.setTargetAtTime(gate, now, 0.09); m.body.gain.setTargetAtTime(gate, now, 0.09); m.amb.gain.setTargetAtTime(this.ambV * (gate ? 1 : 0), now, 0.2); }
      if (this.menu) { this.music!.update(dt); return; }
      this.scene!.update(sim, dt, !x.paused); const sl = P.act === 'sleep'; if (sl !== this.sleeping && !this.dead) { this.sleeping = sl; m.smother(sl ? 0.55 : 0, 1.2); } this.watch -= dt; if (this.watch <= 0) { this.watch = 1.2; this.preload(sim); }
      let T = 0; for (const z of sim.zombies) { const w = CHASE[z.state]; if (!w || z.act === 'dead') continue; const d = Math.hypot(z.x - x.lx, z.z - x.lz); if (d < 34) T += w * (1 - d / 38) * (z.kind === 'brute' || z.kind === 'sprinter' || z.kind === 'screamer' ? 1.7 : 1); } T = clamp01(1 - Math.exp(-T / 3.2)); if (P.dead || sl) T = 0;
      const h = sim.time.hour, mood: Mood = P.dead ? 'off' : m.lis.bld ? 'safe' : h < 5.5 || h > 20 ? 'night' : 'explore'; if (!this.dead) this.music!.set(mood, x.paused ? T * 0.3 : T); this.music!.update(dt);
    });
  }
  /** Eldeki ve çantadaki silahların sesini önceden pişir */
  private preload(sim: SimView): void { const P = sim.player, b = this.bank!; const w = (g: NonNullable<typeof P.right>['gun'], p: number): void => { if (!g || PLATFORMS[g.plat]?.kind === 'melee') return; const s = gunStat(g); b.want(gunName(s.cal, s.len, !!s.sup), p); const f = FAM[g.plat] ?? 'ar'; for (const a of ['act', 'rack', 'magin', 'magout']) b.want(`${a}_${f}`, p - 0.5); }; w(P.right?.gun, 8); for (const i of P.inv) if (i.gun) w(i.gun, P.hotbar.includes(i.uid) ? 5 : 2); }

  menuMusic(on: boolean): void {
    this.menu = on; this.safe(() => {
      if (!this.music || !this.m) return; this.music.set(on ? 'menu' : 'off', 0); if (on) { this.m.world.gain.setTargetAtTime(0, this.m.c.currentTime, 0.3); this.m.amb.gain.setTargetAtTime(0, this.m.c.currentTime, 0.3); this.m.smother(0, 0.2); this.dead = false; this.scene!.stop(); this.m.lis.w = null; } this.gate = -1;
      if (on && !this.timer && this.c instanceof AudioContext) { this.menuT = performance.now(); this.timer = setInterval(() => { const n = performance.now(); if (n - this.lastUpd > 400) this.safe(() => { if (this.set) this.volumes(this.set); this.music?.update((n - this.menuT) / 1000); }); this.menuT = n; }, 200); } if (!on && this.timer) { clearInterval(this.timer); this.timer = null; }
    });
  }
  dispose(): void { this.gone = true; if (this.timer) clearInterval(this.timer); this.timer = null; document.removeEventListener('visibilitychange', this.vis); if (this.c instanceof AudioContext) this.c.close().catch(() => { }); }

  // ---------------------------------------------------------------- olaylar
  onEvent(e: SimEvent): void { if (this.m) this.safe(() => this.event(e)); }
  private event(e: SimEvent): void {
    const m = this.m!; if (e.t === 'ui') { const n = 'ui_' + (e.k === 'levelup' ? 'level' : e.k); m.flat(n); if (e.k === 'levelup') m.duckMusic(0.4, 2); return; } if (e.t === 'msg') { m.flat('ui_dymo', e.tone === 'info' ? 0.05 : 0.09); return; }
    if (this.menu || !m.lis.w || !this.sim) return; const P = this.sim.player, f = P.look.male ? 'm' : 'f', own = (n: string, vol = 1, o: { delay?: number; rate?: number } = {}): void => { m.play(n, m.lis.x, m.lis.z, { open: true, vol, ...o }); };
    switch (e.t) {
      case 'shot': this.shot(e); break;
      case 'dry': m.play('dry', e.x, e.z); break; case 'jam': case 'unjam': m.play(e.t, e.x, e.z); break; case 'rack': case 'magout': case 'magin': m.play(`${e.t}_${FAM[e.plat] ?? 'ar'}`, e.x, e.z, { open: true }); break;
      case 'swing': { const t = this.weapon(e.w); m.play(t.big ? 'sw_heavy' : t.type === 'blade' ? 'sw_blade' : 'sw_light', e.x, e.z, { open: true }); if (t.big && P.endurance < 60 && Math.random() < 0.5) own('effort_' + f); break; }
      case 'melee': { const t = this.weapon(e.w); if (e.mat === 'flesh') { m.play(t.type === 'axe' ? 'hit_axe' : t.type === 'blunt' ? 'hit_blunt' : 'hit_blade', e.x, e.z, { open: true, vol: t.big ? 1.1 : 0.9 }); if (e.crit || (e.kill && t.type === 'blunt')) m.play('bone', e.x, e.z, { open: true, delay: 0.008 }); } else m.play('hit_' + e.mat, e.x, e.z, { open: true, vol: t.big ? 1.1 : 0.8 }); if (t.steel && Math.random() < 0.7) m.play('ring_steel', e.x, e.z, { open: true, rate: t.big ? 0.75 : 1.2, vol: e.mat === 'flesh' ? 0.5 : 1.3 }); break; }
      case 'zhit': m.play('zhit', e.x, e.z, { vol: 0.75 + Math.min(0.5, e.dmg / 120) }); if (e.part === 1 && e.kill) m.play('bone', e.x, e.z, { delay: 0.012, vol: 0.8 }); if (e.kill) m.play('bodyfall', e.x, e.z, { delay: 0.42 + Math.random() * 0.15 }); break;
      case 'zsound': this.zombie(e); break;
      case 'hurt': if (e.kind === 'bite') own('z_bite'); if (e.kind === 'glass') own('hit_glass', 0.5); if (e.kind === 'fracture') own('bone'); own('hurt_' + f, 0.6 + clamp01(e.dmg / 25) * 0.6); m.duckMusic(0.5, 0.8); break;
      case 'step': { const n = `st_${e.surf}`; if (e.who) { m.play(e.run ? n + '_r' : n, e.x, e.z, { vol: e.run ? 0.6 : 0.62, rate: 0.9 }); if (!e.run && Math.random() < 0.4) m.play('drag', e.x, e.z, { delay: 0.12 }); } else { m.play(n + (e.crouch ? '_c' : e.run ? '_r' : ''), e.x, e.z, { open: true }); const over = P.cap > 0 ? P.load / P.cap : 0; if (over > 0.7 && !e.crouch && Math.random() < over * 0.45) m.play('rustle', e.x, e.z, { open: true, delay: 0.05, vol: e.run ? 1.6 : 1 }); } break; }
      case 'door': { const k = edgeKind(m.lis.w, e.key); if (k === E.garage) { m.play('bash_metal', e.x, e.z, { vol: 0.5 }); m.play('drag', e.x, e.z, { vol: 4, rate: 0.7 }); } else if (k === E.gate) { m.play('hit_metal', e.x, e.z, { vol: 0.35, rate: 0.8 }); if (e.open) m.play('door_open', e.x, e.z, { rate: 1.35 }); } else if (k === E.window) m.play('door_close', e.x, e.z, { rate: 1.5, vol: 0.55 }); else m.play(e.open ? 'door_open' : 'door_close', e.x, e.z, { rate: 0.92 + hash(e.key) * 0.16, vol: P.crouch ? 0.45 : 1 }); break; }
      case 'locked': m.play('locked', e.x, e.z); break; case 'glass': m.play('glass', e.x, e.z); break; case 'break': m.play('break_' + e.mat, e.x, e.z); break; case 'bash': m.play('bash_' + e.mat, e.x, e.z, { vol: 0.8 + Math.random() * 0.35 }); break;
      case 'build': m.play(e.k === 'done' ? 'build_done' : e.k, e.x, e.z, { open: true }); break; case 'chop': m.play('chop', e.x, e.z); if (e.fell) m.play('treefall', e.x, e.z, { delay: 0.15 }); break;
      case 'throw': m.play('sw_light', e.x0, e.z0, { open: true }); own('effort_' + f, 0.7); if (!/molot/i.test(e.k)) m.play('thud', e.x1, e.z1, { delay: e.dur }); break;
      case 'boom': { const d = Math.hypot(e.x - m.lis.x, e.z - m.lis.z), pipe = e.k === 'pipe', near = clamp01(1.15 - d / 26), late = d > 30 ? d / 340 : 0; m.play('boom_' + e.k, e.x, e.z, { delay: late }); if (pipe) { m.play('tail_' + m.outSpace, e.x, e.z, { delay: late + 0.05, vol: 1.6 }); if (near > 0.1) m.deafen(near, near > 0.45); } m.duckMusic(0.2, 2.5); break; }
      case 'alarm': { const A = this.scene!.alarms, i = A.findIndex(a => Math.hypot(a.x - e.x, a.z - e.z) < 4); if (e.on) { if (i < 0) A.push({ x: e.x, z: e.z, kind: m.lis.w.props.some(p => PROPS[p.kind]?.m === 'vehicle' && Math.abs(p.x - e.x) < 3.5 && Math.abs(p.z - e.z) < 3.5) ? 'l_carhorn' : 'l_bell' }); if (A.length > 6) A.shift(); } else if (i >= 0) A.splice(i, 1); else A.length = 0; break; }
      case 'thunder': { const near = e.dist < 900, late = Math.min(7, e.dist / 340); m.play(near ? 'thunder_near' : 'thunder_far', m.lis.x + (e.x - m.lis.x) * 0.02, m.lis.z + (e.z - m.lis.z) * 0.02, { open: true, delay: late, vol: near ? 1 - e.dist / 1800 : Math.max(0.25, 1.1 - e.dist / 5200), lp: m.lis.bld ? 1100 : 20000 }); break; }
      case 'heli': { const H = this.scene!.heli; if (e.on && !H.on && H.k < 0.05) { H.x = e.x; H.z = e.z; } H.on = e.on; H.tx = e.x; H.tz = e.z; break; }
      case 'power': m.play(e.on ? 'power_on' : 'power_off', m.lis.x, m.lis.z, { open: true, vol: m.lis.bld ? 1 : 0.6 }); if (!e.on) m.duckMusic(0.1, 6); break; // uğultu susar: karanlık önce kulakla fark edilir
      case 'consume': own(e.k); break;
      case 'death': if (this.dead) break; this.dead = true; own('dying_' + f); own('bodyfall', 1.2, { delay: 0.7 }); m.smother(0.85, 2.2); this.music!.death(); break;
    }
  }
  /** Yakın dövüş silahının ses sınıfı */
  private weapon(id: string): { type: string; big: boolean; steel: boolean } { const plat = id.startsWith('gun_') ? id.slice(4) : id, M = ITEMS[id]?.melee ?? PLATFORMS[plat]?.melee; return { type: M?.type ?? 'blunt', big: !!M?.two || (M?.swing ?? 0) >= 0.7, steel: /pipe|crowbar|wrench|shovel|sledge|machete|tire|bar/.test(id) }; }
  private zombie(e: Ev<'zsound'>): void {
    const m = this.m!, z = this.sim!.zombies.find(q => q.id === e.id), h = hash(z?.seed ?? e.id, 11), male = z ? z.look.male : h < 0.6, pool = male ? MALE : FEMALE, i = pool[Math.floor(hash(z?.seed ?? e.id, 5) * pool.length)] % THROATS.length, k = z?.kind; const rate = (0.88 + h * 0.24) * (k === 'brute' ? 0.76 : k === 'sprinter' ? 1.08 : k === 'crawler' ? 0.94 : 1), vol = k === 'brute' ? 1.3 : k === 'crawler' ? 0.75 : 1;
    if (e.k === 'scream') { m.play('z_scream', e.x, e.z, { rate: 0.93 + h * 0.14 }); m.duckMusic(0.3, 2); return; } if (e.k === 'bash') { if (Math.random() < 0.5) m.play(`z_attack_${i}`, e.x, e.z, { rate: rate * 0.94, vol: vol * 0.45 }); return; }
    if (e.k === 'die') m.play(`z_die_${i}`, e.x, e.z, { rate, vol }); else m.play(`z_${e.k}_${i}`, e.x, e.z, { rate, vol: vol * (e.k === 'groan' ? 0.7 + Math.random() * 0.5 : 1) });
  }
  private shot(e: Ev<'shot'>): void {
    const m = this.m!, b = this.bank!, c = CAL[e.cal] ?? CAL['9mm'], d = Math.hypot(e.x - m.lis.x, e.z - m.lis.z), late = d > 25 ? d / 340 : 0, fam = FAM[e.plat] ?? 'ar', src = m.bldAt(e.x, e.z), mine = d < 2; let n = gunName(e.cal, e.barrel, e.sup), vol = 1; if (!b.ready(n)) { b.want(n, 9.5); const alt = e.sup ? 'g_9mm_m_q' : c.sz >= 1.5 ? 'g_12ga_m' : c.br > 4400 && c.sz > 0.8 ? 'g_556_m' : 'g_9mm_m'; n = alt; }
    if (!e.sup) vol = e.barrel && n.includes('_s') ? 1.1 : 1; m.play(n, e.x, e.z, { delay: late, vol, open: mine }); m.play(`act_${fam}`, e.x, e.z, { delay: late, vol: AUTO.has(fam) ? (e.sup ? 1.15 : 0.8) : 0.5, open: mine });
    const tv = e.sup ? 0.06 + (c.sonic ? 0.07 : 0) : c.vol * (0.7 + c.sz * 0.3); if (src) { const w = m.lis.w!, r = w.rooms[w.room[(e.z | 0) * w.N + (e.x | 0)]]; m.play(r && (r.x1 - r.x0) * (r.z1 - r.z0) > 55 ? 'tail_hall' : 'tail_room', e.x, e.z, { delay: late, vol: tv, open: mine }); if (!e.sup) m.play('tail_' + m.outSpace, e.x, e.z, { delay: late + 0.02, vol: tv * 0.3, lp: 900, open: mine }); } else m.play('tail_' + m.outSpace, e.x, e.z, { delay: late + 0.012, vol: tv, open: mine });
    if (AUTO.has(fam) && d < 14) { const w = m.lis.w!, k = (e.z | 0) * w.N + (e.x | 0), hard = !!w.floor[k] || [2, 3, 7, 9].includes(w.ground[k]); if (hard || Math.random() < 0.3) m.play(c.sz < 1 && e.cal !== '556' && e.cal !== '545' && e.cal !== '300blk' ? 'case_p' : 'case_r', e.x + Math.sin(e.yaw) * -1.2, e.z + Math.cos(e.yaw) * 1.2, { delay: 0.36 + Math.random() * 0.14, vol: hard ? 1 : 0.35, open: true }); }
    let k = 0; for (const q of e.hits) { if (q.mat === 'none' || q.mat === 'flesh' || k++ > 3) continue; const t = late + Math.min(0.4, Math.hypot(q.x - e.x, q.z - e.z) / 700) + 0.015; m.play('hit_' + q.mat, q.x, q.z, { delay: t, vol: e.hits.length > 3 ? 0.5 : 0.8 }); if (q.mat === 'metal' && Math.random() < 0.35) m.play('rico', q.x, q.z, { delay: t + 0.01 }); }
    if (!e.sup && d < 8) { const ind = src && src === m.lis.bld, near = 1 - d / 10; m.deafen(near * (ind ? 0.45 + c.sz * 0.3 : 0.1 + c.sz * 0.1), !!ind && c.sz > 0.5); m.duckMusic(0.3, 2.2); } else if (!e.sup && d < 80) m.duckMusic(0.55, 1.4);
  }
}
