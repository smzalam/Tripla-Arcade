import {
    type Coord,
    type CoordKey,
    DIRECTION_NAMES,
    type DirectionName,
    type QuackQuadState,
    type Seat,
    claimsOf,
    glideTarget,
    otherSeat,
    sameCoord,
    toKey,
} from '@tripla/engine';
import classNames from 'classnames';
import { useMemo, useState } from 'react';
import Board from '../components/Games/GameBoard/Board';
import type { GameViewProps } from './types';
import { winningCellsOf } from './winningCells';

const NO_LABELS = { 0: '', 1: '' } as const; // claims are shown by colour alone

/** Pick one of your ducks, then click one of its highlighted landing cells. */
function QuackQuadView({
    state,
    seat,
    connected,
    onMove,
    targeting,
}: GameViewProps<QuackQuadState>) {
    const [selected, setSelected] = useState<0 | 1 | null>(null);
    const myTurn = connected && state.result.status === 'playing' && state.turn === seat;
    const duck = myTurn && selected !== null ? selected : null;

    /** For the selected duck: landing cell → direction. */
    const targets = useMemo(() => {
        const map = new Map<CoordKey, DirectionName>();
        if (duck === null) return map;
        for (const direction of DIRECTION_NAMES) {
            const to = glideTarget(state, state.ducks[seat][duck], direction);
            if (to) map.set(toKey(to), direction);
        }
        return map;
    }, [state, seat, duck]);

    const duckAt = (at: Coord): { owner: Seat; index: 0 | 1 } | null => {
        for (const owner of [0, 1] as const) {
            const index = state.ducks[owner].findIndex((d) => sameCoord(d, at));
            if (index === 0 || index === 1) return { owner, index };
        }
        return null;
    };

    // My ducks are clickable (to select), and so are the landing cells of the selected one.
    const playable = useMemo<ReadonlySet<CoordKey>>(() => {
        if (!myTurn) return new Set();
        return new Set([...state.ducks[seat].map(toKey), ...targets.keys()]);
    }, [myTurn, state, seat, targets]);

    const click = (at: Coord) => {
        if (targeting) return targeting.pick(at);
        const key = toKey(at);
        const direction = targets.get(key);
        if (duck !== null && direction) {
            setSelected(null);
            void onMove({ duck, direction });
            return;
        }
        const own = duckAt(at);
        if (own?.owner === seat) setSelected(own.index === selected ? null : own.index);
    };

    const movesLeft = (s: Seat) => Math.max(0, state.movesEach - state.moves[s]);

    return (
        <div className="flex flex-col items-center gap-3">
            <div className="flex gap-6 text-lg">
                <span>
                    You: {claimsOf(state.board, seat)} cells, {movesLeft(seat)} moves left
                </span>
                <span>
                    Them: {claimsOf(state.board, otherSeat(seat))} cells,{' '}
                    {movesLeft(otherSeat(seat))} moves left
                </span>
            </div>
            {myTurn && (
                <p className="text-lg text-accent">
                    {duck === null
                        ? 'Pick one of your ducks.'
                        : 'Now pick where it glides to (or the other duck).'}
                </p>
            )}
            <Board
                board={state.board}
                pieces={NO_LABELS}
                playableCells={targeting?.cells ?? playable}
                winningCells={winningCellsOf(state)}
                targetCells={new Set(targets.keys())}
                overlay={(at) => {
                    const d = duckAt(at);
                    if (!d) return null;
                    return (
                        <span
                            className={classNames(
                                'absolute inset-1 flex items-center justify-center rounded-full text-2xl sm:text-4xl',
                                d.owner === 0 ? 'bg-[#a78bfa]/60' : 'bg-[#fcd34d]/70',
                                { 'ring-4 ring-white': d.owner === seat && d.index === duck },
                            )}
                            aria-hidden
                        >
                            🦆
                        </span>
                    );
                }}
                describe={(at, cell) => {
                    const d = duckAt(at);
                    const parts = [];
                    if (d) parts.push(d.owner === seat ? 'your duck' : "opponent's duck");
                    if (cell.piece !== null)
                        parts.push(cell.piece === seat ? 'claimed by you' : 'claimed by opponent');
                    if (targets.has(toKey(at))) parts.push('glide here');
                    return parts.length ? `, ${parts.join(', ')}` : '';
                }}
                onCellClick={click}
            />
        </div>
    );
}

export default QuackQuadView;
