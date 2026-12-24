// /dev/ingredients.html?ids=flour,sugar&st=bench | ?pour=milk&t=1.2 | ?pours=flour,milk,egg (yan yana dökme anları) | ?all | ?hover=id
import * as THREE from 'three';
import { studio, q } from './harness'; import { INGREDIENTS } from '../data/ingredients'; import { BOWL, ISLAND, LINEUP, TOP } from '../core/layout';
import { createIngredientProp, createIngredients, labelsReady } from '../render/ingredients'; import { lathe, mesh, rbox } from '../render/shared/geo';
const pours = q.get('pours')?.split(','), all = q.has('all'), def = 'flour,sugar,butter,egg,milk,vanilla,cocoa,choc-chips,salt,strawberry';
const bowl = () => mesh(lathe([[0, 0], [0.07, 0], [0.13, 0.12], [0.126, 0.12], [0.066, 0.006], [0, 0.006]]), new THREE.MeshStandardMaterial({ color: 0xd8dcdc, metalness: 0.7, roughness: 0.3, side: 2 }));
studio({ dist: all ? 2.1 : pours ? 1.5 : 1.35, yaw: 0, pitch: all ? 0.42 : 0.35, fov: all ? 30 : 32, look: all ? [0, 0.32, 0] : pours ? [0, TOP + 0.17, -3.1] : [0, TOP + 0.1, -3.3], async build(ctx) {
  await labelsReady; const t0 = performance.now();
  if (all) { INGREDIENTS.forEach((g, i) => { const c = 10, x = (i % c) - (c - 1) / 2, r = Math.floor(i / c), o = createIngredientProp(g.id); o.position.set(x * 0.185, (4 - r) * 0.145, (r - 2) * 0.24); ctx.scene.add(o); if (i % c === 0) ctx.scene.add(mesh(rbox(1.92, 0.02, 0.235, 0.004).translate(0, (4 - r) * 0.145 - 0.01, (r - 2) * 0.24), new THREE.MeshStandardMaterial({ color: 0xb98552, roughness: 0.6 }))); }); (window as any).__ms = performance.now() - t0; return; }
  ctx.scene.add(mesh(rbox(ISLAND.w, 0.04, ISLAND.d, 0.006).translate(ISLAND.x, TOP - 0.02, ISLAND.z), new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.3 })));
  if (pours) { const ms = pours.map((id, i) => { const m = createIngredients(), x = (i - (pours.length - 1) / 2) * 0.36; m.setLineup([id]); m.group.position.x = 0; const b = bowl(); b.position.set(x, TOP, BOWL[2]); ctx.scene.add(m.group, b); m.startPour(id, new THREE.Vector3(x, TOP + 0.03, BOWL[2])); return m; }); return c => { for (const m of ms) m.update(c); }; }
  const m = createIngredients(); m.setLineup((q.get('ids') ?? def).split(',')); (window as any).__ms = performance.now() - t0; const b = bowl(); b.position.set(...BOWL); ctx.scene.add(m.group, b); if (q.get('hover')) m.hover(q.get('hover')); const p = q.get('pour'); let on = false; return c => { if (p && !on && c.time > 0.3) { on = true; m.startPour(p, new THREE.Vector3(BOWL[0], BOWL[1] + 0.03, BOWL[2])); } m.update(c); };
} });
