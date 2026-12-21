import { sql } from 'drizzle-orm';
import { type Database, openDatabase } from '../db/client';

/**
 * A migrated in-memory database for tests. Starting one takes a moment, so open it once per
 * test file (beforeAll) and empty it between tests with `resetDatabase`.
 */
export const openTestDatabase = async (): Promise<Database> => {
    const database = openDatabase('pglite:memory');
    await database.migrate();
    return database;
};

/** Deletes every row (sessions go with their users). */
export const resetDatabase = async ({ db }: Database): Promise<void> => {
    await db.execute(sql`TRUNCATE users, game_results CASCADE`);
};
