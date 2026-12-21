import { type CoordKey, type TicTacToeState, ticTacToe, toKey } from '@tripla/engine';
import { useMemo } from 'react';
import Board from '../components/Games/GameBoard/Board';
import { GAME_INFO } from '../lib/games';
import type { GameViewProps } from './types';
import { winningCellsOf } from './winningCells';

function TicTacToeView({
    state,
    seat,
    connected,
    onMove,
    targeting,
}: GameViewProps<TicTacToeState>) {
    const playable = useMemo<ReadonlySet<CoordKey>>(
        () => new Set(connected ? ticTacToe.getValidMoves(state, seat).map(toKey) : []),
        [state, seat, connected],
    );
    return (
        <Board
            board={state.board}
            pieces={GAME_INFO['tic-tac-toe'].pieces}
            playableCells={targeting?.cells ?? playable}
            winningCells={winningCellsOf(state)}
            onCellClick={(cell) => (targeting ? targeting.pick(cell) : void onMove(cell))}
        />
    );
}

export default TicTacToeView;
