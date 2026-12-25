// Dünya ızgarasından kroki: yeni oyun ekranındaki harita ve HUD'daki gürültü göstergesinin altlığı.
import { E, G, type World } from '../../core/types';
import { edgeKind } from '../../core/grid';
type RGB = [number, number, number, number];
export interface MapInk { bg: RGB; grass: RGB; road: RGB; dirt: RGB; water: RGB; field: RGB; forest: RGB; roof: RGB; wall: RGB; tree: RGB; line: RGB }
/** Açık kâğıtta mürekkep */
export const PAPER_INK: MapInk = { bg: [201, 204, 186, 255], grass: [193, 197, 174, 255], road: [226, 226, 212, 255], dirt: [207, 200, 176, 255], water: [118, 142, 148, 255], field: [184, 180, 146, 255], forest: [161, 171, 145, 255], roof: [88, 94, 86, 255], wall: [29, 35, 32, 255], tree: [104, 120, 96, 255], line: [110, 119, 104, 255] };
/** Koyu HUD plakasında soluk kroki */
export const NIGHT_INK: MapInk = { bg: [16, 20, 18, 0], grass: [16, 20, 18, 0], road: [90, 98, 88, 95], dirt: [80, 84, 72, 60], water: [70, 104, 120, 130], field: [70, 74, 60, 60], forest: [50, 66, 52, 110], roof: [120, 126, 112, 70], wall: [186, 191, 174, 235], tree: [92, 112, 86, 150], line: [150, 155, 140, 170] };
/** px: karo başına piksel (≥2 iyi). x0,z0,n verilirse yalnız o kare. */
export function drawMap(w: World, ink: MapInk, px = 2, x0 = 0, z0 = 0, n = w.N, out = document.createElement('canvas')): HTMLCanvasElement {
  const W = n * px, im = new ImageData(W, W), d = im.data; if (out.width !== W) out.width = out.height = W;
  const put = (x: number, y: number, c: RGB) => { if (x < 0 || y < 0 || x >= W || y >= W) return; const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3]; };
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const wx = x0 + x, wz = z0 + z; if (wx < 0 || wz < 0 || wx >= w.N || wz >= w.N) continue; const i = wz * w.N + wx, g = w.ground[i], roof = w.bld[i] > 0;
    const c = roof ? ink.roof : g === G.asphalt || g === G.cobble || g === G.sidewalk || g === G.concrete ? ink.road : g === G.water ? ink.water : g === G.field ? ink.field : g === G.forest ? ink.forest : g === G.dirt || g === G.gravel || g === G.sand ? ink.dirt : ink.grass;
    for (let b = 0; b < px; b++) for (let a = 0; a < px; a++) { const X = x * px + a, Y = z * px + b; put(X, Y, g === G.field && !roof && (wx * px + a + wz * px + b) % 6 === 0 ? ink.line : g === G.water && (wz * px + b) % 5 === 0 ? ink.line : c); }
  }
  const t = Math.max(1, Math.round(px / 3));
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const wx = x0 + x, wz = z0 + z; if (wx < 0 || wz < 0 || wx >= w.N || wz >= w.N) continue; const i = wz * w.N + wx;
    for (const s of [0, 1]) { const k = edgeKind(w, i * 2 + s); if (k === E.none || k === E.door || k === E.window && px > 3) continue; const c = k === E.fence || k === E.low || k === E.gate || k === E.hedge ? ink.line : ink.wall; for (let a = 0; a < px; a++) for (let b = 0; b < t; b++) s ? put(x * px + b, z * px + a, c) : put(x * px + a, z * px + b, c); } }
  for (const T of w.trees) { if (T.felled !== undefined) continue; const x = Math.round((T.x - x0) * px), y = Math.round((T.z - z0) * px), r = T.kind === 'bush' ? 0 : Math.max(1, Math.round(px * .5)); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r) put(x + a, y + b, ink.tree); }
  out.getContext('2d')!.putImageData(im, 0, 0); return out;
}
