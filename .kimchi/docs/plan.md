# Supertrend Bot Implementation Plan

## Goal
Implement a runnable TypeScript trading bot for Binance Futures Testnet that implements the Supertrend Parameter Sensitivity 3D optimizer described in SUPERTREND_BOT.md.

## Key Design Decisions
1. **`binance-client-js` is available locally** at `../binance-client-js`. It is a complete REST + WebSocket client with TypeScript definitions. We will consume it via a local `file:` dependency or `npm link` instead of building a custom client.
2. The bot is **event-driven**: The underlying `BinanceFuturesClient` emits `ws:candlestick` events; our `SignalEmitter` maps these to `LONG`/`SHORT`/`AVOID` strategy signals; `TradingEngine` subscribes to signals and executes orders.
3. `jest` + `ts-jest` for testing.
4. **Memory safety**: `Supertrend.trades` array is capped at `maxTrades` (default `tradeWindow * 2`).
5. `dotenv` for configuration; `.env.example` provided.

## Chunks

### C1 – Project Setup
**Goal** Initialize npm project, install dependencies, configure TypeScript, Jest, and environment variables.

**Files**
- `package.json`
- `tsconfig.json`
- `jest.config.js`
- `.env.example`
- `.gitignore`

**Dependencies**
- Runtime: `dotenv` (binance-client-js already bundles `axios` and `ws`)
- Dev: `typescript`, `ts-node`, `@types/node`, `@types/ws`, `jest`, `ts-jest`

**Acceptance Criteria**
1. `npm install` completes with zero errors.
2. `npx tsc --noEmit` returns no type errors on an empty `src/` tree.
3. `npx jest --listTests` executes without crashing.

---

### C2 – Exchange Adapter
**Goal** Wrap the local `binance-client-js` library in a typed adapter that normalizes raw Binance responses into our domain types.

**Files**
- `src/exchange/binanceAdapter.ts` – Typed wrapper around `BinanceFuturesClient`
- `src/config.ts` – Centralised config object (reads `.env`)
- `tests/exchange/binanceAdapter.test.ts`
- `tests/config.test.ts`

**Interfaces**
```typescript
export interface Candle { open: number; high: number; low: number; close: number; }
export interface Position { side: 'LONG' | 'SHORT' | null; size: number; }
```

**Adapter Methods**
- `fetchKlines(limit: number): Promise<Candle[]>` – calls `client.getKlines(symbol, interval, { limit })` and maps raw array to `Candle[]`.
- `accountEquity(): Promise<number>` – calls `client.getAccount()`, extracts `availableBalance`.
- `getPosition(): Promise<Position>` – calls `client.getPositionRisk(symbol)`, parses first element.
- `marketLong(qty: number): Promise<void>` – calls `client.createOrder({ pair, side: 'BUY', type: 'MARKET', quantity: qty })`.
- `marketShort(qty: number): Promise<void>` – calls `client.createOrder({ pair, side: 'SELL', type: 'MARKET', quantity: qty })`.
- `closePosition(): Promise<void>` – queries current position, then places a reduce-only opposite-side market order.
- `setLeverage(): Promise<void>` – calls `client.setLeverage(symbol, leverage)` on construction.
- `subscribeCandles(): WebSocket` – calls `client.wsSubscribeCandles(pair, interval)` and returns the WebSocket instance.

**Config additions**
```typescript
symbol: string;            // e.g. 'BTCUSDT'
pair: string;              // e.g. 'B-BTC_USDT' (CoinDCX style for binance-client-js)
interval: string;          // e.g. '5m'
leverage: number;
positionSizePct: number;
```

**Acceptance Criteria**
1. Adapter compiles against `binance-client-js` types without errors.
2. `fetchKlines` returns correctly typed `Candle[]` given mocked raw klines.
3. `marketLong` invokes `client.createOrder` with correct payload.
4. All tests pass with `npx jest`.

---

### C3 – Indicators: ATR + Supertrend
**Goal** Implement Wilder’s RMA ATR and the Supertrend state machine with memory-safe trade history.

**Files**
- `src/indicators/atr.ts`
- `src/indicators/supertrend.ts`
- `tests/indicators/atr.test.ts`
- `tests/indicators/supertrend.test.ts`

**Interfaces**
```typescript
export interface Trade { pnl: number; }
export class ATR {
  constructor(period: number);
  update(high: number, low: number, close: number): number;
  isReady(): boolean;
}
export class Supertrend {
  constructor(maxTrades?: number);
  update(avgHL: number, atr: number, mult: number, close: number): void;
  trend: number;     // 1 = up, -1 = down
  position: number;  // 1 long, -1 short, 0 flat
  entryPrice: number | null;
  trades: Trade[];
  prevUp: number | null;
  prevDn: number | null;
}
```

**Behaviour**
- `ATR`: Wilder’s smoothed moving average. `value = 0` until `period` samples received. Thereafter `value = (prev * (p-1) + tr) / p`.
- `Supertrend`: Tracks bands, flips on close crossing prior band, records PNL per flip, truncates `trades` to `maxTrades`.

**Acceptance Criteria**
1. `ATR.update` yields values matching manually calculated Wilder’s RMA for a known candle sequence.
2. `Supertrend` flips from `trend=1` to `trend=-1` correctly when close crosses below `prevUp`.
3. `Supertrend.trades.length` never exceeds `maxTrades` (default 300).
4. All tests pass.

---

### C4 – Optimizer + SignalEmitter
**Goal** 10×10 parameter grid, stability scoring, and event-driven signal emission.

**Files**
- `src/optimizer/optimizer.ts`
- `src/optimizer/signalEmitter.ts`
- `tests/optimizer/optimizer.test.ts`
- `tests/optimizer/signalEmitter.test.ts`

**Interfaces**
```typescript
type MetricName = 'win_rate' | 'net_profit' | 'profit_factor' | 'average_trade';
type SignalType = 'LONG' | 'SHORT' | 'AVOID';

export class Optimizer {
  constructor();
  update(high: number, low: number, close: number, atrs: number[]): void;
  stableRegion(): { i: number; j: number };
  currentStableTrend(): number;
  currentStableBands(): { up: number | null; dn: number | null };
  performanceMatrix(): number[][];
}

export class SignalEmitter extends EventEmitter {
  constructor();
  update(candle: { high: number; low: number; close: number }): void;
  updateSilent(candle: { high: number; low: number; close: number }): void;
}
```

**Behaviour**
- `Optimizer`:
  - Grid: 10 lengths (start at `config.lengthStart`, step `config.lengthStep`) × 10 mults (start at `config.multStart`, step `config.multStep`) = 100 `Supertrend` states.
  - `update` feeds every state its corresponding ATR.
  - `stableRegion` computes a 3×3 window average/variance for each inner cell, then returns the cell with max `(avg - 1.5 * std)`.
  - Supported metrics: `win_rate`, `net_profit`, `profit_factor`, `average_trade`.
- `SignalEmitter`:
  - `updateSilent` used during warm-up (no events emitted).
  - `update` runs optimizer, checks current stable trend, maps to `SignalType`, and emits `'signal'` only when it differs from `lastSignal`.

**Config additions**
```typescript
metric: 'win_rate',
tradeWindow: 150,
lengthStart: 5, lengthStep: 1,
multStart: 1.0, multStep: 0.1,
gridSize: 10,
```

**Acceptance Criteria**
1. `Optimizer.performanceMatrix()` returns a 10×10 numeric matrix after processing ≥150 trades.
2. `stableRegion()` returns valid inner indices (1…8 for both i and j).
3. `SignalEmitter` emits `'signal'` exactly once per trend change.
4. All tests pass.

---

### C5 – Trading Engine + Main Entry Point
**Goal** Orchestrate warm-up, WebSocket listening, signal subscription, and order execution.

**Files**
- `src/trading/engine.ts`
- `src/main.ts`
- `tests/trading/engine.test.ts`

**Interfaces**
```typescript
export class TradingEngine {
  constructor(exchange: BinanceExchange);
  async warmup(): Promise<void>;
  start(): void;
  stop(): void;
}
```

**Behaviour**
- `warmup` fetches `config.warmupCandles` klines via REST and feeds them into `signalEmitter.updateSilent`.
- `start` opens a WebSocket kline stream, feeds closed candles into `signalEmitter.update`, and listens to `'signal'` events.
- On `signal === 'LONG'`: if short, close position; if not already long, `marketLong`.
- On `signal === 'SHORT'`: if long, close position; if not already short, `marketShort`.
- On `signal === 'AVOID'`: close any open position.
- `stop` closes the WebSocket and clears any reconnect timer.
- Position size: `equity * positionSizePct * leverage / price`, rounded to 3 decimals.
- `main.ts` instantiates engine, calls `warmup()` then `start()`, and handles `SIGINT` for graceful shutdown.

**Acceptance Criteria**
1. `main.ts` compiles and runs without runtime errors (smoke test; no actual API key required for compilation).
2. `TradingEngine` correctly switches position state based on mocked signal events.
3. `stop()` cleanly closes websocket and clears pending timers.
4. `npm run build` succeeds with zero errors.
5. `npm test` passes for all test suites.

## Verification Strategy
- Every chunk includes unit tests.
- Review phase runs `npm run build` and `npm test` as gate.
- No actual Binance API calls required in tests (fully mocked).
