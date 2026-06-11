import { BinanceFuturesClient } from 'binance-client-js';
import WebSocket from 'ws';
import { config } from '../config';
import { logger } from '../logger';

export interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface Position {
  side: 'LONG' | 'SHORT' | null;
  size: number;
}

export class BinanceAdapter {
  private client: BinanceFuturesClient;

  constructor() {
    this.client = new BinanceFuturesClient({
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      testnet: config.testnet,
    });
    logger.info({ pair: config.pair, leverage: config.leverage }, 'Binance adapter initialized');
  }

  async init(): Promise<void> {
    await this.client.setLeverage(config.pair, config.leverage);
  }

  async fetchKlines(limit: number): Promise<Candle[]> {
    const raw: (string | number)[][] = await this.client.getKlines(config.pair, config.interval, { limit });
    logger.debug({ klinesCount: raw.length }, 'Fetched klines');
    return raw.map((k) => ({
      open: parseFloat(String(k[1])),
      high: parseFloat(String(k[2])),
      low: parseFloat(String(k[3])),
      close: parseFloat(String(k[4])),
    }));
  }

  async accountEquity(): Promise<number> {
    const result: { availableBalance: string } = await this.client.getAccount();
    return parseFloat(result.availableBalance);
  }

  async getPosition(): Promise<Position> {
    const positions: { positionAmt: string }[] = await this.client.getPositionRisk(config.pair);
    const pos = positions[0];
    if (!pos) return { side: null, size: 0 };
    const size = Math.abs(parseFloat(pos.positionAmt));
    const side: 'LONG' | 'SHORT' | null =
      size > 0 ? (parseFloat(pos.positionAmt) > 0 ? 'LONG' : 'SHORT') : null;
    return { side, size };
  }

  async marketLong(qty: number): Promise<void> {
    logger.info({ side: 'BUY', qty }, 'Creating order');
    await this.client.createOrder({
      pair: config.pair,
      side: 'BUY',
      type: 'MARKET',
      quantity: qty,
    });
  }

  async marketShort(qty: number): Promise<void> {
    logger.info({ side: 'SELL', qty }, 'Creating order');
    await this.client.createOrder({
      pair: config.pair,
      side: 'SELL',
      type: 'MARKET',
      quantity: qty,
    });
  }

  async closePosition(): Promise<void> {
    const pos = await this.getPosition();
    if (pos.size === 0) {
      logger.warn('No open position to close');
      return;
    }
    await this.client.createOrder({
      pair: config.pair,
      side: pos.side === 'LONG' ? 'SELL' : 'BUY',
      type: 'MARKET',
      quantity: pos.size,
      reduceOnly: true,
    });
  }

  subscribeCandles(): WebSocket {
    logger.info('Candle stream subscribed');
    return this.client.wsSubscribeCandles(config.pair, config.interval);
  }
}