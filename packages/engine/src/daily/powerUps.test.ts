import { describe, expect, it } from 'vitest';
import { getCell } from '../core/board';
import type { PowerUpState } from '../core/game';
import { connect4 } from '../games/connect4/connect4';
import { type TicTacToeState, ticTacToe } from '../games/ticTacToe/ticTacToe';
import type { AnyGameState } from '../registry';
import { playMove, sabotageTargets, usePowerUp } from './powerUps';

const withPowerUp = (state: AnyGameState, id: string): AnyGameState => {
    const powerUp: PowerUpState = { id, available: { 0: true, 1: true }, extraTurnFor: null };
    return { ...state, powerUp };
};

/** Plays the moves in order (whoever's turn it is). */
const play = (state: AnyGameState, ...moves: unknown[]): AnyGameState =>
    moves.reduce<AnyGameState>((s, m) => {
        const outcome = playMove(s, m, s.turn);
        if (!outcome.ok) throw new Error(`move refused: ${outcome.error}`);
        return outcome.state;
    }, state);

describe('Forced March', () => {
    it('gives the player a second move, once', () => {
        let state = withPowerUp(ticTacToe.createState(), 'forced-march');
        const used = usePowerUp(state, 0);
        expect(used.ok).toBe(true);
        if (!used.ok) return;
        state = play(used.state, { x: 0, y: 0 });
        expect(state.turn).toBe(0); // again!
        state = play(state, { x: 1, y: 0 });
        expect(state.turn).toBe(1); // and then back to normal
        expect(state.powerUp?.available).toEqual({ 0: false, 1: true });
    });

    it('cannot be used twice, or on the other player\u2019s turn', () => {
        const state = withPowerUp(ticTacToe.createState(), 'forced-march');
        expect(usePowerUp(state, 1)).toEqual({ ok: false, error: 'not_your_turn' });
        const used = usePowerUp(state, 0);
        if (!used.ok) throw new Error('should work');
        expect(usePowerUp(used.state, 0)).toEqual({ ok: false, error: 'no_power_up' });
    });

    it('does nothing in games without a power-up', () => {
        expect(usePowerUp(ticTacToe.createState(), 0)).toEqual({ ok: false, error: 'no_power_up' });
    });
});

describe('Sabotage', () => {
    it("removes an opponent's piece and keeps the turn", () => {
        let state = withPowerUp(ticTacToe.createState(), 'sabotage');
        state = play(state, { x: 0, y: 0 }, { x: 1, y: 1 }); // X, then O in the centre
        expect(usePowerUp(state, 0, { x: 0, y: 0 })).toEqual({
            ok: false,
            error: 'invalid_target',
        }); // own piece
        expect(usePowerUp(state, 0, null)).toEqual({ ok: false, error: 'invalid_target' });
        const used = usePowerUp(state, 0, { x: 1, y: 1 });
        expect(used.ok).toBe(true);
        if (!used.ok) return;
        expect(getCell((used.state as TicTacToeState).board, { x: 1, y: 1 })?.piece).toBeNull();
        expect(used.state.turn).toBe(0);
    });

    it('in Connect 4 only takes pieces with nothing on top', () => {
        let state = withPowerUp(connect4.createState(), 'sabotage');
        state = play(state, { column: 0 }, { column: 0 }, { column: 0 }, { column: 1 }); // seat 1 at (0,4) under X
        expect(sabotageTargets(state, 0)).toEqual([{ x: 1, y: 5 }]);
    });
});
