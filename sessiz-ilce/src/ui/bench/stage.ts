// Tezgâhın 3B sahnesi. Renderer yalnız ekran açıkken yaşar; dispose() her şeyi geri verir.
import * as THREE from 'three';
import type { GunState } from '../../core/types';
import { env } from '../../render/shared/env';
import { orderedSlots } from './logic';
import { assembleWeapon, releaseModel, setExplode, slotTransforms, studioEnv, type SlotAt } from './models';
import { buildRoom, type Room } from './room';
import { ghostMaterial } from './shaders';

export interface Anchor { key: string; x: number; y: number; back: boolean }
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const FOV = 26, GHOST = 0xa9c4cf, WARM = 0xffc98a, BAD = 0xc8452f;

/** Paylaşılan dünya uniform'larını tezgâh çizimi süresince nötrler (görüş maskesi, gece, yağmur silaha yansımasın), sonra geri koyar. */
const blackLight = (() => { let t: THREE.DataTexture | null = null; return () => { if (!t) { t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; } return t; }; })();
function withNeutralEnv(f: () => void): void {
  const e = env as unknown as Record<string, { value: unknown }>, n: Record<string, unknown> = { uLight: blackLight(), uVisRect: new THREE.Vector4(0, 0, 256, 0), uCut: new THREE.Vector4(1, 0, 3.2, 0), uWet: 0, uSnow: 0, uRain: 0, uNight: 0, uHaze: new THREE.Vector2(0, .25), uCloud: new THREE.Vector4(.012, .014, .45, 0) }, old: Record<string, unknown> = {};
  for (const k in n) if (e[k]) { old[k] = e[k].value; e[k].value = n[k]; } try { f(); } finally { for (const k in old) e[k].value = old[k]; }
}

export class Stage {
  readonly canvas: HTMLCanvasElement; private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(FOV, 1, .05, 12); private room: Room;
  private rig = new THREE.Group(); private hold = new THREE.Group(); private model: THREE.Group | null = null; private ghost: THREE.Group | null = null;
  private gun: GunState | null = null; private slots: Record<string, SlotAt> = {}; private rest = new Map<string, THREE.Vector3>(); private mid = new Map<string, THREE.Vector3>() /*takılı parçanın orta noktası: etiket çizgisi buraya gider*/; private fly = new Map<string, number>();
  private yaw = -.32; private tYaw = -.32; private tilt = .1; private tTilt = .1; private zoom = 1; private tZoom = 1; private exp = 0; private tExp = 0; private dist = 2.4; private center = new THREE.Vector3(); private tCenter = new THREE.Vector3(); private focus = new THREE.Vector3(); private span = [1, 1]; private t = 0; private snap = true;
  private marks: THREE.Mesh[] = []; private mWarm = ghostMaterial(WARM, { fill: .1, lines: 0, overlay: true }); private mBad = ghostMaterial(BAD, { fill: .45, lines: 1, overlay: true }); private mGhost = ghostMaterial(GHOST, { fill: .34 }); private mGhostBad = ghostMaterial(BAD, { fill: .34 });
  private selKey: string | null = null; private falling: string[] = []; private hidden: string | null = null; private reveal = 1; private w = 2; private h = 2; private frac = .56;  private ray = new THREE.Raycaster();

  constructor(quality: string) {
    this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); this.canvas = this.r.domElement; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, quality === 'low' ? 1 : 1.5));
    this.r.shadowMap.enabled = quality !== 'low'; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.15;
    this.scene.background = new THREE.Color(0x0a0c0a); this.room = buildRoom(quality === 'low' ? 0 : quality === 'medium' ? 1024 : 2048); this.scene.add(this.room.group, this.rig); this.rig.add(this.hold);
    // Lambanın yanında iki sessiz yardımcı: önden soğuk dolgu, arkadan kenar ışığı (gölgesiz).
    const fill = new THREE.DirectionalLight(0xb4c0c4, 1.15), rim = new THREE.DirectionalLight(0xbcd0d8, .8); fill.position.set(-.6, .5, 1.6); rim.position.set(.9, .9, -1.4); this.scene.add(fill, rim, new THREE.HemisphereLight(0x5a6a6c, 0x3a2e24, 1));
    this.rig.position.set(0, .3, .1); this.scene.environment = studioEnv(this.r); this.scene.environmentIntensity = .55;
  }
  setSize(w: number, h: number, centerFrac: number): void { this.frac = centerFrac; if (w === this.w && h === this.h) return; this.w = Math.max(2, w); this.h = Math.max(2, h); this.r.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); }

  /** Gösterilen silah. Değişen yuvalardaki parça yerine uçarak oturur. */
  setGun(g: GunState | null, fresh = false): void {
    const old = this.gun; this.clearModel(); this.gun = g; if (!g) return; const same = old && old.plat === g.plat && !fresh; const m = assembleWeapon(g, { detail: true }); this.model = m; this.shadows(m, true); this.hold.add(m); this.slots = slotTransforms(g); this.rest.clear(); setExplode(m, 0); for (const c of m.children) this.rest.set(c.userData.slot, c.position.clone());
    this.fly.clear(); if (same) for (const k in g.parts) if (old.parts[k]?.id !== g.parts[k].id) this.fly.set(k, 1);
    this.measure(m); if (!same) { this.snap = true; this.tZoom = 1; } this.mark();
  }
  private measure(m: THREE.Group): void {
    const b = new THREE.Box3(), s = new THREE.Vector3(), q = this.hold.quaternion.clone(), p = this.hold.position.clone(), rq = this.rig.quaternion.clone(), rp = this.rig.position.clone(); this.hold.position.set(0, 0, 0); this.rig.quaternion.identity(); this.rig.position.set(0, 0, 0); this.rig.updateMatrixWorld(true);
    for (const [i, k] of [[1, 1], [0, 0]]) { setExplode(m, k); m.updateMatrixWorld(true); b.setFromObject(m); b.getSize(s); this.span[i] = Math.max(s.x, s.y * 1.6); } b.getCenter(this.tCenter); this.mid.clear(); for (const c of m.children) { b.setFromObject(c); if (b.isEmpty()) continue; const p0 = b.getCenter(new THREE.Vector3()), k = c.userData.slot as string; if (k === 'barrel') p0.x = b.min.x + (b.max.x - b.min.x) * .8; if (k === 'stock' || k === 'mag') p0.lerp(new THREE.Vector3(k === 'stock' ? b.min.x : p0.x, k === 'mag' ? b.min.y : p0.y, p0.z), .35); this.mid.set(k, p0); } this.hold.quaternion.copy(q); this.hold.position.copy(p); this.rig.quaternion.copy(rq); this.rig.position.copy(rp);
  }
  private shadows(m: THREE.Object3D, on: boolean): void { m.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = on; o.receiveShadow = on; } }); }
  private clearMarks(): void { for (const m of this.marks) m.removeFromParent(); this.marks.length = 0; }
  private clearModel(): void { this.clearMarks(); this.setGhost(null, null); if (this.model) { this.model.removeFromParent(); releaseModel(this.model); } this.model = null; }
  private over(key: string, mat: THREE.Material): void { const c = this.model?.children.find(a => a.userData.slot === key); if (!c) return; const L: THREE.Mesh[] = []; c.traverse(o => { if ((o as THREE.Mesh).isMesh) L.push(o as THREE.Mesh); }); for (const m of L) { const h = new THREE.Mesh(m.geometry, mat); h.renderOrder = 3; h.userData.mark = true; m.add(h); this.marks.push(h); } }
  private mark(): void { this.clearMarks(); if (this.selKey && !this.falling.includes(this.selKey)) this.over(this.selKey, this.mWarm); for (const k of this.falling) this.over(k, this.mBad); }
  select(key: string | null): void { this.selKey = key; this.mark(); }
  /** Sökülünce düşecek parçaları kızartır. */
  warn(keys: string[]): void { if (keys.join() === this.falling.join()) return; this.falling = keys; this.mark(); }
  /** Önizleme: gun içindeki key yuvasının parçası hayalet olarak çizilir. */
  setGhost(gun: GunState | null, key: string | null, bad = false): void {
    if (this.ghost) { this.ghost.removeFromParent(); this.ghost = null; } if (this.hidden) { const c = this.model?.children.find(a => a.userData.slot === this.hidden); if (c) c.visible = true; this.hidden = null; }
    if (!gun || !key || !this.model) return; const g = assembleWeapon(gun, { detail: true }), mat = bad ? this.mGhostBad : this.mGhost; let hit = false; const b = new THREE.Box3();
    for (const c of g.children) { c.visible = c.userData.slot === key; if (c.visible) { hit = true; c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const own = m.material as THREE.Material; if (own.userData.wear) own.dispose(); m.material = mat; m.castShadow = m.receiveShadow = false; m.renderOrder = 4; m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!); } }); } }
    if (!hit) return; mat.uniforms.uX.value.set(b.min.x, b.max.x); this.ghost = g; this.hold.add(g); this.reveal = 0; const c = this.model.children.find(a => a.userData.slot === key); if (c) { c.visible = false; this.hidden = key; }
  }
  explode(on: boolean): void { this.tExp = on ? 1 : 0; } get exploded(): boolean { return this.tExp > .5; }
  rotate(dx: number, dy: number): void { this.tYaw += dx * .0085; this.tTilt = Math.max(-1.35, Math.min(1.45, this.tTilt + dy * .007)); }
  dolly(f: number): void { this.tZoom = Math.max(.35, Math.min(1.7, this.tZoom * f)); }
  resetView(): void { this.tYaw = Math.round((this.tYaw + .32) / (Math.PI * 2)) * Math.PI * 2 - .32; this.tTilt = .1; this.tZoom = 1; }

  update(dt: number): void {
    this.t += dt; const s = this.snap ? 1e3 : 1; this.snap = false;
    this.yaw = damp(this.yaw, this.tYaw, 12, dt); this.tilt = damp(this.tilt, this.tTilt, 12, dt); this.zoom = damp(this.zoom, this.tZoom, 9 * s, dt); this.exp = damp(this.exp, this.tExp, 5.5, dt); if (Math.abs(this.exp - this.tExp) < .002) this.exp = this.tExp; this.center.lerp(this.tCenter, 1 - Math.exp(-7 * s * dt)); this.reveal = Math.min(1, this.reveal + dt * 3.2);
    for (const [k, v] of this.fly) { const n = v - dt * 2.6; if (n <= 0) this.fly.delete(k); else this.fly.set(k, n); }
    if (this.model) { setExplode(this.model, this.exp); for (const [k, v] of this.fly) { const c = this.model.children.find(a => a.userData.slot === k), d = this.slots[k]?.dir; if (c && d) { const e = v * v * .16; c.position.x += d[0] * e; c.position.y += d[1] * e; c.position.z += d[2] * e; } } }
    if (this.ghost) setExplode(this.ghost, this.exp);
    const bob = Math.sin(this.t * .9) * .004; this.rig.position.y = .31 + bob; this.rig.quaternion.setFromAxisAngle(X, this.tilt).multiply(_q.setFromAxisAngle(Y, this.yaw)); this.hold.position.copy(this.center).negate(); this.rig.updateMatrixWorld(true);
    // uzaklık: silah orta alanın genişliğine sığsın
    const tan = Math.tan(FOV * Math.PI / 360), len = Math.max(.36, THREE.MathUtils.lerp(this.span[0], this.span[1], this.exp)), fit = len / (.84 * this.frac * 2 * tan * this.cam.aspect); this.dist = damp(this.dist, fit, 5 * s, dt);
    _w.set(0, 0, 0); if (this.selKey && this.slots[this.selKey]) { this.anchor(this.selKey, _v); _w.copy(_v).sub(this.rig.position).multiplyScalar(.26); } this.focus.lerp(_w, 1 - Math.exp(-4 * s * dt)); const D = this.dist * this.zoom * (this.selKey ? .95 : 1);
    _v.copy(this.rig.position).add(this.focus); _v.y -= .02 * D; this.cam.position.set(_v.x, _v.y + D * .21, _v.z + D * .977); this.cam.lookAt(_v); this.cam.updateMatrixWorld();
    for (const m of [this.mWarm, this.mBad, this.mGhost, this.mGhostBad]) m.uniforms.uTime.value = this.t; this.mWarm.uniforms.uK.value = .34 + .1 * Math.sin(this.t * 3); this.mBad.uniforms.uK.value = .6; this.mGhost.uniforms.uReveal.value = this.mGhostBad.uniforms.uReveal.value = this.reveal;
    this.room.update(this.t, dt); withNeutralEnv(() => this.r.render(this.scene, this.cam));
  }
  private anchor(k: string, out: THREE.Vector3): void {
    const a = this.slots[k], c = this.model?.children.find(x => x.userData.slot === k) ?? this.ghost?.children.find(x => x.userData.slot === k), r0 = this.rest.get(k), mid = this.mid.get(k); if (mid) out.copy(mid); else out.set(a.pos[0], a.pos[1], a.pos[2]); if (c && r0) out.add(c.position).sub(r0); else { const e = this.exp * .1; out.x += a.dir[0] * e; out.y += a.dir[1] * e; out.z += a.dir[2] * e; } this.hold.localToWorld(out);
  }
  /** Yuvaların ekrandaki yeri (CSS piksel). */
  anchors(): Anchor[] { if (!this.gun) return []; return orderedSlots(this.gun).filter(k => this.slots[k]).map(key => { this.anchor(key, _v); const back = _v.z < this.rig.position.z - .02; _v.project(this.cam); return { key, x: (_v.x * .5 + .5) * this.w, y: (-_v.y * .5 + .5) * this.h, back }; }); }
  /** Ekran noktasındaki parçanın yuvası ('body' dahil) ya da null. */
  pick(x: number, y: number): string | null { if (!this.model) return null; this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); for (const h of this.ray.intersectObject(this.model, true)) { if (h.object.userData.mark) continue; let o: THREE.Object3D | null = h.object; while (o && o.parent !== this.model) o = o.parent; if (o?.visible) return o.userData.slot; } return null; }
  get info() { return this.r.info.render; }
  dispose(): void {
    this.clearModel(); this.gun = null; this.room.dispose(); for (const m of [this.mWarm, this.mBad, this.mGhost, this.mGhostBad]) m.dispose(); this.scene.environment?.dispose(); this.scene.environment = null; this.scene.clear(); this.r.dispose(); this.r.forceContextLoss(); this.canvas.remove();
  }
}
