// Kamera yönetmeni: menü gezintisi, afiş bakışı, kürsü, selam.
import * as THREE from 'three';
import { EYE, FOV, LOOK, PLAY, ZONES, ZONE_IDS } from '../core/layout';
import type { FrameCtx } from '../core/types';
export type Shot = 'hall' | 'poster' | 'tune' | 'podium' | 'audience' | 'broken';
const E = new THREE.Vector3(EYE.x, EYE.y, EYE.z), L = new THREE.Vector3(LOOK.x, LOOK.y, LOOK.z);
export class Director {
  shot: Shot = 'hall'; private t = 0; private k = 1; private dur = 1; private p0 = new THREE.Vector3(5.5, 3.4, 15); private l0 = new THREE.Vector3(0, 2.4, -6); private p = new THREE.Vector3(); private l = new THREE.Vector3(); private curP = new THREE.Vector3(5.5, 3.4, 15); private curL = new THREE.Vector3(0, 2.4, -6); private pan = 0; private tilt = 0; private kick = 0;
  go(s: Shot, dur = 2.2) { if (s === this.shot) return; this.shot = s; this.p0.copy(this.curP); this.l0.copy(this.curL); this.t = 0; this.k = 0; this.dur = Math.max(0.01, dur); }
  punch(a: number) { this.kick = Math.max(this.kick, a); }
  private target(c: FrameCtx, p: THREE.Vector3, l: THREE.Vector3) {
    const t = c.time; const m = c.reducedMotion ? 0.15 : 1;
    switch (this.shot) {
      case 'hall': { const a = t * 0.045 * m; p.set(Math.sin(a) * 5.5, 3.1 + Math.sin(a * 1.7) * 0.7, 11.5 + Math.cos(a) * 3.5); l.set(Math.sin(a * 0.8) * 1.2, 2.6, -8); break; }
      case 'poster': p.set(Math.sin(t * 0.12) * 0.5 * m, 4.6, -2.6 + Math.sin(t * 0.09) * 0.3 * m); l.set(0, 1.7, -12); break;
      case 'tune': p.set(-1.4 + this.t * 0.12, 2.25, 1.7 - this.t * 0.1); l.set(0.4, 1.4, -6); break;
      case 'audience': p.set(0, 1.95 + this.t * 0.03, -0.25 - this.t * 0.12); l.set(Math.sin(t * 0.25) * 1.2 * m, 2.7, 12); break;
      case 'broken': p.copy(E); p.y -= Math.min(0.35, this.t * 0.12); l.copy(L); l.y -= Math.min(0.7, this.t * 0.25); break;
      default: {
        let px = 0, py = 0; for (const z of ZONE_IDS) { px += c.attention[z] * ZONES[z].x; py += c.attention[z] * (ZONES[z].y - 0.4); }
        const f = 1 - Math.exp(-c.dt * 2.2); this.pan += (Math.max(-1, Math.min(1, px)) * 0.42 - this.pan) * f; this.tilt += (py * 0.12 - this.tilt) * f; this.kick *= Math.exp(-c.dt * 9);
        const b = Math.sin(c.beat * Math.PI * 2) * 0.004 * m; p.set(E.x + this.pan * 0.12, E.y + b - this.kick * 0.012 * m, E.z); l.set(L.x + this.pan, L.y + this.tilt + c.dyn * 0.12, L.z);
      }
    }
  }
  update(c: FrameCtx, w: number, h: number) {
    this.t += c.dt; this.k = Math.min(1, this.k + c.dt / this.dur); this.target(c, this.p, this.l); const e = this.k * this.k * (3 - 2 * this.k);
    // selama dönüşte bakış yarım tur atar: hedef yön küresel olarak döndürülür
    this.curP.lerpVectors(this.p0, this.p, e);
    if (e < 1) { const a0 = Math.atan2(this.l0.x - this.p0.x, this.l0.z - this.p0.z), a1 = Math.atan2(this.l.x - this.p.x, this.l.z - this.p.z); let d = a1 - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); const a = a0 + d * e; const r0 = Math.hypot(this.l0.x - this.p0.x, this.l0.z - this.p0.z), r1 = Math.hypot(this.l.x - this.p.x, this.l.z - this.p.z), r = r0 + (r1 - r0) * e; this.curL.set(this.curP.x + Math.sin(a) * r, this.l0.y + (this.l.y - this.l0.y) * e, this.curP.z + Math.cos(a) * r); }
    else this.curL.copy(this.l);
    const cam = c.camera, asp = w / h; cam.position.copy(this.curP); cam.lookAt(this.curL);
    // oyun düzleminin ±1.5 birimi yatayda sığsın
    const need = Math.atan((1.5 * PLAY.s) / Math.abs(PLAY.cz - EYE.z)); const v = 2 * Math.atan(Math.tan(need) / asp) * 180 / Math.PI; const fov = Math.min(98, Math.max(FOV, v)); if (Math.abs(cam.fov - fov) > 0.01 || Math.abs(cam.aspect - asp) > 1e-3) { cam.fov = fov; cam.aspect = asp; cam.updateProjectionMatrix(); }
  }
}
