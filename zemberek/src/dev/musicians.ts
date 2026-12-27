// Müzisyen tezgâhı. Ek URL: ?act=0..1 &att=0..1 &level=0..1 (sabitle) &wind=1 (son 0,2 sn'de kurma olayı) &bench (CPU ölç)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { harness, q } from './harness'; import { RISERS, ZONE_IDS } from '../core/layout'; import { SECTIONS, type FrameCtx, type RenderModule } from '../core/types'; import { PAL } from '../render/shared/stage'; import { Musicians } from '../render/musicians';
const mus = new Musicians(); const num = (k: string) => q.has(k) ? +q.get(k)! : null; let cpu = 0, n = 0, first = true;
const fix = (c: FrameCtx) => { const a = num('act'), t = num('att'), l = num('level'); for (const s of SECTIONS) { if (a !== null) c.activity[s] = a; if (l !== null) c.level[s] = l; } if (t !== null) for (const z of ZONE_IDS) c.attention[z] = t; };
const floor: RenderModule = { init(s, r) {
  const e = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; s.environment = e; s.environmentIntensity = .35; const mat = new THREE.MeshStandardMaterial({ color: PAL.walnut, roughness: .5 });
  const f = new THREE.Mesh(new THREE.CircleGeometry(13, 48), mat); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f); const D = Math.PI / 180; for (const [r0, r1, a0, a1, y] of RISERS) { const g = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 32, 1, Math.PI / 2 - a1 * D, (a1 - a0) * D), mat); g.rotation.x = -Math.PI / 2; g.position.y = y; g.receiveShadow = true; s.add(g); }
}, update() { } };
const mod: RenderModule = { init(s) { const t = performance.now(); mus.init(s); console.warn('kurulum ms', Math.round(performance.now() - t), JSON.stringify(mus.stats)); }, onEvent(e, c) { if (e.k === 'note' && num('act') === 0) return; mus.onEvent(e, c); }, update(c) { fix(c); if (first && q.has('wind')) { first = false; } const t = performance.now(); mus.update(c); cpu += performance.now() - t; n++; } };
const h = await harness({ modules: [floor, mod] }); console.warn('CPU ms/kare', (cpu / n).toFixed(3), 'erişim', mus.stats.maxReach.toFixed(3), mus.stats.worst); (window as unknown as { h: unknown }).h = h;
