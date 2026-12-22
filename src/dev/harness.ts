// Modül test tezgâhı: tek modülü sahte sim ile basit ışıkta gösterir. dev/<modül>.html buradan kurulur.
import * as THREE from 'three';
import { env, type FrameCtx, type RenderModule, type Quality } from '../render/shared/env';
import type { SimEvent } from '../core/types';
import type { MockSim } from './mock';

export interface HarnessOpts { modules: RenderModule[]; sim: MockSim; look?: [number, number, number]; dist?: number; yaw?: number; pitch?: number; fov?: number; ground?: boolean; lights?: boolean; events?: (t: number, dt: number) => SimEvent[]; quality?: Quality; onFrame?: (ctx: FrameCtx, scene: THREE.Scene) => void }
/** URL parametreleri: ?x=&z=&dist=&yaw=&pitch=&t= (t: çekimden önce simüle edilecek saniye). Hazır olunca window.__ready = true. */
export async function harness(o: HarnessOpts): Promise<{ scene: THREE.Scene; renderer: THREE.WebGLRenderer; ctx: FrameCtx }> {
  const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d;
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#111';
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8d949a); const cam = new THREE.PerspectiveCamera(o.fov ?? 26, innerWidth / innerHeight, 1, 600);
  const N = o.sim.map.size, look = new THREE.Vector3(n('x', o.look?.[0] ?? N / 2), 0, n('z', o.look?.[2] ?? N / 2)); look.y = o.look?.[1] ?? o.sim.terrain.heightAt(look.x, look.z);
  const dist = n('dist', o.dist ?? 70), yaw = n('yaw', o.yaw ?? Math.PI / 4), pitch = n('pitch', o.pitch ?? 0.85);
  cam.position.set(look.x + Math.cos(yaw) * Math.cos(pitch) * dist, look.y + Math.sin(pitch) * dist, look.z + Math.sin(yaw) * Math.cos(pitch) * dist); cam.lookAt(look); cam.updateMatrixWorld();
  env.uMapSize.value = N;
  if (o.lights !== false) {
    const sun = new THREE.DirectionalLight(env.uSunColor.value, 3.2); sun.position.copy(look).addScaledVector(env.uSunDir.value, 120); sun.target.position.copy(look); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera, R = Math.min(60, dist * 0.7); c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = 260; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.intensity = 1;
    scene.add(sun, sun.target, new THREE.HemisphereLight(env.uSkyColor.value, env.uGroundColor.value, 1.7));
  }
  if (o.ground !== false) { // basit zemin: arazi modülü yoksa
    const g = new THREE.PlaneGeometry(N, N, N * 2, N * 2).rotateX(-Math.PI / 2).translate(N / 2, 0, N / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, o.sim.terrain.heightAt(P.getX(i), P.getZ(i))); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6d6a4c, roughness: 1 })); m.receiveShadow = true; scene.add(m);
  }
  for (const m of o.modules) await m.init(scene, o.sim.map, o.sim); if (o.quality) o.modules.forEach(m => m.setQuality?.(o.quality!));
  const ctx: FrameCtx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim: o.sim, viewer: 0, reveal: true, camera: cam, focus: look, viewRadius: dist * 0.6, underground: q.has('ug'), quality: o.quality ?? 'high' };
  if (ctx.underground) env.uUnderground.value = 1;
  const frame = (dt: number) => { o.sim.step(dt); ctx.dt = ctx.simDt = dt; ctx.time = o.sim.time; env.uTime.value = ctx.time; for (const e of o.events?.(ctx.time, dt) ?? []) for (const m of o.modules) m.onEvent?.(e, ctx); for (const m of o.modules) m.update(ctx); o.onFrame?.(ctx, scene); };
  const pre = n('t', 0.5); for (let t = 0; t < pre; t += 0.05) frame(0.05);
  renderer.render(scene, cam); (window as any).__ready = true; (window as any).__info = renderer.info.render; (window as any).__scene = scene;
  if (!q.has('still')) { let last = performance.now(); const loop = (now: number) => { frame(Math.min(0.05, (now - last) / 1000)); last = now; renderer.render(scene, cam); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  return { scene, renderer, ctx };
}
