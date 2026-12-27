// ZEMBEREK çalgıları. `buildInstrument(section, variant)` → müzisyen yerelinde, tutulduğu yerde modellenmiş çalgı (geometri aMat'lı, toyMaterial ile çizilir).
//
// MÜZİSYEN İÇİN KURALLAR
// - Varyant: yaylılarda variant%2===0 nota sehpalı, 1 sehpasız; perc 0 = büyük davul+zil+üçgen, 1 = trampet+glockenspiel+çan. Diğerlerinde varyant yok sayılır.
//   Sonuç önbelleklidir: aynı (bölüm, varyant) aynı nesneyi döndürür. Geometriyi yerinde DEĞİŞTİRME, instancing için doğrudan kullan.
// - tool / toolL: köken = el (bilek), uzunluk +X. Yönlendirme: quaternion.setFromUnitVectors((1,0,0), yön) — yayın kıl yönü bu EN KISA dönüşe göre pişirildi.
// - 'bow': right = contact - dir*d0. El(s) = right + dir * s * travel/2, s∈[-1,1]; yay hep `dir`'e bakar, kıllar contact'tan geçer.
// - 'strike': tokmak ucu tool yerelinde (toolLength,0,0). El = vuruş noktası - yön*toolLength.
// - 'slide': sağ el + slide geometrisi axis boyunca 0..travel.
// - head: [pitch (+ öne), yaw (+ figürün soluna), roll (- sol omuza yatar)].
// - kneeX: varsa dizlerin yarı açıklığı (çello, arp, tuba dizler arasında durur).
import type { InstrumentFactory, InstrumentModel } from '../../core/instruments';
import type { SectionId } from '../../core/types';
import { GeoBuilder } from '../shared/geo';
import { SCALE, holdOf, type Hold } from './holds';
import { buildBow, buildViol } from './strings';
import { M, musicStand, windKey } from './parts';
import { harp, mallet, percA, percB, timpani } from './perc';
import { bassoon, clarinet, flute, horn, oboe, trombone, trumpet, tuba } from './winds';

export interface InstrumentPlus extends InstrumentModel { kneeX?: number; toolLength?: number }
type Made = Omit<InstrumentPlus, 'left' | 'right' | 'motion'>;
const STR: Partial<Record<SectionId, 'vln' | 'vla' | 'vc' | 'cb'>> = { vln1: 'vln', vln2: 'vln', vla: 'vla', vc: 'vc', cb: 'cb' };
/** Üflemeli sehpası: basamaktan taşmasın diye z ≤ 0.5; çalgının önünü açık bırakan yana kaçık. [x, z, yaw, h] */
const STAND: Partial<Record<SectionId, [number, number, number, number]>> = { fl: [0.3, 0.48, -0.4, 0.78], ob: [-0.36, 0.48, 0.45, 0.78], cl: [-0.36, 0.48, 0.45, 0.78], bn: [0.36, 0.48, -0.45, 0.78], hn: [0.4, 0.48, -0.45, 0.8], tp: [-0.36, 0.48, 0.45, 0.8], tb: [-0.38, 0.48, 0.45, 0.8], tu: [-0.4, 0.46, 0.5, 0.8], harp: [-0.42, 0.42, 0.6, 0.85] };
function make(s: SectionId, v: number, h: Hold): Made {
  const k = STR[s], st = new GeoBuilder();
  if (k) { const b = buildBow(h, k); if (v === 0) { if (k === 'cb') musicStand(st, -0.42, 0.5, 0.45, 1.02); else if (k === 'vc') musicStand(st, 0.5, 0.62, -0.5, 0.78); else musicStand(st, 0.34, 0.76, -0.3, 0.8); } return { body: buildViol(k, SCALE[k], h).build(), tool: b.geo, toolLength: b.length, floor: v === 0 ? st.build() : undefined }; }
  if (s === 'timp' || s === 'perc') {
    const L = 0.34, t = s === 'timp' ? mallet(L, 'felt') : v === 0 ? mallet(L, 'big') : mallet(L, 'wood', M.walnut), l = s === 'perc' && v === 0 ? mallet(L, 'wood') : t;
    // gövde yok: her şey yere basar. body boş kalmasın diye tek küçük parça: belde sallanan yedek tokmak anahtarı
    const b = new GeoBuilder(); windKey(b, [-0.13, 0.95, 0.07], [-0.5, -0.4, 0.75], 0.05);
    return { body: b.build(), floor: (s === 'timp' ? timpani() : v === 0 ? percA() : percB()).build(), tool: t.build(), toolL: l === t ? t.build() : l.build(), toolLength: L };
  }
  const S = STAND[s]; if (S) musicStand(st, ...S); const floor = st.build();
  if (s === 'tb') { const t = trombone(h); return { body: t.body.build(), slide: t.slide.build(), floor }; }
  const F: Partial<Record<SectionId, (h: Hold) => GeoBuilder>> = { fl: flute, ob: oboe, cl: clarinet, bn: bassoon, hn: horn, tp: trumpet, tu: tuba, harp }; return { body: (F[s] ?? flute)(h).build(), floor };
}
const cache = new Map<string, InstrumentPlus>();
export const buildInstrument: InstrumentFactory = (s, variant) => {
  const v = ((variant % 2) + 2) % 2, key = s + v; let r = cache.get(key);
  if (!r) { const h = holdOf(s, v); r = { ...make(s, v, h), left: h.left, right: h.right, motion: h.motion, head: h.head, kneeX: h.kneeX }; cache.set(key, r); }
  return r;
};
