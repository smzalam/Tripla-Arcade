import {
    type GameType,
    type PuzzleDate,
    type Seat,
    addDays,
    dateInTimeZone,
    getDailyPuzzle,
    isValidTimeZone,
    puzzleNumber,
} from '@tripla/engine';
import {
    type DailyProgress,
    type HistoryEntry,
    type LeaderboardEntry,
    type LeaderboardResponse,
    MAX_ATTEMPTS,
    type PlayerStats,
    type RoomMode,
    type RoomSettings,
} from '@tripla/protocol';
import { and, asc, count, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { Db } from '../db/client';
import { dailyProgress, gameResults, users } from '../db/schema';

/** What the room manager asks about players' days. All answers come from memory (see loadUser). */
export interface DailyRules {
    /** The player's puzzle day right now: their local date, but never earlier than a day they've played. */
    puzzleDate(userId: string): PuzzleDate;
    /** Still has attempts left on `date`, and hasn't won it. */
    canPlay(userId: string, date: PuzzleDate): boolean;
    /** The number of their next attempt on `date` (1 for the first). */
    nextAttempt(userId: string, date: PuzzleDate): number;
    /** Hasn't used `date`'s power-up yet. */
    hasPowerUp(userId: string, date: PuzzleDate): boolean;
}

export interface FinishedGame {
    readonly gameType: GameType;
    readonly mode: RoomMode;
    readonly counted: boolean;
    readonly puzzleDate: PuzzleDate | null;
    /** userId in each seat. */
    readonly seats: Readonly<Record<Seat, string>>;
    readonly winner: Seat | null;
    readonly forfeitedBy: Seat | null;
    readonly settings: RoomSettings;
    readonly startedAt: number;
    readonly endedAt: number;
}

interface Progress {
    attemptsUsed: number;
    wonAtAttempt: number | null;
    firstStartedAt: number | null;
    wonAt: number | null;
    powerUpUsed: boolean;
}

const emptyProgress = (): Progress => ({
    attemptsUsed: 0,
    wonAtAttempt: null,
    firstStartedAt: null,
    wonAt: null,
    powerUpUsed: false,
});

const winMsOf = (p: Progress): number | null =>
    p.wonAt !== null && p.firstStartedAt !== null ? Math.max(0, p.wonAt - p.firstStartedAt) : null;

export const isDayOver = (p: Pick<DailyProgress, 'attemptsUsed' | 'wonAtAttempt'>): boolean =>
    p.wonAtAttempt !== null || p.attemptsUsed >= MAX_ATTEMPTS;

/** How many past days the history shows. */
const HISTORY_DAYS = 14;
/** Leaderboard page size. */
export const LEADERBOARD_PAGE = 50;

/**
 * Daily progress: attempts, wins, power-ups, streaks, stats, history and the leaderboard.
 *
 * The room manager needs answers instantly (it isn't async), so each connected player's recent
 * days are loaded into memory when they connect (`loadUser`), changed in memory, and written to
 * the database in the background, in order. This is fine with one server process; with several,
 * the memory copy would have to move to something shared (see TODO Phase 13).
 */
export class DailyService implements DailyRules {
    /** "userId|date" → progress, for loaded users. */
    private readonly progressCache = new Map<string, Progress>();
    /** The latest puzzle day each loaded user has played (their date can't go back before it). */
    private readonly latestDate = new Map<string, PuzzleDate>();
    private readonly timeZones = new Map<string, string>();
    private writes: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly db: Db,
        private readonly logger: Logger,
        private readonly now: () => number = Date.now,
    ) {}

    /* -------------------------- Loading and dates -------------------------- */

    /** Loads a player's recent days into memory. Call when they connect. */
    async loadUser(userId: string, timeZone?: string): Promise<void> {
        if (timeZone !== undefined) this.setTimeZone(userId, timeZone);
        await this.flush();
        const since = addDays(dateInTimeZone(this.now(), 'UTC'), -2);
        const rows = await this.db
            .select()
            .from(dailyProgress)
            .where(and(eq(dailyProgress.userId, userId), gte(dailyProgress.puzzleDate, since)));
        for (const row of rows) {
            // Once a day is in memory, memory is the newest copy (the database catches up behind it).
            if (this.progressCache.has(key(userId, row.puzzleDate))) continue;
            this.progressCache.set(key(userId, row.puzzleDate), {
                attemptsUsed: row.attemptsUsed,
                wonAtAttempt: row.wonAtAttempt,
                firstStartedAt: row.firstStartedAt?.getTime() ?? null,
                wonAt: row.wonAt?.getTime() ?? null,
                powerUpUsed: row.powerUpUsed,
            });
        }
        const [latest] = await this.db
            .select({ date: dailyProgress.puzzleDate })
            .from(dailyProgress)
            .where(eq(dailyProgress.userId, userId))
            .orderBy(desc(dailyProgress.puzzleDate))
            .limit(1);
        if (latest) this.noteDate(userId, latest.date);
    }

    setTimeZone(userId: string, timeZone: string): void {
        if (isValidTimeZone(timeZone)) this.timeZones.set(userId, timeZone);
    }

    /** The puzzle day for a time zone, for someone not connected (HTTP requests). */
    dateFor(userId: string, timeZone: string | undefined): PuzzleDate {
        if (timeZone !== undefined) this.setTimeZone(userId, timeZone);
        return this.puzzleDate(userId);
    }

    puzzleDate(userId: string): PuzzleDate {
        const local = dateInTimeZone(this.now(), this.timeZones.get(userId) ?? 'UTC');
        const latest = this.latestDate.get(userId);
        return latest !== undefined && latest > local ? latest : local;
    }

    /* ---------------------------- DailyRules ---------------------------- */

    canPlay(userId: string, date: PuzzleDate): boolean {
        return !isDayOver(this.progress(userId, date));
    }

    nextAttempt(userId: string, date: PuzzleDate): number {
        return this.progress(userId, date).attemptsUsed + 1;
    }

    hasPowerUp(userId: string, date: PuzzleDate): boolean {
        return !this.progress(userId, date).powerUpUsed;
    }

    /* ------------------------------ Changes ----------------------------- */

    /** A counted game started: the leaderboard clock starts with a player's first one of the day. */
    gameStarted(userIds: readonly string[], date: PuzzleDate, at: number): void {
        for (const userId of userIds) {
            const p = this.progressFor(userId, date);
            if (p.firstStartedAt === null) {
                p.firstStartedAt = at;
                this.save(userId, date);
            }
        }
    }

    powerUpUsed(userId: string, date: PuzzleDate): void {
        this.progressFor(userId, date).powerUpUsed = true;
        this.save(userId, date);
    }

    /** A game ended: records it, and for counted games uses an attempt (and maybe wins the day). */
    gameEnded(game: FinishedGame): void {
        if (game.counted && game.puzzleDate !== null) {
            for (const seat of [0, 1] as const) {
                const userId = game.seats[seat];
                const p = this.progressFor(userId, game.puzzleDate);
                if (isDayOver(p)) continue; // can't happen (checked at start), but never count twice
                p.attemptsUsed += 1;
                if (game.winner === seat) {
                    p.wonAtAttempt = p.attemptsUsed;
                    p.wonAt = game.endedAt;
                }
                this.save(userId, game.puzzleDate);
            }
        }
        this.enqueue(() =>
            this.db.insert(gameResults).values({
                gameType: game.gameType,
                mode: game.mode,
                counted: game.counted,
                puzzleDate: game.puzzleDate,
                seat0UserId: game.seats[0],
                seat1UserId: game.seats[1],
                winnerSeat: game.winner,
                forfeitedBy: game.forfeitedBy,
                settings: game.settings,
                startedAt: new Date(game.startedAt),
                endedAt: new Date(game.endedAt),
            }),
        );
    }

    /** Resolves once every change so far is in the database. */
    async flush(): Promise<void> {
        await this.writes;
    }

    /* ------------------------------ Reading ------------------------------ */

    /** A player's progress on a day (from memory: they must be loaded). */
    progress(userId: string, date: PuzzleDate): DailyProgress {
        const p = this.progressCache.get(key(userId, date)) ?? emptyProgress();
        return {
            date,
            attemptsUsed: p.attemptsUsed,
            wonAtAttempt: p.wonAtAttempt,
            winMs: winMsOf(p),
            powerUpUsed: p.powerUpUsed,
        };
    }

    async stats(userId: string, today: PuzzleDate): Promise<PlayerStats> {
        await this.flush();
        const rows = await this.db
            .select({ date: dailyProgress.puzzleDate, attempts: dailyProgress.attemptsUsed, won: dailyProgress.wonAtAttempt })
            .from(dailyProgress)
            .where(and(eq(dailyProgress.userId, userId), sql`${dailyProgress.attemptsUsed} > 0`))
            .orderBy(asc(dailyProgress.puzzleDate));
        return statsFrom(rows, today);
    }

    async history(userId: string, today: PuzzleDate): Promise<HistoryEntry[]> {
        await this.flush();
        const from = addDays(today, -HISTORY_DAYS);
        const rows = await this.db
            .select()
            .from(dailyProgress)
            .where(and(eq(dailyProgress.userId, userId), gte(dailyProgress.puzzleDate, from)));
        const byDate = new Map(rows.map((r) => [r.puzzleDate, r]));
        const entries: HistoryEntry[] = [];
        for (let i = 1; i <= HISTORY_DAYS; i++) {
            const date = addDays(today, -i);
            if (puzzleNumber(date) < 1) break;
            const puzzle = getDailyPuzzle(date);
            const row = byDate.get(date);
            entries.push({
                date,
                number: puzzle.number,
                gameType: puzzle.game.gameType,
                name: puzzle.name,
                progress: row
                    ? {
                          date,
                          attemptsUsed: row.attemptsUsed,
                          wonAtAttempt: row.wonAtAttempt,
                          winMs: row.winMs,
                          powerUpUsed: row.powerUpUsed,
                      }
                    : null,
            });
        }
        return entries;
    }

    async leaderboard(date: PuzzleDate, offset: number, userId: string): Promise<LeaderboardResponse> {
        await this.flush();
        const won = and(eq(dailyProgress.puzzleDate, date), isNotNull(dailyProgress.winMs));
        // Fastest first; ties go to fewer attempts, then to whoever won first.
        const order = [asc(dailyProgress.winMs), asc(dailyProgress.wonAtAttempt), asc(dailyProgress.wonAt)];
        const rows = await this.db
            .select({
                userId: dailyProgress.userId,
                nickname: users.nickname,
                wonAtAttempt: dailyProgress.wonAtAttempt,
                winMs: dailyProgress.winMs,
            })
            .from(dailyProgress)
            .innerJoin(users, eq(users.id, dailyProgress.userId))
            .where(won)
            .orderBy(...order)
            .limit(LEADERBOARD_PAGE)
            .offset(offset);
        const [{ total } = { total: 0 }] = await this.db.select({ total: count() }).from(dailyProgress).where(won);

        const toEntry = (r: (typeof rows)[number], rank: number): LeaderboardEntry => ({
            rank,
            userId: r.userId,
            nickname: r.nickname,
            wonAtAttempt: r.wonAtAttempt ?? 0,
            winMs: r.winMs ?? 0,
        });
        const entries = rows.map((r, i) => toEntry(r, offset + i + 1));

        let me = entries.find((e) => e.userId === userId) ?? null;
        if (!me) {
            const [mine] = await this.db
                .select({
                    userId: dailyProgress.userId,
                    nickname: users.nickname,
                    wonAtAttempt: dailyProgress.wonAtAttempt,
                    winMs: dailyProgress.winMs,
                    wonAt: dailyProgress.wonAt,
                })
                .from(dailyProgress)
                .innerJoin(users, eq(users.id, dailyProgress.userId))
                .where(and(won, eq(dailyProgress.userId, userId)));
            if (mine) {
                const [{ ahead } = { ahead: 0 }] = await this.db
                    .select({ ahead: count() })
                    .from(dailyProgress)
                    .where(
                        and(
                            won,
                            sql`(${dailyProgress.winMs}, ${dailyProgress.wonAtAttempt}, ${dailyProgress.wonAt}) < (${mine.winMs}, ${mine.wonAtAttempt}, ${mine.wonAt})`,
                        ),
                    );
                me = toEntry(mine, ahead + 1);
            }
        }

        const puzzle = getDailyPuzzle(date);
        // The last time zones (UTC−12) finish a date 36 hours after it starts in UTC.
        const final = this.now() >= Date.parse(`${date}T00:00:00Z`) + 36 * 3_600_000;
        return { date, number: puzzle.number, gameType: puzzle.game.gameType, entries, total, offset, me, final };
    }

    /* ------------------------------ Helpers ------------------------------ */

    private progressFor(userId: string, date: PuzzleDate): Progress {
        const k = key(userId, date);
        let p = this.progressCache.get(k);
        if (!p) {
            p = emptyProgress();
            this.progressCache.set(k, p);
        }
        this.noteDate(userId, date);
        return p;
    }

    private noteDate(userId: string, date: PuzzleDate): void {
        const latest = this.latestDate.get(userId);
        if (latest === undefined || date > latest) this.latestDate.set(userId, date);
    }

    /** Writes a player's day to the database (after any earlier writes). */
    private save(userId: string, date: PuzzleDate): void {
        const p = { ...this.progressFor(userId, date) };
        const values = {
            attemptsUsed: p.attemptsUsed,
            wonAtAttempt: p.wonAtAttempt,
            firstStartedAt: p.firstStartedAt === null ? null : new Date(p.firstStartedAt),
            wonAt: p.wonAt === null ? null : new Date(p.wonAt),
            winMs: winMsOf(p),
            powerUpUsed: p.powerUpUsed,
        };
        this.enqueue(() =>
            this.db
                .insert(dailyProgress)
                .values({ userId, puzzleDate: date, ...values })
                .onConflictDoUpdate({ target: [dailyProgress.userId, dailyProgress.puzzleDate], set: values }),
        );
    }

    private enqueue(write: () => PromiseLike<unknown>): void {
        this.writes = this.writes.then(write).catch((err: unknown) => {
            this.logger.error({ err }, 'saving daily progress failed');
        });
    }
}

const key = (userId: string, date: PuzzleDate) => `${userId}|${date}`;

/** Stats from a player's days (oldest first). Exported for tests. */
export const statsFrom = (
    rows: readonly { date: PuzzleDate; attempts: number; won: number | null }[],
    today: PuzzleDate,
): PlayerStats => {
    const wonOnAttempt = Array<number>(MAX_ATTEMPTS).fill(0);
    let bestStreak = 0;
    let run = 0;
    let previousWin: PuzzleDate | null = null;
    for (const row of rows) {
        if (row.won !== null) {
            wonOnAttempt[row.won - 1] = (wonOnAttempt[row.won - 1] ?? 0) + 1;
            run = previousWin !== null && addDays(previousWin, 1) === row.date ? run + 1 : 1;
            previousWin = row.date;
            bestStreak = Math.max(bestStreak, run);
        }
    }

    // The current streak runs up to today if today is won, or up to yesterday while today is
    // still being played. Running out of attempts today ends it.
    const byDate = new Map(rows.map((r) => [r.date, r]));
    const todayRow = byDate.get(today);
    let currentStreak = 0;
    if (!(todayRow && todayRow.won === null && todayRow.attempts >= MAX_ATTEMPTS)) {
        let day = todayRow?.won != null ? today : addDays(today, -1);
        while (byDate.get(day)?.won != null) {
            currentStreak++;
            day = addDays(day, -1);
        }
    }

    const daysWon = rows.filter((r) => r.won !== null).length;
    return { daysPlayed: rows.length, daysWon, currentStreak, bestStreak, wonOnAttempt };
};
