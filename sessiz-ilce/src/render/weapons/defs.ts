// Parça tanım kaydı. Her tanım kendi bağlantı kökeninde modellenir (mm).
import type { GunState } from '../../core/types'; import type { WB, V3 } from './kit';
export interface Sock { pos: V3; dir?: V3; d?: number /*patlatılınca uzaklaşma, mm*/ }
export type Socks = Record<string, Sock>;
export interface PartGeo {
  b: (b: WB, v: number) => void; s?: (v: number) => Socks;
  /** Kuruluma göre değişen tek sayı (ör. kundak boyu namluya uyar). Parça tek başına çizilirken v0. */
  vary?: (g: GunState) => number; v0?: number;
  end?: number | ((v: number) => number) /*namlu ucunun x'i, parça kökeninden*/; hold?: V3 /*sol elin avucu*/;
}
export interface PlatGeo extends PartGeo { s: (v: number) => Socks; org: [number, number] /*sağ avuç, tasarım ekseninde*/; left: V3; kind: 'rifle' | 'pistol' | 'long' | 'one' | 'two' | 'tool'; end: number }
export const PG: Record<string, PartGeo> = {}, PLG: Record<string, PlatGeo> = {};
export const part = (id: string, b: PartGeo['b'], o: Omit<PartGeo, 'b'> = {}): void => { PG[id] = { b, ...o }; };
export const plat = (id: string, o: PlatGeo): void => { PLG[id] = o; };
export const has = (g: GunState, slot: string, ...ids: string[]): boolean => ids.includes(g.parts[slot]?.id ?? '');
