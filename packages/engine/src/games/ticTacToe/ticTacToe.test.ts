import { describe, expect, it } from 'vitest';
import { getCell } from '../../core/board';
import type { Seat } from '../../core/game';
import { type TicTacToeConfig, type TicTacToeState, ticTacToe } from './ticTacToe';

/** Plays moves in turn (seat 0, seat 1, seat 0, ...) and fails the test if any is refused. */
const play = (moves: [number, number][], config?: TicTacToeConfig): TicTacToeState => {
    let state = ticTacToe.createState(config);
    for (const [x, y] of moves) {
        const outcome = ticTacToe.applyMove(state, { x, y }, state.turn);
        if (!outcome.ok) throw new Error(`move ${x},${y} refused: ${outcome.error}`);
        state = outcome.state;
    }
    return state;
};

describe('createState', () => {
    it('starts on an empty classic 3×3 board with seat 0 to move', () => {
        const state = ticTacToe.createState();
        expect(state.gameType).toBe('tic-tac-toe');
        expect(state.board.width).toBe(3);
        expect(state.board.height).toBe(3);
        expect(state.turn).toBe(0);
        expect(state.result).toEqual({ status: 'playing' });
        expect(state.history).toEqual([]);
    });
});

describe('getValidMoves', () => {
    it('offers every empty cell to the player whose turn it is', () => {
        const state = play([[1, 1]]);
        const moves = ticTacToe.getValidMoves(state, 1);
        expect(moves).toHaveLength(8);
        expect(moves).not.toContainEqual({ x: 1, y: 1 });
    });

    it('offers nothing to the other player', () => {
        expect(ticTacToe.getValidMoves(ticTacToe.createState(), 1)).toEqual([]);
    });

    it('offers nothing once the game is over', () => {
        const won = play([
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
            [2, 0],
        ]);
        expect(ticTacToe.getValidMoves(won, won.turn)).toEqual([]);
    });
});

describe('applyMove', () => {
    it('places the piece, alternates turns and records history', () => {
        const state = play([
            [0, 0],
            [2, 2],
        ]);
        expect(getCell(state.board, { x: 0, y: 0 })?.piece).toBe(0);
        expect(getCell(state.board, { x: 2, y: 2 })?.piece).toBe(1);
        expect(state.turn).toBe(0);
        expect(state.history).toEqual([
            { x: 0, y: 0 },
            { x: 2, y: 2 },
        ]);
    });

    it('never changes the state it was given', () => {
        const before = ticTacToe.createState();
        const snapshot = JSON.parse(JSON.stringify(before));
        ticTacToe.applyMove(before, { x: 1, y: 1 }, 0);
        expect(before).toEqual(snapshot);
    });

    it('produces plain JSON state (safe to send over a socket)', () => {
        const state = play([
            [0, 0],
            [1, 1],
            [2, 2],
        ]);
        expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    });

    describe('refuses', () => {
        const fresh = ticTacToe.createState();

        it('a move out of turn', () => {
            expect(ticTacToe.applyMove(fresh, { x: 0, y: 0 }, 1)).toEqual({
                ok: false,
                error: 'not_your_turn',
            });
        });

        it('a move on an occupied cell', () => {
            const state = play([[0, 0]]);
            expect(ticTacToe.applyMove(state, { x: 0, y: 0 }, 1)).toEqual({
                ok: false,
                error: 'occupied',
            });
        });

        it.each([
            ['off the board', { x: 3, y: 0 }],
            ['negative', { x: -1, y: 0 }],
            ['not a whole number', { x: 0.5, y: 0 }],
            ['a string', { x: '1', y: 0 }],
            ['missing', {}],
            ['null', null],
        ])('a move that is %s', (_label, move) => {
            expect(ticTacToe.applyMove(fresh, move as never, 0)).toEqual({
                ok: false,
                error: 'invalid_cell',
            });
        });

        it('a move on a void cell', () => {
            const state = ticTacToe.createState({
                map: { id: 'd', name: 'Donut', layout: ['...', '._.', '...'] },
            });
            expect(ticTacToe.applyMove(state, { x: 1, y: 1 }, 0)).toEqual({
                ok: false,
                error: 'invalid_cell',
            });
        });

        it('any move after the game is over', () => {
            const won = play([
                [0, 0],
                [0, 1],
                [1, 0],
                [1, 1],
                [2, 0],
            ]);
            for (const seat of [0, 1] as Seat[]) {
                expect(ticTacToe.applyMove(won, { x: 2, y: 2 }, seat)).toEqual({
                    ok: false,
                    error: 'game_over',
                });
            }
        });
    });
});

describe('winning and drawing', () => {
    it.each([
        // X plays the first, third and fifth moves.
        [
            'a row',
            [
                [0, 0],
                [0, 1],
                [1, 0],
                [1, 1],
                [2, 0],
            ],
        ],
        [
            'a column',
            [
                [2, 0],
                [0, 0],
                [2, 1],
                [1, 1],
                [2, 2],
            ],
        ],
        [
            'the diagonal',
            [
                [0, 0],
                [1, 0],
                [1, 1],
                [2, 0],
                [2, 2],
            ],
        ],
        [
            'the anti-diagonal',
            [
                [2, 0],
                [0, 0],
                [1, 1],
                [1, 0],
                [0, 2],
            ],
        ],
    ] as [string, [number, number][]][])('seat 0 wins with %s', (_label, moves) => {
        const state = play(moves);
        expect(state.result.status).toBe('won');
        if (state.result.status !== 'won') return;
        expect(state.result.winner).toBe(0);
        expect(state.result.line).toHaveLength(3);
        expect(state.turn).toBe(0); // stays with the winner
    });

    it('seat 1 can win', () => {
        const state = play([
            [0, 0],
            [2, 0],
            [0, 1],
            [2, 1],
            [1, 1],
            [2, 2],
        ]);
        expect(state.result).toMatchObject({ status: 'won', winner: 1 });
    });

    it('reports the winning cells', () => {
        const state = play([
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
            [2, 0],
        ]);
        expect(state.result).toEqual({
            status: 'won',
            winner: 0,
            line: [
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 2, y: 0 },
            ],
        });
    });

    it('is a draw when the board fills with no line', () => {
        // X O X
        // X O O
        // O X X
        const state = play([
            [0, 0],
            [1, 0],
            [2, 0],
            [1, 1],
            [0, 1],
            [2, 1],
            [1, 2],
            [0, 2],
            [2, 2],
        ]);
        expect(state.result).toEqual({ status: 'draw' });
    });

    it('a win on the last empty cell is a win, not a draw', () => {
        // X O X
        // O X O
        // O X X  ← X's last move (bottom right) fills the board AND completes the diagonal
        const state = play([
            [0, 0],
            [1, 0],
            [2, 0],
            [0, 1],
            [1, 1],
            [2, 1],
            [1, 2],
            [0, 2],
            [2, 2],
        ]);
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
    });
});

describe('custom maps and rules', () => {
    it('a wall stops a line from counting', () => {
        const map = {
            id: 'w',
            name: 'Walled',
            layout: ['...', '...', '...'],
            walls: [
                [
                    [1, 0],
                    [2, 0],
                ],
            ],
        } as const;
        // X fills the top row, but the wall splits it; O never gets three.
        const state = play(
            [
                [0, 0],
                [0, 1],
                [1, 0],
                [1, 2],
                [2, 0],
            ],
            { map },
        );
        expect(state.result).toEqual({ status: 'playing' });
    });

    it('a longer line can be required on a bigger, non-square map', () => {
        const map = { id: 'big', name: 'Big', layout: ['....', '....', '_.._'] };
        const rule = { kind: 'line', length: 4, axes: 'all' } as const;

        const three = play(
            [
                [0, 0],
                [0, 1],
                [1, 0],
                [1, 1],
                [2, 0],
            ],
            { map, winRule: rule },
        );
        expect(three.result.status).toBe('playing');

        const four = play(
            [
                [0, 0],
                [0, 1],
                [1, 0],
                [1, 1],
                [2, 0],
                [2, 1],
                [3, 0],
            ],
            { map, winRule: rule },
        );
        expect(four.result).toMatchObject({ status: 'won', winner: 0 });
    });

    it('a draw counts only real cells, not void ones', () => {
        const map = { id: 'tiny', name: 'Tiny', layout: ['._', '._'] };
        const state = play(
            [
                [0, 0],
                [0, 1],
            ],
            { map },
        );
        expect(state.result).toEqual({ status: 'draw' });
    });
});
