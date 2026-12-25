// Yerdeki eşyalar: tek BatchedMesh + yumuşak gölge lekeleri (toplam ~3 çizim çağrısı).
import * as THREE from 'three'; import type { FrameCtx, RenderModule } from '../shared/env'; import { uberMaterial } from '../shared/worldfx'; import type { GroundItem, SimView } from '../../core/types'; import { ITEMS } from '../../data/items'; import { PARTS, PLATFORMS } from '../../data/weapons';
import { heldModel, liteGeo, weaponKey } from './assemble'; import { toolFor } from './tools';
interface Entry { id: number; lay: THREE.Matrix4; r: number; rx: number; rz: number } const MAXV = 900000;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
export class Items implements RenderModule {
  private scene!: THREE.Scene; private bm!: THREE.BatchedMesh; private mat!: THREE.MeshStandardMaterial; private blob!: THREE.InstancedMesh; private ents = new Map<string, Entry>(); private pool: number[] = []; private cap = 256; private verts = 150000; private used = 0; private sig = NaN; private fx = 1e9; private fz = 0; private vr = 0;
  init(scene: THREE.Scene, _sim: SimView): void {
    this.scene = scene; this.mat = uberMaterial({ objectNoise: false, grime: .4, key: 'ground-item', fragLit: `{ float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.); float sw = fract(uTime * .16 - dot(vWfx.xz, vec2(.31, .23))); float gl = smoothstep(0., .02, sw) * smoothstep(.07, .02, sw); float dk = mix(1., .25, uNight); outgoingLight += (diffuseColor.rgb * (.10 + .30 * fr) + vec3(.09, .08, .06) * gl * (.35 + fr)) * dk; }` });
    this.make(); const t = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; void main(){ float d = 1. - smoothstep(.25, 1., length(vU)); gl_FragColor = vec4(.02, .02, .025, d * .42); }' });
    this.blob = new THREE.InstancedMesh(t, bm, 1024); this.blob.count = 0; this.blob.frustumCulled = false; this.blob.renderOrder = 1; scene.add(this.blob);
  }
  private make(): void { this.bm = new THREE.BatchedMesh(this.cap, this.verts, 1, this.mat); this.bm.castShadow = this.bm.receiveShadow = true; this.bm.frustumCulled = false; this.bm.sortObjects = false; this.scene.add(this.bm); this.ents.clear(); this.pool.length = 0; this.used = 0; }
  private reset(): void { this.bm.removeFromParent(); this.bm.dispose(); this.make(); }
  private entry(g: GroundItem): Entry {
    const it = g.item, gun = it.gun && PLATFORMS[it.gun.plat], pt = PARTS[it.id], t = gun || pt ? null : toolFor(it.id, ITEMS[it.id]); const key = gun ? weaponKey(it) : pt ? 'p:' + it.id : 'i:' + it.id; let e = this.ents.get(key); if (e) return e;
    const geo = pt ? liteGeo(it.id) : heldModel(it).geo, n = geo.attributes.position.count; if (this.used + n > this.verts) { this.verts = Math.ceil((this.used + n) * 1.6); this.bm.setGeometrySize(this.verts, 1); }
    const id = this.bm.addGeometry(geo); this.used += n; const lay = new THREE.Matrix4(); if (!t?.up && (gun || pt || t?.kind || t?.flat)) lay.makeRotationX(-Math.PI / 2); geo.computeBoundingBox(); const b = geo.boundingBox!.clone().applyMatrix4(lay), c = b.getCenter(new THREE.Vector3()); lay.premultiply(_m.makeTranslation(-c.x, -b.min.y + .014, -c.z)); b.getSize(_p); e = { id, lay, r: Math.hypot(_p.x, _p.z) / 2, rx: _p.x, rz: _p.z }; this.ents.set(key, e); return e;
  }
  update(ctx: FrameCtx): void {
    const L = ctx.sim.ground, F = ctx.focus; let h = L.length; for (let i = 0; i < L.length; i++) { const g = L[i]; h = (h * 31 + g.item.uid * 7 + g.x * 13 + g.z * 17) % 1e9; } if (h === this.sig && Math.abs(F.x - this.fx) + Math.abs(F.z - this.fz) < 3 && ctx.viewRadius === this.vr) return;
    this.sig = h; this.fx = F.x; this.fz = F.z; this.vr = ctx.viewRadius; if (this.used > MAXV) this.reset(); const R = ctx.viewRadius + 8; let n = 0; for (let i = 0; i < L.length && n < 1024; i++) {
      const g = L[i]; if ((g.x - F.x) ** 2 + (g.z - F.z) ** 2 > R * R) continue; const e = this.entry(g); if (n >= this.cap) { this.cap *= 2; this.bm.setInstanceCount(this.cap); } if (n >= this.pool.length) this.pool.push(this.bm.addInstance(e.id)); const k = this.pool[n], y = g.y ?? 0; this.bm.setGeometryIdAt(k, e.id); _m.compose(_p.set(g.x, y, g.z), _q.setFromAxisAngle(Y, -g.yaw), _s.set(1, 1, 1)).multiply(e.lay); this.bm.setMatrixAt(k, _m); this.bm.setVisibleAt(k, true);
      const d = ITEMS[g.item.id]; _c.set(0xffffff); if (d?.wear && toolFor(g.item.id, d).tint) _c.set(d.wear.color ?? 0x8a8474).multiplyScalar(1.5); this.bm.setColorAt(k, _c); this.blob.setMatrixAt(n, _m.compose(_p.set(g.x, y + .009, g.z), _q.setFromAxisAngle(Y, -g.yaw), _s.set(e.rx * 1.15 + .1, 1, e.rz * 1.25 + .1))); n++;
    } for (let i = n; i < this.pool.length; i++) this.bm.setVisibleAt(this.pool[i], false); this.blob.count = n; this.blob.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.bm.removeFromParent(); this.bm.dispose(); this.blob.removeFromParent(); this.blob.geometry.dispose(); (this.blob.material as THREE.Material).dispose(); this.blob.dispose(); this.mat.dispose(); }
}
