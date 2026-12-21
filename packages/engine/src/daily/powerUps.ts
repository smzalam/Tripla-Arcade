import { type Board, allCoords, getCell, isBlocked, setPiece } from '../core/board';
import { type Coord, sameCoord } from '../core/coords';
import {
    type GameContext,
    type MoveOutcome,
    type PowerUpState,
    type Seat,
    otherSeat,
} from '../core/game';
import { smallBoardOf } from '../games/ultimateTicTacToe/ultimateTicTacToe';
import { type AnyGameState, getGame } from '../registry';

/**
 * Power-ups: each day has one (the same for everyone), and each player can use it once that day,
 * in one daily game. It's used on your turn, before your move.
 */
export type PowerUpId = 'forced-march' | 'sabotage';

export interface PowerUpInfo {
    readonly id: PowerUpId;
    readonly name: string;
    readonly description: string;
    /** True if using it means picking a cell. */
    readonly needsTarget: boolean;
}

export const POWER_UPS: Readonly<Record<PowerUpId, PowerUpInfo>> = {
    'forced-march': {
        id: 'forced-march',
        name: 'Forced March',
        description: 'After your next move, you move again.',
        needsTarget: false,
    },
    sabotage: {
        id: 'sabotage',
        name: 'Sabotage',
        description: "Remove one of your opponent's pieces, then make your move as usual.",
        needsTarget: true,
    },
};

export const isPowerUpId = (value: unknown): value is PowerUpId =>
    typeof value === 'string' && Object.hasOwn(POWER_UPS, value);

/** Can `seat` use the power-up right now? */
export const canUsePowerUp = (state: AnyGameState, seat: Seat): boolean =>
    state.result.status === 'playing' &&
    state.turn === seat &&
    state.powerUp?.available[seat] === true &&
    state.powerUp.extraTurnFor !== seat;

const opponentPieces = (board: Board, seat: Seat): Coord[] =>
    allCoords(board).filter((c) => getCell(board, c)?.piece === otherSeat(seat));

/** The cells Sabotage can be aimed at, for `seat`. */
export const sabotageTargets = (state: AnyGameState, seat: Seat): Coord[] => {
    switch (state.gameType) {
        case 'tic-tac-toe':
            return opponentPieces(state.board, seat);
        case 'ultimate-tic-tac-toe':
            // Only in small boards still being played.
            return opponentPieces(state.board, seat).filter(
                (c) => state.smallBoards[smallBoardOf(c)] === null,
            );
        case 'connect-4':
            // Only pieces with nothing resting on them, so nothing is left floating.
            return opponentPieces(state.board, seat).filter((c) => {
                const above = { x: c.x, y: c.y - 1 };
                const cell = getCell(state.board, above);
                return !cell || cell.piece === null || isBlocked(state.board, c, above);
            });
        case 'quack-quad': {
            // Claimed cells without a duck on them.
            const ducks = [...state.ducks[0], ...state.ducks[1]];
            return opponentPieces(state.board, seat).filter(
                (c) => !ducks.some((d) => sameCoord(d, c)),
            );
        }
        case 'quill-thrill':
            return [];
    }
};

const withPowerUp = <T extends AnyGameState>(state: T, powerUp: PowerUpState): T => ({
    ...state,
    powerUp,
});

/** Uses `seat`'s power-up (with a target cell for Sabotage). The turn stays with `seat`. */
export const usePowerUp = (
    state: AnyGameState,
    seat: Seat,
    target?: Coord | null,
): MoveOutcome<AnyGameState> => {
    const powerUp = state.powerUp;
    if (!powerUp || !isPowerUpId(powerUp.id) || !canUsePowerUp(state, seat)) {
        if (state.result.status !== 'playing') return { ok: false, error: 'game_over' };
        if (state.turn !== seat) return { ok: false, error: 'not_your_turn' };
        return { ok: false, error: 'no_power_up' };
    }
    const used: PowerUpState = { ...powerUp, available: { ...powerUp.available, [seat]: false } };

    if (powerUp.id === 'forced-march') {
        return { ok: true, state: withPowerUp(state, { ...used, extraTurnFor: seat }) };
    }

    // Sabotage
    if (!target || !Number.isInteger(target.x) || !Number.isInteger(target.y))
        return { ok: false, error: 'invalid_target' };
    if (!sabotageTargets(state, seat).some((c) => sameCoord(c, target)))
        return { ok: false, error: 'invalid_target' };
    if (state.gameType === 'quill-thrill') return { ok: false, error: 'invalid_target' };
    const at = { x: target.x, y: target.y };
    return {
        ok: true,
        state: withPowerUp({ ...state, board: setPiece(state.board, at, null) }, used),
    };
};

/**
 * Plays a move, with the daily extras on top of the game's own rules: after a Forced March,
 * the player moves again (if they can). Use this instead of calling the game's applyMove.
 */
export const playMove = (
    state: AnyGameState,
    move: unknown,
    seat: Seat,
    ctx?: GameContext,
): MoveOutcome<AnyGameState> => {
    const game = getGame(state.gameType);
    const outcome = game.applyMove(state, move, seat, ctx) as MoveOutcome<AnyGameState>;
    const powerUp = state.powerUp;
    if (!outcome.ok || !powerUp || powerUp.extraTurnFor !== seat) return outcome;

    const next = withPowerUp(outcome.state, { ...powerUp, extraTurnFor: null });
    if (next.result.status !== 'playing') return { ok: true, state: next };
    const again = { ...next, turn: seat };
    return { ok: true, state: game.getValidMoves(again, seat).length > 0 ? again : next };
};
