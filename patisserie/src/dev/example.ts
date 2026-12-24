import { studio, q } from './harness'; import { createProduct } from '../render/products'; import { RECIPE } from '../data/recipes';
// örnek: /dev/example.html?r=cookie&still
studio({ dist: 0.5, build(ctx) { const r = RECIPE[q.get('r') ?? 'cookie']; const p = createProduct({ form: r.form, ...r.look, stage: 'baked', bake: { brown: 0.45, rise: 1, spread: 1 }, seed: 1 }, r.decor); ctx.scene.add(p.group); } });
