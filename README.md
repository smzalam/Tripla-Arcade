# Tripla Arcade

A daily two-player puzzle game, in the spirit of Wordle. Every day there is one puzzle, the same for
everyone: one of five games, played on that day's map with that day's rules, special cells and
power-up. You play it live against a friend. You get 5 attempts a day; a win ends your day and puts
you on the leaderboard.

The five games:

- **Tic Tac Toe**: three (or more) in a row on an unusual board.
- **Ultimate Tic Tac Toe**: nine small games inside one big one.
- **Connect 4**: drop pieces, stack them, connect four.
- **Quack Quad**: glide your ducks across the pond and claim cells (an original game).
- **Quill Thrill**: a typing race on a shared passage (an original game).

Full rules for Quack Quad and Quill Thrill are in [docs/games.md](docs/games.md); the in-app Guide
explains everything else.

## How a day works

- **The puzzle** comes from the date alone: a seeded generator picks the game, map, win rule,
  special cells and power-up, so there is no puzzle table and no cron job. The games rotate in
  shuffled 5-day blocks. Puzzle #1 was 2026-01-01.
- **Your day** is your local calendar day (the browser sends its time zone).
- **Attempts**: 5 a day. A daily room only counts if both players still have attempts left and are on
  the same puzzle day; otherwise it is marked "doesn't count". Each finished counted game uses one
  attempt for each player; a win ends that player's day.
- **Streak**: consecutive days with a win. It survives while today is still in progress, and resets
  when a day is missed or all 5 attempts are used without a win.
- **Leaderboard**: ranked by time to solve, from the start of your first daily game that day to the end
  of your winning game (so losses on the way count). Ties go to fewer attempts, then the earlier
  finish. A day's leaderboard is final 36 hours after it starts in UTC, once every time zone is done.
- **Practice rooms**: any game, standard rules, a map of your choice. They never count.
- **Turn timer** (optional, set by the host): when it runs out the server makes a random valid move for
  you; 3 timeouts in a row forfeits the game.
- **Guests** can play everything without signing up, under a random nickname. Signing up keeps the
  same player, so streaks carry over and work on other devices.

## Running it locally

Needs Node 22+ and pnpm (`corepack enable` sets pnpm up).

```sh
pnpm install
cp apps/server/.env.example apps/server/.env        # defaults work for local dev
cp apps/web/.env.example apps/web/.env.local
pnpm dev                                            # server on :3001, web on :5173
```

Open <http://localhost:5173>. To play against yourself, open a second browser profile or a private
window (each one is a separate guest) and join with the room code.

The database is Postgres. Locally it runs **inside the server** (PGlite) and saves to
`apps/server/.data/`, so there is nothing to install. Delete that folder to start fresh. Migrations
run automatically when the server starts.

### Environment variables

Server (`apps/server/.env`, see [.env.example](apps/server/.env.example)):

| Variable          | Needed         | What it is                                                                                     |
| ----------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| `ALLOWED_ORIGINS` | yes            | Comma-separated web origins allowed to connect, e.g. `http://localhost:5173`. No trailing `/`. |
| `PORT`            | no (3001)      | Port to listen on.                                                                             |
| `DATABASE_URL`    | in production  | `postgresql://...` (e.g. Neon). Unset locally: PGlite in `.data/`. `pglite:memory` for tests.  |
| `TRUST_PROXY`     | behind a proxy | Number of proxies in front of the server (most hosts: `1`), for correct client IPs.            |
| `NODE_ENV`        | in production  | `production` makes the session cookie `Secure` and requires a real Postgres URL.               |
| `LOG_LEVEL`       | no (info)      | `fatal` … `trace`, or `silent`.                                                                |

Web (`apps/web/.env.local`, read at **build** time):

| Variable          | What it is                                                |
| ----------------- | --------------------------------------------------------- |
| `VITE_SERVER_URL` | Address of the game server, e.g. `http://localhost:3001`. |

## Scripts

Run from the repo root.

| Command                                    | What it does                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                                 | Server and web app in watch mode.                                                                      |
| `pnpm test`                                | Unit and integration tests (engine + server, Vitest). The server's use an in-memory database.          |
| `pnpm e2e`                                 | End-to-end: starts a test server and a web build on ports 3199/5199, plays real games in two browsers. |
| `pnpm lint`                                | ESLint.                                                                                                |
| `pnpm typecheck`                           | TypeScript in every package.                                                                           |
| `pnpm build`                               | Production build of the web app (and type checks the rest).                                            |
| `pnpm format`                              | Prettier (`pnpm format:check` only checks).                                                            |
| `pnpm --filter @tripla/server db:generate` | New migration after changing `apps/server/src/db/schema.ts`.                                           |
| `pnpm --filter @tripla/server db:seed`     | Two demo accounts in the local database: `alice` and `bob`, password `password123`.                    |

First time running `pnpm e2e`: install a browser with
`pnpm --filter @tripla/e2e exec playwright install chromium`, or use an installed Chrome/Edge with
`PW_CHANNEL=chrome pnpm e2e` (or `msedge`).

## How it's built

```text
packages/engine     The rules: every game, maps, win rules, special cells, power-ups and the
                    daily puzzle generator. Pure TypeScript, no I/O; used by server and web.
packages/protocol   The messages and HTTP shapes shared by server and web.
apps/server         Express + Socket.IO. Rooms live in memory; players, sessions, daily progress
                    and results are in Postgres (Drizzle ORM).
apps/web            React + Vite + Tailwind. Renders what the server sends; never decides an outcome.
e2e                 Playwright tests that drive the real apps.
```

- **The server is the referee.** Clients send moves; the server checks them with the engine and sends
  the new room state to both players. The web app uses the same engine only to show which moves are
  legal.
- **Sessions** are an httpOnly cookie. A first visit creates a guest; signing up adds a username and
  password (argon2) to that same user.
- **One server instance.** Rooms and the day's progress cache are in memory, so run exactly one
  instance. Scaling out would need a shared store (e.g. Redis) and sticky sessions.

## CI

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on every push and on pull requests into
`main`: format check, lint, typecheck, tests and build, then the Playwright end-to-end tests. If they
fail, the Playwright report and traces are uploaded as a build artifact.
