import { describe, expect, it } from 'vitest';
import { connect4 } from '../games/connect4/connect4';
import { quackQuad } from '../games/quackQuad/quackQuad';
import { ticTacToe } from '../games/ticTacToe/ticTacToe';
import { type MapDefinition, getCell, isBlocked } from './board';
import type { Seat } from './game';
import { SPECIALS, isSpecialId } from './specials';

const ttt = (map: MapDefinition, length = 3) =>
    ticTacToe.createState({ map, winRule: { kind: 'line', length, axes: 'all' } });

const playAll = <S extends { turn: Seat }>(
    game: {
        applyMove(
            state: S,
            move: never,
            seat: Seat,
        ): { ok: true; state: S } | { ok: false; error: string };
    },
    state: S,
    moves: unknown[],
): S =>
    moves.reduce<S>((s, m) => {
        const outcome = game.applyMove(s, m as never, s.turn);
        if (!outcome.ok) throw new Error(`refused: ${outcome.error}`);
        return outcome.state;
    }, state);

describe('special cells', () => {
    it('all have a name, history and description', () => {
        for (const s of Object.values(SPECIALS)) {
            expect(isSpecialId(s.id)).toBe(true);
            expect(s.name && s.historicalEvent && s.description).toBeTruthy();
        }
        expect(isSpecialId('toString')).toBe(false);
    });

    it('Rubicon: you move again, and it is used up', () => {
        const map: MapDefinition = {
            id: 't',
            name: 't',
            layout: ['...', '...', '...'],
            specials: [{ at: [1, 1], id: 'rubicon' }],
        };
        const state = playAll(ticTacToe, ttt(map), [{ x: 1, y: 1 }]);
        expect(state.turn).toBe(0);
        expect(getCell(state.board, { x: 1, y: 1 })?.special).toBeNull();
        expect(playAll(ticTacToe, state, [{ x: 0, y: 0 }]).turn).toBe(1);
    });

    it("Trojan Horse: the opponent's pieces next to it become yours (not diagonals, not through walls)", () => {
        const map: MapDefinition = {
            id: 't',
            name: 't',
            layout: ['...', '...', '...'],
            walls: [
                [
                    [1, 1],
                    [2, 1],
                ],
            ],
            specials: [{ at: [1, 1], id: 'trojan-horse' }],
        };
        // X 0,0 · O 1,0 · X 2,2 · O 2,1 · X 0,2 · O 0,1 ... then X takes the centre.
        let state = playAll(ticTacToe, ttt(map, 4), [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 2, y: 2 },
            { x: 2, y: 1 },
            { x: 2, y: 0 },
            { x: 0, y: 1 },
        ]);
        state = playAll(ticTacToe, state, [{ x: 1, y: 1 }]);
        expect(getCell(state.board, { x: 1, y: 0 })?.piece).toBe(0); // flipped
        expect(getCell(state.board, { x: 0, y: 1 })?.piece).toBe(0); // flipped
        expect(getCell(state.board, { x: 2, y: 1 })?.piece).toBe(1); // behind a wall: kept
    });

    it('Trojan Horse can win the game away from the cell played', () => {
        const map: MapDefinition = {
            id: 't',
            name: 't',
            layout: ['...', '...', '...'],
            specials: [{ at: [1, 2], id: 'trojan-horse' }],
        };
        // X holds both ends of the middle row, O the centre; X plays below the centre and flips it.
        const state = playAll(ticTacToe, ttt(map), [
            { x: 0, y: 1 },
            { x: 1, y: 1 }, // O in the centre
            { x: 2, y: 1 },
            { x: 0, y: 0 },
            { x: 1, y: 2 }, // X: flips the centre → row 1 is X X X
        ]);
        expect(state.result).toMatchObject({ status: 'won', winner: 0 });
    });

    it('Berlin Wall: walls around the cell come down', () => {
        const map: MapDefinition = {
            id: 't',
            name: 't',
            layout: ['...', '...', '...'],
            walls: [
                [
                    [1, 1],
                    [2, 1],
                ],
                [
                    [0, 0],
                    [1, 0],
                ],
            ],
            specials: [{ at: [1, 1], id: 'berlin-wall' }],
        };
        const state = playAll(ticTacToe, ttt(map), [{ x: 1, y: 1 }]);
        expect(isBlocked(state.board, { x: 1, y: 1 }, { x: 2, y: 1 })).toBe(false);
        expect(isBlocked(state.board, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(true); // not touching: stays
    });

    it('work in Connect 4 (where the piece lands) and Quack Quad (where the duck lands)', () => {
        const c4map: MapDefinition = {
            id: 'c',
            name: 'c',
            layout: Array<string>(6).fill('.......'),
            specials: [{ at: [3, 5], id: 'rubicon' }],
        };
        const c4 = playAll(connect4, connect4.createState({ map: c4map }), [{ column: 3 }]);
        expect(c4.turn).toBe(0);

        // Seat 0's duck at 0,0 glides east until the duck at 5,0 stops it, on 4,0: the special.
        const qqmap: MapDefinition = {
            id: 'q',
            name: 'q',
            layout: Array<string>(6).fill('......'),
            specials: [{ at: [4, 0], id: 'rubicon' }],
        };
        const qq = playAll(quackQuad, quackQuad.createState({ map: qqmap }), [
            { duck: 0, direction: 'E' },
        ]);
        expect(qq.ducks[0][0]).toEqual({ x: 4, y: 0 });
        expect(qq.turn).toBe(0);
    });
});
