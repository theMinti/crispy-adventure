// Arayüz metinleri. Oyun verisi adları (manga, yapı, güç, harita, mod) core/defs.ts'ten gelir.
import type { FactionId, ModeId, OrderType, SoldierStatus, SquadId, TimeOfDay, Weather } from '../core/types';
export type Lang = 'tr' | 'en';
type Pair = readonly [tr: string, en: string];

const D = {
  newMatch: ['Yeni maç', 'New match'], howTo: ['Nasıl oynanır', 'How to play'], settings: ['Ayarlar', 'Settings'], credits: ['Künye', 'Credits'],
  made: ['Claude ile yapılmış, ticari olmayan demo.', 'Made with Claude. Non-commercial demo.'],
  back: ['Geri', 'Back'], close: ['Kapat', 'Close'], start: ['Maça başla', 'Start match'],
  mode: ['Mod', 'Mode'], map: ['Harita', 'Map'], yourSide: ['Grubun', 'Your side'], enemy: ['Rakip', 'Opponent'], enemyUpTo2: ['Rakip (en çok iki)', 'Opponents (up to two)'],
  difficulty: ['Zorluk', 'Difficulty'], easy: ['Kolay', 'Easy'], normal: ['Normal', 'Normal'], hard: ['Zor', 'Hard'],
  role: ['Görevin', 'Your role'], attacker: ['Saldıran', 'Attacker'], defender: ['Savunan', 'Defender'],
  time: ['Saat', 'Time of day'], weather: ['Hava', 'Weather'], byMap: ['Haritaya göre', 'Map default'],
  strengths: ['Güçlü yanları', 'Strengths'], weaknesses: ['Zayıf yanları', 'Weaknesses'],
  paused: ['Duraklatıldı', 'Paused'], pausedHint: ['Emir vermeye devam edebilirsin.', 'You can still give orders.'],
  resume: ['Devam et', 'Resume'], restart: ['Maçı yeniden başlat', 'Restart match'], quit: ['Ana menüye dön', 'Quit to main menu'], menu: ['Menü', 'Menu'], pause: ['Duraklat', 'Pause'],
  quality: ['Görüntü kalitesi', 'Graphics quality'], q_low: ['Düşük', 'Low'], q_medium: ['Orta', 'Medium'], q_high: ['Yüksek', 'High'], q_ultra: ['En yüksek', 'Ultra'],
  picture: ['Görüntü', 'Picture'], sound: ['Ses', 'Sound'], play: ['Oynanış', 'Gameplay'],
  master: ['Genel ses', 'Master volume'], sfx: ['Silah ve patlamalar', 'Weapons and blasts'], music: ['Müzik', 'Music'], voice: ['Telsiz konuşmaları', 'Radio voices'],
  lang: ['Dil', 'Language'], edge: ['Fare kenardayken kaydır', 'Scroll at screen edges'], shake: ['Ekran sarsıntısı', 'Screen shake'], grain: ['Film greni', 'Film grain'],
  bars: ['Asker can çubukları', 'Soldier health bars'], bar_always: ['Hep göster', 'Always'], bar_selected: ['Seçiliyken', 'When selected'], bar_damaged: ['Yaralıyken', 'When hurt'],
  on: ['Açık', 'On'], off: ['Kapalı', 'Off'],
  supply: ['İkmal', 'Supply'], command: ['Komuta', 'Command'], pop: ['Nüfus', 'Population'], perSec: ['/sn', '/s'],
  supplyTip: ['Birlik çağırır, tahkimat kurar. Tuttuğun bölgeler geliri artırır.', 'Calls units and builds defences. Held areas raise your income.'],
  commandTip: ['Topçu, hava ve dron desteği için harcanır.', 'Spent on artillery, air and drone support.'],
  popTip: ['Sahadaki birliklerin kapladığı yer. Sınıra gelince takviye bekler.', 'Room taken by units in the field. At the cap, reinforcements wait.'],
  speed: ['Oyun hızı', 'Game speed'], area: ['Bölge', 'Area'], held: ['bölge', 'areas'],
  hqShort: ['Karargâh', 'HQ'], sector: ['Sektör', 'Sector'], round: ['Raund', 'Round'], wave: ['Dalga', 'Wave'], nextWave: ['Sonraki dalga', 'Next wave'], timeLeft: ['Kalan süre', 'Time left'],
  neutral: ['Tarafsız', 'Neutral'], contested: ['çatışma var', 'contested'], locked: ['kapalı', 'locked'],
  destroyCaches: ['Cephanelikleri yok et', 'Destroy the caches'], guardCaches: ['Cephanelikleri koru', 'Guard the caches'],
  underground: ['Yeraltı', 'Tunnels'], undergroundTip: ['Tünelleri ve içindekileri gösterir.', 'Shows tunnels and who is inside.'], drone: ['Dron', 'Drone'], droneTip: ['Havadaki dronunun kamerasına geçer.', 'Switches to the camera of your drone in flight.'], noDrone: ['Havada dronun yok.', 'You have no drone in the air.'],
  minimap: ['Küçük harita. Sol tık bakar, sağ tık gönderir.', 'Minimap. Left click looks, right click sends.'],
  a_attack: ['Saldırarak ilerle', 'Attack move'], a_attack_d: ['Yolda karşılaştığı düşmanla çatışarak ilerler.', 'Advances and fights whatever it meets.'],
  a_stop: ['Dur', 'Stop'], a_stop_d: ['Emri iptal eder, olduğu yerde siper arar.', 'Cancels the order and looks for cover nearby.'],
  a_hold: ['Mevzi koru', 'Hold position'], a_hold_d: ['Yerinden ayrılmaz, düşmanı kovalamaz.', 'Stays put and does not chase.'],
  a_retreat: ['Geri çekil', 'Retreat'], a_retreat_d: ['Karargâha doğru çekilir, yaralısını da alır.', 'Falls back to HQ and brings the wounded.'],
  a_grenade: ['El bombası', 'Grenade'], a_grenade_d: ['Seçtiğin noktaya el bombası atar.', 'Throws a grenade at the chosen spot.'],
  a_smoke: ['Sis bombası', 'Smoke grenade'], a_smoke_d: ['Görüşü kesen sis atar. Geçişi ve geri çekilmeyi örter.', 'Blocks sight. Covers a crossing or a retreat.'],
  a_fpv: ['FPV yolla', 'Launch FPV'], a_fpv_d: ['Dron operatörü hedefe kamikaze dron gönderir.', 'The operator sends a kamikaze drone.'],
  a_trench: ['Siper kaz', 'Dig trench'], a_trench_d: ['Çizdiğin hat boyunca siper kazar. Metresi {n} ikmal.', 'Digs along the line you draw. {n} supply per metre.'],
  a_tunnel: ['Tünel kaz', 'Dig tunnel'], a_tunnel_d: ['Yerin altından yeni hat açar. Metresi {n} ikmal.', 'Opens a new line below ground. {n} supply per metre.'],
  a_build: ['İnşa et', 'Build'], a_build_d: ['Tahkimat listesini açar. İstihkâm timi seçili değilse en yakındaki gider.', 'Opens the list of defences. If no engineers are selected, the nearest team goes.'],
  a_enter: ['Binaya gir', 'Enter building'], a_enter_d: ['En yakın binaya ya da mevziye yerleşir.', 'Moves into the nearest building or position.'],
  a_exit: ['Dışarı çık', 'Leave'], a_exit_d: ['Binadan ya da tünelden çıkar.', 'Leaves the building or tunnel.'],
  needEngineer: ['Sahada istihkâm timin yok.', 'You have no engineer team in the field.'], needGrenade: ['El bombası kalmadı.', 'No grenades left.'], needDrone: ['Hazır dronu olan operatör gerekir.', 'Needs an operator with a drone ready.'], needBuilding: ['Yakında girilecek yer yok.', 'Nothing to enter nearby.'], needInfantry: ['Yalnız piyade yapabilir.', 'Infantry only.'],
  reinforce: ['Takviye', 'Reinforcements'], powers: ['Destek', 'Support'], rally: ['Toplanma noktası', 'Rally point'], rallyTip: ['Yeni birliklerin gideceği yeri seç.', 'Choose where new units go.'],
  needSupply: ['İkmal yetmiyor.', 'Not enough supply.'], needCommand: ['Komuta puanı yetmiyor.', 'Not enough command.'], needPop: ['Nüfus sınırı dolu.', 'Population cap reached.'], cooling: ['{n} sn sonra hazır.', 'Ready in {n} s.'], cancelQueue: ['Tıkla: sıradan çıkar, ikmal geri gelir.', 'Click to cancel and refund.'], crew: ['{n} asker', '{n} soldiers'], popN: ['{n} nüfus', '{n} pop'], secs: ['{n} sn', '{n} s'], noBuy: ['Bu modda takviye yok.', 'No reinforcements in this mode.'],
  reinforceTip: ['Takviye listesini açar, kapatır.', 'Shows or hides the reinforcement list.'], queueFull: ['Sıra dolu.', 'The queue is full.'],
  health: ['Can', 'Health'], ammo: ['Mühimmat', 'Ammo'], suppression: ['Baskı', 'Suppression'], garrison: ['İçerideki asker', 'Garrison'], droneStock: ['Hazır dron', 'Drones ready'], ammoStock: ['Kalan mühimmat', 'Ammo left'], building: ['İnşa ediliyor', 'Under construction'], detonate: ['Patlat', 'Detonate'], evacuate: ['Boşalt', 'Evacuate'], empty: ['boş', 'empty'], ruined: ['Yıkıntı', 'Ruin'], members: ['birim', 'units'], vet: ['Tecrübe', 'Veterancy'], kills: ['Vurduğu', 'Kills'], squads: ['Mangalar', 'Squads'], noSquads: ['Sahada birliğin yok. Takviye çağır.', 'No units in the field. Call reinforcements.'], more: ['{n} birlik daha', '{n} more'],
  t_place: ['Tıkla: yerleştir. Sürükle ya da X: çevir.', 'Click to place. Drag or X to turn.'], t_bad: ['Buraya kurulamaz.', 'Cannot be built here.'], t_line: ['Sürükleyerek hattı çiz.', 'Drag to draw the line.'], t_lineLen: ['{m} m, {c} ikmal', '{m} m, {c} supply'], t_lineBad: ['Bu hat kazılamaz.', 'This line cannot be dug.'], t_power: ['Tıkla: çağır.', 'Click to call it in.'], t_aim: ['Bas ve sürükle: yönü seç.', 'Press and drag to set direction.'], t_aiming: ['Bırak: çağır.', 'Release to call it in.'], t_attack: ['Nereye saldırsınlar?', 'Attack where?'], t_grenade: ['Bombanın düşeceği yeri seç.', 'Pick where the grenade lands.'], t_smoke: ['Sisin düşeceği yeri seç.', 'Pick where the smoke lands.'], t_fpv: ['Hedefi ya da bölgeyi seç.', 'Pick a target or area.'], t_rally: ['Toplanma noktasını seç.', 'Pick the rally point.'], t_cancel: ['Sağ tık: vazgeç', 'Right click cancels'],
  victory: ['Zafer', 'Victory'], defeat: ['Yenilgi', 'Defeat'], draw: ['Berabere', 'Draw'], again: ['Yeniden oyna', 'Play again'], group: ['Grup', 'Side'], s_kills: ['Verdirdiği kayıp', 'Kills'], s_losses: ['Kendi kaybı', 'Losses'], s_built: ['Kurduğu yapı', 'Built'], s_points: ['Tuttuğu bölge', 'Areas held'], duration: ['Maç süresi', 'Match length'], you: ['sen', 'you'],
  win_skirmish: ['Düşman karargâhı düştü.', 'The enemy headquarters has fallen.'], lose_skirmish: ['Karargâhını kaybettin.', 'You lost your headquarters.'],
  win_resolve: ['Bölgeleri sen tuttun, düşmanın direnci tükendi.', 'You held the ground and the enemy ran out of resolve.'], lose_resolve: ['Bölgeleri tutamadın, direncin tükendi.', 'You could not hold the ground and ran out of resolve.'], resolve: ['Direnç', 'Resolve'], resolveTip: ['Çubuk karargâhın canı, sayı grubun direncidir. En çok bölgeyi tutamayanın direnci erir, sıfırlanan kaybeder.', 'The bar is HQ health, the number is resolve. Whoever does not hold the most areas loses resolve, and at zero they are out.'], lastWave: ['Son dalga', 'Final wave'], tabPlay: ['Savaşın kuralları', 'How battle works'], tabKeys: ['Tuşlar ve fare', 'Keys and mouse'],
  win_frontlines: ['Hat sonuna kadar itildi.', 'The line was pushed to the end.'], lose_frontlines: ['Son sektör de elden çıktı.', 'The last sector is gone.'],
  win_squads: ['Raundların çoğunu sen aldın.', 'You took most of the rounds.'], lose_squads: ['Raundların çoğunu rakip aldı.', 'The opponent took most of the rounds.'],
  win_snd: ['Görev tamam.', 'Mission complete.'], lose_snd: ['Görev başarısız.', 'Mission failed.'],
  win_defend: ['Bütün dalgalar kırıldı.', 'Every wave was broken.'], lose_defend: ['Savunma çöktü.', 'The defence collapsed.'],
  loading: ['Harita hazırlanıyor', 'Preparing the map'],
  e_attack: ['Birliklerin ateş altında', 'Your units are under fire'], e_hq: ['Karargâhına saldırıyorlar', 'Your HQ is under attack'], e_point: ['Bölgene giriyorlar', 'They are entering your area'], e_incoming: ['Topçu ateşi geliyor', 'Incoming artillery'], e_squadlost: ['Bir mangan yok oldu', 'A squad was wiped out'], e_reinforce: ['Takviye geldi', 'Reinforcements arrived'], e_lowtickets: ['Direncin tükeniyor, bölge al', 'Your resolve is running out, take areas'], e_wave: ['Yeni dalga geliyor', 'A new wave is coming'], e_ballistic: ['Balistik füze yolda, dağılın', 'Ballistic missile inbound, spread out'],
  e_took: ['{p} senin', '{p} is yours'], e_lost: ['{p} elden çıktı', '{p} was lost'], e_other: ['{p} bölgesini {f} aldı', '{f} took {p}'], e_built: ['{s} hazır', '{s} is ready'], e_bldg: ['{s} senin', '{s} is yours'], e_bldgLost: ['{s} düşmana geçti', '{s} fell to the enemy'], e_wreck: ['{u} kaybedildi', '{u} lost'], e_wreckEnemy: ['Düşman aracı imha: {u}', 'Enemy vehicle destroyed: {u}'], e_collapse: ['{s} yıkıldı', '{s} was destroyed'],
  e_drag: ['Yaralı sipere sürükleniyor', 'Dragging a casualty to cover'], e_revived: ['Yaralı ayağa kalktı', 'A casualty is back on their feet'], e_noammo: ['Mühimmatı biten asker var', 'A soldier is out of ammo'], e_mines: ['Mayın görüldü', 'Mines spotted'], e_tank: ['Düşman zırhı görüldü', 'Enemy armour spotted'], e_look: ['Tıkla: oraya bak', 'Click to look there'],
  o_battery: ['Pil', 'Battery'], o_alt: ['İrtifa', 'Altitude'], o_speed: ['Hız', 'Speed'], o_signal: ['Sinyal', 'Signal'], o_target: ['Hedef', 'Target'], o_dist: ['Mesafe', 'Range'], o_none: ['aranıyor', 'searching'], o_exit: ['Dron kamerasından çık', 'Leave drone camera'], o_jam: ['Karıştırıcı yakında', 'Jammer nearby'], o_flight: ['Uçuş', 'Flight'],
  sameEnemy: ['En az bir rakip gerekir.', 'At least one opponent is needed.'], noCredits: ['Kaynak listesi yüklenemedi.', 'The source list could not be loaded.'],
} as const satisfies Record<string, Pair>;
export type Key = keyof typeof D;
export type Tr = (k: Key, v?: Record<string, string | number>) => string;
export function makeT(lang: Lang): Tr {
  const i = lang === 'en' ? 1 : 0;
  return (k, v) => { let s: string = D[k][i]; if (v) for (const n in v) s = s.replace(`{${n}}`, String(v[n])); return s; };
}
export const pick = (lang: Lang, p: Pair) => p[lang === 'en' ? 1 : 0];
/** defs.ts kayıtlarından dile göre ad/açıklama */
export const nm = (lang: Lang, d: { name: string; nameEn: string } | undefined, fallback = '') => d ? (lang === 'en' ? d.nameEn : d.name) : fallback;
export const ds = (lang: Lang, d: { desc: string; descEn: string }) => lang === 'en' ? d.descEn : d.desc;

export const STATUS: Record<SoldierStatus, Pair> = {
  idle: ['bekliyor', 'waiting'], moving: ['ilerliyor', 'moving'], toCover: ['sipere koşuyor', 'to cover'], inCover: ['siper aldı', 'in cover'], engaging: ['ateş ediyor', 'firing'],
  suppressed: ['baskı altında', 'pinned'], reloading: ['dolduruyor', 'reloading'], looting: ['mermi topluyor', 'scavenging'], dragging: ['yaralı taşıyor', 'dragging'], healing: ['yara sarıyor', 'treating'],
  digging: ['siper kazıyor', 'digging'], building: ['inşa ediyor', 'building'], assaulting: ['hücumda', 'assaulting'], retreating: ['çekiliyor', 'falling back'], garrisoned: ['içeride', 'inside'],
  tunnel: ['tünelde', 'in tunnel'], downed: ['yaralı', 'wounded'], piloting: ['dron uçuruyor', 'piloting'], shelling: ['havan atıyor', 'shelling'], dead: ['öldü', 'dead'],
};
export const ORDER: Record<OrderType, Pair> = {
  idle: ['Beklemede', 'Standing by'], move: ['İlerliyor', 'Moving'], attackMove: ['Saldırarak ilerliyor', 'Attack-moving'], attack: ['Hedefe saldırıyor', 'Attacking target'], hold: ['Mevziyi koruyor', 'Holding position'],
  garrison: ['Binaya giriyor', 'Entering building'], build: ['İnşa ediyor', 'Building'], retreat: ['Geri çekiliyor', 'Retreating'], tunnel: ['Tünele giriyor', 'Entering tunnel'], capture: ['Bölge alıyor', 'Taking an area'],
};
export const WEATHER: Record<Weather, Pair> = { clear: ['Açık', 'Clear'], overcast: ['Kapalı', 'Overcast'], rain: ['Yağmur', 'Rain'], snow: ['Kar', 'Snow'], dust: ['Toz', 'Dust'] };
export const TIME: Record<TimeOfDay, Pair> = { morning: ['Sabah', 'Morning'], noon: ['Öğle', 'Noon'], dusk: ['Akşam', 'Dusk'], night: ['Gece', 'Night'] };
export const BUILDING: Record<string, Pair> = { house_a: ['Ev', 'House'], house_b: ['İki katlı ev', 'Two-storey house'], barn: ['Ahır', 'Barn'], apartment: ['Apartman', 'Apartment block'], office: ['İş hanı', 'Office block'], warehouse: ['Depo', 'Warehouse'], shop: ['Dükkân', 'Shop'], compound: ['Kerpiç avlu', 'Mud-brick compound'] };
export const PROSCONS: Record<FactionId, { pro: Pair[]; con: Pair[] }> = {
  west: { pro: [['En isabetli piyade', 'Most accurate infantry'], ['Hassas obüs ve topçu atışı', 'Precise howitzers and artillery'], ['Her mangada tanksavarcı ve sıhhiyeci', 'AT soldier and medic in every rifle squad']], con: [['Birlikler pahalı, her kayıp ağır', 'Units are costly, every loss hurts'], ['Tünel ve EYP yok', 'No tunnels or IEDs']] },
  east: { pro: [['Yedi kişilik kalabalık mangalar', 'Large seven-man squads'], ['Daha ucuz tank ve zırhlı araç', 'Cheaper tanks and IFVs'], ['Alanı döven roket salvosu', 'Rocket salvos that blanket an area']], con: [['Topçusu dağınık düşer', 'Artillery scatters widely'], ['Piyade mangasında tanksavarcı yok', 'No AT soldier in the rifle squad']] },
  rebel: { pro: [['En ucuz birlikler', 'Cheapest units'], ['Tünelle cephenin arkasına çıkar', 'Tunnels lead behind the front'], ['EYP, FPV sürüsü, kara dronu', 'IEDs, FPV swarms, ground drones']], con: [['Tankı ve zırhlı aracı yok', 'No tanks or IFVs'], ['Tüfeği isabetsiz, mangada sıhhiyeci yok', 'Poor rifles, no squad medic']] },
};
export interface HelpBlock { icon: string; h: Pair; p: Pair }
export const HELP: HelpBlock[] = [
  { icon: 'inCover', h: ['Askerler kendi kararını verir', 'Soldiers think for themselves'], p: ['Sen nereye gidileceğini söylersin. Siper seçmeyi, köşeden eğilip ateş etmeyi, boşalan şarjörü değiştirmeyi, yerden mühimmat toplamayı ve yaralıyı sürükleyip sarmayı kendileri yapar. Ne yaptıklarını alt paneldeki asker kutularında okursun.', 'You say where to go. They pick cover, lean around corners, reload, scavenge ammo, and drag and treat the wounded on their own. The soldier boxes in the bottom panel tell you what each one is doing.'] },
  { icon: 'suppressed', h: ['Baskı öldürmeden durdurur', 'Suppression stops without killing'], p: ['Yoğun ateş altındaki asker yere yatar, az ve isabetsiz ateş eder. Önce makineliyle bastır, sonra başka bir mangayla yandan gir.', 'Soldiers under heavy fire drop, shoot less and miss more. Pin them with a machine gun, then come in from the side with another squad.'] },
  { icon: 'trench', h: ['Siper kaz, tahkim et', 'Dig in and fortify'], p: ['Her piyade siper kazar: hattı sürükleyerek çiz. Kum torbası, dikenli tel, mayın, makineli yuvası ve sığınağı istihkâm timi kurar. Boş yuva ateş etmez, içine asker koy.', 'Any infantry can dig: drag to draw the trench. Engineers build sandbags, wire, mines, MG nests and bunkers. An empty nest does not fire, so put soldiers in it.'] },
  { icon: 'garrisoned', h: ['Binaları tut', 'Hold buildings'], p: ['Seçili mangayla binaya sağ tıkla. Askerler pencerelere dağılır. Ağır silah binayı yıkabilir, zamanında çık.', 'Right-click a building with a squad selected. Soldiers spread out to the windows. Heavy weapons can bring it down, so leave in time.'] },
  { icon: 'tunnel', h: ['Yerin altı', 'Below ground'], p: ['Kül Ağı tünel kazar ve girişler arasında görünmeden dolaşır. Diğer gruplar bulduğu girişten inip tüneli temizleyebilir. Yeraltı görünümüyle içeriyi izle.', 'The Ash Network digs tunnels and moves unseen between entrances. Other sides can go down through an entrance they find and clear it. Use the tunnel view to follow the fight.'] },
  { icon: 'drone', h: ['Dronlar', 'Drones'], p: ['Dron timi görülen hedefe FPV yollar. FPV dron ağı bunu kendiliğinden yapar. Sinyal karıştırıcı 28 metre içindeki düşman dronlarını düşürür. Dron havadayken kamerasına geçebilirsin.', 'Drone teams send FPVs at spotted targets. A drone hub does it by itself. A jammer drops enemy drones within 28 metres. While a drone is flying you can switch to its camera.'] },
];
export interface KeyGroup { h: Pair; rows: { k: string[]; d: Pair }[] }
/** src/game/game.ts içindeki bağlarla birebir. Orada bir tuş değişirse burası da değişmeli. */
export const KEYS: KeyGroup[] = [
  { h: ['Fare ve seçim', 'Mouse and selection'], rows: [
    { k: ['Sol tık'], d: ['Manga seç. Sürükle: çoklu seç', 'Select squad. Drag to select many'] }, { k: ['Alt', 'Sol tık'], d: ['Tek asker seç', 'Select one soldier'] }, { k: ['Çift tık'], d: ['Ekrandaki aynı tür birlikler', 'Same type on screen'] },
    { k: ['Sağ tık'], d: ['Yürü, saldır, binaya gir', 'Move, attack, enter building'] }, { k: ['Sağ sürükle'], d: ['Varınca bakılacak yönü ver', 'Set facing on arrival'] },
    { k: ['Ctrl', 'A'], d: ['Bütün birlikleri seç', 'Select all units'] }, { k: ['Tab'], d: ['Sıradaki manga', 'Next squad'] }, { k: ['1–9'], d: ['Grubu seç. İki kez: oraya git', 'Select group. Twice to jump there'] }, { k: ['Ctrl', '1–9'], d: ['Gruba ata (Shift de olur)', 'Assign group (or Shift)'] },
  ] },
  { h: ['Emirler', 'Orders'], rows: [
    { k: ['A'], d: ['Saldırarak ilerle', 'Attack move'] }, { k: ['S'], d: ['Dur', 'Stop'] }, { k: ['H'], d: ['Mevzi koru', 'Hold position'] }, { k: ['R'], d: ['Geri çekil', 'Retreat'] }, { k: ['G'], d: ['El bombası', 'Grenade'] }, { k: ['C'], d: ['Sis bombası', 'Smoke grenade'] }, { k: ['F'], d: ['FPV yolla', 'Launch FPV'] },
    { k: ['T'], d: ['Siper kaz', 'Dig trench'] }, { k: ['Y'], d: ['Tünel kaz (Kül Ağı)', 'Dig tunnel (Ash Network)'] }, { k: ['B'], d: ['İnşa menüsü', 'Build menu'] }, { k: ['X'], d: ['Kurulacak yapıyı çevir', 'Turn the piece you are placing'] }, { k: ['E'], d: ['Binadan, tünelden çık', 'Leave building or tunnel'] },
  ] },
  { h: ['Kamera ve maç', 'Camera and match'], rows: [
    { k: ['Oklar'], d: ['Haritayı kaydır', 'Scroll the map'] }, { k: ['Orta tuş'], d: ['Basılı tut: haritayı sürükle', 'Hold to drag the map'] }, { k: ['Tekerlek'], d: ['Yakınlaş, uzaklaş', 'Zoom'] }, { k: ['Q', 'W'], d: ['Kamerayı döndür', 'Rotate camera'] }, { k: ['Home'], d: ['Karargâha bak', 'Look at your HQ'] },
    { k: ['U'], d: ['Yeraltı görünümü', 'Tunnel view'] }, { k: ['V'], d: ['Dron kamerası', 'Drone camera'] }, { k: ['N'], d: ['Takviye listesi', 'Reinforcement list'] }, { k: [',', '.'], d: ['Yavaşlat, hızlandır', 'Slower, faster'] }, { k: ['Boşluk'], d: ['Duraklat', 'Pause'] }, { k: ['Esc'], d: ['Aracı, seçimi bırak. Boştaysa duraklat', 'Drop tool or selection, else pause'] },
  ] },
];
export const KEYNAME: Record<string, Pair> = { 'Sol tık': ['Sol tık', 'Left click'], 'Çift tık': ['Çift tık', 'Double click'], 'Sağ tık': ['Sağ tık', 'Right click'], 'Sağ sürükle': ['Sağ sürükle', 'Right drag'], 'Orta tuş': ['Orta tuş', 'Middle button'], 'Tekerlek': ['Tekerlek', 'Wheel'], 'Oklar': ['Oklar', 'Arrows'], 'Boşluk': ['Boşluk', 'Space'] };
/** Kartlarda kullanılan kısa manga adları */
export const SHORT: Record<SquadId, Pair> = { rifle: ['Piyade', 'Rifles'], mg: ['Makineli', 'MG team'], at: ['Tanksavar', 'AT team'], sniper: ['Nişancı', 'Snipers'], engineer: ['İstihkâm', 'Engineers'], drone: ['Dron timi', 'Drone team'], mortar: ['Havan', 'Mortar'], tank: ['Tank', 'Tank'], ifv: ['Zırhlı araç', 'IFV'], spg: ['Obüs', 'Howitzer'], mlrs: ['Roketatar', 'Rockets'], truck: ['İkmal', 'Supply'], technical: ['Kamyonet', 'Technical'], rockettruck: ['Roketli', 'Rocket truck'], ugv: ['Kara dronu', 'UGV'] };
export const TIPS: Pair[] = [
  ['Makineli bastırırken başka bir mangayı yandan yolla.', 'While the machine gun pins them, send another squad around the side.'],
  ['Sis bombası açık alanı geçmenin en ucuz yoludur.', 'A smoke grenade is the cheapest way across open ground.'],
  ['Tankı tek başına bırakma. Dronlar yalnız aracı sever.', 'Do not leave a tank alone. Drones love a lone vehicle.'],
  ['İkmal kamyonunu siper hattının hemen arkasında tut.', 'Keep the supply truck just behind the trench line.'],
  ['Yaralı asker ölü sayılmaz. Yanına sıhhiyeci yetişirse savaşa döner.', 'A wounded soldier is not lost. If a medic reaches them, they return to the fight.'],
];
export type { ModeId };
