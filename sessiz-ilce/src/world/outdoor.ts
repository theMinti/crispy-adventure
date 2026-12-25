import type { Gen } from './gen'; import type { Skeleton } from './roads'; import type { Town } from './town';
export function outdoors(g: Gen, sk: Skeleton, town: Town, inside: (x: number, z: number) => boolean) { void sk; void town; void inside; const b = g.w.buildings[1], q = g.w.rooms[b.rooms[0]]; g.w.spawns.push({ x: q.x0 + .5, z: q.z0 + .5, name: ['Mahalle evi', 'House'], bld: 1 }); }
