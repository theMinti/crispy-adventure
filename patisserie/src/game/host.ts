// Arayüzün 3B'den istedikleri: küçük resimler (boşta sırayla üretilir), ekran izdüşümü, pencere durumu.
import * as THREE from 'three';
import type { Decor, GameApi, PackLook, Recipe, ToppingId } from '../core/types'; import type { DecorTool, PanelId, UiHost } from '../ui/kit'; import type { AudioApi } from '../audio';
import { getLang } from '../core/i18n'; import { thumb } from '../render/shared/thumb'; import { createProduct } from '../render/products'; import { createTopping } from '../render/decor'; import { createIngredientProp } from '../render/ingredients'; import { createPack } from '../render/packaging';
export interface HostExtra extends UiHost { tool: DecorTool | null; spinV: number; packLook: PackLook | null; pump(): void; screenOf: UiHost['screen'] }
export function createHost(api: GameApi, audio: AudioApi): HostExtra {
  const cache = new Map<string, string>(), jobs = new Map<string, () => string>(), cbs: (() => void)[] = [], pcs: ((p: PanelId | null, a?: string) => void)[] = []; let fresh = false;
  const ask = (k: string, f: () => string) => { const v = cache.get(k); if (v !== undefined) return v; if (!jobs.has(k)) jobs.set(k, f); return ''; };
  const free = (o: THREE.Object3D) => o.traverse(m => { (m as THREE.Mesh).geometry?.dispose?.(); });
  const h: HostExtra = {
    tool: null, spinV: 0, packLook: null, panel: null, sfx: id => audio.play(id),
    ing: id => ask(`i:${getLang()}:${id}`, () => thumb(createIngredientProp(id), 144, { yaw: 0.35, pitch: 0.38 })),
    product: (r: Recipe, d?: Decor) => ask('p:' + r.id + JSON.stringify(r.look) + (d ? JSON.stringify(d) : ''), () => { const p = createProduct({ form: r.form, ...r.look, stage: 'baked', bake: { brown: r.form === 'cheesecake' ? 0.78 : r.form === 'meringue' ? 0.07 : r.form === 'macaron' ? 0.1 : 0.5, rise: 1, spread: 1, crack: 0.5, sink: 0, set: 1, moisture: 0.55 }, seed: 3 }, d ?? r.decor); const u = thumb(p.group, 256, { yaw: 0.6, pitch: 0.55 }); p.dispose(); return u; }),
    topping: (id: ToppingId) => ask('t:' + id, () => thumb(createTopping(id), 96, { pitch: 0.7 })),
    pack: (l: PackLook) => ask('k:' + JSON.stringify(l), () => { const p = createPack(l, 0, ''); p.setClose(1); const u = thumb(p.group, 192, { yaw: 0.55, pitch: 0.42 }); p.dispose(); free(p.group); return u; }),
    onThumbs: f => { cbs.push(f); },
    open(p, arg) { if (h.panel === p && !arg) return; if (p) audio.play('page'); else if (h.panel) audio.play('close-panel'); h.panel = p; pcs.forEach(f => f(p, arg)); }, onPanel: f => { pcs.push(f); },
    screen: (w, id) => h.screenOf(w, id), screenOf: () => null, setDecorTool: t => { h.tool = t; }, spin: d => { h.spinV += d; }, previewPack: l => { h.packLook = l; },
    pump() { const t = performance.now(); while (jobs.size && performance.now() - t < 7) { const [k, f] = jobs.entries().next().value!; jobs.delete(k); try { cache.set(k, f()); } catch (e) { console.warn('küçük resim', k, e); cache.set(k, ''); } fresh = true; } if (fresh && (!jobs.size || cache.size % 6 === 0)) { fresh = false; cbs.forEach(f => f()); } },
  }; void api; return h;
}
