// Every playable game, by its type id. Add new games here.
import type { BaseGameState, GameDefinition } from './core/game';
import { CONNECT_4, connect4 } from './games/connect4/connect4';
import { QUACK_QUAD, quackQuad } from './games/quackQuad/quackQuad';
import { QUILL_THRILL, quillThrill } from './games/quillThrill/quillThrill';
import { TIC_TAC_TOE, ticTacToe } from './games/ticTacToe/ticTacToe';
import {
    ULTIMATE_TIC_TAC_TOE,
    ultimateTicTacToe,
} from './games/ultimateTicTacToe/ultimateTicTacToe';

export const GAMES = {
    // Keys must be literals (not ticTacToe.type, which is just `string`) so GameType is a union of names.
    [TIC_TAC_TOE]: ticTacToe,
    [ULTIMATE_TIC_TAC_TOE]: ultimateTicTacToe,
    [CONNECT_4]: connect4,
    [QUACK_QUAD]: quackQuad,
    [QUILL_THRILL]: quillThrill,
} as const;

export type GameType = keyof typeof GAMES;

export const GAME_TYPES = Object.keys(GAMES) as GameType[];

export const isGameType = (value: unknown): value is GameType =>
    typeof value === 'string' && Object.hasOwn(GAMES, value);

type DefinitionOf<T extends GameType> = (typeof GAMES)[T];

/** The state type of a given game, e.g. StateOf<'tic-tac-toe'> = TicTacToeState. */
export type StateOf<T extends GameType> = ReturnType<DefinitionOf<T>['createState']>;

/** The move type of a given game. */
export type MoveOf<T extends GameType> = Parameters<DefinitionOf<T>['applyMove']>[1];

/** The config type of a given game (map, win rule, ...). */
export type ConfigOf<T extends GameType> = NonNullable<
    Parameters<DefinitionOf<T>['createState']>[0]
>;

/** The state of any game: what the server stores and sends without caring which game it is. */
export type AnyGameState = StateOf<GameType> & Pick<BaseGameState, 'powerUp'>;

/**
 * A game's rules, for code that handles every game the same way (the server).
 * Moves and configs are `unknown` here because they arrive from elsewhere; each game checks them itself.
 */
export type AnyGameDefinition = GameDefinition<BaseGameState, unknown, unknown>;

export const getGame = (type: GameType): AnyGameDefinition =>
    GAMES[type] as unknown as AnyGameDefinition;
