// Müşteri yorumu: siparişin gerçek sonucundan cümle kurar; cevabın doğru olup olmadığına da burası karar verir.
import type { L } from '../core/i18n'; import type { Aspect, Order, ReplyKind, Review } from '../core/types'; import { mulberry, pick } from '../core/rng';
const U = (tr: string, en: string): L => ({ tr, en });
const TASTE: [number, L[]][] = [
  [0.86, [U('Mahallenin en iyisi. Yarın yine buradayım.', 'Best in the neighbourhood. See you tomorrow.'), U('Gözüm kapalı söylerim, bu taze.', 'Eyes shut, I can tell this is fresh.'), U('Tarifini sorsam ayıp olur mu?', 'Would it be rude to ask for the recipe?'), U('Son lokmayı saklayıp yolda yedim.', 'I saved the last bite for the walk home.'), U('Dokusu tam olması gerektiği gibi. Ustanın eline sağlık.', 'The texture is exactly right. My compliments to the baker.')]],
  [0.68, [U('Çok güzeldi, elinize sağlık.', 'Lovely, thank you.'), U('Tam kıvamında, çayla çok iyi gitti.', 'Just right, and so good with tea.'), U('Evdekiler paylaşmadı bile.', 'They would not even share it at home.'), U('Kokusu yetti, tadı da çıktı.', 'The smell promised it and the taste kept the promise.')]],
  [0.5, [U('Fena değildi.', 'Not bad.'), U('İdare eder. Biraz daha özenle olur.', 'It will do. A little more care next time.'), U('Beklediğim kadar değildi.', 'Not quite what I hoped for.')]],
  [0, [U('Bugün pek olmamış. Kuru ve ağırdı.', 'Not a good day. Dry and heavy.'), U('Dünden kalmış gibiydi.', 'It tasted like yesterday’s.'), U('Yarısını bıraktım.', 'I left half of it.')]] ];
const BAD: Record<Exclude<Aspect, 'taste'>, L[]> = {
  wait: [U('Lezzetliydi ama çok bekledim.', 'Tasty, but I waited far too long.'), U('Sıra hiç ilerlemedi, otobüsü kaçırdım.', 'The queue never moved and I missed my bus.')],
  pack: [U('Eve varana kadar ezilmişti. Paket olmamış.', 'It was squashed by the time I got home. Wrong box.'), U('Kutusu ürüne göre değildi, süsü kapağa yapıştı.', 'The box did not suit it, the topping stuck to the lid.')],
  price: [U('Güzel ama bu fiyata sık gelemem.', 'Nice, but I cannot come often at this price.'), U('İki dükkân ötede daha ucuzu var.', 'Two doors down it costs less.')] };
const GOOD: Record<Exclude<Aspect, 'taste'>, L[]> = {
  wait: [U('Hiç bekletmediler.', 'No waiting at all.'), U('Güler yüzle, hemen hazırladılar.', 'Served at once, with a smile.')], pack: [U('Paketi açmaya kıyamadım.', 'I could hardly bear to unwrap it.'), U('Kutusu da içi kadar özenli.', 'The box was as careful as what was inside.')], price: [U('Fiyatı da çok makul.', 'And the price is very fair.'), U('Bu lezzete bu para az bile.', 'A bargain for something this good.')] };
const BACK: Record<ReplyKind, [good: L[], bad: L[]]> = {
  thanks: [[U('Ne kadar naziksiniz, görüşürüz!', 'How kind. See you soon!'), U('Cevap yazmanız çok hoş.', 'So nice of you to write back.')], [U('Şikâyet ettim, teşekkür geldi. Okumamışlar.', 'I complained and got a thank-you. They did not read it.')]],
  sorry: [[U('Üstlenmeniz güzel. Bir şans daha veriyorum.', 'Good of you to own it. I will give you another chance.'), U('Herkes hata yapar, önemli olan duymak.', 'Everyone slips. Listening is what counts.')], [U('Özür için teşekkürler ama fiyat hâlâ aynı.', 'Thanks for the apology, but the price has not changed.')]],
  explain: [[U('Bu malzemeleri kullandığınızı bilmiyordum, hak verdim.', 'I did not know you used those ingredients. Fair enough.'), U('Emeği anlatınca fiyat da anlaşıldı.', 'Once you explained the work, the price made sense.')], [U('Bahane yerine çözüm beklerdim.', 'I hoped for a fix, not an excuse.')]],
  gift: [[U('İkram çok ince bir davranıştı. Puanımı değiştirdim.', 'The treat was a lovely gesture. I changed my rating.'), U('Yarın uğrayıp alacağım, çok teşekkürler!', 'I will drop by tomorrow for it. Thank you!')], [U('Teşekkürler!', 'Thank you!')]] };
export const asComment = (t: L[]): L => ({ tr: t.map(x => x.tr).join(' '), en: t.map(x => x.en).join(' ') });
export function writeReview(o: Order, asp: Record<Aspect, number>, stars: number): Pick<Review, 'text' | 'gripe'> {
  const r = mulberry(o.id * 7919 + o.customer.seed), t = pick(r, TASTE.find(x => asp.taste >= x[0])![1]), rest: [Exclude<Aspect, 'taste'>, number][] = [['wait', asp.wait], ['pack', asp.pack], ['price', asp.price]]; let gripe: Aspect | undefined = asp.taste < 0.5 ? 'taste' : undefined;
  const LIM = { wait: 0.3, pack: 0.5, price: 0.5 }, worst = rest.filter(([k, v]) => v < LIM[k]).sort((a, b) => a[1] - b[1])[0]; if (worst) { gripe ??= worst[0]; return { text: gripe === 'taste' ? [t, pick(r, BAD[worst[0]])] : [pick(r, BAD[worst[0]])], gripe }; }
  if (stars < 3.5) gripe ??= 'taste'; const best = rest.filter(([k, v]) => v > (k === 'pack' && o.service === 'dinein' ? 2 : 0.88)); return { text: best.length && r() < 0.6 && stars >= 4 ? [t, pick(r, GOOD[pick(r, best)[0]])] : [t], gripe };
}
/** Kaçan müşterinin yorumu */
export const angry = (seed: number): L[] => [pick(mulberry(seed), [U('Yirmi dakika bekledim, kimse bakmadı.', 'I waited twenty minutes and nobody looked up.'), U('Eli boş çıktım. Bir dahaki sefere belki.', 'I left empty-handed. Maybe next time.')])];
/** Cevap yerini buldu mu? */
export const fits = (v: Review, k: ReplyKind) => (k === 'gift' ? true : !v.gripe ? k === 'thanks' : v.gripe === 'price' ? k === 'explain' : k === 'sorry');
export const answer = (v: Review, k: ReplyKind): { after: L; d: number } => { const ok = fits(v, k), r = mulberry(v.id * 31 + 7); return { after: pick(r, BACK[k][ok && !(k === 'gift' && !v.gripe) ? 0 : 1]), d: !v.gripe ? 0 : k === 'gift' ? 1 : ok ? 0.5 : -0.5 }; };
