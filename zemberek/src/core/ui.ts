// Oyun ↔ arayüz sözleşmesi. src/ui/index.ts bunu uygular: `export class UI implements IUI { constructor(root: HTMLElement, cb: UICallbacks, sfx: ISfx) }`
import type { Difficulty, Grade, ISfx, PieceId, ZoneId } from './types';
export interface PieceCard { id: PieceId; title: string; composer: string; work: string; year: number; seconds: number; /** eserin karakteri, tek cümle */ blurb: string; /** 1..5 */ hard: number; /** zorluk başına en iyi yıldız 0..5 */ stars: [number, number, number]; best: [number, number, number]; }
export interface Settings { volume: number; sfx: number; /** ms, ses-görüntü kaydırma */ latency: number; quality: 'low' | 'high'; reducedMotion: boolean; hints: boolean; camera: boolean; mirror: boolean; }
export interface UICallbacks {
  /** ilk tıklama: AudioContext burada açılır */ onEnter(): void;
  onStart(id: PieceId, d: Difficulty, mode: 'konser' | 'serbest'): void;
  onPreview(id: PieceId | null): void;           // programda eser seçilince (dekor sahnesi değişir)
  onPause(): void; onResume(): void; onRestart(): void; onQuit(): void; onNext(): void; onLearn(): void;
  onSettings(s: Settings): void;
  /** kamerayla el takibini aç; ilerleme bildirir, hata mesajıyla reddeder */ onCamera(on: boolean, progress: (p: number, label: string) => void): Promise<void>;
}
export interface HudState { spring: number; score: number; combo: number; mult: number; /** 0..1 eser ilerlemesi */ progress: number; mark: string; bpm: number; targetBpm: number; dyn: number; lift: number; mode: 'konser' | 'serbest' | 'ders'; }
export interface Result { piece: PieceCard; difficulty: Difficulty; score: number; best: boolean; stars: number; counts: Record<Grade, number>; maxCombo: number; /** 0..1 */ timing: number; cues: number; nuance: number; /** ortalama erken(-)/geç(+) ms */ bias: number; broken: boolean; brokenAt?: number; comment: string; }
export interface IUI {
  settings: Settings;                            // localStorage'dan okunur, kaydedilir
  boot(p: number, label: string): void;          // açılış yüklemesi; p=1 → "Sahneye çık" düğmesi
  title(): void;                                 // başlık ekranı (3B salon arkada görünür)
  program(cards: PieceCard[], selected?: PieceId): void;  // eser seçimi
  loading(card: PieceCard, p: number): void;
  hud(on: boolean): void; hudUpdate(h: HudState): void;
  /** büyük, kısa ömürlü sahne yazısı: "Zembereği kur", "Hazır", bölüm adı */ banner(text: string, sub?: string, seconds?: number): void;
  /** ders/ipucu balonu; null kapatır. keys: tuş rozetleri */ hint(text: string | null, keys?: string[]): void;
  /** kaçan giriş gibi küçük uyarı */ zoneHint(z: ZoneId, text: string): void;
  pause(on: boolean): void; results(r: Result): void; settingsOpen(on: boolean): void; credits(on: boolean): void;
  /** kamera görüntüsü küçük penceresi */ cameraView(v: HTMLVideoElement | null): void;
  readonly screen: 'boot' | 'title' | 'program' | 'loading' | 'play' | 'pause' | 'results' | 'settings' | 'credits' | 'none';
  update(dt: number): void;
}
export type { ISfx };
