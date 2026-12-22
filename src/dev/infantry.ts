// Piyade tezgâhı.  ?mode=looks | anims | squad | fall    (&a0=0&n=15: anims sayfası; &mz: namlu işaretleri; &role=at&tube: omuzda boru; &back: arkadan; &role=&fac= anims için)
//  looks: 3 satır (west, east, rebel) × 8 sütun (rifle, mg, at, marksman, medic, engineer, droneop, mortar)
//  anims: Anim enum sırasıyla, satır başına 5: Idle Walk Run CrouchIdle CrouchWalk | ProneIdle Crawl Aim CrouchAim ProneAim | LeanL LeanR Reload Throw Dig |
//         Build(çekiç) Heal Drag Dragged Downed | Dead0 Dead1 Dead2 Dead3 Operate | MortarFire Pickup BlindFire Build(torba) Reload(yat)
//  squad: oyun kamerası uzaklığında üç gruptan karışık sahne; fall: düşüş animasyonunun kareleri
import * as THREE from 'three';
import { harness } from './harness'; import { mockMap, mockSim, mockUnit } from './mock';
import { Anim, Stance, type FactionId, type Role, type Unit } from '../core/types';
import { InfantryRenderer } from '../render/infantry'; import type { RenderModule } from '../render/shared/env';
const q = new URLSearchParams(location.search), mode = q.get('mode') ?? 'looks', back = q.has('back');
const roles: Role[] = ['rifle', 'mg', 'at', 'marksman', 'medic', 'engineer', 'droneop', 'mortar'], facs: FactionId[] = ['west', 'east', 'rebel'];
const map = mockMap(96); if (mode !== 'squad') { map.height.fill(0); map.dig.fill(0); } const sim = mockSim(map, false); sim.structures.length = 0; const U = sim.units, mod = new InfantryRenderer();
const sold = (type: Role, faction: FactionId, x: number, z: number, o: Partial<Unit> = {}) => { const u = mockUnit({ kind: 'soldier', type, faction, x, z, y: sim.terrain.heightAt(x, z), ...o }); U.push(u); return u; };
const step = (dt: number) => { // yerinde koşu bandı: konum sabit, hız vektörü px farkıyla verilir
  sim.time += dt; sim.tick++; for (const u of U) { u.animTime += dt; const v = u.anim === Anim.Drag ? -u.speed : u.anim === Anim.Dragged ? -u.speed : u.speed; u.px = u.x - Math.cos(u.yaw) * v * 0.05; u.pz = u.z - Math.sin(u.yaw) * v * 0.05; if (fire.has(u) && sim.time - u.lastShot > (u.type === 'marksman' ? 1.1 : 0.14)) u.lastShot = sim.time; }
};
const fire = new Set<Unit>(); let look: [number, number, number] = [48, 0.9, 48], dist = 24, camYaw = Math.PI / 2, pitch = 0.32;
const SP: Partial<Record<Anim, number>> = { [Anim.Walk]: 1.5, [Anim.Run]: 3.3, [Anim.CrouchWalk]: 1.6, [Anim.Crawl]: 0.7, [Anim.Drag]: 1.1, [Anim.Dragged]: 1.1 };
const ST: Partial<Record<Anim, Stance>> = { [Anim.CrouchIdle]: 1, [Anim.CrouchWalk]: 1, [Anim.CrouchAim]: 1, [Anim.ProneIdle]: 2, [Anim.Crawl]: 2, [Anim.ProneAim]: 2, [Anim.BlindFire]: 1, [Anim.LeanL]: 0, [Anim.LeanR]: 0 };
const pose = (u: Unit, a: Anim, o: Partial<Unit> = {}) => { u.anim = a; u.speed = SP[a] ?? 0; u.stance = ST[a] ?? 0; u.downed = a === Anim.Downed || a === Anim.Dragged; if (a === Anim.Dead) u.alive = false; Object.assign(u, o); if (o.yaw !== undefined && o.aimYaw === undefined) u.aimYaw = u.yaw; u.pyaw = u.yaw; u.paimYaw = u.aimYaw; };
if (mode === 'looks') {
  facs.forEach((f, j) => roles.forEach((r, i) => { const u = sold(r, f, 48 + (i - 3.5) * 1.5, 48 + (j - 1) * 2.1, { seed: +(q.get('seed') ?? 0) / 10 + 0.07 + i * 0.11 + j * 0.031, veterancy: i % 4 }); pose(u, Anim.Idle, { yaw: (back ? -1 : 1) * (Math.PI / 2 - 0.35), aimYaw: (back ? -1 : 1) * (Math.PI / 2 - 0.35) }); }));
  dist = 21; pitch = 0.5; look = [48, 0.7, 48];
} else if (mode === 'anims') {
  const role = (q.get('role') ?? 'rifle') as Role, fac = (q.get('fac') ?? 'west') as FactionId, W = 2.7, y0 = q.has('face') ? +q.get('face')! : back ? -Math.PI / 2 - 0.6 : 0.55;
  const list: [Anim, Partial<Unit>?][] = [[Anim.Idle], [Anim.Walk], [Anim.Run], [Anim.CrouchIdle], [Anim.CrouchWalk], [Anim.ProneIdle], [Anim.Crawl], [Anim.Aim, { aimYaw: y0 + 0.7, aimPitch: 0.1 }], [Anim.CrouchAim], [Anim.ProneAim], [Anim.LeanL], [Anim.LeanR], [Anim.Reload], [Anim.Throw], [Anim.Dig],
    [Anim.Build, { seed: 0.2 }], [Anim.Heal], [Anim.Drag], [Anim.Dragged], [Anim.Downed], [Anim.Dead, { deathVariant: 0, deathDir: y0 + Math.PI }], [Anim.Dead, { deathVariant: 1, deathDir: y0 }], [Anim.Dead, { deathVariant: 2, deathDir: y0 + Math.PI / 2 }], [Anim.Dead, { deathVariant: 3, deathDir: y0 + Math.PI }], [Anim.Operate], [Anim.MortarFire], [Anim.Pickup], [Anim.BlindFire], [Anim.Build, { seed: 0.8 }], [Anim.Reload, { stance: 2 }]];
  const a0 = +(q.get('a0') ?? 0), n = +(q.get('n') ?? 15), page = list.slice(a0, a0 + n); const T = +(q.get('t') ?? 0.5);
  page.forEach(([a, o], k) => { const c = k % 5, r = Math.floor(k / 5), R: Role = a === Anim.Operate ? 'droneop' : a === Anim.MortarFire ? 'mortar' : a === Anim.Heal ? 'medic' : a === Anim.Dig || a === Anim.Build ? 'engineer' : a === Anim.ProneAim ? 'mg' : role; const u = sold(R, fac, 48 + (c - 2) * W, 48 + (n <= 5 ? 0 : r - 1) * W * 1.12, { seed: 0.13 + k * 0.057 });
    pose(u, a, { yaw: y0, ...o }); if ([Anim.Aim, Anim.CrouchAim, Anim.ProneAim, Anim.LeanL, Anim.LeanR, Anim.BlindFire].includes(a)) fire.add(u); if (q.has('supp')) u.suppression = 1; if (q.has('tube')) { u.weapon = 'atgm'; u.rockets = 1; fire.delete(u); } if (a === Anim.Pickup) u.animTime = 0.45 - T; if (a === Anim.Throw) u.animTime = +(q.get('th') ?? 0.7) - T; if (a === Anim.Reload) u.animTime = 0.55 - T + 2.4 * 2; if (a === Anim.Dead) u.animTime = 5; if (a === Anim.MortarFire) u.lastShot = T - 1.9; });
  // sürükleyen + sürüklenen gerçek eş
  const dr = U.find(u => u.anim === Anim.Drag), dd = U.find(u => u.anim === Anim.Dragged); if (dr && dd) { dd.x = dr.x + Math.cos(dr.yaw) * 1.05; dd.z = dr.z + Math.sin(dr.yaw) * 1.05; dd.yaw = dd.pyaw = dr.yaw; dr.dragging = dd.id; dd.draggedBy = dr.id; }
  dist = 25; pitch = 0.55; look = [48, 0.5, 48];
} else if (mode === 'fall') { // satır = varyant, sütun = ölümden sonra geçen süre
  const T = 1.2; for (let v = 0; v < 4; v++) for (let c = 0; c < 6; c++) { const u = sold('rifle', facs[v % 3], 48 + (c - 2.5) * 2.4, 48 + (v - 1.5) * 2.2, { seed: 0.3 + v * 0.1 }); pose(u, Anim.Run, { yaw: 0.4 }); (u as any).dieAt = T - [0.05, 0.2, 0.35, 0.5, 0.65, 1.0][c]; u.deathVariant = v; u.deathDir = 0.4 + [Math.PI, 0, Math.PI / 2, Math.PI * 0.8][v]; }
  dist = 25; pitch = 0.6; look = [48, 0.5, 48];
} else {
  const N = 96; let k = 0; const mix: [Anim, Role][] = [[Anim.Run, 'rifle'], [Anim.Aim, 'rifle'], [Anim.ProneAim, 'mg'], [Anim.CrouchAim, 'at'], [Anim.Walk, 'medic'], [Anim.Run, 'mortar'], [Anim.CrouchAim, 'marksman'], [Anim.Dig, 'engineer'], [Anim.Operate, 'droneop'], [Anim.Run, 'at'], [Anim.Walk, 'mg'], [Anim.Dead, 'rifle'], [Anim.Downed, 'rifle'], [Anim.Heal, 'medic'], [Anim.MortarFire, 'mortar'], [Anim.CrouchWalk, 'rifle']];
  const reps = +(q.get('reps') ?? 1); facs.forEach((f, j) => { for (let r = 0; r < reps; r++) mix.forEach(([a, ro], i) => { k++; const x = N / 2 + (i % 8 - 3.5) * 2.6 + Math.sin(k * 7.1) * 0.8, z = N / 2 + (j - 1) * 6.5 + Math.floor(i / 8) * 2.8 + Math.cos(k * 3.3) * 0.7 + r * 13 * (r & 1 ? 1 : -1); const u = sold(ro, f, x, z, { seed: (k * 0.618) % 1 }); pose(u, a, { yaw: -0.4 + Math.sin(k) * 0.5, deathVariant: i % 4, deathDir: k }); if ([Anim.Aim, Anim.CrouchAim, Anim.ProneAim].includes(a)) fire.add(u); if (a === Anim.Dead) u.animTime = 4; }); });
  dist = 62; camYaw = Math.PI / 4; pitch = 0.84; look = [48, sim.terrain.heightAt(48, 48), 48];
}
sim.step = dt => { step(dt); if (mode === 'fall') for (const u of U) if (u.alive && sim.time >= (u as any).dieAt) { u.alive = false; u.anim = Anim.Dead; u.animTime = 0; u.speed = 0; } };
// &mz: muzzleWorld'ün verdiği noktalara mor küre (namlu ucuna oturmalı)
const mk = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff20ff }), 64), mv = new THREE.Vector3(), mm = new THREE.Matrix4(); mk.frustumCulled = false;
const marks: RenderModule = { init: sc => { sc.add(mk); }, update: () => { let n = 0; for (const u of U) if (u.alive && n < 64 && mod.muzzleWorld(u.id, mv)) mk.setMatrixAt(n++, mm.makeTranslation(mv.x, mv.y, mv.z)); mk.count = n; mk.instanceMatrix.needsUpdate = true; }, dispose: () => { mk.removeFromParent(); } };
const h = await harness({ modules: q.has('mz') ? [mod, marks] : [mod], sim, look, dist, yaw: camYaw, pitch, onFrame: () => { (window as any).__ms ??= []; } });
h.scene.background = new THREE.Color(0x9aa0a3); (window as any).__mod = mod;
if (q.has('bench')) { // CPU süresi: 150 canlı + 120 ceset
  U.length = 0; for (let i = 0; i < 150; i++) { const a = i % 20, u = sold(roles[i % 8], facs[i % 3], 30 + i % 15 * 2, 30 + Math.floor(i / 15) * 3, { seed: i / 150 }); pose(u, a); } for (let i = 0; i < 120; i++) { const u = sold('rifle', facs[i % 3], 30 + i % 15 * 2, 60 + Math.floor(i / 15) * 2); pose(u, Anim.Dead, { deathVariant: i & 3 }); }
  h.ctx.viewRadius = 80; const go = (n: number) => { const t = performance.now(); for (let i = 0; i < n; i++) { step(0.016); h.ctx.time = sim.time; h.ctx.simDt = h.ctx.dt = 0.016; mod.update(h.ctx); } return (performance.now() - t) / n; }; go(200); { const m2 = new InfantryRenderer(), t = performance.now(); m2.init(new THREE.Scene(), map, sim); console.warn('init ms (3 grup)', (performance.now() - t).toFixed(0)); m2.dispose(); } console.warn('bench ms/kare', go(400).toFixed(3), JSON.stringify(mod.stats));
}
