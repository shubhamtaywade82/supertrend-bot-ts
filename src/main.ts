import { BinanceAdapter } from './exchange/binanceAdapter';
import { TradingEngine } from './trading/engine';

async function main() {
  const exchange = new BinanceAdapter();
  await exchange.init();
  const engine = new TradingEngine(exchange);

  await engine.warmup();
  engine.start();

  process.on('SIGINT', () => {
    console.log('Received SIGINT, shutting down...');
    engine.stop();
    process.exit(0);
  });
}

main().catch(console.error);