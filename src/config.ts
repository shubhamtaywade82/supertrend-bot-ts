import * as dotenv from 'dotenv';

dotenv.config();

function parseNum(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const n = parseFloat(val);
  return Number.isNaN(n) ? fallback : n;
}

function parseIntSafe(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? fallback : n;
}

export type MetricName = 'win_rate' | 'net_profit' | 'profit_factor' | 'average_trade';

export interface Config {
  symbol: string;
  pair: string;
  interval: string;
  leverage: number;
  positionSizePct: number;
  metric: MetricName;
  tradeWindow: number;
  lengthStart: number;
  lengthStep: number;
  multStart: number;
  multStep: number;
  gridSize: number;
  warmupCandles: number;
  testnet: boolean;
  logLevel: string;
  apiKey: string;
  apiSecret: string;
}

export const config: Config = {
  symbol: process.env.SYMBOL || 'BTCUSDT',
  pair: process.env.PAIR || 'B-BTC_USDT',
  interval: process.env.INTERVAL || '5m',
  leverage: parseIntSafe(process.env.LEVERAGE, 1),
  positionSizePct: parseNum(process.env.POSITION_SIZE_PCT, 0.01),
  metric: (process.env.METRIC || 'win_rate') as MetricName,
  tradeWindow: parseIntSafe(process.env.TRADE_WINDOW, 150),
  lengthStart: parseIntSafe(process.env.LENGTH_START, 5),
  lengthStep: parseIntSafe(process.env.LENGTH_STEP, 1),
  multStart: parseNum(process.env.MULT_START, 1.0),
  multStep: parseNum(process.env.MULT_STEP, 0.1),
  gridSize: parseIntSafe(process.env.GRID_SIZE, 10),
  warmupCandles: parseIntSafe(process.env.WARMUP_CANDLES, 500),
  testnet: (process.env.TESTNET || 'true') === 'true',
  logLevel: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  apiKey: process.env.BINANCE_API_KEY || '',
  apiSecret: process.env.BINANCE_SECRET_KEY || '',
};