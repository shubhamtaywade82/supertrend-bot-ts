# Supertrend Parameter Sensitivity 3D Trading Bot

A TypeScript trading bot for **Binance USDⓈ-M Futures Testnet** that implements a Supertrend-based strategy with a 10×10 parameter grid optimizer. The bot uses event-driven architecture: live WebSocket candle streams feed a parameter-sensitivity optimizer which emits `LONG` / `SHORT` / `AVOID` signals, driving market order execution.

---

## 🚀 Features

- **Parameter Sensitivity 3D Optimizer** — Simulates a 10×10 grid of `(ATR length, Supertrend multiplier)` combinations in real time.
- **Stability-Scored Selection** — Picks the parameter combination whose 3×3 neighborhood has the highest `(average − 1.5 × stdDev)` score, favouring robust performance over a local peak.
- **Event-Driven Execution** — Trading decisions are triggered only when the *stable* trend changes, not on every tick.
- **Memory-Safe** — Trade history per parameter combination is capped to prevent unbounded memory growth over long runs.
- **WebSocket-First** — Subscribes to Binance kline streams via WebSocket; no wasteful REST polling.
- **Typed & Tested** — Full TypeScript strict mode. 66 unit tests covering indicators, optimizer, adapter, and engine logic.

---

## 📦 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Binance Futures Testnet (WebSocket + REST)                │
│  wss://stream.binancefuture.com/ws                        │
└──────────────────────┬──────────────────────────────────────┘
                       │ kline events
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  src/exchange/binanceAdapter.ts                             │
│  • fetchKlines()   • marketLong/Short()   • closePosition() │
│  • subscribeCandles()  ← raw WS stream                     │
└──────────────────────┬──────────────────────────────────────┘
                       │ closed candle
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  src/trading/engine.ts                                      │
│  Warmup → SignalEmitter.update() → 'signal' event          │
└──────────────────────┬──────────────────────────────────────┘
                       │ signal: LONG | SHORT | AVOID
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  src/optimizer/signalEmitter.ts                             │
│  • updateSilent() (warmup)  • update() (live)               │
│  • Emits 'signal' only on trend change                      │
└──────────────────────┬──────────────────────────────────────┘
                       │ feeds candle
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  src/optimizer/optimizer.ts                                 │
│  • 10×10 grid of Supertrend states                         │
│  • Computes win_rate / net_profit / profit_factor / avg    │
│  • stableRegion() → best (i, j) via local 3×3 window       │
└──────────────────────┬──────────────────────────────────────┘
                       │ ATR values per grid length
                       ▼
┌─────────────────────────────────────────────────────────────┐
│  src/indicators/atr.ts + src/indicators/supertrend.ts       │
│  Wilder's smoothed RMA ATR  +  Supertrend state machine     │
└─────────────────────────────────────────────────────────────┘
```

---

## 🛠 Installation

This project uses a **local** copy of `binance-client-js`. Ensure the library is available adjacent to this directory:

```
trading-workspace/
├── binance-client-js/     ← REST + WS client
├── supertrend-bot-ts/     ← this project
```

Then install dependencies:

```bash
cd supertrend-bot-ts
npm install
```

---

## ⚙️ Configuration

Copy the example environment file and fill in your Binance Testnet credentials:

```bash
cp .env.example .env
```

| Variable | Default | Description |
|----------|---------|-------------|
| `BINANCE_API_KEY` | — | Testnet API key |
| `BINANCE_SECRET_KEY` | — | Testnet API secret |
| `SYMBOL` | `BTCUSDT` | Trading symbol |
| `PAIR` | `B-BTC_USDT` | CoinDCX-style pair for binance-client-js |
| `INTERVAL` | `5m` | Candle interval |
| `LEVERAGE` | `1` | Futures leverage |
| `POSITION_SIZE_PCT` | `0.01` | Position size as % of equity |
| `METRIC` | `win_rate` | Optimization metric: `win_rate`, `net_profit`, `profit_factor`, `average_trade` |
| `TRADE_WINDOW` | `150` | Rolling trade count for metric scoring |
| `LENGTH_START` | `5` | Min ATR period in grid |
| `LENGTH_STEP` | `1` | ATR period step |
| `MULT_START` | `1.0` | Min Supertrend multiplier |
| `MULT_STEP` | `0.1` | Multiplier step |
| `GRID_SIZE` | `10` | Grid dimension (10×10 = 100 states) |
| `WARMUP_CANDLES` | `500` | Historical candles to fetch on startup |
| `TESTNET` | `true` | Use Binance testnet |

---

## ▶️ Running the Bot

```bash
npm start
```

What happens:
1. **Warmup** — Fetches 500 historical klines via REST and feeds them silently into the optimizer.
2. **WebSocket Connect** — Subscribes to the live kline stream.
3. **Signal-Driven Trading** — On each *closed* candle, the optimizer updates. If the stable trend flips, a `signal` event fires and the engine places the appropriate market order.

Graceful shutdown: press **Ctrl+C**.

---

## 🧪 Testing

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage
```

**Current coverage:** 66 tests across 7 suites, all passing.

---

## 📁 Project Structure

```
src/
  config.ts              # Centralized, env-driven, NaN-safe config
  index.ts               # Public API exports
  exchange/
    binanceAdapter.ts    # Typed wrapper around binance-client-js
  indicators/
    atr.ts               # Wilder's RMA ATR
    supertrend.ts        # Supertrend state machine (memory-capped)
  optimizer/
    optimizer.ts         # 10×10 grid + stability scoring
    signalEmitter.ts     # EventEmitter bridge: candle → signal
  trading/
    engine.ts            # Orchestrates warmup, WS, signals, orders
  main.ts                # Entry point

tests/
  config.test.ts
  exchange/binanceAdapter.test.ts
  indicators/atr.test.ts
  indicators/supertrend.test.ts
  optimizer/optimizer.test.ts
  optimizer/signalEmitter.test.ts
  trading/engine.test.ts
```

---

## 🧠 Key Design Decisions

1. **Local `binance-client-js`** — Used instead of a custom REST client because it already handles HMAC-SHA256 signing, URL routing, and WebSocket normalization.
2. **Memory Cap** — `Supertrend.trades` is truncated to `tradeWindow × 2` so running 24/7 won't leak memory.
3. **No Polling** — The live loop is entirely WebSocket-driven; REST is only used for warmup and order placement.
4. **Async Init** — `BinanceAdapter.init()` separates synchronous construction from the async `setLeverage` call, avoiding swallowed Promise rejections.
5. **Signal Debouncing** — `SignalEmitter` only emits when the stable trend *changes*, preventing duplicate orders during chop.

---

## ⚠️ Risk Disclaimer

This software is for **educational and research purposes only**. It connects to **Binance Testnet** by default. Before trading live capital:

- Verify behavior extensively on testnet.
- Understand the strategy risk (Supertrend is a trending indicator and performs poorly in ranging markets).
- Adjust `POSITION_SIZE_PCT`, `LEVERAGE`, and `TRADE_WINDOW` to your risk tolerance.
- The authors assume no liability for trading losses.

---

## 📜 License

ISC
