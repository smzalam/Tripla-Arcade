import { addDays } from '@tripla/engine';
import { DEFAULT_ROOM_SETTINGS } from '@tripla/protocol';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../db/client';
import { gameResults } from '../db/schema';
import { IdentityStore } from '../identity/IdentityStore';
import { openTestDatabase, resetDatabase } from '../testing/database';
import { DailyService, type FinishedGame, statsFrom } from './DailyService';

let database: Database;
let now: number;
let daily: DailyService;
let alice: string;
let bob: string;

const NOON_UTC = Date.UTC(2026, 11, 21, 12, 0); // 21 Dec 2026, 12:00 UTC
const TODAY = '2026-12-21';

beforeAll(async () => {
    database = await openTestDatabase();
});
afterAll(async () => {
    await database.close();
});
beforeEach(async () => {
    await resetDatabase(database);
    now = NOON_UTC;
    daily = new DailyService(database.db, pino({ level: 'silent' }), () => now);
    const identity = new IdentityStore(database.db);
    alice = (await identity.createGuest()).userId;
    bob = (await identity.createGuest()).userId;
    await daily.loadUser(alice, 'UTC');
    await daily.loadUser(bob, 'UTC');
});

/** A counted game on `date` that `winner` (or nobody) won, `minutes` long. */
const game = (date: string, winner: 'alice' | 'bob' | null, minutes = 5): FinishedGame => {
    const startedAt = now;
    now += minutes * 60_000;
    return {
        gameType: 'tic-tac-toe',
        mode: 'daily',
        counted: true,
        puzzleDate: date,
        seats: { 0: alice, 1: bob },
        winner: winner === 'alice' ? 0 : winner === 'bob' ? 1 : null,
        forfeitedBy: null,
        settings: DEFAULT_ROOM_SETTINGS,
        startedAt,
        endedAt: now,
    };
};

const play = (date: string, winner: 'alice' | 'bob' | null, minutes = 5) => {
    daily.gameStarted([alice, bob], date, now);
    daily.gameEnded(game(date, winner, minutes));
};

describe('attempts', () => {
    it('a loss or draw uses an attempt; a win ends the day', () => {
        play(TODAY, null);
        expect(daily.progress(alice, TODAY)).toMatchObject({ attemptsUsed: 1, wonAtAttempt: null });
        expect(daily.canPlay(alice, TODAY)).toBe(true);
        expect(daily.nextAttempt(alice, TODAY)).toBe(2);

        play(TODAY, 'alice');
        expect(daily.progress(alice, TODAY)).toMatchObject({ attemptsUsed: 2, wonAtAttempt: 2, winMs: 10 * 60_000 });
        expect(daily.canPlay(alice, TODAY)).toBe(false);
        expect(daily.progress(bob, TODAY)).toMatchObject({ attemptsUsed: 2, wonAtAttempt: null });
        expect(daily.canPlay(bob, TODAY)).toBe(true);
    });

    it('5 attempts without a win end the day too', () => {
        for (let i = 0; i < 5; i++) play(TODAY, null);
        expect(daily.canPlay(alice, TODAY)).toBe(false);
    });

    it('are saved: a fresh service (a server restart) sees them', async () => {
        play(TODAY, 'bob');
        daily.powerUpUsed(alice, TODAY);
        await daily.flush();
        const restarted = new DailyService(database.db, pino({ level: 'silent' }), () => now);
        await restarted.loadUser(alice, 'UTC');
        expect(restarted.progress(alice, TODAY)).toMatchObject({ attemptsUsed: 1, powerUpUsed: true });
        expect(restarted.hasPowerUp(alice, TODAY)).toBe(false);
    });

    it('saves every game, counted or not', async () => {
        play(TODAY, 'alice');
        daily.gameEnded({ ...game(TODAY, null), counted: false, mode: 'practice', puzzleDate: null });
        await daily.flush();
        const rows = await database.db.select({ counted: gameResults.counted }).from(gameResults).orderBy(gameResults.endedAt);
        expect(rows.map((r) => r.counted)).toEqual([true, false]);
    });
});

describe('puzzle dates', () => {
    it('follow the player’s time zone', () => {
        daily.setTimeZone(alice, 'Pacific/Kiritimati'); // UTC+14: already the 22nd
        expect(daily.puzzleDate(alice)).toBe('2026-12-22');
        daily.setTimeZone(alice, 'Pacific/Pago_Pago'); // UTC−11: still the 21st
        expect(daily.puzzleDate(alice)).toBe(TODAY);
    });

    it('never go back to before a day already played', () => {
        daily.setTimeZone(alice, 'Pacific/Kiritimati');
        play('2026-12-22', null);
        daily.setTimeZone(alice, 'Pacific/Pago_Pago');
        expect(daily.puzzleDate(alice)).toBe('2026-12-22');
    });
});

describe('stats', () => {
    it('count days, wins, streaks and the attempt distribution', async () => {
        // Won on the 18th (attempt 1), 19th (attempt 2), missed the 20th, won today (attempt 1).
        play('2026-12-18', 'alice');
        play('2026-12-19', 'bob');
        play('2026-12-19', 'alice');
        play(TODAY, 'alice');
        const stats = await daily.stats(alice, TODAY);
        expect(stats).toEqual({ daysPlayed: 3, daysWon: 3, currentStreak: 1, bestStreak: 2, wonOnAttempt: [2, 1, 0, 0, 0] });
    });

    it('keep the streak going while today is still being played', () => {
        const rows = [
            { date: '2026-12-19', attempts: 1, won: 1 },
            { date: '2026-12-20', attempts: 2, won: 2 },
            { date: TODAY, attempts: 2, won: null },
        ];
        expect(statsFrom(rows, TODAY).currentStreak).toBe(2);
        // ...but running out of attempts today ends it.
        expect(statsFrom([...rows.slice(0, 2), { date: TODAY, attempts: 5, won: null }], TODAY).currentStreak).toBe(0);
        // ...and so does missing yesterday.
        expect(statsFrom(rows.slice(0, 1), TODAY).currentStreak).toBe(0);
    });
});

describe('history', () => {
    it('lists the previous days with the player’s result', async () => {
        play(addDays(TODAY, -1), 'alice');
        const history = await daily.history(alice, TODAY);
        expect(history[0]).toMatchObject({ date: '2026-12-20', number: 354, progress: { wonAtAttempt: 1 } });
        expect(history[1]?.progress).toBeNull();
        expect(history).toHaveLength(14);
    });
});

describe('leaderboard', () => {
    it('ranks the day’s winners by time to win, and finds your own rank', async () => {
        const identity = new IdentityStore(database.db);
        const carol = (await identity.createGuest()).userId;
        await daily.loadUser(carol, 'UTC');

        play(TODAY, 'bob', 3); // bob: 3 minutes
        // carol vs alice: carol wins in 2 minutes (but alice played her first game before that).
        daily.gameStarted([alice, carol], TODAY, now);
        daily.gameEnded({ ...game(TODAY, 'bob', 2), seats: { 0: alice, 1: carol } }); // seat 1 = carol wins
        const board = await daily.leaderboard(TODAY, 0, alice);
        expect(board.entries.map((e) => [e.rank, e.userId === bob ? 'bob' : 'carol', e.winMs])).toEqual([
            [1, 'carol', 2 * 60_000],
            [2, 'bob', 3 * 60_000],
        ]);
        expect(board.total).toBe(2);
        expect(board.me).toBeNull(); // alice hasn't won
        expect(board.final).toBe(false);

        const page2 = await daily.leaderboard(TODAY, 1, bob);
        expect(page2.entries.map((e) => e.rank)).toEqual([2]);
        expect(page2.me).toMatchObject({ rank: 2 });

        now = Date.parse(`${TODAY}T00:00:00Z`) + 37 * 3_600_000;
        expect((await daily.leaderboard(TODAY, 0, alice)).final).toBe(true);
    });
});
