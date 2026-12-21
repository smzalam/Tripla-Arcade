/**
 * @tripla/protocol: the contract between the web app and the game server.
 *
 * Every Socket.IO event, in both directions, is declared here with its payload.
 * Server and web both type their sockets with these, so if one side sends an
 * event the other doesn't know (or with the wrong shape), it won't compile.
 *
 * Types and constants only: no runtime logic.
 */
import type { AnyGameState, GameType, MoveError, Seat } from '@tripla/engine';

/* -------------------------------------------------------------------------- */
/*                                  Identity                                  */
/* -------------------------------------------------------------------------- */

/** Who you are. Store sessionId and send it back on the next connect. */
export interface SessionInfo {
    /** Secret: proves who you are when reconnecting. Keep it in localStorage, never show it. */
    readonly sessionId: string;
    /** Public id, safe to show to others. */
    readonly userId: string;
    /** Display name; guests get a random one like "Brave Falcon". */
    readonly nickname: string;
}

/** What the client sends in the Socket.IO handshake: `io(url, { auth: { sessionId } })`. */
export interface HandshakeAuth {
    readonly sessionId?: string;
}

/* -------------------------------------------------------------------------- */
/*                                    Rooms                                   */
/* -------------------------------------------------------------------------- */

export const ROOM_CODE_LENGTH = 6;

/** No 0/O, 1/I/L, so codes are easy to read out loud and type. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * - waiting:  one player, waiting for an opponent
 * - playing:  two players, game in progress
 * - finished: the game ended (win, draw or forfeit); rematch possible if both are still here
 */
export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface PlayerView {
    readonly userId: string;
    readonly nickname: string;
    readonly seat: Seat;
    readonly connected: boolean;
    /** When disconnected: the time (ms since epoch) they must be back by, or they forfeit/leave. */
    readonly reconnectBy: number | null;
    readonly wantsRematch: boolean;
}

/** A full snapshot of a room. Sent on every change: the client just renders the latest one. */
export interface RoomView {
    readonly code: string;
    readonly gameType: GameType;
    readonly status: RoomStatus;
    readonly players: readonly PlayerView[];
    /** The game's state (board, turn, result, ...), or null while waiting for an opponent. */
    readonly game: AnyGameState | null;
    /** Set when the game ended because this seat left or ran out of reconnect time. */
    readonly forfeitedBy: Seat | null;
}

export type RoomCloseReason = 'idle' | 'server_shutdown';

/* -------------------------------------------------------------------------- */
/*                                   Replies                                  */
/* -------------------------------------------------------------------------- */

export type ErrorCode =
    | MoveError
    | 'bad_request' // the payload had the wrong shape
    | 'room_not_found'
    | 'room_full' // two players already, or the game already started without you
    | 'not_in_room'
    | 'game_not_started'
    | 'game_not_finished'
    | 'opponent_left'
    | 'server_error';

export type AckResult<T = null> =
    | { readonly ok: true; readonly data: T }
    | { readonly ok: false; readonly error: ErrorCode };

/** Every client request gets exactly one reply through its acknowledgement callback. */
export type Ack<T = null> = (result: AckResult<T>) => void;

/* -------------------------------------------------------------------------- */
/*                                   Events                                   */
/* -------------------------------------------------------------------------- */

/** Events the web app sends. */
export interface ClientToServerEvents {
    /** Create a room for a game and sit in it. Leaves any room you were in. */
    'room:create': (payload: { gameType: GameType }, ack: Ack<RoomView>) => void;
    /** Join a room by its code (case doesn't matter). Rejoining your own room is fine. */
    'room:join': (payload: { code: string }, ack: Ack<RoomView>) => void;
    /** Leave your room. Leaving a game in progress forfeits it. */
    'room:leave': (ack: Ack) => void;
    /** Make a move in your room's game. Its shape depends on the game (Tic Tac Toe: {x, y}). */
    'game:move': (payload: { move: unknown }, ack: Ack) => void;
    /** Ask for a rematch once the game is over; it starts when both players have asked. */
    'game:rematch': (ack: Ack) => void;
}

/** Events the server sends. */
export interface ServerToClientEvents {
    /**
     * Sent once on every (re)connect: who you are, and the room you're in right now (or null).
     * This is the source of truth after a reconnect: if your room is gone, `room` is null.
     */
    welcome: (info: { session: SessionInfo; room: RoomView | null }) => void;
    /** The room you're in changed (someone joined, moved, left, reconnected, ...). */
    'room:update': (room: RoomView) => void;
    /** You left your room from another tab. */
    'room:left': (info: { code: string }) => void;
    /** Your room was closed by the server. */
    'room:closed': (info: { code: string; reason: RoomCloseReason }) => void;
}
