export type MarketId = 'BIST' | 'US';
export type Setup = 'breakout' | 'dip';

/** One completed daily bar. `d` is the exchange-local date, YYYY-MM-DD. */
export interface Bar { d: string; o: number; h: number; l: number; c: number; v: number }

export interface Order {
  id: string;
  sym: string;
  side: 'buy' | 'sell';
  qty: number;
  /** Protective stop distance below the fill price (buys only). */
  stopDist: number;
  setup: Setup;
  reason: string;
  day: string;
}

export interface Fill { qty: number; price: number; fee: number }

/** Turns an order into a fill. Returns null when nothing traded. */
export interface Executor {
  execute(order: Order, refPrice: number, prevClose: number | null): Promise<Fill | null>;
}

export interface Position {
  sym: string; qty: number; entry: number; stop: number; last: number;
  setup: Setup; opened: string; heldBars: number; fees: number;
}

export interface ClosedTrade {
  sym: string; setup: Setup; qty: number; entry: number; exit: number;
  opened: string; closed: string; pnl: number; pnlPct: number; reason: string;
}

export interface CurvePoint { d: string; equity: number; hold: number }

export interface BotEvent {
  id: number; market: MarketId; day: string;
  kind: 'buy' | 'sell' | 'refused' | 'risk' | 'info';
  sym?: string; qty?: number; price?: number; pnl?: number; text: string;
}
