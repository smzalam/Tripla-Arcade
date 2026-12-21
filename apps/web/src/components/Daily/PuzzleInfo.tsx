import { type DailyPuzzle, createDailyState, sameCoord } from '@tripla/engine';
import { useMemo } from 'react';
import { GAME_INFO } from '../../lib/games';
import { specialIcon } from '../../lib/specials';
import Board from '../Games/GameBoard/Board';

const NOTHING = new Set<never>();

/** A read-only picture of the day's board (board games), with its walls, gaps and special cells. */
export function PuzzlePreview({ puzzle }: { puzzle: DailyPuzzle }) {
    const state = useMemo(() => createDailyState(puzzle, { 0: false, 1: false }), [puzzle]);
    if (!('board' in state) || state.gameType === 'ultimate-tic-tac-toe') return null;
    const ducks = state.gameType === 'quack-quad' ? state.ducks : null;
    return (
        <div className="pointer-events-none" aria-hidden>
            <Board
                board={state.board}
                pieces={
                    state.gameType === 'tic-tac-toe'
                        ? GAME_INFO['tic-tac-toe'].pieces
                        : { 0: '', 1: '' }
                }
                playableCells={NOTHING}
                winningCells={NOTHING}
                overlay={
                    ducks
                        ? (at) =>
                              [...ducks[0], ...ducks[1]].some((d) => sameCoord(d, at)) ? (
                                  <span
                                      className="absolute inset-1 flex items-center justify-center text-2xl"
                                      aria-hidden
                                  >
                                      🦆
                                  </span>
                              ) : null
                        : undefined
                }
                onCellClick={() => {}}
            />
        </div>
    );
}

/** The day's rules, special cells (with their history) and power-up. */
export function PuzzleRules({ puzzle }: { puzzle: DailyPuzzle }) {
    return (
        <div className="flex flex-col gap-4 text-text">
            <p className="text-xl">
                <span className="font-bold">How to win today:</span> {puzzle.rules}
            </p>
            {puzzle.specials.length > 0 && (
                <div>
                    <h4 className="text-lg font-bold">Special cells</h4>
                    <ul className="flex flex-col gap-2 mt-1">
                        {puzzle.specials.map((s) => (
                            <li key={s.id}>
                                <span className="text-accent text-xl mr-2" aria-hidden>
                                    {specialIcon(s.id)}
                                </span>
                                <span className="font-bold">{s.name}:</span> {s.description}
                                <p className="text-sm opacity-80 ml-7">{s.historicalEvent}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {puzzle.powerUp && (
                <p>
                    <span className="font-bold">Today&apos;s power-up, {puzzle.powerUp.name}:</span>{' '}
                    {puzzle.powerUp.description} You can use it once today, in one game.
                </p>
            )}
        </div>
    );
}
