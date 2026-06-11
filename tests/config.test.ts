import * as path from 'path';

const CONFIG_PATH = path.resolve(__dirname, '../src/config');

const CONFIG_VARS = [
  'SYMBOL', 'PAIR', 'INTERVAL', 'LEVERAGE', 'POSITION_SIZE_PCT',
  'METRIC', 'TRADE_WINDOW', 'LENGTH_START', 'LENGTH_STEP',
  'MULT_START', 'MULT_STEP', 'GRID_SIZE', 'WARMUP_CANDLES',
  'TESTNET', 'BINANCE_API_KEY', 'BINANCE_SECRET_KEY', 'LOG_LEVEL',
];

// Mock dotenv so it never reads the .env file. All env vars come only
// from process.env, which we control in beforeEach/afterEach.
jest.mock('dotenv', () => ({
  config: jest.fn(),
}));

describe('config defaults (isolated from .env)', () => {
  // Snapshot the keys/values of the REAL process.env at describe time.
  const savedEnv: Record<string, string | undefined> = {};
  for (const k of Object.keys(process.env)) {
    savedEnv[k] = process.env[k];
  }

  beforeEach(() => {
    CONFIG_VARS.forEach((k) => delete process.env[k]);
    jest.resetModules();
    // Restore non-config vars
    for (const k of Object.keys(savedEnv)) {
      if (!CONFIG_VARS.includes(k)) {
        process.env[k] = savedEnv[k];
      }
    }
  });

  afterEach(() => {
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) {
        delete process.env[k];
      } else {
        process.env[k] = savedEnv[k];
      }
    }
  });

  function reloadConfig() {
    jest.resetModules();
    delete require.cache[require.resolve(CONFIG_PATH)];
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(CONFIG_PATH);
  }

  it('has correct default symbol', () => {
    const { config } = reloadConfig();
    expect(config.symbol).toBe('BTCUSDT');
  });

  it('has correct default pair', () => {
    const { config } = reloadConfig();
    expect(config.pair).toBe('B-BTC_USDT');
  });

  it('has correct default interval', () => {
    const { config } = reloadConfig();
    expect(config.interval).toBe('5m');
  });

  it('has correct default leverage', () => {
    const { config } = reloadConfig();
    expect(config.leverage).toBe(1);
  });

  it('has correct default positionSizePct', () => {
    const { config } = reloadConfig();
    expect(config.positionSizePct).toBe(0.01);
  });

  it('has correct default metric', () => {
    const { config } = reloadConfig();
    expect(config.metric).toBe('win_rate');
  });

  it('has correct default tradeWindow', () => {
    const { config } = reloadConfig();
    expect(config.tradeWindow).toBe(150);
  });

  it('has correct default gridSize', () => {
    const { config } = reloadConfig();
    expect(config.gridSize).toBe(10);
  });

  it('has correct default warmupCandles', () => {
    const { config } = reloadConfig();
    expect(config.warmupCandles).toBe(500);
  });

  it('has correct default testnet', () => {
    const { config } = reloadConfig();
    expect(config.testnet).toBe(true);
  });

  it('has empty string apiKey by default', () => {
    const { config } = reloadConfig();
    expect(config.apiKey).toBe('');
  });

  it('has empty string apiSecret by default', () => {
    const { config } = reloadConfig();
    expect(config.apiSecret).toBe('');
  });

  it('reads env overrides correctly', () => {
    process.env.SYMBOL = 'ETHUSDT';
    process.env.LEVERAGE = '5';
    process.env.METRIC = 'net_profit';
    const { config } = reloadConfig();
    expect(config.symbol).toBe('ETHUSDT');
    expect(config.leverage).toBe(5);
    expect(config.metric).toBe('net_profit');
  });
});
