import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuillThrillState, TicTacToeState } from '@tripla/engine';
import { ROOM_CODE_ALPHABET } from '@tripla/protocol';
import { type Room, RoomManager } from './RoomManager';

const ALICE = { userId: 'alice', nickname: 'Brave Falcon' };
const BOB = { userId: 'bob', nickname: 'Quiet Otter' };
const CAROL = { userId: 'carol', nickname: 'Lucky Lynx' };

const GRACE = 30_000;
const IDLE = 60_000;

let manager: RoomManager;
let changes: Room[];
let closed: { code: string; reason: string }[];
let codeCounter: number;

beforeEach(() => {
    vi.useFakeTimers();
    changes = [];
    closed = [];
    codeCounter = 0;
    manager = new RoomManager({
        reconnectGraceMs: GRACE,
        idleRoomMs: IDLE,
        onChange: (room) => changes.push(room),
        onClose: (code, reason) => closed.push({ code, reason }),
        // Predictable codes for tests: ABCDEA, ABCDEB, ... (must use the room-code alphabet).
        newCode: () => `ABCDE${ROOM_CODE_ALPHABET[codeCounter++ % ROOM_CODE_ALPHABET.length]}`,
    });
});

afterEach(() => {
    vi.useRealTimers();
});

/** Creates a room as Alice and has Bob join it, so a game is in progress. */
const startGame = () => {
    const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
    if (!created.ok) throw new Error('create failed');
    const joined = manager.join(BOB, created.room.code);
    if (!joined.ok) throw new Error('join failed');
    return joined.room;
};

const seatOf = (room: Room, userId: string) => room.players.find((p) => p.userId === userId)?.seat;

describe('creating and joining', () => {
    it('creates a waiting room with the creator in seat 0', () => {
        const result = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.room.status).toBe('waiting');
        expect(result.room.players).toHaveLength(1);
        expect(seatOf(result.room, 'alice')).toBe(0);
        expect(result.room.game).toBeNull();
        expect(manager.roomOf('alice')).toBe(result.room);
    });

    it('starts the game when a second player joins', () => {
        const room = startGame();
        expect(room.status).toBe('playing');
        expect(seatOf(room, 'bob')).toBe(1);
        expect(room.game?.result.status).toBe('playing');
        expect(changes.at(-1)).toBe(room);
    });

    it('accepts codes in any case, with spaces or dashes', () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        if (!created.ok) return;
        const messy = ` ${created.room.code.slice(0, 3).toLowerCase()}-${created.room.code.slice(3)} `;
        expect(manager.join(BOB, messy).ok).toBe(true);
    });

    it('refuses unknown or malformed codes', () => {
        expect(manager.join(BOB, 'ZZZZZZ')).toEqual({ ok: false, error: 'room_not_found' });
        expect(manager.join(BOB, '')).toEqual({ ok: false, error: 'room_not_found' });
        expect(manager.join(BOB, 'toString')).toEqual({ ok: false, error: 'room_not_found' });
    });

    it('refuses a third player', () => {
        const room = startGame();
        expect(manager.join(CAROL, room.code)).toEqual({ ok: false, error: 'room_full' });
    });

    it('stays locked to the two players even after one leaves', () => {
        const room = startGame();
        manager.leave('bob');
        expect(manager.join(CAROL, room.code)).toEqual({ ok: false, error: 'room_full' });
    });

    it('lets a player rejoin their own room (e.g. after a refresh)', () => {
        const room = startGame();
        expect(manager.join(BOB, room.code)).toEqual({ ok: true, room });
        expect(room.players).toHaveLength(2);
    });

    it('keeps a user in one room at a time', () => {
        const first = startGame();
        const second = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        if (!second.ok) return;
        expect(manager.roomOf('alice')).toBe(second.room);
        expect(first.players.map((p) => p.userId)).toEqual(['bob']);
        expect(first.forfeitedBy).toBe(0); // leaving the first game forfeited it
    });
});

describe('moves', () => {
    it('plays a move and tells everyone', () => {
        const room = startGame();
        changes = [];
        expect(manager.move('alice', { x: 1, y: 1 }).ok).toBe(true);
        expect(changes).toEqual([room]);
    });

    it('passes on the engine’s refusals', () => {
        startGame();
        expect(manager.move('bob', { x: 0, y: 0 })).toEqual({ ok: false, error: 'not_your_turn' });
        expect(manager.move('alice', { x: 9, y: 9 })).toEqual({ ok: false, error: 'invalid_cell' });
        expect(manager.move('alice', 'nonsense')).toEqual({ ok: false, error: 'invalid_cell' });
    });

    it('refuses moves before the game starts or from outsiders', () => {
        manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        expect(manager.move('alice', { x: 0, y: 0 })).toEqual({ ok: false, error: 'game_not_started' });
        expect(manager.move('carol', { x: 0, y: 0 })).toEqual({ ok: false, error: 'not_in_room' });
    });

    it('finishes the room when the game is won', () => {
        const room = startGame();
        for (const [user, x, y] of [
            ['alice', 0, 0],
            ['bob', 0, 1],
            ['alice', 1, 0],
            ['bob', 1, 1],
            ['alice', 2, 0],
        ] as const) {
            manager.move(user, { x, y });
        }
        expect(room.status).toBe('finished');
        expect(room.game?.result).toMatchObject({ status: 'won', winner: 0 });
        expect(manager.move('bob', { x: 2, y: 2 })).toEqual({ ok: false, error: 'game_over' });
    });
});

describe('leaving', () => {
    it('forfeits a game in progress', () => {
        const room = startGame();
        manager.leave('alice');
        expect(room.status).toBe('finished');
        expect(room.forfeitedBy).toBe(0);
        expect(room.game?.result).toEqual({ status: 'won', winner: 1, line: null });
        expect(manager.roomOf('alice')).toBeUndefined();
    });

    it('deletes the room when the last player leaves', () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        if (!created.ok) return;
        manager.leave('alice');
        expect(manager.get(created.room.code)).toBeUndefined();
        expect(manager.size).toBe(0);
    });

    it('refuses to leave when not in a room', () => {
        expect(manager.leave('carol')).toEqual({ ok: false, error: 'not_in_room' });
    });
});

describe('rematch', () => {
    const finishGame = () => {
        const room = startGame();
        for (const [user, x, y] of [
            ['alice', 0, 0],
            ['bob', 0, 1],
            ['alice', 1, 0],
            ['bob', 1, 1],
            ['alice', 2, 0],
        ] as const) {
            manager.move(user, { x, y });
        }
        return room;
    };

    it('starts a new game once both ask, with seats swapped', () => {
        const room = finishGame();
        manager.requestRematch('alice');
        expect(room.status).toBe('finished');
        expect(room.players.find((p) => p.userId === 'alice')?.wantsRematch).toBe(true);

        manager.requestRematch('bob');
        expect(room.status).toBe('playing');
        expect(seatOf(room, 'alice')).toBe(1);
        expect(seatOf(room, 'bob')).toBe(0);
        expect((room.game as TicTacToeState | null)?.history).toEqual([]);
        expect(room.players.every((p) => !p.wantsRematch)).toBe(true);
    });

    it('refuses while the game is still going', () => {
        startGame();
        expect(manager.requestRematch('alice')).toEqual({ ok: false, error: 'game_not_finished' });
    });

    it('refuses once the opponent has left', () => {
        finishGame();
        manager.leave('bob');
        expect(manager.requestRematch('alice')).toEqual({ ok: false, error: 'opponent_left' });
    });
});

describe('disconnects', () => {
    it('gives a disconnected player time to come back', () => {
        const room = startGame();
        manager.connect('bob');
        manager.disconnect('bob');

        const bob = room.players.find((p) => p.userId === 'bob');
        expect(bob?.connected).toBe(false);
        expect(bob?.reconnectBy).toBe(Date.now() + GRACE);

        vi.advanceTimersByTime(GRACE - 1);
        manager.connect('bob');
        expect(bob?.connected).toBe(true);
        expect(bob?.reconnectBy).toBeNull();

        vi.advanceTimersByTime(GRACE * 2); // the old countdown must not fire any more
        expect(room.status).toBe('playing');
    });

    it('forfeits for a player who does not come back in time', () => {
        const room = startGame();
        manager.connect('bob');
        manager.disconnect('bob');
        vi.advanceTimersByTime(GRACE);
        expect(room.status).toBe('finished');
        expect(room.forfeitedBy).toBe(1);
        expect(manager.roomOf('bob')).toBeUndefined();
    });

    it('only counts as disconnected when the last tab closes', () => {
        const room = startGame();
        manager.connect('bob');
        manager.connect('bob'); // second tab
        manager.disconnect('bob');
        expect(room.players.find((p) => p.userId === 'bob')?.connected).toBe(true);
        manager.disconnect('bob');
        expect(room.players.find((p) => p.userId === 'bob')?.connected).toBe(false);
    });

    it('deletes a waiting room whose only player never comes back', () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        if (!created.ok) return;
        manager.connect('alice');
        manager.disconnect('alice');
        vi.advanceTimersByTime(GRACE);
        expect(manager.size).toBe(0);
    });
});

describe('idle rooms', () => {
    it('closes rooms with no activity for too long', () => {
        const idle = manager.create(ALICE, { mode: 'practice', gameType: 'tic-tac-toe' });
        vi.advanceTimersByTime(IDLE / 2);
        const busy = manager.create(BOB, { mode: 'practice', gameType: 'tic-tac-toe' });
        vi.advanceTimersByTime(IDLE / 2 + 1);

        expect(manager.sweep()).toBe(1);
        if (!idle.ok || !busy.ok) return;
        expect(closed).toEqual([{ code: idle.room.code, reason: 'idle' }]);
        expect(manager.roomOf('alice')).toBeUndefined();
        expect(manager.get(busy.room.code)).toBeDefined();
    });

    it('closes every room on shutdown', () => {
        startGame();
        manager.create(CAROL, { mode: 'practice', gameType: 'tic-tac-toe' });
        manager.closeAll('server_shutdown');
        expect(closed).toHaveLength(2);
        expect(manager.size).toBe(0);
    });
});

describe('race games (Quill Thrill)', () => {
    const startRace = () => {
        const created = manager.create(ALICE, { mode: 'practice', gameType: 'quill-thrill' });
        if (!created.ok) throw new Error('create failed');
        manager.join(BOB, created.room.code);
        return created.room;
    };
    const race = (room: Room) => room.game as QuillThrillState;

    it('runs the countdown, takes progress reports, and ends the race at its time limit', () => {
        const room = startRace();
        expect(manager.move('alice', { typed: 1, mistakes: 0 })).toEqual({ ok: false, error: 'not_started' });

        vi.advanceTimersByTime(4_000); // countdown (3 s) over, 1 s of typing
        expect(manager.move('alice', { typed: 10, mistakes: 0 }).ok).toBe(true);
        expect(race(room).progress[0]).toBe(10);

        const updates = changes.length;
        vi.advanceTimersByTime(race(room).endsAt - Date.now()); // time's up
        expect(room.status).toBe('finished');
        expect(race(room).result).toMatchObject({ status: 'won', winner: 0 });
        expect(changes.length).toBe(updates + 1); // the players were told
    });

    it('does not fire the time limit for a room that was closed', () => {
        const room = startRace();
        manager.closeAll('server_shutdown');
        const updates = changes.length;
        vi.advanceTimersByTime(200_000);
        expect(changes.length).toBe(updates);
        expect(race(room).result.status).toBe('playing');
    });

    it('stops the clock when a player forfeits', () => {
        const room = startRace();
        manager.leave('bob');
        expect(room.status).toBe('finished');
        const updates = changes.length;
        vi.advanceTimersByTime(200_000);
        expect(changes.length).toBe(updates);
    });
});
