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
    | 'occupied'; // the cell already has a piece

export type MoveOutcome<TState> =
    | { readonly ok: true; readonly state: TState }
    | { readonly ok: false; readonly error: MoveError };

/**
 * What every game in the engine provides. The server and web app only talk
 * to games through this, so adding a game never changes them.
 *
 * Rules for implementations:
 * - Pure: same input → same output; never mutate the state passed in.
 * - State is plain JSON (no classes, Maps or Sets), so it can be sent over a
 *   socket or saved as-is.
 * - The current result lives in `state.result`; it is updated by applyMove.
 * - `move` comes from the network: check its shape and answer 'invalid_cell'
 *   (never throw) if it is malformed.
 */
/** The fields every game's state has, whatever the game. */
export interface BaseGameState {
    readonly gameType: string;
    readonly result: GameResult;
    readonly turn: Seat;
}

/**
 * Ends a game in progress because `loser` forfeited (left, or timed out too often).
 * Returns the state unchanged if the game is already over.
 */
export const withForfeit = <TState extends BaseGameState>(state: TState, loser: Seat): TState =>
    state.result.status !== 'playing'
        ? state
        : { ...state, result: { status: 'won', winner: otherSeat(loser), line: null } };

export interface GameDefinition<
    TState extends BaseGameState,
    TMove,
    TConfig,
> {
    readonly type: string;
    createState(config?: TConfig): TState;
    /** Every move `seat` could legally make now; empty if it is not their turn or the game is over. */
    getValidMoves(state: TState, seat: Seat): TMove[];
    applyMove(state: TState, move: TMove, seat: Seat): MoveOutcome<TState>;
}
