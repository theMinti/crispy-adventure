import * as THREE from 'three';
import type { StationId, Weather } from '../../core/types';
export type Quality = 'low' | 'med' | 'high';
/** Bütün shaderların paylaştığı uniformlar. Malzemelerine bu NESNELERİ (kopyasını değil) bağla. */
export const env = { uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(-0.45, 0.75, 0.48).normalize() }, uSunColor: { value: new THREE.Color(1, 0.93, 0.82) }, uWet: { value: 0 }, uSnow: { value: 0 }, uNight: { value: 0 } };
export interface Ctx { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; time: number; dt: number; quality: Quality; hour: number; weather: Weather; station: StationId; open: boolean }
export interface RenderModule { group: THREE.Group; init?(ctx: Ctx): void | Promise<void>; update(ctx: Ctx): void; setQuality?(q: Quality): void }
