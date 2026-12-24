// ?m=row (10 kişi) | faces (ifadeler) | shop (st=shop ile) | walk | seat | bust     &s=ilk tohum
import * as THREE from 'three'; import { studio, q, qn } from './harness'; import { createCustomers, createPortrait, Figure, FACES, type Mood } from '../render/characters'; import { CASE, COUNTER, SEATS } from '../core/layout'; import type { CustomerSpec } from '../core/types';
const m = q.get('m') ?? 'row', s0 = qn('s', 1), KINDS: CustomerSpec['kind'][] = ['adult', 'adult', 'elder', 'adult', 'child', 'adult', 'courier', 'adult', 'elder', 'child'], spec = (i: number): CustomerSpec => ({ seed: s0 + i, name: 'x', kind: KINDS[i % 10], mood: 0.7 });
const LS = (i: number): CustomerSpec => { const [k, sd] = ((q.get('list') ?? '').split(',')[i] ?? '').split(':'); return sd ? { ...spec(i), kind: k as CustomerSpec['kind'], seed: +sd } : spec(i); };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const V: Record<string, object> = { row: { look: [0, 0.86, 0], dist: 6.4, yaw: 0, pitch: 0.06, fov: 24 }, faces: { look: [0, 1.52, 0], dist: 3.0, yaw: 0, pitch: 0.02, fov: 24 }, walk: { look: [0, 0.8, 0], dist: 5.4, yaw: 1.0, pitch: 0.12, fov: 26 }, seat: { look: [3.2, 0.75, 4.5], dist: 4.4, yaw: 3.7, pitch: 0.42, fov: 32 }, bust: { look: [0, 0.62, 0], dist: 2.6, yaw: 0.2, pitch: 0.05, fov: 32 } };
studio({ ...(V[m] ?? {}), build(ctx) {
  const S = ctx.scene; let tris = 0; const figs: Figure[] = [];
  if (m === 'bust') { for (let i = 0; i < 10; i++) { const p = createPortrait(LS(i)); p.position.set((i % 5 - 2) * 0.5, i < 5 ? 0.62 : 0.04, 0); S.add(p); } return; }
  if (m === 'row' || m === 'faces' || m === 'walk') {
    const M = Object.keys(FACES) as Mood[], n = m === 'row' ? 10 : m === 'faces' ? 9 : 4;
    for (let i = 0; i < n; i++) { const F = new Figure(m === 'faces' ? { ...spec(i), kind: i === 4 ? 'elder' : 'adult' } : spec(i)); if (m === 'faces') { F.mood = M[i]; F.root.scale.setScalar(1.7 / F.style.H); } F.root.position.x = m === 'faces' ? ((i % 5) - (i < 5 ? 2 : 1.5)) * 0.44 : m === 'row' ? (i - 4.5) * 0.52 : 0; if (m === 'faces') { F.root.position.y = i < 5 ? 0.24 : -0.34; F.root.position.z = i < 5 ? 0 : 0.35; } if (m === 'walk') { F.root.position.z = (i - 1.5) * 1.0; F.root.rotation.y = 0; F.phase = i * 0.25; F.speed = 1.1; F.walk = 1; } S.add(F.root); figs.push(F); tris = Math.max(tris, F.mesh.geometry.index!.count / 3); }
    (window as any).__tris = tris; console.warn('max tris', tris, figs.map(f => `${f.spec.seed}:${f.style.hair}/${f.style.hat}/${f.style.top}`).join(' '));
    return c => { for (const F of figs) { F.look.copy(c.camera.position); if (m !== 'walk') F.look.x = F.root.position.x * 0.5 + c.camera.position.x * 0.5; F.update(c.dt); } };
  }
  const C = createCustomers(); S.add(C.group); S.add(box(12, 0.02, 14, 0, -0.01, 3, '#dfe5da'), box(5.4, COUNTER.y, 0.7, 0, COUNTER.y / 2, 1.3, '#a9cda4'), box(2.6, CASE.y1 - COUNTER.y, 0.7, 1.4, (CASE.y1 + COUNTER.y) / 2, 1.3, '#cfe3dd'), box(9, 3.2, 0.1, 0, 1.6, 6.1, '#f3e8d4'));
  if (m === 'seat') { for (const z of [4.0, 5.15]) S.add(box(0.7, 0.03, 0.7, 3.2, 0.74, z, '#fff')); for (const s of SEATS) S.add(box(0.4, 0.04, 0.4, s.p[0], 0.44, s.p[2], '#b98552')); for (let i = 0; i < 4; i++) { C.spawn(i, spec(i + 2), 'dinein'); C.act(i, i % 2 ? 'eat' : 'sit', i); } return c => C.update(c); }
  // dükkân: 5 kişi sırada, ilki konuşuyor
  const acts = (q.get('acts') ?? 'talk,impatient,happy,wait,sad').split(','); for (let i = 0; i < 5; i++) { C.spawn(i, LS(i), 'takeaway'); C.act(i, 'enter', i); }
  let t = 0, set = false; const g = q.has('give'); return c => { t += c.dt; if (t > 16 && !set) { set = true; acts.forEach((a, i) => C.act(i, a as never)); if (g) { const o = box(0.26, 0.16, 0.26, -1.45, 1.1, 1.3, '#f4d9d4'); S.add(o); C.give(0, o); } } C.update(c); };
} });
