import { type Connect4State, type CoordKey, allCoords, connect4, toKey } from '@tripla/engine';
import { useMemo } from 'react';
import Board from '../components/Games/GameBoard/Board';
import type { GameViewProps } from './types';
import { winningCellsOf } from './winningCells';

const DISCS = { 0: '●', 1: '●' } as const;

/** Click anywhere in a column to drop a piece into it. */
function Connect4View({ state, seat, connected, onMove, targeting }: GameViewProps<Connect4State>) {
    const playable = useMemo<ReadonlySet<CoordKey>>(() => {
        if (!connected) return new Set();
        const columns = new Set(connect4.getValidMoves(state, seat).map((m) => m.column));
        return new Set(
            allCoords(state.board)
                .filter((c) => columns.has(c.x))
                .map(toKey),
        );
    }, [state, seat, connected]);

    return (
        <Board
            board={state.board}
            pieces={DISCS}
            playableCells={targeting?.cells ?? playable}
            winningCells={winningCellsOf(state)}
            dropAnimation
            describe={(at) => (playable.has(toKey(at)) ? `, drop in column ${at.x + 1}` : '')}
            onCellClick={(cell) =>
                targeting ? targeting.pick(cell) : void onMove({ column: cell.x })
            }
        />
    );
}

export default Connect4View;
