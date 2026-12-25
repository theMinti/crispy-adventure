// Karaçam ilçesi üreticisi. generateWorld(seed, opts) → World; aynı tohum + seçenek = aynı ilçe.
import type { BldType, SandboxOpts, World } from '../core/types';
import { rebuildBlock } from '../core/grid';
import { Gen } from './gen';
import { layRoads, perimeter } from './roads';
import { Town, baseGround, faceOf } from './town';
import { lockDoors, windows } from './build';
import { furnish } from './furnish';
import { outdoors } from './outdoor';

export function generateWorld(seed: number, opts: SandboxOpts): World {
  const g = new Gen(256, seed >>> 0, opts); baseGround(g); const sk = layRoads(g), inside = perimeter(g); const town = new Town(g, sk); town.layout();
  lockDoors(g); const fo = faceOf(town); windows(g, fo); const as = new Map<number, BldType>(); for (const l of g.lots) if (l.tag?.startsWith('shop:')) as.set(l.bld.id, l.tag.slice(5) as BldType);
  for (const rm of g.w.rooms) if (rm) furnish(g, rm, g.w.buildings[rm.bld], fo(g.w.buildings[rm.bld]), rm.type === 'shop' ? as.get(rm.bld) : undefined);
  outdoors(g, sk, town, inside); rebuildBlock(g.w); return g.w;
}
