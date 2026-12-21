// The database tables. After changing this file, run `pnpm --filter @tripla/server db:generate`
// to write a new SQL migration into apps/server/drizzle/ (and commit it). The server applies
// pending migrations by itself when it starts.
//
// Tables for daily progress, streaks and game results are added in the phases that use them.
import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** Everyone who has played: guests too (no username or password) so their progress is kept. */
export const users = pgTable(
    'users',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        nickname: text('nickname').notNull(),
        /** Null for guests. Unique regardless of case ("Alice" and "alice" are the same name). */
        username: text('username'),
        /** argon2id hash, null for guests. */
        passwordHash: text('password_hash'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (t) => [uniqueIndex('users_username_lower_key').on(sql`lower(${t.username})`)],
);

/**
 * One row per signed-in browser. The browser's cookie holds a random token; only its
 * SHA-256 hash is stored here, so a leaked database can't be used to sign in.
 */
export const sessions = pgTable(
    'sessions',
    {
        tokenHash: text('token_hash').primaryKey(),
        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    },
    (t) => [index('sessions_user_id_idx').on(t.userId)],
);

export type UserRow = typeof users.$inferSelect;
