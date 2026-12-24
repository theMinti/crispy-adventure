import { renderKey } from './render';
const w = self as unknown as { onmessage: ((e: MessageEvent<string>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };
w.onmessage = e => { try { const p = renderKey(e.data); w.postMessage({ key: e.data, sr: p.sr, ch: p.ch }, p.ch.map(c => c.buffer)); } catch (x) { w.postMessage({ key: e.data, err: String(x) }); } };
