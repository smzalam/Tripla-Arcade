import { z } from 'zod';

/** Environment variables the server reads (see .env.example). Checked once at startup. */
const EnvSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(0).max(65535).default(3001),
    ALLOWED_ORIGINS: z
        .string({ error: 'is required, e.g. ALLOWED_ORIGINS=http://localhost:5173' })
        .transform((value) =>
            value
                .split(',')
                .map((origin) => origin.trim())
                .filter(Boolean),
        )
        .refine((origins) => origins.length > 0, 'must list at least one origin')
        .refine(
            (origins) => origins.every((origin) => !origin.endsWith('/')),
            'origins must not end with "/" (browsers send them without it)',
        ),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export interface Config {
    readonly nodeEnv: 'development' | 'production' | 'test';
    readonly port: number;
    readonly allowedOrigins: readonly string[];
    readonly logLevel: string;
    /** How long a disconnected player has to come back before they forfeit / leave. */
    readonly reconnectGraceMs: number;
    /** Rooms with no activity for this long are closed. */
    readonly idleRoomMs: number;
    /** How often to look for idle rooms. */
    readonly sweepIntervalMs: number;
}

export class ConfigError extends Error {
    override name = 'ConfigError';
}

export const loadConfig = (env: Record<string, string | undefined> = process.env): Config => {
    const parsed = EnvSchema.safeParse(env);
    if (!parsed.success) {
        throw new ConfigError(`Invalid environment variables:\n${z.prettifyError(parsed.error)}`);
    }
    const e = parsed.data;
    return {
        nodeEnv: e.NODE_ENV,
        port: e.PORT,
        allowedOrigins: e.ALLOWED_ORIGINS,
        logLevel: e.LOG_LEVEL,
        reconnectGraceMs: 30_000,
        idleRoomMs: 30 * 60_000,
        sweepIntervalMs: 60_000,
    };
};
