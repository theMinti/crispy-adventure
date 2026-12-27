// Tezgâh: &cam&look · &mood=0..1 &clap=0..3 &rose · &final (varsayılan ışıkları kıs) · &full (gerçek ışık + post + salon modülleriyle)
import * as THREE from 'three';
import { harness, q } from './harness'; import { Audience } from '../render/audience'; import { BALCONIES, HORSE, HOUSE_CZ, balconyPoint } from '../render/hall/seating'; import { PAL } from '../render/shared/stage';
import type { RenderModule } from '../core/types'; import type { Post } from '../render/light';
const a = new Audience(), modules: RenderModule[] = []; let hall = false;
const floor: RenderModule = { init(s) { if (hall) return; const m = new THREE.MeshStandardMaterial({ color: 0x1c2a2a, roughness: .9 }); const f = new THREE.Mesh(new THREE.RingGeometry(12.5, 38, 64, 1), m); f.rotation.x = -Math.PI / 2; f.position.set(0, -1.1, HOUSE_CZ); s.add(f); const st = new THREE.Mesh(new THREE.BoxGeometry(22, .1, 15.4), new THREE.MeshStandardMaterial({ color: PAL.walnut })); st.position.set(0, -.05, -5.3); s.add(st);
  for (const b of BALCONIES) { const p: THREE.Vector3[] = [new THREE.Vector3(HORSE.ax, b.railTop - .04, HORSE.zStart)]; for (let i = 0; i <= 40; i++) { const k = balconyPoint(i / 40); p.push(new THREE.Vector3(k.x, b.railTop - .04, k.z)); } p.push(new THREE.Vector3(-HORSE.ax, b.railTop - .04, HORSE.zStart)); s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 120, .05, 6), new THREE.MeshStandardMaterial({ color: PAL.brass }))); } }, update() { } };
(async () => {
  let post: Post | null = null, L: typeof import('../render/light') | null = null; const full = q.has('full');
  if (full) { L = await import('../render/light'); modules.push(new L.StageLight()); const G = import.meta.glob(['../render/hall/index.ts', '../render/hall/Hall.ts']); for (const f of Object.values(G)) if (!hall) try { const M = (await f() as Record<string, new () => RenderModule>).Hall; if (M) { modules.push(new M()); hall = true; } } catch (e) { console.error(String(e)); } if (!hall) console.warn('salon modülü henüz yok'); }
  modules.push(floor, a); let rosed = 0;
  const h = await harness({ modules, noLights: full, render: L ? (r, s, c) => { post ??= new L!.Post(r, s, c.camera, c.quality); post.render(c); } : undefined,
    onFrame: c => { a.setMood(+(q.get('mood') ?? .7)); if (c.time > .3) a.applaud(+(q.get('clap') ?? 0) as 0 | 1 | 2 | 3); if (q.has('rose') && c.time > 1 + rosed * 1.2) { rosed++; a.onEvent({ k: 'rose' }, c); } } });
  if (q.has('final')) h.scene.traverse(o => { if (o instanceof THREE.HemisphereLight) o.intensity = .25; if (o instanceof THREE.DirectionalLight) o.intensity = .2; });
  if (q.has('still')) { h.renderer.info.autoReset = false; h.renderer.info.reset(); h.renderer.render(h.scene, h.camera); (post as Post | null)?.render(h.ctx); console.warn('sahne', a.stats()); }
})();
