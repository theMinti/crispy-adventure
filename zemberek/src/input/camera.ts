// Kamera açma, kare gönderme ve hata metinleri. MediaPipe'a yalnız worker.ts dokunur; bu dosya dinamik import edilir.
import { MAX_HANDS, STRIDE, type FromWorker, type ToWorker } from './protocol';
export type CameraErrorCode = 'izin' | 'yok' | 'mesgul' | 'baglam' | 'iframe' | 'model' | 'desteksiz' | 'iptal';
const TEXT: Record<CameraErrorCode, string> = {
  izin: 'Kamera izni verilmedi. Adres çubuğundaki kamera simgesinden izin verip yeniden dene; istersen fareyle de yönetebilirsin.',
  yok: 'Kamera bulunamadı. Bir kamera takıp yeniden dene ya da fareyle yönet.',
  mesgul: 'Kamera açılamadı. Başka bir uygulama kullanıyor olabilir; onu kapatıp yeniden dene.',
  baglam: 'Tarayıcı kamerayı yalnız güvenli (https) sayfalarda açıyor. Oyunu https adresinden aç.',
  iframe: 'Oyun başka bir sayfanın içinde açıldığı için kameraya erişemiyor. Oyunu kendi sekmesinde aç.',
  model: 'El takibi modeli yüklenemedi. Bağlantını denetleyip yeniden dene.',
  desteksiz: 'Bu tarayıcı kamerayla el takibini desteklemiyor. Güncel bir Chrome, Edge, Firefox ya da Safari ile dene.',
  iptal: 'Kamera açma işlemi iptal edildi.',
};
export class CameraError extends Error { constructor(readonly code: CameraErrorCode, detail?: unknown) { super(TEXT[code]); this.name = 'CameraError'; if (detail !== undefined) this.cause = detail; } }
const framed = () => { try { return window.self !== window.top; } catch { return true; } };
/** çerçeve ilkesi kamerayı kapatmış mı; bilinmiyorsa null */
function policyAllows(): boolean | null { const d = document as Document & { permissionsPolicy?: { allowsFeature(f: string): boolean }; featurePolicy?: { allowsFeature(f: string): boolean } }; const p = d.permissionsPolicy ?? d.featurePolicy; try { return p ? p.allowsFeature('camera') : null; } catch { return null; } }
function mediaError(e: unknown): CameraError {
  const n = (e as DOMException)?.name ?? '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return new CameraError(framed() && policyAllows() !== true ? 'iframe' : 'izin', e);
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return new CameraError('yok', e);
  return new CameraError('mesgul', e);
}
export class CameraFeed {
  readonly video = document.createElement('video'); delegate: 'GPU' | 'CPU' | '' = ''; inferMs = 0; fps = 0; aspect = 4 / 3;
  private stream: MediaStream | null = null; private worker: Worker | null = null; private buf: Float32Array | null = new Float32Array(MAX_HANDS * STRIDE);
  private dead = false; private busy = false; private wait = false; private capT = 0; private lastT = 0; private cb = 0; private raf = 0; private stopWait: (() => void) | null = null;
  /** onHands: t = görüntünün yakalandığı an (sn, performance.now saati) */
  constructor(private readonly onHands: (t: number, n: number, d: Float32Array) => void, private readonly onLost: (e: CameraError) => void) {}
  async open(progress: (p: number, label: string) => void): Promise<void> {
    if (!window.isSecureContext) throw new CameraError('baglam');
    if (framed() && policyAllows() === false) throw new CameraError('iframe');
    if (!navigator.mediaDevices?.getUserMedia || typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new CameraError('desteksiz');
    progress(0.02, 'Kamera izni bekleniyor');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 }, facingMode: 'user' } }); }
    catch (e) { if ((e as DOMException)?.name !== 'OverconstrainedError') throw mediaError(e); try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }); } catch (e2) { throw mediaError(e2); } }
    if (this.dead) { this.close(); throw new CameraError('iptal'); }
    const v = this.video; v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = this.stream; this.stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (!this.dead) this.onLost(new CameraError('mesgul')); });
    try { await v.play(); } catch (e) { if (this.dead) throw new CameraError('iptal'); throw new CameraError('mesgul', e); }
    progress(0.1, 'El takibi modeli indiriliyor'); await this.startWorker(progress);
    if (this.dead) throw new CameraError('iptal');
    progress(1, 'Kamera hazır'); this.loop();
  }
  private startWorker(progress: (p: number, label: string) => void): Promise<void> {
    return new Promise((res, rej) => {
      this.stopWait = () => rej(new CameraError('iptal'));
      const w = this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'el-takibi' }); let ready = false;
      w.onerror = e => { e.preventDefault?.(); const x = new CameraError('model', e.message); if (ready) this.onLost(x); else rej(x); };
      w.onmessage = (e: MessageEvent<FromWorker>) => {
        const m = e.data;
        if (m.k === 'progress') progress(0.1 + 0.8 * m.p, m.label);
        else if (m.k === 'ready') { ready = true; this.delegate = m.delegate; this.inferMs = m.ms; res(); }
        else if (m.k === 'error') { const x = new CameraError('model', m.msg); if (ready) this.onLost(x); else rej(x); }
        else { this.buf = m.buf; this.busy = false; this.inferMs += (m.ms - this.inferMs) * 0.1; if (this.dead) return; if (this.lastT) this.fps += (1 / Math.max(0.005, m.t - this.lastT) - this.fps) * 0.1; this.lastT = m.t; this.onHands(m.t, m.n, m.buf); if (this.wait) this.send(); }
      };
      const base = new URL(import.meta.env.BASE_URL + 'models/', document.baseURI); const url = (f: string) => new URL(f, base).href;
      w.postMessage({ k: 'init', js: url('wasm/vision_wasm_module_internal.js'), wasm: url('wasm/vision_wasm_module_internal.wasm'), model: url('hand_landmarker.task') } satisfies ToWorker);
    });
  }
  private loop(): void {
    const v = this.video;
    if ('requestVideoFrameCallback' in v) { const f = (now: number, m: VideoFrameCallbackMetadata) => { if (this.dead) return; this.cb = v.requestVideoFrameCallback(f); const c = m.captureTime; this.frame((c && c <= now + 5 && now - c < 250 ? c : now - 25) / 1000); }; this.cb = v.requestVideoFrameCallback(f); }
    else { let last = -1; const f = () => { if (this.dead) return; this.raf = requestAnimationFrame(f); const c = (v as HTMLVideoElement).currentTime; if (c !== last) { last = c; this.frame(performance.now() / 1000 - 0.03); } }; f(); }
  }
  private frame(t: number): void { this.capT = t; if (this.busy) this.wait = true; else this.send(); }
  /** işçi boşaldıkça hep en taze kare gider; kuyruk birikmez */
  private send(): void {
    const v = this.video; this.wait = false; if (this.dead || !this.buf || v.readyState < 2 || !v.videoWidth) return; this.busy = true; this.aspect = v.videoWidth / v.videoHeight; const t = this.capT;
    createImageBitmap(v).then(bmp => { const b = this.buf; if (this.dead || !b || !this.worker) { bmp.close(); this.busy = false; return; } this.buf = null; this.worker.postMessage({ k: 'frame', t, bmp, buf: b } satisfies ToWorker, [bmp, b.buffer as ArrayBuffer]); }, () => { this.busy = false; });
  }
  close(): void {
    this.dead = true; this.stopWait?.(); const v = this.video; if (this.cb) v.cancelVideoFrameCallback?.(this.cb); cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; v.srcObject = null; this.worker?.terminate(); this.worker = null;
  }
}
