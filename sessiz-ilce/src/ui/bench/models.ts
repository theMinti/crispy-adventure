// Silah modellerine tek kapı (render/weapons). Geometriler orada önbelleklidir, burada yalnız parça başına üretilen malzemeler bırakılır.
import type * as THREE from 'three';
export { assembleWeapon, setExplode, slotTransforms, studioEnv, type SlotAt } from '../../render/weapons';
export function releaseModel(g: THREE.Object3D): void { g.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m?.userData?.wear) m.dispose(); }); }
