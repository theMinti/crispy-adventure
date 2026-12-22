// KÜL HATTI — ortak sözleşme (contract). Tüm modüller yalnızca bu tiplere yaslanır.
// Koordinatlar: metre. X = doğu, Z = güney, Y = yukarı. Harita [0..size] x [0..size]. Hücre = 1 m.
// Yaw (heading) radyan: 0 → +X yönüne bakar, +PI/2 → +Z yönüne. Yani dir = (cos(yaw), sin(yaw)) = (dx, dz).
// three.js'de uygulamak için: object.rotation.y = -yaw, model "ileri" ekseni +X olmalı.

export type FactionId = 'west' | 'east' | 'rebel';
export const FACTIONS: FactionId[] = ['west', 'east', 'rebel'];

export type Role = 'rifle' | 'mg' | 'at' | 'marksman' | 'medic' | 'engineer' | 'droneop' | 'mortar';
export type VehicleType = 'tank' | 'ifv' | 'spg' | 'mlrs' | 'technical' | 'rockettruck' | 'truck' | 'ugv';
export type DroneType = 'fpv' | 'recon';
export type UnitKind = 'soldier' | 'vehicle' | 'drone';

export enum Surface { Grass, Dirt, Mud, Road, Concrete, Sand, Water, Field, Rubble, Floor }

export enum Stance { Stand, Crouch, Prone }

/** Asker animasyon durumu. Render tarafı bunu okuyup poz üretir. */
export enum Anim {
  Idle, Walk, Run,                 // ayakta
  CrouchIdle, CrouchWalk,          // çömelmiş
  ProneIdle, Crawl,                // yüzüstü
  Aim, CrouchAim, ProneAim,        // nişan (ateş ederken de bu; geri tepme = time - lastShot)
  LeanL, LeanR,                    // köşeden/siperden eğilerek ateş (sola / sağa)
  Reload, Throw, Dig, Build, Heal, // eylemler
  Drag, Dragged,                   // yaralı sürükleyen / sürüklenen
  Downed, Dead,                    // yaralı yerde / ölü (deathVariant 0..3)
  Operate,                         // dron operatörü gözlük+kumanda, çömelmiş
  MortarFire,                      // havan başında
  Pickup,                          // mühimmat/silah toplama
  BlindFire,                       // siperden bakmadan ateş
}

export type SoldierStatus =
  | 'idle' | 'moving' | 'toCover' | 'inCover' | 'engaging' | 'suppressed' | 'reloading' | 'looting'
  | 'dragging' | 'healing' | 'digging' | 'building' | 'assaulting' | 'retreating' | 'garrisoned'
  | 'tunnel' | 'downed' | 'piloting' | 'shelling' | 'dead';

export interface Vec3 { x: number; y: number; z: number }

export interface Unit {
  id: number;
  kind: UnitKind;
  type: Role | VehicleType | DroneType;
  faction: FactionId;
  player: number;                  // sim.players indeksi
  squad: number;                   // Squad.id, yoksa -1
  x: number; y: number; z: number; // zemin temas noktası (dronda uçuş yüksekliği y)
  px: number; py: number; pz: number; // önceki tick konumu (interpolasyon için)
  yaw: number; pyaw: number;       // gövde yönü
  aimYaw: number; paimYaw: number; // silah/kule yönü (dünya)
  aimPitch: number;                // + yukarı
  speed: number;                   // m/s anlık
  hp: number; maxHp: number;
  alive: boolean;                  // false → ceset ya da enkaz
  layer: 0 | 1;                    // 0 yüzey, 1 yeraltı tüneli
  radius: number;
  // --- asker ---
  stance: Stance;
  anim: Anim; animTime: number;    // durum başlangıcından beri sn
  deathVariant: number;            // 0..3
  deathDir: number;                // düşme yönü yaw
  status: SoldierStatus;
  downed: boolean; bleed: number;  // 0..1 kan kaybı
  suppression: number;             // 0..1
  morale: number;                  // 0..1
  ammo: number; maxAmmo: number;   // toplam taşınan
  mag: number;                     // şarjördeki
  grenades: number; rockets: number;
  veterancy: number;               // 0..3
  kills: number;
  weapon: WeaponId;
  lastShot: number;                // sim.time cinsinden son atış
  lastHit: number;                 // son isabet alma
  garrison: number;                // Structure.id ya da -1
  slot: number;                    // garnizon slot indeksi, -1
  dragging: number; draggedBy: number;
  target: number;                  // hedef unit id, -1
  cover: number;                   // 0..1 şu anki siper değeri
  seed: number;                    // 0..1 görsel varyasyon
  // --- araç ---
  track: number;                   // kat edilen mesafe (palet/teker dönüşü, m)
  steer: number;                   // -1..1
  burning: number;                 // >0 yanıyor (sn)
  wreckTime: number;               // enkaz olma anı (sim.time), alive=false iken
  // --- dron ---
  owner: number;                   // operatör unit id ya da hub structure id (negatif: -(id)-1)
  battery: number;                 // 0..1
}

export interface Squad {
  id: number; player: number; type: SquadId; members: number[]; name: string;
  veterancy: number; order: OrderType; ox: number; oz: number; number: number; // number: kısayol grubu
}
export type OrderType = 'idle' | 'move' | 'attackMove' | 'attack' | 'hold' | 'garrison' | 'build' | 'retreat' | 'tunnel' | 'capture';

export type BuildingType = 'house_a' | 'house_b' | 'barn' | 'apartment' | 'office' | 'warehouse' | 'shop' | 'compound';
export type FortType =
  | 'hq' | 'sandbag' | 'wire' | 'mine' | 'mgnest' | 'bunker' | 'dronehub' | 'jammer' | 'ammo'
  | 'tunnel' | 'ied' | 'hedgehog' | 'cache';
export type StructureType = BuildingType | FortType;

export interface Structure {
  id: number;
  type: StructureType;
  isBuilding: boolean;             // harita binası mı
  faction: FactionId | null; player: number; // -1 tarafsız
  x: number; y: number; z: number; yaw: number;
  w: number; d: number;            // yerel X (w) ve Z (d) boyutu, m
  hp: number; maxHp: number;
  built: number;                   // 0..1 inşa ilerlemesi
  alive: boolean;                  // false → yıkıntı (bina) ya da kaldırıldı
  destroyedAt: number;             // sim.time
  damage: number;                  // 0..1 (1-hp/maxHp) kolay erişim
  garrison: number[];              // içindeki unit id'leri
  capture: number;                 // 0..1 ele geçirme ilerlemesi
  capturingPlayer: number;
  revealed: boolean;               // düşman tarafından görüldü mü (mayın, eyp, tünel)
  charge: number;                  // dronehub: hazır dron sayısı; ammo: kalan mühimmat
  seed: number;
  lastHit: number;
}

export type ProjectileKind =
  | 'rocket' | 'atgm' | 'shell' | 'mortar' | 'howitzer' | 'mlrs' | 'grenade' | 'smoke'
  | 'bomb' | 'jet' | 'ballistic';
export interface Projectile {
  id: number; kind: ProjectileKind; faction: FactionId; player: number;
  x: number; y: number; z: number; px: number; py: number; pz: number;
  vx: number; vy: number; vz: number;
  tx: number; ty: number; tz: number;
  age: number; life: number; alive: boolean; weapon: WeaponId | null; source: number; layer: 0 | 1;
}

/** Yerdeki toplanabilir mühimmat. */
export interface Pickup { id: number; x: number; y: number; z: number; ammo: number; rockets: number; alive: boolean; layer: 0 | 1 }

export type PropType =
  | 'pine' | 'birch' | 'oak' | 'deadtree' | 'burnttree' | 'palm' | 'bush' | 'drybush' | 'reeds'
  | 'rock_s' | 'rock_l' | 'log' | 'stump' | 'haybale' | 'fence_wood' | 'fence_wire' | 'wall_brick' | 'wall_mud'
  | 'powerpole' | 'streetlight' | 'car_a' | 'car_b' | 'car_wreck' | 'bus_wreck' | 'tank_wreck'
  | 'container' | 'crates' | 'barrels' | 'tires' | 'dumpster' | 'bench' | 'sign' | 'well' | 'pipes'
  | 'concrete_barrier' | 'rubble_pile' | 'market_stall' | 'watertower' | 'silo' | 'grave';
export interface Prop {
  id: number; type: PropType; x: number; z: number; yaw: number; scale: number;
  alive: boolean; destroyedAt: number; fallYaw: number; seed: number;
}

export interface CapturePoint {
  id: number; name: string; x: number; z: number; r: number;
  owner: number;                   // player ya da -1
  progress: number;                // 0..1 (owner için kontrol)
  capturing: number;               // ilerleyen player ya da -1
  contested: boolean;
  sector: number;                  // frontlines sırası (0 = oyuncu tarafı)
  locked: boolean;                 // frontlines: şu an alınamaz
}

export type Biome = 'steppe' | 'forest' | 'desert' | 'urban' | 'winter';
export type Weather = 'clear' | 'overcast' | 'rain' | 'snow' | 'dust';
export type TimeOfDay = 'morning' | 'noon' | 'dusk' | 'night';

export interface MapData {
  id: MapId; name: string; desc: string;
  size: number;                    // N hücre (metre), çift sayı
  biome: Biome; weather: Weather; time: TimeOfDay;
  height: Float32Array;            // (N+1)*(N+1) köşe yüksekliği, m
  surface: Uint8Array;             // N*N Surface
  dig: Float32Array;               // N*N 0..1 siper derinliği (1 → TRENCH_DEPTH m)
  tunnel: Uint8Array;              // N*N 0/1 yeraltı kazılmış hücre
  props: { type: PropType; x: number; z: number; yaw: number; scale?: number }[];
  buildings: { type: BuildingType; x: number; z: number; yaw: number }[];   // yaw 90° katları
  forts: { type: FortType; x: number; z: number; yaw: number; side: number }[]; // side: 0,1,2 başlangıç indeksi, -1 tarafsız
  points: { name: string; x: number; z: number; r: number; sector: number }[];
  starts: { x: number; z: number; yaw: number }[]; // en az 3
}
export type MapId = 'steppe' | 'city' | 'desert' | 'forest' | 'factory';

export type WeaponId =
  | 'rifle_w' | 'rifle_e' | 'rifle_r' | 'lmg' | 'hmg' | 'dmr' | 'smg'
  | 'rpg' | 'atgm' | 'grenade' | 'smokegren' | 'mortar82'
  | 'cannon' | 'autocannon' | 'coax' | 'howitzer' | 'mlrs' | 'rocketpod'
  | 'fpvwar' | 'ugvbomb' | 'minewar' | 'iedwar' | 'jetbomb' | 'ballistic';

export type SquadId =
  | 'rifle' | 'mg' | 'at' | 'sniper' | 'engineer' | 'drone' | 'mortar'
  | 'tank' | 'ifv' | 'spg' | 'mlrs' | 'truck' | 'technical' | 'rockettruck' | 'ugv';

export type PowerId = 'recon' | 'smoke' | 'artillery' | 'airstrike' | 'ballistic' | 'fpvswarm' | 'ambush' | 'mortars' | 'detonate';

export type ModeId = 'skirmish' | 'frontlines' | 'squads' | 'snd' | 'defend';
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface PlayerState {
  id: number; team: number; faction: FactionId; name: string; human: boolean; difficulty: Difficulty;
  supply: number; supplyRate: number;   // sn başına
  command: number; commandRate: number; // destek gücü puanı
  pop: number; popCap: number;
  cooldowns: Partial<Record<PowerId, number>>; // kalan sn
  queue: { squad: SquadId; left: number; total: number }[];
  tickets: number;                      // moda göre; -1 = yok
  kills: number; losses: number; built: number;
  alive: boolean; hq: number;           // HQ structure id, -1
  color: string;
}

export interface ModeState {
  id: ModeId; time: number; timeLeft: number; // -1 = sınırsız
  phase: 'prep' | 'play' | 'over';
  winner: number;                       // team, -1
  wave: number; waves: number; nextWave: number; // defend
  objectives: { text: string; en: string; done: boolean; x: number; z: number; structure: number }[];
  frontIndex: number;
  round: number; rounds: number; score: number[]; // squads modu
}

export interface MatchConfig {
  mode: ModeId; map: MapId; faction: FactionId; enemies: FactionId[]; difficulty: Difficulty;
  attacker: boolean;                    // snd: oyuncu saldıran mı
  seed: number; weather?: Weather; time?: TimeOfDay;
}

// ------------------------------------------------------------------ olaylar (sim → render/ses/ui)
export type HitKind = 'none' | 'ground' | 'flesh' | 'armor' | 'wall' | 'sandbag' | 'water' | 'wood';
export type VoiceLine = 'ack' | 'move' | 'attack' | 'contact' | 'suppressed' | 'reload' | 'grenade' | 'mandown' | 'medic'
  | 'dragging' | 'revived' | 'noammo' | 'rpg' | 'drone' | 'incoming' | 'retreat' | 'captured' | 'digging' | 'built' | 'mines' | 'tank';
export type SimEvent =
  | { t: 'shot'; weapon: WeaponId; unit: number; faction: FactionId; x: number; y: number; z: number; tx: number; ty: number; tz: number; hit: HitKind; tracer: boolean; layer: 0 | 1 }
  | { t: 'launch'; weapon: WeaponId; unit: number; x: number; y: number; z: number; dx: number; dy: number; dz: number; layer: 0 | 1 }
  | { t: 'explosion'; kind: 'frag' | 'he' | 'at' | 'ied' | 'fpv' | 'bomb' | 'missile' | 'cookoff'; size: number; x: number; y: number; z: number; surface: Surface; layer: 0 | 1 }
  | { t: 'crater'; x: number; z: number; r: number; depth: number }
  | { t: 'smoke'; x: number; y: number; z: number; r: number; dur: number }
  | { t: 'death'; unit: number; x: number; y: number; z: number; violent: boolean }
  | { t: 'downed'; unit: number; x: number; y: number; z: number }
  | { t: 'revived'; unit: number }
  | { t: 'wreck'; unit: number; x: number; y: number; z: number }
  | { t: 'collapse'; structure: number; x: number; y: number; z: number }
  | { t: 'structHit'; structure: number; x: number; y: number; z: number; big: boolean }
  | { t: 'propDown'; prop: number }
  | { t: 'dig'; x: number; z: number; unit: number }
  | { t: 'terrain'; x0: number; z0: number; x1: number; z1: number; tunnel: boolean } // hücre dikdörtgeni değişti (dahil)
  | { t: 'built'; structure: number; player: number }
  | { t: 'spawn'; unit: number }
  | { t: 'garrison'; structure: number; unit: number; enter: boolean }
  | { t: 'tunnelUse'; structure: number; unit: number; enter: boolean }
  | { t: 'captured'; point: number; player: number; prev: number }
  | { t: 'structCaptured'; structure: number; player: number }
  | { t: 'voice'; unit: number; line: VoiceLine; x: number; y: number; z: number }
  | { t: 'power'; power: PowerId; player: number; x: number; z: number; yaw: number }
  | { t: 'alert'; kind: 'attack' | 'hq' | 'point' | 'incoming' | 'squadlost' | 'reinforce' | 'lowtickets' | 'wave' | 'ballistic'; player: number; x: number; z: number }
  | { t: 'gameover'; winner: number };

// ------------------------------------------------------------------ komutlar (ui → sim)
export type Command =
  | { c: 'move'; units: number[]; x: number; z: number; attack?: boolean; queue?: boolean; yaw?: number; layer?: 0 | 1 } // layer 1: yeraltında yürü
  | { c: 'attack'; units: number[]; target: number; structure?: boolean }       // target: unit ya da structure id
  | { c: 'stop'; units: number[] }
  | { c: 'hold'; units: number[]; on: boolean }                                  // mevzi koru
  | { c: 'garrison'; units: number[]; structure: number }
  | { c: 'exit'; units: number[] }                                               // binadan/tünelden çık
  | { c: 'tunnel'; units: number[]; from: number; to: number }                   // tünel girişi → çıkışı
  | { c: 'tunnelAssault'; units: number[]; from: number }                        // yeraltına in ve temizle
  | { c: 'retreat'; units: number[] }
  | { c: 'grenade'; units: number[]; x: number; z: number; smoke?: boolean }
  | { c: 'build'; units: number[]; type: FortType; x: number; z: number; yaw: number }
  | { c: 'trench'; units: number[]; path: { x: number; z: number }[] }
  | { c: 'digtunnel'; units: number[]; path: { x: number; z: number }[] }        // yalnız rebel: yeni tünel hattı
  | { c: 'fpv'; units: number[]; target: number; x: number; z: number }          // operatör dron yollasın; target -1 → bölge
  | { c: 'buy'; player: number; squad: SquadId }
  | { c: 'cancelBuy'; player: number; index: number }
  | { c: 'rally'; player: number; x: number; z: number }
  | { c: 'power'; player: number; power: PowerId; x: number; z: number; yaw: number }
  | { c: 'detonate'; structure: number };

export interface TerrainView {
  size: number;
  /** kazı ve kraterler DAHİL gerçek zemin yüksekliği */
  heightAt(x: number, z: number): number;
  /** kazısız ham yükseklik */
  baseHeightAt(x: number, z: number): number;
  surfaceAt(x: number, z: number): Surface;
  dig: Float32Array;               // N*N 0..1 canlı
  crater: Float32Array;            // N*N metre (pozitif = çukur) canlı
  tunnel: Uint8Array;              // N*N canlı
  surface: Uint8Array;             // N*N canlı
}

/** Render/UI/ses tarafının okuduğu salt-okunur görünüm. */
export interface SimView {
  tick: number; time: number;
  cfg: MatchConfig;
  map: MapData; terrain: TerrainView;
  units: readonly Unit[]; squads: readonly Squad[];
  structures: readonly Structure[]; projectiles: readonly Projectile[]; pickups: readonly Pickup[];
  props: readonly Prop[]; points: readonly CapturePoint[]; players: readonly PlayerState[];
  mode: ModeState;
  unit(id: number): Unit | undefined;
  structure(id: number): Structure | undefined;
  /** N*N; 0 keşfedilmemiş, 1 keşfedilmiş, 2 görünür */
  fog(player: number): Uint8Array;
  visible(player: number, u: Unit): boolean;
  structureVisible(player: number, s: Structure): boolean;
  canPlace(player: number, type: FortType, x: number, z: number, yaw: number): boolean;
}
