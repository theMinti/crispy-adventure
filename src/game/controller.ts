import type { Command, FortType, MatchConfig, ModeId, PowerId, SimView, SquadId, SimEvent } from '../core/types';
import type { Quality } from '../render/shared/env';

/** Oyuncunun o an yaptığı yerleştirme/hedefleme işi. Overlay çizer, UI durumunu gösterir. */
export type Tool =
  | { kind: 'none' }
  | { kind: 'fort'; type: FortType; x: number; z: number; yaw: number; valid: boolean }
  | { kind: 'trench' | 'digtunnel'; path: { x: number; z: number }[]; cost: number; valid: boolean }
  | { kind: 'power'; power: PowerId; x: number; z: number; yaw: number; aiming: boolean }
  | { kind: 'attackMove' | 'grenade' | 'smokegren' | 'fpv' | 'rally' };

export interface OrderPing { x: number; z: number; kind: 'move' | 'attack' | 'garrison' | 'build' | 'tunnel' | 'rally' | 'fpv'; at: number }

export interface Settings { quality: Quality; master: number; sfx: number; music: number; voice: number; lang: 'tr' | 'en'; edgeScroll: boolean; shake: number; friendlyBars: 'always' | 'selected' | 'damaged'; grain: boolean }

/** UI'nin oyunla konuştuğu tek arayüz. src/game/game.ts uygular. */
export interface GameApi {
  readonly state: 'menu' | 'loading' | 'playing' | 'paused' | 'over';
  readonly sim: SimView | null;
  readonly me: number;                      // yerel oyuncu indeksi
  readonly selection: ReadonlySet<number>;  // seçili unit id'leri
  readonly selectedStructure: number;       // -1
  readonly hover: { unit: number; structure: number; x: number; z: number } | null;
  readonly tool: Tool;
  readonly speed: number;                   // 0.5, 1, 2
  readonly underground: boolean;
  readonly droneView: number;               // FPV kamerasıyla izlenen dron id, -1
  readonly pings: readonly OrderPing[];
  readonly settings: Settings;
  readonly camera: { x: number; z: number; yaw: number; dist: number; corners: { x: number; z: number }[] }; // corners: ekran köşelerinin zemindeki izdüşümü (minimap)
  startMatch(cfg: MatchConfig): void;
  restart(): void; quitToMenu(): void;
  setPaused(p: boolean): void; setSpeed(s: number): void;
  issue(cmd: Command): void;
  select(ids: number[], add?: boolean): void; selectSquad(squad: number, add?: boolean): void; selectStructure(id: number): void;
  setTool(t: Tool): void; cancelTool(): void;
  startFort(type: FortType): void; startPower(p: PowerId): void; startTrench(tunnel?: boolean): void;
  setUnderground(on: boolean): void; toggleDroneView(): void;
  lookAt(x: number, z: number): void;
  minimapOrder(x: number, z: number): void; // minimapte sağ tık
  updateSettings(s: Partial<Settings>): void;
  onEvent(fn: (e: SimEvent) => void): () => void;
  uiSound(name: 'click' | 'hover' | 'open' | 'close' | 'error' | 'buy' | 'place' | 'select' | 'order'): void;
}
export type { SquadId, ModeId };
