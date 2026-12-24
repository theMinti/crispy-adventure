// VANİLYA SOKAĞI — ses modülü. Bütün sesler ve müzik çalışma anında sentezlenir; dosya yoktur.
import { Bank } from './bank'; import { Mixer, room } from './mixer'; import { Music, musicKeys } from './music'; import { SFX } from './recipes';
export type Sfx = 'click' | 'hover' | 'page' | 'open-panel' | 'close-panel' | 'pour-powder' | 'pour-liquid' | 'pour-pieces' | 'egg-crack' | 'plop' | 'scale-beep' | 'scale-ok' | 'mixer' | 'whisk' | 'knead' | 'fold' | 'oven-door' | 'oven-hum' | 'oven-ding' | 'sizzle' | 'boil' | 'fridge-door' | 'tray' | 'pipe' | 'sprinkle' | 'place' | 'paper' | 'box-close' | 'ribbon' | 'stamp' | 'door-bell' | 'steps' | 'cash' | 'coins' | 'happy' | 'sad' | 'hello' | 'mumble' | 'level-up' | 'success' | 'fail' | 'warn' | 'day-start' | 'day-end' | 'rain' | 'street' | 'ambience-shop' | 'fire-crackle';
export interface AudioApi { /** ilk kullanıcı hareketinde çağrılır */ unlock(): void; play(id: Sfx, o?: { vol?: number; rate?: number; pan?: number; seed?: number }): void; /** sürekli ses: vol 0 durdurur, yumuşak geçiş */ loop(id: Sfx, vol: number, rate?: number): void; mood(m: 'title' | 'morning' | 'busy' | 'evening' | 'night' | 'none'): void; volumes(music: number, sfx: number): void }

const FIRST: Sfx[] = ['click', 'hover', 'page', 'open-panel', 'close-panel', 'door-bell'], VOICES = ['hello', 'happy', 'sad', 'mumble'];
const keys = (ids: Sfx[]): string[] => ids.flatMap(id => VOICES.includes(id) ? [] : Array.from({ length: SFX[id].one?.n ?? 0 }, (_, v) => Mixer.keyOf(id, v)));
/** Kaydırıcı 0..1 → kazanç (kulağa doğrusal gelsin) */
const curve = (x: number): number => { const v = Math.max(0, Math.min(1, x || 0)); return v * v * (1.6 - 0.6 * v); };
/** Yol kazançları (kaydırıcı en üstteyken) */
export const MUSIC = 1.5, SFXG = 3.2;

export function createAudio(): AudioApi {
  let c: AudioContext | null = null, mx: Mixer | null = null, mu: Music | null = null, dead = false, mood: Parameters<AudioApi['mood']>[0] = 'none', vm = 0.7, vs = 0.8, sleep = 0, born = 0; const loops = new Map<Sfx, [number, number]>();
  const safe = <A extends unknown[]>(f: (...a: A) => void) => (...a: A): void => { try { f(...a); } catch (e) { if (!dead) console.warn('[ses]', e); } };
  const apply = () => { if (!mx || !mu || !c) return; const t = c.currentTime; mx.music.gain.setTargetAtTime(curve(vm) * MUSIC, t, 0.06); mx.sfx.gain.setTargetAtTime(curve(vs) * SFXG, t, 0.06); mu.muted = vm <= 0.001; };
  const hidden = safe(() => { if (!c || !mx) return; clearTimeout(sleep); const off = document.hidden, t = c.currentTime; mx.out.gain.cancelScheduledValues(t); if (off) { mx.out.gain.setTargetAtTime(0, t, 0.12); sleep = window.setTimeout(() => { if (document.hidden) void c?.suspend().catch(() => {}); }, 700); } else { void c.resume().catch(() => {}); mx.out.gain.setTargetAtTime(1, t, 0.25); } }); // sekme gizlenince sön, sonra uyu
  return {
    unlock: safe(() => {
      if (dead) return; if (c) { if (c.state !== 'running' && !document.hidden) void c.resume().catch(() => {}); return; }
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) { dead = true; return; } try { c = new AC({ latencyHint: 'interactive' }); } catch { dead = true; return; } born = performance.now(); void c.resume().catch(() => {});
      const bank = new Bank(); mx = new Mixer(c, bank); mu = new Music(c, bank, mx.duck, room(c.sampleRate)); mx.sfx.gain.value = curve(vs) * SFXG; mx.music.gain.value = curve(vm) * MUSIC; apply(); mu.want = mood; for (const [id, [v, r]] of loops) mx.loop(id, v, r);
      bank.queue(keys(FIRST)); bank.queue(musicKeys()); bank.queue(keys((Object.keys(SFX) as Sfx[]).filter(i => !FIRST.includes(i)))); bank.queue((['ambience-shop', 'mixer', 'oven-hum', 'pour-powder', 'pour-liquid', 'pour-pieces', 'whisk', 'pipe', 'sizzle', 'boil'] as Sfx[]).map(i => Mixer.keyOf(i, 0, true)));
      document.addEventListener('visibilitychange', hidden); setInterval(safe(() => { if (c!.state === 'running') { mu!.tick(); mx!.tick(); } }), 100);
    }),
    play: safe((id, o) => { if (mx && vs > 0.001 && (c!.state === 'running' || performance.now() - born < 600)) mx.play(id, o); }),
    loop: safe((id, vol, rate = 1) => { if (vol > 0) { const h = loops.get(id); if (h) { h[0] = vol; h[1] = rate; } else loops.set(id, [vol, rate]); } else loops.delete(id); mx?.loop(id, vol, rate); }),
    mood: safe(m => { mood = m; if (mu) mu.want = m; }),
    volumes: safe((a, b) => { if (a === vm && b === vs) return; vm = a; vs = b; apply(); }),
  };
}
