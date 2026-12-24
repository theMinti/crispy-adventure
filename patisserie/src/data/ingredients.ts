import type { L } from '../core/i18n';
/** 100 g başına bileşim (g). leaven: kabartıcı gücü; gluten: 0..1 gluten oluşturma yetisi. */
export interface Comp { water: number; fat: number; sugar: number; starch: number; protein: number; egg?: number; gluten?: number; leaven?: number; yeast?: number; acid?: number; cocoa?: number; salt?: number; fiber?: number }
export type Container = 'sack' | 'jar' | 'carton' | 'bottle' | 'block' | 'tub' | 'tin' | 'egg-tray' | 'fruit-bowl' | 'shaker' | 'packet' | 'jug';
export type Pour = 'powder' | 'liquid' | 'thick' | 'block' | 'pieces' | 'egg';
export type Allergen = 'gluten' | 'egg' | 'milk' | 'nut' | 'sesame';
export interface Ingredient { id: string; name: L; cat: 'dry' | 'sugar' | 'dairy' | 'egg' | 'fat' | 'leaven' | 'flavor' | 'choc' | 'nut' | 'fruit' | 'other'; comp: Comp; color: string; container: Container; pour: Pour; /** tane ağırlığı (g): yumurta, muz */ piece?: number; /** ₺/kg, oyuncu değiştirebilir */ price: number; /** satın alma paketi (g) */ pack: number; /** raf ömrü, gün */ shelf: number; kcal: number; allergens?: Allergen[] }
const c = (water: number, fat: number, sugar: number, starch: number, protein: number, x: Partial<Comp> = {}): Comp => ({ water, fat, sugar, starch, protein, ...x });
const I = (id: string, tr: string, en: string, cat: Ingredient['cat'], comp: Comp, color: string, container: Container, pour: Pour, price: number, pack: number, shelf: number, kcal: number, x: Partial<Ingredient> = {}): Ingredient => ({ id, name: { tr, en }, cat, comp, color, container, pour, price, pack, shelf, kcal, ...x });
// Fiyatlar Aralık 2026 Türkiye perakendesine yakın tahminlerdir; "Fiyat defteri"nden değiştirilebilir.
export const INGREDIENTS: Ingredient[] = [
  I('flour', 'Un (çok amaçlı)', 'All-purpose flour', 'dry', c(13, 1, 1, 73, 10.5, { gluten: 0.7, fiber: 2 }), '#f4ecdc', 'sack', 'powder', 32, 5000, 180, 364, { allergens: ['gluten'] }),
  I('flour-bread', 'Ekmeklik un', 'Bread flour', 'dry', c(13, 1.5, 1, 70, 13, { gluten: 1, fiber: 2 }), '#f0e6d2', 'sack', 'powder', 38, 5000, 180, 361, { allergens: ['gluten'] }),
  I('flour-cake', 'Pasta unu', 'Cake flour', 'dry', c(13, 1, 1, 77, 7.5, { gluten: 0.4, fiber: 1 }), '#faf5ea', 'sack', 'powder', 46, 2000, 180, 362, { allergens: ['gluten'] }),
  I('almond-flour', 'Badem unu', 'Almond flour', 'nut', c(5, 50, 5, 5, 21, { fiber: 11 }), '#ecd9b4', 'jar', 'powder', 650, 1000, 90, 590, { allergens: ['nut'] }),
  I('semolina', 'İrmik', 'Semolina', 'dry', c(12, 1, 1, 70, 12.5, { gluten: 0.3, fiber: 3 }), '#f0d995', 'jar', 'powder', 42, 1000, 240, 360, { allergens: ['gluten'] }),
  I('cornstarch', 'Mısır nişastası', 'Cornstarch', 'dry', c(10, 0, 0, 89, 0.3), '#fdfcf7', 'packet', 'powder', 95, 1000, 365, 381),
  I('cocoa', 'Kakao', 'Cocoa powder', 'choc', c(4, 21, 2, 18, 20, { cocoa: 75, fiber: 33 }), '#5a2f1c', 'tin', 'powder', 620, 1000, 365, 350),
  I('sugar', 'Toz şeker', 'Granulated sugar', 'sugar', c(0, 0, 100, 0, 0), '#fcfbf8', 'jar', 'powder', 48, 5000, 999, 387),
  I('sugar-powder', 'Pudra şekeri', 'Icing sugar', 'sugar', c(0, 0, 97, 3, 0), '#ffffff', 'packet', 'powder', 78, 1000, 365, 389),
  I('sugar-brown', 'Esmer şeker', 'Brown sugar', 'sugar', c(2, 0, 97, 0, 0), '#a8713a', 'jar', 'powder', 140, 1000, 365, 380),
  I('honey', 'Bal', 'Honey', 'sugar', c(17, 0, 82, 0, 0.3), '#e29a1f', 'jar', 'thick', 480, 850, 730, 304),
  I('egg', 'Yumurta', 'Whole egg', 'egg', c(76, 10, 0.7, 0, 12.6, { egg: 1 }), '#f7b733', 'egg-tray', 'egg', 125, 1500, 21, 143, { piece: 50, allergens: ['egg'] }),
  I('egg-white', 'Yumurta akı', 'Egg white', 'egg', c(88, 0, 0.7, 0, 11, { egg: 1 }), '#f6f0d4', 'egg-tray', 'egg', 140, 1000, 7, 52, { piece: 32, allergens: ['egg'] }),
  I('egg-yolk', 'Yumurta sarısı', 'Egg yolk', 'egg', c(52, 27, 0.6, 0, 16, { egg: 0.9 }), '#f5a21b', 'egg-tray', 'egg', 200, 500, 4, 322, { piece: 18, allergens: ['egg'] }),
  I('butter', 'Tereyağı', 'Butter', 'fat', c(16, 82, 0.1, 0, 0.9), '#f7dd7a', 'block', 'block', 600, 1000, 60, 717, { allergens: ['milk'] }),
  I('oil', 'Ayçiçek yağı', 'Sunflower oil', 'fat', c(0, 100, 0, 0, 0), '#f3d451', 'bottle', 'liquid', 110, 1000, 365, 884),
  I('milk', 'Süt', 'Whole milk', 'dairy', c(88, 3.4, 4.8, 0, 3.3), '#fdfcf5', 'carton', 'liquid', 55, 1000, 6, 62, { allergens: ['milk'] }),
  I('cream', 'Krema (%35)', 'Heavy cream (35%)', 'dairy', c(59, 35, 3, 0, 2.2), '#fffaee', 'carton', 'liquid', 260, 1000, 10, 337, { allergens: ['milk'] }),
  I('cream-cheese', 'Krem peynir', 'Cream cheese', 'dairy', c(54, 33, 4, 0, 6), '#fbf7ea', 'tub', 'thick', 380, 1500, 30, 342, { allergens: ['milk'] }),
  I('mascarpone', 'Mascarpone', 'Mascarpone', 'dairy', c(47, 44, 4, 0, 4), '#fcf4de', 'tub', 'thick', 520, 500, 25, 429, { allergens: ['milk'] }),
  I('yogurt', 'Yoğurt', 'Yogurt', 'dairy', c(86, 3.5, 4.5, 0, 4, { acid: 1 }), '#fefdf8', 'tub', 'thick', 80, 1000, 14, 63, { allergens: ['milk'] }),
  I('feta', 'Beyaz peynir', 'White cheese', 'dairy', c(56, 23, 1, 0, 16, { salt: 2.5 }), '#fbf9f0', 'tub', 'pieces', 350, 1000, 45, 275, { allergens: ['milk'] }),
  I('yeast', 'Kuru maya', 'Dry yeast', 'leaven', c(6, 5, 0, 10, 40, { yeast: 100 }), '#b99a6b', 'packet', 'powder', 450, 100, 365, 325),
  I('baking-powder', 'Kabartma tozu', 'Baking powder', 'leaven', c(5, 0, 0, 28, 0, { leaven: 60 }), '#ffffff', 'packet', 'powder', 300, 100, 365, 53),
  I('baking-soda', 'Karbonat', 'Baking soda', 'leaven', c(0, 0, 0, 0, 0, { leaven: 200 }), '#ffffff', 'packet', 'powder', 150, 200, 730, 0),
  I('salt', 'Tuz', 'Salt', 'flavor', c(0, 0, 0, 0, 0, { salt: 100 }), '#fdfdfd', 'shaker', 'powder', 20, 750, 999, 0),
  I('vanilla', 'Vanilya özütü', 'Vanilla extract', 'flavor', c(53, 0, 13, 0, 0), '#4a2411', 'bottle', 'liquid', 2500, 100, 999, 288),
  I('cinnamon', 'Tarçın', 'Cinnamon', 'flavor', c(10, 1, 2, 27, 4, { fiber: 53 }), '#a3592a', 'shaker', 'powder', 700, 100, 365, 247),
  I('coffee', 'Demlenmiş kahve', 'Brewed coffee', 'flavor', c(99, 0, 0, 0, 0.3), '#2c1509', 'jug', 'liquid', 120, 500, 1, 2),
  I('lemon-juice', 'Limon suyu', 'Lemon juice', 'fruit', c(92, 0.2, 2.5, 0, 0.4, { acid: 6 }), '#f4ea9a', 'jug', 'liquid', 120, 500, 5, 22),
  I('lemon-zest', 'Limon kabuğu rendesi', 'Lemon zest', 'fruit', c(82, 0.3, 4, 0, 1.5, { fiber: 11 }), '#f5d02a', 'tub', 'pieces', 320, 50, 5, 47),
  I('choc-dark', 'Bitter çikolata (%60)', 'Dark chocolate (60%)', 'choc', c(1, 38, 38, 5, 6, { cocoa: 60, fiber: 8 }), '#3a1b10', 'block', 'pieces', 750, 1000, 365, 570),
  I('choc-milk', 'Sütlü çikolata', 'Milk chocolate', 'choc', c(1, 31, 52, 3, 7, { cocoa: 33 }), '#7a4526', 'block', 'pieces', 720, 1000, 300, 540, { allergens: ['milk'] }),
  I('choc-white', 'Beyaz çikolata', 'White chocolate', 'choc', c(1, 34, 58, 0, 6), '#f6e6bd', 'block', 'pieces', 750, 1000, 300, 545, { allergens: ['milk'] }),
  I('choc-chips', 'Damla çikolata', 'Chocolate chips', 'choc', c(1, 28, 56, 5, 5, { cocoa: 45 }), '#3f1e12', 'jar', 'pieces', 680, 1000, 365, 500),
  I('walnut', 'Ceviz', 'Walnuts', 'nut', c(4, 65, 3, 0, 15, { fiber: 7 }), '#b98a58', 'jar', 'pieces', 650, 1000, 120, 654, { allergens: ['nut'] }),
  I('hazelnut', 'Fındık', 'Hazelnuts', 'nut', c(5, 61, 4, 0, 15, { fiber: 10 }), '#c48b52', 'jar', 'pieces', 750, 1000, 120, 628, { allergens: ['nut'] }),
  I('pistachio', 'Antep fıstığı', 'Pistachios', 'nut', c(4, 45, 8, 2, 20, { fiber: 10 }), '#8fae45', 'jar', 'pieces', 2200, 500, 120, 560, { allergens: ['nut'] }),
  I('almond', 'File badem', 'Sliced almonds', 'nut', c(4, 50, 4, 1, 21, { fiber: 12 }), '#ecd2a4', 'jar', 'pieces', 750, 500, 120, 579, { allergens: ['nut'] }),
  I('coconut', 'Hindistan cevizi', 'Desiccated coconut', 'nut', c(3, 65, 7, 0, 7, { fiber: 16 }), '#fdfaf0', 'jar', 'powder', 350, 500, 240, 660),
  I('sesame', 'Susam', 'Sesame seeds', 'nut', c(5, 50, 0, 0, 18, { fiber: 12 }), '#ead6a4', 'shaker', 'powder', 250, 250, 240, 573, { allergens: ['sesame'] }),
  I('strawberry', 'Çilek', 'Strawberries', 'fruit', c(91, 0.3, 5, 0, 0.7, { fiber: 2 }), '#d3202f', 'fruit-bowl', 'pieces', 200, 1000, 3, 32, { piece: 18 }),
  I('raspberry', 'Ahududu', 'Raspberries', 'fruit', c(86, 0.6, 4.5, 0, 1.2, { fiber: 6.5, acid: 1 }), '#c5204c', 'fruit-bowl', 'pieces', 700, 250, 2, 52, { piece: 4 }),
  I('blueberry', 'Yaban mersini', 'Blueberries', 'fruit', c(84, 0.3, 10, 0, 0.7, { fiber: 2.4 }), '#3c4a86', 'fruit-bowl', 'pieces', 600, 250, 6, 57, { piece: 2 }),
  I('banana', 'Muz (olgun)', 'Ripe bananas', 'fruit', c(75, 0.3, 16, 4, 1.1, { fiber: 2.6 }), '#f2cf4a', 'fruit-bowl', 'pieces', 110, 1000, 4, 89, { piece: 110 }),
  I('jam', 'Çilek reçeli', 'Strawberry jam', 'fruit', c(30, 0, 65, 0, 0.4), '#b11d2b', 'jar', 'thick', 220, 800, 365, 260),
  I('ladyfinger', 'Kedi dili', 'Ladyfingers', 'other', c(8, 4, 38, 40, 9), '#e6b873', 'packet', 'pieces', 280, 400, 180, 390, { piece: 8, allergens: ['gluten', 'egg'] }),
  I('water', 'Su', 'Water', 'other', c(100, 0, 0, 0, 0), '#d9ecf2', 'jug', 'liquid', 0.1, 10000, 999, 0),
  I('food-color', 'Gıda boyası', 'Food colouring', 'other', c(95, 0, 0, 0, 0), '#e4447c', 'bottle', 'liquid', 1800, 50, 999, 0),
];
export const ING: Record<string, Ingredient> = Object.fromEntries(INGREDIENTS.map(i => [i.id, i]));
