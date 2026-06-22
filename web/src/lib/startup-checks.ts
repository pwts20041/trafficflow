import { assertStorageConfigured, isProduction } from '@/lib/env';
import { logger } from '@/lib/logger';

let checked = false;

/** Run once at app boot — fails fast on unsafe production config. */
export function runStartupChecks() {
  if (checked) return;
  checked = true;

  assertStorageConfigured();

  if (isProduction()) {
    if (process.env.ALLOW_SIMULATION_COUNTS === 'true') {
      throw new Error('ALLOW_SIMULATION_COUNTS must be false in production');
    }
    if (process.env.SEED_DEMO === 'true') {
      throw new Error('SEED_DEMO must be false in production');
    }
    if (process.env.ENABLE_DEMO_FEATURES === 'true') {
      logger.warn('ENABLE_DEMO_FEATURES is enabled in production');
    }
    if (!process.env.AI_SERVICE_API_KEY) {
      throw new Error('AI_SERVICE_API_KEY is required in production');
    }
  }

  logger.info('startup_checks_passed', { nodeEnv: process.env.NODE_ENV });
}
