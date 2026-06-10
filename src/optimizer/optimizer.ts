import { config } from '../config';
import { Supertrend } from '../indicators/supertrend';

export type MetricName = 'win_rate' | 'net_profit' | 'profit_factor' | 'average_trade';

export class Optimizer {
  private gridSize: number;
  private lengths: number[];
  private mults: number[];
  private states: Supertrend[];
  private metric: MetricName;
  private tradeWindow: number;

  constructor() {
    this.gridSize = config.gridSize;
    this.lengths = Array.from({ length: this.gridSize }, (_, i) => config.lengthStart + i * config.lengthStep);
    this.mults   = Array.from({ length: this.gridSize }, (_, j) => +(config.multStart + j * config.multStep).toFixed(2));
    this.states  = Array.from({ length: this.gridSize * this.gridSize }, () => new Supertrend(config.tradeWindow * 2));
    this.metric = config.metric;
    this.tradeWindow = config.tradeWindow;
  }

  update(high: number, low: number, close: number, atrs: number[]): void {
    const avgHL = (high + low) / 2;
    for (let i = 0; i < this.gridSize; i++) {
      const atr = atrs[i];
      for (let j = 0; j < this.gridSize; j++) {
        const idx = i * this.gridSize + j;
        const mult = this.mults[j];
        this.states[idx].update(avgHL, atr, mult, close);
      }
    }
  }

  performanceMatrix(): number[][] {
    const matrix: number[][] = [];
    for (let i = 0; i < this.gridSize; i++) {
      matrix[i] = [];
      for (let j = 0; j < this.gridSize; j++) {
        const idx = i * this.gridSize + j;
        matrix[i][j] = this.computeMetric(this.states[idx]);
      }
    }
    return matrix;
  }

  stableRegion(): { i: number; j: number } {
    const matrix = this.performanceMatrix();
    let bestScore = -Infinity;
    let bestI = 1, bestJ = 1;

    for (let i = 1; i < this.gridSize - 1; i++) {
      for (let j = 1; j < this.gridSize - 1; j++) {
        const window: number[] = [];
        for (let di = -1; di <= 1; di++) {
          for (let dj = -1; dj <= 1; dj++) {
            window.push(matrix[i + di][j + dj]);
          }
        }
        const avg = window.reduce((s, v) => s + v, 0) / 9;
        const variance = window.reduce((s, v) => s + (v - avg) ** 2, 0) / 9;
        const std = Math.sqrt(variance);
        const score = avg - 1.5 * std;
        if (score > bestScore) {
          bestScore = score;
          bestI = i;
          bestJ = j;
        }
      }
    }
    return { i: bestI, j: bestJ };
  }

  currentStableTrend(): number {
    const { i, j } = this.stableRegion();
    const idx = i * this.gridSize + j;
    return this.states[idx].trend;
  }

  currentStableBands(): { up: number | null; dn: number | null } {
    const { i, j } = this.stableRegion();
    const idx = i * this.gridSize + j;
    return { up: this.states[idx].prevUp, dn: this.states[idx].prevDn };
  }

  private computeMetric(state: Supertrend): number {
    const trades = state.trades.slice(-this.tradeWindow);
    if (trades.length === 0) return 0;

    switch (this.metric) {
      case 'net_profit':
        return trades.reduce((sum, t) => sum + t.pnl, 0);
      case 'win_rate': {
        const wins = trades.filter(t => t.pnl > 0).length;
        return (wins / trades.length) * 100;
      }
      case 'profit_factor': {
        const grossProfit = trades.filter(t => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
        const grossLoss = trades.filter(t => t.pnl <= 0).reduce((s, t) => s + Math.abs(t.pnl), 0);
        return grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? 10 : 0);
      }
      case 'average_trade':
        return trades.reduce((sum, t) => sum + t.pnl, 0) / trades.length;
      default:
        return 0;
    }
  }
}