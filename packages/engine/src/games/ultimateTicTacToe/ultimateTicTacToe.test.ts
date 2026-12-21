import { describe, expect, it } from 'vitest';
import { setPiece } from '../../core/board';
import type { Seat } from '../../core/game';
import {
    type SmallBoardResult,
    type UltimateState,
    cellsOfSmallBoard,
    smallBoardOf,
    ultimateTicTacToe as uttt,
} from './ultimateTicTacToe';

/** A position: pieces as [x, y, seat], plus any overrides (small board results, active board, turn). */
const position = (
    pieces: [number, number, Seat][],
    overrides: Partial<
        Pick<UltimateState, 'smallBoards' | 'activeBoard' | 'turn' | 'winRule'>
    > = {},
): UltimateState => {
    let state = uttt.createState();
    for (const [x, y, seat] of pieces)
        state = { ...state, board: setPiece(state.board, { x, y }, seat) };
    return { ...state, ...overrides };
};

const move = (state: UltimateState, x: number, y: number) => {
    const outcome = uttt.applyMove(state, { x, y }, state.turn);
    if (!outcome.ok) throw new Error(`(${x},${y}) refused: ${outcome.error}`);
    return outcome.state;
};

const decided = (results: Record<number, SmallBoardResult>): SmallBoardResult[] =>
    Array.from({ length: 9 }, (_, b) => results[b] ?? null);

describe('Ultimate Tic Tac Toe', () => {
    it('numbers small boards in reading order', () => {
        expect(smallBoardOf({ x: 0, y: 0 })).toBe(0);
        expect(smallBoardOf({ x: 8, y: 0 })).toBe(2);
        expect(smallBoardOf({ x: 4, y: 4 })).toBe(4);
        expect(smallBoardOf({ x: 0, y: 8 })).toBe(6);
        expect(cellsOfSmallBoard(8)[0]).toEqual({ x: 6, y: 6 });
    });

    it('lets the first move go anywhere', () => {
        expect(uttt.getValidMoves(uttt.createState(), 0)).toHaveLength(81);
    });

    it('sends the opponent to the small board matching the cell just played', () => {
        // (4,3) is the top-middle cell of the centre board → the opponent must play in board 1.
        const state = move(uttt.createState(), 4, 3);
        expect(state.activeBoard).toBe(1);
        expect(uttt.getValidMoves(state, 1).every((c) => smallBoardOf(c) === 1)).toBe(true);
        expect(uttt.applyMove(state, { x: 0, y: 0 }, 1)).toEqual({
            ok: false,
            error: 'wrong_board',
        });
    });

    it('wins a small board with three in a row inside it', () => {
        const state = move(
            position(
                [
                    [0, 0, 0],
                    [1, 0, 0],
                ],
                { activeBoard: 0 },
            ),
            2,
            0,
        );
        expect(state.smallBoards[0]).toBe(0);
        expect(state.result.status).toBe('playing');
        expect(state.activeBoard).toBe(2);
    });

    it('does not count a line that crosses two small boards', () => {
        const state = move(
            position(
                [
                    [1, 0, 0],
                    [2, 0, 0],
                ],
                { activeBoard: 1 },
            ),
            3,
            0,
        );
        expect(state.smallBoards).toEqual(decided({}));
    });

    it('lets the opponent play anywhere when sent to a decided small board', () => {
        // (3,0) is the top-left cell of board 1, which sends the opponent to board 0: already won.
        const state = move(position([], { smallBoards: decided({ 0: 1 }), activeBoard: 1 }), 3, 0);
        expect(state.activeBoard).toBeNull();
        expect(uttt.applyMove(state, { x: 1, y: 1 }, 1)).toEqual({
            ok: false,
            error: 'wrong_board',
        });
        expect(uttt.getValidMoves(state, 1).some((c) => smallBoardOf(c) === 0)).toBe(false);
    });

    it('wins the game with three small boards in a row', () => {
        const before = position(
            [
                [6, 0, 0],
                [7, 0, 0],
            ],
            { smallBoards: decided({ 0: 0, 1: 0 }), activeBoard: 2 },
        );
        const state = move(before, 8, 0);
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
        expect(state.result.status === 'won' && state.result.line).toHaveLength(27);
    });

    it('is a draw when every small board is decided with no line', () => {
        const smallBoards = decided({ 0: 0, 1: 1, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 0 });
        const state = move(
            position(
                [
                    [6, 6, 1],
                    [7, 6, 1],
                ],
                { smallBoards, activeBoard: 8, turn: 1 },
            ),
            8,
            6,
        );
        expect(state.smallBoards[8]).toBe(1);
        expect(state.result).toEqual({ status: 'draw' });
    });

    it('with the "most boards" rule, counts small boards once all are decided', () => {
        const smallBoards = decided({ 0: 0, 1: 1, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 0 });
        const before = position(
            [
                [6, 6, 1],
                [7, 6, 1],
            ],
            {
                smallBoards,
                activeBoard: 8,
                turn: 1,
                winRule: { kind: 'most' },
            },
        );
        expect(move(before, 8, 6).result).toMatchObject({ status: 'won', winner: 1 });
    });

    it('refuses bad moves', () => {
        const state = move(uttt.createState(), 4, 4); // opponent sent to board 4
        expect(uttt.applyMove(state, { x: 4, y: 4 }, 1)).toEqual({ ok: false, error: 'occupied' });
        expect(uttt.applyMove(state, { x: 3, y: 3 }, 0)).toEqual({
            ok: false,
            error: 'not_your_turn',
        });
        expect(uttt.applyMove(state, { x: 9, y: 0 }, 1)).toEqual({
            ok: false,
            error: 'invalid_cell',
        });
        expect(uttt.applyMove(state, { x: '3', y: 3 } as never, 1)).toEqual({
            ok: false,
            error: 'invalid_cell',
        });
    });
});
