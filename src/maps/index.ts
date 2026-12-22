// Harita girişi: buildMap (saf, Node'da çalışır) + drawMapPreview (2B pafta önizlemesi).
import type { MapData, MapId } from '../core/types';
import type { BuildOpts } from './kit';
import { drawSheet } from './preview';
import { city } from './city';
import { desert } from './desert';
import { factory } from './factory';
import { forest } from './forest';
import { steppe } from './steppe';

const BUILD: Record<MapId, (o: BuildOpts) => MapData> = { steppe, city, desert, forest, factory };
export function buildMap(id: MapId, opts: BuildOpts = {}): MapData { return (BUILD[id] ?? steppe)(opts); }

const cache = new Map<MapId, MapData>();
/** Topoğrafik pafta önizlemesi. Canvas'ın width/height piksel boyutunu kullanır; kareyi doldurur. ≥340 px'te yer adları yazılır. */
export function drawMapPreview(id: MapId, canvas: HTMLCanvasElement): void { let m = cache.get(id); if (!m) cache.set(id, m = buildMap(id)); drawSheet(m, canvas); }
