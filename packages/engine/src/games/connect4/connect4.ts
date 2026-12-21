import { type Board, type MapDefinition, buildBoard, getCell, isBlocked, isFull, setPiece } from '../../core/board';
import type { Coord } from '../../core/coords';
import { type GameDefinition, type GameResult, type Seat, otherSeat } from '../../core/game';
import { type LineWinRule, findLineThrough } from '../../core/lines';
import { CONNECT_4_STANDARD_MAP, CONNECT_4_STANDARD_RULE } from './maps';

export const CONNECT_4 = 'connect-4';

export interface Connect4Config {
    readonly map?: MapDefinition;
    readonly winRule?: LineWinRule;
}

/** A move is the column to drop a piece into (0 = leftmost). */
export interface Connect4Move {
    readonly column: number;
}

export interface Connect4State {
    readonly gameType: typeof CONNECT_4;
    readonly board: Board;
    readonly winRule: LineWinRule;
    readonly turn: Seat;
    readonly result: GameResult;
    /** Where each piece landed, in order. Seat 0 made the even-numbered ones. */
    readonly history: readonly Coord[];
}

const PLAYING: GameResult = { status: 'playing' };

/** The highest cell of a column (the one a piece enters through), or undefined if it has none. */
const topOf = (board: Board, column: number): Coord | undefined => {
    for (let y = 0; y < board.height; y++) {
        if (getCell(board, { x: column, y })) return { x: column, y };
    }
    return undefined;
};

/**
 * Where a piece dropped into `column` comes to rest, or undefined if the column is full or has
 * no cells. It enters at the top cell and falls while the cell below exists, is empty, and no
 * wall is in the way: so void cells, walls and the bottom edge all act as floors.
 */
export const dropTarget = (board: Board, column: number): Coord | undefined => {
    const top = topOf(board, column);
    if (!top || getCell(board, top)?.piece !== null) return undefined;
    let at = top;
    for (;;) {
        const below = { x: column, y: at.y + 1 };
        if (getCell(board, below)?.piece !== null || isBlocked(board, at, below)) return at;
        at = below;
    }
};

export const connect4: GameDefinition<Connect4State, Connect4Move, Connect4Config> = {
    type: CONNECT_4,

    createState(config = {}) {
        return {
            gameType: CONNECT_4,
            board: buildBoard(config.map ?? CONNECT_4_STANDARD_MAP),
            winRule: config.winRule ?? CONNECT_4_STANDARD_RULE,
            turn: 0,
            result: PLAYING,
            history: [],
        };
    },

    getValidMoves(state, seat) {
        if (state.result.status !== 'playing' || seat !== state.turn) return [];
        const moves: Connect4Move[] = [];
        for (let column = 0; column < state.board.width; column++) {
            if (dropTarget(state.board, column)) moves.push({ column });
        }
        return moves;
    },

    applyMove(state, move, seat) {
        if (state.result.status !== 'playing') return { ok: false, error: 'game_over' };
        if (seat !== state.turn) return { ok: false, error: 'not_your_turn' };

        const column = move?.column;
        if (!Number.isInteger(column) || column < 0 || column >= state.board.width || !topOf(state.board, column)) {
            return { ok: false, error: 'invalid_cell' };
        }
        const at = dropTarget(state.board, column);
        if (!at) return { ok: false, error: 'occupied' }; // the column is full

        const board = setPiece(state.board, at, seat);
        const line = findLineThrough(board, at, state.winRule);
        let result: GameResult = PLAYING;
        if (line) result = { status: 'won', winner: seat, line };
        else if (isFull(board)) result = { status: 'draw' };

        return {
            ok: true,
            state: {
                ...state,
                board,
                result,
                turn: result.status === 'playing' ? otherSeat(seat) : seat,
                history: [...state.history, at],
            },
        };
    },
};
