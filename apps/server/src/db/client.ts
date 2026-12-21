import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import pg from 'pg';
import * as schema from './schema';

/** A database handle that works the same whether it's PGlite or a real Postgres server. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface Database {
    readonly db: Db;
    readonly kind: 'pglite' | 'postgres';
    /** Applies any SQL migrations in apps/server/drizzle/ that haven't run yet. */
    migrate(): Promise<void>;
    close(): Promise<void>;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Opens the database named by DATABASE_URL:
 * - `postgres://...` / `postgresql://...`: a real Postgres server (production, e.g. Neon)
 * - `pglite:memory`: Postgres running inside this process, gone when it exits (tests)
 * - `pglite:<folder>`: Postgres inside this process, saved in that folder (local development)
 */
export const openDatabase = (url: string): Database => {
    if (url.startsWith('pglite:')) {
        const location = url.slice('pglite:'.length);
        if (location !== 'memory') mkdirSync(location, { recursive: true }); // PGlite won't create parent folders
        const client = location === 'memory' ? new PGlite() : new PGlite(location);
        const db = drizzlePglite({ client, schema });
        return {
            db,
            kind: 'pglite',
            migrate: () => migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER }),
            close: () => client.close(),
        };
    }

    const pool = new pg.Pool({ connectionString: url });
    const db = drizzlePg({ client: pool, schema });
    return {
        db,
        kind: 'postgres',
        migrate: () => migratePg(db, { migrationsFolder: MIGRATIONS_FOLDER }),
        close: () => pool.end(),
    };
};
