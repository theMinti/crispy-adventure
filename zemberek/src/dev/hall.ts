// ?seats koltuk kuklaları, ?band müzisyen kuklaları, ?decor sahte dekor rengi
import * as THREE from 'three';
import { harness, q } from './harness'; import { PROSCENIUM, SEATS } from '../core/layout'; import { GeoBuilder } from '../render/shared/geo'; import { PAL, toyMaterial } from '../render/shared/stage';
import { Hall, HOUSE_SEATS } from '../render/hall'; import type { RenderModule } from '../core/types';
const inst = (g: THREE.BufferGeometry, P: { x: number; y: number; z: number; ry: number }[]): RenderModule => ({ init(s) { const m = new THREE.InstancedMesh(g, toyMaterial(), P.length), o = new THREE.Object3D(); P.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; s.add(m); }, update() { } });
const mods: RenderModule[] = []; let t0 = 0; mods.push({ init() { t0 = performance.now(); }, update() { } }, new Hall(), { init() { console.warn('hall init ms', Math.round(performance.now() - t0)); }, update() { } });
if (q.has('band')) mods.push(inst(new GeoBuilder().set({ rough: .55 }).cyl(.16, .2, .5, 12, 0, .75, 0, { c: PAL.petrol, paint: 2, smooth: true }).ball(.115, 2, 0, 1.24, 0, { c: PAL.maple, paint: .8, smooth: true }).box(.05, .05, .1, 0, 1.24, .12, { c: PAL.coral }).build(), SEATS));
if (q.has('seats')) mods.push(inst(new GeoBuilder().box(.5, .1, .46, 0, .42, 0, { c: PAL.plum, paint: 2 }).box(.5, .55, .09, 0, .72, -.24, { c: PAL.plum, paint: 2 }).build(), HOUSE_SEATS));
if (q.has('decor')) mods.push({ init(s) { const m = new THREE.Mesh(new THREE.PlaneGeometry(PROSCENIUM.w, PROSCENIUM.h), new THREE.MeshBasicMaterial({ color: 0x3a6a8a })); m.position.set(0, PROSCENIUM.y0 + PROSCENIUM.h / 2, PROSCENIUM.z - 2); s.add(m); }, update() { } });
(async () => {   // ?full: gerçek ışık + post + dekor + seyirci + (müzisyenler)
  if (!q.has('full')) { await harness({ modules: mods }); return; }
  const [L, S, A, M, I] = await Promise.all([import('../render/light'), import('../render/scenery'), import('../render/audience'), import('../render/musicians'), import('../render/instruments')]);
  const modules: RenderModule[] = [new L.StageLight(), new Hall(), new S.Scenery(), new A.Audience(), new (M.Musicians as any)(I.buildInstrument)]; let post: InstanceType<typeof L.Post> | null = null;
  const draw = (r: THREE.WebGLRenderer, s: THREE.Scene, c: any) => { post ??= new L.Post(r, s, c.camera, c.quality); post.render(c); };
  const h = await harness({ modules, noLights: true, render: draw }); setTimeout(() => draw(h.renderer, h.scene, h.ctx), 300);
})();
