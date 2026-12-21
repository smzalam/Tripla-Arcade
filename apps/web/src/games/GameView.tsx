import type { AnyGameState } from '@tripla/engine';
import Connect4View from './Connect4View';
import QuackQuadView from './QuackQuadView';
import QuillThrillView from './QuillThrillView';
import TicTacToeView from './TicTacToeView';
import type { GameViewProps } from './types';
import UltimateView from './UltimateView';

/** Picks the right view for the game being played. */
function GameView(props: GameViewProps<AnyGameState>) {
    const { state } = props;
    switch (state.gameType) {
        case 'tic-tac-toe':
            return <TicTacToeView {...props} state={state} />;
        case 'connect-4':
            return <Connect4View {...props} state={state} />;
        case 'ultimate-tic-tac-toe':
            return <UltimateView {...props} state={state} />;
        case 'quack-quad':
            return <QuackQuadView {...props} state={state} />;
        case 'quill-thrill':
            return <QuillThrillView {...props} state={state} />;
    }
}

export default GameView;
