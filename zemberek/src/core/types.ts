// ZEMBEREK ortak tipleri. Bu dosya SÖZLEŞMEDİR: ajanlar değiştirmez.
// Müzikal zaman birimi: q = dörtlük nota (quarter). Saniyeye çevrim yalnız orkestra motorunda (tempo oyuncuya göre esner).

export type SectionId = 'vln1' | 'vln2' | 'vla' | 'vc' | 'cb' | 'fl' | 'ob' | 'cl' | 'bn' | 'hn' | 'tp' | 'tb' | 'tu' | 'timp' | 'perc' | 'harp';
export const SECTIONS: SectionId[] = ['vln1', 'vln2', 'vla', 'vc', 'cb', 'fl', 'ob', 'cl', 'bn', 'hn', 'tp', 'tb', 'tu', 'timp', 'perc', 'harp'];
/** Giriş (cue) verilen dört bölge. */
export type ZoneId = 'tiz' | 'tahta' | 'bakir' | 'pes';
export type PieceId = 'mozart' | 'carmen' | 'nese' | 'grieg' | 'yedi' | 'dvorak' | 'bes';
export type Difficulty = 0 | 1 | 2;                    // Çırak, Kalfa, Usta

/** art: 0 sustain, 1 staccato/spiccato, 2 pizzicato, 3 tremolo/roll, 4 vurgu (marcato/accent) */
export type Art = 0 | 1 | 2 | 3 | 4;
export interface PartData {
  section: SectionId;
  /** alt çalgı: 'piccolo', 'snare', 'cymbal', 'triangle', 'bassdrum', 'tambourine'... Yoksa bölümün ana çalgısı. */
  inst?: string;
  /** düz dizi: [başlangıç q, süre q, midi, hız 1..127, art, ...] başlangıca göre sıralı. Transpoze çalgılar GERÇEK (concert) sesle yazılır. */
  n: number[];
}
export interface PieceData {
  id: PieceId; title: string; composer: string; work: string; year: number;
  license: string; source: string; credit: string;
  /** toplam uzunluk (q) */
  length: number;
  /** ölçü değişimleri: [q0, bir ölçüdeki VURUŞ sayısı, vuruş uzunluğu q]. Örn 4/4 → [0,4,1]; hızlı 2/4 "bire vurulur" → [0,1,2]; 6/8 ikiye → [0,2,1.5]. İlk ölçü eksikse (auftakt) q0 ilk TAM ölçüdür, negatif zaman yok. */
  meters: [number, number, number][];
  /** tempo eğrisi: [q, dörtlük/dk] noktaları; arası DOĞRUSAL enterpolasyon (ani değişim için aynı q'da iki nokta). */
  tempos: [number, number][];
  /** genel gürlük eğrisi 0..1: [q, düzey], doğrusal. pp≈.12 p≈.28 mp≈.42 mf≈.55 f≈.75 ff≈.95 */
  dyn: [number, number][];
  /** müzikal olarak anlamlı girişler: uzun sustan sonra giren ya da temayı alan bölüm. w: 1..3 önem (3 = kaçırılmaz). */
  entries: { q: number; section: SectionId; w: 1 | 2 | 3 }[];
  /** kreşendo/dekreşendo cümleleri; v = dyn düzeyi */
  swells: { q0: number; q1: number; v0: number; v1: number }[];
  /** puandorglar: q'da bağlanır, en az `min` saniye tutulur, oyuncu kesene (ya da `max`) kadar uzar. */
  holds: { q: number; min: number; max: number }[];
  /** kesişler: tutti susuşu / son akor bitişi. */
  cuts: number[];
  /** aynı bölüm birden çok kayıt olabilir (ör. fl + piccolo) */
  parts: PartData[];
  /** bölüm başlıkları (arayüz, dekor sahne değişimi): kısa Türkçe ad */
  marks: { q: number; name: string }[];
}

// ---- Partisyon (oyuncuya düşen işaretler) ----
export type ChartEvent =
  | { k: 'beat'; q: number; i: number; of: number; x: number; y: number; dx: number; dy: number; strong: boolean }
  | { k: 'cue'; q: number; zone: ZoneId; sections: SectionId[]; w: number }
  | { k: 'swell'; q: number; q1: number; up: boolean; v0: number; v1: number }
  | { k: 'hold'; q: number; min: number; max: number }
  | { k: 'cut'; q: number };
export type Grade = 'parlak' | 'iyi' | 'daginik' | 'kacti';

// ---- Girdi ----
export interface HandState { active: boolean; x: number; y: number; vx: number; vy: number; }   // oyun düzlemi birimi (bkz layout.ts), hız birim/sn
export interface InputFrame {
  source: 'fare' | 'dokunma' | 'kamera';
  right: HandState;            // baget
  left: HandState & { lift: number; fist: boolean };   // lift 0..1: nüans eli yüksekliği
}
/** t = performance.now()/1000 ile aynı saat. Vuruşu girdi modülü ALGILAMAZ mı? Algılar: 'ictus' yön değişimi/dip noktasıdır (serbest kürsü bunu kullanır); şarttaki hedefler için oyun `right` yolunu kendi sınar. */
export type Gesture =
  | { k: 'ictus'; t: number; x: number; y: number; dx: number; dy: number; force: number }
  | { k: 'cue'; t: number; zone: ZoneId }
  | { k: 'cut'; t: number }
  | { k: 'pause'; t: number };
export interface IInput {
  readonly frame: InputFrame;
  onGesture(cb: (g: Gesture) => void): () => void;
  update(dt: number): void;
  /** kamera izni + model yükleme; hata olursa anlaşılır Türkçe mesajla reddeder */
  enableCamera(onProgress?: (p: number, label: string) => void): Promise<void>;
  disableCamera(): void;
  readonly cameraVideo: HTMLVideoElement | null;
  dispose(): void;
}

// ---- Ses ----
export interface IOrchestra {
  /** gerekli örnekleri yükler/çözer; onProgress 0..1 */
  load(piece: PieceData, onProgress?: (p: number) => void): Promise<void>;
  /** q'dan başlat; leadIn saniye sonra ses başlar (position() o ana dek q'nun altında, tempoya göre ilerler) */
  start(q: number, leadIn: number): void;
  pause(): void; resume(): void; stop(fade?: number): void;
  readonly playing: boolean;
  /** duyulan an (çıkış gecikmesi düşülmüş) q cinsinden; kesintisiz artar, tutuşta (hold) durur */
  position(): number;
  /** q'nun duyulacağı performance.now()/1000 anı (şu anki tempo varsayımıyla) */
  timeAt(q: number): number;
  /** partisyon temposunun çarpanı 0.5..1.6; ~0.25 sn'de yumuşak uygulanır */
  setTempoScale(s: number): void;
  /** oyuncu gürlüğü çarpanı 0..1.5 (1 = yazıldığı gibi); hız katmanını ve tınıyı da etkiler */
  setDynamics(v: number): void;
  /** bölüm düzeyi 0..1.3; kaçan giriş 0.25'e düşürür, geç giriş toparlar */
  setSection(s: SectionId, v: number, ramp?: number): void;
  /** zemberek gerilimi 0..1; 0.35 altında perde çökmesi, wow/flutter, mekanik tıkırtı; 0'da orkestra yavaşlayıp susar */
  setSpring(v: number): void;
  /** q'da müziği dondur (akor sürer); release() ile kaldığı yerden */
  hold(q: number): void; release(): void;
  /** hafif kakofoni: kötü vuruşta kısa süre bölümlerde zaman/perde saçılması 0..1 */
  setSlop(v: number): void;
  /** birlik kaybı 0..1 (kalıcı): bölümler birbirinden kayar, yanlış notalar çıkar */
  setTrouble(v: number): void;
  /** şef hatasına tek başına ses: 'erken' yanlış yerde giriş, 'catlak' çekingen giriş, 'uzat' durmayan nota. Çalan bölümü döndürür */
  blurt(sections: readonly SectionId[], how: 'erken' | 'catlak' | 'uzat'): SectionId | null;
  /** yanlış nota duyulduğu anda */
  onFlub(cb: (s: SectionId) => void): () => void;
  setVolume(v: number): void;
  /** görsel için: bölümün anlık ses enerjisi 0..1 ve son nota başlangıcı */
  activity(s: SectionId): number;
  /** duyulduğu anda çağrılır (çerçeve başına update ile): görsel tetik */
  onNote(cb: (s: SectionId, midi: number, vel: number, durSec: number, art: Art) => void): () => void;
  /** her çerçeve çağrılır */
  update(): void;
  /** 0..1 genel enerji, 0..1 bas, 0..1 tiz (dekor/ışık için) */
  readonly energy: { all: number; low: number; high: number };
}
export type SfxName = 'ui-hover' | 'ui-click' | 'ui-open' | 'ui-back' | 'wind-click' | 'wind-full' | 'unwind' | 'baton-tap' | 'beat-parlak' | 'beat-iyi' | 'beat-kacti' | 'cue-ok' | 'cue-miss' | 'cut-ok' | 'swell-ok' | 'applause-small' | 'applause' | 'ovation' | 'cough' | 'murmur' | 'gasp' | 'curtain' | 'tuning' | 'star' | 'rose' | 'spring-break';
export interface ISfx { play(n: SfxName, o?: { gain?: number; rate?: number; pan?: number; delay?: number }): void; loop(n: 'hall-tone' | 'tuning' | 'applause' | 'ticking', on: boolean, gain?: number): void; setVolume(v: number): void; }

// ---- Görsel ----
export type Phase = 'menu' | 'tune' | 'wind' | 'play' | 'bow' | 'broken';
export type GameEvent =
  | { k: 'judge'; what: ChartEvent['k']; grade: Grade; x: number; y: number; zone?: ZoneId; combo: number; early: boolean }
  | { k: 'note'; section: SectionId; midi: number; vel: number; dur: number; art: Art }
  | { k: 'phase'; phase: Phase; piece: PieceId | null }
  | { k: 'mark'; name: string; index: number }
  /** orkestranın hataya karşılığı; solo: bölümden tek kişi, at: bakılan bölüm */
  | { k: 'react'; how: 'sasir' | 'utan' | 'bak' | 'evet' | 'uzat'; sections: readonly SectionId[]; at?: SectionId; solo?: boolean }
  | { k: 'rose' } | { k: 'wind'; amount: number };
export interface FrameCtx {
  time: number; dt: number;
  phase: Phase; phaseTime: number;            // evre başından beri sn
  piece: PieceData | null;
  q: number;                                  // müzikal konum
  beat: number;                               // sürekli vuruş sayacı; kesri = vuruş fazı (0 = tam vuruş)
  bpm: number;                                // vuruş/dk (oyuncu temposu dahil)
  energy: { all: number; low: number; high: number };
  activity: Record<SectionId, number>;        // 0..1
  level: Record<SectionId, number>;           // bölümün canlılığı 0..1 (kaçan giriş → düşük, uyuklar)
  attention: Record<ZoneId, number>;          // 0..1: yaklaşan girişte bölge parlar, müzisyenler şefe bakar
  spring: number;                             // zemberek gerilimi 0..1
  dyn: number;                                // hedef gürlük 0..1
  combo: number;
  trouble?: number;                           // orkestranın birlik kaybı 0..1
  input: InputFrame;
  camera: import('three').PerspectiveCamera;
  quality: 'low' | 'high';
  reducedMotion: boolean;
}
export interface RenderModule {
  init(scene: import('three').Scene, renderer: import('three').WebGLRenderer): void | Promise<void>;
  update(ctx: FrameCtx): void;
  onEvent?(e: GameEvent, ctx: FrameCtx): void;
  dispose?(): void;
}
