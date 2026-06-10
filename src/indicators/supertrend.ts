export interface Trade { pnl: number; }

export class Supertrend {
  prevUp: number | null = null;
  prevDn: number | null = null;
  trend: number = 1;         // 1 = up, -1 = down
  entryPrice: number | null = null;
  position: number = 0;      // 1 long, -1 short, 0 flat
  trades: Trade[] = [];
  private maxTrades: number;

  constructor(maxTrades: number = 300) {
    this.maxTrades = maxTrades;
  }

  update(avgHL: number, atr: number, mult: number, close: number): void {
    const basicUpper = avgHL + mult * atr;
    const basicLower = avgHL - mult * atr;

    const prevUpper = this.prevDn ?? basicUpper;
    const prevLower = this.prevUp ?? basicLower;

    const upper = close < prevUpper ? Math.min(basicUpper, prevUpper) : basicUpper;
    const lower = close > prevLower ? Math.max(basicLower, prevLower) : basicLower;

    let newTrend = this.trend;
    if (this.trend === -1 && close > prevUpper) newTrend = 1;
    else if (this.trend === 1 && close < prevLower) newTrend = -1;

    // On flip, close previous trade
    if (newTrend !== this.trend && this.position !== 0 && this.entryPrice !== null) {
      const pnl = ((close - this.entryPrice) / this.entryPrice) * this.position * 100;
      this.trades.push({ pnl });
      if (this.trades.length > this.maxTrades) {
        this.trades = this.trades.slice(-this.maxTrades);
      }
    }

    // Update position on trend change
    if (newTrend !== this.trend) {
      this.position = newTrend;
      this.entryPrice = close;
    }

    this.prevUp = lower;
    this.prevDn = upper;
    this.trend = newTrend;
  }
}