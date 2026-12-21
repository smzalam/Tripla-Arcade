import { type Board, buildBoard, getCell, setPiece } from '../../core/board';
import type { Coord } from '../../core/coords';
import { type GameDefinition, type GameResult, type Seat, otherSeat } from '../../core/game';

export const ULTIMATE_TIC_TAC_TOE = 'ultimate-tic-tac-toe';

/**
 * How the big game is won:
 * - 'line': three small boards in a row (the usual rule)
 * - 'most': once every small board is decided, whoever won more of them
 */
export interface UltimateWinRule {
    readonly kind: 'line' | 'most';
}

export interface UltimateConfig {
    readonly winRule?: UltimateWinRule;
}

/** A move is the cell to play, on the 9×9 grid. */
export type UltimateMove = Coord;

/** A small board's outcome: who won it, 'draw' if it filled up with no line, or null if still open. */
export type SmallBoardResult = Seat | 'draw' | null;

export interface UltimateState {
    readonly gameType: typeof ULTIMATE_TIC_TAC_TOE;
    /** All 81 cells as one 9×9 board. Small board b covers columns 3·(b%3)… and rows 3·⌊b/3⌋…. */
    readonly board: Board;
    readonly winRule: UltimateWinRule;
    /** One entry per small board, numbered 0–8 in reading order. */
    readonly smallBoards: readonly SmallBoardResult[];
    /** The small board the next move must be in, or null for "any open one". */
    readonly activeBoard: number | null;
    readonly turn: Seat;
    readonly result: GameResult;
    readonly history: readonly Coord[];
}

export const ULTIMATE_STANDARD_RULE: UltimateWinRule = { kind: 'line' };

const PLAYING: GameResult = { status: 'playing' };

/** The 8 lines of a 3×3 grid, as indexes 0–8 in reading order. */
const LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
] as const;

/** Which small board (0–8) a cell is in. */
export const smallBoardOf = (c: Coord): number => Math.floor(c.y / 3) * 3 + Math.floor(c.x / 3);

/** A cell's position (0–8) inside its own small board: also the small board the opponent is sent to. */
const positionInSmallBoard = (c: Coord): number => (c.y % 3) * 3 + (c.x % 3);

/** The 9 cells of small board b, in reading order. */
export const cellsOfSmallBoard = (b: number): Coord[] => {
    const x0 = (b % 3) * 3;
    const y0 = Math.floor(b / 3) * 3;
    const cells: Coord[] = [];
    for (let i = 0; i < 9; i++) cells.push({ x: x0 + (i % 3), y: y0 + Math.floor(i / 3) });
    return cells;
};

/** The first line of 3 where every entry is `seat`, as indexes, or null. */
const lineOf = (values: readonly unknown[], seat: Seat) =>
    LINES.find((line) => line.every((i) => values[i] === seat)) ?? null;

const isOpen = (state: Pick<UltimateState, 'smallBoards'>, b: number) =>
    state.smallBoards[b] === null;

const STANDARD_MAP = {
    id: 'uttt-standard',
    name: 'Classic',
    layout: Array(9).fill('.........') as string[],
};

export const ultimateTicTacToe: GameDefinition<UltimateState, UltimateMove, UltimateConfig> = {
    type: ULTIMATE_TIC_TAC_TOE,

    createState(config = {}) {
        return {
            gameType: ULTIMATE_TIC_TAC_TOE,
            board: buildBoard(STANDARD_MAP),
            winRule: config.winRule ?? ULTIMATE_STANDARD_RULE,
            smallBoards: Array<SmallBoardResult>(9).fill(null),
            activeBoard: null,
            turn: 0,
            result: PLAYING,
            history: [],
        };
    },

    getValidMoves(state, seat) {
        if (state.result.status !== 'playing' || seat !== state.turn) return [];
        const boards =
            state.activeBoard === null ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [state.activeBoard];
        return boards
            .filter((b) => isOpen(state, b))
            .flatMap(cellsOfSmallBoard)
            .filter((c) => getCell(state.board, c)?.piece === null);
    },

    applyMove(state, move, seat) {
        if (state.result.status !== 'playing') return { ok: false, error: 'game_over' };
        if (seat !== state.turn) return { ok: false, error: 'not_your_turn' };
        if (!Number.isInteger(move?.x) || !Number.isInteger(move?.y))
            return { ok: false, error: 'invalid_cell' };
        const cell = getCell(state.board, move);
        if (!cell) return { ok: false, error: 'invalid_cell' };

        const at = { x: move.x, y: move.y };
        const b = smallBoardOf(at);
        if (!isOpen(state, b) || (state.activeBoard !== null && state.activeBoard !== b)) {
            return { ok: false, error: 'wrong_board' };
        }
        if (cell.piece !== null) return { ok: false, error: 'occupied' };

        const board = setPiece(state.board, at, seat);

        // Did this move decide its small board?
        const pieces = cellsOfSmallBoard(b).map((c) => getCell(board, c)?.piece ?? null);
        const smallBoards = [...state.smallBoards];
        if (lineOf(pieces, seat)) smallBoards[b] = seat;
        else if (pieces.every((p) => p !== null)) smallBoards[b] = 'draw';

        // Did that decide the big game?
        const allDecided = smallBoards.every((r) => r !== null);
        let result: GameResult = PLAYING;
        const bigLine = lineOf(smallBoards, seat);
        if (state.winRule.kind === 'line' && bigLine) {
            result = { status: 'won', winner: seat, line: bigLine.flatMap(cellsOfSmallBoard) };
        } else if (allDecided) {
            const won = (s: Seat) => smallBoards.filter((r) => r === s).length;
            if (state.winRule.kind === 'most' && won(0) !== won(1)) {
                result = { status: 'won', winner: won(0) > won(1) ? 0 : 1, line: null };
            } else {
                result = { status: 'draw' };
            }
        }

        // The opponent plays in the small board matching where this move was; if that one is
        // decided, they may play in any open one.
        const next = positionInSmallBoard(at);
        return {
            ok: true,
            state: {
                ...state,
                board,
                smallBoards,
                activeBoard: isOpen({ smallBoards }, next) ? next : null,
                result,
                turn: result.status === 'playing' ? otherSeat(seat) : seat,
                history: [...state.history, at],
            },
        };
    },
};
