import { config } from '../src/config';

describe('config', () => {
  it('has correct default symbol', () => {
    expect(config.symbol).toBe('BTCUSDT');
  });

  it('has correct default pair', () => {
    expect(config.pair).toBe('B-BTC_USDT');
  });

  it('has correct default interval', () => {
    expect(config.interval).toBe('5m');
  });

  it('has correct default leverage', () => {
    expect(config.leverage).toBe(1);
  });

  it('has correct default positionSizePct', () => {
    expect(config.positionSizePct).toBe(0.01);
  });

  it('has correct default metric', () => {
    expect(config.metric).toBe('win_rate');
  });

  it('has correct default tradeWindow', () => {
    expect(config.tradeWindow).toBe(150);
  });

  it('has correct default lengthStart', () => {
    expect(config.lengthStart).toBe(5);
  });

  it('has correct default lengthStep', () => {
    expect(config.lengthStep).toBe(1);
  });

  it('has correct default multStart', () => {
    expect(config.multStart).toBe(1.0);
  });

  it('has correct default multStep', () => {
    expect(config.multStep).toBe(0.1);
  });

  it('has correct default gridSize', () => {
    expect(config.gridSize).toBe(10);
  });

  it('has correct default warmupCandles', () => {
    expect(config.warmupCandles).toBe(500);
  });

  it('has correct default testnet', () => {
    expect(config.testnet).toBe(true);
  });

  it('has empty string apiKey by default', () => {
    expect(config.apiKey).toBe('');
  });

  it('has empty string apiSecret by default', () => {
    expect(config.apiSecret).toBe('');
  });
});