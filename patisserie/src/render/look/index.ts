// Işık + ortam haritası + son-işlem. Kullanım: const look = createLook(renderer, scene, camera); look.setTime(saat, hava); look.setZone('kitchen'); look.setFocus(nokta, 0..1); her kare look.render(ctx).
import * as THREE from 'three';
import type { Weather } from '../../core/types';
import type { Ctx, Quality } from '../shared/env';
import type { Look } from '../contracts';
import { EnvMap } from './envmap'; import { Rig, type Zone } from './lights'; import { Post, tuning } from './post'; import { evalMood, newMood, WX } from './times';
export { tuning };
export type LookX = Look & { prewarm(scene?: THREE.Scene, camera?: THREE.Camera): Promise<void>; /** bir sonraki karede bütün geçişleri atla (sahne kesmesi) */ snap(): void };
let active: LookX | null = null;
/** Shader ön ısıtma: yükleme ekranında, bütün modüller sahneye eklendikten sonra çağır (`await prewarm(scene, camera)`). */
export async function prewarm(scene: THREE.Scene, camera: THREE.Camera): Promise<void> { await active?.prewarm(scene, camera); }
/** Etkin düzenek (dev araçları için) */
export const activeLook = () => active;
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): LookX {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const bg = new THREE.Color(0xcfe3ea); scene.background = bg; const envMap = new EnvMap(renderer), rig = new Rig(), post = new Post(renderer, scene, camera), mood = newMood(); scene.add(rig.group); scene.environment = envMap.target.texture; scene.environmentIntensity = 1;
  let hour = 10, tHour = 10, weather: Weather = 'sun', first = true, quality: Quality | null = null, frame = 0; const wx = { ...WX.sun }, tf = new THREE.Vector3(0, 1, -3), focus = new THREE.Vector3(0, 1, -3); let tk = 0, fk = 0, fd = 2;
  const setQuality = (q: Quality) => { if (q === quality) return; quality = q; post.setQuality(q); rig.setQuality(q); };
  const size = renderer.getSize(new THREE.Vector2());
  const resize = (w: number, h: number) => { w = Math.max(2, w); h = Math.max(2, h); camera.aspect = w / h; camera.updateProjectionMatrix(); post.setSize(w, h); };
  setQuality('high'); resize(size.x || 2, size.y || 2);
  let lastT = -1;
  const step = (dt: number, final = true) => {
    const T = WX[weather]; if (first) { hour = tHour; Object.assign(wx, T); } else { let d = tHour - hour; if (Math.abs(d) > 12) hour = tHour, d = 0; hour = Math.abs(d) < 0.02 ? tHour : damp(hour, tHour, 2.2, dt); wx.ov = damp(wx.ov, T.ov, 0.9, dt); wx.dim = damp(wx.dim, T.dim, 0.9, dt); wx.cool = damp(wx.cool, T.cool, 0.9, dt); wx.snow = damp(wx.snow, T.snow, 0.9, dt); }
    if (first) rig.reset(); evalMood(mood, hour, wx); focus.copy(tf); const td = Math.max(0.12, camera.position.distanceTo(tf)); if (first || (fk < 0.02 && tk > 0)) fd = td; else fd = damp(fd, td, 5, dt); fk = first ? tk : damp(fk, tk, 4.5, dt); if (fk < 0.004 && tk === 0) fk = 0;
    rig.update(dt, mood, camera, focus, fk); const z = rig.zone, out = z === 'street'; if (final) envMap.update(out ? 'out' : 'in', mood); scene.environmentRotation.y = z === 'kitchen' ? 0 : Math.PI; scene.environmentIntensity = (0.8 + 0.2 * rig.zoneK) * (z === 'shop' ? 1.3 - 0.18 * mood.night : 1) * (1 - 0.24 * rig.heroClose);   // yakın planda dolgu azalır → krema ve hamurda kabartı okunur
    const s = out ? 0.18 : 0.16; bg.setRGB(mood.hor[0] * s + mood.sky[0] * 0.05, mood.hor[1] * s + mood.sky[1] * 0.05, mood.hor[2] * s + mood.sky[2] * 0.05); post.focusDist = fd; post.focusK = fk; const hc = rig.heroClose, nt = mood.night; mood.exp *= 1 + (0.05 + 0.24 * nt) * hc; mood.wb[0] *= 1 - 0.045 * hc * nt; mood.wb[2] *= 1 + 0.15 * hc * nt; post.setMood(mood); first = false;   // gece yakın planda lamba sarısı dengelenir: krema krem rengi kalsın
  };
  const look: LookX = {
    setTime(h, w) { tHour = h; weather = WX[w] ? w : 'sun'; }, setFocus(p, k) { if (p) tf.copy(p); tk = p ? THREE.MathUtils.clamp(k, 0, 1) : 0; }, setZone(z: Zone) { if (first) rig.zone = z; rig.setZone(z); }, setQuality, resize, snap() { first = true; },
    render(ctx: Ctx) {
      if (first && ctx.quality) setQuality(ctx.quality); { const el = Math.min(2, Math.max(ctx.dt, lastT < 0 ? 0 : ctx.time - lastT)), n = Math.max(1, Math.ceil(el / 0.1)); lastT = ctx.time; for (let i = 1; i <= n; i++) step(el / n, i === n); }   // çizilmeden geçen süre (sekme arkada, test atlaması) geçişleri yarım bırakmasın
      const every = quality === 'high' ? 1 : quality === 'med' ? 2 : 3; renderer.shadowMap.needsUpdate = rig.shadowDirty || frame % every === 0; rig.shadowDirty = false; rig.hero.shadow.autoUpdate = rig.heroOn; frame++;
      post.render(ctx.dt, ctx.time);
    },
    async prewarm(sc = scene, cam = camera) {
      step(0); envMap.build('in'); envMap.build('out'); const rt = renderer.getRenderTarget(); renderer.setRenderTarget(post.target); let p: Promise<unknown>; try { p = renderer.compileAsync(sc, cam); } finally { renderer.setRenderTarget(rt); } await Promise.race([p, new Promise((r) => setTimeout(r, 12000))]); first = true;
    },
  };
  active = look; return look;
}
