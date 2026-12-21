/**
 * @tripla/protocol: the contract between the web app and the game server.
 *
 * Every Socket.IO event, in both directions, is declared here with its payload.
 * Server and web both type their sockets with these, so if one side sends an
 * event the other doesn't know (or with the wrong shape), it won't compile.
 *
 * Types and constants only: no runtime logic.
 */
import type {
    AnyGameState,
    Coord,
    DailyPuzzle,
    GameType,
    MoveError,
    PuzzleDate,
    Seat,
} from '@tripla/engine';

/* -------------------------------------------------------------------------- */
/*                                  Identity                                  */
/* -------------------------------------------------------------------------- */

/**
 * Who you are. The secret that proves it is an httpOnly session cookie the
 * browser sends by itself (to HTTP requests and the socket handshake); page
 * scripts never see it.
 */
export interface UserInfo {
    /** Public id, safe to show to others. Stays the same when a guest signs up. */
    readonly userId: string;
    /** Display name; guests get a random one like "Brave Falcon", accounts use their username. */
    readonly nickname: string;
    /** The account's username, or null for a guest. */
    readonly username: string | null;
}

/* -------------------------------------------------------------------------- */
/*                               HTTP: /auth/...                              */
/* -------------------------------------------------------------------------- */

// Every auth route is a POST with a JSON body (or none), sent with credentials
// (`fetch(url, { credentials: 'include' })`), and answers with ApiResult<UserInfo>
// (logout: ApiResult<null>).
//
//   POST /auth/session  {}                      your user; starts a guest session if you have none
//   POST /auth/signup   { username, password }  turns your guest into an account (same userId)
//   POST /auth/login    { username, password }  switches this browser to an existing account
//   POST /auth/logout   {}                      ends the session (then call /auth/session for a new guest)
//
// After signup/login/logout, reconnect the socket so it picks up the new identity.

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface Credentials {
    readonly username: string;
    readonly password: string;
}

export type AuthErrorCode =
    | 'bad_request' // body had the wrong shape, or the username/password breaks the rules above
    | 'not_signed_in' // no valid session cookie
    | 'username_taken'
    | 'invalid_credentials' // unknown username or wrong password (deliberately not saying which)
    | 'already_registered' // signing up while already signed in to an account
    | 'in_room' // leave your room first: the game is tied to who you are now
    | 'forbidden_origin' // the request came from a site that isn't allowed
    | 'rate_limited'
    | 'server_error';

export type ApiResult<T> =
    { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: AuthErrorCode };

/** connect_error message when the handshake has no valid session cookie: call /auth/session, then connect. */
export const NOT_SIGNED_IN = 'not_signed_in';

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
    /** In a game that counts: which of today's attempts this is for them (1–5). Otherwise null. */
    readonly attempt: number | null;
}

/** Daily rooms play today's puzzle (and can count); practice rooms play any game and never count. */
export type RoomMode = 'daily' | 'practice';

/** Seconds per turn the host can pick (null: no timer). */
export const TURN_TIMER_CHOICES = [null, 15, 30, 60] as const;
export type TurnSeconds = (typeof TURN_TIMER_CHOICES)[number];

/** Timeouts in a row before a player forfeits. */
export const MAX_TIMEOUTS_IN_A_ROW = 3;

/** What the host chooses. Locked once the game starts (rematches keep them). */
export interface RoomSettings {
    readonly turnSeconds: TurnSeconds;
    /** Practice rooms: which daily map to play on (board games), or null for the classic board. */
    readonly mapId: string | null;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = { turnSeconds: null, mapId: null };

/** Why a daily room's game doesn't count. */
export type NotCountingReason =
    | 'day_over' // a player has already won today, or used all their attempts
    | 'different_day'; // the players are on different puzzle days (time zones)

export interface RoomDailyInfo {
    readonly date: PuzzleDate;
    readonly number: number;
    /** True if the current (or last) game counts for both players: daily rules, uses an attempt. */
    readonly counts: boolean;
    readonly reason: NotCountingReason | null;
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
    readonly mode: RoomMode;
    readonly settings: RoomSettings;
    /** Daily rooms only. */
    readonly daily: RoomDailyInfo | null;
    /** When the player whose turn it is must have moved (ms since epoch), or null (no timer). */
    readonly turnDeadline: number | null;
    /** Timeouts in a row, per seat (at MAX_TIMEOUTS_IN_A_ROW they forfeit). */
    readonly timeouts: Readonly<Record<Seat, number>>;
    /** The server clock when this snapshot was made, so clients can correct for their own clock being off. */
    readonly serverTime: number;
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
    | 'not_host' // only the host can change the settings
    | 'already_started' // settings are locked once the game starts
    | 'server_error';

export type AckResult<T = null> =
    { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: ErrorCode };

/** Every client request gets exactly one reply through its acknowledgement callback. */
export type Ack<T = null> = (result: AckResult<T>) => void;

/* -------------------------------------------------------------------------- */
/*                                   Events                                   */
/* -------------------------------------------------------------------------- */

/** Events the web app sends. */
export interface ClientToServerEvents {
    /** Create a room for a game and sit in it. Leaves any room you were in. */
    'room:create': (payload: CreateRoomRequest, ack: Ack<RoomView>) => void;
    /** The host changes the settings while waiting for an opponent. */
    'room:settings': (payload: { settings: RoomSettings }, ack: Ack<RoomView>) => void;
    /** Join a room by its code (case doesn't matter). Rejoining your own room is fine. */
    'room:join': (payload: { code: string }, ack: Ack<RoomView>) => void;
    /** Leave your room. Leaving a game in progress forfeits it. */
    'room:leave': (ack: Ack) => void;
    /** Make a move in your room's game. Its shape depends on the game (Tic Tac Toe: {x, y}). */
    'game:move': (payload: { move: unknown }, ack: Ack) => void;
    /** Ask for a rematch once the game is over; it starts when both players have asked. */
    'game:rematch': (ack: Ack) => void;
    /** Use today's power-up (daily games), before your move. Sabotage needs a target cell. */
    'game:powerup': (payload: { target: Coord | null }, ack: Ack) => void;
}

/**
 * - daily: today's puzzle (by your puzzle date, from your time zone)
 * - practice: any game, standard rules or one of the daily maps; never counts
 */
export type CreateRoomRequest =
    | { readonly mode: 'daily'; readonly settings?: RoomSettings }
    | { readonly mode: 'practice'; readonly gameType: GameType; readonly settings?: RoomSettings };

/** Sent in the socket handshake (`auth`): the browser's IANA time zone, for working out your puzzle day. */
export interface HandshakeAuth {
    readonly timeZone?: string;
}

/** Events the server sends. */
export interface ServerToClientEvents {
    /**
     * Sent once on every (re)connect: who you are, and the room you're in right now (or null).
     * This is the source of truth after a reconnect: if your room is gone, `room` is null.
     */
    welcome: (info: { user: UserInfo; room: RoomView | null }) => void;
    /** The room you're in changed (someone joined, moved, left, reconnected, ...). */
    'room:update': (room: RoomView) => void;
    /** You left your room from another tab. */
    'room:left': (info: { code: string }) => void;
    /** Your room was closed by the server. */
    'room:closed': (info: { code: string; reason: RoomCloseReason }) => void;
}

/* -------------------------------------------------------------------------- */
/*                       HTTP: daily, leaderboard, profile                    */
/* -------------------------------------------------------------------------- */

// Sent with credentials; they answer ApiResult<T>.
//
//   GET  /daily?tz=America/Toronto        DailyResponse: today's puzzle, your progress, stats, history
//   GET  /leaderboard?date=&offset=&tz=   LeaderboardResponse (date defaults to your puzzle day)
//   POST /me/nickname { nickname }        UserInfo: change your display name

/** Counted games per player per day. */
export const MAX_ATTEMPTS = 5;

/** Display names: 3–24 letters, digits, spaces and a little punctuation. */
export const NICKNAME_PATTERN = /^[\p{L}\p{N} _'.-]{3,24}$/u;

export interface DailyProgress {
    readonly date: PuzzleDate;
    readonly attemptsUsed: number;
    /** Which attempt won (1–5), or null if not won (yet). */
    readonly wonAtAttempt: number | null;
    /** From the start of your first counted game to the end of the winning one: the leaderboard metric. */
    readonly winMs: number | null;
    readonly powerUpUsed: boolean;
}

export interface PlayerStats {
    readonly daysPlayed: number;
    readonly daysWon: number;
    readonly currentStreak: number;
    readonly bestStreak: number;
    /** How many days were won on attempt 1, 2, ... 5 (index 0 = attempt 1). */
    readonly wonOnAttempt: readonly number[];
}

export interface HistoryEntry {
    readonly date: PuzzleDate;
    readonly number: number;
    readonly gameType: GameType;
    /** Map name, or the passage title. */
    readonly name: string;
    readonly progress: DailyProgress | null;
}

export interface DailyResponse {
    readonly puzzle: DailyPuzzle;
    readonly progress: DailyProgress;
    /** True once you've won today or used every attempt. */
    readonly dayOver: boolean;
    readonly stats: PlayerStats;
    /** The previous days (newest first), view-only. */
    readonly history: readonly HistoryEntry[];
}

export interface LeaderboardEntry {
    readonly rank: number;
    readonly userId: string;
    readonly nickname: string;
    readonly wonAtAttempt: number;
    readonly winMs: number;
}

export interface LeaderboardResponse {
    readonly date: PuzzleDate;
    readonly number: number;
    readonly gameType: GameType;
    readonly entries: readonly LeaderboardEntry[];
    readonly total: number;
    readonly offset: number;
    /** Your own entry, if you won that day (even when it isn't on this page). */
    readonly me: LeaderboardEntry | null;
    /** True once the date has ended in every time zone, so the ranking can't change any more. */
    readonly final: boolean;
}
