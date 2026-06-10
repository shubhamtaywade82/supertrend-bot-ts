import { Supertrend } from '../../src/indicators/supertrend';

describe('Supertrend', () => {
  describe('initialization', () => {
    it('initializes with trend = 1', () => {
      const st = new Supertrend();
      expect(st.trend).toBe(1);
      expect(st.position).toBe(0);
      expect(st.entryPrice).toBeNull();
      expect(st.trades).toEqual([]);
      expect(st.prevUp).toBeNull();
      expect(st.prevDn).toBeNull();
    });
  });

  describe('trend flipping', () => {
    it('flips from trend=1 to trend=-1 when close crosses below prevLower', () => {
      const st = new Supertrend();
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // First update: trend stays 1, but prevUp/prevDn are set
      // basicUpper = 130, basicLower = 70
      st.update(avgHL, atr, mult, 110); // close > lower, no flip, trend=1
      expect(st.trend).toBe(1);

      // Second update: close < prevLower (70) → flip to -1
      st.update(avgHL, atr, mult, 65);
      expect(st.trend).toBe(-1);
      expect(st.position).toBe(-1);
      expect(st.entryPrice).toBe(65);
    });

    it('flips back from trend=-1 to trend=1 when close crosses above prevUpper', () => {
      const st = new Supertrend();
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // Establish uptrend then flip down
      st.update(avgHL, atr, mult, 110); // trend=1
      st.update(avgHL, atr, mult, 65);  // trend=-1, position=-1, entry=65
      expect(st.trend).toBe(-1);
      expect(st.position).toBe(-1);

      // Now prevDn = upper band (130). Close > 130 → flip back to up
      st.update(avgHL, atr, mult, 135);
      expect(st.trend).toBe(1);
      expect(st.position).toBe(1);
      expect(st.entryPrice).toBe(135);
    });
  });

  describe('trade recording', () => {
    it('records PNL when trend flips with open position', () => {
      const st = new Supertrend();
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // First flip to -1 (from flat), no trade recorded because position was 0
      st.update(avgHL, atr, mult, 65); // trend=-1, position=-1, entry=65
      expect(st.trades.length).toBe(0);

      // Now flip back to +1, records the short trade at exit=135
      st.update(avgHL, atr, mult, 135); // trend=1, position=1, entry=135
      expect(st.trades.length).toBe(1);
      // Short PNL: position=-1, entry=65, exit=135
      expect(st.trades[0].pnl).toBeCloseTo(((135 - 65) / 65) * (-1) * 100, 3);
    });

    it('calculates correct sign for long trade PNL', () => {
      const st = new Supertrend();
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // Flip to -1 (no trade yet)
      st.update(avgHL, atr, mult, 65);  // trend=-1, position=-1, entry=65
      expect(st.trades.length).toBe(0);

      // Flip to +1 → records short trade at exit=135, then goes long at 135
      st.update(avgHL, atr, mult, 135);  // trend=1, position=1, entry=135
      expect(st.trades.length).toBe(1);

      // Flip to -1 again → records long trade at exit=50
      st.update(avgHL, atr, mult, 50);  // trend=-1, position=-1, entry=50
      expect(st.trades.length).toBe(2);

      // Long PNL: position=1, entry=135, exit=50
      expect(st.trades[1].pnl).toBeCloseTo(((50 - 135) / 135) * 1 * 100, 3);
    });
  });

  describe('memory safety', () => {
    it('trades array does not exceed maxTrades', () => {
      const maxTrades = 5;
      const st = new Supertrend(maxTrades);
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // First establish a position (flip to -1, no trade because flat)
      st.update(avgHL, atr, mult, 65); // position=-1

      // Alternate flips to generate many trades (use close values that cross bands)
      for (let i = 0; i < 20; i++) {
        const close = i % 2 === 0 ? 135 : 50;
        st.update(avgHL, atr, mult, close);
      }

      expect(st.trades.length).toBeLessThanOrEqual(maxTrades);
    });

    it('keeps most recent maxTrades trades', () => {
      const maxTrades = 3;
      const st = new Supertrend(maxTrades);
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // Establish position
      st.update(avgHL, atr, mult, 65);

      // Many flips
      for (let i = 0; i < 10; i++) {
        const close = i % 2 === 0 ? 135 : 50;
        st.update(avgHL, atr, mult, close);
      }

      // Should only have last maxTrades trades
      expect(st.trades.length).toBe(maxTrades);
    });
  });

  describe('edge cases', () => {
    it('does not record trade when position is flat on flip', () => {
      const st = new Supertrend();
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // Initial update: trend=1 but position=0 (no prior trend to flip from)
      st.update(avgHL, atr, mult, 65); // flip to -1, but position was 0

      // No trade recorded because position was 0
      expect(st.trades.length).toBe(0);
    });

    it('handles first update correctly', () => {
      const st = new Supertrend();
      const avgHL = 100;
      const atr = 10;
      const mult = 3;

      // First update with close > basicLower: trend stays 1, no position taken
      st.update(avgHL, atr, mult, 105);
      expect(st.trend).toBe(1);
      expect(st.position).toBe(0); // position only set on flip, not on initial
      expect(st.trades.length).toBe(0);
    });
  });
});
