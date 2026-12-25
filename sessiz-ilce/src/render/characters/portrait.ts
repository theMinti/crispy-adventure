// Karakter portresi (yeni oyun / envanter): ortak tek WebGL bağlamı, sonuç 2B tuvale kopyalanır.
import * as THREE from 'three';
import type { ItemInst, Look, Player, WearSlot } from '../../core/types';
import { ITEMS, mk } from '../../data/items';
import { env } from '../shared/env';
import { TEX_W, bodyMaterial } from './material';
import { buildDressed, wornKey } from './outfit';
import { ROW, dressRow, playerShape, writeRoot, type Shape } from './people';
import { PlayerActor } from './actor';

interface Stage { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; tex: THREE.DataTexture; mesh: THREE.Mesh; users: number }
let stage: Stage | null = null;
function open(): Stage {
  if (stage) return stage; const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0, 0); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.35; const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 0.6, 0.5, 20);
  const k = new THREE.DirectionalLight(0xffe2bd, 2.9); k.position.set(2.6, 3.2, 2.4); const b = new THREE.DirectionalLight(0x9fc0e0, 2.1); b.position.set(-3, 2.6, -2.4); scene.add(k, b, new THREE.HemisphereLight(0xaebccb, 0x4a4238, 1.5));
  const tex = new THREE.DataTexture(new Float32Array(ROW), TEX_W, 1, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; const mesh = new THREE.Mesh(new THREE.BufferGeometry(), bodyMaterial(tex)); mesh.frustumCulled = false; scene.add(mesh); return stage = { r, scene, cam, tex, mesh, users: 0 };
}
const white = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); white.needsUpdate = true;
/** Oyunun hava/ışık değerlerini geçici olarak stüdyo değerleriyle değiştir */
function studio(f: () => void): void {
  const e = env, sv = [e.uLight.value, e.uNight.value, e.uWet.value, e.uRain.value, e.uSnow.value, e.uVisRect.value.w, e.uCut.value.w, e.uCloud.value.w, e.uHaze.value.x, e.uInBld.value] as const, sun = e.uSunDir.value.clone(), sc = e.uSunColor.value.clone(), sk = e.uSkyColor.value.clone();
  e.uLight.value = white; e.uNight.value = e.uWet.value = e.uRain.value = e.uSnow.value = 0; e.uVisRect.value.w = e.uCut.value.w = e.uCloud.value.w = e.uHaze.value.x = 0; e.uInBld.value = 0; e.uSunDir.value.set(2.6, 3.2, 2.4).normalize(); e.uSunColor.value.set(1, 0.88, 0.72); e.uSkyColor.value.set(0.6, 0.68, 0.78);
  try { f(); } finally { e.uLight.value = sv[0]; e.uNight.value = sv[1]; e.uWet.value = sv[2]; e.uRain.value = sv[3]; e.uSnow.value = sv[4]; e.uVisRect.value.w = sv[5]; e.uCut.value.w = sv[6]; e.uCloud.value.w = sv[7]; e.uHaze.value.x = sv[8]; e.uInBld.value = sv[9]; e.uSunDir.value.copy(sun); e.uSunColor.value.copy(sc); e.uSkyColor.value.copy(sk); }
}
export class Portrait {
  private st: Stage; private g: CanvasRenderingContext2D; private actor = new PlayerActor(true); private row = new Float32Array(ROW); private geo?: THREE.InstancedBufferGeometry; private key = ''; private shape: Shape; private p: Player; private t = 0; private gone = false;
  constructor(private canvas: HTMLCanvasElement) { this.st = open(); this.st.users++; this.g = canvas.getContext('2d')!; const look: Look = { male: true, skin: 0.3, hair: 2, hairCol: 0x2a1c12, beard: 0, build: 0 }; this.shape = playerShape(look); this.p = { look, worn: {}, wounds: [], act: 'none', actT: 0, actDur: 0, actSeed: 0, aiming: false, crouch: false, dead: false, endurance: 100, hp: 100, pain: 0 } as unknown as Player; }
  /** wear: giyilenler ya da eşya kimlikleri; item: elde */
  set(look: Look, wear: Player['worn'] | string[], item?: ItemInst): void {
    let w: Player['worn'] = {}; if (Array.isArray(wear)) { for (const id of wear) { const s = ITEMS[id]?.wear?.slot as WearSlot | undefined; if (s) w[s] = mk(id); } } else w = wear; this.p.look = { ...look }; this.p.worn = w; this.p.right = item; this.shape = playerShape(look); const k = wornKey(look, w); if (k === this.key) return; this.key = k; this.geo?.dispose(); const g = buildDressed(look, w, 1), ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const n in g.attributes) ig.setAttribute(n, g.attributes[n]); ig.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); ig.instanceCount = 1; this.geo = ig;
  }
  render(yaw: number, dt: number): void {
    dt = Math.max(0, dt);
    if (this.gone || !this.geo) return; this.t += dt; const { r, scene, cam, tex, mesh } = this.st, W = Math.max(8, this.canvas.width), H = Math.max(8, this.canvas.height), s = r.getSize(new THREE.Vector2()); if (s.x !== W || s.y !== H) { r.setPixelRatio(1); r.setSize(W, H, false); }
    this.actor.update(this.p, this.shape, this.row, 0, 0, yaw, dt, 1); this.actor.yaw = yaw; const bt = this.t * 0.29; dressRow(this.row, this.p.look, this.p.worn, this.shape, { blink: bt - Math.floor(bt) < 0.04 ? 0 : 1 }); writeRoot(this.row, 0, 0, 0, yaw, 1); (tex.image.data as unknown as Float32Array).set(this.row); tex.needsUpdate = true; mesh.geometry = this.geo; scene.add(this.actor.root);
    cam.aspect = W / H; const hh = Math.max(1.02, 0.56 / cam.aspect), d = hh / Math.tan(cam.fov * Math.PI / 360); cam.position.set(d * 0.94, 1.12, d * 0.34); cam.lookAt(0, 0.93, 0); cam.updateProjectionMatrix(); studio(() => r.render(scene, cam)); scene.remove(this.actor.root); this.g.clearRect(0, 0, W, H); this.g.drawImage(r.domElement, 0, 0, W, H);
  }
  dispose(): void { if (this.gone) return; this.gone = true; this.geo?.dispose(); this.actor.dispose(); this.st.scene.remove(this.actor.root); }
}
