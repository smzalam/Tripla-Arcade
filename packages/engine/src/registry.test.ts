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
        expect(withForfeit(game.createState(), 0).result).toEqual({ status: 'won', winner: 1, line: null });
        expect(withForfeit(game.createState(), 1).result).toEqual({ status: 'won', winner: 0, line: null });
    });

    it('leaves a finished game alone', () => {
        const drawn = { ...game.createState(), result: { status: 'draw' } as const };
        expect(withForfeit(drawn, 0)).toBe(drawn);
    });
});
