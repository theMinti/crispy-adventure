import type { PieceId } from '../core/types';
export const PROGRAM: { id: PieceId; title: string; composer: string; work: string; year: number; blurb: string; hard: number }[] = [
  { id: 'mozart', title: 'Küçük Bir Gece Müziği', composer: 'Wolfgang Amadeus Mozart', work: 'KV 525, 1. bölüm', year: 1787, hard: 1, blurb: 'Yalnız yaylılar, düzgün adımlar: kürsüye ilk çıkış için.' },
  { id: 'nese', title: 'Neşeye Övgü', composer: 'Ludwig van Beethoven', work: '9. Senfoni, 4. bölümden', year: 1824, hard: 2, blurb: 'Çelloların fısıltısından bütün orkestraya uzanan uzun bir gün doğumu.' },
  { id: 'yedi', title: 'Allegretto', composer: 'Ludwig van Beethoven', work: '7. Senfoni, 2. bölüm', year: 1812, hard: 2, blurb: 'Tek bir yürüyüş ritmi; bütün iş sol elinin sabrında.' },
  { id: 'carmen', title: 'Carmen Prelüdü', composer: 'Georges Bizet', work: 'Carmen, 1. perde', year: 1875, hard: 3, blurb: 'Ziller, güneş ve bir boğa güreşçisinin kibri.' },
  { id: 'dvorak', title: 'Yeni Dünyadan', composer: 'Antonín Dvořák', work: '9. Senfoni, 4. bölüm', year: 1893, hard: 4, blurb: 'Yarım tonluk bir adımla kalkan tren, bakırlarla ufku geçer.' },
  { id: 'grieg', title: 'Dağ Kralının Salonunda', composer: 'Edvard Grieg', work: 'Peer Gynt, 1. süit', year: 1875, hard: 4, blurb: 'Parmak ucunda başlar, mağara çökene kadar hızlanır.' },
  { id: 'bes', title: 'Beşinci Senfoni', composer: 'Ludwig van Beethoven', work: '5. Senfoni, 1. bölüm', year: 1808, hard: 5, blurb: 'Üç kısa, bir uzun. Puandorglar senin, fırtına da.' },
];
