// VANİLYA SOKAĞI — ses bankası: tamponları arka plandaki işçide üretir, öncelik sırasıyla önbelleğe alır. İşçi açılamazsa (file://, sıkı CSP) boş zamanlarda ana iş parçacığında üretir.
import SynthWorker from './worker?worker&inline';
import { renderKey } from './render'; import type { F32, Pcm } from './dsp';
type Cb = (b: AudioBuffer) => void;
export class Bank {
  private buf = new Map<string, AudioBuffer>(); private q: string[] = []; private known = new Map<string, Cb[]>(); private w: Worker | null = null; private fly = new Set<string>(); private slow = false; private voices: string[] = []; private idle: (() => void)[] = []; failed: string[] = []; mode = 'işçi';
  constructor(private useWorker = true) { if (!useWorker) { this.slow = true; this.mode = 'ana'; } }
  private open(): void {
    if (this.w || this.slow) return; try { const w = this.w = new SynthWorker(); w.onmessage = (e: MessageEvent<{ key: string; sr: number; ch: F32[]; err?: string }>) => { const m = e.data; this.fly.delete(m.key); if (m.err) this.fail(m.key, m.err); else this.put(m.key, m); this.pump(); }; w.onerror = () => this.fallback(); w.onmessageerror = () => this.fallback(); } catch { this.fallback(); }
  }
  private fallback(): void { try { this.w?.terminate(); } catch { /* zaten kapalı */ } this.w = null; this.slow = true; this.mode = 'ana'; this.q.unshift(...this.fly); this.fly.clear(); this.pump(); }
  private fail(key: string, err: string): void { this.failed.push(key + ': ' + err); this.known.delete(key); }
  private put(key: string, p: Pcm): void {
    const b = new AudioBuffer({ length: p.ch[0].length, sampleRate: p.sr, numberOfChannels: p.ch.length }); p.ch.forEach((c, i) => b.copyToChannel(c, i)); this.buf.set(key, b); const cb = this.known.get(key); this.known.delete(key); cb?.forEach(f => f(b));
    if (/^s:(mumble|hello|happy|sad):/.test(key)) { this.voices.push(key); if (this.voices.length > 56) this.buf.delete(this.voices.shift()!); }
  }
  private pump(): void {
    if (!this.q.length && !this.fly.size) { const f = this.idle; this.idle = []; f.forEach(x => x()); return; } this.open();
    if (this.slow) { if (!this.fly.size && this.q.length) { const k = this.q.shift()!; this.fly.add(k); setTimeout(() => { try { this.put(k, renderKey(k)); } catch (e) { this.fail(k, String(e)); } this.fly.delete(k); this.pump(); }, 12); } return; }
    while (this.w && this.fly.size < 2 && this.q.length) { const k = this.q.shift()!; this.fly.add(k); this.w.postMessage(k); }
  }
  has(key: string): boolean { return this.buf.has(key); }
  /** Hazırsa döndürür; değilse öne alıp hazır olunca cb çağırır */
  get(key: string, cb?: Cb): AudioBuffer | undefined { const b = this.buf.get(key); if (b) return b; const have = this.known.get(key); if (have) { if (cb) have.push(cb); const i = this.q.indexOf(key); if (i > 0) { this.q.splice(i, 1); this.q.unshift(key); } } else { this.known.set(key, cb ? [cb] : []); this.q.unshift(key); } this.pump(); return undefined; }
  /** Sıranın sonuna ekler */
  queue(keys: string[]): void { for (const k of keys) if (!this.buf.has(k) && !this.known.has(k)) { this.known.set(k, []); this.q.push(k); } this.pump(); }
  whenIdle(): Promise<void> { return !this.q.length && !this.fly.size ? Promise.resolve() : new Promise(r => this.idle.push(r)); }
  stats(): { count: number; mb: number; failed: string[]; mode: string } { let b = 0; for (const x of this.buf.values()) b += x.length * x.numberOfChannels * 4; return { count: this.buf.size, mb: b / 1e6, failed: this.failed, mode: this.mode }; }
}
