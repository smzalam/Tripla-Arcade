import {
    type Board,
    type MapDefinition,
    buildBoard,
    emptyCoords,
    getCell,
    isFull,
    setPiece,
} from '../../core/board';
import type { Coord } from '../../core/coords';
import { type GameDefinition, type GameResult, type Seat, otherSeat } from '../../core/game';
import type { LineWinRule } from '../../core/lines';
import { lineAfterMove, triggerSpecial } from '../../core/specials';
import { TIC_TAC_TOE_STANDARD_MAP, TIC_TAC_TOE_STANDARD_RULE } from './maps';

export const TIC_TAC_TOE = 'tic-tac-toe';

export interface TicTacToeConfig {
    /** Defaults to the classic 3×3 board. */
    readonly map?: MapDefinition;
    /** Defaults to 3 in a row, any direction. */
    readonly winRule?: LineWinRule;
}

/** A move is the cell to place your piece on. */
export type TicTacToeMove = Coord;

export interface TicTacToeState {
    readonly gameType: typeof TIC_TAC_TOE;
    readonly board: Board;
    readonly winRule: LineWinRule;
    /** Whose turn it is. Seat 0 moves first (shown as X), seat 1 second (O). */
    readonly turn: Seat;
    readonly result: GameResult;
    /** Every move so far, in order. Seat 0 made the even-numbered ones. */
    readonly history: readonly TicTacToeMove[];
}

const PLAYING: GameResult = { status: 'playing' };

export const ticTacToe: GameDefinition<TicTacToeState, TicTacToeMove, TicTacToeConfig> = {
    type: TIC_TAC_TOE,

    createState(config = {}) {
        return {
            gameType: TIC_TAC_TOE,
            board: buildBoard(config.map ?? TIC_TAC_TOE_STANDARD_MAP),
            winRule: config.winRule ?? TIC_TAC_TOE_STANDARD_RULE,
            turn: 0,
            result: PLAYING,
            history: [],
        };
    },

    getValidMoves(state, seat) {
        if (state.result.status !== 'playing' || seat !== state.turn) return [];
        return emptyCoords(state.board);
    },

    applyMove(state, move, seat) {
        if (state.result.status !== 'playing') return { ok: false, error: 'game_over' };
        if (seat !== state.turn) return { ok: false, error: 'not_your_turn' };

        // Moves arrive from the network, so don't trust their shape (e.g. "1" instead of 1).
        if (!Number.isInteger(move?.x) || !Number.isInteger(move?.y)) {
            return { ok: false, error: 'invalid_cell' };
        }
        const cell = getCell(state.board, move);
        if (!cell) return { ok: false, error: 'invalid_cell' };
        if (cell.piece !== null) return { ok: false, error: 'occupied' };

        const at = { x: move.x, y: move.y }; // copy, so no outside object ends up in the state
        const special = triggerSpecial(setPiece(state.board, at, seat), at, seat);
        const board = special.board;
        const win = lineAfterMove(board, at, seat, state.winRule, special.fired);

        let result: GameResult = PLAYING;
        if (win) result = { status: 'won', winner: win.winner, line: win.line };
        else if (isFull(board)) result = { status: 'draw' };
        const again = special.extraTurn;

        return {
            ok: true,
            state: {
                ...state,
                board,
                result,
                turn: result.status === 'playing' && !again ? otherSeat(seat) : seat,
                history: [...state.history, at],
            },
        };
    },
};
