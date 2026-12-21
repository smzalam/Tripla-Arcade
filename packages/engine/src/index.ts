// Public API of @tripla/engine: the shared game rules.
// Rule for this package: pure functions and types only (no sockets, no database, no DOM).

// Core building blocks
export * from './core/coords';
export * from './core/game';
export * from './core/board';
export * from './core/lines';

// Games
export * from './games/ticTacToe/ticTacToe';
export * from './games/ticTacToe/maps';
export * from './games/ultimateTicTacToe/ultimateTicTacToe';
export * from './games/connect4/connect4';
export * from './games/connect4/maps';
export * from './games/quackQuad/quackQuad';
export * from './games/quillThrill/quillThrill';
export * from './games/quillThrill/passages';

// Registry of every game
export * from './registry';

// Special cells and the daily puzzle
export * from './core/specials';
export * from './daily/dates';
export * from './daily/random';
export * from './daily/maps';
export * from './daily/powerUps';
export * from './daily/daily';
