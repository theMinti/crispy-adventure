import * as THREE from 'three'; import type { Decor } from '../../core/types'; import type { DecorModel, DecorSurface } from '../contracts';
// YER TUTUCU — decor ajanı doldurur
export function createDecor(_s: DecorSurface, _d: Decor, _seed = 1): DecorModel { const group = new THREE.Group(); return { group, set() {}, live() {}, ghost() {}, dispose() {} }; }
export function createTopping(_id: string): THREE.Object3D { return new THREE.Mesh(new THREE.SphereGeometry(0.008), new THREE.MeshStandardMaterial({ color: 0xcc3344 })); }
