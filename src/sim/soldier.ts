import { FORT, ROLE, VEHICLE, WEAPON } from '../core/defs';
import { angDiff, clamp, turnTo } from '../core/rng';
import { Anim, Stance, Surface, type FortType, type Role, type VehicleType } from '../core/types';
import { toLocal } from '../core/layout';
import { EYE } from './nav';
import type { S, SQ, Sim, Task, U } from './sim';

const DIFF = { easy: 0.68, normal: 0.9, hard: 1.12 };
const ACC = 0.56;
const D = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const soil = (s: Surface) => s === Surface.Grass || s === Surface.Dirt || s === Surface.Mud || s === Surface.Sand || s === Surface.Field;

// ================================================================== asker
export function updateSoldier(sim: Sim, u: U, dt: number): void {
  const t = sim.time; u.animTime += dt; if (!u.alive) return;
  u.suppression = Math.max(0, u.suppression - dt * (u.garrison >= 0 || u.cover > 0.45 ? 0.17 : 0.1)); u.morale = Math.min(1, u.morale + dt * 0.02);
  if (u.downed) { downed(sim, u, dt); return; }
  if (u.reload > 0) { u.reload -= dt; if (u.reload <= 0) { u.reload = 0; const w = weaponOf(sim, u), n = Math.min(w.mag, u.ammo); u.mag = isNest(sim, u) ? w.mag : n; } }
  if (u.act !== -1 && t >= u.actUntil) { const f = u.actFn; u.act = -1; u.actFn = null; f?.(); }
  if (t >= u.think) { u.think = t + 0.22 + sim.rng.next() * 0.26; think(sim, u); if (!u.alive) return; }
  u.wa = -1; if (u.job) runJob(sim, u, dt);
  if (u.garrison >= 0) { const s = sim.structure(u.garrison); if (s) { const w = sim.slotWorld(s, u.slot), dx = w.x - u.x, dz = w.z - u.z, d = Math.hypot(dx, dz), st = Math.min(d, 2.6 * dt); if (d > 0.02) { u.x += dx / d * st; u.z += dz / d * st; } u.y += clamp(w.y - u.y, -3 * dt, 3 * dt); if (d > 6) { u.x = w.x; u.z = w.z; u.y = w.y; u.px = u.x; u.py = u.y; u.pz = u.z; } u.speed = d > 0.1 ? 1.6 : 0; if (u.target < 0) u.yaw = turnTo(u.yaw, w.yaw, 4 * dt); } }
  else {
    if (u.act === -1 && u.dragging < 0) { const r = ROLE[u.type as Role]; const threat = t - u.threatT < 6; let v = r.speed * (u.run ? 1.28 : 0.55); u.crawl = u.hasGoal && !u.layer && u.type !== 'mortar' && u.status !== 'assaulting' && u.suppression > (u.crawl ? 0.38 : 0.6) && Math.hypot(u.gx - u.x, u.gz - u.z) < (u.crawl ? 12 : 8) && sim.terrain.dig[sim.nav.cell(u.x, u.z)] < 0.5; if (u.crawl) { u.stance = Stance.Prone; v = Math.min(v, 1.15); } else if (u.stance === Stance.Prone && u.hasGoal) u.stance = Stance.Crouch; if (threat && !u.run && !u.crawl) v *= 0.8; if (u.wa !== -1) v = 0; if (u.wa === -1) sim.follow(u, dt, v); else u.speed = 0; }
    u.y = sim.floorY(u.x, u.z, u.layer);
  }
  if (u.act === -1) combat(sim, u, dt); animate(sim, u);
}

function downed(sim: Sim, u: U, dt: number): void {
  u.bleed += dt / u.bleedT * (u.draggedBy >= 0 ? 0.5 : 1); u.target = -1; u.speed = 0;
  if (u.draggedBy >= 0) { const d = sim.unit(u.draggedBy); if (!d?.alive || d.dragging !== u.id) u.draggedBy = -1; else { const tx = d.x + Math.cos(d.yaw) * 1.15, tz = d.z + Math.sin(d.yaw) * 1.15; u.x += (tx - u.x) * Math.min(1, dt * 8); u.z += (tz - u.z) * Math.min(1, dt * 8); u.yaw = d.yaw; } }
  u.y = sim.floorY(u.x, u.z, u.layer); setAnim(u, u.draggedBy >= 0 ? Anim.Dragged : Anim.Downed); u.status = 'downed'; if (u.bleed >= 1) sim.kill(u, -1, u.x - Math.cos(u.deathDir), u.z - Math.sin(u.deathDir));
}

const isNest = (sim: Sim, u: U) => u.garrison >= 0 && u.slot === 0 && sim.structure(u.garrison)?.type === 'mgnest';
export const weaponOf = (sim: Sim, u: U) => isNest(sim, u) ? WEAPON.hmg : WEAPON[u.weapon];

// ------------------------------------------------------------------ hedef
/** Askerin siperden çıkıp ateş edebileceği duruşu bulur; ps (peek stance) ve lean'i ayarlar. */
export function firePos(sim: Sim, u: U, o: U): boolean {
  const n = sim.nav; if (u.layer !== o.layer) return false; if (u.garrison >= 0 || u.layer) { u.lean = 0; u.ps = u.layer ? Stance.Crouch : Stance.Stand; return sim.canSee(u, o); }
  const ty = sim.topY(o), c = n.cell(u.x, u.z), inTrench = sim.terrain.dig[c] > 0.5; const order = inTrench ? [Stance.Stand] : u.type === 'mg' || u.type === 'marksman' ? [Stance.Prone, Stance.Crouch, Stance.Stand] : [Stance.Crouch, Stance.Stand];
  for (const s of order) if (n.los(u.x, u.y + EYE[s], u.z, o.x, ty, o.z, -1, o.garrison, sim.time)) { u.ps = s; u.lean = 0; return true; }
  if (n.tallCover(u.x, u.z, o.x, o.z)) { const a = Math.atan2(o.z - u.z, o.x - u.x); for (const s of [-1, 1]) { const lx = u.x - Math.sin(a) * s * 1.05, lz = u.z + Math.cos(a) * s * 1.05; if (!n.inf[n.cell(lx, lz)] && n.los(lx, u.y + EYE[0], lz, o.x, ty, o.z, -1, o.garrison, sim.time)) { u.ps = Stance.Stand; u.lean = s; return true; } } }
  return false;
}
const cand: { u: U; s: number }[] = [];
function pickTarget(sim: Sim, u: U): void {
  const t = sim.time, w = weaponOf(sim, u); if (u.target >= 0 && u.aimT > t) { const f = sim.unit(u.target); if (f?.alive && !f.downed && sim.hostile(u.player, f.player)) { if (firePos(sim, u, f)) u.noLosT = t; return; } u.aimT = 0; }
  const at = u.type === 'at' && u.rockets > 0, R = Math.max(w.range, at ? WEAPON[u.faction === 'rebel' ? 'rpg' : 'atgm'].range : 0); cand.length = 0;
  sim.near(u.x, u.z, R, (o, d) => {
    if (o.downed || !sim.hostile(u.player, o.player) || !(o.vis >> u.player & 1)) return; let s = 30 - d * 0.5;
    if (o.kind === 'vehicle') { const pen = w.pen, a = VEHICLE[o.type as VehicleType].armor[1]; if (at) s += 40; else if (pen + 0.9 < a) return; else s += 4; } else if (d > w.range) return; else if (o.kind === 'drone') { if (d > 20) return; s = o.type === 'fpv' ? 24 : 6; } else { if (o.garrison >= 0 && o.garrison !== u.garrison) s -= 5; if (o.garrison >= 0 && o.garrison === u.garrison) s += 40; if (o.type === 'mg' || o.type === 'marksman' || o.type === 'at') s += 3; if (o.speed > 2) s += 3; if (o.dragging >= 0) s -= 6; }
    if (o.id === u.target) s += 7; cand.push({ u: o, s });
  }, u.layer);
  cand.sort((a, b) => b.s - a.s); for (let i = 0; i < Math.min(5, cand.length); i++) { const o = cand[i].u; if (firePos(sim, u, o)) { if (u.target < 0 && t - u.threatT > 12) sim.voice(u, o.kind === 'vehicle' && o.radius > 1.9 ? 'tank' : 'contact', 9); u.target = o.id; u.noLosT = t; u.tx = o.x; u.tz = o.z; u.threatT = t; u.groundX = o.x; u.groundZ = o.z; u.groundT = t; return; } }
  if (u.target >= 0 && t - u.noLosT > 0.6) u.target = -1;
}

// ------------------------------------------------------------------ siper arama
export function findCover(sim: Sim, u: U, tx: number, tz: number, R: number, ax: number, az: number, wantLos = true): { x: number; z: number; v: number } | null {
  const n = sim.nav, ci = u.x | 0, cj = u.z | 0; const best: { x: number; z: number; s: number; v: number }[] = []; if (u.layer) return null;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const x = ci + i + 0.5, z = cj + j + 0.5; if (i * i + j * j > R * R || !n.inside(x, z, 3)) continue; const k = n.cell(x, z); if (!n.coverNear[k] || n.inf[k] || (n.occ[k] >= 0 && n.occ[k] !== u.id && sim.unit(n.occ[k])?.alive)) continue;
    const v = n.coverAt(x, z, tx, tz); if (v < 0.3) continue; const s = v * 6 - Math.hypot(i, j) * 0.34 - Math.hypot(x - ax, z - az) * 0.11 - (Math.hypot(tx - x, tz - z) < 7 ? 4 : 0) - (n.costI[k] > 2.5 ? 1.5 : 0); if (best.length < 5 || s > best[best.length - 1].s) { best.push({ x, z, s, v }); best.sort((a, b) => b.s - a.s); if (best.length > 5) best.pop(); }
  }
  if (!best.length) return null; if (!wantLos) return best[0]; const ty = sim.terrain.heightAt(tx, tz) + 1.2; for (const b of best) { const y = sim.terrain.heightAt(b.x, b.z); if (n.los(b.x, y + 1.62, b.z, tx, ty, tz, -1, -1, sim.time)) return b; const a = Math.atan2(tz - b.z, tx - b.x); for (const s of [-1, 1]) if (n.los(b.x - Math.sin(a) * s, y + 1.62, b.z + Math.cos(a) * s, tx, ty, tz, -1, -1, sim.time)) return b; } return best[0].v > 0.6 ? best[0] : null;
}
const goCover = (sim: Sim, u: U, c: { x: number; z: number }) => { sim.reserve(u, c.x, c.z); sim.setGoal(u, c.x, c.z, true); };

// ------------------------------------------------------------------ düşünme
function think(sim: Sim, u: U): void {
  const t = sim.time, q = sim.squad(u.squad), rng = sim.rng, n = sim.nav; pickTarget(sim, u); const tgt = u.target >= 0 ? sim.unit(u.target) : undefined;
  const threat = t - u.threatT < 14; u.cover = u.garrison >= 0 ? sim.garrCover(u) : u.layer ? 0.2 : threat ? n.coverAt(u.x, u.z, u.tx, u.tz) : n.coverNear[n.cell(u.x, u.z)] === 2 ? 0.78 : n.coverNear[n.cell(u.x, u.z)] ? 0.5 : 0; if (tgt || t - u.threatT < 3) u.quiet = t;
  // el bombası / topçu tehlikesi
  if (u.garrison < 0 && u.job?.k !== 'flee') for (const p of sim.projectiles) {
    if (!p.alive || p.layer !== u.layer) continue; const d = Math.hypot(p.tx - u.x, p.tz - u.z);
    if (p.kind === 'grenade' && d < 4.8 && p.age > 0.25 && sim.hostile(p.player, u.player) && rng.chance(0.6)) { if (u.dragging >= 0) continue; const a = Math.atan2(u.z - p.tz, u.x - p.tx) + rng.range(-0.5, 0.5), g = n.nearestFree(u.x + Math.cos(a) * 5, u.z + Math.sin(a) * 5, 0, u.layer, 4); if (g) { u.job = { k: 'flee', until: t + 1.7 }; u.act = -1; sim.setGoal(u, g.x, g.z, true); sim.voice(u, 'incoming', 3); return; } }
    if ((p.kind === 'mortar' || p.kind === 'howitzer' || p.kind === 'mlrs' || p.kind === 'bomb' || p.kind === 'ballistic') && d < 14 && p.life - p.age < 1.4 && !u.dive) { u.dive = true; u.suppression = Math.min(1, u.suppression + 0.35); u.peekAt = t + 1.6; u.duck = true; sim.voice(u, 'incoming', 8); }
  }
  if (u.dive && t > u.peekAt) u.dive = false;
  if (u.job) { if (u.suppression > 0.8 && (u.job.k === 'task' || u.job.k === 'loot' || u.job.k === 'fix')) { u.job = null; u.coverAt = 0; } else return; }
  if (!q) return; const busy = q.order === 'move' || q.order === 'retreat' || q.order === 'tunnel' || q.order === 'garrison';
  if (u.garrison < 0 && u.suppression < 0.75 && q.order !== 'retreat' && rescue(sim, u, q)) return;
  if (u.garrison < 0 && resupply(sim, u, q)) return;
  if (q.tasks.length && u.suppression < 0.45 && !(tgt && D(u, tgt) < 26)) { const k = q.tasks[0]; if (k.done) q.tasks.shift(); else if (u.type === 'engineer' || k.kind === 'trench') { u.job = { k: 'task', task: k }; return; } }
  if (u.type === 'engineer' && !busy && t - u.quiet > 3 && engineerIdle(sim, u)) return;
  // el bombası
  if (tgt && tgt.kind === 'soldier' && u.grenades > 0 && t > u.nadeAt && u.garrison < 0 && u.act === -1) { const d = D(u, tgt); if (d > 7 && d < 19 && (tgt.cover > 0.5 || tgt.garrison >= 0) && rng.chance(0.3)) { let ok = true; sim.near(tgt.x, tgt.z, 5.2, o => { if (o.player === u.player && !o.downed) ok = false; }, u.layer); if (ok) { sim.throwNade(u, tgt.x, tgt.z, false); return; } u.nadeAt = t + 2; } }
  if (u.garrison >= 0) { // slot değiştir
    const s = sim.structure(u.garrison)!; if (threat && t > u.coverAt && !tgt) { const w = sim.slotWorld(s, u.slot); if (Math.abs(angDiff(w.yaw, Math.atan2(u.tz - w.z, u.tx - w.x))) > 1.3 || t - u.noLosT > 7) { u.coverAt = t + 2.5; const i = sim.freeSlot(s, u.tx, u.tz, u.slot); if (i >= 0 && i !== u.slot) { s.slots[u.slot] = -1; s.slots[i] = u.id; u.slot = i; } } } return;
  }
  if (u.type === 'mortar' && mortar(sim, u, q)) return; if (u.type === 'droneop') pilot(sim, u, q);
  if (u.owner >= 0) return; // dron uçuruyor
  if (u.layer) { if (tgt) { if (D(u, tgt) < 18) sim.clearGoal(u); } else if (u.hasStation && Math.hypot(u.x - u.sx, u.z - u.sz) > 1.2 && !u.hasGoal) sim.setGoal(u, u.sx, u.sz, true); return; }
  // araç tehdidi: tanksavarı olmayan saklanır
  if (u.attackS >= 0) { const s = sim.structure(u.attackS); if (!s?.alive) u.attackS = -1; else { const d = Math.hypot(s.x - u.x, s.z - u.z); if (d < (u.grenades > 0 && u.type !== 'at' ? 15 : 30) + Math.max(s.w, s.d) / 2) { if (u.type === 'at' && u.rockets > 0 && t > u.rocketAt) rocketAt(sim, u, s.x, s.y + 1.2, s.z, -1); else if (u.grenades > 0 && t > u.nadeAt && u.act === -1 && d < 20) { sim.throwNade(u, s.x + rng.range(-1, 1), s.z + rng.range(-1, 1), false); u.nadeAt = t + 4; } if (!tgt) { u.groundX = s.x; u.groundZ = s.z; u.groundT = t; } if (d < 24) sim.clearGoal(u); return; } else if (!u.hasGoal) sim.setGoal(u, s.x, s.z, true); } }
  if (q.order === 'move' || q.order === 'retreat') {
    if (u.suppression > 0.72 && u.cover < 0.45 && t > u.coverAt && q.order === 'move') { u.coverAt = t + 5; const c = findCover(sim, u, u.tx, u.tz, 6, u.sx, u.sz, false); if (c) { goCover(sim, u, c); u.assT = t + 3; return; } }
    if (t < u.assT) return; if (toStation(sim, u, true)) { u.status = q.order === 'retreat' ? 'retreating' : 'moving'; return; } if (q.order === 'move' && !u.hasGoal && t - u.threatT > 1) { /* vardı */ } else if (u.hasGoal) return;
  }
  if (t < u.assT) { u.status = 'assaulting'; return; }
  if (tgt || t - u.threatT < 4.5) {
    const d = tgt ? D(u, tgt) : 99, w = weaponOf(sim, u); if (u.hold) { if (Math.hypot(u.x - u.sx, u.z - u.sz) > 1 && !u.hasGoal && u.suppression < 0.6) sim.setGoal(u, u.sx, u.sz, true); return; }
    if (u.cover < 0.45 && t > u.coverAt) { u.coverAt = t + 3.2 + rng.next() * 1.5; const c = findCover(sim, u, u.tx, u.tz, u.suppression > 0.5 ? 9 : 7, u.sx, u.sz, u.suppression < 0.6); if (c && c.v > u.cover + 0.12) { goCover(sim, u, c); u.status = 'toCover'; return; } if (u.hasGoal && tgt && d < w.range * 0.85) sim.clearGoal(u); return; }
    if (tgt && u.hasGoal && u.cover > 0.4 && d < w.range * 0.9) sim.clearGoal(u); if (tgt && d > w.range * 0.9 && !u.hasGoal && q.attack && u.suppression < 0.4) sim.setGoal(u, u.x + (tgt.x - u.x) * 0.3, u.z + (tgt.z - u.z) * 0.3, true); return;
  }
  toStation(sim, u, q.attack || t - u.threatT < 30 || Math.hypot(u.x - u.sx, u.z - u.sz) > 9);
  // sessizlikte avcı çukuru
  if (u.hold && !u.hasGoal && u.cover < 0.35 && t - u.quiet > 6 && soil(sim.terrain.surfaceAt(u.x, u.z)) && n.sid[n.cell(u.x, u.z)] < 0) u.scrape = 1; else u.scrape = 0;
}
function toStation(sim: Sim, u: U, run: boolean): boolean { if (!u.hasStation) return false; const d = Math.hypot(u.x - u.sx, u.z - u.sz); if (d < 0.7) { if (u.hasGoal && !u.path) u.hasGoal = false; return u.hasGoal; } if (!u.hasGoal || Math.hypot(u.gx - u.sx, u.gz - u.sz) > 1.2) { if (sim.time - u.pathAt < 1 && !u.hasGoal && !u.path) return false; sim.setGoal(u, u.sx, u.sz, run); u.pathAt = sim.time; } return true; }

function rescue(sim: Sim, u: U, q: SQ): boolean {
  const medic = u.type === 'medic', t = sim.time; if (!medic && (u.type === 'mg' || u.owner >= 0 || u.target >= 0 && sim.rng.chance(0.6))) return false; let b: U | null = null, bd = medic ? 26 : 13;
  sim.near(u.x, u.z, bd, (o, d) => { if (o.player !== u.player || o.id === u.id || o.kind !== 'soldier' || o.garrison >= 0) return; if (!o.downed) { if (!medic || o.hp > 62 || t - o.threatT < 5) return; d += 9; } if (o.draggedBy >= 0 || (q.hold && d > 14)) return; if (d < bd) { bd = d; b = o; } }, u.layer); if (!b) return false; const w: U = b;
  let taken = false, med = false; sim.near(w.x, w.z, 26, o => { if (o.player !== u.player || o.id === u.id || o.downed) return; if (o.job && (o.job.k === 'heal' || o.job.k === 'drag') && o.job.id === w.id) taken = true; if (o.type === 'medic' && !o.job) med = true; }, u.layer); if (taken || (!medic && med)) return false;
  if (w.downed && !w.layer && t - u.threatT < 9 && sim.nav.coverAt(w.x, w.z, u.tx, u.tz) < 0.5) { const save = { x: u.x, z: u.z }; const c = findCover(sim, w, u.tx, u.tz, 9, save.x, save.z, false); if (c && Math.hypot(c.x - w.x, c.z - w.z) > 1.5) { u.job = { k: 'drag', id: w.id, x: c.x, z: c.z, phase: 0 }; sim.voice(u, medic ? 'medic' : 'dragging', 3); return true; } }
  u.job = { k: 'heal', id: w.id, t: 0 }; if (w.downed) sim.voice(u, 'medic', 6); return true;
}
function resupply(sim: Sim, u: U, q: SQ): boolean {
  const low = u.ammo < u.maxAmmo * 0.28, r = ROLE[u.type as Role], noR = !!r.rockets && u.rockets === 0; if (!low && !noR && !(u.ammo < u.maxAmmo * 0.7 && sim.time - u.quiet > 6)) return false; if (u.ammo === 0) sim.voice(u, 'noammo', 14); if (u.suppression > 0.6) return false;
  let b = 1e9, job: U['job'] = null; const R = low || noR ? 24 : 9; for (const p of sim.pickups) { if (!p.alive || p.layer !== u.layer) continue; if (noR && !low && !p.rockets) continue; const d = Math.hypot(p.x - u.x, p.z - u.z); if (d < R && d < b) { b = d; job = { k: 'loot', pid: p.id, sid: -1, uid: -1, x: p.x, z: p.z, t: 0 }; } }
  if (!u.layer) { for (const s of sim.structures) { if (s.type !== 'ammo' || !s.alive || s.built < 1 || s.charge <= 0 || sim.hostile(s.player, u.player)) continue; const d = Math.hypot(s.x - u.x, s.z - u.z); if (d < (q.hold ? 14 : 46) && d < b + 8) { b = d; job = { k: 'loot', pid: -1, sid: s.id, uid: -1, x: s.x, z: s.z, t: 0 }; } } if (low || noR) sim.near(u.x, u.z, 40, (o, d) => { if (o.type === 'truck' && o.player === u.player && d > 8 && d < b) { b = d; job = { k: 'loot', pid: -1, sid: -1, uid: o.id, x: o.x, z: o.z, t: 0 }; } }, 0); }
  if (job) { u.job = job; return true; } return false;
}
function engineerIdle(sim: Sim, u: U): boolean {
  for (const s of sim.structures) { if (!s.alive || s.isBuilding) continue; const d = Math.hypot(s.x - u.x, s.z - u.z); if (d > 15) continue; const foe = s.player >= 0 && sim.hostile(s.player, u.player); if ((s.type === 'mine' || s.type === 'ied') && foe && s.revealed) { u.job = { k: 'fix', sid: s.id, uid: -1, t: 0 }; return true; } if (!foe && s.player === u.player && s.built < 1 && s.taskOf && !s.taskOf.done) { u.job = { k: 'task', task: s.taskOf }; return true; } if (!foe && s.player >= 0 && s.built >= 1 && s.hp < s.maxHp * 0.85 && sim.time - s.lastHit > 6) { u.job = { k: 'fix', sid: s.id, uid: -1, t: 0 }; return true; } }
  let v = -1; sim.near(u.x, u.z, 14, o => { if (o.kind === 'vehicle' && o.player === u.player && o.hp < o.maxHp * 0.85 && o.speed < 0.3 && sim.time - o.lastHit > 5) v = o.id; }, 0); if (v >= 0) { u.job = { k: 'fix', sid: -1, uid: v, t: 0 }; return true; } return false;
}
function mortar(sim: Sim, u: U, q: SQ): boolean {
  const t = sim.time; if (u.hasGoal || q.order === 'retreat' || u.rockets <= 0) { u.deployed = 0; return false; } const w = WEAPON.mortar82; let b: U | null = null, bs = 0; const f = u.aimT > t ? sim.unit(u.target) : undefined;
  if (f?.alive) b = f; else for (const o of sim.units) { if (!o.alive || o.downed || o.kind === 'drone' || o.layer || !sim.hostile(o.player, u.player) || !(o.vis >> u.player & 1)) continue; const d = D(u, o); if (d < w.min! || d > w.range) continue; let s = o.kind === 'vehicle' ? 0.6 : 1; if (o.speed > 1.5) s *= 0.4; s *= 1 + o.cover; let own = false; sim.near(o.x, o.z, 8.5, k => { if (k.player === u.player) own = true; else if (sim.hostile(k.player, u.player)) s += 0.45; }, 0); if (!own && s > bs) { bs = s; b = o; } }
  if (!b) { u.deployed = Math.max(0, u.deployed - 0.05); return false; } u.deployed += 0.3; const a = Math.atan2(b.z - u.z, b.x - u.x); u.yaw = u.aimYaw = a; u.status = 'shelling'; if (u.deployed > 1.6 && t > u.fireAt) { u.fireAt = t + sim.rng.range(...w.pause); u.rockets--; const d = D(u, b), e = 1.2 + d * 0.032 * (1 - u.veterancy * 0.15); const x = b.x + sim.rng.gauss() * e, z = b.z + sim.rng.gauss() * e; u.act = Anim.MortarFire; u.actUntil = t + 0.7; u.actFn = () => { u.lastShot = sim.time; sim.launch('mortar', 'mortar82', u.player, u.id, u.x + Math.cos(a) * 0.8, u.y + 1.1, u.z + Math.sin(a) * 0.8, x, sim.terrain.heightAt(x, z), z, { arc: 34, T: 2.7 + d * 0.012, size: 2.6 }); }; } return true;
}
function pilot(sim: Sim, u: U, q: SQ): void {
  const t = sim.time; if (u.owner >= 0) { const d = sim.unit(u.owner); if (!d?.alive) u.owner = -1; else { sim.clearGoal(u); return; } } if (u.rockets <= 0 || t < u.rocketAt || u.hasGoal || q.order === 'retreat' || u.suppression > 0.5) return; let b: U | null = null, bs = 0;
  for (const o of sim.units) { if (!o.alive || o.downed || o.kind === 'drone' || o.layer || !sim.hostile(o.player, u.player) || !(o.vis >> u.player & 1)) continue; const d = D(u, o); if (d > WEAPON.fpvwar.range || sim.units.some(k => k.alive && k.kind === 'drone' && k.player === u.player && k.target === o.id)) continue; const s = (o.kind === 'vehicle' ? 6 * Math.min(1, o.radius / 2) : o.type === 'mg' || o.type === 'mortar' || o.type === 'marksman' ? 1.5 : 1) * (o.garrison >= 0 ? 0.4 : 1) * (1.2 - d / 160); if (s > bs) { bs = s; b = o; } } if (b && (bs > 0.9 || sim.rng.chance(0.2))) { sim.clearGoal(u); sim.launchFpv(u, b.id, b.x, b.z); }
}

// ------------------------------------------------------------------ işler
function runJob(sim: Sim, u: U, dt: number): void {
  const j = u.job!, t = sim.time;
  switch (j.k) {
    case 'flee': if (t > j.until) { u.job = null; u.coverAt = 0; } break;
    case 'heal': { const o = sim.unit(j.id); if (!o?.alive || (o.draggedBy >= 0 && o.draggedBy !== u.id) || (!o.downed && o.hp > o.maxHp * 0.9) || o.layer !== u.layer) { u.job = null; return; } const d = D(u, o); if (d > 1.15) { sim.setGoal(u, o.x + (u.x - o.x) / d * 0.7, o.z + (u.z - o.z) / d * 0.7, true); if (!u.path && !u.wantPath && d > 2.5) u.job = null; return; } sim.clearGoal(u); u.yaw = u.aimYaw = Math.atan2(o.z - u.z, o.x - u.x); u.wa = Anim.Heal; u.status = 'healing'; const m = u.type === 'medic'; j.t += dt; if (o.downed) { o.bleed = Math.max(0, o.bleed - dt * 0.06); if (j.t > (m ? 4 : 8.5)) { o.downed = false; o.hp = m ? 62 : 36; o.bleed = 0; o.stance = Stance.Crouch; o.suppression = 0.3; o.think = t + 1; sim.emit({ t: 'revived', unit: o.id }); sim.voice(u, 'revived', 2); u.job = null; } } else { o.hp = Math.min(o.maxHp, o.hp + dt * 14); } break; }
    case 'drag': { const o = sim.unit(j.id); if (!o?.alive || !o.downed) { if (o) o.draggedBy = -1; u.dragging = -1; u.job = null; return; } if (j.phase === 0) { if (o.draggedBy >= 0 && o.draggedBy !== u.id) { u.job = null; return; } const d = D(u, o); if (d > 1.3) { sim.setGoal(u, o.x, o.z, true); if (!u.path && !u.wantPath) u.job = null; return; } j.phase = 1; u.dragging = o.id; o.draggedBy = u.id; u.path = null; u.hasGoal = false; sim.setGoal(u, j.x, j.z, false); } else { u.status = 'dragging'; const mv = sim.follow(u, dt, 1.25, 20); if (u.speed > 0.05 && u.path) { const nx = u.path[u.pi * 2], nz = u.path[u.pi * 2 + 1]; if (nx !== undefined) u.yaw = u.aimYaw = turnTo(u.pyaw, Math.atan2(u.z - nz, u.x - nx), 5 * dt); } if (!mv) { o.draggedBy = -1; u.dragging = -1; u.job = { k: 'heal', id: o.id, t: 0 }; } } break; }
    case 'loot': { u.status = 'looting'; if (j.uid >= 0) { const v = sim.unit(j.uid); if (!v?.alive || u.ammo > u.maxAmmo * 0.8) { u.job = null; return; } if (D(u, v) > 6) sim.setGoal(u, v.x + 3, v.z + 2, true); else sim.clearGoal(u); return; } const p = j.pid >= 0 ? sim.pickups.find(p => p.id === j.pid && p.alive) : null, s = j.sid >= 0 ? sim.structure(j.sid) : null; if (!p && !s?.alive) { u.job = null; return; } const d = Math.hypot(j.x - u.x, j.z - u.z); if (d > (s ? 2.6 : 0.9)) { sim.setGoal(u, j.x, j.z, true); if (!u.path && !u.wantPath) u.job = null; return; } sim.clearGoal(u); u.wa = Anim.Pickup; j.t += dt; if (j.t < 1.3) return; const r = ROLE[u.type as Role], need = u.maxAmmo - u.ammo; if (p) { u.ammo = Math.min(u.maxAmmo, u.ammo + p.ammo); if (r.rockets && u.type === 'at') u.rockets = Math.min(r.rockets, u.rockets + p.rockets); p.alive = false; } else if (s) { u.ammo = u.maxAmmo; u.grenades = r.grenades; if (r.rockets) u.rockets = r.rockets; s.charge = Math.max(0, s.charge - need - 20); } if (u.mag === 0) u.reload = 1; u.job = null; break; }
    case 'enter': {
      const s = sim.structure(j.sid); if (!s?.alive || !s.slots.length) { u.job = null; return; } const p = sim.doorPos(s), d = Math.hypot(p.x - u.x, p.z - u.z); if (d > 1.6) { sim.setGoal(u, p.x, p.z, true); if (!u.path && !u.wantPath && d > 3) u.job = null; return; } j.t += dt;
      const foes = s.garrison.filter(i => { const o = sim.unit(i); return o && sim.hostile(o.player, u.player); }); if (foes.length) { sim.clearGoal(u); u.status = 'assaulting'; let mates = 0; sim.near(p.x, p.z, 4, o => { if (o.player === u.player && !o.downed) mates++; }, 0); if (u.grenades > 0 && t > u.nadeAt - 5) { u.grenades--; u.nadeAt = t + 8; u.act = Anim.Throw; u.actUntil = t + 0.9; sim.voice(u, 'grenade', 3); u.actFn = () => { const f = sim.unit(foes[Math.floor(sim.rng.next() * foes.length)]); if (f?.alive && f.garrison === s.id) { sim.emit({ t: 'explosion', kind: 'frag', size: 1, x: f.x, y: f.y + 0.5, z: f.z, surface: Surface.Floor, layer: 0 }); sim.hurt(f, sim.rng.range(50, 130), u.id, u.x, u.z, true); sim.hurtStruct(s, 25, u.id, f.x, f.y, f.z); for (const i of foes) { const o = sim.unit(i); if (o && o !== f && D(o, f) < 5) { sim.hurt(o, sim.rng.range(10, 50), u.id, u.x, u.z); o.suppression = 1; } } } }; return; } if (mates < Math.min(3, foes.length) && j.t < 6) return; }
      if (!sim.enter(u, s)) { u.job = null; u.sx = u.x; u.sz = u.z; } else { u.job = null; u.coverAt = t + 1; } break;
    }
    case 'tunnel': {
      if (j.phase === 0) { const e = sim.structure(j.from); if (!e?.alive) { u.job = null; return; } const d = Math.hypot(e.x - u.x, e.z - u.z); if (d > 1.1) { sim.setGoal(u, e.x, e.z, true); if (!u.path && !u.wantPath) u.job = null; return; } swapLayer(sim, u, e, 1); j.phase = 1; }
      else { if (u.layer === 0) { u.job = null; return; } u.status = 'tunnel'; if (u.target >= 0) { sim.clearGoal(u); return; } let e = j.to >= 0 ? sim.structure(j.to) : null; if (j.to < 0) { let b: U | null = null, bd = 1e9; for (const o of sim.units) if (o.alive && o.layer && !o.downed && sim.hostile(o.player, u.player)) { const d = D(o, u); if (d < bd) { bd = d; b = o; } } if (b) { sim.setGoal(u, b.x, b.z, false); return; } const q = sim.squad(u.squad); e = sim.nearestExit(q?.ox ?? u.x, q?.oz ?? u.z, u); if (e) j.to = e.id; else { u.job = null; return; } } if (!e?.alive) { e = sim.nearestExit(u.sx, u.sz, u); if (!e) { u.job = null; return; } j.to = e.id; } const d = Math.hypot(e.x - u.x, e.z - u.z); if (d > 1.3) { sim.setGoal(u, e.x, e.z, true); if (!u.path && !u.wantPath) { const x = sim.nearestExit(u.x, u.z, u); if (x && x.id !== j.to) j.to = x.id; else u.job = null; } return; } swapLayer(sim, u, e, 0); u.job = null; const p = sim.nav.nearestFree(u.sx, u.sz); if (!p || Math.hypot(p.x - e.x, p.z - e.z) > 60) { u.sx = e.x + sim.rng.range(-4, 4); u.sz = e.z + sim.rng.range(-4, 4); } u.hasStation = true; sim.setGoal(u, u.sx, u.sz, true); }
      break;
    }
    case 'fix': { if (j.uid >= 0) { const v = sim.unit(j.uid); if (!v?.alive || v.hp >= v.maxHp || v.speed > 0.5) { u.job = null; return; } const d = D(u, v); if (d > v.radius + 1) { sim.setGoal(u, v.x + (u.x - v.x) / d * (v.radius + 0.6), v.z + (u.z - v.z) / d * (v.radius + 0.6), true); if (!u.path && !u.wantPath) u.job = null; return; } sim.clearGoal(u); u.wa = Anim.Build; u.status = 'building'; u.yaw = Math.atan2(v.z - u.z, v.x - u.x); v.hp = Math.min(v.maxHp, v.hp + dt * 22); return; } const s = sim.structure(j.sid); if (!s?.alive) { u.job = null; return; } if (!reach(sim, u, s)) return; const foe = sim.hostile(s.player, u.player); u.wa = foe ? Anim.Pickup : Anim.Build; u.status = 'building'; j.t += dt; if (foe) { if (j.t > 2.6) { s.alive = false; s.destroyedAt = t; sim.dirtyS(s); u.job = null; } } else { s.hp = Math.min(s.maxHp, s.hp + dt * 26); s.damage = 1 - s.hp / s.maxHp; if (s.hp >= s.maxHp) u.job = null; } break; }
    case 'task': runTask(sim, u, j.task, dt); break;
  }
}
function swapLayer(sim: Sim, u: U, e: S, layer: 0 | 1): void { u.layer = layer; u.x = e.x + sim.rng.range(-0.4, 0.4); u.z = e.z + sim.rng.range(-0.4, 0.4); if (layer && !sim.terrain.tunnel[sim.nav.cell(u.x, u.z)]) sim.carve(e.x, e.z, 2); u.y = sim.floorY(u.x, u.z, layer); u.px = u.x; u.pz = u.z; u.py = u.y; sim.clearGoal(u); u.target = -1; sim.reserve(u, -1, -1); if (e.player < 0) { e.player = u.player; e.faction = u.faction; } sim.emit({ t: 'tunnelUse', structure: e.id, unit: u.id, enter: layer === 1 }); }
function reach(sim: Sim, u: U, s: S): boolean { const l = toLocal(s.x, s.z, s.yaw, u.x, u.z), d = Math.hypot(Math.max(0, Math.abs(l.x) - s.w / 2), Math.max(0, Math.abs(l.z) - s.d / 2)); if (d < 1.35) { sim.clearGoal(u); u.yaw = u.aimYaw = Math.atan2(s.z - u.z, s.x - u.x); return true; } const a = (u.id % 7) * 0.9, R = Math.max(s.w, s.d) / 2 + 0.7; if (!u.hasGoal) { const p = sim.nav.nearestFree(s.x + Math.cos(a) * R, s.z + Math.sin(a) * R, 0, 0, 6); if (!p) { u.job = null; return false; } sim.setGoal(u, p.x, p.z, true); if (Math.hypot(p.x - u.x, p.z - u.z) < 0.6) { sim.clearGoal(u); return d < 3; } } return false; }
function runTask(sim: Sim, u: U, k: Task, dt: number): void {
  const q = sim.squad(u.squad); if (k.done) { u.job = null; if (q) { q.tasks = q.tasks.filter(x => x !== k); if (!q.tasks.length && q.order === 'build') { q.order = 'idle'; u.sx = u.x; u.sz = u.z; u.hasStation = true; } } return; }
  if (u.target >= 0 && u.suppression > 0.35) { u.job = null; return; } const t = sim.time;
  if (k.kind === 'fort') { const s = sim.structure(k.sid); if (!s?.alive) { k.done = true; return; } if (!reach(sim, u, s)) return; u.wa = Anim.Build; u.status = 'building'; const w = FORT[s.type as FortType].work; { const o = s.built; s.built = Math.min(1, o + dt / w); if (o <= 0.5 && s.built > 0.5) sim.dirtyS(s); } s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.8 * dt / w); if (s.built >= 1) { k.done = true; sim.finishFort(s); sim.voice(u, 'built', 4); } return; }
  if (k.kind === 'trench') {
    const dig = sim.terrain.dig, n = sim.nav.n; while (k.cells.length && dig[k.cells[0]] >= 1) k.cells.shift(); if (!k.cells.length) { k.done = true; sim.voice(u, 'built', 4); return; }
    let b = -1, bd = 1e9; const lim = Math.min(k.cells.length, 9); for (let i = 0; i < lim; i++) { const c = k.cells[i]; if (dig[c] >= 1) continue; const d = Math.hypot(c % n + 0.5 - u.x, ((c / n) | 0) + 0.5 - u.z) + ((i + u.id) % 3) * 0.9; if (d < bd) { bd = d; b = c; } } if (b < 0) { k.cells = k.cells.filter(c => dig[c] < 1); return; }
    const x = b % n + 0.5, z = ((b / n) | 0) + 0.5, d = Math.hypot(x - u.x, z - u.z); if (d > 1.7) { sim.setGoal(u, x, z, true); if (!u.path && !u.wantPath) { k.cells = k.cells.filter(c => c !== b); } return; } sim.clearGoal(u); u.yaw = u.aimYaw = d > 0.3 ? Math.atan2(z - u.z, x - u.x) : u.yaw; u.wa = Anim.Dig; u.status = 'digging'; const o = dig[b]; dig[b] = Math.min(1, o + dt / (u.type === 'engineer' ? 1.35 : 2.6)); const i = b % n, jz = (b / n) | 0; if (Math.floor(o * 5) !== Math.floor(dig[b] * 5)) { sim.emit({ t: 'terrain', x0: i, z0: jz, x1: i, z1: jz, tunnel: false }); sim.emit({ t: 'dig', x, z, unit: u.id }); } if (dig[b] >= 1) { sim.dirtyNav(x, z, 1); if (sim.terrain.surface[b] === Surface.Grass || sim.terrain.surface[b] === Surface.Field) sim.terrain.surface[b] = Surface.Dirt; } return;
  }
  // tünel
  const sx = k.cells[0], sz = k.cells[1]; const d = Math.hypot(sx - u.x, sz - u.z); if (d > 2.6) { sim.setGoal(u, sx, sz, true); if (!u.path && !u.wantPath) k.done = true; return; } sim.clearGoal(u); u.wa = Anim.Dig; u.status = 'digging'; if (k.ci === 0 && k.progress === 0 && !sim.entrances().some(e => Math.hypot(e.x - sx, e.z - sz) < 4)) { const e = sim.addStructure('tunnel', sx, sz, 0, k.player, 1); sim.carve(e.x, e.z, 2); }
  k.progress += dt / 1.15; if (sim.tick % 12 === 0) sim.emit({ t: 'dig', x: u.x, z: u.z, unit: u.id }); while (k.progress >= 1 && k.ci < k.cells.length) { k.progress--; sim.carve(k.cells[k.ci], k.cells[k.ci + 1], 1); k.ci += 2; } if (k.ci >= k.cells.length) { k.done = true; const ex = k.cells[k.cells.length - 2], ez = k.cells[k.cells.length - 1]; if (!sim.entrances().some(e => Math.hypot(e.x - ex, e.z - ez) < 4)) { sim.carve(ex, ez, 2); const s = sim.addStructure('tunnel', ex, ez, 0, k.player, 1); s.revealed = false; sim.emit({ t: 'built', structure: s.id, player: k.player }); } sim.voice(u, 'built', 4); } void t;
}

// ------------------------------------------------------------------ ateş
function rocketAt(sim: Sim, u: U, x: number, y: number, z: number, tgt: number): void {
  const reb = u.faction === 'rebel', w = WEAPON[reb ? 'rpg' : 'atgm'], t = sim.time; u.rocketAt = t + sim.rng.range(...w.pause) + 1.2; u.act = Anim.CrouchAim; u.actUntil = t + (reb ? 0.9 : 1.5); u.yaw = u.aimYaw = Math.atan2(z - u.z, x - u.x); u.duck = false; u.stance = Stance.Crouch; sim.clearGoal(u); sim.voice(u, 'rpg', 5);
  u.actFn = () => { const o = tgt >= 0 ? sim.unit(tgt) : undefined; if (tgt >= 0 && (!o?.alive || !firePos(sim, u, o))) { u.rocketAt = sim.time + 1; return; } const tx = o?.x ?? x, tz = o?.z ?? z, ty = o ? o.y + 1.1 : y, d = Math.hypot(tx - u.x, tz - u.z); u.rockets--; u.lastShot = sim.time; const hit = sim.rng.chance(w.acc * (1.2 - 0.45 * d / w.range) * (1 - u.suppression * 0.4)); const e = hit ? 0 : 2.6, lead = o && reb ? d / w.speed! * o.speed * 0.7 : 0; const X = tx + (o ? Math.cos(o.yaw) * lead : 0) + sim.rng.gauss() * e, Z = tz + (o ? Math.sin(o.yaw) * lead : 0) + sim.rng.gauss() * e; sim.launch(reb ? 'rocket' : 'atgm', w.id, u.player, u.id, u.x + Math.cos(u.aimYaw) * 0.7, u.y + 1.35, u.z + Math.sin(u.aimYaw) * 0.7, X, hit ? ty : sim.terrain.heightAt(X, Z), Z, { homing: hit && !reb ? tgt : -1, direct: hit ? tgt : -1, arc: reb ? d * 0.02 : 1.2, size: 2.1, layer: u.layer }); };
}
function combat(sim: Sim, u: U, dt: number): void {
  const t = sim.time, rng = sim.rng, w = weaponOf(sim, u), nest = isNest(sim, u); if (u.wa !== -1 || u.dragging >= 0 || u.job?.k === 'flee' || u.owner >= 0) return; let tgt = u.target >= 0 ? sim.unit(u.target) : undefined; if (tgt && (!tgt.alive || tgt.downed)) { u.target = -1; tgt = undefined; }
  const supFire = !tgt && t - u.groundT < (u.type === 'mg' || nest ? 5 : 2.2) && u.garrison !== -2; const threat = t - u.threatT < 8; const moving = u.speed > 0.5 && u.garrison < 0;
  const ax = tgt ? tgt.x : supFire ? u.groundX : u.tx, az = tgt ? tgt.z : supFire ? u.groundZ : u.tz; if (tgt || supFire || (threat && !moving)) { const a = Math.atan2(az - u.z, ax - u.x); u.aimYaw = turnTo(u.aimYaw, a, 7 * dt); if (!moving) u.yaw = turnTo(u.yaw, a, 5 * dt); if (tgt) u.aimPitch = Math.atan2(sim.topY(tgt) - 0.4 - sim.eyeY(u), Math.max(1, D(u, tgt))); } else { u.aimYaw = turnTo(u.aimYaw, u.yaw, 5 * dt); u.aimPitch *= 0.9; }
  // siperden çıkıp girme döngüsü
  if ((tgt || supFire || threat) && !moving) { if (t > u.peekAt && u.burst <= 0) { u.duck = !u.duck; u.peekAt = t + (u.duck ? rng.range(0.4, 1.1) + u.suppression * 2.4 : rng.range(1.7, 3.6) * (1 - u.suppression * 0.5)); } } else if (!threat) u.duck = false;
  if (u.dive || u.suppression > 0.86) u.duck = true;
  if (!moving) { const trench = !u.layer && sim.terrain.dig[sim.nav.cell(u.x, u.z)] > 0.5; if (u.garrison >= 0) u.stance = u.duck ? Stance.Crouch : Stance.Stand; else if (u.duck) u.stance = u.cover > 0.45 && !u.dive ? Stance.Crouch : Stance.Prone; else if (tgt || supFire) u.stance = u.ps; else if (threat) u.stance = trench ? Stance.Crouch : u.suppression > 0.3 ? Stance.Prone : Stance.Crouch; else u.stance = t - u.threatT < 25 || u.hold ? Stance.Crouch : Stance.Stand; } else u.stance = u.crawl ? Stance.Prone : threat && !u.run ? Stance.Crouch : Stance.Stand;
  if (!tgt && !supFire) { if (u.scrape && !threat) { const k = sim.nav.cell(u.x, u.z), n = sim.nav.n; u.wa = Anim.Dig; u.status = 'digging'; const o = sim.terrain.dig[k]; sim.terrain.dig[k] = Math.min(1, o + dt / 11); if (Math.floor(o * 6) !== Math.floor(sim.terrain.dig[k] * 6)) { const i = k % n, j = (k / n) | 0; sim.emit({ t: 'terrain', x0: i, z0: j, x1: i, z1: j, tunnel: false }); sim.emit({ t: 'dig', x: u.x, z: u.z, unit: u.id }); } if (sim.terrain.dig[k] >= 1) { u.scrape = 0; sim.dirtyNav(u.x, u.z, 1); } } if (u.mag < w.mag * 0.4 && u.reload <= 0 && u.ammo > 0 && !nest) startReload(sim, u, w.reload); u.burst = 0; return; }
  if (u.reload > 0) return; if (u.mag <= 0) { if (u.ammo > 0 || nest) startReload(sim, u, w.reload); return; }
  if (tgt && u.type === 'at' && tgt.kind === 'vehicle' && u.rockets > 0) { const rw = WEAPON[u.faction === 'rebel' ? 'rpg' : 'atgm'], d = D(u, tgt); if (t > u.rocketAt && d > rw.min! && d < rw.range && !moving) { rocketAt(sim, u, tgt.x, tgt.y + 1.1, tgt.z, tgt.id); return; } }
  if (tgt?.kind === 'vehicle' && w.pen + 0.9 < VEHICLE[tgt.type as VehicleType].armor[1]) return; const blind = u.duck && u.suppression > 0.55 && u.cover > 0.4 && u.type !== 'marksman'; if (u.duck && !blind) return; if (tgt && D(u, tgt) > w.range) return;
  if (Math.abs(angDiff(u.aimYaw, Math.atan2(az - u.z, ax - u.x))) > 0.16) return; if (moving && u.type !== 'rifle' && u.type !== 'medic' && u.type !== 'engineer') return;
  if (tgt && t - u.noLosT > 0.9) return;
  if (t >= u.fireAt) {
    if (u.burst <= 0) u.burst = rng.int(w.burst[0], w.burst[1]); const human = sim.players[u.player].human; let acc = ACC * (1 + u.veterancy * 0.14) * (1 - u.suppression * 0.6) * (moving ? 0.35 : 1) * (blind ? 0.22 : 1) * (u.stance === Stance.Prone ? 1.15 : 1) * (nest ? 1.35 : u.type === 'mg' && u.stance !== Stance.Stand ? 1.2 : 1) * (u.faction === 'west' ? 1.11 : 1); if (!human) acc *= DIFF[sim.players[u.player].difficulty];
    const lx = u.lean ? -Math.sin(u.aimYaw) * u.lean * 0.7 : 0, lz = u.lean ? Math.cos(u.aimYaw) * u.lean * 0.7 : 0; if (tgt) sim.bullet(u, w, tgt, tgt.x, sim.topY(tgt) - 0.35, tgt.z, acc, lx, lz); else sim.bullet(u, w, null, u.groundX, 0, u.groundZ, acc, lx, lz); u.mag--; if (!nest) u.ammo = Math.max(0, u.ammo - 1); u.burst--; u.fireAt = t + (u.burst > 0 ? 1 / w.rof : rng.range(...w.pause) * (supFire && u.type !== 'mg' ? 1.8 : 1)); if (u.mag <= 0 && (u.ammo > 0 || nest)) startReload(sim, u, w.reload);
  }
}
function startReload(sim: Sim, u: U, s: number): void { u.reload = s * (1 - u.veterancy * 0.1); u.burst = 0; if (sim.rng.chance(0.25)) sim.voice(u, 'reload', 12); if (u.cover > 0.4) { u.duck = true; u.peekAt = sim.time + u.reload; } }

// ------------------------------------------------------------------ animasyon + durum
function setAnim(u: U, a: Anim): void { if (u.anim !== a) { u.anim = a; u.animTime = 0; } }
function animate(sim: Sim, u: U): void {
  const t = sim.time; if (u.act !== -1) { setAnim(u, u.act); if (u.act !== Anim.MortarFire) u.status = 'engaging'; return; } if (u.dragging >= 0) { setAnim(u, Anim.Drag); u.status = 'dragging'; return; } if (u.wa !== -1) { setAnim(u, u.wa); return; } if (u.owner >= 0) { setAnim(u, Anim.Operate); u.status = 'piloting'; u.stance = Stance.Crouch; return; }
  const st = u.stance, moving = u.speed > 0.35; if (u.type === 'mortar' && u.deployed > 0.5 && !moving) { setAnim(u, Anim.CrouchIdle); return; }
  if (moving) { setAnim(u, st === Stance.Prone ? Anim.Crawl : st === Stance.Crouch ? Anim.CrouchWalk : u.speed > 2.3 ? Anim.Run : Anim.Walk); if (u.job?.k !== 'loot' && u.status !== 'assaulting' && u.status !== 'toCover' && u.status !== 'retreating') u.status = u.job?.k === 'tunnel' && u.layer ? 'tunnel' : 'moving'; if (t > u.assT && u.status === 'assaulting') u.status = 'moving'; return; }
  const fire = u.target >= 0 || t - u.lastShot < 1.3;
  if (u.reload > 0) { setAnim(u, Anim.Reload); u.status = 'reloading'; return; }
  if (u.duck) { if (t - u.lastShot < 0.9 && u.suppression > 0.5 && u.cover > 0.4) setAnim(u, Anim.BlindFire); else setAnim(u, st === Stance.Prone ? Anim.ProneIdle : Anim.CrouchIdle); u.status = u.suppression > 0.55 ? 'suppressed' : 'inCover'; return; }
  if (fire) { setAnim(u, u.lean ? (u.lean < 0 ? Anim.LeanL : Anim.LeanR) : st === Stance.Prone ? Anim.ProneAim : st === Stance.Crouch ? Anim.CrouchAim : Anim.Aim); u.status = 'engaging'; return; }
  setAnim(u, st === Stance.Prone ? Anim.ProneIdle : st === Stance.Crouch ? (t - u.threatT < 8 ? Anim.CrouchAim : Anim.CrouchIdle) : t - u.threatT < 8 ? Anim.Aim : Anim.Idle); u.status = u.garrison >= 0 ? 'garrisoned' : u.cover > 0.45 ? 'inCover' : u.type === 'mortar' && u.deployed > 1 ? 'shelling' : 'idle';
}

// ================================================================== manga
export function updateSquad(sim: Sim, q: SQ): void {
  const t = sim.time, us: U[] = []; for (const i of q.members) { const u = sim.unit(i); if (u?.alive && !u.downed) us.push(u); } if (!us.length) return; if (us[0].kind !== 'soldier') { if (us[0].hasGoal === false && (q.order === 'move' || q.order === 'attackMove') && Math.hypot(us[0].x - q.ox, us[0].z - q.oz) < 6) { q.order = q.hold ? 'hold' : 'idle'; } return; }
  let contact = 0, supp = 0, arrived = 0, ex = 0, ez = 0; for (const u of us) { const o = u.target >= 0 ? sim.unit(u.target) : undefined; if (o) { contact++; ex += o.x; ez += o.z; } supp += u.suppression; if (!u.hasGoal && !u.job && Math.hypot(u.x - u.sx, u.z - u.sz) < 2.5) arrived++; } supp /= us.length; if (contact) { q.contactT = t; ex /= contact; ez /= contact; if (supp > 0.5) sim.voice(us[0], 'suppressed', 14); }
  if ((q.order === 'move' || q.order === 'attackMove' || q.order === 'retreat' || q.order === 'tunnel' || q.order === 'attack') && !contact && arrived >= us.length * 0.7 && t - q.contactT > 2) { q.order = q.hold ? 'hold' : 'idle'; q.attack = true; }
  if (q.order === 'garrison' && us.every(u => u.garrison >= 0 || !u.job)) { if (us.every(u => u.garrison < 0)) { q.order = 'idle'; q.garr = -1; } }
  // manevra: bir kısmı ateş desteği verirken diğerleri kanattan sıçrar
  if (contact && us.length >= 3 && t > q.assaultAt && !q.hold && q.attack && (q.order === 'attackMove' || q.order === 'attack' || (q.order === 'idle' && supp < 0.3)) && us[0].layer === 0) {
    q.assaultAt = t + sim.rng.range(4.5, 7.5); let foe = 0, fs = 0; sim.near(ex, ez, 16, o => { if (sim.hostile(o.player, q.player) && !o.downed && o.kind === 'soldier') { foe++; fs += o.suppression; } if (sim.hostile(o.player, q.player) && o.kind === 'vehicle') foe += 6; }, 0); let own = 0; sim.near(us[0].x, us[0].z, 18, o => { if (o.player === q.player && !o.downed) own += o.kind === 'vehicle' ? 5 : 1; }, 0); const edge = own * (1.1 - supp * 0.7) / Math.max(1, foe * (1.15 - fs / Math.max(1, foe) * 0.6));
    if (edge > 1.05 || (q.order !== 'idle' && edge > 0.75 && sim.rng.chance(0.35))) {
      q.stage ^= 1; const team = us.filter(u => u.flank === q.stage && u.garrison < 0 && u.type !== 'mg' && u.type !== 'marksman' && u.type !== 'mortar' && u.type !== 'droneop' && !u.job && u.suppression < 0.55); if (!team.length) return; let cx = 0, cz = 0; for (const u of team) { cx += u.x; cz += u.z; } cx /= team.length; cz /= team.length; const d = Math.hypot(ex - cx, ez - cz), a = Math.atan2(ez - cz, ex - cx); if (d < 6) return; const side = sim.rng.chance(0.5) ? 1 : -1, st = Math.min(d - 4, 11), fa = a + side * (d > 14 ? 0.62 : 0.4), gx = cx + Math.cos(fa) * st, gz = cz + Math.sin(fa) * st;
      for (const u of team) { const save = { x: u.x, z: u.z }; const ox = u.x, oz = u.z; u.x = gx; u.z = gz; const c = findCover(sim, u, ex, ez, 6, gx, gz, false); u.x = ox; u.z = oz; void save; const p = c ?? sim.nav.nearestFree(gx + sim.rng.range(-2.5, 2.5), gz + sim.rng.range(-2.5, 2.5)); if (!p) continue; goCover(sim, u, p); u.assT = t + Math.min(5, Math.hypot(p.x - u.x, p.z - u.z) / 3.6 + 0.3); u.coverAt = u.assT; u.duck = false; u.status = 'assaulting'; u.sx = p.x; u.sz = p.z; } sim.voice(team[0], 'attack', 8);
    }
  }
  // temas bitti: asıl hedefe devam
  if (!contact && t - q.contactT > 3.5 && (q.order === 'attackMove' || q.order === 'attack')) { if (us.some(u => Math.hypot(u.sx - q.ox, u.sz - q.oz) > 12)) sim.assignStations(q, us, q.ox, q.oz, q.yaw); }
  // ağır kayıp: yakın sipere geri çekil
  if (contact && supp > 0.68 && t > q.retreatT && !q.hold && us.length <= 2 && q.order !== 'retreat') { q.retreatT = t + 14; for (const u of us) { if (u.garrison >= 0) continue; const a = Math.atan2(u.z - ez, u.x - ex), ox = u.x, oz = u.z; u.x += Math.cos(a) * 9; u.z += Math.sin(a) * 9; const c = findCover(sim, u, ex, ez, 7, u.x, u.z, false); u.x = ox; u.z = oz; if (c) { goCover(sim, u, c); u.assT = t + 3.5; u.sx = c.x; u.sz = c.z; u.status = 'retreating'; } } sim.voice(us[0], 'retreat', 8); }
}
