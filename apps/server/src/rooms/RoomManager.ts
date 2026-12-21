import {
    type AnyGameState,
    type Coord,
    type GameContext,
    type GameType,
    type PuzzleDate,
    type Seat,
    createDailyState,
    getDailyPuzzle,
    getGame,
    otherSeat,
    playMove,
    practiceConfig,
    usePowerUp,
    withForfeit,
} from '@tripla/engine';
import {
    DEFAULT_ROOM_SETTINGS,
    type ErrorCode,
    MAX_TIMEOUTS_IN_A_ROW,
    type NotCountingReason,
    type RoomCloseReason,
    type RoomMode,
    type RoomSettings,
    type RoomStatus,
} from '@tripla/protocol';
import type { DailyRules, FinishedGame } from '../daily/DailyService';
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
    /** Which of today's attempts the current game is for them, if it counts. */
    attempt: number | null;
}

export interface RoomDaily {
    readonly date: PuzzleDate;
    /** Whether the current (or last) game counts. */
    counts: boolean;
    reason: NotCountingReason | null;
}

export interface Room {
    readonly code: string;
    readonly gameType: GameType;
    readonly mode: RoomMode;
    settings: RoomSettings;
    /** Daily rooms: the host's puzzle day when the room was made, and whether the game counts. */
    readonly daily: RoomDaily | null;
    status: RoomStatus;
    players: Player[];
    game: AnyGameState | null;
    forfeitedBy: Seat | null;
    /** Who sat where when the game started (players may leave before it is saved). */
    seats: Record<Seat, string> | null;
    startedAt: number | null;
    turnDeadline: number | null;
    timeouts: Record<Seat, number>;
    lastActivity: number;
}

export type RoomResult = { ok: true; room: Room } | { ok: false; error: ErrorCode };

export type CreateOptions =
    | { readonly mode: 'daily'; readonly settings?: RoomSettings }
    | { readonly mode: 'practice'; readonly gameType: GameType; readonly settings?: RoomSettings };

export interface RoomManagerOptions {
    reconnectGraceMs: number;
    idleRoomMs: number;
    /** Called after a room changes, so its players can be sent the new snapshot. */
    onChange: (room: Room) => void;
    /** Called when the server closes a room (idle, shutdown). */
    onClose: (code: string, reason: RoomCloseReason) => void;
    /** Players' daily progress. Without it, daily rooms never count (handy in tests). */
    daily?: DailyRules;
    /** A counted daily game started (the leaderboard clock starts at a player's first one). */
    onCountedGameStart?: (userIds: readonly string[], date: PuzzleDate, at: number) => void;
    /** A player used today's power-up. */
    onPowerUpUsed?: (userId: string, date: PuzzleDate) => void;
    /** A game ended (any game: daily or practice). */
    onGameEnd?: (game: FinishedGame) => void;
    now?: () => number;
    /** Randomness for games (e.g. Quill Thrill's passage) and timed-out turns. */
    random?: () => number;
    newCode?: () => string;
}

/**
 * Every live room, kept in memory. Knows nothing about sockets or the database: it is told what
 * players do (create, join, move, ...) and reports changes through callbacks.
 *
 * Rules:
 * - A user is in at most one room; creating or joining another leaves the first.
 * - The game starts as soon as a second player joins. After that the room is locked to those
 *   two: nobody else can join, even if one leaves.
 * - Leaving a game in progress forfeits it. A player who disconnects gets `reconnectGraceMs` to
 *   come back; after that they are treated as having left.
 * - Daily rooms play the host's puzzle day. A game counts (daily rules, uses an attempt) only if
 *   both players are on that day and both still have attempts left; otherwise it is played with
 *   standard rules and doesn't count. This is decided again for every rematch.
 * - With a turn timer, a player who runs out of time gets a random legal move made for them;
 *   MAX_TIMEOUTS_IN_A_ROW in a row forfeits the game.
 */
export class RoomManager {
    private readonly rooms = new Map<string, Room>();
    private readonly roomOfUser = new Map<string, string>();
    /** Open socket connections per user (a user may have several tabs). */
    private readonly connections = new Map<string, number>();
    private readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** Per room: the timer for its game's next deadline (e.g. a race's time limit). */
    private readonly deadlineTimers = new Map<string, ReturnType<typeof setTimeout>>();
    /** Per room: the turn timer. */
    private readonly turnTimers = new Map<string, ReturnType<typeof setTimeout>>();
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

    create(user: User, request: CreateOptions): RoomResult {
        this.leave(user.userId);

        const date = request.mode === 'daily' ? this.puzzleDateOf(user.userId) : null;
        const gameType = request.mode === 'daily' ? getDailyPuzzle(date as PuzzleDate).game.gameType : request.gameType;
        const room: Room = {
            code: this.uniqueCode(),
            gameType,
            mode: request.mode,
            settings: request.settings ?? DEFAULT_ROOM_SETTINGS,
            daily: date !== null ? { date, counts: false, reason: null } : null,
            status: 'waiting',
            players: [this.newPlayer(user, 0)],
            game: null,
            forfeitedBy: null,
            seats: null,
            startedAt: null,
            turnDeadline: null,
            timeouts: { 0: 0, 1: 0 },
            lastActivity: this.now(),
        };
        this.rooms.set(room.code, room);
        this.roomOfUser.set(user.userId, room.code);
        return { ok: true, room };
    }

    /** The host changes the settings before the game starts. */
    updateSettings(userId: string, settings: RoomSettings): RoomResult {
        const room = this.roomOf(userId);
        if (!room) return { ok: false, error: 'not_in_room' };
        if (room.players[0]?.userId !== userId) return { ok: false, error: 'not_host' };
        if (room.status !== 'waiting') return { ok: false, error: 'already_started' };
        room.settings = settings;
        this.changed(room);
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

        if (room.status === 'playing' && room.game && player) {
            room.forfeitedBy = player.seat;
            this.setGame(room, withForfeit(room.game, player.seat));
        }
        if (room.players.length === 0) {
            this.stopTimers(room.code);
            this.rooms.delete(room.code);
            return { ok: true, room };
        }
        for (const p of room.players) p.wantsRematch = false;
        this.changed(room);
        return { ok: true, room };
    }

    move(userId: string, move: unknown): RoomResult {
        const found = this.playerInGame(userId);
        if (!found.ok) return found;
        const { room, player, game } = found;
        const outcome = playMove(game, move, player.seat, this.context());
        if (!outcome.ok) return { ok: false, error: outcome.error };

        room.timeouts[player.seat] = 0; // they're here: the run of timeouts is broken
        this.setGame(room, outcome.state);
        this.changed(room);
        return { ok: true, room };
    }

    /** Uses today's power-up (daily games only; the engine checks the rest). */
    usePowerUp(userId: string, target: Coord | null): RoomResult {
        const found = this.playerInGame(userId);
        if (!found.ok) return found;
        const { room, player, game } = found;
        const outcome = usePowerUp(game, player.seat, target);
        if (!outcome.ok) return { ok: false, error: outcome.error };

        room.game = outcome.state; // the turn doesn't change, so neither does the timer
        if (room.daily) this.options.onPowerUpUsed?.(userId, room.daily.date);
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
            attempt: null,
        };
    }

    private playerInGame(
        userId: string,
    ): { ok: true; room: Room; player: Player; game: AnyGameState } | { ok: false; error: ErrorCode } {
        const room = this.roomOf(userId);
        const player = room?.players.find((p) => p.userId === userId);
        if (!room || !player) return { ok: false, error: 'not_in_room' };
        if (room.status === 'waiting' || !room.game) return { ok: false, error: 'game_not_started' };
        return { ok: true, room, player, game: room.game };
    }

    private puzzleDateOf(userId: string): PuzzleDate {
        return this.options.daily?.puzzleDate(userId) ?? new Date(this.now()).toISOString().slice(0, 10);
    }

    private context(): GameContext {
        return { now: this.now(), random: this.random };
    }

    /** Does a new game in this daily room count for both players? */
    private dailyStatus(room: Room): { counts: boolean; reason: NotCountingReason | null } {
        const rules = this.options.daily;
        if (!room.daily || !rules) return { counts: false, reason: 'day_over' };
        const date = room.daily.date;
        if (room.players.some((p) => rules.puzzleDate(p.userId) !== date)) return { counts: false, reason: 'different_day' };
        if (room.players.some((p) => !rules.canPlay(p.userId, date))) return { counts: false, reason: 'day_over' };
        return { counts: true, reason: null };
    }

    private startGame(room: Room): void {
        const now = this.now();
        room.status = 'playing';
        room.forfeitedBy = null;
        room.timeouts = { 0: 0, 1: 0 };
        room.startedAt = now;
        const [a, b] = room.players;
        room.seats = a && b ? (a.seat === 0 ? { 0: a.userId, 1: b.userId } : { 0: b.userId, 1: a.userId }) : null;

        if (room.daily) {
            const status = this.dailyStatus(room);
            room.daily.counts = status.counts;
            room.daily.reason = status.reason;
        }

        let game: AnyGameState;
        const rules = this.options.daily;
        if (room.daily?.counts && rules) {
            const date = room.daily.date;
            const powerUpFor = { 0: false, 1: false };
            for (const p of room.players) {
                p.attempt = rules.nextAttempt(p.userId, date);
                powerUpFor[p.seat] = rules.hasPowerUp(p.userId, date);
            }
            game = createDailyState(getDailyPuzzle(date), powerUpFor, this.context());
            this.options.onCountedGameStart?.(
                room.players.map((p) => p.userId),
                date,
                now,
            );
        } else {
            for (const p of room.players) p.attempt = null;
            const config = room.mode === 'practice' ? practiceConfig(room.gameType, room.settings.mapId) : undefined;
            game = getGame(room.gameType).createState(config, this.context()) as AnyGameState;
        }
        this.setGame(room, game);
    }

    /**
     * Puts a new game state in the room: marks the room finished (and reports the game) if it
     * ended, and re-arms the timers.
     */
    private setGame(room: Room, game: AnyGameState): void {
        const wasPlaying = room.game?.result.status === 'playing';
        room.game = game;
        if (game.result.status !== 'playing') {
            room.status = 'finished';
            if (wasPlaying) this.reportEnd(room, game);
        }
        this.scheduleDeadline(room);
        this.scheduleTurnTimer(room);
    }

    private reportEnd(room: Room, game: AnyGameState): void {
        if (!room.seats || room.startedAt === null) return;
        this.options.onGameEnd?.({
            gameType: room.gameType,
            mode: room.mode,
            counted: room.daily?.counts ?? false,
            puzzleDate: room.daily?.date ?? null,
            seats: room.seats,
            winner: game.result.status === 'won' ? game.result.winner : null,
            forfeitedBy: room.forfeitedBy,
            settings: room.settings,
            startedAt: room.startedAt,
            endedAt: this.now(),
        });
    }

    /** If the game has a deadline (a race's time limit), wake up then and let the game act on it. */
    private scheduleDeadline(room: Room): void {
        this.clearTimer(this.deadlineTimers, room.code);
        const definition = getGame(room.gameType);
        const deadline = room.game && definition.deadline?.(room.game);
        if (deadline === null || deadline === undefined) return;

        this.setTimer(this.deadlineTimers, room.code, deadline, () => {
            if (!room.game || !definition.onDeadline) return;
            this.setGame(room, definition.onDeadline(room.game, this.context()) as AnyGameState);
            this.changed(room);
        });
    }

    /** With a turn timer: when time runs out, a random legal move is made for the player. */
    private scheduleTurnTimer(room: Room): void {
        this.clearTimer(this.turnTimers, room.code);
        room.turnDeadline = null;
        const seconds = room.settings.turnSeconds;
        const game = room.game;
        if (seconds === null || !game || game.result.status !== 'playing' || getGame(room.gameType).realTime) return;

        room.turnDeadline = this.now() + seconds * 1000;
        this.setTimer(this.turnTimers, room.code, room.turnDeadline, () => this.timeOut(room));
    }

    private timeOut(room: Room): void {
        const game = room.game;
        if (!game || game.result.status !== 'playing') return;
        const seat = game.turn;
        room.timeouts[seat] += 1;

        if (room.timeouts[seat] >= MAX_TIMEOUTS_IN_A_ROW) {
            room.forfeitedBy = seat;
            this.setGame(room, withForfeit(game, seat));
        } else {
            const moves = getGame(room.gameType).getValidMoves(game, seat);
            const move = moves[Math.floor(this.random() * moves.length)];
            const outcome = playMove(game, move, seat, this.context());
            // A game always offers a move while it's someone's turn; if not, forfeit rather than stall.
            this.setGame(room, outcome.ok ? outcome.state : withForfeit(game, seat));
        }
        this.changed(room);
    }

    /** Runs `fire` at time `at`, unless the room has closed by then. */
    private setTimer(
        timers: Map<string, ReturnType<typeof setTimeout>>,
        code: string,
        at: number,
        fire: () => void,
    ): void {
        const room = this.rooms.get(code);
        const timer = setTimeout(
            () => {
                timers.delete(code);
                if (room && this.rooms.get(code) === room) fire();
            },
            Math.max(0, at - this.now()),
        );
        timer.unref?.();
        timers.set(code, timer);
    }

    private clearTimer(timers: Map<string, ReturnType<typeof setTimeout>>, code: string): void {
        clearTimeout(timers.get(code));
        timers.delete(code);
    }

    private stopTimers(code: string): void {
        this.clearTimer(this.deadlineTimers, code);
        this.clearTimer(this.turnTimers, code);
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
        this.stopTimers(room.code);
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
