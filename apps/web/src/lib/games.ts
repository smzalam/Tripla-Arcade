import type { GameType, Seat } from '@tripla/engine';
import IMAGES from '../assets/images/images';

/** How each game is presented in the UI. The rules themselves live in @tripla/engine. */
export interface GameInfo {
    readonly name: string;
    readonly image: string;
    /** What each seat's pieces are called/shown as. */
    readonly pieces: Readonly<Record<Seat, string>>;
    /** One line for cards. */
    readonly tagline: string;
    /** The standard rules, in short sentences (Guide page and Details). */
    readonly rules: readonly string[];
}

export const GAME_INFO: Record<GameType, GameInfo> = {
    'tic-tac-toe': {
        name: 'Tic Tac Toe',
        image: IMAGES.ttt,
        pieces: { 0: 'X', 1: 'O' },
        tagline: 'Three in a row, on a different board every day.',
        rules: [
            'Take turns placing your piece on an empty cell.',
            'Get three in a row (any direction) to win.',
        ],
    },
    'ultimate-tic-tac-toe': {
        name: 'Ultimate Tic Tac Toe',
        image: IMAGES.ultttt,
        pieces: { 0: 'X', 1: 'O' },
        tagline: 'Nine small games inside one big one.',
        rules: [
            'The board is 9 small Tic Tac Toe boards.',
            'The cell you play sends your opponent to the matching small board.',
            'Win a small board with three in a row; if you are sent to a finished board, play in any open one.',
            'Win three small boards in a row to win the game.',
        ],
    },
    'connect-4': {
        name: 'Connect 4',
        image: IMAGES.connect4,
        pieces: { 0: 'Purple', 1: 'Yellow' },
        tagline: 'Drop pieces, stack them, connect four.',
        rules: [
            'Pick a column: your piece drops to the lowest free cell.',
            'Gaps and walls act as floors on daily maps.',
            'Connect four in a row (any direction) to win.',
        ],
    },
    'quack-quad': {
        name: 'Quack Quad',
        image: IMAGES.quackQuad,
        pieces: { 0: 'Purple', 1: 'Yellow' },
        tagline: 'Glide your ducks, claim the pond.',
        rules: [
            'You have two ducks. On your turn, pick one and a direction (8 ways).',
            'It glides until the edge, a wall, a gap or another duck stops it, and claims the cell it stops on.',
            "Landing on your opponent's cell flips it to you.",
            'Make a 2×2 square of your cells to win. After 30 moves each, most cells wins.',
        ],
    },
    'quill-thrill': {
        name: 'Quill Thrill',
        image: IMAGES.quillThrill,
        pieces: { 0: 'Purple', 1: 'Yellow' },
        tagline: 'A typing race against your opponent.',
        rules: [
            'Both of you type the same passage at the same time.',
            'A typo stops you until you fix it.',
            'First to finish wins. After 2 minutes, whoever got furthest wins.',
        ],
    },
};
