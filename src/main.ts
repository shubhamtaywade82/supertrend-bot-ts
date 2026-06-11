import { logger } from './logger';
import { BinanceAdapter } from './exchange/binanceAdapter';
import { TradingEngine } from './trading/engine';

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  logger.fatal({ reason }, 'Unhandled rejection');
  process.exit(1);
});

async function main() {
  logger.info('Bot starting...');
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