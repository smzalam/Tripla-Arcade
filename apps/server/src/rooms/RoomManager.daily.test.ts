import { type AnyGameState, type PuzzleDate, type TicTacToeState, getDailyPuzzle, getGame } from '@tripla/engine';
import { MAX_ATTEMPTS, ROOM_CODE_ALPHABET } from '@tripla/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyRules, FinishedGame } from '../daily/DailyService';
import { type Room, RoomManager } from './RoomManager';

const ALICE = { userId: 'alice', nickname: 'Brave Falcon' };
const BOB = { userId: 'bob', nickname: 'Quiet Otter' };
const TODAY = '2026-12-21';

/** A stand-in for DailyService: progress kept in plain objects. */
class FakeDaily implements DailyRules {
    dates: Record<string, PuzzleDate> = {};
    attempts: Record<string, number> = {};
    won: Record<string, boolean> = {};
    powerUpUsed: Record<string, boolean> = {};
    puzzleDate = (userId: string) => this.dates[userId] ?? TODAY;
    canPlay = (userId: string) => !this.won[userId] && (this.attempts[userId] ?? 0) < MAX_ATTEMPTS;
    nextAttempt = (userId: string) => (this.attempts[userId] ?? 0) + 1;
    hasPowerUp = (userId: string) => !this.powerUpUsed[userId];
}

let manager: RoomManager;
let daily: FakeDaily;
let ended: FinishedGame[];
let started: { userIds: readonly string[]; date: string }[];
let powerUps: string[];
let codeCounter: number;

beforeEach(() => {
    vi.useFakeTimers();
    daily = new FakeDaily();
    ended = [];
    started = [];
    powerUps = [];
    codeCounter = 0;
    manager = new RoomManager({
        reconnectGraceMs: 30_000,
        idleRoomMs: 60_000,
        onChange: () => {},
        onClose: () => {},
        daily,
        onCountedGameStart: (userIds, date) => started.push({ userIds, date }),
        onPowerUpUsed: (userId) => powerUps.push(userId),
        onGameEnd: (game) => {
            ended.push(game);
            // Like DailyService: a counted game uses an attempt.
            if (!game.counted) return;
            for (const id of Object.values(game.seats)) daily.attempts[id] = (daily.attempts[id] ?? 0) + 1;
            if (game.winner !== null) daily.won[game.seats[game.winner]] = true;
        },
        random: () => 0, // timed-out turns take the first legal move
        newCode: () => `ABCDE${ROOM_CODE_ALPHABET[codeCounter++ % ROOM_CODE_ALPHABET.length]}`,
    });
});

afterEach(() => {
    vi.useRealTimers();
});

const dailyRoom = (): Room => {
    const created = manager.create(ALICE, { mode: 'daily' });
    if (!created.ok) throw new Error('create failed');
    manager.join(BOB, created.room.code);
    return created.room;
};

/** A puzzle day whose game is turn-based (not the typing race). */
const turnBasedDay = (): PuzzleDate => {
    for (let i = 0; ; i++) {
        const d = new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10);
        if (!getGame(getDailyPuzzle(d).game.gameType).realTime) return d;
    }
};

const turnOf = (room: Room) => room.players.find((p) => p.seat === room.game?.turn)?.userId ?? '';

/** Plays legal moves (the first one offered) until the game ends. */
const playOut = (room: Room) => {
    for (let i = 0; i < 600 && room.status === 'playing'; i++) {
        const game = room.game as AnyGameState;
        if (getGame(room.gameType).realTime) return;
        const [move] = getGame(room.gameType).getValidMoves(game, game.turn);
        manager.move(turnOf(room), move);
    }
};

describe('daily rooms', () => {
    it("play the host's puzzle with daily rules, and count", () => {
        const room = dailyRoom();
        const puzzle = getDailyPuzzle(TODAY);
        expect(room.gameType).toBe(puzzle.game.gameType);
        expect(room.daily).toEqual({ date: TODAY, counts: true, reason: null });
        expect(room.players.map((p) => p.attempt)).toEqual([1, 1]);
        expect(started).toEqual([{ userIds: ['alice', 'bob'], date: TODAY }]);
        if (puzzle.powerUp) expect(room.game?.powerUp?.available).toEqual({ 0: true, 1: true });
    });

    it('report the game as counted when it ends, and count the next attempt on a rematch', () => {
        const date = turnBasedDay();
        daily.dates = { alice: date, bob: date };
        const room = dailyRoom();
        playOut(room);
        expect(ended).toHaveLength(1);
        expect(ended[0]).toMatchObject({ counted: true, puzzleDate: date, mode: 'daily' });

        manager.requestRematch('alice');
        manager.requestRematch('bob');
        if (ended[0]?.winner === null) {
            // A draw: both try again, on attempt 2.
            expect(room.daily?.counts).toBe(true);
            expect(room.players.map((p) => p.attempt)).toEqual([2, 2]);
        } else {
            // A win ends the winner's day, so the rematch doesn't count.
            expect(room.daily).toMatchObject({ counts: false, reason: 'day_over' });
            expect(room.players.map((p) => p.attempt)).toEqual([null, null]);
        }
    });

    it("don't count once a player's day is over, and use standard rules", () => {
        daily.won.bob = true;
        const room = dailyRoom();
        expect(room.daily).toMatchObject({ counts: false, reason: 'day_over' });
        expect(room.players.map((p) => p.attempt)).toEqual([null, null]);
        expect(room.game?.powerUp ?? null).toBeNull();
        expect(started).toEqual([]);
    });

    it("don't count when the players are on different puzzle days", () => {
        daily.dates.bob = '2026-12-22';
        const room = dailyRoom();
        expect(room.daily).toMatchObject({ counts: false, reason: 'different_day' });
    });

    it('let each player use the power-up once, on their turn', () => {
        // Find a day whose game is turn-based and has a Forced March.
        let date = TODAY;
        for (let i = 0; i < 30; i++) {
            const d = new Date(Date.UTC(2026, 11, 21 + i)).toISOString().slice(0, 10);
            if (getDailyPuzzle(d).powerUp?.id === 'forced-march') {
                date = d;
                break;
            }
        }
        daily.dates = { alice: date, bob: date };
        const room = dailyRoom();
        const first = turnOf(room);
        expect(manager.usePowerUp(first === 'alice' ? 'bob' : 'alice', null)).toEqual({ ok: false, error: 'not_your_turn' });
        expect(manager.usePowerUp(first, null).ok).toBe(true);
        expect(powerUps).toEqual([first]);
        expect(manager.usePowerUp(first, null)).toEqual({ ok: false, error: 'no_power_up' });
    });

    it("don't give the power-up to a player who used it today", () => {
        daily.powerUpUsed.alice = true;
        const room = dailyRoom();
        if (!room.game?.powerUp) return; // no power-up today
        const aliceSeat = room.players.find((p) => p.userId === 'alice')?.seat ?? 0;
        expect(room.game.powerUp.available[aliceSeat]).toBe(false);
    });
});

describe('practice rooms', () => {
    it('never count, and can use a daily map', () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe', settings: { turnSeconds: null, mapId: 'ttt-ring' } });
        if (!created.ok) throw new Error('create failed');
        manager.join(BOB, created.room.code);
        expect(created.room.daily).toBeNull();
        expect((created.room.game as TicTacToeState).board.mapId).toBe('ttt-ring');
        expect(started).toEqual([]);
    });
});

describe('settings', () => {
    it('only the host can change them, and only before the game starts', () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        if (!created.ok) throw new Error('create failed');
        expect(manager.updateSettings('alice', { turnSeconds: 15, mapId: null }).ok).toBe(true);
        expect(created.room.settings.turnSeconds).toBe(15);
        manager.join(BOB, created.room.code);
        expect(manager.updateSettings('bob', { turnSeconds: 30, mapId: null })).toEqual({ ok: false, error: 'not_host' });
        expect(manager.updateSettings('alice', { turnSeconds: 30, mapId: null })).toEqual({
            ok: false,
            error: 'already_started',
        });
    });
});

describe('turn timer', () => {
    const timedGame = () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe', settings: { turnSeconds: 15, mapId: null } });
        if (!created.ok) throw new Error('create failed');
        manager.join(BOB, created.room.code);
        return created.room;
    };
    const ttt = (room: Room) => room.game as TicTacToeState;

    it('sets a deadline for each turn', () => {
        const room = timedGame();
        expect(room.turnDeadline).toBe(Date.now() + 15_000);
        vi.advanceTimersByTime(5_000);
        manager.move(turnOf(room), { x: 1, y: 1 });
        expect(room.turnDeadline).toBe(Date.now() + 15_000); // a fresh 15 s for the next player
    });

    it('plays a random legal move for a player who runs out of time', () => {
        const room = timedGame();
        vi.advanceTimersByTime(15_000);
        expect(ttt(room).history).toEqual([{ x: 0, y: 0 }]); // random() = 0: the first legal move
        expect(room.timeouts).toEqual({ 0: 1, 1: 0 });
        expect(ttt(room).turn).toBe(1);
    });

    it('forfeits a player after 3 timeouts in a row', () => {
        const room = timedGame();
        const otherMoves = [
            { x: 2, y: 2 },
            { x: 2, y: 1 },
        ];
        // Seat 0 times out; seat 1 moves at once, twice; then seat 0 times out a third time.
        for (const move of otherMoves) {
            vi.advanceTimersByTime(15_000);
            manager.move(turnOf(room), move);
        }
        vi.advanceTimersByTime(15_000);
        expect(room.status).toBe('finished');
        expect(room.forfeitedBy).toBe(0);
        expect(ttt(room).result).toMatchObject({ status: 'won', winner: 1 });
        expect(ended[0]).toMatchObject({ forfeitedBy: 0, winner: 1, counted: false });
    });

    it('resets the count when the player moves', () => {
        const room = timedGame();
        vi.advanceTimersByTime(15_000); // seat 0 times out
        manager.move(turnOf(room), { x: 2, y: 2 }); // seat 1
        manager.move(turnOf(room), { x: 1, y: 0 }); // seat 0 moves itself
        expect(room.timeouts[0]).toBe(0);
    });

    it('stops when the game ends', () => {
        const room = timedGame();
        manager.leave('bob');
        expect(room.turnDeadline).toBeNull();
        const history = ttt(room).history.length;
        vi.advanceTimersByTime(60_000);
        expect(ttt(room).history.length).toBe(history);
    });
});
