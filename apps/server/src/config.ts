import { z } from 'zod';

const DEFAULT_DEV_DATABASE = 'pglite:.data/pglite';

/** Environment variables the server reads (see .env.example). Checked once at startup. */
const EnvSchema = z
    .object({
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
        DATABASE_URL: z
            .string()
            .trim()
            .refine(
                (url) => /^(postgres(ql)?:\/\/|pglite:.+)/.test(url),
                'must start with postgres://, postgresql:// or pglite: (e.g. pglite:.data/pglite)',
            )
            .optional(),
        TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
        LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    })
    .superRefine((env, ctx) => {
        if (env.NODE_ENV === 'production' && !env.DATABASE_URL?.startsWith('postgres')) {
            ctx.addIssue({
                code: 'custom',
                path: ['DATABASE_URL'],
                message: 'must be a postgres:// URL in production (PGlite is for development only)',
            });
        }
    });

export interface RateLimit {
    readonly windowMs: number;
    /** Requests allowed per IP address in each window. */
    readonly limit: number;
}

export interface Config {
    readonly nodeEnv: 'development' | 'production' | 'test';
    readonly port: number;
    readonly allowedOrigins: readonly string[];
    readonly databaseUrl: string;
    /**
     * How many proxies sit in front of the server (0 = none). Hosts like Render add one;
     * it must be right, or every player looks like the same IP address to the rate limiter.
     */
    readonly trustProxy: number;
    readonly logLevel: string;
    /** How long a disconnected player has to come back before they forfeit / leave. */
    readonly reconnectGraceMs: number;
    /** Rooms with no activity for this long are closed. */
    readonly idleRoomMs: number;
    /** How often to look for idle rooms. */
    readonly sweepIntervalMs: number;
    /** Signing up and logging in (guards against password guessing). */
    readonly authRateLimit: RateLimit;
    /** Starting sessions (guards against creating guests in bulk). */
    readonly sessionRateLimit: RateLimit;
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
        databaseUrl: e.DATABASE_URL ?? DEFAULT_DEV_DATABASE,
        trustProxy: e.TRUST_PROXY,
        logLevel: e.LOG_LEVEL,
        reconnectGraceMs: 30_000,
        idleRoomMs: 30 * 60_000,
        sweepIntervalMs: 60_000,
        authRateLimit: { windowMs: 15 * 60_000, limit: 10 },
        sessionRateLimit: { windowMs: 60_000, limit: 30 },
    };
};
