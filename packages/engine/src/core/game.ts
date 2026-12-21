import type { Coord } from './coords';

/**
 * A player's seat in a game: 0 moves first, 1 moves second.
 * The engine only knows seats. The server maps seats to real player ids
 * (and decides who gets seat 0, e.g. alternating on rematch).
 */
export type Seat = 0 | 1;

export const SEATS: readonly Seat[] = [0, 1];

export const otherSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

/** How a game currently stands. */
export type GameResult =
    | { readonly status: 'playing' }
    | { readonly status: 'won'; readonly winner: Seat; readonly line: readonly Coord[] | null }
    | { readonly status: 'draw' };

/** Why a move was refused. The server can send this straight to the client. */
export type MoveError =
    | 'game_over' // the game has already ended
    | 'not_your_turn'
    | 'invalid_cell' // outside the map, or a void cell
    | 'occupied' // the cell already has a piece (Connect 4: the column is full)
    | 'invalid_move' // the move is malformed, or not allowed by the rules
    | 'wrong_board' // Ultimate Tic Tac Toe: you must play in the highlighted small board
    | 'not_started' // a race game's countdown is still running
    | 'too_fast' // a race game: faster than any human can type
    | 'no_power_up' // no power-up to use (none today, or already used)
    | 'invalid_target'; // a power-up aimed at a cell it can't be used on

export type MoveOutcome<TState> =
    | { readonly ok: true; readonly state: TState }
    | { readonly ok: false; readonly error: MoveError };

/**
 * What the outside world gives a game: the time and a source of randomness. Passing them in
 * (instead of calling Date.now / Math.random) keeps games pure and easy to test.
 */
export interface GameContext {
    /** Milliseconds since the epoch. */
    readonly now: number;
    /** Returns a number in [0, 1). */
    readonly random: () => number;
}

export const defaultContext = (): GameContext => ({ now: Date.now(), random: Math.random });

/** The fields every game's state has, whatever the game. */
export interface BaseGameState {
    readonly gameType: string;
    readonly result: GameResult;
    /** Whose turn it is. Real-time games (both play at once) keep this at 0 and ignore it. */
    readonly turn: Seat;
    /** Daily games: the day's power-up and who still has it (see daily/powerUps.ts). */
    readonly powerUp?: PowerUpState | null;
}

/** The power-up in a daily game. */
export interface PowerUpState {
    readonly id: string;
    /** Whether each seat can still use it (false if already used today). */
    readonly available: Readonly<Record<Seat, boolean>>;
    /** A seat that gets to move again after its next move (the "double-move" power-up). */
    readonly extraTurnFor: Seat | null;
}

/**
 * Ends a game in progress because `loser` forfeited (left, or timed out too often).
 * Returns the state unchanged if the game is already over.
 */
export const withForfeit = <TState extends BaseGameState>(state: TState, loser: Seat): TState =>
    state.result.status !== 'playing'
        ? state
        : { ...state, result: { status: 'won', winner: otherSeat(loser), line: null } };

/**
 * What every game in the engine provides. The server and web app only talk
 * to games through this, so adding a game never changes them.
 *
 * Rules for implementations:
 * - Pure: same input → same output; never mutate the state passed in.
 * - State is plain JSON (no classes, Maps or Sets), so it can be sent over a
 *   socket or saved as-is.
 * - The current result lives in `state.result`; it is updated by applyMove.
 * - `move` comes from the network: check its shape and answer an error
 *   (never throw) if it is malformed.
 */
export interface GameDefinition<TState extends BaseGameState, TMove, TConfig> {
    readonly type: string;
    /** True if both players play at the same time (no turns, no turn timer). */
    readonly realTime?: boolean;
    createState(config?: TConfig, ctx?: GameContext): TState;
    /** Every move `seat` could legally make now; empty if it is not their turn or the game is over. */
    getValidMoves(state: TState, seat: Seat): TMove[];
    applyMove(state: TState, move: TMove, seat: Seat, ctx?: GameContext): MoveOutcome<TState>;
    /** Time-based games: when the server must call `onDeadline` next (ms since epoch), or null. */
    deadline?(state: TState): number | null;
    /** Called by the server once `deadline` has passed (e.g. a race's time limit). */
    onDeadline?(state: TState, ctx: GameContext): TState;
}
