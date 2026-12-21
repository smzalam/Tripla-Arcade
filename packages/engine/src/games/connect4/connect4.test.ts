import { describe, expect, it } from 'vitest';
import { getCell } from '../../core/board';
import { drawBoard } from '../../testing/boards';
import { type Connect4State, connect4, dropTarget } from './connect4';

const play = (state: Connect4State, ...columns: number[]): Connect4State =>
    columns.reduce((s, column) => {
        const outcome = connect4.applyMove(s, { column }, s.turn);
        if (!outcome.ok) throw new Error(`column ${column} refused: ${outcome.error}`);
        return outcome.state;
    }, state);

describe('Connect 4: dropping pieces', () => {
    it('lets a piece fall to the bottom of an empty column', () => {
        const state = play(connect4.createState(), 3);
        expect(state.history).toEqual([{ x: 3, y: 5 }]);
        expect(getCell(state.board, { x: 3, y: 5 })?.piece).toBe(0);
    });

    it('stacks pieces on top of each other', () => {
        const state = play(connect4.createState(), 3, 3, 3);
        expect(state.history.map((c) => c.y)).toEqual([5, 4, 3]);
    });

    it('treats a void cell as a floor', () => {
        const board = drawBoard(['...', '...', '._.', '...']);
        expect(dropTarget(board, 1)).toEqual({ x: 1, y: 1 });
    });

    it('treats a wall as a floor', () => {
        const board = drawBoard(
            ['...', '...', '...'],
            [
                [
                    [0, 0],
                    [0, 1],
                ],
            ],
        );
        expect(dropTarget(board, 0)).toEqual({ x: 0, y: 0 });
    });

    it('enters a column at its highest existing cell', () => {
        const board = drawBoard(['_..', '...']);
        expect(dropTarget(board, 0)).toEqual({ x: 0, y: 1 });
    });

    it('refuses a full column and only offers columns with room', () => {
        const state = play(connect4.createState(), 0, 0, 0, 0, 0, 0);
        expect(connect4.applyMove(state, { column: 0 }, state.turn)).toEqual({
            ok: false,
            error: 'occupied',
        });
        expect(connect4.getValidMoves(state, state.turn).map((m) => m.column)).toEqual([
            1, 2, 3, 4, 5, 6,
        ]);
    });
});

describe('Connect 4: winning', () => {
    it('wins with four in a row across the bottom', () => {
        const state = play(connect4.createState(), 0, 0, 1, 1, 2, 2, 3);
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
        expect(state.result.status === 'won' && state.result.line).toHaveLength(4);
    });

    it('wins with four stacked in a column', () => {
        const state = play(connect4.createState(), 0, 1, 0, 1, 0, 1, 0);
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
    });

    it('wins diagonally', () => {
        // Seat 0 builds the rising diagonal (0,5) (1,4) (2,3) (3,2).
        const state = play(connect4.createState(), 0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3);
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
    });

    it('ends in a draw when the board fills with no line', () => {
        const map = { id: 'tiny', name: 'Tiny', layout: ['..', '..'] };
        let state = connect4.createState({ map });
        state = play(state, 0, 1, 1, 0);
        expect(state.result).toEqual({ status: 'draw' });
    });

    it('refuses moves after the game ends, out of turn, and malformed ones', () => {
        const won = play(connect4.createState(), 0, 0, 1, 1, 2, 2, 3);
        expect(connect4.applyMove(won, { column: 4 }, 1)).toEqual({
            ok: false,
            error: 'game_over',
        });

        const fresh = connect4.createState();
        expect(connect4.applyMove(fresh, { column: 0 }, 1)).toEqual({
            ok: false,
            error: 'not_your_turn',
        });
        for (const bad of [
            { column: 7 },
            { column: -1 },
            { column: 1.5 },
            { column: '2' },
            null,
            {},
        ]) {
            expect(connect4.applyMove(fresh, bad as never, 0)).toEqual({
                ok: false,
                error: 'invalid_cell',
            });
        }
        expect(connect4.getValidMoves(fresh, 1)).toEqual([]);
    });
});
