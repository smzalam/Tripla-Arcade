import type { Coord, CoordKey, Seat } from '@tripla/engine';
import type { PlayerView } from '@tripla/protocol';

/** What every game's view gets from the game screen. */
export interface GameViewProps<TState> {
    readonly state: TState;
    /** My seat. */
    readonly seat: Seat;
    readonly me: PlayerView;
    readonly opponent: PlayerView | undefined;
    /** False while disconnected: nothing is clickable. */
    readonly connected: boolean;
    /** The server's clock (ms since epoch), corrected for this device's clock being off. */
    readonly serverNow: () => number;
    /** Sends a move; resolves to an error message, or null if it was accepted. */
    readonly onMove: (move: unknown) => Promise<string | null>;
    /**
     * Set while the player is aiming a power-up (Sabotage): only these cells are clickable,
     * and a click picks the target instead of making a move.
     */
    readonly targeting: { readonly cells: ReadonlySet<CoordKey>; pick(at: Coord): void } | null;
}
