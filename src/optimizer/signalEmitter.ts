import { EventEmitter } from 'events';
import { ATR } from '../indicators/atr';
import { Optimizer } from './optimizer';
import { config } from '../config';

export type SignalType = 'LONG' | 'SHORT' | 'AVOID';

export class SignalEmitter extends EventEmitter {
  private optimizer: Optimizer;
  private atrCalculators: ATR[];
  private lastSignal: SignalType = 'AVOID';

  constructor() {
    super();
    this.optimizer = new Optimizer();
    this.atrCalculators = Array.from({ length: config.gridSize }, (_, i) =>
      new ATR(config.lengthStart + i * config.lengthStep)
    );
  }

  update(candle: { high: number; low: number; close: number }): void {
    const atrs = this.atrCalculators.map(atr =>
      atr.update(candle.high, candle.low, candle.close)
    );
    this.optimizer.update(candle.high, candle.low, candle.close, atrs);

    const trend = this.optimizer.currentStableTrend();
    let newSignal: SignalType;

    if (trend === 1) newSignal = 'LONG';
    else if (trend === -1) newSignal = 'SHORT';
    else newSignal = 'AVOID';

    if (newSignal !== this.lastSignal) {
      this.lastSignal = newSignal;
      this.emit('signal', newSignal);
    }
  }

  updateSilent(candle: { high: number; low: number; close: number }): void {
    const atrs = this.atrCalculators.map(atr =>
      atr.update(candle.high, candle.low, candle.close)
    );
    this.optimizer.update(candle.high, candle.low, candle.close, atrs);
  }
}