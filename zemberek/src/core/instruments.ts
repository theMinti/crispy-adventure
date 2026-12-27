// Çalgı ↔ müzisyen arayüzü. SÖZLEŞME. Çalgı ajanı bunu üretir, müzisyen ajanı tüketir.
import type { SectionId } from './types';
import type { BufferGeometry } from 'three';
export type V3 = [number, number, number];
/**
 * Bütün noktalar MÜZİSYEN YERELİNDE (layout.ts BODY notu: +Z ileri/şefe, +X figürün solu, taban y=0): çalgı zaten tutulduğu yerde modellenir.
 * Eller bileğe kadar IK ile bu noktalara gider; omuzdan erişim ≤ 0.54 m olmalı.
 */
export interface InstrumentModel {
  /** çalgının gövdesi (üst bedenle birlikte sallanır) */
  body: BufferGeometry;
  /** yere basan parçalar: nota sehpası, timpani kazanı, ziller… (sallanmaz). Sandalye müzisyen modülünde. */
  floor?: BufferGeometry;
  /** sağ elde hareket eden parça (yay, tokmak); yerel: el orijinde, uzunluk +X boyunca */
  tool?: BufferGeometry;
  /** sol elde ikinci tokmak */
  toolL?: BufferGeometry;
  left: V3; right: V3;                 // dinlenme/tutuş noktaları
  /** çalma hareketi */
  motion:
    | { kind: 'bow'; contact: V3; dir: V3; travel: number }     // yay tele contact'ta değer, dir boyunca ±travel/2 gider; el = contact - dir*(…) hesaplanır
    | { kind: 'wind'; sway: number; keys: V3 }                   // parmak titreşimi keys çevresinde
    | { kind: 'slide'; axis: V3; travel: number }                // trombon: sağ el + slide geometrisi axis boyunca
    | { kind: 'strike'; points: V3[]; lift: number }             // vuruş noktaları (tokmak ucu), kalkış yüksekliği
    | { kind: 'pluck'; a: V3; b: V3 };                           // arp: eller a-b arasında gezer
  /** slide ile birlikte kayan parça */
  slide?: BufferGeometry;
  /** başın eğimi (keman çenesi vb.): [pitch, yaw, roll] radyan */
  head?: V3;
}
export type InstrumentFactory = (s: SectionId, variant: number) => InstrumentModel;
