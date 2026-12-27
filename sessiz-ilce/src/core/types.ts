// SÖZLEŞME — salt okunur. Tüm modüller bu tiplerle konuşur.
// Eksenler: +X doğu, +Z güney, +Y yukarı. Birim metre. Zemin düz (y=0). 1 karo = 1 m. yaw=0 → +X'e bakar; obj.rotation.y = -yaw. Modellerin önü +X, tabanı y=0.
// Karo indeksi i = z*N + x (tam sayı x,z). Karonun merkezi (x+.5, z+.5).
export const TICK = 1 / 30;
export type T2 = readonly [string, string]; // [Türkçe, English]

// ---------- Dünya ----------
export const enum G { grass, dirt, asphalt, sidewalk, gravel, water, field, concrete, forest, cobble, sand }
export const enum F { none, wood, tile, carpet, concrete, lino, marble }
/** Karo kenarı türü. Kenar anahtarı key = i*2 (kuzey, -Z kenarı) ya da i*2+1 (batı, -X kenarı). */
export const enum E { none, wall, window, door, garage, fence /*tel/demir: görüş geçer, geçilmez*/, low /*alçak duvar/çit: atlanır, görüş geçer*/, gate /*bahçe kapısı*/, built /*oyuncu duvarı*/, hedge /*çit bitkisi: görüş kapatır, atlanamaz*/ }
export type BldType = 'house' | 'apartment' | 'bakkal' | 'market' | 'pharmacy' | 'clinic' | 'gunshop' | 'gendarmerie' | 'hardware' | 'garage' | 'gas' | 'school' | 'cafe' | 'bakery' | 'restaurant' | 'barn' | 'warehouse' | 'townhall' | 'shed' | 'clothing' | 'firestation';
export type RoomType = 'living' | 'kitchen' | 'bed' | 'bath' | 'hall' | 'shop' | 'storage' | 'office' | 'class' | 'ward' | 'cell' | 'armory' | 'workshop' | 'barn' | 'dining' | 'garage';
export interface Room { id: number; bld: number; type: RoomType; x0: number; z0: number; x1: number; z1: number; floor: F; lit: boolean /*lamba açık (elektrik varsa)*/ }
/** x0..x1, z0..z1: karo sınırı (x1,z1 dahil değil). Kesin taban alanı World.bld ızgarasıdır (L plan olabilir). Yalnız zemin kat girilebilir; storeys>1 üst katlar yalnız dış kabuktur. */
export interface Building { id: number; type: BldType; name?: T2; x0: number; z0: number; x1: number; z1: number; storeys: number; wallH: number /*kat yüksekliği ~2.8*/; roof: 'flat' | 'gable' | 'hip' | 'shed' | 'metal'; ridge: 'x' | 'z'; style: number /*0..1e6 rastgele tohum: renk, sıva, yıpranma*/; rooms: number[]; sign?: string }
/** Kapı, pencere, oyuncu duvarı: durumlu kenarlar. */
export interface EdgeObj { key: number; kind: E; bld: number /*0 yok*/; open: boolean; locked: boolean; broken: boolean; hp: number; maxHp: number; planks: number /*0..4 çakılı tahta*/; metal: number /*0..2 levha*/; curtain: 0 | 1 | 2 /*yok, açık, kapalı*/; tier?: number /*built: 0 çubuk, 1 tahta, 2 metal*/; hitT: number /*son darbe anı, sim sn*/; openT: number }
export interface Container { id: number; kind: string /*loot tablosu anahtarı*/; items: ItemInst[]; cap: number /*kg*/; filled: boolean /*loot ilk açılışta üretilir*/; bldType?: BldType; locked?: boolean; x: number; z: number; searched?: boolean }
/** rot: çeyrek tur (0..3), yaw = rot*PI/2. w,d: rot=0 iken X ve Z ölçüsü. x,z merkez. */
export interface Prop { id: number; kind: string /*data/props.ts anahtarı*/; x: number; z: number; rot: number; yaw?: number /*verilirse çeyrek tur yerine serbest açı (araçlar)*/; seed: number; cont?: number; on?: boolean /*lamba/ocak/jeneratör*/; hp?: number; data?: any; removed?: boolean }
export interface Tree { x: number; z: number; kind: 'pine' | 'oak' | 'poplar' | 'olive' | 'fruit' | 'bush' | 'dead'; s: number /*ölçek .7-1.4*/; rot: number; hp: number; seed: number; felled?: number /*devrilme anı*/ }
export interface Zone { kind: 'center' | 'residential' | 'industrial' | 'farm' | 'forest' | 'military' | 'road'; x0: number; z0: number; x1: number; z1: number; density: number /*0..1 zombi*/; name: T2 }
export interface Label { x: number; z: number; text: T2; size: number }
export interface World {
  N: number; seed: number;
  ground: Uint8Array /*G*/; floor: Uint8Array /*F, 0 dışarısı*/; bld: Uint16Array /*bina id, 0 yok*/; room: Uint16Array /*oda id, 0 yok*/;
  edgeN: Uint8Array /*E*/; edgeW: Uint8Array /*E*/;   // duvar tipi; oyuncu duvarı da burada
  block: Uint8Array;      // 0 boş, 1 alçak engel (yürünmez, görüş geçer), 2 yüksek engel (görüşü de keser), 3 ağaç gövdesi. grid.ts rebuildBlock üretir.
  buildings: Building[] /*[0] boş yer tutucu; id = indeks*/; rooms: Room[] /*[0] boş*/; edges: Map<number, EdgeObj>; props: Prop[]; containers: Container[] /*id = indeks, [0] boş*/; trees: Tree[];
  zones: Zone[]; spawns: { x: number; z: number; name: T2; bld: number }[]; labels: Label[];
  roadDecals: { x: number; z: number; yaw: number; kind: 'crosswalk' | 'arrow' | 'stop' | 'manhole' | 'crack' | 'skid' | 'blood' }[];
}

// ---------- Eşya ----------
export type ItemCat = 'food' | 'drink' | 'medical' | 'tool' | 'melee' | 'gun' | 'part' | 'ammo' | 'mag' | 'clothing' | 'bag' | 'material' | 'book' | 'electronics' | 'seed' | 'junk' | 'throw';
export type WearSlot = 'head' | 'face' | 'torso' | 'jacket' | 'vest' | 'hands' | 'legs' | 'feet' | 'back' | 'belt';
export interface ItemDef {
  id: string; n: T2; cat: ItemCat; w: number /*kg*/; stack?: number; d?: T2; tags?: string[]; val?: number /*nadirlik 1..5*/;
  food?: { hunger: number; thirst?: number; mood?: number; days?: number /*bozulma*/; raw?: boolean; can?: boolean; poison?: number };
  /** two: çift el; arc: derece; type: beceri */
  melee?: { dmg: [number, number]; reach: number; swing: number /*sn*/; arc: number; end: number /*dayanıklılık bedeli*/; type: 'blade' | 'blunt' | 'axe' | 'spear'; two?: boolean; dur: number /*kırılma ömrü, vuruş*/; knock: number; crit?: number; noise?: number };
  wear?: { slot: WearSlot; warm: number; bite: number /*%*/; scratch: number; bullet?: number; carry?: number /*kg azaltma*/; cap?: number; color?: number; slow?: number; rain?: number };
  med?: { heals?: string[]; pain?: number; bleed?: number; disinfect?: number; antibiotic?: number; panic?: number };
  ammo?: { cal: string }; mag?: { cal: string; cap: number };
  book?: { skill: SkillId; max: number /*seviye*/; mul: number }; throwable?: { kind: 'molotov' | 'noise' | 'smoke' | 'pipe'; radius: number }; light?: { r: number; col: number; cone?: boolean; battery?: number };
}
export interface PartState { id: string; cond: number }
/** Modüler silah durumu. parts: yuva → takılı parça. Ateşli silahta rounds şarjörde, chambered namluda. */
export interface GunState { plat: string; parts: Record<string, PartState>; rounds: number; chambered: boolean; jam: boolean; mode: number; dirt: number /*0..1*/; ammoId?: string }
export interface ItemInst { uid: number; id: string; n: number; cond: number /*0..1*/; age?: number /*gün*/; gun?: GunState; items?: ItemInst[] /*çanta*/; fill?: number /*0..1 pil/su*/; dirty?: number; blood?: number; name?: string }

// ---------- Karakter ----------
export type SkillId = 'strength' | 'fitness' | 'blade' | 'blunt' | 'axe' | 'spear' | 'aiming' | 'reloading' | 'gunsmith' | 'stealth' | 'nimble' | 'carpentry' | 'metalwork' | 'electrical' | 'cooking' | 'farming' | 'firstaid' | 'tailoring' | 'foraging' | 'mechanics';
export type BodyPart = 'head' | 'torso' | 'lArm' | 'rArm' | 'lHand' | 'rHand' | 'lLeg' | 'rLeg' | 'lFoot' | 'rFoot';
export type WoundKind = 'scratch' | 'cut' | 'bite' | 'deep' | 'fracture' | 'burn' | 'bullet' | 'glass';
export interface Wound { kind: WoundKind; part: BodyPart; sev: number /*0..1*/; bleed: number /*0..1*/; bandage: number /*0 yok; >0 temizlik 0..1*/; stitched: boolean; splint: boolean; dis: boolean /*dezenfekte*/; infect: number /*0..1*/; age: number /*saat*/ }
export type MoodId = 'hungry' | 'thirsty' | 'tired' | 'winded' | 'pain' | 'panic' | 'stress' | 'sad' | 'bored' | 'sick' | 'cold' | 'hot' | 'wet' | 'bleeding' | 'heavy' | 'injured' | 'infected' | 'drunk' | 'fed';
/** Vücut anim eylemi. actT: 0..1 ilerleme. */
export type Act = 'none' | 'swing' | 'stab' | 'shove' | 'stomp' | 'shoot' | 'reload' | 'rack' | 'search' | 'craft' | 'eat' | 'drink' | 'bandage' | 'read' | 'vault' | 'climb' | 'chop' | 'build' | 'throw' | 'sleep' | 'sit' | 'hit' | 'fall' | 'dead' | 'pickup';
export interface Look { male: boolean; skin: number; hair: number /*stil 0..7*/; hairCol: number; beard: number; build: number /*-1..1*/ }
export interface Actor { x: number; z: number; px: number; pz: number; yaw: number; pyaw: number; vx: number; vz: number; act: Act; actT: number; actDur: number; actSeed: number; phase: number /*yürüme fazı, metre*/; kx?: number; kz?: number /*darbe itkisi, m/sn*/; gait?: number /*adım çevrimi; her .5'te bir ayak basar*/ }
export interface SkillState { lvl: number; xp: number; mul: number /*kitap çarpanı*/; perks: string[]; pts: number /*harcanmamış yetenek puanı*/ }
export interface Player extends Actor {
  name: string; look: Look; occ: string; traits: string[]; skills: Record<SkillId, SkillState>;
  hp: number /*0..100*/; blood: number; wounds: Wound[]; dead: boolean; deadCause?: T2;
  hunger: number; thirst: number; fatigue: number; endurance: number; stress: number; sad: number; bored: number; panic: number; sick: number; pain: number; wet: number; temp: number /*°C vücut*/; drunk: number; infection: number /*0..1 zombi*/; infected: boolean;
  moods: Partial<Record<MoodId, number>> /*1..4*/;
  inv: ItemInst[]; worn: Partial<Record<WearSlot, ItemInst>>; right?: ItemInst; left?: ItemInst; hotbar: (number | 0)[] /*uid*/;
  aiming: boolean; crouch: boolean; running: boolean; flashlight: boolean; aimX: number; aimZ: number; spread: number /*rad, güncel*/; recoil: number; load: number; cap: number; inBld: number; inRoom: number;
  kills: number; days: number; recipes: string[] /*öğrenilen*/; task?: { name: T2; t: number; dur: number };
}
export type ZState = 'idle' | 'wander' | 'investigate' | 'chase' | 'attack' | 'bash' | 'eat' | 'down' | 'crawl' | 'stagger' | 'dead' | 'getup';
export type ZKind = 'walker' | 'shambler' | 'sprinter' | 'crawler' | 'brute' | 'screamer';
export interface Zombie extends Actor { id: number; kind: ZKind; state: ZState; hp: number; maxHp: number; seen: number /*0..1 oyuncunun görmesi (yumuşak alfa)*/; outfit: number /*0 sivil,1 köylü,2 esnaf,3 jandarma,4 doktor,5 işçi,6 öğrenci,7 itfaiye*/; look: Look; seed: number; tx: number; tz: number; legs: boolean /*false: sürünür*/; burn: number; hitT: number; hitDir: number; hitPart: 0 | 1 | 2 /*gövde, kafa, bacak*/; deadT: number; gore: number /*bit: 1 kafa yok, 2 sol kol, 4 sağ kol*/; cont?: number }
export interface GroundItem { item: ItemInst; x: number; z: number; yaw: number; y?: number }
export interface Crop { x: number; z: number; kind: string; grow: number /*0..1*/; water: number; health: number }
export interface LightSrc { x: number; z: number; y: number; r: number; col: number; k: number /*şiddet*/; flicker: number; room?: number /*oda lambası*/ }

export interface Weather { rain: number; snow: number; fog: number; wind: number; windDir: number; cloud: number; temp: number /*°C dış*/; thunder: number; wetGround: number; snowCover: number }
export interface GameTime { t: number /*sim saniye*/; day: number; hour: number /*0..24*/; month: number /*0..11*/; date: number; speed: number }

// ---------- Olaylar ----------
export type SimEvent =
  | { t: 'shot'; x: number; z: number; y: number; yaw: number; cal: string; sup: boolean; barrel: number /*mm*/; plat: string; hits: { x: number; z: number; y: number; mat: 'flesh' | 'wall' | 'wood' | 'metal' | 'glass' | 'ground' | 'none' }[] }
  | { t: 'dry' | 'rack' | 'magout' | 'magin' | 'jam' | 'unjam'; x: number; z: number; plat: string }
  | { t: 'swing'; x: number; z: number; yaw: number; w: string }
  | { t: 'melee'; x: number; z: number; y: number; yaw: number; w: string; mat: 'flesh' | 'wood' | 'metal' | 'glass' | 'wall'; kill: boolean; crit: boolean }
  | { t: 'zhit'; id: number; x: number; z: number; y: number; yaw: number; part: number; dmg: number; kill: boolean; gore: number }
  | { t: 'zsound'; id: number; x: number; z: number; k: 'groan' | 'alert' | 'attack' | 'scream' | 'die' | 'bash' }
  | { t: 'hurt'; part: BodyPart; kind: WoundKind; dmg: number }
  | { t: 'step'; x: number; z: number; surf: 'grass' | 'dirt' | 'asphalt' | 'wood' | 'tile' | 'carpet' | 'water' | 'snow' | 'gravel'; run: boolean; crouch: boolean; who: 0 | 1 /*oyuncu, zombi*/ }
  | { t: 'door'; x: number; z: number; open: boolean; key: number } | { t: 'locked'; x: number; z: number }
  | { t: 'glass'; x: number; z: number; key: number } | { t: 'break'; x: number; z: number; mat: 'wood' | 'metal'; key: number } | { t: 'bash'; x: number; z: number; mat: 'wood' | 'metal' | 'glass'; key: number }
  | { t: 'build'; x: number; z: number; k: 'hammer' | 'saw' | 'weld' | 'done' | 'plank' } | { t: 'chop'; x: number; z: number; tree: number; fell: boolean; yaw: number }
  | { t: 'boom'; x: number; z: number; r: number; k: 'molotov' | 'pipe' } | { t: 'throw'; x0: number; z0: number; x1: number; z1: number; dur: number; k: string } | { t: 'alarm'; x: number; z: number; on: boolean }
  | { t: 'ui'; k: 'open' | 'close' | 'move' | 'equip' | 'craft' | 'levelup' | 'click' | 'error' | 'zip' | 'attach' | 'detach' | 'page' } | { t: 'consume'; k: 'eat' | 'drink' | 'pill' | 'bandage' }
  | { t: 'msg'; text: T2; tone: 'info' | 'good' | 'bad' | 'warn' } | { t: 'speech'; text: T2 } | { t: 'thunder'; x: number; z: number; dist: number } | { t: 'heli'; on: boolean; x: number; z: number } | { t: 'power'; on: boolean } | { t: 'death' };

// ---------- Sandbox ----------
export type SandboxOpts = Record<string, number>; // data/sandbox.ts anahtarları; bool = 0/1

// ---------- Sim görünümü (çizim, ses, arayüz okur) ----------
export interface SimView {
  world: World; opts: SandboxOpts; time: GameTime; weather: Weather; player: Player;
  zombies: Zombie[] /*ölüler dahil: state 'dead' ceset olarak kalır*/; ground: GroundItem[]; lights: LightSrc[]; crops: Crop[]; fires: { x: number; z: number; r: number; t: number }[];
  power: boolean; water: boolean; explored: Uint8Array /*N*N harita için*/; vis: Uint8Array /*N*N oyuncunun gördüğü karo 0/255*/;
  /** dünya değişti sayaçları: render artımlı güncelleme için. dirty: son tikte değişen kenar anahtarları / prop id / ağaç indeksleri */
  rev: { edges: number; props: number; trees: number; block: number }; dirtyEdges: number[]; dirtyProps: number[]; dirtyTrees: number[];
  noise: { x: number; z: number; r: number; t: number }[] /*son gürültüler, HUD göstergesi*/;
}
/** Etkileşim adayı (E tuşu / sağ tık menüsü). */
export interface Interact { id: string; label: T2; x: number; z: number; y: number; key?: string; cmd: Cmd; more?: { label: T2; cmd: Cmd; dis?: T2 }[] }
/** Envanter yeri: 'inv' | 'ground' | {c: konteyner id} | {bag: çanta uid} | {worn: yuva} */
export type Loc = 'inv' | 'ground' | { c: number } | { bag: number } | { worn: WearSlot };
export type Cmd =
  | { t: 'move'; uid: number; from: Loc; to: Loc; n?: number } | { t: 'equip'; uid: number; hand: 'right' | 'left' | 'both' } | { t: 'unequip'; hand: 'right' | 'left' }
  | { t: 'wear'; uid: number } | { t: 'unwear'; slot: WearSlot } | { t: 'use'; uid: number /*ye, iç, oku, aç*/; part?: number } | { t: 'drop'; uid: number; n?: number } | { t: 'hotbar'; slot: number; uid: number }
  | { t: 'craft'; id: string; n?: number } | { t: 'attach'; gun: number; slot: string; uid: number } | { t: 'detach'; gun: number; slot: string } | { t: 'loadmag'; mag: number } | { t: 'unloadmag'; mag: number } | { t: 'clean'; gun: number } | { t: 'repair'; uid: number } | { t: 'rename'; uid: number; name: string }
  | { t: 'treat'; wound: number; with: number | 'stitch' | 'splint' | 'remove' } | { t: 'perk'; skill: SkillId; id: string } | { t: 'build'; id: string; x: number; z: number; rot: number /*kenar yapıları: rot 0 kuzey, 1 batı*/ }
  | { t: 'interact'; it: Interact } | { t: 'edge'; key: number; k: 'open' | 'lock' | 'barricade' | 'metal' | 'unbarricade' | 'climb' | 'smash' | 'curtain' | 'dismantle' } | { t: 'prop'; id: number; k: 'toggle' | 'dismantle' | 'sleep' | 'drink' | 'fill' | 'refuel' | 'rest' | 'alarm' } | { t: 'light'; room: number }
  | { t: 'crop'; x: number; z: number; k: 'till' | 'plant' | 'water' | 'harvest'; kind?: string } | { t: 'chop'; tree: number } | { t: 'forage' } | { t: 'speed'; v: number } | { t: 'cancel' } | { t: 'firemode' } | { t: 'reload' } | { t: 'flashlight' };
export interface Input { mx: number; mz: number /*dünya ekseninde hareket -1..1*/; aimX: number; aimZ: number; aim: boolean /*sağ tık*/; fire: boolean /*sol tık basılı*/; firePress: boolean; run: boolean; crouch: boolean; shove: boolean }
export interface NewGame { name: string; look: Look; occ: string; traits: string[]; spawn: number; opts: SandboxOpts; seed: number; outfit?: string[] }
/** Arayüzün oyuna eriştiği tek kapı (src/game uygular; dev/mock.ts sahtesini verir). */
export interface GameApi {
  sim: SimView; lang: 0 | 1; settings: Settings; paused: boolean;
  cmd(c: Cmd): void; interacts(): Interact[] /*yakındakiler, en iyisi ilk*/; nearContainers(): Container[]; count(id: string): number /*envanter+yakın kap*/;
  canCraft(id: string): { ok: boolean; missing: { id: string; need: number; have: number }[]; skill?: { id: SkillId; need: number }; tool?: string[]; near?: string; known: boolean };
  newGame(g: NewGame): void; save(): void; load(): boolean; hasSave(): boolean; quit(): void; setPaused(p: boolean): void; setSettings(s: Partial<Settings>): void;
  /** inşa hayaleti: null kapatır */ setBuildGhost(id: string | null): void; stat(k: string): number;
  /** Menü altındaki tanı satırı: sürüm, ekran kartı, girdi ve çizim durumu */ diag?(): string;
}
export interface Settings { quality: 'low' | 'medium' | 'high' | 'ultra'; lang: 0 | 1; master: number; sfx: number; ambience: number; music: number; shake: number; gore: number; fps: boolean; uiScale: number; edgePan: boolean; grain: number; pixel?: 0 | 1 | 2 /*piksel dokusu: kapalı, ince, kalın*/; lefty?: boolean /*telefonda kumandalar ayna*/ }
