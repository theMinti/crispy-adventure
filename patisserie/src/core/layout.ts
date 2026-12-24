// Dünya ölçüsü METRE, y yukarı. Mutfak z∈[-6.5,-0.2], dükkân z∈[0,6], cadde z>6. Oyuncu mutfakta -z'ye, tezgâhta +z'ye (müşteriye) bakar.
import type { StationId } from './types';
export type V3 = readonly [number, number, number];
export const ROOM = { x0: -4.5, x1: 4.5, kz0: -6.5, kz1: -0.2, sz0: 0, sz1: 6, h: 3.2, wall: 0.2 } as const;
/** Mutfakla dükkân arasındaki bölme duvarı z∈[-0.2,0]; x∈[-2.8,2.8] arası y<2.5 açıklık */
export const PASS = { x0: -2.8, x1: 2.8, h: 2.5 } as const;
export const TOP = 0.92; // çalışma tezgâhı üst yüzeyi
export const ISLAND = { x: 0, z: -3.2, w: 3.6, d: 1.1, y: TOP } as const;
/** Tartı adası üzerindeki kâse merkezi (terazinin üstü y=TOP+0.045) ve malzeme dizisi yayı */
export const BOWL: V3 = [0, TOP + 0.045, -3.0];
export const LINEUP = { z: -3.52, x0: -0.98, x1: 0.98, y: TOP, max: 10 } as const;
export const SHEET: V3 = [0, TOP, -3.05]; // şekil verirken tepsi/kalıp merkezi
export const MIXER: V3 = [1.42, TOP, -3.12]; // ayaklı mikserin tabanı, ön yüzü +z
export const BACK = { z: -6.13, d: 0.74, y: TOP } as const; // arka tezgâh hattı ortası
export const FRIDGE = { p: [-3.92, 0, -6.08] as V3, w: 0.95, h: 2.05, d: 0.8 };
export const STOVE = { p: [-2.35, 0, -6.13] as V3, w: 0.95, h: TOP, d: 0.74 }; // tencere: [-2.35, TOP+0.03, -6.05]
export const POT: V3 = [-2.35, TOP + 0.035, -6.03];
export const OVEN = { p: [-0.45, 0, -6.1] as V3, w: 1.1, h: 1.95, d: 0.8 }; // cam kapı y∈[0.85,1.65]; 3 raf
export const SINK = { x: 2.2, z: -6.13 }; // üstünde pencere: x∈[1.3,3.1], y∈[1.15,2.45]
export const RACK = { p: [3.98, 0, -4.75] as V3, w: 0.75, h: 1.75, d: 0.62 }; // soğutma arabası, ön yüzü -x
export const DECOR: V3 = [-3.62, TOP, -2.4]; // döner tabla tabanı; masa x∈[-4.4,-3.05], z∈[-3.4,-1.4]
export const PACKT: V3 = [3.62, TOP, -1.95]; // paketleme masası; x∈[3.05,4.4], z∈[-2.95,-0.95]
export const COUNTER = { x0: -2.7, x1: 2.7, z0: 0.95, z1: 1.65, y: 1.02 } as const; // satış tezgâhı
export const CASE = { x0: 0.1, x1: 2.7, y0: 0.12, y1: 1.36, z0: 0.95, z1: 1.68 } as const; // vitrin: 3 raf × 4 göz
export const REGISTER: V3 = [-0.45, 1.02, 1.2];
export const HANDOVER: V3 = [-1.45, 1.02, 1.3]; // paketin teslim edildiği yer
/** Müşterinin durduğu yerler; -z'ye bakarlar. Kapı: x=-3.0, z=6 */
export const QUEUE: V3[] = [[-1.4, 0, 2.35], [-0.35, 0, 2.45], [-2.35, 0, 2.6], [0.9, 0, 2.75], [2.1, 0, 2.9]];
export const DOOR: V3 = [-3.0, 0, 6]; export const STREET_SPAWN: V3[] = [[-6.6, 0, 7.6], [6.8, 0, 7.8]];
export const SEATS: { p: V3; yaw: number }[] = [{ p: [2.55, 0, 4.0], yaw: Math.PI / 2 }, { p: [3.85, 0, 4.0], yaw: -Math.PI / 2 }, { p: [2.55, 0, 5.15], yaw: Math.PI / 2 }, { p: [3.85, 0, 5.15], yaw: -Math.PI / 2 }];
/** Kamera durakları: konum, bakış noktası, FOV (dikey), odak uzaklığı için hedef */
export const STATIONS: Record<StationId, { p: V3; look: V3; fov: number; focus?: V3 }> = {
  title: { p: [-3.4, 1.7, 14.2], look: [0.3, 2.05, 6], fov: 38 },
  shop: { p: [-0.75, 1.72, -0.35], look: [-0.62, 1.3, 2.6], fov: 50, focus: [-0.9, 1.45, 2.4] },
  display: { p: [1.4, 1.62, 3.55], look: [1.4, 0.82, 1.3], fov: 40, focus: [1.4, 0.9, 1.5] },
  bench: { p: [0, 1.84, -1.8], look: [0, 1.04, -3.24], fov: 48, focus: BOWL },
  mixer: { p: [1.0, 1.78, -2.4], look: [1.4, 1.1, -3.08], fov: 42, focus: [1.42, 1.1, -3.0] },
  stove: { p: [-2.2, 1.72, -4.85], look: [-2.35, 1.0, -6.05], fov: 42, focus: POT },
  oven: { p: [-0.1, 1.45, -4.2], look: [-0.45, 1.2, -6.0], fov: 42, focus: [-0.45, 1.2, -5.75] },
  fridge: { p: [-2.95, 1.55, -4.25], look: [-3.92, 1.1, -6.0], fov: 46, focus: [-3.92, 1.2, -5.8] },
  rack: { p: [2.55, 1.6, -4.2], look: [3.95, 1.05, -4.8], fov: 44, focus: [3.9, 1.1, -4.75] },
  decor: { p: [-2.78, 1.42, -1.95], look: [-3.6, 1.05, -2.4], fov: 37, focus: [-3.62, 1.0, -2.4] },
  pack: { p: [2.6, 1.55, -1.5], look: [3.6, 1.0, -1.95], fov: 40, focus: PACKT },
  office: { p: [1.9, 2.0, -0.7], look: [-1.6, 1.1, -4.6], fov: 46 },
  overview: { p: [3.75, 2.75, -0.55], look: [-0.9, 0.75, -4.3], fov: 50 },
};
