// Girdi modülü: fare+klavye, dokunma, kamerayla el takibi. Özgün.
import * as THREE from 'three';
import { PLAY, ZONES, ZONE_IDS } from '../core/layout';
import type { Gesture, IInput, InputFrame, ZoneId } from '../core/types';
import type { CameraFeed } from './camera';
import { Hands } from './hands';
import { IctusDetector } from './ictus';
import { Trail, type PathBuf } from './path';
export { nearestOnPath, pathAt, type Near, type PathBuf } from './path';
const LIFT = 1 / 1.1, KEYS: Record<string, ZoneId> = { KeyA: 'tiz', KeyS: 'tahta', KeyD: 'bakir', KeyF: 'pes' };
const TAP_T = 0.24, TAP_PX = 16;
interface Touch { id: number; role: 'baton' | 'lift' | 'wait' | 'none'; t0: number; x0: number; y0: number; x: number; y: number; moved: boolean; mate: number }
export class Input implements IInput {
  readonly frame: InputFrame = { source: 'fare', right: { active: false, x: 0, y: 0, vx: 0, vy: 0 }, left: { active: true, x: -0.95, y: -0.55, vx: 0, vy: 0, lift: 0, fist: false } };
  /** bagetin ölçülen (öngörüsüz) yolu, en az ~0.7 sn; kamerada t görüntünün yakalandığı andır, yani son örnek şimdiden `latency` kadar eskidir */
  readonly path: PathBuf;
  /** false iken (menüler) hareket yayılmaz, tuşlar yutulmaz; imleç yine izlenir */
  enabled = true;
  /** kamera oyun sırasında düşerse (fiş, model hatası) Türkçe iletiyle çağrılır; girdi fareye dönmüştür */
  onCameraLost: ((message: string) => void) | null = null;
  /** kameranın son ölçüm gecikmesi (sn, yumuşatılmış); fare ve dokunmada 0 */
  latency = 0;
  /** tezgâh ve arayüz için; el noktaları `data` (bkz protocol.ts) */
  readonly cam = { on: false, n: 0, data: null as Float32Array | null, fps: 0, inferMs: 0, delegate: '' };
  readonly hands: Hands;
  private trail = new Trail(512); private det: IctusDetector; private subs = new Set<(g: Gesture) => void>(); private off = new AbortController();
  private feed: CameraFeed | null = null; private token = 0; private _mirror = true;
  private px = 0; private py = 0; private hasPtr = false; private ptrT = -9; private touch = false; private space = false; private fistT = -9; private touchLift = -1; private lastX = 0; private lastY = 0; private lastLx = 0; private lastLy = 0; private fresh = true;
  private touches: Touch[] = []; private ray = new THREE.Vector3(); private org = new THREE.Vector3(); private pt: [number, number] = [0, 0]; private oldTouch: string;
  constructor(private readonly canvas: HTMLElement, private readonly camera: THREE.PerspectiveCamera) {
    this.path = this.trail; this.det = new IctusDetector(i => this.emit({ k: 'ictus', t: i.t, x: i.x, y: i.y, dx: i.dx, dy: i.dy, force: i.force }));
    this.hands = new Hands({ right: (t, x, y) => { if (this.frame.source === 'kamera') this.sample(t, x, y); }, cue: (t, zone) => this.emit({ k: 'cue', t, zone }), cut: t => { this.fistT = now(); this.emit({ k: 'cut', t }); } });
    this.oldTouch = canvas.style.touchAction; canvas.style.touchAction = 'none'; const o = { signal: this.off.signal }, w = window;
    w.addEventListener('pointermove', e => this.move(e), o); w.addEventListener('pointerdown', e => this.down(e), o); w.addEventListener('pointerup', e => this.up(e, false), o); w.addEventListener('pointercancel', e => this.up(e, true), o);
    document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this.hasPtr = false; }, o); canvas.addEventListener('contextmenu', e => e.preventDefault(), o);
    w.addEventListener('keydown', e => this.key(e, true), o); w.addEventListener('keyup', e => this.key(e, false), o); w.addEventListener('blur', () => { this.space = false; this.touches.length = 0; this.touchLift = -1; }, o);
  }
  /** true: kamera ayna gibi (varsayılan). Zaten ters çevrilmiş sanal kameralarda false */
  get mirror(): boolean { return this._mirror; }
  set mirror(v: boolean) { this._mirror = v; this.hands.mirror = v; this.flip(); }
  onGesture(cb: (g: Gesture) => void): () => void { this.subs.add(cb); return () => { this.subs.delete(cb); }; }
  /** kamera uyumunu baştan öğren (yeni oyuncu) */
  recalibrate(): void { this.hands.recalibrate(); }
  private emit(g: Gesture): void { if (this.enabled) for (const f of this.subs) f(g); }
  private sample(t: number, x: number, y: number): void { const T = this.trail; if (T.n && t < T.t[T.last]) t = T.t[T.last]; T.push(t, x, y); this.det.push(t, x, y); }
  private source(s: InputFrame['source']): void { if (this.frame.source === s) return; this.frame.source = s; this.trail.clear(); this.det.reset(); this.det.win = s === 'kamera' ? 0.075 : s === 'dokunma' ? 0.055 : 0.045; this.det.stretch = s === 'kamera' ? 1.7 : 1.25; this.fresh = true; if (s !== 'kamera') this.latency = 0; }
  /** ekran pikseli → oyun düzlemi (kamera ışını PLAY.cz ile kesişir) */
  private project(cx: number, cy: number): boolean {
    const r = this.canvas.getBoundingClientRect(); if (!r.width || !r.height) return false; const v = this.ray, o = this.org.setFromMatrixPosition(this.camera.matrixWorld);
    v.set((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, 0.5).unproject(this.camera).sub(o); const k = (PLAY.cz - o.z) / v.z; if (!(k > 0) || !isFinite(k)) return false;
    this.pt[0] = (o.x + v.x * k - PLAY.cx) / PLAY.s; this.pt[1] = (o.y + v.y * k - PLAY.cy) / PLAY.s; return true;   // = worldToPlay, tahsissiz
  }
  private moveTo(e: PointerEvent, dy: number): void {
    const list = e.getCoalescedEvents?.(), n = list?.length ?? 0, T = this.trail;
    for (let i = 0; i < Math.max(1, n); i++) {
      const c = n ? list[i] : e, t = stamp(c); if (!this.project(c.clientX, c.clientY + dy)) continue;
      if (T.n && t - T.t[T.last] > 0.03) this.sample(t - 0.008, T.x[T.last], T.y[T.last]);   // imleç bu ana dek duruyordu
      this.sample(t, this.pt[0], this.pt[1]);
    }
    this.px = e.clientX; this.py = e.clientY + dy; this.hasPtr = true; this.ptrT = now();
  }
  private get handsLive(): boolean { return this.cam.on && this.hands.R.seen > now() - 1.5; }
  private move(e: PointerEvent): void {
    if (e.pointerType === 'mouse') { if (this.handsLive) return; this.touch = false; this.source('fare'); this.camera.updateWorldMatrix(true, false); this.moveTo(e, 0); return; }
    const p = this.touches.find(a => a.id === e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (!p.moved && Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_PX) p.moved = true;
    if (p.role === 'wait' && p.moved) this.assign(p);
    if (p.role === 'baton') this.moveTo(e, this.rise()); else if (p.role === 'lift' && p.moved) this.touchLift = this.liftOf(p.y);
  }
  /** baget parmağın altında kalmasın: biraz yukarıda */
  private rise(): number { return -Math.min(70, this.canvas.clientHeight * 0.09); }
  private liftOf(y: number): number { const r = this.canvas.getBoundingClientRect(); return clamp((0.82 - (y - r.top) / r.height) / 0.6, 0, 1); }
  private assign(p: Touch): void { const r = this.canvas.getBoundingClientRect(), right = p.x0 > r.left + r.width / 2; const role = right ? 'baton' : 'lift'; p.role = this.touches.some(o => o !== p && o.role === role) ? 'none' : role; if (p.role === 'baton') { this.trail.clear(); this.det.reset(); this.fresh = true; } }
  private down(e: PointerEvent): void {
    if (ui(e.target)) return;
    if (e.pointerType === 'mouse') { if (e.button === 0) { this.fistT = now(); this.emit({ k: 'cut', t: stamp(e) }); } return; }
    if (!this.handsLive) { this.source('dokunma'); this.touch = true; } this.camera.updateWorldMatrix(true, false);
    const p: Touch = { id: e.pointerId, role: 'wait', t0: stamp(e), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, mate: -1 };
    for (const o of this.touches) if (!o.moved && p.t0 - o.t0 < 0.15 && o.mate < 0) { o.mate = p.id; p.mate = o.id; break; }
    this.touches.push(p); const r = this.canvas.getBoundingClientRect(); if (p.mate < 0 && p.x0 > r.left + r.width / 2 && !this.zoneAt(p, 0.3)) { this.assign(p); if (p.role === 'baton') this.moveTo(e, this.rise()); }
  }
  private zoneAt(p: Touch, max: number): ZoneId | null { if (!this.project(p.x0, p.y0)) return null; let b: ZoneId | null = null, d = max; for (const z of ZONE_IDS) { const a = Math.hypot(ZONES[z].x - this.pt[0], ZONES[z].y - this.pt[1]); if (a < d) { d = a; b = z; } } return b; }
  private up(e: PointerEvent, cancel: boolean): void {
    if (e.pointerType === 'mouse') return; const i = this.touches.findIndex(a => a.id === e.pointerId); if (i < 0) return; const p = this.touches[i], t = stamp(e); this.touches.splice(i, 1);
    if (p.role === 'baton') this.hasPtr = false; if (p.role === 'lift') this.touchLift = -1; if (cancel || p.moved || t - p.t0 > TAP_T) return;
    const mate = p.mate >= 0 ? this.touches.find(a => a.id === p.mate) : undefined;
    if (mate) { mate.mate = -2; return; }                                              // çiftin ilki kalktı: kararı ikincisi verir
    if (p.mate === -2) { this.fistT = now(); this.emit({ k: 'cut', t: p.t0 }); return; }
    const r = this.canvas.getBoundingClientRect(), z = this.zoneAt(p, p.x0 < r.left + r.width / 2 ? 9 : 0.4); if (z) this.emit({ k: 'cue', t: p.t0, zone: z });
  }
  private key(e: KeyboardEvent, on: boolean): void {
    if (e.code === 'Space' && !on) this.space = false;
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (e.code === 'Space') { if (ui(e.target)) return; e.preventDefault(); if (on) this.space = true; return; }
    if (!on || e.repeat) return; const zone = KEYS[e.code]; if (zone) this.emit({ k: 'cue', t: stamp(e), zone }); else if (e.code === 'Escape' || e.code === 'KeyP') this.emit({ k: 'pause', t: stamp(e) });
  }
  update(dt: number): void {
    const T = now(), { right: r, left: l } = this.frame, live = this.handsLive; dt = Math.min(0.1, Math.max(1e-4, dt)); if (live) this.source('kamera'); else if (this.frame.source === 'kamera' && this.ptrT > T - 0.3) this.source(this.touch ? 'dokunma' : 'fare');
    let lift = l.lift, lx = -0.95;
    if (this.frame.source === 'kamera') {
      const h = this.hands, f = h.tip, age = T - h.R.seen, lead = Math.min(0.07, T - h.R.cap) * 0.7; r.active = age < 0.35;
      if (r.active) { const x = f.x + f.vx * lead, y = f.y + f.vy * lead, k = this.fresh ? 1 : 1 - Math.exp(-dt / 0.012), fade = Math.exp(-Math.max(0, age - 0.08) / 0.08); this.fresh = false; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.vx = f.vx * fade; r.vy = f.vy * fade; if (age < 0.05) this.latency += (T - h.R.cap - this.latency) * 0.1; }
      else { r.vx = r.vy = 0; this.fresh = true; }
    } else {
      r.active = this.hasPtr; const P = this.trail;
      if (this.hasPtr) { this.camera.updateWorldMatrix(true, false); if (this.project(this.px, this.py)) { if (!P.n || T - P.t[P.last] > 0.03) this.sample(T, this.pt[0], this.pt[1]); r.x = this.pt[0]; r.y = this.pt[1]; } }
      if (this.fresh) { this.fresh = false; this.lastX = r.x; this.lastY = r.y; } const k = 1 - Math.exp(-dt / 0.03); r.vx += ((r.x - this.lastX) / dt - r.vx) * k; r.vy += ((r.y - this.lastY) / dt - r.vy) * k;
    }
    this.lastX = r.x; this.lastY = r.y;
    // nüans eli: kamera > dokunma > boşluk; hepsi bırakılınca aynı hızla iner
    const lage = T - this.hands.L.seen, camL = this.cam.on && lage < 0.5;
    if (this.space) lift = Math.min(1, lift + dt * LIFT); else if (camL) { lift += (this.hands.lift - lift) * (1 - Math.exp(-dt / 0.03)); } else if (this.touchLift >= 0) { const d = this.touchLift - lift; lift += Math.sign(d) * Math.min(Math.abs(d), dt * 5); } else lift = Math.max(0, lift - dt * LIFT);
    if (camL) lx = this.hands.leftX; const kl = 1 - Math.exp(-dt / 0.04); l.lift = lift; l.x += (lx - l.x) * kl; l.y = -0.55 + 1.2 * lift; l.active = !this.cam.on || !live || lage < 0.5 || lift > 0.01;
    l.vx += ((l.x - this.lastLx) / dt - l.vx) * kl; l.vy += ((l.y - this.lastLy) / dt - l.vy) * kl; this.lastLx = l.x; this.lastLy = l.y; l.fist = T - this.fistT < 0.35 || (camL && this.hands.fist);
    if (this.feed) { this.cam.fps = this.feed.fps; if (this.frame.source === 'kamera') this.det.win = clamp(2.2 / Math.max(1, this.feed.fps), 0.075, 0.14); this.cam.inferMs = this.feed.inferMs; this.cam.delegate = this.feed.delegate; }
  }
  get cameraVideo(): HTMLVideoElement | null { return this.cam.on && this.feed ? this.feed.video : null; }
  private flip(): void { if (this.feed) this.feed.video.style.transform = this._mirror ? 'scaleX(-1)' : 'none'; }
  async enableCamera(onProgress: (p: number, label: string) => void = () => {}): Promise<void> {
    this.disableCamera(); const me = ++this.token; const { CameraFeed, CameraError } = await import('./camera'); if (me !== this.token) throw new CameraError('iptal');
    const h = this.hands; h.recalibrate(); let feed: CameraFeed;
    feed = this.feed = new CameraFeed((t, n, d) => { h.aspect = feed.aspect; this.cam.n = n; if (!this.cam.data) this.cam.data = new Float32Array(d.length); this.cam.data.set(d); h.process(t, now(), n, d); if (this.handsLive) this.source('kamera'); }, e => { if (feed !== this.feed) return; this.disableCamera(); this.onCameraLost?.(e.message); });
    this.flip();
    try { await feed.open((p, s) => { if (me === this.token) onProgress(p, s); }); } catch (e) { feed.close(); if (this.feed === feed) this.feed = null; throw e instanceof CameraError ? e : new CameraError('model', e); }
    this.cam.on = true; this.cam.delegate = feed.delegate;
  }
  disableCamera(): void { this.token++; this.feed?.close(); this.feed = null; this.cam.on = false; this.cam.n = 0; this.hands.R.seen = this.hands.L.seen = -9; if (this.frame.source === 'kamera') this.source('fare'); }
  dispose(): void { this.disableCamera(); this.off.abort(); this.subs.clear(); this.canvas.style.touchAction = this.oldTouch; }
}
const now = () => performance.now() / 1000; const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
/** olay anı; saati tutmayan (yapay, eski tarayıcı) olaylarda şimdi */
const stamp = (e: Event) => { const n = now(), t = e.timeStamp / 1000; return t > n - 0.5 && t <= n + 0.02 ? t : n; };
const el = (t: EventTarget | null) => t instanceof Element ? t : null;
const typing = (t: EventTarget | null) => !!el(t)?.closest('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable=true]');
/** görünür arayüz öğesi mi (tıklama ve Boşluk ona aittir) */
const ui = (t: EventTarget | null) => { const b = el(t)?.closest('button,a[href],input,select,textarea,label,summary,[role=button],[role=slider],[data-ui]'); return !!b && (b.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true); };
