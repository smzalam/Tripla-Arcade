import type { GameType, Seat } from '@tripla/engine';
import IMAGES from '../assets/images/images';

/** How each game is presented in the UI. The rules themselves live in @tripla/engine. */
export interface GameInfo {
    readonly name: string;
    readonly image: string;
    /** What each seat's pieces are called/shown as. */
    readonly pieces: Readonly<Record<Seat, string>>;
}

export const GAME_INFO: Record<GameType, GameInfo> = {
    'tic-tac-toe': { name: 'Tic Tac Toe', image: IMAGES.ttt, pieces: { 0: 'X', 1: 'O' } },
};
