// Tahkimat tezgâhı. ?scene=all|hq|build|damage|many|flags|death  ·  ?ug yeraltı. ?w=0..1 ıslak, ?s=0..1 kar
import { harness } from './harness'; import { mockMap, mockSim, mockStructure, mockUnit } from './mock';
import { FortsRenderer } from '../render/forts';
import { env } from '../render/shared/env';
import { Anim, Stance, type FactionId, type FortType } from '../core/types';
const q = new URLSearchParams(location.search), sc = q.get('scene') ?? 'all', ug = q.has('ug');
const map = mockMap(); if (q.has('flat')) map.height.fill(0); map.dig.fill(0);
const sim = mockSim(map, false); sim.structures.length = 0; const S = sim.structures, C = 48;
const T: FortType[] = ['sandbag', 'wire', 'mine', 'hedgehog', 'mgnest', 'bunker', 'dronehub', 'jammer', 'ammo', 'tunnel', 'ied', 'cache'], F: FactionId[] = ['west', 'east', 'rebel'];
const face = Math.PI / 4 + (+(q.get('turn') ?? 0));   // öne (kameraya) dönük
const at = (i: number, j: number, sx: number, sz: number) => { const a = Math.PI / 4, r = i * sx, d = j * sz; return [C - Math.sin(a) * r + Math.cos(a) * d, C + Math.cos(a) * r + Math.sin(a) * d] as const; }; // i: ekranda sağ, j: kameraya
if (sc === 'all') { const fs = q.has('f') ? [q.get('f') as FactionId] : F; fs.forEach((f, fi) => T.forEach((t, i) => { if (fs.length === 1) { const [x, z] = at((i % 6) - 2.5, Math.floor(i / 6) * 2 - 1, 6.4, 4.2); S.push(mockStructure(t, x, z, face, f, { charge: 5 })); } else { const [x, z] = at(i - 5.5, fi - 1, 6, 8); S.push(mockStructure(t, x, z, face, f, { charge: 5 })); } })); }
if (sc === 'hq') F.forEach((f, i) => { const [x, z] = at(i - 1, 0, 15.5, 0); S.push(mockStructure('hq', x, z, face, f)); });
if (sc === 'build') (['sandbag', 'mgnest', 'bunker', 'dronehub', 'ammo'] as FortType[]).forEach((t, i) => [0.12, 0.4, 0.65, 0.9].forEach((b, j) => { const [x, z] = at(i - 2, j - 1.5, 7, 6); S.push(mockStructure(t, x, z, face, F[i % 3], { built: b })); }));
if (sc === 'damage') T.filter(t => t !== 'mine' && t !== 'ied').forEach((t, i) => [0.35, 0.65, 0.95].forEach((d, j) => { const [x, z] = at(i - 4.5, j - 1, 6.4, 7); S.push(mockStructure(t, x, z, face, F[i % 2 ? 2 : 0], { damage: d, charge: 6 - j * 2 })); }));
if (sc === 'death') T.forEach((t, i) => [0.35, 0.8, 4].forEach((d, j) => { const [x, z] = at(i - 5.5, j - 1, 6, 7); S.push(mockStructure(t, x, z, face, F[i % 3], { alive: false, destroyedAt: (+(q.get('t') ?? 0.5)) - d, damage: 1 })); }));
if (sc === 'many') { for (let i = 0; i < 120; i++) { const [x, z] = at((i % 24) - 11.5, Math.floor(i / 24) * 3 - 6, 3.4, 2.4); S.push(mockStructure('sandbag', x, z, face, F[Math.floor(i / 24) % 3])); } for (let i = 0; i < 60; i++) { const [x, z] = at((i % 15) - 7, Math.floor(i / 15) * 2 + 3.6, 5, 2.4); S.push(mockStructure('wire', x, z, face, F[Math.floor(i / 15) % 3])); } }
for (const s of S) if (s.type === 'mgnest' || s.type === 'bunker') { const u = mockUnit({ kind: 'soldier', type: 'mg', faction: s.faction!, x: s.x, z: s.z, yaw: s.yaw, aimYaw: s.yaw + 0.5, anim: Anim.Aim, stance: Stance.Stand, garrison: s.id, slot: 0 }); sim.units.push(u); s.garrison.push(u.id); }
if (q.has('w')) env.uWet.value = +q.get('w')!; if (q.has('s')) env.uSnow.value = +q.get('s')!;
harness({ modules: [new FortsRenderer()], sim, dist: 60, ground: !ug });
