// The database tables. After changing this file, run `pnpm --filter @tripla/server db:generate`
// to write a new SQL migration into apps/server/drizzle/ (and commit it). The server applies
// pending migrations by itself when it starts.
import { sql } from 'drizzle-orm';
import {
    boolean,
    date,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    smallint,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core';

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

/**
 * A player's daily puzzle, one row per player per puzzle day (only days they played a counted game).
 * Streaks and stats are worked out from these rows, so there is nothing else to keep in step.
 */
export const dailyProgress = pgTable(
    'daily_progress',
    {
        userId: uuid('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        /** The player's puzzle day (their local date), YYYY-MM-DD. */
        puzzleDate: date('puzzle_date', { mode: 'string' }).notNull(),
        attemptsUsed: smallint('attempts_used').notNull().default(0),
        /** Which attempt won, or null. */
        wonAtAttempt: smallint('won_at_attempt'),
        /** When their first counted game of the day started (the leaderboard clock starts here). */
        firstStartedAt: timestamp('first_started_at', { withTimezone: true }),
        wonAt: timestamp('won_at', { withTimezone: true }),
        /** wonAt − firstStartedAt in ms: the leaderboard metric (lower is better). */
        winMs: integer('win_ms'),
        powerUpUsed: boolean('power_up_used').notNull().default(false),
    },
    (t) => [
        primaryKey({ columns: [t.userId, t.puzzleDate] }),
        index('daily_progress_leaderboard_idx').on(t.puzzleDate, t.winMs),
    ],
);

/** Every finished game, daily or practice. */
export const gameResults = pgTable(
    'game_results',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        gameType: text('game_type').notNull(),
        mode: text('mode').notNull(), // 'daily' | 'practice'
        /** True if it was a counted daily game. */
        counted: boolean('counted').notNull(),
        puzzleDate: date('puzzle_date', { mode: 'string' }),
        seat0UserId: uuid('seat0_user_id').references(() => users.id, { onDelete: 'set null' }),
        seat1UserId: uuid('seat1_user_id').references(() => users.id, { onDelete: 'set null' }),
        /** 0 or 1, or null for a draw. */
        winnerSeat: smallint('winner_seat'),
        forfeitedBy: smallint('forfeited_by'),
        settings: jsonb('settings').notNull(),
        startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
        endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    },
    (t) => [index('game_results_seat0_idx').on(t.seat0UserId), index('game_results_seat1_idx').on(t.seat1UserId)],
);

export type UserRow = typeof users.$inferSelect;
export type DailyProgressRow = typeof dailyProgress.$inferSelect;
