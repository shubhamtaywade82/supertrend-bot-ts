jest.mock('../../src/config', () => ({
  config: {
    symbol: 'BTCUSDT',
    pair: 'B-BTC_USDT',
    interval: '5m',
    leverage: 1,
    positionSizePct: 0.01,
    metric: 'win_rate',
    tradeWindow: 150,
    lengthStart: 5,
    lengthStep: 1,
    multStart: 1.0,
    multStep: 0.1,
    gridSize: 10,
    warmupCandles: 500,
    testnet: true,
    apiKey: '',
    apiSecret: '',
    logLevel: 'info',
  },
}));

import { BinanceAdapter, Candle } from '../../src/exchange/binanceAdapter';

jest.mock('../../src/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    fatal: jest.fn(),
  },
}));

// Mock the binance-client-js module
const mockSetLeverage = jest.fn().mockResolvedValue(undefined);
const mockGetKlines = jest.fn();
const mockGetAccount = jest.fn();
const mockGetPositionRisk = jest.fn();
const mockCreateOrder = jest.fn();
const mockWsSubscribeCandles = jest.fn();

jest.mock('binance-client-js', () => ({
  BinanceFuturesClient: jest.fn().mockImplementation(() => ({
    setLeverage: mockSetLeverage,
    getKlines: mockGetKlines,
    getAccount: mockGetAccount,
    getPositionRisk: mockGetPositionRisk,
    createOrder: mockCreateOrder,
    wsSubscribeCandles: mockWsSubscribeCandles,
  })),
}));

describe('BinanceAdapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('init', () => {
    it('calls setLeverage with correct pair and leverage', async () => {
      const adapter = new BinanceAdapter();
      await adapter.init();
      expect(mockSetLeverage).toHaveBeenCalledTimes(1);
      expect(mockSetLeverage).toHaveBeenCalledWith('B-BTC_USDT', 1);
    });
  });

  describe('fetchKlines', () => {
    it('returns correctly typed Candle[] from raw kline data', async () => {
      // Raw kline format: [openTime, open, high, low, close, volume, ...]
      const rawKlines = [
        [1672531200000, '20000.0', '20500.0', '19800.0', '20300.0', 1000],
        [1672531500000, '20300.0', '20700.0', '20200.0', '20600.0', 1200],
        [1672531800000, '20600.0', '20900.0', '20500.0', '20800.0', 800],
      ];
      mockGetKlines.mockResolvedValue(rawKlines);

      const adapter = new BinanceAdapter();
      const candles: Candle[] = await adapter.fetchKlines(3);

      expect(candles).toHaveLength(3);
      expect(candles[0]).toEqual({
        open: 20000.0,
        high: 20500.0,
        low: 19800.0,
        close: 20300.0,
      });
      expect(candles[1]).toEqual({
        open: 20300.0,
        high: 20700.0,
        low: 20200.0,
        close: 20600.0,
      });
      expect(candles[2]).toEqual({
        open: 20600.0,
        high: 20900.0,
        low: 20500.0,
        close: 20800.0,
      });

      expect(mockGetKlines).toHaveBeenCalledTimes(1);
    });
  });

  describe('marketLong', () => {
    it('invokes createOrder with correct params', async () => {
      mockCreateOrder.mockResolvedValue({ orderId: 123 });
      const adapter = new BinanceAdapter();

      await adapter.marketLong(0.5);

      expect(mockCreateOrder).toHaveBeenCalledWith({
        pair: 'B-BTC_USDT',
        side: 'BUY',
        type: 'MARKET',
        quantity: 0.5,
      });
    });
  });

  describe('closePosition', () => {
    it('invokes createOrder with reduceOnly when a LONG position exists', async () => {
      mockGetPositionRisk.mockResolvedValue([
        { positionAmt: '1.5' },
      ]);
      mockCreateOrder.mockResolvedValue({ orderId: 456 });

      const adapter = new BinanceAdapter();
      await adapter.closePosition();

      expect(mockCreateOrder).toHaveBeenCalledWith({
        pair: 'B-BTC_USDT',
        side: 'SELL',
        type: 'MARKET',
        quantity: 1.5,
        reduceOnly: true,
      });
    });

    it('invokes createOrder with reduceOnly when a SHORT position exists', async () => {
      mockGetPositionRisk.mockResolvedValue([
        { positionAmt: '-2.0' },
      ]);
      mockCreateOrder.mockResolvedValue({ orderId: 789 });

      const adapter = new BinanceAdapter();
      await adapter.closePosition();

      expect(mockCreateOrder).toHaveBeenCalledWith({
        pair: 'B-BTC_USDT',
        side: 'BUY',
        type: 'MARKET',
        quantity: 2.0,
        reduceOnly: true,
      });
    });

    it('does not call createOrder when no position exists', async () => {
      mockGetPositionRisk.mockResolvedValue([
        { positionAmt: '0' },
      ]);

      const adapter = new BinanceAdapter();
      await adapter.closePosition();

      expect(mockCreateOrder).not.toHaveBeenCalled();
    });
  });
});