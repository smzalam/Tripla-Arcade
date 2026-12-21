import {
    type CoordKey,
    type UltimateState,
    cellsOfSmallBoard,
    getCell,
    toKey,
    ultimateTicTacToe,
} from '@tripla/engine';
import classNames from 'classnames';
import { useMemo } from 'react';
import { cellLabel } from '../components/Games/GameBoard/layout';
import Cell from '../components/Games/GameBoard/Cell';
import { GAME_INFO } from '../lib/games';
import type { GameViewProps } from './types';
import { winningCellsOf } from './winningCells';

const PIECES = GAME_INFO['ultimate-tic-tac-toe'].pieces;
const CELL_SIZE = 'h-8 w-8 sm:h-11 sm:w-11 xl:h-12 xl:w-12';

/** Nine small boards; the ones you may play in are outlined, finished ones show who won them. */
function UltimateView({ state, seat, connected, onMove, targeting }: GameViewProps<UltimateState>) {
    const playable = useMemo<ReadonlySet<CoordKey>>(
        () => new Set(connected ? ultimateTicTacToe.getValidMoves(state, seat).map(toKey) : []),
        [state, seat, connected],
    );
    const winning = winningCellsOf(state);
    const playing = state.result.status === 'playing';

    return (
        <div
            role="grid"
            aria-label="Ultimate Tic Tac Toe board"
            className="grid grid-cols-3 gap-2 sm:gap-3 p-1"
        >
            {state.smallBoards.map((outcome, b) => {
                const open = outcome === null;
                const active =
                    playing && open && (state.activeBoard === null || state.activeBoard === b);
                return (
                    <div
                        key={b}
                        className={classNames('relative grid grid-cols-3 rounded-lg p-1 border-4', {
                            'border-accent': active,
                            'border-transparent': !active,
                        })}
                    >
                        {cellsOfSmallBoard(b).map((at) => {
                            const cell = getCell(state.board, at);
                            const key = toKey(at);
                            const label = cell?.piece == null ? '' : PIECES[cell.piece];
                            return (
                                <div key={key} className="p-0.5">
                                    <Cell
                                        sizeClass={CELL_SIZE}
                                        piece={cell?.piece ?? null}
                                        label={label}
                                        special={null}
                                        playable={(targeting?.cells ?? playable).has(key)}
                                        winning={winning.has(key)}
                                        dim={playing && !active && !targeting}
                                        ariaLabel={cellLabel(at, label, `, small board ${b + 1}`)}
                                        onClick={() =>
                                            targeting ? targeting.pick(at) : void onMove(at)
                                        }
                                    />
                                </div>
                            );
                        })}
                        {!open && (
                            <div
                                className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 text-6xl sm:text-8xl font-bold text-accent"
                                aria-label={`Small board ${b + 1}: ${outcome === 'draw' ? 'draw' : `won by ${PIECES[outcome]}`}`}
                            >
                                {outcome === 'draw' ? '–' : PIECES[outcome]}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

export default UltimateView;
