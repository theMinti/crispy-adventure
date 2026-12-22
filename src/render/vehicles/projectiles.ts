// ProjectilesRenderer: roket, füze, top mermisi, havan, bomba, jet, balistik füze gövdeleri + motor ışıması. Dumanı fx modülü yapar.
import * as THREE from 'three';
import { clamp, hash2, lerp } from '../../core/rng';
import type { MapData, Projectile, SimView } from '../../core/types';
import type { FrameCtx, RenderModule } from '../shared/env';
import { GeoBuilder } from '../shared/geo';
import { uberMaterial } from '../shared/worldfx';
import { GLOW, GlowBatch } from './glow';
import { jetEast, jetWest, PROJ, type JetModel } from './models_air';

/** okunurluk ölçeği */
const SCALE: Record<string, number> = { rocket: 1.45, atgm: 1.35, shell: 1.6, mortar: 1.5, howitzer: 1.4, mlrs: 1.15, grenade: 1.5, smoke: 1.4, bomb: 1.3, ballistic: 1.15, jet_w: 0.9, jet_e: 0.86 };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();

export class ProjectilesRenderer implements RenderModule {
  private scene!: THREE.Scene; private group = new THREE.Group(); private mat!: THREE.MeshStandardMaterial; private glow!: GlowBatch; private meshes: Record<string, THREE.InstancedMesh> = {}; private keys: string[] = []; private jets: Record<string, JetModel> = {};
  init(scene: THREE.Scene, _map: MapData, _sim: SimView): void {
    this.scene = scene; this.group.name = 'projectiles'; scene.add(this.group); this.mat = uberMaterial({ objectNoise: true, weather: false, fow: false, cloud: false, grime: 0.45, key: 'proj' });
    const add = (k: string, g: THREE.BufferGeometry, cap: number) => { const m = new THREE.InstancedMesh(g, this.mat, cap); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = `proj-${k}`; this.meshes[k] = m; this.keys.push(k); this.group.add(m); };
    for (const k in PROJ) { const g = new GeoBuilder(); PROJ[k as keyof typeof PROJ](g); add(k, g.build(), k === 'ballistic' || k === 'bomb' ? 16 : 64); }
    this.jets.jet_w = jetWest(); this.jets.jet_e = jetEast(); add('jet_w', this.jets.jet_w.geo, 8); add('jet_e', this.jets.jet_e.geo, 8); this.glow = new GlowBatch(384); this.group.add(this.glow.mesh);
  }
  update(ctx: FrameCtx): void {
    for (const k of this.keys) this.meshes[k].count = 0; const G = this.glow; G.begin(); const P = ctx.sim.projectiles;
    for (let i = 0; i < P.length; i++) { const p = P[i]; if (p.alive && (p.layer === 1) === ctx.underground && this.seen(p, ctx)) this.one(p, ctx); }
    for (const k of this.keys) { const m = this.meshes[k]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; } G.end();
  }
  /** sis altındaki mermi gizli; jet ve balistik füze gökte olduğundan hep görünür */
  private seen(p: Projectile, ctx: FrameCtx): boolean {
    if (ctx.reveal || p.kind === 'jet' || p.kind === 'ballistic') return true; const N = ctx.sim.map.size; return ctx.sim.fog(ctx.viewer)[clamp(p.z | 0, 0, N - 1) * N + clamp(p.x | 0, 0, N - 1)] === 2;
  }
  private one(p: Projectile, ctx: FrameCtx): void {
    const jet = p.kind === 'jet', key = jet ? (p.faction === 'west' ? 'jet_w' : 'jet_e') : this.meshes[p.kind] ? p.kind : 'shell', M = this.meshes[key], a = ctx.alpha, sd = hash2(p.id, 5), S = SCALE[key], G = this.glow;
    _p.set(lerp(p.px, p.x, a), lerp(p.py, p.y, a), lerp(p.pz, p.z, a)); _d.set(p.vx, p.vy, p.vz); if (_d.lengthSq() < 1e-6) _d.set(p.x - p.px, p.y - p.py, p.z - p.pz); if (_d.lengthSq() < 1e-8) _d.copy(X); _d.normalize();
    // hız vektörüne hizala, "yukarı" dünyaya yakın kalsın
    if (Math.abs(_d.y) > 0.995) _q.setFromUnitVectors(X, _d); else { _z.crossVectors(_d, Y).normalize(); _u.crossVectors(_z, _d); _m.makeBasis(_d, _u, _z); _q.setFromRotationMatrix(_m); }
    if (p.kind === 'grenade' || p.kind === 'smoke') { _q1.setFromAxisAngle(_z.set(0.3, 0.2, 1).normalize(), -p.age * (9 + sd * 5)); _q.multiply(_q1); }
    else if (jet) { const pull = p.vy > 2 ? 0.5 : 0; _q1.setFromAxisAngle(X, (sd - 0.5) * 0.3 + (sd > 0.5 ? 1 : -1) * pull * clamp(p.vy / 30, 0, 1)); _q.multiply(_q1); }
    else if (p.kind !== 'mortar') { _q1.setFromAxisAngle(X, p.age * (p.kind === 'shell' || p.kind === 'howitzer' ? 40 : p.kind === 'ballistic' ? 0.8 : 6) + sd * 6); _q.multiply(_q1); }
    if (M.count < M.instanceMatrix.count) _m.compose(_p, _q, _s.set(S, S, S)).toArray(M.instanceMatrix.array as Float32Array, M.count++ * 16);
    const x = _p.x, y = _p.y, z = _p.z, dx = _d.x, dy = _d.y, dz = _d.z; const back = (o: number, L: number, R: number, r: number, g: number, b: number, I: number, h: number, mode: number = GLOW.flame) => G.add(mode, x - dx * o * S, y - dy * o * S, z - dz * o * S, -dx, -dy, -dz, L, R, r, g, b, I, sd, h);
    const burn = (t: number) => 1 - clamp((p.age - t) / 0.4, 0, 1);
    switch (p.kind) {
      case 'rocket': back(0.78, 1.7, 0.12, 1, 0.45, 0.13, 2, 0.7); break;
      case 'atgm': back(0.6, 1.0, 0.11, 1, 0.5, 0.2, 1.7, 0.5); break;
      case 'mlrs': { const b = burn(2.2); if (b > 0) back(1.25, 4.2 * b, 0.2, 1, 0.45, 0.14, 2.6 * b, 1.3 * b); break; }
      case 'shell': back(-0.2, 7, 0.14, 1, 0.62, 0.25, 3.6, 0.7, GLOW.streak); break;
      case 'howitzer': back(0.3, 2.2, 0.08, 1, 0.75, 0.5, 0.12, 0, GLOW.streak); break;
      case 'mortar': back(0.4, 1.2, 0.05, 1, 0.85, 0.7, 0.08, 0, GLOW.streak); break;
      case 'ballistic': { G.add(GLOW.beam, x + dx * 4.15 * S, y + dy * 4.15 * S, z + dz * 4.15 * S, -dx, -dy, -dz, 5.2, 2.1, 1, 0.4, 0.11, 1.5, sd, 1.8); if (p.vy > 0) back(3.8, 7, 0.55, 1, 0.6, 0.25, 5, 3.2); else back(3.6, 9, 0.4, 1, 0.45, 0.2, 0.3, 0, GLOW.streak); break; } // burunda plazma kılıfı
      case 'jet': { const J = this.jets[key]; for (const n of J.nozzles) { _u.set(n[0], n[1], n[2]).multiplyScalar(S).applyQuaternion(_q).add(_p); if (p.faction === 'west') G.add(GLOW.jet, _u.x, _u.y, _u.z, -dx, -dy, -dz, 4.6, J.nozzleR * S, 0.45, 0.62, 1, 2.4, sd, 1.1); else G.add(GLOW.jet, _u.x, _u.y, _u.z, -dx, -dy, -dz, 5.6, J.nozzleR * S, 1, 0.55, 0.3, 2.6, sd, 1.3); }
        for (const n of J.tips) { _u.set(n[0], n[1], n[2]).multiplyScalar(S).applyQuaternion(_q).add(_p); G.add(GLOW.streak, _u.x, _u.y, _u.z, -dx, -dy, -dz, 15, 0.06, 0.8, 0.88, 1, 0.14, sd, 0); } break; } // kanat ucu yoğuşma izi
    }
  }
  dispose(): void { for (const k of this.keys) { this.meshes[k].geometry.dispose(); this.meshes[k].dispose(); } this.mat.dispose(); this.glow.dispose(); this.scene.remove(this.group); this.group.clear(); this.keys.length = 0; this.meshes = {}; }
}
