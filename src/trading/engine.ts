import { BinanceAdapter, Candle } from '../exchange/binanceAdapter';
import { SignalEmitter, SignalType } from '../optimizer/signalEmitter';
import { config } from '../config';
import WebSocket from 'ws';

export class TradingEngine {
  private exchange: BinanceAdapter;
  private signalEmitter: SignalEmitter;
  private currentPosition: 'LONG' | 'SHORT' | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private lastClose: number = 0;

  constructor(exchange: BinanceAdapter) {
    this.exchange = exchange;
    this.signalEmitter = new SignalEmitter();
    this.signalEmitter.on('signal', this.handleSignal.bind(this));
  }

  async warmup(): Promise<void> {
    console.log(`Warming up with ${config.warmupCandles} candles...`);
    const klines = await this.exchange.fetchKlines(config.warmupCandles);
    for (const k of klines) {
      this.signalEmitter.updateSilent(k);
    }
    console.log('Warm-up complete.');
  }

  start(): void {
    if (this.ws) return; // guard double-start
    this.ws = this.exchange.subscribeCandles();
    this.ws.on('message', (msg: string) => {
      try {
        const data = JSON.parse(msg);
        if (data.k && data.k.x) {
          const candle: Candle = {
            open: parseFloat(data.k.o),
            high: parseFloat(data.k.h),
            low: parseFloat(data.k.l),
            close: parseFloat(data.k.c),
          };
          this.lastClose = candle.close;
          this.signalEmitter.update(candle);
        }
      } catch (err) {
        // ignore parse errors on non-candle messages
      }
    });

    console.log('Trading engine started. Listening for candles...');
  }

  stop(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.signalEmitter.removeAllListeners('signal');
    console.log('Trading engine stopped.');
  }

  private async handleSignal(signal: SignalType): Promise<void> {
    console.log(`Signal event: ${signal}`);
    try {
      if (signal === 'LONG') {
        if (this.currentPosition === 'SHORT') {
          await this.exchange.closePosition();
        }
        if (this.currentPosition !== 'LONG') {
          const price = this.lastClose;
          const qty = await this.calculateQuantity(price);
          if (qty > 0) {
            await this.exchange.marketLong(qty);
            this.currentPosition = 'LONG';
          }
        }
      } else if (signal === 'SHORT') {
        if (this.currentPosition === 'LONG') {
          await this.exchange.closePosition();
        }
        if (this.currentPosition !== 'SHORT') {
          const price = this.lastClose;
          const qty = await this.calculateQuantity(price);
          if (qty > 0) {
            await this.exchange.marketShort(qty);
            this.currentPosition = 'SHORT';
          }
        }
      } else if (signal === 'AVOID') {
        if (this.currentPosition) {
          await this.exchange.closePosition();
          this.currentPosition = null;
        }
      }
    } catch (err) {
      console.error('Order error:', err);
    }
  }

  private async calculateQuantity(price: number): Promise<number> {
    const equity = await this.exchange.accountEquity();
    const notional = equity * config.positionSizePct * config.leverage;
    const qty = notional / price;
    return Math.max(0, +qty.toFixed(3));
  }
}