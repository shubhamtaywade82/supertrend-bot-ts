# Supertrend Bot — Setup, Usage & Troubleshooting Guide

## Table of Contents
1. [What This Bot Does](#what-this-bot-does)
2. [Core Capabilities](#core-capabilities)
3. [Step-by-Step Setup](#step-by-step-setup)
4. [Running the Bot](#running-the-bot)
5. [Monitoring & Logs](#monitoring--logs)
6. [Configuration Reference](#configuration-reference)
7. [Architecture Overview](#architecture-overview)
8. [Going Live](#going-live-)
9. [Troubleshooting](#troubleshooting)
10. [Risk & Disclaimers](#risk--disclaimers)

---

## What This Bot Does

This is a **Supertrend Parameter Sensitivity 3D Optimizer** — a sophisticated take on the classic Supertrend indicator.

Instead of using a *single* `(ATR length, multiplier)` setting (e.g., ATR=10, mult=3), the bot runs a **10 × 10 grid** of 100 different Supertrend configurations simultaneously.

For every closed candle, it:

1. **Computes ATR** for each of the 10 ATR periods (5, 6, 7, 8 … 14)
2. **Updates 100 Supertrend states** — one for every `(length × multiplier)` combination
3. **Scores each combination** based on its recent trade performance (`TRADE_WINDOW` trades, configurable)
4. **Picks the "stable region"** — the parameter combination whose 3×3 neighborhood has the most consistent (not spiky) performance. It uses: `score = avg − 1.5 × stdDev`

This avoids curve-fitting to a lucky peak. It favours *robust* parameters over a local optimum.

---

## Core Capabilities

| Feature | Description |
|---|---|
| **Auto-position sizing** | Calculates lot size as `equity × POSITION_SIZE_PCT × leverage ÷ price` automatically |
| **Opposite-position close** | Before opening LONG, it closes any SHORT first (and vice versa) |
| **AVOID mode** | Flattens position when the optimizer becomes uncertain |
| **Memory-safe** | Trade history capped at `TRADE_WINDOW × 2` per parameter — no memory leaks over long runs |
| **Graceful shutdown** | `Ctrl+C` closes WebSocket, cancels timers, exits cleanly |
| **Testnet-first** | Defaults to Binance Futures Testnet — zero risk while testing |
| **Structured logging** | Pino JSON logs with levels: `debug` → `info` → `warn` → `error` → `fatal` |
| **Event-driven execution** | Only trades when the stable signal *changes*, not on every tick |
| **Full test coverage** | 63+ unit tests covering every module |

---

## Step-by-Step Setup

### 1. Prerequisites
- Node.js ≥ 18
- A Binance account (for Testnet API keys)
- The local `binance-client-js` library adjacent to this project (already present in `../binance-client-js`)

### 2. Install Dependencies
```bash
cd /home/nemesis/project/trading-workspace/supertrend-bot-ts
npm install
```

### 3. Get Binance Testnet API Keys
1. Go to **[testnet.binancefuture.com](https://testnet.binancefuture.com)**
2. Create or log into a **testnet** account
3. Generate an **API Key** and **Secret Key**

### 4. Configure Environment
```bash
cp .env.example .env
```

Edit `.env` and paste your keys:
```env
BINANCE_API_KEY=your_testnet_key_here
BINANCE_SECRET_KEY=your_testnet_secret_here
# Keep everything else at defaults for first run
TESTNET=true
```

### 5. Verify Installation
```bash
npm run build   # Must compile with zero errors
npm test        # All tests must pass
```

---

## Running the Bot

```bash
npm start
```

### What Happens on Startup
```
[info] Bot starting...
[info] Warming up with 500 candles...
[info] Warm-up complete.
[info] Trading engine started. Listening for candles...
```

**Warmup Phase** — The bot fetches the last `WARMUP_CANDLES` historical 5m candles via REST to prime the optimizer. No orders are placed during warmup.

**Live Phase** — The bot opens a WebSocket to Binance and waits for *closed* candles. For each closed candle:
1. Optimizer updates all 100 states
2. If the stable trend changed, a `signal` event fires
3. Engine handles the signal → close position → open new position

---

## Monitoring & Logs

Set `LOG_LEVEL` in `.env`:

| Level | What You See |
|---|---|
| `debug` | Every candle close, ATR updates, performance matrix internals |
| `info` | Signal events, order placement, position changes, engine lifecycle |
| `warn` | Zero-quantity skips, no-position-to-close warnings |
| `error` | API failures, order rejects, caught exceptions |
| `fatal` | Uncaught exceptions / unhandled rejections |

### Example Log Output (info)
```
[info] Signal received { signal: "SHORT" }
[info] Creating order { pair: "B-BTC_USDT", side: "SELL", type: "MARKET", quantity: 0.123 }
[info] Position opened { side: "SHORT" }
```

### Example Log Output (debug)
```
[debug] Processing closed candle { open: 104200, high: 104500, low: 104100, close: 104450 }
[debug] Stable region selected { i: 3, j: 5, score: 47.2 }
[info]  Signal received { signal: "LONG" }
```

---

## Configuration Reference

| Variable | Default | Description | When to Change |
|---|---|---|---|
| `SYMBOL` | `BTCUSDT` | Trading symbol | Switch to ETHUSDT, SOLUSDT, etc. |
| `PAIR` | `B-BTC_USDT` | CoinDCX-style pair for `binance-client-js` | Must match `SYMBOL` format |
| `INTERVAL` | `5m` | Candle interval | `1m`, `15m`, `1h`, `4h`, `1d` |
| `LEVERAGE` | `1` | Futures leverage | ⚠️ Higher = more risk |
| `POSITION_SIZE_PCT` | `0.01` (1%) | Capital allocation per trade | Adjust risk appetite |
| `METRIC` | `win_rate` | Optimization scoring metric | `net_profit`, `profit_factor`, `average_trade` |
| `TRADE_WINDOW` | `150` | Rolling trade count for scoring | larger = more stable, slower to adapt |
| `LENGTH_START` | `5` | Min ATR period in grid | Lower = more sensitive |
| `LENGTH_STEP` | `1` | ATR period step | Finer = denser grid |
| `MULT_START` | `1.0` | Min Supertrend multiplier | Lower = tighter bands |
| `MULT_STEP` | `0.1` | Multiplier step | Finer = denser grid |
| `GRID_SIZE` | `10` | Grid dimension (10×10 = 100 states) | `5` = lighter CPU, `20` = finer search |
| `WARMUP_CANDLES` | `500` | Historical candles on startup | More = better optimizer priming |
| `TESTNET` | `true` | Use testnet | Set `false` for live trading |
| `LOG_LEVEL` | `info` | Verbosity | `debug` for diagnostics |

---

## Architecture Overview

```
Binance Futures (Testnet)
    WebSocket kline stream (closed candles)
            ↓
┌──────────────────────────────────┐
│  TradingEngine.start()            │
│  Parses raw WS → Candle object   │
└────────────┬─────────────────────┘
             ↓
┌──────────────────────────────────┐
│  SignalEmitter.update(candle)    │
│  ├─ ATR[0..9].update()           │
│  ├─ Optimizer.update()           │
│  │    └─ 100 Supertrend states   │
│  │    └─ stableRegion()          │
│  └─ currentStableTrend()         │
│       → LONG / SHORT / AVOID     │
└────────────┬─────────────────────┘
             ↓ (only on change)
┌──────────────────────────────────┐
│  TradingEngine.handleSignal()    │
│  ├─ close opposite position     │
│  └─ place market order           │
└──────────────────────────────────┘
```

### Key Modules

| Module | Role |
|---|---|
| `config.ts` | Centralised, env-driven, NaN-safe configuration |
| `exchange/binanceAdapter.ts` | Typed wrapper around `binance-client-js` (REST + WS) |
| `indicators/atr.ts` | Wilder's smoothed RMA Average True Range |
| `indicators/supertrend.ts` | State machine with memory-capped trade history |
| `optimizer/optimizer.ts` | 10×10 grid + stability scoring |
| `optimizer/signalEmitter.ts` | EventEmitter bridge: candle → signal |
| `trading/engine.ts` | Orchestrates warmup, WS, signals, orders |
| `logger.ts` | Pino structured logger (JSON) |

---

## Going Live ⚠️

**Do this only after extensive testnet validation.**

1. **Switch to live API:**
   ```env
   TESTNET=false
   BINANCE_API_KEY=your_live_key
   BINANCE_SECRET_KEY=your_live_secret
   ```
2. **Ensure permissions:** Your Binance API key must have **Futures trading** enabled
3. **Fund your wallet:** Transfer USDT to your USDⓈ-M Futures wallet
4. **Start conservative:**
   ```env
   LEVERAGE=1
   POSITION_SIZE_PCT=0.01
   ```
5. **Run in debug mode first:**
   ```env
   LOG_LEVEL=debug
   ```
   Inspect 20–30 signals manually before trusting automation.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `API Key/Secret required` | `.env` not filled or keys missing | Add real keys to `.env` |
| `Cannot find module 'axios'` | `../binance-client-js` deps not installed | `cd ../binance-client-js && npm install` |
| `Zero quantity calculated, skipping order` | Testnet wallet has $0 balance | Fund testnet wallet with USDT |
| Signals fire too frequently | Chop market / short trade window | Increase `TRADE_WINDOW` or use a larger `INTERVAL` |
| No signals at all | Not enough warmup or ATR not ready | Increase `WARMUP_CANDLES` (must exceed max ATR period, default max = 14) |
| `BinanceError: -2019` | Leverage too high for symbol | Lower `LEVERAGE` in `.env` |
| `Order error: { ... }` | API rate limit or bad quantity | Check logs, verify `SYMBOL` matches your testnet pair |
| Old `.env` values leak into tests | Real `.env` file conflicts with test defaults | Tests mock `dotenv`; ensure you run `npm test` in a clean shell |

---

## Risk & Disclaimers

1. **Supertrend is a lagging indicator.** It performs well in strong directional moves, loses money in sideways / choppy markets.
2. **No built-in stop-loss.** The bot exits only on signal flips. For production, consider adding a trailing stop or hard stop.
3. **Past performance ≠ future results.** The optimizer picks the best-performing parameters *historically*; markets can shift.
4. **Test thoroughly.** Run weeks on testnet before risking real capital.
5. **No warranty.** This software is provided as-is for educational and research purposes.

---

*For the full API reference, see `src/index.ts` exports. For the architecture spec, see `.kimchi/docs/plan.md`.*
