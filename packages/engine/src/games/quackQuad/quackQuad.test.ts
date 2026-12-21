import { describe, expect, it } from 'vitest';
import { getCell, setPiece } from '../../core/board';
import type { Coord } from '../../core/coords';
import type { Seat } from '../../core/game';
import { drawBoard } from '../../testing/boards';
import {
    type QuackQuadMove,
    type QuackQuadState,
    claimsOf,
    findQuad,
    glideTarget,
    quackQuad as qq,
} from './quackQuad';

const move = (state: QuackQuadState, m: QuackQuadMove) => {
    const outcome = qq.applyMove(state, m, state.turn);
    if (!outcome.ok) throw new Error(`${JSON.stringify(m)} refused: ${outcome.error}`);
    return outcome.state;
};

const claim = (state: QuackQuadState, seat: Seat, cells: Coord[]): QuackQuadState => ({
    ...state,
    board: cells.reduce((b, c) => setPiece(b, c, seat), state.board),
});

describe('Quack Quad: setup and gliding', () => {
    it('starts each player with two ducks in opposite corners, on claimed cells', () => {
        const state = qq.createState();
        expect(state.ducks[0]).toEqual([
            { x: 0, y: 0 },
            { x: 5, y: 5 },
        ]);
        expect(state.ducks[1]).toEqual([
            { x: 5, y: 0 },
            { x: 0, y: 5 },
        ]);
        expect(claimsOf(state.board, 0)).toBe(2);
        expect(claimsOf(state.board, 1)).toBe(2);
    });

    it('glides until the next step would hit a duck or the edge', () => {
        const state = qq.createState();
        const corner = { x: 0, y: 0 };
        expect(glideTarget(state, corner, 'E')).toEqual({ x: 4, y: 0 }); // stops before seat 1's duck
        expect(glideTarget(state, corner, 'SE')).toEqual({ x: 4, y: 4 }); // stops before its partner
        expect(glideTarget(state, corner, 'N')).toBeNull(); // the edge: can't move at all
    });

    it('stops at a wall and at a void cell', () => {
        const map = {
            id: 'm',
            name: 'M',
            layout: ['....', '....', '..._'],
            walls: [
                [
                    [1, 0],
                    [2, 0],
                ],
            ] as const,
        };
        const state = qq.createState({
            map,
            starts: {
                0: [
                    { x: 0, y: 0 },
                    { x: 0, y: 2 },
                ],
                1: [
                    { x: 3, y: 1 },
                    { x: 0, y: 1 },
                ],
            },
        });
        expect(glideTarget(state, { x: 0, y: 0 }, 'E')).toEqual({ x: 1, y: 0 }); // the wall
        expect(glideTarget(state, { x: 0, y: 2 }, 'E')).toEqual({ x: 2, y: 2 }); // the void cell
    });

    it('claims the landing cell, flipping an opponent claim', () => {
        let state = move(qq.createState(), { duck: 0, direction: 'E' }); // seat 0: (0,0) → (4,0)
        expect(getCell(state.board, { x: 4, y: 0 })?.piece).toBe(0);
        expect(state.turn).toBe(1);
        // Seat 1's duck at (0,5) glides north all the way to (0,0), which seat 0 had claimed.
        state = move(state, { duck: 1, direction: 'N' });
        expect(state.ducks[1][1]).toEqual({ x: 0, y: 0 });
        expect(getCell(state.board, { x: 0, y: 0 })?.piece).toBe(1);
        expect([claimsOf(state.board, 0), claimsOf(state.board, 1)]).toEqual([2, 3]);
    });

    it('refuses moves that go nowhere, malformed moves, and moves out of turn', () => {
        const state = qq.createState();
        expect(qq.applyMove(state, { duck: 0, direction: 'N' }, 0)).toEqual({
            ok: false,
            error: 'invalid_move',
        });
        expect(qq.applyMove(state, { duck: 2, direction: 'E' } as never, 0)).toEqual({
            ok: false,
            error: 'invalid_move',
        });
        expect(qq.applyMove(state, { duck: 0, direction: 'UP' } as never, 0)).toEqual({
            ok: false,
            error: 'invalid_move',
        });
        expect(qq.applyMove(state, null as never, 0)).toEqual({ ok: false, error: 'invalid_move' });
        expect(qq.applyMove(state, { duck: 0, direction: 'W' }, 1)).toEqual({
            ok: false,
            error: 'not_your_turn',
        });
    });

    it('lists every (duck, direction) that moves', () => {
        // Corner ducks can go 3 ways each.
        expect(qq.getValidMoves(qq.createState(), 0)).toHaveLength(6);
        expect(qq.getValidMoves(qq.createState(), 1)).toEqual([]);
    });
});

describe('Quack Quad: winning', () => {
    it('wins with a 2×2 square of your claims', () => {
        // Seat 0 already holds (3,0) (3,1) (4,1); gliding duck 0 east lands on (4,0) and completes the square.
        const state = move(
            claim(qq.createState(), 0, [
                { x: 3, y: 0 },
                { x: 3, y: 1 },
                { x: 4, y: 1 },
            ]),
            {
                duck: 0,
                direction: 'E',
            },
        );
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
        expect(state.result.status === 'won' && state.result.line).toHaveLength(4);
    });

    it('does not count a square with a wall between two of its cells', () => {
        const open = drawBoard(['XX.', 'XX.']);
        expect(findQuad(open, { x: 1, y: 1 }, 0)).toHaveLength(4);
        expect(
            findQuad(
                drawBoard(
                    ['XX.', 'XX.'],
                    [
                        [
                            [0, 0],
                            [1, 0],
                        ],
                    ],
                ),
                { x: 1, y: 1 },
                0,
            ),
        ).toBeNull();
        expect(
            findQuad(
                drawBoard(
                    ['XX.', 'XX.'],
                    [
                        [
                            [0, 0],
                            [1, 1],
                        ],
                    ],
                ),
                { x: 1, y: 1 },
                0,
            ),
        ).toBeNull(); // diagonal wall
        expect(findQuad(drawBoard(['XO.', 'XX.']), { x: 1, y: 1 }, 0)).toBeNull();
    });

    it('decides on claimed cells once both players reach the turn cap', () => {
        let state = qq.createState({ movesEach: 1 });
        state = move(state, { duck: 0, direction: 'E' }); // seat 0 claims a 3rd cell
        state = move(state, { duck: 0, direction: 'S' }); // seat 1 flips nothing new... claims (5,4)
        expect(state.result).toEqual({ status: 'draw' });

        let lopsided = claim(qq.createState({ movesEach: 1 }), 0, [{ x: 2, y: 2 }]);
        lopsided = move(move(lopsided, { duck: 0, direction: 'E' }), { duck: 0, direction: 'S' });
        expect(lopsided.result).toMatchObject({ status: 'won', winner: 0, line: null });
    });

    it('passes the turn back when the opponent cannot move', () => {
        // A 1-row pond: seat 1's ducks are boxed in at the right end.
        const map = { id: 'row', name: 'Row', layout: ['.....'] };
        const state = qq.createState({
            map,
            starts: {
                0: [
                    { x: 0, y: 0 },
                    { x: 1, y: 0 },
                ],
                1: [
                    { x: 3, y: 0 },
                    { x: 4, y: 0 },
                ],
            },
        });
        // Seat 0: (1,0) → (2,0). Now seat 1's ducks at (3,0) and (4,0) are stuck, so seat 1 passes.
        const after = move(state, { duck: 1, direction: 'E' });
        expect(after.result.status).toBe('playing');
        expect(after.turn).toBe(0);
    });

    it('refuses moves once the game is over', () => {
        const state = move(
            claim(qq.createState(), 0, [
                { x: 3, y: 0 },
                { x: 3, y: 1 },
                { x: 4, y: 1 },
            ]),
            {
                duck: 0,
                direction: 'E',
            },
        );
        expect(qq.applyMove(state, { duck: 0, direction: 'W' }, 1)).toEqual({
            ok: false,
            error: 'game_over',
        });
        expect(qq.getValidMoves(state, 1)).toEqual([]);
    });
});
