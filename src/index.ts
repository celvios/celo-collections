import { config } from './config';
import { startGRPCServer } from './grpc';
import { startReminderWorker } from './workers/reminder';
import logger from './utils/logger';
import pool from './utils/db';

const start = async () => {
  try {
    await pool.query('SELECT 1');
    logger.info('Database connected');
  } catch (err) {
    logger.error('Database connection failed:', err);
    process.exit(1);
  }
  startGRPCServer(config.grpcPort);
  startReminderWorker();
  logger.info('Celo Collections Service started');
};

process.on('unhandledRejection', (err) => { logger.error('Unhandled:', err); process.exit(1); });
start();
