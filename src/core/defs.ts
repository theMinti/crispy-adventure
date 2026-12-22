// Oyun verileri: gruplar, silahlar, birimler, mangalar, tahkimat, destek güçleri, haritalar, modlar.
import type { FactionId, FortType, MapId, ModeId, PowerId, Role, SquadId, VehicleType, WeaponId, DroneType } from './types';

export const TICK = 1 / 20;

export interface FactionDef { id: FactionId; side: string; sideEn: string; name: string; nameEn: string; short: string; color: string; dark: string; motto: string; mottoEn: string; desc: string; descEn: string }
export const FACTION: Record<FactionId, FactionDef> = {
  west: { id: 'west', side: 'Batı', sideEn: 'West', name: 'Meridyen Koalisyonu', nameEn: 'Meridian Coalition', short: 'MRD', color: '#4fa8e0', dark: '#1d4766', motto: 'Az asker, tam isabet.', mottoEn: 'Few soldiers, exact fire.', desc: 'Pahalı ama isabetli piyade, hassas topçu ve hava desteği.', descEn: 'Costly but accurate infantry, precision artillery and air support.' },
  east: { id: 'east', side: 'Doğu', sideEn: 'East', name: 'Voskar Cumhuriyeti', nameEn: 'Republic of Voskar', short: 'VSK', color: '#e0523a', dark: '#6b2117', motto: 'Önce top konuşur.', mottoEn: 'The guns speak first.', desc: 'Kalabalık mangalar, ağır zırh, roket topçusu ve balistik füze.', descEn: 'Large squads, heavy armour, rocket artillery and ballistic missiles.' },
  rebel: { id: 'rebel', side: 'İsyancılar', sideEn: 'Rebels', name: 'Kül Ağı', nameEn: 'Ash Network', short: 'KÜL', color: '#e6b13c', dark: '#6e5012', motto: 'Toprağın altı bizim.', mottoEn: 'Below ground is ours.', desc: 'Ucuz hücreler, tüneller, EYP, FPV sürüsü ve patlayıcı kara dronları.', descEn: 'Cheap cells, tunnels, IEDs, FPV swarms and explosive ground drones.' },
};

export interface WeaponDef {
  id: WeaponId; name: string; cls: 'bullet' | 'proj' | 'special';
  range: number; min?: number; dmg: number; pen: number;      // pen: 0..10 zırh delme
  rof: number;                                                 // seri içi atış/sn
  burst: [number, number]; pause: [number, number];            // seri uzunluğu, seri arası sn
  mag: number; reload: number; acc: number;                    // acc: 0..1 menzil yarısında isabet
  supp: number;                                                // atış başına baskı 0..1
  splash?: number; splashDmg?: number; speed?: number; tracer: number; // her n. mermi izli
}
const W = (d: WeaponDef) => d;
export const WEAPON: Record<WeaponId, WeaponDef> = {
  rifle_w: W({ id: 'rifle_w', name: 'MK-7 Karabina', cls: 'bullet', range: 36, dmg: 24, pen: 0, rof: 7, burst: [2, 4], pause: [0.7, 1.5], mag: 30, reload: 2.4, acc: 0.42, supp: 0.05, tracer: 5 }),
  rifle_e: W({ id: 'rifle_e', name: 'V-12 Tüfek', cls: 'bullet', range: 34, dmg: 25, pen: 0, rof: 7.5, burst: [3, 5], pause: [0.8, 1.6], mag: 30, reload: 2.6, acc: 0.34, supp: 0.055, tracer: 4 }),
  rifle_r: W({ id: 'rifle_r', name: 'Eski Tüfek', cls: 'bullet', range: 32, dmg: 27, pen: 0, rof: 7, burst: [2, 6], pause: [0.8, 1.9], mag: 30, reload: 2.9, acc: 0.28, supp: 0.06, tracer: 4 }),
  lmg: W({ id: 'lmg', name: 'Hafif Makineli', cls: 'bullet', range: 44, dmg: 25, pen: 0.4, rof: 10.5, burst: [6, 14], pause: [0.8, 1.7], mag: 100, reload: 5, acc: 0.27, supp: 0.085, tracer: 3 }),
  hmg: W({ id: 'hmg', name: 'Ağır Makineli', cls: 'bullet', range: 54, dmg: 48, pen: 2.2, rof: 8, burst: [5, 11], pause: [0.6, 1.4], mag: 120, reload: 5, acc: 0.32, supp: 0.12, tracer: 2 }),
  dmr: W({ id: 'dmr', name: 'Keskin Nişancı Tüfeği', cls: 'bullet', range: 66, dmg: 88, pen: 0.6, rof: 1, burst: [1, 1], pause: [2, 3.4], mag: 8, reload: 3.2, acc: 0.78, supp: 0.16, tracer: 0 }),
  smg: W({ id: 'smg', name: 'Makineli Tabanca', cls: 'bullet', range: 22, dmg: 19, pen: 0, rof: 11, burst: [3, 6], pause: [0.7, 1.3], mag: 30, reload: 2.1, acc: 0.32, supp: 0.05, tracer: 0 }),
  rpg: W({ id: 'rpg', name: 'Tanksavar Roketi', cls: 'proj', range: 42, min: 5, dmg: 430, pen: 7, rof: 1, burst: [1, 1], pause: [5, 7], mag: 1, reload: 6, acc: 0.6, supp: 0.5, splash: 3, splashDmg: 70, speed: 46, tracer: 0 }),
  atgm: W({ id: 'atgm', name: 'Güdümlü Tanksavar', cls: 'proj', range: 74, min: 9, dmg: 700, pen: 9.5, rof: 1, burst: [1, 1], pause: [8, 10], mag: 1, reload: 9, acc: 0.92, supp: 0.4, splash: 2.6, splashDmg: 75, speed: 34, tracer: 0 }),
  grenade: W({ id: 'grenade', name: 'El Bombası', cls: 'proj', range: 20, min: 5, dmg: 0, pen: 0.8, rof: 1, burst: [1, 1], pause: [8, 14], mag: 1, reload: 1, acc: 0.8, supp: 0.6, splash: 4.2, splashDmg: 95, speed: 13, tracer: 0 }),
  smokegren: W({ id: 'smokegren', name: 'Sis Bombası', cls: 'proj', range: 24, dmg: 0, pen: 0, rof: 1, burst: [1, 1], pause: [10, 10], mag: 1, reload: 1, acc: 0.9, supp: 0, speed: 13, tracer: 0 }),
  mortar82: W({ id: 'mortar82', name: '82 mm Havan', cls: 'proj', range: 120, min: 24, dmg: 0, pen: 1.8, rof: 1, burst: [1, 1], pause: [3.4, 4.6], mag: 1, reload: 3.6, acc: 0.5, supp: 0.7, splash: 6, splashDmg: 88, speed: 40, tracer: 0 }),
  cannon: W({ id: 'cannon', name: 'Tank Topu', cls: 'proj', range: 72, dmg: 520, pen: 9, rof: 1, burst: [1, 1], pause: [6, 7.5], mag: 1, reload: 6, acc: 0.8, supp: 0.9, splash: 4.4, splashDmg: 105, speed: 130, tracer: 0 }),
  autocannon: W({ id: 'autocannon', name: '30 mm Otomatik Top', cls: 'bullet', range: 60, dmg: 62, pen: 4.5, rof: 4.5, burst: [3, 6], pause: [1.1, 2], mag: 60, reload: 5, acc: 0.5, supp: 0.2, splash: 1.3, splashDmg: 26, tracer: 1 }),
  coax: W({ id: 'coax', name: 'Eş Eksenli Makineli', cls: 'bullet', range: 46, dmg: 24, pen: 0.4, rof: 10, burst: [5, 12], pause: [0.8, 1.8], mag: 200, reload: 6, acc: 0.3, supp: 0.08, tracer: 3 }),
  howitzer: W({ id: 'howitzer', name: '155 mm Obüs', cls: 'proj', range: 190, min: 34, dmg: 0, pen: 5, rof: 1, burst: [1, 1], pause: [7, 8.5], mag: 1, reload: 7.5, acc: 0.72, supp: 1, splash: 9.5, splashDmg: 185, speed: 62, tracer: 0 }),
  mlrs: W({ id: 'mlrs', name: '122 mm Roket', cls: 'proj', range: 190, min: 40, dmg: 0, pen: 3, rof: 3, burst: [12, 12], pause: [26, 30], mag: 12, reload: 28, acc: 0.3, supp: 0.9, splash: 7, splashDmg: 105, speed: 60, tracer: 0 }),
  rocketpod: W({ id: 'rocketpod', name: 'Derme Çatma Roketatar', cls: 'proj', range: 110, min: 24, dmg: 0, pen: 2.2, rof: 2.4, burst: [6, 6], pause: [20, 24], mag: 6, reload: 22, acc: 0.2, supp: 0.8, splash: 5.6, splashDmg: 88, speed: 52, tracer: 0 }),
  fpvwar: W({ id: 'fpvwar', name: 'FPV Harp Başlığı', cls: 'special', range: 130, dmg: 520, pen: 7.6, rof: 1, burst: [1, 1], pause: [9, 11], mag: 1, reload: 10, acc: 0.86, supp: 0.6, splash: 3.2, splashDmg: 98, speed: 19, tracer: 0 }),
  ugvbomb: W({ id: 'ugvbomb', name: 'Kara Dronu Yükü', cls: 'special', range: 3, dmg: 900, pen: 9, rof: 1, burst: [1, 1], pause: [1, 1], mag: 1, reload: 1, acc: 1, supp: 1, splash: 9, splashDmg: 230, tracer: 0 }),
  minewar: W({ id: 'minewar', name: 'Mayın', cls: 'special', range: 1.4, dmg: 330, pen: 8, rof: 1, burst: [1, 1], pause: [1, 1], mag: 1, reload: 1, acc: 1, supp: 0.6, splash: 2.8, splashDmg: 100, tracer: 0 }),
  iedwar: W({ id: 'iedwar', name: 'EYP', cls: 'special', range: 4, dmg: 560, pen: 8.5, rof: 1, burst: [1, 1], pause: [1, 1], mag: 1, reload: 1, acc: 1, supp: 1, splash: 7, splashDmg: 175, tracer: 0 }),
  jetbomb: W({ id: 'jetbomb', name: 'Güdümlü Bomba', cls: 'special', range: 999, dmg: 0, pen: 8, rof: 1, burst: [1, 1], pause: [1, 1], mag: 1, reload: 1, acc: 1, supp: 1, splash: 11, splashDmg: 280, tracer: 0 }),
  ballistic: W({ id: 'ballistic', name: 'Balistik Füze', cls: 'special', range: 999, dmg: 0, pen: 10, rof: 1, burst: [1, 1], pause: [1, 1], mag: 1, reload: 1, acc: 1, supp: 1, splash: 19, splashDmg: 560, tracer: 0 }),
};

export interface RoleDef { id: Role; name: string; nameEn: string; hp: number; speed: number; sight: number; weapon: Record<FactionId, WeaponId>; ammo: number; grenades: number; rockets?: number; secondary?: WeaponId }
const same = (w: WeaponId): Record<FactionId, WeaponId> => ({ west: w, east: w, rebel: w });
const rifle: Record<FactionId, WeaponId> = { west: 'rifle_w', east: 'rifle_e', rebel: 'rifle_r' };
export const ROLE: Record<Role, RoleDef> = {
  rifle: { id: 'rifle', name: 'Tüfekçi', nameEn: 'Rifleman', hp: 100, speed: 3.3, sight: 44, weapon: rifle, ammo: 180, grenades: 2 },
  mg: { id: 'mg', name: 'Makineli Nişancı', nameEn: 'Machine Gunner', hp: 100, speed: 2.8, sight: 46, weapon: same('lmg'), ammo: 400, grenades: 0 },
  at: { id: 'at', name: 'Tanksavarcı', nameEn: 'Anti-Tank', hp: 100, speed: 2.9, sight: 48, weapon: rifle, ammo: 120, grenades: 0, rockets: 3 }, // rockets: west/east atgm, rebel rpg
  marksman: { id: 'marksman', name: 'Keskin Nişancı', nameEn: 'Marksman', hp: 90, speed: 3.1, sight: 66, weapon: same('dmr'), ammo: 48, grenades: 0 },
  medic: { id: 'medic', name: 'Sıhhiyeci', nameEn: 'Medic', hp: 100, speed: 3.5, sight: 42, weapon: rifle, ammo: 120, grenades: 0 },
  engineer: { id: 'engineer', name: 'İstihkâmcı', nameEn: 'Engineer', hp: 100, speed: 3.2, sight: 42, weapon: rifle, ammo: 120, grenades: 1 },
  droneop: { id: 'droneop', name: 'Dron Operatörü', nameEn: 'Drone Operator', hp: 90, speed: 3.2, sight: 44, weapon: same('smg'), ammo: 90, grenades: 0, rockets: 6 }, // rockets = fpv sayısı
  mortar: { id: 'mortar', name: 'Havancı', nameEn: 'Mortarman', hp: 100, speed: 2.7, sight: 40, weapon: same('smg'), ammo: 90, grenades: 0, rockets: 30 },
};

export interface VehicleDef { id: VehicleType; name: string; nameEn: string; hp: number; speed: number; turn: number; radius: number; len: number; wid: number; armor: [number, number, number]; sight: number; main: WeaponId | null; second: WeaponId | null; turret: boolean; tracked: boolean }
/** armor: [ön, yan, arka] 0..10 ; len/wid metre (modeller bu ölçüye uyar) */
export const VEHICLE: Record<VehicleType, VehicleDef> = {
  tank: { id: 'tank', name: 'Ana Muharebe Tankı', nameEn: 'Main Battle Tank', hp: 1250, speed: 6.4, turn: 0.95, radius: 2.3, len: 7.2, wid: 3.6, armor: [8.6, 6, 3.6], sight: 52, main: 'cannon', second: 'coax', turret: true, tracked: true },
  ifv: { id: 'ifv', name: 'Zırhlı Muharebe Aracı', nameEn: 'Infantry Fighting Vehicle', hp: 680, speed: 7.6, turn: 1.2, radius: 2.0, len: 6.6, wid: 3.1, armor: [4.6, 3.1, 2.1], sight: 54, main: 'autocannon', second: 'coax', turret: true, tracked: true },
  spg: { id: 'spg', name: 'Kundağı Motorlu Obüs', nameEn: 'Self-Propelled Howitzer', hp: 560, speed: 5, turn: 0.8, radius: 2.3, len: 7.4, wid: 3.4, armor: [2.6, 1.8, 1.4], sight: 36, main: 'howitzer', second: null, turret: true, tracked: true },
  mlrs: { id: 'mlrs', name: 'Çok Namlulu Roketatar', nameEn: 'Rocket Artillery', hp: 380, speed: 7.4, turn: 1.1, radius: 2.2, len: 7.6, wid: 2.7, armor: [1, 0.7, 0.7], sight: 34, main: 'mlrs', second: null, turret: true, tracked: false },
  technical: { id: 'technical', name: 'Silahlı Kamyonet', nameEn: 'Technical', hp: 270, speed: 11, turn: 1.9, radius: 1.5, len: 5, wid: 2.1, armor: [0.7, 0.5, 0.4], sight: 50, main: 'hmg', second: null, turret: true, tracked: false },
  rockettruck: { id: 'rockettruck', name: 'Roketli Kamyonet', nameEn: 'Rocket Pickup', hp: 270, speed: 9, turn: 1.6, radius: 1.6, len: 5.2, wid: 2.1, armor: [0.7, 0.5, 0.4], sight: 36, main: 'rocketpod', second: null, turret: true, tracked: false },
  truck: { id: 'truck', name: 'İkmal Kamyonu', nameEn: 'Supply Truck', hp: 320, speed: 8.6, turn: 1.3, radius: 1.9, len: 6.4, wid: 2.5, armor: [0.8, 0.5, 0.5], sight: 34, main: null, second: null, turret: false, tracked: false },
  ugv: { id: 'ugv', name: 'Patlayıcı Kara Dronu', nameEn: 'Explosive Ground Drone', hp: 120, speed: 5.6, turn: 2.8, radius: 0.7, len: 1.4, wid: 1.0, armor: [0.8, 0.8, 0.8], sight: 26, main: 'ugvbomb', second: null, turret: false, tracked: true },
};
/** Askerin aldığı hasarın çarpanı: Batı'nın plaka yeleği korur. Çatışma modunda aynalı maçlarla ayarlandı. */
export const TOUGH: Record<FactionId, number> = { west: 0.83, east: 1.04, rebel: 0.96 };
export const DRONE: Record<DroneType, { name: string; nameEn: string; hp: number; speed: number; sight: number; alt: number; life: number }> = {
  fpv: { name: 'FPV Dron', nameEn: 'FPV Drone', hp: 14, speed: 19, sight: 26, alt: 9, life: 26 },
  recon: { name: 'Keşif Dronu', nameEn: 'Recon Drone', hp: 30, speed: 13, sight: 48, alt: 24, life: 75 },
};

export interface SquadDef { id: SquadId; name: string; nameEn: string; roles: Partial<Record<FactionId, Role[]>>; vehicle?: VehicleType; cost: Record<FactionId, number>; time: number; pop: number; factions: FactionId[]; desc: string; descEn: string }
const all: FactionId[] = ['west', 'east', 'rebel'];
const c3 = (w: number, e: number, r: number) => ({ west: w, east: e, rebel: r });
export const SQUAD: Record<SquadId, SquadDef> = {
  rifle: { id: 'rifle', name: 'Piyade Mangası', nameEn: 'Rifle Squad', roles: { west: ['rifle', 'rifle', 'mg', 'at', 'medic', 'rifle'], east: ['rifle', 'rifle', 'rifle', 'mg', 'rifle', 'medic', 'rifle'], rebel: ['rifle', 'rifle', 'mg', 'rifle', 'at'] }, cost: c3(150, 130, 75), time: 7, pop: 6, factions: all, desc: 'Cephenin omurgası. Siper alır, manevra yapar, yaralısını bırakmaz.', descEn: 'Backbone of the line. Takes cover, manoeuvres, leaves no one behind.' },
  mg: { id: 'mg', name: 'Makineli Timi', nameEn: 'MG Team', roles: { west: ['mg', 'mg', 'rifle'], east: ['mg', 'mg', 'rifle'], rebel: ['mg', 'mg'] }, cost: c3(110, 100, 65), time: 6, pop: 3, factions: all, desc: 'Baskı ateşiyle düşmanı yere mıhlar.', descEn: 'Pins the enemy with suppressive fire.' },
  at: { id: 'at', name: 'Tanksavar Timi', nameEn: 'AT Team', roles: { west: ['at', 'at', 'rifle'], east: ['at', 'at', 'rifle'], rebel: ['at', 'at', 'at'] }, cost: c3(140, 125, 85), time: 7, pop: 3, factions: all, desc: 'Zırha karşı güdümlü füze ya da roket.', descEn: 'Guided missiles or rockets against armour.' },
  sniper: { id: 'sniper', name: 'Keskin Nişancı Timi', nameEn: 'Sniper Team', roles: { west: ['marksman', 'marksman'], east: ['marksman', 'marksman'], rebel: ['marksman', 'marksman'] }, cost: c3(120, 115, 80), time: 7, pop: 2, factions: all, desc: 'Uzun görüş, uzun menzil.', descEn: 'Long sight, long range.' },
  engineer: { id: 'engineer', name: 'İstihkâm Timi', nameEn: 'Engineer Team', roles: { west: ['engineer', 'engineer', 'engineer'], east: ['engineer', 'engineer', 'engineer', 'engineer'], rebel: ['engineer', 'engineer', 'engineer'] }, cost: c3(90, 85, 60), time: 5, pop: 3, factions: all, desc: 'Siper kazar, tahkimat kurar, mayın döşer ve söker.', descEn: 'Digs trenches, builds forts, lays and clears mines.' },
  drone: { id: 'drone', name: 'Dron Timi', nameEn: 'Drone Team', roles: { west: ['droneop', 'droneop'], east: ['droneop', 'droneop'], rebel: ['droneop', 'droneop'] }, cost: c3(150, 135, 90), time: 7, pop: 2, factions: all, desc: 'FPV kamikaze dronlarla uzaktan avlanır.', descEn: 'Hunts from afar with FPV kamikaze drones.' },
  mortar: { id: 'mortar', name: 'Havan Timi', nameEn: 'Mortar Team', roles: { west: ['mortar', 'mortar'], east: ['mortar', 'mortar'], rebel: ['mortar', 'mortar'] }, cost: c3(150, 135, 95), time: 7, pop: 2, factions: all, desc: 'Siperin arkasına dolaylı ateş.', descEn: 'Indirect fire behind cover.' },
  tank: { id: 'tank', name: 'Tank', nameEn: 'Tank', roles: {}, vehicle: 'tank', cost: c3(520, 440, 0), time: 16, pop: 8, factions: ['west', 'east'], desc: 'Cepheyi yarar. Yandan ve dronlardan sakının.', descEn: 'Breaks the front. Mind the flanks and drones.' },
  ifv: { id: 'ifv', name: 'Zırhlı Muharebe Aracı', nameEn: 'IFV', roles: {}, vehicle: 'ifv', cost: c3(330, 280, 0), time: 12, pop: 5, factions: ['west', 'east'], desc: '30 mm topla piyadeye yakın destek.', descEn: 'Close support with a 30 mm gun.' },
  spg: { id: 'spg', name: 'Kundağı Motorlu Obüs', nameEn: 'SP Howitzer', roles: {}, vehicle: 'spg', cost: c3(420, 0, 0), time: 14, pop: 6, factions: ['west'], desc: 'Görülen hedefe hassas uzun menzil topçu.', descEn: 'Accurate long-range fire on spotted targets.' },
  mlrs: { id: 'mlrs', name: 'Roket Topçusu', nameEn: 'Rocket Artillery', roles: {}, vehicle: 'mlrs', cost: c3(0, 400, 0), time: 14, pop: 6, factions: ['east'], desc: '12 roketlik salvo. İsabetsiz ama ezici.', descEn: '12-rocket salvo. Inaccurate but crushing.' },
  truck: { id: 'truck', name: 'İkmal Kamyonu', nameEn: 'Supply Truck', roles: {}, vehicle: 'truck', cost: c3(90, 80, 55), time: 6, pop: 2, factions: all, desc: 'Çevresindeki askerlere mühimmat dağıtır.', descEn: 'Resupplies nearby soldiers.' },
  technical: { id: 'technical', name: 'Silahlı Kamyonet', nameEn: 'Technical', roles: {}, vehicle: 'technical', cost: c3(0, 0, 140), time: 7, pop: 3, factions: ['rebel'], desc: 'Hızlı, kırılgan, ağır makineli.', descEn: 'Fast, fragile, heavy machine gun.' },
  rockettruck: { id: 'rockettruck', name: 'Roketli Kamyonet', nameEn: 'Rocket Pickup', roles: {}, vehicle: 'rockettruck', cost: c3(0, 0, 210), time: 10, pop: 3, factions: ['rebel'], desc: 'Vur-kaç roket salvosu.', descEn: 'Shoot-and-scoot rockets.' },
  ugv: { id: 'ugv', name: 'Patlayıcı Kara Dronu', nameEn: 'Explosive UGV', roles: {}, vehicle: 'ugv', cost: c3(0, 0, 95), time: 6, pop: 1, factions: ['rebel'], desc: 'Hedefe sokul, patlat.', descEn: 'Roll in, detonate.' },
};
export const SQUAD_ORDER: SquadId[] = ['rifle', 'mg', 'at', 'sniper', 'engineer', 'drone', 'mortar', 'truck', 'technical', 'ifv', 'tank', 'spg', 'mlrs', 'rockettruck', 'ugv'];

export interface FortDef { id: FortType; name: string; nameEn: string; hp: number; cost: number; work: number; factions: FactionId[]; buildable: boolean; blocks: 'none' | 'vehicle' | 'infantry' | 'all'; cover: number; losH: number; desc: string; descEn: string }
/** work: tek istihkâmcı için saniye */
export const FORT: Record<FortType, FortDef> = {
  hq: { id: 'hq', name: 'Karargâh', nameEn: 'Headquarters', hp: 5400, cost: 0, work: 0, factions: all, buildable: false, blocks: 'all', cover: 0.6, losH: 3, desc: 'Takviyelerin geldiği yer. Kaybedersen biter.', descEn: 'Reinforcements arrive here. Lose it and it is over.' },
  sandbag: { id: 'sandbag', name: 'Kum Torbası', nameEn: 'Sandbags', hp: 320, cost: 10, work: 5, factions: all, buildable: true, blocks: 'none', cover: 0.62, losH: 1, desc: 'Hızlı siper.', descEn: 'Quick cover.' },
  wire: { id: 'wire', name: 'Dikenli Tel', nameEn: 'Barbed Wire', hp: 130, cost: 8, work: 4, factions: all, buildable: true, blocks: 'none', cover: 0, losH: 0, desc: 'Piyadeyi yavaşlatır. Zırh ezip geçer.', descEn: 'Slows infantry. Armour crushes it.' },
  mine: { id: 'mine', name: 'Mayın', nameEn: 'Mine', hp: 20, cost: 15, work: 4, factions: all, buildable: true, blocks: 'none', cover: 0, losH: 0, desc: 'Basana kadar görünmez.', descEn: 'Unseen until stepped on.' },
  hedgehog: { id: 'hedgehog', name: 'Tank Engeli', nameEn: 'Tank Trap', hp: 700, cost: 18, work: 7, factions: ['west', 'east'], buildable: true, blocks: 'vehicle', cover: 0.35, losH: 0.6, desc: 'Araç geçişini keser.', descEn: 'Stops vehicles.' },
  mgnest: { id: 'mgnest', name: 'Makineli Yuvası', nameEn: 'MG Nest', hp: 520, cost: 60, work: 14, factions: all, buildable: true, blocks: 'infantry', cover: 0.75, losH: 1, desc: 'Ağır makineli. İçine asker koy.', descEn: 'Heavy MG. Needs a crew.' },
  bunker: { id: 'bunker', name: 'Sığınak', nameEn: 'Bunker', hp: 1500, cost: 130, work: 26, factions: all, buildable: true, blocks: 'all', cover: 0.92, losH: 1.6, desc: 'Topçuya dayanıklı mazgallı mevzi.', descEn: 'Loopholed position that shrugs off artillery.' },
  dronehub: { id: 'dronehub', name: 'FPV Dron Ağı', nameEn: 'FPV Drone Hub', hp: 420, cost: 170, work: 24, factions: all, buildable: true, blocks: 'all', cover: 0.5, losH: 2, desc: 'Görülen hedeflere kendiliğinden FPV yollar.', descEn: 'Launches FPVs at spotted targets by itself.' },
  jammer: { id: 'jammer', name: 'Sinyal Karıştırıcı', nameEn: 'Jammer', hp: 260, cost: 90, work: 14, factions: all, buildable: true, blocks: 'all', cover: 0.3, losH: 1.5, desc: '28 m içinde düşman dronlarını düşürür.', descEn: 'Drops enemy drones within 28 m.' },
  ammo: { id: 'ammo', name: 'Mühimmat Deposu', nameEn: 'Ammo Depot', hp: 300, cost: 50, work: 10, factions: all, buildable: true, blocks: 'all', cover: 0.5, losH: 1.2, desc: 'Askerler buradan ikmal yapar. Vurulursa patlar.', descEn: 'Soldiers resupply here. Explodes when hit.' },
  tunnel: { id: 'tunnel', name: 'Tünel Girişi', nameEn: 'Tunnel Entrance', hp: 380, cost: 55, work: 14, factions: ['rebel'], buildable: true, blocks: 'none', cover: 0.5, losH: 0, desc: 'En yakın tünel ağına otomatik bağlanır.', descEn: 'Links to the nearest tunnel network.' },
  ied: { id: 'ied', name: 'EYP', nameEn: 'IED', hp: 20, cost: 30, work: 6, factions: ['rebel'], buildable: true, blocks: 'none', cover: 0, losH: 0, desc: 'Araç yaklaşınca ya da elle patlat.', descEn: 'Detonates near vehicles or on command.' },
  cache: { id: 'cache', name: 'Cephanelik', nameEn: 'Weapons Cache', hp: 2100, cost: 0, work: 0, factions: all, buildable: false, blocks: 'all', cover: 0.5, losH: 1.4, desc: 'Ara ve Yok Et hedefi.', descEn: 'Search and Destroy objective.' },
};
export const BUILD_ORDER: FortType[] = ['sandbag', 'wire', 'mine', 'hedgehog', 'mgnest', 'bunker', 'ammo', 'dronehub', 'jammer', 'tunnel', 'ied'];
export const TRENCH_COST = 3;       // metre başına
export const TUNNEL_COST = 4;       // metre başına
export const JAM_RADIUS = 28;
export const HUB_RADIUS = 95;

export interface PowerDef { id: PowerId; name: string; nameEn: string; cost: number; cd: number; factions: FactionId[]; radius: number; aim: boolean; desc: string; descEn: string }
/** aim: yön seçtirir (tıkla-sürükle) */
export const POWER: Record<PowerId, PowerDef> = {
  recon: { id: 'recon', name: 'Keşif Dronu', nameEn: 'Recon Drone', cost: 25, cd: 45, factions: all, radius: 26, aim: false, desc: 'Bölgeyi havadan gözler.', descEn: 'Watches an area from above.' },
  smoke: { id: 'smoke', name: 'Sis Perdesi', nameEn: 'Smoke Screen', cost: 20, cd: 40, factions: ['west', 'east'], radius: 9, aim: true, desc: 'Görüşü kesen sis hattı.', descEn: 'A line of vision-blocking smoke.' },
  artillery: { id: 'artillery', name: 'Topçu Atışı', nameEn: 'Artillery', cost: 60, cd: 70, factions: ['west', 'east'], radius: 13, aim: false, desc: 'Batı: isabetli 6 atım. Doğu: 14 atımlık alan ateşi.', descEn: 'West: 6 precise shells. East: 14-shell barrage.' },
  airstrike: { id: 'airstrike', name: 'Hava Saldırısı', nameEn: 'Airstrike', cost: 95, cd: 100, factions: ['west', 'east'], radius: 12, aim: true, desc: 'Jet, seçilen hat boyunca bomba bırakır.', descEn: 'A jet drops bombs along a line.' },
  ballistic: { id: 'ballistic', name: 'Balistik Füze', nameEn: 'Ballistic Missile', cost: 180, cd: 200, factions: ['west', 'east'], radius: 19, aim: false, desc: 'Geri sayım, sonra sessizlik.', descEn: 'A countdown, then silence.' },
  mortars: { id: 'mortars', name: 'Havan Yağmuru', nameEn: 'Mortar Rain', cost: 45, cd: 60, factions: ['rebel'], radius: 12, aim: false, desc: 'Gizli havanlardan 10 atım.', descEn: '10 rounds from hidden mortars.' },
  fpvswarm: { id: 'fpvswarm', name: 'FPV Sürüsü', nameEn: 'FPV Swarm', cost: 85, cd: 90, factions: ['rebel'], radius: 18, aim: false, desc: '7 FPV dron bölgedeki hedeflere dalar.', descEn: '7 FPV drones dive into an area.' },
  ambush: { id: 'ambush', name: 'Pusu', nameEn: 'Ambush', cost: 70, cd: 100, factions: ['rebel'], radius: 6, aim: false, desc: 'Seçilen noktada yerin altından bir hücre çıkar.', descEn: 'A cell emerges from below at the chosen spot.' },
  detonate: { id: 'detonate', name: 'EYP Ateşle', nameEn: 'Detonate IEDs', cost: 0, cd: 5, factions: ['rebel'], radius: 14, aim: false, desc: 'Bölgedeki EYP’leri patlatır.', descEn: 'Sets off IEDs in an area.' },
};
export const POWER_ORDER: PowerId[] = ['recon', 'smoke', 'artillery', 'airstrike', 'ballistic', 'mortars', 'fpvswarm', 'ambush', 'detonate'];

export const MAPS: Record<MapId, { id: MapId; name: string; nameEn: string; desc: string; descEn: string }> = {
  steppe: { id: 'steppe', name: 'Sarı Bozkır', nameEn: 'Yellow Steppe', desc: 'Tarlalar, ağaç hatları ve karşılıklı siperler.', descEn: 'Fields, tree lines and facing trenches.' },
  city: { id: 'city', name: 'Kırık Bulvar', nameEn: 'Broken Boulevard', desc: 'Apartmanlar, dar sokaklar, enkaz barikatlar.', descEn: 'Apartment blocks, narrow streets, wreck barricades.' },
  desert: { id: 'desert', name: 'Tuz Kapısı', nameEn: 'Salt Gate', desc: 'Kerpiç kasaba ve altındaki tünel ağı.', descEn: 'A mud-brick town above a tunnel network.' },
  forest: { id: 'forest', name: 'Islak Orman', nameEn: 'Wet Forest', desc: 'Dere, köprüler, sis ve çamur.', descEn: 'A stream, bridges, fog and mud.' },
  factory: { id: 'factory', name: 'Dökümhane', nameEn: 'The Foundry', desc: 'Kar altında sanayi bölgesi, uzun açık avlular.', descEn: 'A snowbound industrial zone with long open yards.' },
};
export const MAP_ORDER: MapId[] = ['steppe', 'city', 'desert', 'forest', 'factory'];

export const MODES: Record<ModeId, { id: ModeId; name: string; nameEn: string; desc: string; descEn: string }> = {
  skirmish: { id: 'skirmish', name: 'Çatışma', nameEn: 'Skirmish', desc: 'Bölgeleri tut, ordunu büyüt, düşman karargâhını yık.', descEn: 'Hold ground, grow your army, destroy the enemy HQ.' },
  frontlines: { id: 'frontlines', name: 'Cephe Hattı', nameEn: 'Frontlines', desc: 'Sektörler sırayla el değiştirir. Hattı sonuna kadar it.', descEn: 'Sectors change hands in order. Push the line to the end.' },
  squads: { id: 'squads', name: 'Manga', nameEn: 'Squads', desc: 'Üs yok, takviye yok. Üç mangayla en iyi beş raund.', descEn: 'No base, no reinforcements. Three squads, best of five.' },
  snd: { id: 'snd', name: 'Ara ve Yok Et', nameEn: 'Search and Destroy', desc: 'İki cephaneliği bul ve süre dolmadan yok et ya da koru.', descEn: 'Find and destroy two caches before time runs out, or guard them.' },
  defend: { id: 'defend', name: 'Savunma', nameEn: 'Defend', desc: 'Kaz, tahkim et, dalgaları karşıla.', descEn: 'Dig in, fortify, meet the waves.' },
};
export const MODE_ORDER: ModeId[] = ['skirmish', 'frontlines', 'squads', 'snd', 'defend'];
