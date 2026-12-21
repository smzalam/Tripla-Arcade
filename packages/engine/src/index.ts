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

// Registry of every game
export * from './registry';
