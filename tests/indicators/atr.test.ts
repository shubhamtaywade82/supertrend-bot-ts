import { ATR } from '../../src/indicators/atr';

describe('ATR', () => {
  describe('before period samples', () => {
    it('returns 0 when not enough samples', () => {
      const atr = new ATR(14);
      const result = atr.update(100, 98, 99);
      expect(result).toBe(0);
      expect(atr.isReady()).toBe(false);
    });

    it('returns 0 for first period-1 samples', () => {
      const atr = new ATR(5);
      for (let i = 0; i < 4; i++) {
        const result = atr.update(100 + i, 98 + i, 99 + i);
        expect(result).toBe(0);
      }
      expect(atr.isReady()).toBe(false);
    });
  });

  describe('after period samples', () => {
    it('returns Wilder RMA after period samples received', () => {
      const atr = new ATR(5);

      // Candle 1: H=105, L=95, C=100
      expect(atr.update(105, 95, 100)).toBe(0);
      // Candle 2: H=103, L=97, C=101
      expect(atr.update(103, 97, 101)).toBe(0);
      // Candle 3: H=106, L=96, C=102
      expect(atr.update(106, 96, 102)).toBe(0);
      // Candle 4: H=104, L=98, C=103
      expect(atr.update(104, 98, 103)).toBe(0);
      // Candle 5: H=107, L=97, C=104 → TR = max(107-97, |107-103|, |97-103|) = max(10, 4, 6) = 10
      // SMA = (10 + 6 + 10 + 6 + 10) / 5 = 42/5 = 8.4
      const result = atr.update(107, 97, 104);
      expect(result).toBe(8.4);
      expect(atr.isReady()).toBe(true);
    });

    it('applies Wilder smoothing correctly', () => {
      const atr = new ATR(3);

      // Seed period
      expect(atr.update(100, 90, 95)).toBe(0); // TR = 10
      expect(atr.update(105, 95, 100)).toBe(0); // TR = 10
      // SMA(3) = (10 + 10 + 5) / 3 = 25/3 ≈ 8.333
      expect(atr.update(103, 98, 102)).toBeCloseTo(25 / 3, 5);

      // Next candle: H=106, L=97, C=104
      // TR = max(106-97, |106-102|, |97-102|) = max(9, 4, 5) = 9
      // RMA = (prev * 2 + TR) / 3 = (8.333 * 2 + 9) / 3 = (16.666 + 9) / 3 = 25.666/3 ≈ 8.555
      const result = atr.update(106, 97, 104);
      expect(result).toBeCloseTo((25 / 3 * 2 + 9) / 3, 5);
    });
  });

  describe('hand-calculated sequence', () => {
    it('matches manual calculation for known sequence', () => {
      // Period 3 ATR for sequence:
      // Candle 1: H=50, L=40, C=45 → TR = 10 (no prevClose)
      // Candle 2: H=53, L=42, C=52 → TR = max(11, 8, 7) = 11
      // Candle 3: H=55, L=44, C=48 → TR = max(11, 3, 4) = 11 → SMA = 32/3 ≈ 10.667
      // Candle 4: H=60, L=46, C=58 → TR = max(14, 12, 10) = 14 → RMA = (10.667*2 + 14)/3 = 35.334/3 ≈ 11.778
      const atr = new ATR(3);

      expect(atr.update(50, 40, 45)).toBe(0);
      expect(atr.update(53, 42, 52)).toBe(0);
      expect(atr.update(55, 44, 48)).toBeCloseTo(32 / 3, 3);
      expect(atr.update(60, 46, 58)).toBeCloseTo((32 / 3 * 2 + 14) / 3, 3);
    });
  });
});