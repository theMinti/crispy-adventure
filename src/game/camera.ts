import * as THREE from 'three';
import { clamp } from '../core/rng';
import type { TerrainView } from '../core/types';

/** İzometrik kamera kolu: odak noktası, yaw, uzaklık; hepsi yumuşatılmış. */
export class CameraRig {
  cam = new THREE.PerspectiveCamera(26, 1, 2, 900); focus = new THREE.Vector3(80, 0, 80); yaw = Math.PI / 4; dist = 78; tx = 80; tz = 80; tyaw = Math.PI / 4; tdist = 78; min = 26; max = 165; shake = 0; private sh = 0; private size = 192;
  setMap(n: number): void { this.size = n; }
  jump(x: number, z: number): void { this.tx = this.focus.x = x; this.tz = this.focus.z = z; this.clampT(); }
  pan(dx: number, dy: number): void { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.tx += -s * -dx + -c * -dy * -1; this.tz += c * -dx + -s * -dy * -1; this.clampT(); }
  zoom(f: number): void { this.tdist = clamp(this.tdist * f, this.min, this.max); }
  private clampT(): void { this.tx = clamp(this.tx, 4, this.size - 4); this.tz = clamp(this.tz, 4, this.size - 4); }
  pitch(d = this.dist): number { return 0.7 + 0.24 * clamp((d - this.min) / 110, 0, 1); }
  update(dt: number, terrain: TerrainView | null, shakeAdd: number, time: number, shakeMul: number, yBase = 0): void {
    const k = 1 - Math.exp(-dt * 11), kz = 1 - Math.exp(-dt * 8); this.focus.x += (this.tx - this.focus.x) * k; this.focus.z += (this.tz - this.focus.z) * k; this.yaw += (this.tyaw - this.yaw) * kz; this.dist += (this.tdist - this.dist) * kz;
    const y = (terrain ? terrain.baseHeightAt(this.focus.x, this.focus.z) : 0) + yBase; this.focus.y += (y - this.focus.y) * k;
    this.sh = Math.min(1.4, this.sh + shakeAdd); this.sh *= Math.exp(-dt * 4.2); const a = this.sh * this.sh * this.dist * 0.011 * shakeMul, p = this.pitch(), cp = Math.cos(p), c = this.cam;
    c.position.set(this.focus.x + Math.cos(this.yaw) * cp * this.dist + Math.sin(time * 41) * a, this.focus.y + Math.sin(p) * this.dist + Math.sin(time * 53 + 1) * a, this.focus.z + Math.sin(this.yaw) * cp * this.dist + Math.sin(time * 47 + 2) * a); c.up.set(0, 1, 0); c.lookAt(this.focus.x, this.focus.y, this.focus.z); c.near = Math.max(2, this.dist * 0.2); c.far = this.dist + 420; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
