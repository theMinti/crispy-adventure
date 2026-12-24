import { studio, q, qn } from './harness'; import { createShop } from '../render/shop'; import { createProduct } from '../render/products'; import { RECIPES } from '../data/recipes'; import { createKitchen } from '../render/kitchen'; import { createStreet } from '../render/street';
// ?door=0..1 &full (mutfak+cadde) &empty (vitrin boş) &closed
studio({ station: q.has('dist') ? undefined : 'shop', ground: false, build(ctx) {
  const t = performance.now(), s = createShop(); console.warn('shop ms', Math.round(performance.now() - t)); ctx.scene.add(s.group); s.setDoor(qn('door', 0)); if (q.has('closed')) ctx.open = false;
  if (q.has('full')) ctx.scene.add(createKitchen().group, createStreet().group);
  if (!q.has('empty')) s.slots.forEach((o, i) => { const r = RECIPES[(i * 3) % RECIPES.length]; for (let k = 0; k < 2; k++) { const p = createProduct({ form: r.form, ...r.look, stage: 'baked', bake: { brown: 0.45, rise: 1, spread: 1 }, seed: i + k }, r.decor); p.group.position.x = (k - 0.5) * 0.28; o.add(p.group); } });
  return c => s.update(c); } });
