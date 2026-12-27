/// <reference lib="webworker" />
// El takibi işçisi: MediaPipe HandLandmarker (Google, Apache-2.0) ana iş parçacığını kilitlemesin diye ayrı işçide çalışır.
import { HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { MAX_HANDS, STRIDE, type FromWorker, type ToWorker } from './protocol';
const W = self as unknown as DedicatedWorkerGlobalScope; const post = (m: FromWorker, tr: Transferable[] = []) => W.postMessage(m, tr);

// Bu işçi kamera görüntüsü görür: yalnız oyunun kendi dosyalarına istek atabilsin. (Kitaplığın npm yapısı kullanım ölçümlerini odml.pa.googleapis.com'a yollar; kapatma seçeneği yok, burada kesilir.)
const allowed = new Set<string>([W.location.origin]); const net = W.fetch.bind(W);
W.fetch = (r: RequestInfo | URL, i?: RequestInit) => { const u = new URL(r instanceof Request ? r.url : String(r), W.location.href); return u.protocol === 'blob:' || u.protocol === 'data:' || allowed.has(u.origin) ? net(r, i) : Promise.reject(new TypeError('dış istek kapalı: ' + u.origin)); };

let forced = false, hl: HandLandmarker | null = null, delegate: 'GPU' | 'CPU' = 'GPU', lastTs = 0, files: { js: string; wasm: string; model: Uint8Array } | null = null;
async function download(urls: string[], sizes: number[]): Promise<Uint8Array<ArrayBuffer>[]> {
  const got = urls.map(() => 0), total = sizes.reduce((a, b) => a + b, 0); let shown = -1;
  const tell = () => { const p = Math.min(1, got.reduce((a, b, i) => a + Math.min(b, sizes[i]), 0) / total); if (p - shown > 0.01) { shown = p; post({ k: 'progress', p, label: 'El takibi modeli indiriliyor' }); } };
  return Promise.all(urls.map(async (u, i) => {
    const r = await net(u); if (!r.ok || !r.body || /text\/html/.test(r.headers.get('content-type') ?? '')) throw new Error(`${u}: ${r.status}`);
    const parts: Uint8Array[] = [], rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[i] += value.length; tell(); }
    const out = new Uint8Array(got[i]); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }));
}
const create = (d: 'GPU' | 'CPU') => HandLandmarker.createFromOptions({ wasmLoaderPath: files!.js, wasmBinaryPath: files!.wasm }, { baseOptions: { modelAssetBuffer: files!.model.slice(), delegate: d }, runningMode: 'VIDEO', numHands: MAX_HANDS, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.45 });
const stamp = () => (lastTs = Math.max(lastTs + 1, performance.now()));
/** boş görüntüyle ısıt; ortalama süre (ms) */
function warm(h: HandLandmarker): number { const c = new OffscreenCanvas(640, 480); const g = c.getContext('2d')!; g.fillStyle = '#777'; g.fillRect(0, 0, 640, 480); h.detectForVideo(c, stamp()); const t = performance.now(); for (let i = 0; i < 3; i++) h.detectForVideo(c, stamp()); return (performance.now() - t) / 3; }
/** yazılımsal GPU (SwiftShader, llvmpipe...) el modelinde CPU'dan kat kat yavaştır */
function softGpu(): boolean { try { const g = new OffscreenCanvas(1, 1).getContext('webgl2'); if (!g) return true; const x = g.getExtension('WEBGL_debug_renderer_info'); const n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(n); } catch { return true; } }
async function toCpu(): Promise<void> { const c = await create('CPU'); const ms = warm(c); try { hl?.close(); } catch { /* bağlam düşmüş */ } hl = c; delegate = 'CPU'; post({ k: 'ready', delegate, ms }); }
async function init(js: string, wasm: string, model: string, only?: 'GPU' | 'CPU'): Promise<void> {
  for (const u of [js, wasm, model]) allowed.add(new URL(u).origin);
  const [j, w, m] = await download([js, wasm, model], [345266, 13793942, 7819105]);
  files = { js: URL.createObjectURL(new Blob([j], { type: 'text/javascript' })), wasm: URL.createObjectURL(new Blob([w], { type: 'application/wasm' })), model: m };
  post({ k: 'progress', p: 1, label: 'El takibi hazırlanıyor' });
  let ms = Infinity; if (only === 'GPU' || (!only && !softGpu())) try { hl = await create('GPU'); ms = warm(hl); } catch (e) { console.info('GPU ile el takibi açılamadı, CPU deneniyor', e); hl?.close(); hl = null; }
  if (ms > 45 && only !== 'GPU') { try { const cpu = await create('CPU'); const mc = warm(cpu); if (mc < ms) { hl?.close(); hl = cpu; delegate = 'CPU'; ms = mc; } else cpu.close(); } catch (e) { if (!hl) throw e; } }
  post({ k: 'ready', delegate, ms });
}
function pack(r: HandLandmarkerResult, b: Float32Array): number {
  const n = Math.min(MAX_HANDS, r.landmarks.length);
  for (let h = 0; h < n; h++) { let o = h * STRIDE; const c = r.handedness[h]?.[0]; b[o++] = c?.categoryName === 'Right' ? 1 : 0; b[o++] = c?.score ?? 0.5; const L = r.landmarks[h], G = r.worldLandmarks[h] ?? L; for (let i = 0; i < 21; i++) { b[o++] = L[i].x; b[o++] = L[i].y; } for (let i = 0; i < 21; i++) { b[o++] = G[i].x; b[o++] = G[i].y; b[o++] = G[i].z; } }
  return n;
}
let fails = 0, slow = 0;
W.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.k === 'init') { forced = !!m.only; try { await init(m.js, m.wasm, m.model, m.only); } catch (x) { post({ k: 'error', fatal: true, msg: String((x as Error)?.message ?? x) }); } return; }
  const t0 = performance.now(); let n = 0;
  try { if (hl) n = pack(hl.detectForVideo(m.bmp, stamp()), m.buf); fails = 0; } catch { fails++; }
  const ms = performance.now() - t0; if (delegate === 'GPU' && !forced) slow = ms > 90 ? slow + 1 : Math.max(0, slow - 1);
  m.bmp.close(); post({ k: 'hands', t: m.t, n, buf: m.buf, ms }, [m.buf.buffer as ArrayBuffer]);
  // GPU bağlamı düştüyse ya da sürekli yavaşsa CPU'ya geç
  if (fails >= 3 || slow >= 10) { const f = fails; fails = slow = 0; try { if (delegate === 'CPU') throw new Error('el takibi durdu'); await toCpu(); } catch (y) { if (f) post({ k: 'error', fatal: true, msg: String(y) }); } }
};
