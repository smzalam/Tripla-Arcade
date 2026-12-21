# @tripla/engine

The game rules, shared by the server (`apps/server`) and the web app (`apps/web`).

**The one rule of this package:** pure functions and plain-JSON data only. No sockets, no database, no DOM, no Node APIs.
That is what lets the server and the browser run exactly the same rules, and what makes everything here easy to test.

## Layout

```
src/
├── index.ts                  public API: everything other packages may import
├── core/                     building blocks shared by every game
│   ├── coords.ts             Coord {x, y}, "x,y" keys, the 8 directions
│   ├── board.ts              maps → boards: cells, void cells, walls, special cells, pieces
│   ├── lines.ts              "N in a row" detection (respects walls and void cells)
│   └── game.ts               Seat, GameResult, MoveError, and the GameDefinition interface
├── games/
│   └── ticTacToe/
│       ├── ticTacToe.ts      the rules
│       └── maps.ts           the classic map and win rule (daily maps come in Phase 7)
├── registry.ts               every game by type id (GAMES, GameType, getGame)
└── testing/boards.ts         test helper: build a board from a picture like ['X.O', '_..']
```

Tests sit next to the code they test (`*.test.ts`). Run them with `pnpm test` (or `pnpm test:watch` while working).

## Key ideas

- **Coordinates:** `x` is the column (0 = left), `y` is the row (0 = top).
- **Maps** are written as text: `'.'` is a cell, `'_'` is no cell (void), which is how non-square boards are made.
  Walls sit _between_ two neighbouring cells (diagonal neighbours too), never on a cell.
- **Seats, not players:** the engine knows seat `0` (moves first) and seat `1`. The server decides which real player sits where.
- **State is never changed in place.** `applyMove` returns `{ ok: true, state }` with a new state, or `{ ok: false, error }`,
  where `error` is `'game_over' | 'not_your_turn' | 'invalid_cell' | 'occupied'`, ready to send back to the client.
- **The result lives in `state.result`**: `{ status: 'playing' }`, `{ status: 'won', winner, line }` or `{ status: 'draw' }`.

## Adding a game

Implement `GameDefinition` (see `core/game.ts`): `createState`, `getValidMoves`, `applyMove`. Export it from `index.ts`
and add it to `GAMES` in `registry.ts`; the server can then host it with no other changes.
`games/ticTacToe/` is the reference example.
