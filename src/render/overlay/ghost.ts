import * as THREE from 'three';
import { FOOTPRINT } from '../../core/layout';
import type { FactionId, FortType } from '../../core/types';
import { GHOST_FRAG, GHOST_VERT } from './shaders';
import type { Col } from './draw';

// Fort modülü yoksa derleme kırılmasın: glob eşleşmezse boş nesne döner, kutuya düşülür.
type FortMod = { fortGeometry?: (type: FortType, faction: FactionId) => unknown };
const FORTS = import.meta.glob('../forts/index.ts', { eager: true }) as Record<string, FortMod>;

/** Yerleştirilecek tahkimatın yarı saydam hayaleti: soluk arka geçiş + derinlik ön geçişi + tarama çizgili asıl geçiş (3 çağrı, yalnız fort aracında). */
export class Ghost {
  readonly group = new THREE.Group(); private meshes: THREE.Mesh[] = []; private cache = new Map<string, THREE.BufferGeometry>(); private own: THREE.BufferGeometry[] = []; private col = { value: new THREE.Color() }; private mats: THREE.Material[] = [];
  constructor(uT: { value: number }, uGain: { value: number }) {
    const mk = (alpha: number, p: THREE.ShaderMaterialParameters) => new THREE.ShaderMaterial({ vertexShader: GHOST_VERT, fragmentShader: GHOST_FRAG, transparent: true, depthWrite: false, uniforms: { uCol: this.col, uT, uGain, uAlpha: { value: alpha } }, ...p });
    this.mats = [mk(0.3, { depthFunc: THREE.GreaterDepth }), mk(0, { depthWrite: true, colorWrite: false }), mk(1, {})];
    this.mats.forEach((m, i) => { const o = new THREE.Mesh(undefined, m); o.renderOrder = 895 + i; o.frustumCulled = false; this.meshes.push(o); this.group.add(o); }); this.group.visible = false;
  }
  private geo(type: FortType, f: FactionId): THREE.BufferGeometry {
    const key = type + f; let g = this.cache.get(key); if (g) return g;
    try { for (const k in FORTS) { const r = FORTS[k].fortGeometry?.(type, f) as THREE.BufferGeometry | { geometry?: THREE.BufferGeometry } | undefined; const c = r && ('isBufferGeometry' in r ? r as THREE.BufferGeometry : (r as { geometry?: THREE.BufferGeometry }).geometry); if (c?.attributes?.position) g = c; } } catch (e) { console.warn('[overlay] fortGeometry', type, e); }
    if (!g) { const F = FOOTPRINT[type] ?? FOOTPRINT.sandbag; g = new THREE.BoxGeometry(F.w, F.h, F.d).translate(0, F.h / 2, 0); this.own.push(g); }
    this.cache.set(key, g); return g;
  }
  show(type: FortType, f: FactionId, x: number, y: number, z: number, yaw: number, c: Col): void {
    const g = this.geo(type, f); for (const m of this.meshes) m.geometry = g; this.col.value.setRGB(c[0], c[1], c[2]); this.group.position.set(x, y + 0.02, z); this.group.rotation.y = -yaw; this.group.visible = true;
  }
  hide(): void { this.group.visible = false; }
  dispose(): void { this.group.removeFromParent(); this.mats.forEach(m => m.dispose()); this.own.forEach(g => g.dispose()); this.cache.clear(); }
}
