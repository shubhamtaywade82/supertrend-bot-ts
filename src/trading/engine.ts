import { BinanceAdapter, Candle } from '../exchange/binanceAdapter';
import { SignalEmitter, SignalType } from '../optimizer/signalEmitter';
import { config } from '../config';
import { logger } from '../logger';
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
    logger.info(`Warming up with ${config.warmupCandles} candles...`);
    const klines = await this.exchange.fetchKlines(config.warmupCandles);
    for (const k of klines) {
      this.signalEmitter.updateSilent(k);
    }
    logger.info('Warm-up complete');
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
          logger.debug({ candle }, 'Processing closed candle');
          this.signalEmitter.update(candle);
        }
      } catch (err) {
        // ignore parse errors on non-candle messages
      }
    });

    logger.info('Trading engine started');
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
    logger.info('Trading engine stopped');
  }

  private async handleSignal(signal: SignalType): Promise<void> {
    logger.info({ signal }, 'Signal received');
    try {
      if (signal === 'LONG') {
        if (this.currentPosition === 'SHORT') {
          await this.exchange.closePosition();
        }
        if (this.currentPosition !== 'LONG') {
          const price = this.lastClose;
          const qty = await this.calculateQuantity(price);
          if (qty > 0) {
            logger.info({ side: 'LONG', qty, price }, 'Placing market order');
            await this.exchange.marketLong(qty);
            this.currentPosition = 'LONG';
            logger.info({ side: 'LONG' }, 'Position opened');
          } else {
            logger.warn('Zero quantity calculated, skipping order');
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
            logger.info({ side: 'SHORT', qty, price }, 'Placing market order');
            await this.exchange.marketShort(qty);
            this.currentPosition = 'SHORT';
            logger.info({ side: 'SHORT' }, 'Position opened');
          } else {
            logger.warn('Zero quantity calculated, skipping order');
          }
        }
      } else if (signal === 'AVOID') {
        if (this.currentPosition) {
          await this.exchange.closePosition();
          this.currentPosition = null;
        }
      }
    } catch (err) {
      logger.error({ err }, 'Order error');
    }
  }

  private async calculateQuantity(price: number): Promise<number> {
    const equity = await this.exchange.accountEquity();
    const notional = equity * config.positionSizePct * config.leverage;
    const qty = notional / price;
    return Math.max(0, +qty.toFixed(3));
  }
}