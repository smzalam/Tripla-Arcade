import {
    type AnyGameState,
    type GameContext,
    type GameType,
    type Seat,
    getGame,
    otherSeat,
    withForfeit,
} from '@tripla/engine';
import type { ErrorCode, RoomCloseReason, RoomStatus } from '@tripla/protocol';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from './roomCodes';

export interface User {
    readonly userId: string;
    readonly nickname: string;
}

export interface Player extends User {
    seat: Seat;
    connected: boolean;
    reconnectBy: number | null;
    wantsRematch: boolean;
}

export interface Room {
    readonly code: string;
    readonly gameType: GameType;
    status: RoomStatus;
    players: Player[];
    game: AnyGameState | null;
    forfeitedBy: Seat | null;
    lastActivity: number;
}

export type RoomResult = { ok: true; room: Room } | { ok: false; error: ErrorCode };

export interface RoomManagerOptions {
    reconnectGraceMs: number;
    idleRoomMs: number;
    /** Called after a room changes, so its players can be sent the new snapshot. */
    onChange: (room: Room) => void;
    /** Called when the server closes a room (idle, shutdown). */
    onClose: (code: string, reason: RoomCloseReason) => void;
    now?: () => number;
    /** Randomness for games (e.g. Quill Thrill's passage). */
    random?: () => number;
    newCode?: () => string;
}

/**
 * Every live room, kept in memory. Knows nothing about sockets: it is told what
 * players do (create, join, move, ...) and reports changes through `onChange`.
 *
 * Rules:
 * - A user is in at most one room; creating or joining another leaves the first.
 * - The game starts as soon as a second player joins. After that the room is
 *   locked to those two: nobody else can join, even if one leaves.
 * - Leaving a game in progress forfeits it. A player who disconnects gets
 *   `reconnectGraceMs` to come back; after that they are treated as having left.
 */
export class RoomManager {
    private readonly rooms = new Map<string, Room>();
    private readonly roomOfUser = new Map<string, string>();
    /** Open socket connections per user (a user may have several tabs). */
    private readonly connections = new Map<string, number>();
    private readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** Per room: the timer for its game's next deadline (e.g. a race's time limit). */
    private readonly deadlineTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly now: () => number;
    private readonly random: () => number;
    private readonly newCode: () => string;

    constructor(private readonly options: RoomManagerOptions) {
        this.now = options.now ?? Date.now;
        this.random = options.random ?? Math.random;
        this.newCode = options.newCode ?? (() => generateRoomCode());
    }

    /* ------------------------------ Lookups ------------------------------ */

    get size(): number {
        return this.rooms.size;
    }

    list(): Room[] {
        return [...this.rooms.values()];
    }

    get(code: string): Room | undefined {
        return this.rooms.get(code);
    }

    roomOf(userId: string): Room | undefined {
        const code = this.roomOfUser.get(userId);
        return code === undefined ? undefined : this.rooms.get(code);
    }

    /* ------------------------------ Actions ------------------------------ */

    create(user: User, gameType: GameType): RoomResult {
        this.leave(user.userId);

        const room: Room = {
            code: this.uniqueCode(),
            gameType,
            status: 'waiting',
            players: [this.newPlayer(user, 0)],
            game: null,
            forfeitedBy: null,
            lastActivity: this.now(),
        };
        this.rooms.set(room.code, room);
        this.roomOfUser.set(user.userId, room.code);
        return { ok: true, room };
    }

    join(user: User, rawCode: string): RoomResult {
        const code = normalizeRoomCode(rawCode);
        const room = isValidRoomCode(code) ? this.rooms.get(code) : undefined;
        if (!room) return { ok: false, error: 'room_not_found' };

        // Already in this room (e.g. after a page refresh): nothing to do.
        if (room.players.some((p) => p.userId === user.userId)) return { ok: true, room };

        const host = room.players[0];
        if (room.status !== 'waiting' || !host) return { ok: false, error: 'room_full' };

        this.leave(user.userId);
        room.players.push(this.newPlayer(user, otherSeat(host.seat)));
        this.roomOfUser.set(user.userId, room.code);
        this.startGame(room);
        this.changed(room);
        return { ok: true, room };
    }

    leave(userId: string): RoomResult {
        const room = this.roomOf(userId);
        if (!room) return { ok: false, error: 'not_in_room' };
        const player = room.players.find((p) => p.userId === userId);

        this.clearGraceTimer(userId);
        this.roomOfUser.delete(userId);
        room.players = room.players.filter((p) => p.userId !== userId);

        if (room.players.length === 0) {
            this.clearDeadline(room.code);
            this.rooms.delete(room.code);
            return { ok: true, room };
        }

        if (room.status === 'playing' && room.game && player) {
            room.forfeitedBy = player.seat;
            this.setGame(room, withForfeit(room.game, player.seat));
        }
        for (const p of room.players) p.wantsRematch = false;
        this.changed(room);
        return { ok: true, room };
    }

    move(userId: string, move: unknown): RoomResult {
        const room = this.roomOf(userId);
        const player = room?.players.find((p) => p.userId === userId);
        if (!room || !player) return { ok: false, error: 'not_in_room' };
        if (room.status === 'waiting' || !room.game) return { ok: false, error: 'game_not_started' };

        const outcome = getGame(room.gameType).applyMove(room.game, move, player.seat, this.context());
        if (!outcome.ok) return { ok: false, error: outcome.error };

        this.setGame(room, outcome.state as AnyGameState);
        this.changed(room);
        return { ok: true, room };
    }

    requestRematch(userId: string): RoomResult {
        const room = this.roomOf(userId);
        const player = room?.players.find((p) => p.userId === userId);
        if (!room || !player) return { ok: false, error: 'not_in_room' };
        if (room.status !== 'finished') return { ok: false, error: 'game_not_finished' };
        if (room.players.length < 2) return { ok: false, error: 'opponent_left' };

        player.wantsRematch = true;
        if (room.players.every((p) => p.wantsRematch)) {
            // Swap seats so the player who went second now goes first.
            for (const p of room.players) {
                p.seat = otherSeat(p.seat);
                p.wantsRematch = false;
            }
            this.startGame(room);
        }
        this.changed(room);
        return { ok: true, room };
    }

    /* --------------------------- Connections ---------------------------- */

    /** A socket for this user connected. Cancels their reconnect countdown if one was running. */
    connect(userId: string): Room | undefined {
        this.connections.set(userId, (this.connections.get(userId) ?? 0) + 1);

        const room = this.roomOf(userId);
        const player = room?.players.find((p) => p.userId === userId);
        if (room && player && !player.connected) {
            this.clearGraceTimer(userId);
            player.connected = true;
            player.reconnectBy = null;
            this.changed(room);
        }
        return room;
    }

    /** A socket for this user closed. If it was their last one, start their reconnect countdown. */
    disconnect(userId: string): void {
        const remaining = (this.connections.get(userId) ?? 1) - 1;
        if (remaining > 0) {
            this.connections.set(userId, remaining);
            return;
        }
        this.connections.delete(userId);

        const room = this.roomOf(userId);
        const player = room?.players.find((p) => p.userId === userId);
        if (!room || !player) return;

        player.connected = false;
        player.reconnectBy = this.now() + this.options.reconnectGraceMs;
        this.clearGraceTimer(userId);
        const timer = setTimeout(() => {
            this.graceTimers.delete(userId);
            this.leave(userId);
        }, this.options.reconnectGraceMs);
        timer.unref?.();
        this.graceTimers.set(userId, timer);
        this.changed(room);
    }

    /* ---------------------------- Housekeeping --------------------------- */

    /** Closes rooms nobody has touched for `idleRoomMs`. Returns how many were closed. */
    sweep(): number {
        const cutoff = this.now() - this.options.idleRoomMs;
        const idle = this.list().filter((room) => room.lastActivity < cutoff);
        for (const room of idle) this.close(room, 'idle');
        return idle.length;
    }

    /** Closes every room (used on shutdown). */
    closeAll(reason: RoomCloseReason): void {
        for (const room of this.list()) this.close(room, reason);
    }

    /* ------------------------------ Helpers ------------------------------ */

    private newPlayer(user: User, seat: Seat): Player {
        return {
            userId: user.userId,
            nickname: user.nickname,
            seat,
            connected: true,
            reconnectBy: null,
            wantsRematch: false,
        };
    }

    private context(): GameContext {
        return { now: this.now(), random: this.random };
    }

    private startGame(room: Room): void {
        room.status = 'playing';
        room.forfeitedBy = null;
        this.setGame(room, getGame(room.gameType).createState(undefined, this.context()) as AnyGameState);
    }

    /** Puts a new game state in the room: marks the room finished if the game ended, and re-arms the deadline. */
    private setGame(room: Room, game: AnyGameState): void {
        room.game = game;
        if (game.result.status !== 'playing') room.status = 'finished';
        this.scheduleDeadline(room);
    }

    /** If the game has a deadline (a race's time limit), wake up then and let the game act on it. */
    private scheduleDeadline(room: Room): void {
        this.clearDeadline(room.code);
        const definition = getGame(room.gameType);
        const deadline = room.game && definition.deadline?.(room.game);
        if (deadline === null || deadline === undefined) return;

        const timer = setTimeout(() => {
            this.deadlineTimers.delete(room.code);
            if (!room.game || !definition.onDeadline || this.rooms.get(room.code) !== room) return;
            this.setGame(room, definition.onDeadline(room.game, this.context()) as AnyGameState);
            this.changed(room);
        }, Math.max(0, deadline - this.now()));
        timer.unref?.();
        this.deadlineTimers.set(room.code, timer);
    }

    private clearDeadline(code: string): void {
        clearTimeout(this.deadlineTimers.get(code));
        this.deadlineTimers.delete(code);
    }

    private changed(room: Room): void {
        room.lastActivity = this.now();
        this.options.onChange(room);
    }

    private close(room: Room, reason: RoomCloseReason): void {
        for (const p of room.players) {
            this.clearGraceTimer(p.userId);
            this.roomOfUser.delete(p.userId);
        }
        this.clearDeadline(room.code);
        this.rooms.delete(room.code);
        this.options.onClose(room.code, reason);
    }

    private clearGraceTimer(userId: string): void {
        const timer = this.graceTimers.get(userId);
        if (timer) clearTimeout(timer);
        this.graceTimers.delete(userId);
    }

    private uniqueCode(): string {
        for (let attempt = 0; attempt < 100; attempt++) {
            const code = this.newCode();
            if (!this.rooms.has(code)) return code;
        }
        throw new Error('Could not find a free room code');
    }
}
