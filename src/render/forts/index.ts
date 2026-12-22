// KÜL HATTI — tahkimat, karargâh, bayrak ve tünel modülü.
import type * as THREE from 'three';
import type { FactionId, FortType } from '../../core/types';
import { fortModel } from './models';

/** Yerleştirme hayaleti için tek geometri: position, normal, color, aMat (+ aPart/aPiv). Ön = +X, taban y=0. Paylaşımlı ve önbellekli: dispose etme, değiştirme. */
export function fortGeometry(type: FortType, faction: FactionId): THREE.BufferGeometry { return fortModel(type, faction, true); }
export { FortsRenderer } from './forts';
export { FlagsRenderer } from './flags';
export { TunnelRenderer } from './tunnel';
