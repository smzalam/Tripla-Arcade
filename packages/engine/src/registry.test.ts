import { describe, expect, it } from 'vitest';
import { withForfeit } from './core/game';
import { GAME_TYPES, getGame, isGameType } from './registry';

describe('registry', () => {
    it('lists tic-tac-toe', () => {
        expect(GAME_TYPES).toContain('tic-tac-toe');
        expect(getGame('tic-tac-toe').type).toBe('tic-tac-toe');
    });

    it('recognises game types and rejects anything else', () => {
        expect(isGameType('tic-tac-toe')).toBe(true);
        expect(isGameType('chess')).toBe(false);
        expect(isGameType('toString')).toBe(false); // inherited object keys don't count
        expect(isGameType(42)).toBe(false);
    });

    it('lets generic code run any game', () => {
        const game = getGame('tic-tac-toe');
        const outcome = game.applyMove(game.createState(), { x: 0, y: 0 }, 0);
        expect(outcome.ok).toBe(true);
    });
});

describe('withForfeit', () => {
    const game = getGame('tic-tac-toe');

    it('makes the other seat the winner', () => {
        expect(withForfeit(game.createState(), 0).result).toEqual({
            status: 'won',
            winner: 1,
            line: null,
        });
        expect(withForfeit(game.createState(), 1).result).toEqual({
            status: 'won',
            winner: 0,
            line: null,
        });
    });

    it('leaves a finished game alone', () => {
        const drawn = { ...game.createState(), result: { status: 'draw' } as const };
        expect(withForfeit(drawn, 0)).toBe(drawn);
    });
});

describe('every game', () => {
    /** A tiny seeded random generator, so a failing playout can be repeated. */
    const seeded = (seed: number) => () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };

    it('is listed', () => {
        expect(GAME_TYPES).toEqual([
            'tic-tac-toe',
            'ultimate-tic-tac-toe',
            'connect-4',
            'quack-quad',
            'quill-thrill',
        ]);
    });

    for (const type of GAME_TYPES) {
        const game = getGame(type);
        if (game.realTime) continue; // no discrete moves to play out

        it(`${type}: random games only use moves the rules accept, always end, and stay plain JSON`, () => {
            for (let seed = 1; seed <= 30; seed++) {
                const random = seeded(seed);
                let state = game.createState();
                for (let turn = 0; turn < 500 && state.result.status === 'playing'; turn++) {
                    const moves = game.getValidMoves(state, state.turn);
                    expect(moves.length, `seed ${seed}: no moves offered mid-game`).toBeGreaterThan(
                        0,
                    );
                    const move = moves[Math.floor(random() * moves.length)];
                    const outcome = game.applyMove(state, move, state.turn);
                    expect(outcome.ok, `seed ${seed}: offered move refused`).toBe(true);
                    if (!outcome.ok) break;
                    state = outcome.state;
                    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
                }
                expect(state.result.status, `seed ${seed}: game never ended`).not.toBe('playing');
            }
        });
    }
});
