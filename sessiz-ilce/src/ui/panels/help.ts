// Yardım: tuşlar (ortak tablo hud/text) ve kısa hayatta kalma notları.
import type { T2 } from '../../core/types';
import { keyTable } from '../hud/text'; import { touch } from '../../core/touch';
import { fill, h, head, type Ctx, type View } from './util';
const NOTES: [T2, T2][] = [
  [['Ses', 'Sound'], ['Koşmak, cam kırmak ve ateş etmek ölüleri çeker. Pencereden bakıp kapıyı yavaş aç; susturucusuz tek atış bütün sokağı uyandırır.', 'Running, breaking glass and shooting draw the dead. Look through the window, open doors slowly; one unsuppressed shot wakes the street.']],
  [['Yara', 'Wounds'], ['Önce temizle, sonra sar. Sargı kirlenince değiştir. Derin yaraya dikiş, kırığa atel gerekir.', 'Clean first, then bandage. Change the dressing when it gets dirty. Deep wounds need stitches, fractures need a splint.']],
  [['Nefes', 'Breath'], ['Her savuruş nefes harcar. Nefesin bitince vuruşun zayıflar; it, geri çekil, soluklan.', 'Every swing costs breath. Once spent, you hit weakly; shove, back off, recover.']],
  [['Tezgâh', 'The bench'], ['Silahı sökmek yarım dakika, yanlış silahla kalmak bir ömür. Aynı bağlantıyı kullanan parçalar farklı silahlara da takılır.', 'Stripping a gun takes half a minute; carrying the wrong one takes a lifetime. Parts that share a mount fit across guns.']],
  [['Yük', 'Load'], ['Sırt çantası hem yer açar hem ağırlığı hafifletir. Sınırı aşınca yavaşlarsın.', 'A backpack adds room and eases the weight. Past the limit you slow down.']],
  [['Ev', 'Shelter'], ['Perdeyi kapat, pencereye tahta çak, ışığı söndür. Elektrik ve su birkaç gün içinde kesilir; şişeleri şimdiden doldur.', 'Draw the curtains, board the windows, kill the lights. Power and water fail within days; fill your bottles now.']],
];
export class HelpView implements View {
  els: HTMLElement[]; private box = h('div.pn-help'); private hd = h('div');
  constructor(private ctx: Ctx) { this.els = [h('section.pn-panel.pn-l.pn-wide.paper', null, this.hd, this.box)]; }
  sig(): number { return this.ctx.lang + (touch.on ? 2 : 0); }
  render(): void {
    const L = this.ctx.L; fill(this.hd, head(L(['Yardım', 'Help']), L(['Paneller açıkken oyun durmaz', 'The game keeps running while panels are open'])));
    fill(this.box, h('div.pn-keyg', null, keyTable().map(g => h('div', null, h('h4', null, L(g.g)), h('dl', null, g.rows.map(([k, t]) => h('div', null, h('dt', null, (k as (string | T2)[]).map(x => h('kbd', null, typeof x === 'string' ? x : L(x)))), h('dd', null, L(t)))))))),
      h('h4', null, L(['Envanterde', 'In the inventory'])), h('p.pn-hp', null, L(touch.on ? ['Satırdaki oka dokun: eşya karşıya geçer. Eşyaya dokun: bilgisi ve seçenekleri açılır. Basılı tut: sürüklersin; panel dışına bırakılan yere düşer.', 'Tap the arrow on a row to move the item across. Tap an item for its details and options. Hold to drag; dropped outside the panels, it lands on the ground.'] : ['Çift tık karşıya aktarır, Shift+tık aynı türün hepsini, Ctrl+tık yarısını. Sağ tık seçenekleri açar. Panel dışına sürüklenen eşya yere düşer. Ok tuşları ve Enter ile de gezilir.', 'Double-click moves an item across, Shift+click moves all of that kind, Ctrl+click half. Right-click for options. Dragging outside the panels drops it. Arrow keys and Enter work too.'])),
      h('h4', null, L(['Hayatta kalma notları', 'Survival notes'])), h('dl.pn-notesl', null, NOTES.map(([a, b]) => h('div', null, h('dt', null, L(a)), h('dd', null, L(b))))));
  }
}
