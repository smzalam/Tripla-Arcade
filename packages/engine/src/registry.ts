// Every playable game, by its type id. Add new games here.
import type { BaseGameState, GameDefinition } from './core/game';
import { TIC_TAC_TOE, ticTacToe } from './games/ticTacToe/ticTacToe';

export const GAMES = {
    // The key must be a literal (not ticTacToe.type, which is just `string`) so GameType is a union of names.
    [TIC_TAC_TOE]: ticTacToe,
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

/** The state of any game: what the server stores and sends without caring which game it is. */
export type AnyGameState = StateOf<GameType>;

/**
 * A game's rules, for code that handles every game the same way (the server).
 * Moves are `unknown` here because they arrive from the network; each game checks them itself.
 */
export type AnyGameDefinition = GameDefinition<BaseGameState, unknown, unknown>;

export const getGame = (type: GameType): AnyGameDefinition =>
    GAMES[type] as unknown as AnyGameDefinition;
