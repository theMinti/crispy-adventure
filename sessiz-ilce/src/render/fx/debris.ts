// Katı küçük parçalar: mermi/av fişeği kovanı, cam, yonga/sıva/et. CPU'da sekmeli fizik; durunca maliyeti sıfır, yerde kalır (halka tampon).
import * as THREE from 'three';
import { E, type World } from '../../core/types';
import { edgeBetween, edgeKind, inside } from '../../core/grid';
import { GeoBuilder } from '../shared/geo';
import { uberMaterial } from '../shared/worldfx';

const S = 14; // x y z vx vy vz yaw wyaw tum wtum sx sy sz rest(yükseklik)
const _c = new THREE.Color();
class Kind {
  mesh: THREE.InstancedMesh; d: Float32Array; head = 0; n = 0; mov: Int16Array; nm = 0; private isMov: Uint8Array; private lo = 1e9; private hi = -1; private clo = 1e9; private chi = -1; t0: Float32Array;
  constructor(scene: THREE.Scene, public cap: number, geo: THREE.BufferGeometry, public bounce: number, mat: THREE.Material, name: string) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; this.mesh.name = 'fx-' + name; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); this.d = new Float32Array(cap * S); this.mov = new Int16Array(cap); this.isMov = new Uint8Array(cap); this.t0 = new Float32Array(cap); scene.add(this.mesh);
  }
  spawn(t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, col: number, shade: number, r1: number, r2: number, r3: number): void {
    const i = this.head; this.head = (this.head + 1) % this.cap; if (this.n < this.cap) this.n++; const o = i * S, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = r1 * 6.283; d[o + 7] = (r2 - .5) * 14; d[o + 8] = r3 * 6.283; d[o + 9] = (r1 - .5) * 40; d[o + 10] = sx; d[o + 11] = sy; d[o + 12] = sz; d[o + 13] = Math.min(sy, sz) * .5 + .012; this.t0[i] = t0;
    _c.set(col).multiplyScalar(shade); const a = this.mesh.instanceColor!.array as Float32Array; a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; if (i < this.clo) this.clo = i; if (i > this.chi) this.chi = i;
    if (!this.isMov[i]) { this.isMov[i] = 1; this.mov[this.nm++] = i; } this.write(i, false);
  }
  private write(i: number, hide: boolean): void {
    const o = i * S, d = this.d, m = this.mesh.instanceMatrix.array as Float32Array, q = i * 16, cy = Math.cos(d[o + 6]), sy = Math.sin(d[o + 6]), ct = Math.cos(d[o + 8]), st = Math.sin(d[o + 8]), k = hide ? 0 : 1, X = d[o + 10] * k, Y = d[o + 11] * k, Z = d[o + 12] * k;
    m[q] = cy * ct * X; m[q + 1] = st * X; m[q + 2] = -sy * ct * X; m[q + 4] = -cy * st * Y; m[q + 5] = ct * Y; m[q + 6] = sy * st * Y; m[q + 8] = sy * Z; m[q + 9] = 0; m[q + 10] = cy * Z; m[q + 12] = d[o]; m[q + 13] = d[o + 1]; m[q + 14] = d[o + 2]; m[q + 15] = 1; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  step(dt: number, now: number, w: World): void {
    const d = this.d;
    for (let a = 0; a < this.nm; a++) {
      const i = this.mov[a], o = i * S; if (now < this.t0[i]) { this.write(i, true); continue; } let rest = false; const px = d[o], pz = d[o + 2];
      d[o + 4] -= 9.8 * dt; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 6] += d[o + 7] * dt; d[o + 8] += d[o + 9] * dt;
      const cx = Math.floor(px), cz = Math.floor(pz), nx = Math.floor(d[o]), nz = Math.floor(d[o + 2]);
      if ((cx !== nx || cz !== nz) && inside(w, d[o], d[o + 2]) && inside(w, px, pz)) { // duvardan sek
        const zf = cx === nx, k = zf || cz === nz ? edgeKind(w, edgeBetween(w, cx, cz, nx, nz)) : E.none; if (k === E.wall || k === E.built || k === E.garage || (k === E.low || k === E.window) && d[o + 1] < .9) { d[o] = px; d[o + 2] = pz; if (zf) d[o + 5] *= -.35; else d[o + 3] *= -.35; }
      }
      const g = d[o + 13]; if (d[o + 1] < g) { d[o + 1] = g; if (Math.abs(d[o + 4]) < .55) rest = true; else { d[o + 4] *= -this.bounce; d[o + 3] *= .55; d[o + 5] *= .55; d[o + 7] *= .6; d[o + 9] *= -.55; } }
      if (rest) { d[o + 8] = Math.round(d[o + 8] / Math.PI) * Math.PI; d[o + 3] = d[o + 5] = 0; this.isMov[i] = 0; this.mov[a] = this.mov[--this.nm]; a--; } this.write(i, false);
    }
    this.mesh.count = this.n; if (this.hi >= 0) { const b = this.mesh.instanceMatrix; b.clearUpdateRanges(); b.addUpdateRange(this.lo * 16, (this.hi - this.lo + 1) * 16); b.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
    if (this.chi >= 0) { const b = this.mesh.instanceColor!; b.clearUpdateRanges(); b.addUpdateRange(this.clo * 3, (this.chi - this.clo + 1) * 3); b.needsUpdate = true; this.clo = 1e9; this.chi = -1; }
  }
  clear(): void { this.n = this.head = this.nm = 0; this.isMov.fill(0); this.mesh.count = 0; }
}

export class Debris {
  brass: Kind; hull: Kind; shard: Kind; chip: Kind; private all: Kind[]; private mats: THREE.Material[];
  constructor(scene: THREE.Scene) {
    const w = 0xffffff, m = uberMaterial({ grime: .2, key: 'fxdeb' }), glass = uberMaterial({ grime: 0, key: 'fxgl', params: { transparent: true, opacity: .72, side: THREE.DoubleSide } }); this.mats = [m, glass];
    // birim: x=boy 1, y=z=çap 1
    const brass = new GeoBuilder().set({ c: w, rough: .3, metal: .75, emis: .05 }).cyl(.5, .5, .72, 8, -.1, 0, 0, { rz: Math.PI / 2, smooth: true }).cyl(.36, .5, .14, 8, .33, 0, 0, { rz: -Math.PI / 2 }).cyl(.36, .36, .14, 8, .46, 0, 0, { rz: Math.PI / 2, c: 0x6a6258 }).cyl(.55, .55, .06, 8, -.48, 0, 0, { rz: Math.PI / 2 }).build();
    const hull = new GeoBuilder().set({ c: w, rough: .55 }).cyl(.5, .5, .76, 8, .12, 0, 0, { rz: Math.PI / 2, smooth: true }).cyl(.4, .4, .02, 8, .5, 0, 0, { rz: Math.PI / 2, c: 0x2a2420 }).cyl(.54, .54, .26, 8, -.38, 0, 0, { rz: Math.PI / 2, c: 0xd8b26a, metal: .7, rough: .3, smooth: true }).build();
    const sh = new GeoBuilder().set({ c: w, rough: .08, metal: .1, emis: .02 }).extrude([[-.5, -.2], [.5, -.42], [.18, .5]], .12, 0, 0, 0, { rx: Math.PI / 2 }).build();
    const chip = new GeoBuilder().set({ c: w, rough: .9 }).box(1, 1, 1, 0, 0, 0, { jitter: .22, taper: [.7, .55] }).build();
    this.brass = new Kind(scene, 320, brass, .42, m, 'brass'); this.hull = new Kind(scene, 96, hull, .3, m, 'hull'); this.shard = new Kind(scene, 420, sh, .22, glass, 'shard'); this.chip = new Kind(scene, 520, chip, .25, m, 'chip'); this.all = [this.brass, this.hull, this.shard, this.chip];
    this.shard.mesh.renderOrder = 6;
  }
  step(dt: number, now: number, w: World): void { for (const k of this.all) k.step(dt, now, w); }
  clear(): void { for (const k of this.all) k.clear(); }
  dispose(): void { for (const k of this.all) { k.mesh.geometry.dispose(); k.mesh.dispose(); k.mesh.removeFromParent(); } for (const m of this.mats) m.dispose(); }
}
