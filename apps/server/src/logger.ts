import { type Logger, pino } from 'pino';
import type { Config } from './config';

export type { Logger };

/**
 * Structured logs: one JSON object per line in production (easy for log tools to search),
 * pretty coloured lines in development.
 */
export const createLogger = (config: Pick<Config, 'nodeEnv' | 'logLevel'>): Logger =>
    pino({
        level: config.logLevel,
        transport:
            config.nodeEnv === 'development'
                ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
                : undefined,
    });
