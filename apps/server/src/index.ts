// Entry point: reads the environment, starts the server, and shuts it down cleanly.
import { createApp } from './app';
import { ConfigError, loadConfig } from './config';
import { createLogger } from './logger';

let config;
try {
    config = loadConfig();
} catch (err) {
    if (err instanceof ConfigError) {
        console.error(err.message);
        process.exit(1);
    }
    throw err;
}

const logger = createLogger(config);
const app = createApp({ config, logger });

app.httpServer.listen(config.port, () => {
    logger.info(
        { port: config.port, allowedOrigins: config.allowedOrigins, env: config.nodeEnv },
        `Server listening on http://localhost:${config.port}`,
    );
});

const shutdown = async (signal: string) => {
    logger.info({ signal }, 'shutting down');
    await app.close();
    process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
