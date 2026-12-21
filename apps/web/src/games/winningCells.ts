import { type BaseGameState, type CoordKey, toKey } from '@tripla/engine';

/** The cells of the winning line/shape, to highlight. */
export const winningCellsOf = (state: BaseGameState): ReadonlySet<CoordKey> =>
    new Set(state.result.status === 'won' && state.result.line ? state.result.line.map(toKey) : []);
