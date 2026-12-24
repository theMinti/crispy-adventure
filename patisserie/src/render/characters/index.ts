import * as THREE from 'three'; import { CASE, DOOR, QUEUE, SEATS, STREET_SPAWN } from '../../core/layout'; import type { CustomerSpec } from '../../core/types'; import { clamp, damp, smooth } from '../../core/rng'; import type { CustomerAct, CustomersModule } from '../contracts'; import type { Ctx } from '../shared/env';
import { Figure, applyStyle, FACES, type Mood } from './rig'; import { makeStyle } from './style'; import { buildFigure, dims } from './figure'; import { dollMaterial, dollUniforms } from './material';
export { Figure, FACES, makeStyle }; export type { Mood };
/** Arayüz küçük resmi için büst: hafif gülümseyen, +z'ye bakan. thumb(p, 192, { yaw: 0.25, pitch: 0.05, pad: 0.8 }) */
export function createPortrait(spec: CustomerSpec): THREE.Object3D { const s = makeStyle(spec), D = dims(s), u = dollUniforms(); applyStyle(u, s, D); const g = buildFigure(s, D, true); g.computeBoundingBox(); const y = g.boundingBox!.min.y; g.translate(0, 0, 0); const m = new THREE.Mesh(g, dollMaterial(u)); m.position.y = -y; const o = new THREE.Group(); o.add(m); o.userData.dispose = () => { g.dispose(); (m.material as THREE.Material).dispose(); }; return o; }
interface C { id: number; F: Figure; pos: THREE.Vector3; yaw: number; yawT: number; path: THREE.Vector3[]; after: CustomerAct; seat: number; seated: boolean; sitGoal: number; street: number; hidden: boolean; lookT: number; look: THREE.Vector3; glance: number; mood: number; push: number; arrive: number; pendAct: CustomerAct | null; head: THREE.Vector3; surprised: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), EXIT_X = DOOR[0] + 0.28, IN_X = DOOR[0] - 0.22, WALK_Z = 7.5;
export function createCustomers(): CustomersModule {
  const group = new THREE.Group(); group.name = 'customers'; const M = new Map<number, C>(), tmp = V(), tmp2 = V(), cam = V(0, 1.7, -0.35); let door = 0, compiled = false;
  const inside = (p: THREE.Vector3) => p.z < DOOR[2] - 0.15;
  /** kapıdan içeri / dışarı yol noktaları; masalar x>2.2 z>3.4, tezgâh z<1.7 */
  const wayIn = (c: C, to: THREE.Vector3) => { const w: THREE.Vector3[] = []; if (!inside(c.pos)) { w.push(V(IN_X, 0, WALK_Z - 0.2), V(IN_X, 0, 6.35), V(IN_X, 0, 5.35)); } w.push(...route(inside(c.pos) ? c.pos : V(IN_X, 0, 5.35), to)); return w; };
  const route = (a: THREE.Vector3, to: THREE.Vector3) => { const w: THREE.Vector3[] = []; if (to.z > 5.2 || a.z > 4.6) { const z = 3.75; if (Math.abs(to.x - a.x) > 0.7) w.push(V((a.x + to.x) / 2, 0, Math.max(z, Math.min(4.2, (a.z + to.z) / 2 + 0.3)))); } w.push(to.clone()); return w; };
  const seatApproach = (i: number) => { const s = SEATS[i], back = s.p[2] < 4.5; return [V(1.75, 0, back ? 3.5 : 4.575), V(s.p[0] - (s.p[0] > 3 ? 0 : 0), 0, back ? 3.5 : 4.575)]; };
  const stand = (c: C) => { if (c.seated) { c.seated = false; c.sitGoal = 0; } };
  const go = (c: C, w: THREE.Vector3[], after: CustomerAct) => { c.path = w; c.after = after; };
  const freeSeat = () => { for (let i = 0; i < SEATS.length; i++) if (![...M.values()].some(c => c.seat === i)) return i; return 0; };
  const m: CustomersModule = {
    group,
    init(ctx: Ctx) { if (compiled) return; compiled = true; /* ilk müşteride takılma olmasın */ try { const F = new Figure({ seed: 1, name: '', kind: 'adult', mood: 0.7 }); void ctx.renderer.compileAsync?.(F.root, ctx.camera, ctx.scene).catch(() => {}).finally(() => F.dispose()); } catch { /* yok say */ } },
    spawn(id, spec) { if (M.has(id)) m.remove(id); const F = new Figure(spec), street = spec.seed % 2, p = STREET_SPAWN[street], z = clamp(p[2], 7.2, 7.8); const c: C = { id, F, pos: V(p[0], 0, z), yaw: street ? -Math.PI / 2 : Math.PI / 2, yawT: street ? -Math.PI / 2 : Math.PI / 2, path: [], after: 'wait', seat: -1, seated: false, sitGoal: 0, street, hidden: false, lookT: 0, look: V(), glance: 0, mood: spec.mood, push: 0, arrive: 0, pendAct: null, head: V(), surprised: 0 }; F.root.position.copy(c.pos); F.root.rotation.y = c.yaw; F.root.userData.customer = id; group.add(F.root); M.set(id, c); },
    act(id, act, slot) {
      const c = M.get(id); if (!c) return; const at = (i: number) => V(...QUEUE[((i % QUEUE.length) + QUEUE.length) % QUEUE.length]);
      if (act === 'enter' || act === 'queue') { stand(c); c.seat = -1; c.F.mood = null; const q = at(slot ?? 0); if (c.pos.distanceTo(q) > 0.06) go(c, wayIn(c, q), 'wait'); else { c.path = []; c.F.setAct('queue'); } c.pendAct = null; c.F.setAct(c.path.length ? 'enter' : 'wait'); return; }
      if (act === 'leave') { stand(c); c.F.mood = c.F.act === 'sad' || c.F.act === 'impatient' ? 'sad' : c.F.act === 'happy' ? 'smile' : c.F.mood ?? (c.mood < 0.3 ? 'neutral' : 'smile'); c.F.setAct('leave'); c.pendAct = null; const w: THREE.Vector3[] = []; if (c.seat >= 0) w.push(...seatApproach(c.seat).reverse()); c.seat = -1; if (inside(c.pos)) { const a = w[w.length - 1] ?? c.pos; if (!w.length && a.z < 3.4) w.push(V(a.x + (EXIT_X - a.x) * 0.25, 0, Math.max(a.z + 0.75, 3.55))); w.push(V(EXIT_X, 0, 5.3), V(EXIT_X, 0, 6.35), V(EXIT_X, 0, WALK_Z - 0.35)); } const s = STREET_SPAWN[c.street]; w.push(V(s[0], 0, clamp(s[2], 7.2, 7.8))); go(c, w, 'leave'); return; }
      if (act === 'sit' || act === 'eat') { if (c.seated && (slot === undefined || slot === c.seat)) { c.F.setAct(act); return; } const i = slot === undefined ? (c.seat >= 0 ? c.seat : freeSeat()) : ((slot % SEATS.length) + SEATS.length) % SEATS.length; if (c.seat === i && c.path.length) { c.pendAct = act; return; } const out0 = c.seated && c.seat >= 0 ? seatApproach(c.seat).reverse() : []; stand(c); c.seat = i; c.pendAct = act; c.F.mood = null; const ap = seatApproach(i), w = inside(c.pos) ? [...out0] : wayIn(c, V(-1.6, 0, 4.2)); go(c, [...w, ...ap], act); c.F.setAct('enter'); return; }
      // yerinde: talk, wait, impatient, happy, sad (otururken de olur)
      c.F.mood = null; if (slot !== undefined && !c.seated && c.pos.distanceTo(at(slot)) > 0.06) { go(c, wayIn(c, at(slot)), act); c.F.setAct('enter'); return; } if (c.path.length) { c.after = act; return; } c.F.setAct(act);
    },
    give(id, o) { M.get(id)?.F.setCarry(o); },
    head(id) { const c = M.get(id); return c && !c.hidden ? c.F.headTop(c.head) : null; },
    pick(r) { let best: number | null = null, bd = Infinity; for (const [id, c] of M) { if (c.hidden) continue; tmp.copy(c.pos).y = 0.3; tmp2.copy(c.pos).y = c.F.style.H - 0.12; const p = V(), d2 = r.ray.distanceSqToSegment(tmp, tmp2, p); if (d2 < 0.045) { const d = p.distanceTo(r.ray.origin); if (d < bd) { bd = d; best = id; } } } return best; },
    remove(id) { const c = M.get(id); if (!c) return; c.F.setCarry(null); group.remove(c.F.root); c.F.dispose(); M.delete(id); },
    doorOpen: () => door,
    update(ctx) {
      const dt = Math.min(ctx.dt, 0.1); cam.setFromMatrixPosition(ctx.camera.matrixWorld); let near = 0;
      for (const c of M.values()) {
        if (c.hidden) continue; const F = c.F, s = F.style; let v = 0;
        if (c.path.length && F.sit < 0.08) {
          const g = c.path[0], last = c.path.length === 1, dx = g.x - c.pos.x, dz = g.z - c.pos.z, d = Math.hypot(dx, dz), max = s.kind === 'elder' ? 0.72 : s.kind === 'child' ? 1.05 : s.kind === 'courier' ? 1.45 : 1.18;
          v = max * (last && c.after !== 'leave' ? clamp(d * 2.2 + 0.12, 0, 1) : 1); let ux = d > 1e-4 ? dx / d : 0, uz = d > 1e-4 ? dz / d : 0; const face = Math.cos(wrap(Math.atan2(ux, uz) - c.yaw)); v *= clamp(0.25 + 0.75 * face, 0.12, 1);
          // önündekinden yana kaç, sıkışınca yavaşla
          let push = 0; for (const o of M.values()) { if (o === c || o.hidden) continue; const ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, D = Math.hypot(ox, oz); if (D > 0.95 || D < 1e-3) continue; const fwd = (ox * ux + oz * uz) / D; if (fwd < 0.1) continue; const side = ox * uz - oz * ux; push += (side > 0 ? -1 : 1) * smooth(0.95, 0.45, D) * fwd; if (o.path.length && o.id < c.id && D < 0.6) v *= 0.45; } c.push = damp(c.push, clamp(push, -1, 1) * (last ? smooth(0.1, 0.6, d) : 1), 6, dt); const sx = uz * c.push * 0.75, sz = -ux * c.push * 0.75;
          const step = Math.min(v * dt, last ? d : 9); c.pos.x += (ux + sx) * step; c.pos.z += (uz + sz) * step; if (inside(c.pos)) { c.pos.x = clamp(c.pos.x, -4.15, 4.15); c.pos.z = Math.max(c.pos.z, 2.1); } c.yawT = Math.atan2(ux + sx, uz + sz);
          if (d < (last ? 0.035 : 0.28)) { c.path.shift(); if (!c.path.length) { if (c.after === 'leave') { c.hidden = true; F.root.visible = false; continue; } if (c.seat >= 0) { c.seated = true; c.sitGoal = 1; F.setAct(c.pendAct ?? 'sit'); } else { F.setAct(c.after); if (c.after === 'wait') c.surprised = 1.1; } } }
        }
        F.speed = damp(F.speed, v, 8, dt); F.walk = damp(F.walk, v > 0.05 ? 1 : 0, 9, dt); F.sit = clamp(F.sit + (c.sitGoal > F.sit ? dt / 0.95 : c.sitGoal < F.sit ? -dt / 0.8 : 0), 0, 1); const st = F.sit * F.sit * (3 - 2 * F.sit);
        if (c.seated) { const S = SEATS[c.seat], ap = seatApproach(c.seat)[1]; c.pos.set(ap.x + (S.p[0] - ap.x) * st, 0, ap.z + (S.p[2] - ap.z) * st); c.yawT = S.yaw; } else if (F.sit > 0.001 && c.path.length) { const g = c.path[0]; c.pos.x = damp(c.pos.x, g.x, 4, dt); c.pos.z = damp(c.pos.z, g.z, 4, dt); } else if (!c.path.length) { tmp.copy(cam); c.yawT = Math.PI + clamp(wrap(Math.atan2(tmp.x - c.pos.x, tmp.z - c.pos.z) - Math.PI), -0.4, 0.4) * 0.55; }
        c.yaw += wrap(c.yawT - c.yaw) * (1 - Math.exp(-(c.path.length ? 5.5 : 4.2) * dt)); F.root.position.copy(c.pos); F.root.rotation.y = c.yaw;
        // bakış hedefi
        if ((c.lookT -= dt) < 0) { c.lookT = 1.4 + F.rnd() * 2.6; c.glance = F.rnd(); } const A = F.act, L = c.look, camNear = cam.z < 2 && cam.z > -1.5 && Math.abs(cam.x) < 3;
        if (c.path.length) { const g = c.path[Math.min(1, c.path.length - 1)]; L.set(g.x, 1.25, g.z); if (inside(c.pos) && c.glance > 0.5) L.set((CASE.x0 + CASE.x1) / 2, 0.8, CASE.z1); if (A === 'leave' && inside(c.pos) && c.glance > 0.75) L.copy(cam); }
        else if (c.seated) { const S = SEATS[c.seat], tx = 3.2, tz = S.p[2]; if (A === 'eat') L.set(tx, 0.78, tz); else if (c.glance < 0.35 && camNear) L.copy(cam); else L.set(tx + (S.p[0] < 3 ? 0.6 : -0.6), c.glance < 0.7 ? 1.2 : 0.8, tz + (c.glance - 0.5) * 0.8); }
        else if (A === 'talk' || A === 'happy' || (A === 'impatient' && (F.t % 6.4) / 6.4 > 0.5)) { if (camNear || A === 'talk') L.copy(cam); else L.set(c.pos.x, 1.5, 0); }
        else if (A === 'impatient') { F.bones[7].getWorldPosition(L); L.z -= 0.12; L.y -= 0.06; } else if (A === 'sad') { if (c.glance < 0.4) L.copy(cam); else L.set(c.pos.x + 0.35, 0.6, 1.5); }
        else if (c.glance < 0.42) L.copy(cam); else if (c.glance < 0.85) L.set(CASE.x0 + 0.4 + c.glance * 1.8, 0.75, CASE.z1); else L.set(c.pos.x + (c.glance > 0.92 ? 1.8 : -1.6), 2.2, 0); F.look.copy(L);
        if (c.surprised > 0) { c.surprised -= dt; if (F.act === 'wait') { F.mood = 'wonder'; if (c.surprised <= 0) F.mood = null; } } F.calm = ctx.time; F.update(dt); near = Math.max(near, smooth(1.55, 0.75, Math.hypot(c.pos.x - DOOR[0], (c.pos.z - DOOR[2]) * 0.85)));
      }
      door = damp(door, near, near > door ? 7 : 3, dt); if (door < 0.002) door = 0;
    },
  };
  return m;
}
