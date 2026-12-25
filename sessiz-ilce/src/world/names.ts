// Özgün Türkçe adlar. Gerçek marka/kurum adı kullanılmaz.
import type { BldType, T2 } from '../core/types';
import type { Rng } from '../core/rng';
const own = ['Çınar', 'Karaçam', 'Yayla', 'Pınar', 'Sarıkız', 'Dere', 'Bozkır', 'Ihlamur', 'Kestane', 'Uğurlu', 'Bereket', 'Emek', 'Gülizar', 'Yıldız', 'Kuzey', 'Ardıç', 'Çamlık', 'Harman', 'Kardeşler', 'Nazlı', 'Şafak', 'Yeşilova', 'Kekik', 'Topal Rıza', 'Hacer Abla', 'Nuri Usta', 'Sefer Dayı', 'Feride', 'Muhtar', 'Güneş', 'Söğüt', 'Alaca', 'Köprübaşı', 'Meydan', 'Seyran'];
const kinds: Partial<Record<BldType, [string, string][]>> = {
  bakkal: [['Bakkal', 'Grocery'], ['Gıda', 'Foods'], ['Bakkaliyesi', 'Corner Shop']], market: [['Market', 'Market'], ['Toptan Gıda', 'Wholesale Foods']], pharmacy: [['Eczanesi', 'Pharmacy']], gunshop: [['Av Bayii', 'Hunting & Arms']], hardware: [['Hırdavat', 'Hardware'], ['Nalburiye', 'Ironmongery']],
  garage: [['Oto Tamir', 'Auto Repair'], ['Kaporta', 'Bodywork'], ['Rot Balans', 'Wheel Alignment'], ['Lastik', 'Tyres'], ['Torna Kaynak', 'Lathe & Welding']], gas: [['Petrol', 'Fuel']], cafe: [['Kahvehanesi', 'Coffeehouse'], ['Kıraathanesi', 'Reading & Coffee House'], ['Çay Ocağı', 'Tea House']], bakery: [['Fırını', 'Bakery'], ['Taş Fırın', 'Stone Oven Bakery']], restaurant: [['Lokantası', 'Diner'], ['Kebap Salonu', 'Kebab House'], ['Çorbacısı', 'Soup Kitchen']],
  warehouse: [['Deposu', 'Warehouse'], ['Kereste', 'Timber'], ['Yem Tohum', 'Feed & Seed'], ['Soğuk Hava Deposu', 'Cold Store']], clothing: [['Giyim', 'Clothing'], ['Tuhafiye', 'Drapery'], ['Terzihanesi', 'Tailor']], apartment: [['Apartmanı', 'Apartments']],
};
const fixed: Partial<Record<BldType, { n: T2; s: string }>> = { townhall: { n: ['Karaçam Belediyesi', 'Karaçam Town Hall'], s: 'KARAÇAM BELEDİYESİ' }, clinic: { n: ['Karaçam Sağlık Ocağı', 'Karaçam Health Clinic'], s: 'SAĞLIK OCAĞI' }, school: { n: ['Karaçam Ortaokulu', 'Karaçam Middle School'], s: 'KARAÇAM ORTAOKULU' }, gendarmerie: { n: ['Jandarma Karakolu', 'Gendarmerie Station'], s: 'JANDARMA' }, firestation: { n: ['İtfaiye', 'Fire Station'], s: 'İTFAİYE' } };
export const upperTR = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
export class Names {
  private used = new Set<string>(); constructor(private r: Rng) { }
  of(t: BldType): { name: T2; sign: string } | null {
    const f = fixed[t]; if (f) return { name: f.n, sign: f.s }; const k = kinds[t]; if (!k) return null;
    for (let i = 0; ; i++) { const a = this.r.pick(own), b = this.r.pick(k), n = `${a} ${b[0]}`; if (i < 40 && (this.used.has(n) || this.used.has(a + t))) continue; this.used.add(n); this.used.add(a + t); return { name: [n, `${a} ${b[1]}`], sign: upperTR(n) }; }
  }
}
