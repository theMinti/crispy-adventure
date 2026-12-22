// KÜL HATTI — dünya içi taktik işaretler. Oyunun durumunu (GameApi) okur, pafta üstüne çizilmiş gibi zemine işler.
import * as THREE from 'three';
import type { GameApi, OrderPing } from '../../game/controller';
import type { CapturePoint, MapData, PowerId, SimEvent, SimView, Squad, Structure, Unit, VehicleType, WeaponId } from '../../core/types';
import { Stance } from '../../core/types';
import { FACTION, HUB_RADIUS, JAM_RADIUS, POWER, VEHICLE, WEAPON } from '../../core/defs';
import { FOOTPRINT, TUNNEL_Y } from '../../core/layout';
import type { FrameCtx, RenderModule } from '../shared/env';
import { POWER_DELAY } from '../../sim/powers';
import { resolveLook } from '../post/presets';
import { Ink, type Col } from './draw';
import { Ghost } from './ghost';
import { Ic } from './icons';
import { Rib, Sh } from './shaders';

const TAU = Math.PI * 2;
/** sRGB renk → doğrusal; AgX'in soldurmasına karşı hafif doygunlaştırılır, bloom eşiğinin altında tutulur. */
function col(hex: string, sat = 1.25, max = 0.86): Col {
  const c = new THREE.Color(hex), l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; const f = (v: number) => Math.max(0, l + (v - l) * sat); const r = f(c.r), g = f(c.g), b = f(c.b), k = Math.min(1, max / Math.max(r, g, b)); return [r * k, g * k, b * k];
}
const FCOL = { west: col(FACTION.west.color), east: col(FACTION.east.color), rebel: col(FACTION.rebel.color) };
const PAPER = col('#e6dcc4', 1), CHALK = col('#c9c2b0', 1), HOSTILE = col('#ff4a30', 1.4, 0.95), OK = col('#a6ecab', 1.15, 0.86), WARN = col('#f29a2e'), STEEL = col('#a9b3b5', 1);

/** İlk etkiden sonra işaretin yerde kalma süresi (sn). İnişe kalan süre sim/powers POWER_DELAY'den gelir. */
const HOLD: Record<PowerId, number> = { recon: 2.2, smoke: 1.5, artillery: 6.5, airstrike: 1, ballistic: 0.8, mortars: 5.8, fpvswarm: 4, ambush: 1.2, detonate: 0.5 };
const MG_ARC = 0.62, NEST_ARC = 0.9; // yarım açı, rad

export class OverlayRenderer implements RenderModule {
  private ink = new Ink(); private ghost = new Ghost(this.ink.uT, this.ink.uGain); private t = 0;
  private pRef: (OrderPing | null)[] = new Array(24).fill(null); private pAt = new Float64Array(24); private pAge = new Float32Array(24); private pSeen = new Uint8Array(24);
  private sId = new Int8Array(16).fill(-1); private sX = new Float32Array(16); private sZ = new Float32Array(16); private sYaw = new Float32Array(16); private sT0 = new Float32Array(16); private sP = new Int8Array(16);
  private pts = new Float32Array(1024); private mx = new Float32Array(24); private mz = new Float32Array(24); private mUsed = new Uint8Array(24); private occ = new Uint8Array(160);
  private headY = new Float32Array(4096); private kinds = Object.keys(HOLD) as PowerId[];
  private ctx!: FrameCtx; private sim!: SimView; private me = 0; private ug = false; private hoverSquad = -1; private subject: Unit | null = null; private selCount = 0; private subjectRank = 0; private subjectSquad = -2; private garr = -1;

  constructor(private game: GameApi) { }

  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    // işaretler dünya ışığından bağımsız: haritanın pozlamasını geri alıp gece de gündüz de aynı parlaklıkta tut
    this.ink.uGain.value = Math.min(1.1, 1.35 / Math.max(0.6, resolveLook(map).exposure)); this.sId.fill(-1); this.sim = sim; this.ink.init(sim.terrain); scene.add(this.ghost.group, this.ink.group);
  }
  dispose(): void { this.ink.dispose(); this.ghost.dispose(); }

  onEvent(e: SimEvent, ctx: FrameCtx): void {
    const H = this.ink.height;
    if (e.t === 'terrain') H.mark(e.x0, e.z0, e.x1, e.z1);
    else if (e.t === 'crater') H.mark(e.x - e.r * 1.5 - 1, e.z - e.r * 1.5 - 1, e.x + e.r * 1.5 + 1, e.z + e.r * 1.5 + 1);
    else if (e.t === 'power') {
      const P = ctx.sim.players, mine = P[e.player]?.team === P[ctx.viewer]?.team; if (!mine && e.power !== 'ballistic') return;
      let k = this.sId.indexOf(-1); if (k < 0) k = 0; this.sId[k] = this.kinds.indexOf(e.power); this.sX[k] = e.x; this.sZ[k] = e.z; this.sYaw[k] = e.yaw; this.sT0[k] = ctx.sim.time; this.sP[k] = e.player;
    }
  }

  update(ctx: FrameCtx): void {
    const g = this.game, I = this.ink; this.ctx = ctx; const sim = this.sim = ctx.sim; this.t = (this.t + ctx.dt) % 3600; I.uT.value = this.t; this.me = g.me >= 0 ? g.me : ctx.viewer; this.ug = ctx.underground;
    I.height.update(sim.terrain, ctx.dt); I.begin(ctx.camera, ctx.focus, ctx.viewRadius, this.ug); this.ghost.hide();
    if (g.state !== 'menu' && g.state !== 'loading' && g.droneView < 0) {
      if (!this.ug) { this.points(); if (sim.mode.id === 'frontlines') this.front(); }
      this.units(); this.structures(); this.squads(); this.subjectRange(); this.pings(); this.tool(); if (!this.ug) this.strikes();
    }
    I.end();
  }

  // ---------------------------------------------------------------- yardımcılar
  private pcol(p: number): Col { const P = this.sim.players[p]; return P ? FCOL[P.faction] ?? PAPER : PAPER; }
  private friend(p: number): boolean { const P = this.sim.players; return p === this.me || (p >= 0 && P[p]?.team === P[this.me]?.team); }
  private ux(u: Unit): number { return u.px + (u.x - u.px) * this.ctx.alpha; }
  private uz(u: Unit): number { return u.pz + (u.z - u.pz) * this.ctx.alpha; }
  private uy(u: Unit): number { return u.py + (u.y - u.py) * this.ctx.alpha; }
  private uyaw(a: number, b: number): number { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return a + d * this.ctx.alpha; }
  private floor(x: number, z: number): number { const T = this.sim.terrain; return this.ug ? T.baseHeightAt(x, z) + TUNNEL_Y : T.heightAt(x, z); }

  // ---------------------------------------------------------------- birimler
  private units(): void {
    const { ctx, sim, game, ink: I } = this, sel = game.selection, hov = game.hover, bars = game.settings.friendlyBars; let hs = -1;
    if (hov && hov.unit >= 0) { const h = sim.unit(hov.unit); if (h && h.alive) hs = h.squad; } this.hoverSquad = hs;
    this.subject = null; this.selCount = 0; this.subjectRank = -1; this.subjectSquad = -2; this.garr = -1;
    for (let i = 0; i < sim.units.length; i++) {
      const u = sim.units[i]; if (!u.alive) continue; const s = sel.has(u.id); if (s) this.consider(u);
      if ((u.layer === 1) !== this.ug) continue; const x = this.ux(u), z = this.uz(u); if (!I.near(x, z, 6)) continue;
      const fr = this.friend(u.player); if (!fr && !ctx.reveal && !sim.visible(ctx.viewer, u)) continue;
      const h = !!hov && hov.unit === u.id, inHouse = u.garrison >= 0, hostile = !fr, c = hostile && h ? HOSTILE : FCOL[u.faction] ?? PAPER, sq = !s && !h && hs >= 0 && u.squad === hs && fr;
      if (s || h || sq) {
        const mode = s ? 0 : hostile ? 2 : 1, al = sq ? 0.45 : s ? 0.95 : 0.9;
        if (u.kind === 'vehicle') { const V = VEHICLE[u.type as VehicleType], hx = (V?.len ?? 5) / 2 + 0.5, hz = (V?.wid ?? 2.5) / 2 + 0.5; I.patch(Sh.Vehicle, x, z, this.uyaw(u.pyaw, u.yaw), hx + 1.4, hz + 0.6, c, al, hx, hz, mode, 1); }
        else if (u.kind === 'drone') { const r = Math.max(0.8, 9 * I.mpp); I.patch(Sh.Unit, x, z, this.uyaw(u.pyaw, u.yaw), r * 2, r * 2, c, al * 0.7, r, 1); }
        else if (!inHouse && !u.downed) { const r = Math.max(0.56, 7 * I.mpp) + (h && s ? 0.08 : 0), e = r + 9 * I.mpp; I.patch(Sh.Unit, x, z, this.uyaw(u.pyaw, u.yaw), e, e, c, al, r, mode); }
      }
      if (u.downed) { if (fr) { const r = Math.max(0.95, 10 * I.mpp); I.patch(Sh.Bleed, x, z, I.glyphYaw, r * 1.7, r * 1.7, HOSTILE, 0.9, r, 1 - u.bleed); I.icon(x, this.uy(u) + 0.5, z, 24, Ic.Wounded, 17, 2, true, 1); } else if (h) I.patch(Sh.Unit, x, z, 0, 1.6, 1.6, HOSTILE, 0.8, 0.8, 2); continue; }
      // --- panolar
      const hurt = u.hp < u.maxHp * 0.995, recent = ctx.time - u.lastHit < 2.5; let show = s || h; if (!show) show = fr ? bars === 'always' || (bars === 'damaged' && hurt) : recent && hurt;
      const icon = fr ? this.statusIcon(u, s || h) : -1; if (!show && icon < 0) continue;
      const k = u.id & 4095, want = u.kind === 'vehicle' ? 3.0 : u.kind === 'drone' ? 0.6 : u.stance === Stance.Prone ? 1.15 : u.stance === Stance.Crouch ? 1.65 : 2.05; let hy = this.headY[k]; hy = this.headY[k] = hy === 0 ? want : hy + (want - hy) * Math.min(1, ctx.dt * 7);
      // uzak kamerada (asker < ~13 px) piyade panosu sadeleşir: dar çubuk, ayrıntı yalnız üzerine gelinende
      const y = this.uy(u) + hy, tone = this.tone, a = s || h ? 1 : fr ? 0.82 : 0.75, far = I.mpp > 0.07 && u.kind === 'soldier' && !h, bc = hostile && this.sim.players[this.me]?.faction === u.faction ? HOSTILE : FCOL[u.faction] ?? PAPER;
      if (show) I.bar(x, y, z, 6, u.hp / u.maxHp, far ? -1 : s && u.kind === 'soldier' && u.maxAmmo > 0 ? Math.min(1, u.ammo / u.maxAmmo) : u.kind === 'drone' && fr ? u.battery : -1, !far && (s || h) ? u.suppression : 0, !far && (fr || h) ? u.veterancy : 0, far && tone < 2 ? -1 : icon, tone, u.kind === 'vehicle' ? 40 : far ? 15 : 24, bc, a);
      else I.icon(x, y, z, 12, icon, 15, tone, false, 0.9);
    }
  }
  private tone = 0;
  /** Durum simgesi; kritik olmayanlar yalnız seçili/üzerine gelinen birimde. */
  private statusIcon(u: Unit, focus: boolean): number {
    this.tone = 0; if (u.kind !== 'soldier') return -1;
    if (u.status === 'healing') { this.tone = 3; return Ic.Heal; } if (u.status === 'dragging' || u.dragging >= 0) { this.tone = 1; return Ic.Drag; }
    if (u.ammo <= 0 && u.mag <= 0) { this.tone = 2; return Ic.NoAmmo; } if (u.status === 'suppressed' || u.suppression > 0.72) { this.tone = 1; return Ic.Suppressed; }
    if (u.status === 'digging') return Ic.Dig; if (u.status === 'building') return Ic.Build; if (u.status === 'piloting') return Ic.Drone; if (u.status === 'retreating') { this.tone = 1; return Ic.Retreat; }
    if (!focus) return -1; if (u.status === 'looting') return Ic.Loot; if (u.status === 'shelling') return Ic.Shell; if (u.status === 'assaulting') return Ic.Assault; return -1;
  }
  /** Menzil halkası çizilecek tek birim/manga öznesini seç. */
  private consider(u: Unit): void {
    this.selCount++; if (u.garrison >= 0) this.garr = u.garrison; if (this.subjectSquad === -2) this.subjectSquad = u.squad; else if (u.squad !== this.subjectSquad || u.squad < 0) this.subjectSquad = -3;
    if (u.downed || u.kind === 'drone') return; const r = u.kind === 'vehicle' ? 9 : u.type === 'mortar' ? 8 : u.type === 'droneop' ? 7 : u.type === 'mg' ? 4 : u.type === 'marksman' ? 6 : 3;
    // piyade mangasında tüfek menzili, uzman timlerde uzman silahı gösterilir
    const q = u.squad >= 0 ? this.squadType(u.squad) : ''; const rank = q === 'rifle' || q === 'engineer' ? (u.type === 'rifle' || u.type === 'engineer' ? 5 : 1) : q === 'at' ? (u.type === 'at' ? 6 : 1) : r; if (rank > this.subjectRank) { this.subjectRank = rank; this.subject = u; }
  }
  private squadType(id: number): string { const S = this.sim.squads; for (let i = 0; i < S.length; i++) if (S[i].id === id) return S[i].type; return ''; }

  // ---------------------------------------------------------------- menziller
  private subjectRange(): void {
    const u = this.subject; if (!u || this.subjectSquad === -3 || this.game.tool.kind !== 'none' || (u.layer === 1) !== this.ug || !this.friend(u.player)) return;
    const x = this.ux(u), z = this.uz(u), c = FCOL[u.faction] ?? PAPER, one = this.selCount === 1 ? 1 : 0.72; let w: WeaponId | null = u.weapon;
    if (u.kind === 'vehicle') w = VEHICLE[u.type as VehicleType]?.main ?? null; else if (u.type === 'mortar') w = 'mortar82'; else if (u.type === 'droneop' && u.rockets > 0) w = 'fpvwar';
    if (!w) { if (u.type === 'truck') this.ink.dashRing(x, z, 14, PAPER, 0.5, 1.4, 2, 0.5); return; } const W = WEAPON[w]; if (!W || W.range > 500) return;
    if (u.garrison >= 0) { const s = this.sim.structure(u.garrison); if (s?.type === 'mgnest') { this.fireArc(x, z, s.yaw, NEST_ARC, WEAPON.hmg.range, c, 0.8 * one); return; } }
    if (w === 'ugvbomb') { this.ink.dashRing(x, z, W.splash ?? 9, WARN, 0.8, 1.6, 1.6); this.ink.area(x, z, W.splash ?? 9, WARN, 0.6); return; }
    this.rangeRing(x, z, W.range, W.min ?? 0, c, 0.8 * one);
    if (u.type === 'mg') this.fireArc(x, z, this.uyaw(u.paimYaw, u.aimYaw), MG_ARC, W.range - 0.4, c, 0.8 * one);
    else if (u.kind === 'vehicle' && VEHICLE[u.type as VehicleType]?.turret) { const a = this.uyaw(u.paimYaw, u.aimYaw), r0 = 5; this.ink.line(x + Math.cos(a) * r0, z + Math.sin(a) * r0, x + Math.cos(a) * W.range, z + Math.sin(a) * W.range, c, 0.3 * one, Rib.Dash, 1.4, 2.4, 0.35); }
    if (u.type === 'at' && u.rockets > 0) { const R = WEAPON[u.faction === 'rebel' ? 'rpg' : 'atgm']; this.ink.dashRing(x, z, R.range, c, 0.5 * one, 1.5, 3, 0.55); }
  }
  private rangeRing(x: number, z: number, r: number, min: number, c: Col, al: number): void {
    this.ink.protractor(x, z, r, 0, TAU, c, al, Math.min(2.6, 0.9 + r * 0.02), 1, r > 90 ? 2.5 : 5);
    if (min > 8) this.ink.arc(x, z, min - 1.7, 0, TAU, HOSTILE, Math.min(1, al * 1.5), Rib.Hatch, -3.4, 1.3);
    else if (min > 0) this.ink.dashRing(x, z, min, HOSTILE, al * 0.7, 1.3, 0.9, 0.5);
  }
  /** Ateş yayı: iki yan çizgi + dış yay + içe sönen dolgu. */
  private fireArc(x: number, z: number, yaw: number, half: number, r: number, c: Col, al: number): void {
    const I = this.ink; for (let i = -1; i <= 1; i += 2) { const a = yaw + half * i; I.line(x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6, x + Math.cos(a) * r, z + Math.sin(a) * r, c, al * 0.8, Rib.Solid, 1.5); }
    I.arc(x, z, r - r * 0.14, yaw - half, half * 2, c, al * 0.75, Rib.Fade, -r * 0.28); I.arc(x, z, r, yaw - half, half * 2, c, al, Rib.Solid, 2.2);
    for (let k = 1; k < 4; k++) { const q = r * k / 4; I.arc(x, z, q, yaw - half, half * 2, c, al * 0.6, Rib.Dash, 1.4, 1.5, 0.45); I.arc(x, z, q - 1.1, yaw - half, half * 2, c, al * 0.3, Rib.Fade, -2.2); }
  }

  // ---------------------------------------------------------------- yapılar
  private structures(): void {
    const { ctx, sim, game, ink: I } = this, hov = game.hover, T = game.tool, det = T.kind === 'power' && T.power === 'detonate' ? T : null;
    for (let i = 0; i < sim.structures.length; i++) {
      const s = sim.structures[i]; if (!s.alive || !I.near(s.x, s.z, Math.max(s.w, s.d))) continue; if (this.ug && s.type !== 'tunnel') continue;
      const own = s.player === this.me, fr = this.friend(s.player), h = !!hov && hov.structure === s.id && hov.unit < 0, sel = game.selectedStructure === s.id, foe = s.player >= 0 && !fr;
      if (!fr && !ctx.reveal && !sim.structureVisible(ctx.viewer, s)) continue;
      if (s.type === 'mine' || s.type === 'ied') {
        if (!own && !(foe && s.revealed)) continue; const c = foe ? HOSTILE : FCOL[s.faction!] ?? PAPER, r = Math.max(0.62, 8 * I.mpp), hot = !!det && own && s.type === 'ied' && Math.hypot(s.x - det.x, s.z - det.z) < POWER.detonate.radius, p = hot ? 1 + 0.18 * Math.sin(this.t * 9) : 1;
        I.patch(Sh.Mine, s.x, s.z, I.glyphYaw, r * 1.7 * p, r * 1.7 * p, hot ? WARN : c, s.built < 1 ? 0.45 : sel || h || hot || foe ? 1 : 0.8, r * p, s.type === 'ied' ? 1 : 0);
        if (sel || h || hot) { const R = WEAPON[s.type === 'ied' ? 'iedwar' : 'minewar'].splash ?? 3; I.dashRing(s.x, s.z, R, hot ? WARN : c, 0.75, 1.5, 1.1); }
        continue;
      }
      const c = foe ? HOSTILE : s.player < 0 ? PAPER : FCOL[s.faction!] ?? PAPER, y = this.ug ? this.floor(s.x, s.z) : s.y, top = y + (FOOTPRINT[s.type]?.h ?? 2) + 0.6, hx = s.w / 2 + 0.55, hz = s.d / 2 + 0.55;
      if (sel || h) { I.patch(Sh.Vehicle, s.x, s.z, s.yaw, hx + 1.4, hz + 0.6, c, 0.95, hx, hz, sel ? 0 : foe ? 2 : 1, s.isBuilding ? 0 : 1); this.reach(s, c); }
      if (s.built < 1 && fr) { I.patch(Sh.Grid, s.x, s.z, s.yaw, hx + 0.8, hz + 0.8, c, 0.7, s.w / 2, s.d / 2, 1, 0.8); I.bar(s.x, top, s.z, 8, s.built, -1, 0, 0, Ic.Build, 0, 40, PAPER, 0.95); }
      else if (sel || h || (ctx.time - s.lastHit < 3 && s.hp < s.maxHp && fr)) I.bar(s.x, top, s.z, 8, s.hp / s.maxHp, s.type === 'ammo' && fr ? Math.min(1, s.charge / 1200) : -1, 0, 0, -1, 0, 54, c, 0.95);
      if (s.capture > 0.001 && s.capturingPlayer >= 0) { const r = Math.hypot(s.w, s.d) / 2 + 1.2, k = this.pcol(s.capturingPlayer); I.ring(s.x, s.z, r, CHALK, 0.4, 1.2); I.arc(s.x, s.z, r, I.camYaw, s.capture * TAU, k, 0.95, Rib.Solid, 4); I.dashRing(s.x, s.z, r + 0.7, k, 0.45 + 0.3 * Math.sin(this.t * 5), 1.4, 1.4, 0.4, 1.5); }
      if ((sel || h || s.id === this.garr) && !this.ug && (fr || s.player < 0 || s.garrison.length)) this.slots(s, foe ? HOSTILE : s.player < 0 ? PAPER : c);
    }
  }
  /** Etki alanları: karıştırıcı, dron ağı, makineli yayı. */
  private reach(s: Structure, c: Col): void {
    if (s.type === 'jammer') this.jam(s.x, s.z, c); else if (s.type === 'dronehub') this.hub(s.x, s.z, c); else if (s.type === 'mgnest') this.fireArc(s.x, s.z, s.yaw, NEST_ARC, WEAPON.hmg.range, c, 0.7);
    else if (s.type === 'hq') this.ink.dashRing(s.x, s.z, 14, c, 0.4, 1.4, 2);
  }
  private jam(x: number, z: number, c: Col): void { const I = this.ink, k = this.t * 0.22 % 1; I.arc(x, z, JAM_RADIUS - 2, 0, TAU, c, 0.55, Rib.Fade, -4); I.dashRing(x, z, JAM_RADIUS, c, 0.9, 2, 2.2, 0.62); for (let i = 0; i < 3; i++) { const q = (k + i / 3) % 1; I.ring(x, z, 2 + q * (JAM_RADIUS - 3), c, 0.5 * (1 - q) * Math.min(1, q * 6), 1.3); } }
  private hub(x: number, z: number, c: Col): void { this.ink.protractor(x, z, HUB_RADIUS, 0, TAU, c, 0.7, 2.6, 1, 2.5); this.ink.dashRing(x, z, HUB_RADIUS - 4, c, 0.35, 1.3, 3, 0.3, 3); }
  private slots(s: Structure, c: Col): void {
    const F = FOOTPRINT[s.type]; if (!F || !F.slots.length) return; const n = Math.min(F.slots.length, this.occ.length), O = this.occ; O.fill(0);
    for (let i = 0; i < s.garrison.length; i++) { const u = this.sim.unit(s.garrison[i]); if (u && u.slot >= 0 && u.slot < n && (this.friend(u.player) || this.ctx.reveal || this.sim.visible(this.ctx.viewer, u))) O[u.slot] = this.friend(u.player) ? 1 : 2; }
    const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), cam = this.ink.camYaw;
    for (let i = 0; i < n; i++) { const q = F.slots[i], face = q.kind === 'window' || q.kind === 'door' ? -Math.cos(q.yaw + s.yaw - cam) : 1, full = O[i] > 0; const k = face > 0.05 ? 1 : 0.28; this.ink.dot(s.x + q.x * cs - q.z * sn, s.y + q.y + (q.kind === 'pit' ? 0.6 : 1.4), s.z + q.x * sn + q.z * cs, full ? 3.4 : 2.6, full, q.kind === 'roof', O[i] === 2 ? HOSTILE : c, k * (full ? 1 : 0.72)); }
  }

  // ---------------------------------------------------------------- mangalar: bağ + hedef çizgisi
  private squads(): void {
    const S = this.sim.squads, sel = this.game.selection, I = this.ink; if (!sel.size) return;
    for (let q = 0; q < S.length; q++) {
      const sq = S[q]; if (sq.player !== this.me) continue; let n = 0, any = false, cx = 0, cz = 0;
      for (let i = 0; i < sq.members.length && n < 24; i++) { const id = sq.members[i]; if (!sel.has(id)) continue; any = true; const u = this.sim.unit(id); if (!u || !u.alive || (u.layer === 1) !== this.ug) continue; const x = this.ux(u), z = this.uz(u); cx += x; cz += z; if (u.garrison < 0) { this.mx[n] = x; this.mz[n] = z; this.mUsed[n] = 0; n++; } else { this.mx[n] = x; this.mz[n] = z; this.mUsed[n] = 2; n++; } }
      if (!any || !n) continue; cx /= n; cz /= n; const c = FCOL[this.sim.players[sq.player]?.faction] ?? PAPER; this.web(n, c); if (this.game.tool.kind === 'none') this.orderLine(sq, cx, cz, c);
    }
  }
  /** Üyeler arasında en kısa bağ ağacı (Prim); takımyıldız gibi, çok silik. */
  private web(n: number, c: Col): void {
    const { mx, mz, mUsed: M } = this; let a = 0; while (a < n && M[a]) a++; if (a >= n) return; M[a] = 1;
    for (;;) { let bi = -1, bj = -1, bd = 26 * 26; for (let i = 0; i < n; i++) if (M[i] === 1) for (let j = 0; j < n; j++) if (!M[j]) { const d = (mx[i] - mx[j]) ** 2 + (mz[i] - mz[j]) ** 2; if (d < bd) { bd = d; bi = i; bj = j; } }
      if (bj < 0) return; M[bj] = 1; const L = Math.sqrt(bd), g = Math.max(0.75, 9 * this.ink.mpp); if (L > g * 2.2) { const ux = (mx[bj] - mx[bi]) / L * g, uz = (mz[bj] - mz[bi]) / L * g; this.ink.line(mx[bi] + ux, mz[bi] + uz, mx[bj] - ux, mz[bj] - uz, c, 0.34, Rib.Solid, 1.1); } }
  }
  private orderLine(sq: Squad, x: number, z: number, c: Col): void {
    const o = sq.order; if (o === 'idle' || o === 'hold') return; const dx = sq.ox - x, dz = sq.oz - z, L = Math.hypot(dx, dz); if (!(L > 3)) return; const atk = o === 'attack' || o === 'attackMove', k = atk ? HOSTILE : o === 'retreat' ? STEEL : o === 'build' ? PAPER : c, al = 0.75 * Math.min(1, (L - 3) / 5), g = Math.min(2, L * 0.2), I = this.ink;
    I.line(x + dx / L * g, z + dz / L * g, sq.ox - dx / L * g * 0.8, sq.oz - dz / L * g * 0.8, k, al, Rib.Dash, 1.8, 1.9, 0.5, 2.6);
    const sh = o === 'attack' ? 0 : 2; I.mark(sq.ox, sq.oz, atk ? 6 : 5, sh, k, al + 0.15); if (!atk) I.mark(sq.ox, sq.oz, 1.8, 1, k, al + 0.15);
  }

  // ---------------------------------------------------------------- emir işaretleri
  private pings(): void {
    const P = this.game.pings, I = this.ink; this.pSeen.fill(0);
    for (let i = 0; i < P.length; i++) { // yaş burada tutulur; böylece 'at' hangi saatle yazılmış olursa olsun çalışır
      const p = P[i]; let k = -1; for (let j = 0; j < 24; j++) if (this.pRef[j] === p && this.pAt[j] === p.at) { k = j; break; }
      if (k < 0) { for (let j = 0; j < 24; j++) if (!this.pRef[j] || this.pRef[j] === p) { k = j; break; } if (k < 0) continue; this.pRef[k] = p; this.pAt[k] = p.at; this.pAge[k] = 0; } else this.pAge[k] += this.ctx.dt; this.pSeen[k] = 1;
      const T = p.kind === 'move' ? 0.9 : p.kind === 'attack' ? 1.1 : 1.7, a = this.pAge[k] / T; if (a >= 1) continue; const al = Math.min(1, (1 - a) * 2.2), c = this.pcol(this.me);
      if (p.kind === 'attack') I.glyph(Sh.Attack, p.x, p.z, 1.5, 19, HOSTILE, al, a); else if (p.kind === 'garrison') I.glyph(Sh.Garrison, p.x, p.z, 1.5, 21, c, al, a); else if (p.kind === 'build') I.glyph(Sh.Build, p.x, p.z, 1.4, 19, PAPER, al, a);
      else if (p.kind === 'tunnel') I.glyph(Sh.Tunnel, p.x, p.z, 1.5, 21, c, al, a); else if (p.kind === 'rally') I.glyph(Sh.Rally, p.x, p.z, 1.5, 20, c, al, a); else if (p.kind === 'fpv') I.glyph(Sh.Fpv, p.x, p.z, 1.6, 22, WARN, al, a); else I.glyph(Sh.Move, p.x, p.z, 1.5, 20, c, al, a);
    }
    for (let j = 0; j < 24; j++) if (!this.pSeen[j]) this.pRef[j] = null;
  }

  // ---------------------------------------------------------------- araçlar
  private tool(): void {
    const T = this.game.tool, I = this.ink, hv = this.game.hover, me = this.sim.players[this.me], c = this.pcol(this.me);
    switch (T.kind) {
      case 'fort': {
        if (this.ug) return; const k = T.valid ? OK : HOSTILE, F = FOOTPRINT[T.type] ?? FOOTPRINT.sandbag, hx = F.w / 2, hz = F.d / 2, m = 2.2;
        this.ghost.show(T.type, me?.faction ?? 'west', T.x, this.sim.terrain.baseHeightAt(T.x, T.z), T.z, T.yaw, k);
        I.patch(Sh.Grid, T.x, T.z, T.yaw, hx + m, hz + m, k, 0.9, hx, hz, T.valid ? 1 : 0, m); const L = hx + 3.4; if (T.type === 'sandbag' || T.type === 'wire' || T.type === 'mgnest' || T.type === 'bunker' || T.type === 'tunnel') I.patch(Sh.Arrow, T.x, T.z, T.yaw, L + 0.4, 1, k, 0.95, L, hx + 0.8, 0.9);
        if (T.type === 'jammer') this.jam(T.x, T.z, k); else if (T.type === 'dronehub') this.hub(T.x, T.z, k); else if (T.type === 'mgnest') this.fireArc(T.x, T.z, T.yaw, NEST_ARC, WEAPON.hmg.range, k, 0.75); else if (T.type === 'ied' || T.type === 'mine') I.dashRing(T.x, T.z, WEAPON[T.type === 'ied' ? 'iedwar' : 'minewar'].splash ?? 3, k, 0.7, 1.5, 1.2);
        break;
      }
      case 'trench': case 'digtunnel': {
        if (T.kind === 'trench' && this.ug) return; const k = T.valid ? OK : HOSTILE, tun = T.kind === 'digtunnel', n = this.resample(T.path, tun ? 2.4 : 1.6);
        if (n < 2) { if (n === 1) I.mark(this.pts[0], this.pts[1], 7, 3, k, 1); else if (hv) { I.mark(hv.x, hv.z, 7, 3, k, 1); I.ring(hv.x, hv.z, 1.1, k, 0.8, 1.5); } return; }
        const L = I.poly(this.pts, n, k, 0.95, tun ? Rib.Tunnel : Rib.Trench, -2.2, 1, T.valid ? 0 : 1), ex = this.pts[n * 2 - 2], ez = this.pts[n * 2 - 1];
        I.ring(this.pts[0], this.pts[1], 1.35, k, 0.8, 1.6); I.ring(ex, ez, 1.35, k, 0.95, 2); I.number(ex, this.floor(ex, ez) + 0.4, ez, 26, L, 19, T.valid ? PAPER : HOSTILE, 1, true); break;
      }
      case 'power': { if (this.ug) return; this.power(T.power, T.x, T.z, T.yaw, T.aiming, me?.faction === 'east', T.power === 'ballistic' ? HOSTILE : T.power === 'recon' || T.power === 'smoke' || T.power === 'ambush' ? c : WARN, 1); break; }
      case 'attackMove': if (hv) { I.glyph(Sh.Attack, hv.x, hv.z, 1.3, 18, HOSTILE, 1, 0.6 + 0.12 * Math.sin(this.t * 5)); I.dashRing(hv.x, hv.z, Math.max(2.1, 27 * I.mpp), HOSTILE, 0.7, 1.5, 28 * I.mpp, 0.55, 1); } break;
      case 'grenade': case 'smokegren': {
        const W = WEAPON[T.kind], u = this.nearestSelected(hv, T.kind === 'grenade' ? 1 : 0), k = T.kind === 'grenade' ? WARN : PAPER; let ok = true;
        if (u) { const x = this.ux(u), z = this.uz(u); I.protractor(x, z, W.range, 0, TAU, c, 0.75, 1.2, 1, 10); if (W.min) I.dashRing(x, z, W.min, HOSTILE, 0.5, 1.3, 0.9, 0.5); if (hv) { const d = Math.hypot(hv.x - x, hv.z - z); ok = d <= W.range && d >= (W.min ?? 0); const q = Math.min(1, W.range / Math.max(d, 1e-3)); I.line(x, z, x + (hv.x - x) * q, z + (hv.z - z) * q, ok ? k : HOSTILE, 0.75, Rib.Dash, 1.6, 1.3, 0.5, 3); } }
        if (hv) { const r = W.splash ?? 5; I.area(hv.x, hv.z, r, ok ? k : HOSTILE, 0.95, 1); I.ring(hv.x, hv.z, r, ok ? k : HOSTILE, 0.95, 1.9); I.mark(hv.x, hv.z, 6, ok ? 3 : 0, ok ? k : HOSTILE, 1); } break;
      }
      case 'fpv': { const u = this.nearestSelected(hv, 2); if (u) I.protractor(this.ux(u), this.uz(u), WEAPON.fpvwar.range, 0, TAU, c, 0.7, 2.4, 1, 2.5); if (hv) { const r = hv.unit >= 0; const tu = r ? this.sim.unit(hv.unit) : undefined, R = tu && tu.kind === 'vehicle' ? (VEHICLE[tu.type as VehicleType]?.len ?? 5) * 0.62 : 1.7; I.glyph(Sh.Fpv, hv.x, hv.z, R, 24, r ? HOSTILE : WARN, 1); if (u) I.line(this.ux(u), this.uz(u), hv.x, hv.z, r ? HOSTILE : WARN, 0.6, Rib.Dash, 1.5, 2.6, 0.35, 9); } break; }
      case 'rally': if (hv) I.glyph(Sh.Rally, hv.x, hv.z, 1.6, 22, c, 1); break;
    }
  }
  /** need: 1 el bombası, 2 fpv, 0 herhangi asker */
  private nearestSelected(h: { x: number; z: number } | null, need: number): Unit | null {
    let b: Unit | null = null, bd = 1e9; for (let i = 0; i < this.sim.units.length; i++) { const u = this.sim.units[i]; if (!u.alive || u.kind !== 'soldier' || u.downed || !this.game.selection.has(u.id) || (need === 1 && u.grenades <= 0) || (need === 2 && (u.type !== 'droneop' || u.rockets <= 0))) continue; const d = h ? (u.x - h.x) ** 2 + (u.z - h.z) ** 2 : 0; if (d < bd) { bd = d; b = u; } } return b;
  }
  /** Fare yolunu eşit aralığa indir (köşeler yumuşar, tahsis yok). */
  private resample(P: readonly { x: number; z: number }[], step: number): number {
    if (!P.length) return 0; const o = this.pts, max = o.length / 2 - 1; let n = 1, px = P[0].x, pz = P[0].z, acc = 0; o[0] = px; o[1] = pz;
    for (let i = 1; i < P.length && n < max; i++) { let dx = P[i].x - px, dz = P[i].z - pz, L = Math.hypot(dx, dz); while (acc + L >= step && n < max) { const t = (step - acc) / L; px += dx * t; pz += dz * t; o[n * 2] = px; o[n * 2 + 1] = pz; n++; dx = P[i].x - px; dz = P[i].z - pz; L = Math.hypot(dx, dz); acc = 0; if (L < 1e-6) break; } acc += L; px = P[i].x; pz = P[i].z; }
    if (Math.hypot(px - o[n * 2 - 2], pz - o[n * 2 - 1]) > step * 0.35 || n === 1 && P.length > 1) { o[n * 2] = px; o[n * 2 + 1] = pz; n++; }
    for (let i = 1, ax = o[0], az = o[1]; i < n - 1; i++) { const x = o[i * 2], z = o[i * 2 + 1]; o[i * 2] = (ax + x * 2 + o[i * 2 + 2]) / 4; o[i * 2 + 1] = (az + z * 2 + o[i * 2 + 3]) / 4; ax = x; az = z; } return n;
  }

  // ---------------------------------------------------------------- destek güçleri
  private power(id: PowerId, x: number, z: number, yaw: number, aiming: boolean, east: boolean, c: Col, al: number): void {
    const I = this.ink, R = POWER[id].radius;
    if (id === 'airstrike' || id === 'smoke') { // koridor; işaret aralıkları sim/powers.ts'teki bomba ve sis dizilişiyle aynı
      const air = id === 'airstrike', n = air ? (east ? 5 : 4) : 6, gap = air ? (east ? 7 : 5.5) : 6.4, w = air ? 9 : 6.2, half = (n - 1) / 2 * gap + w, k = al * (aiming ? 1 : 0.75), cs = Math.cos(yaw), sn = Math.sin(yaw);
      I.patch(Sh.Corridor, x, z, yaw, half + 1, w + 1, c, k, half, w, air ? 9 : 2.5); if (air) I.patch(Sh.Arrow, x, z, yaw, half + 8, 2, c, k, half + 7, half + 1.5, 1.9);
      for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * gap; if (air) I.mark(x + cs * s, z + sn * s, 7, 0, c, al); else I.ring(x + cs * s, z + sn * s, 4.6, c, al * 0.5, 1.4); } I.mark(x, z, 4, 1, c, al); return;
    }
    if (id === 'ballistic') { I.area(x, z, R, c, al, 1.8, 2); I.ring(x, z, R, c, al, 2.6); I.ring(x, z, R * 0.66, c, al * 0.8, 1.7); I.ring(x, z, R * 0.33, c, al * 0.8, 1.7); I.arc(x, z, R + 2.2, 0, TAU, c, al * 0.7, Rib.Ticks, -2, (R + 2.2) * TAU / 72, 0, 6); I.mark(x, z, 12, 3, c, al); return; }
    I.area(x, z, R, c, al * 0.9, 1.7, id === 'recon' ? 1 : 0); I.dashRing(x, z, R, c, al, 2, 2.1, 0.66, id === 'recon' ? 2 : 0); I.mark(x, z, 5, 3, c, al);
    if (id === 'artillery' || id === 'mortars') { const n = id === 'mortars' ? 10 : east ? 14 : 6, s = id === 'artillery' && !east ? 5 / R : 0.96; for (let i = 0; i < n; i++) { const r = R * s * Math.sqrt((i + 0.6) / n), a = i * 2.39996 + 0.7; I.mark(x + Math.cos(a) * r, z + Math.sin(a) * r, 4.5, 0, c, al * 0.9); } if (s < 0.6) I.ring(x, z, R * s, c, al * 0.6, 1.4); }
    else if (id === 'recon') { const a = this.t * 1.1; I.line(x, z, x + Math.cos(a) * R, z + Math.sin(a) * R, c, al * 0.7, Rib.Solid, 1.6); I.arc(x, z, R * 0.5, a - 0.9, 0.9, c, al * 0.4, Rib.Fade, -R); }
    else if (id === 'fpvswarm') for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + this.t * 0.35, r = R * (0.62 + 0.1 * Math.sin(this.t * 2 + i)); I.glyph(Sh.Fpv, x + Math.cos(a) * r, z + Math.sin(a) * r, 0.8, 10, c, al * 0.85); }
    else if (id === 'ambush') I.glyph(Sh.Tunnel, x, z, 2, 24, c, al);
  }
  /** İnecek yer: geri sayımlı uyarı çemberi. */
  private strikes(): void {
    const I = this.ink; for (let k = 0; k < 16; k++) {
      if (this.sId[k] < 0) continue; const id = this.kinds[this.sId[k]], eta = POWER_DELAY[id], hold = HOLD[id], a = this.ctx.time - this.sT0[k]; if (a > eta + hold || a < -1) { this.sId[k] = -1; continue; }
      const x = this.sX[k], z = this.sZ[k], fr = this.friend(this.sP[k]), c = id === 'ballistic' || !fr ? HOSTILE : id === 'recon' || id === 'smoke' || id === 'ambush' ? this.pcol(this.sP[k]) : WARN, line = id === 'airstrike' || id === 'smoke', R = line ? 9 : POWER[id].radius, left = eta > 0 ? Math.max(0, 1 - a / eta) : 0, blink = 0.75 + 0.25 * Math.sin(this.t * (left < 0.35 ? 16 : 6));
      if (left <= 0) { const f = 1 - (a - eta) / hold; if (line) this.power(id, x, z, this.sYaw[k], true, this.sim.players[this.sP[k]]?.faction === 'east', c, 0.45 * f); else I.dashRing(x, z, R, c, 0.6 * f, 1.8, 2.2, 0.5); continue; }
      this.power(id, x, z, this.sYaw[k], true, this.sim.players[this.sP[k]]?.faction === 'east', c, 0.55 * blink);
      const r = R + 1; I.patch(Sh.Clock, x, z, I.glyphYaw, r, r, c, 0.8, r, left); I.arc(x, z, r + 0.8, I.camYaw, left * TAU, c, 0.95, Rib.Solid, 4); I.ring(x, z, r * (1 + left * 0.9), c, 0.55 * (1 - left), 1.6);
      I.number(x, this.sim.terrain.heightAt(x, z) + 1, z, 16, Math.ceil(eta - a), id === 'ballistic' ? 40 : 26, c, 1);
    }
  }

  // ---------------------------------------------------------------- bölgeler
  private points(): void {
    const P = this.sim.points, I = this.ink; for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (!I.near(p.x, p.z, p.r + 3)) continue; const c = p.owner >= 0 ? this.pcol(p.owner) : CHALK, cc = p.capturing >= 0 ? this.pcol(p.capturing) : c, pulse = p.contested ? 0.5 + 0.5 * Math.sin(this.t * 8) : 0, lock = p.locked ? 0.42 : 1;
      I.arc(p.x, p.z, p.r - 0.9, 0, TAU, c, ((p.owner < 0 ? 0.38 : 0.62) + pulse * 0.4) * lock, Rib.Fade, -1.8); I.dashRing(p.x, p.z, p.r + (p.contested ? 0.12 * Math.sin(this.t * 21) : 0), c, 0.92 * lock, 2.2, 2, 0.66);
      if (p.locked) { I.patch(Sh.Lock, p.x, p.z, I.glyphYaw, p.r, p.r, CHALK, 0.4, p.r * 0.94); continue; }
      const moving = p.capturing >= 0 && (p.capturing !== p.owner || p.progress < 1);
      if (moving || (p.progress > 0 && p.progress < 0.999) || p.contested) { const ac = p.owner >= 0 ? c : cc, R = p.r + 0.95, sw = Math.max(0.001, Math.min(1, p.progress)) * TAU; I.ring(p.x, p.z, R, CHALK, 0.28, 1.1); I.arc(p.x, p.z, R, I.camYaw, sw, ac, 0.95, Rib.Solid, 4); if (moving) { const a = I.camYaw + sw; I.mark(p.x + Math.cos(a) * R, p.z + Math.sin(a) * R, 5, 1, cc, 1); } }
      if (p.contested) I.dashRing(p.x, p.z, p.r - 0.8, p.capturing >= 0 && p.capturing !== p.owner ? cc : HOSTILE, 0.4 + 0.6 * pulse, 2, 1.4, 0.5, 2);
    }
  }
  /** Cephe Hattı: sahip değiştiren komşu sektörlerin arasına çift renkli hat. Dişler karşı tarafa bakar. */
  private front(): void {
    const P = this.sim.points; for (let s = 0; s < 12; s++) {
      let ax = 0, az = 0, an = 0, ao = -2, bx = 0, bz = 0, bn = 0, bo = -2; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p.sector === s) { ax += p.x; az += p.z; an++; if (ao === -2 || p.owner !== this.me) ao = p.owner; } else if (p.sector === s + 1) { bx += p.x; bz += p.z; bn++; if (bo === -2 || p.owner >= 0) bo = p.owner; } }
      if (!an || !bn) continue; const ta = ao >= 0 ? this.sim.players[ao]?.team : -1, tb = bo >= 0 ? this.sim.players[bo]?.team : -1; if (ta === tb) continue; ax /= an; az /= an; bx /= bn; bz /= bn; this.frontLine(ax, az, bx, bz, this.pcol(ao), this.pcol(bo), s);
    }
  }
  private frontLine(ax: number, az: number, bx: number, bz: number, ca: Col, cb: Col, seed: number): void {
    const N = this.sim.map.size, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L, sx = -fz, sz = fx, mx = (ax + bx) / 2, mz = (az + bz) / 2, o = this.pts, step = 3;
    for (let side = 0; side < 2; side++) { // iki paralel hat: bizim taraf ve karşı taraf; normal = karşıya bakan yön
      const dir = side ? 1 : -1; let n = 0; for (let k = -90; k <= 90 && n < 500; k++) { const q = k * step * dir, w = Math.sin(q * 0.05 + seed * 2.1) * 2.6 + Math.sin(q * 0.13 + seed) * 0.9, x = mx + sx * q + fx * (w + dir * 0.75), z = mz + sz * q + fz * (w + dir * 0.75); if (x < 1 || z < 1 || x > N - 1 || z > N - 1) { if (n) break; continue; } o[n * 2] = x; o[n * 2 + 1] = z; n++; }
      if (n > 1) this.ink.poly(o, n, side ? cb : ca, 0.88, Rib.Front, -1.5, 5, 0.7);
    }
  }
}
