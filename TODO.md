# Tripla Arcade — Roadmap: refactor → deployment

Target architecture: a TypeScript monorepo with a shared rules engine.

```
packages/engine   pure TS game rules, shared by server and web, fully unit-tested
apps/server       Node + Socket.IO, live rooms in memory, DB only for users/results/daily config
apps/web          the existing Vite + React UI, converted to TS
```

Milestones are marked 🏁. Do not start a phase until the previous milestone is reached.

---

## Phase 0 — Decisions (answer these first; they shape later phases)

- [x] **Leaderboard metric:** from the start of the player's first game of their day to the end of their first winning game (losses before it count). Only daily-rules games count.
- [x] **Day boundary:** the player's **local** midnight, like Wordle. Details:
    - Puzzle number = days since launch, worked out from the player's IANA timezone (sent by the browser)
    - A room's puzzle date is fixed by the host when it is created; the joiner must be on the same puzzle date to play daily rules (otherwise only standard rules)
    - A game that starts before midnight counts for the day it started
    - A player's puzzle date can never go backward (changing the timezone can't replay a day)
    - A day's leaderboard is live, and final once that date has ended in every timezone
- [x] **Game picker:** only today's game, plus a history of previous days (date, game, map, the player's result)
- [x] **Turn timer expiry:** the server makes a random valid move for that player (from the engine's `getValidMoves`)
- [x] **Guests:** play without signing up; they get a random nickname (e.g. "Brave Falcon") and **do** appear on the leaderboard under it. Guest identity is saved per browser (not per tab); can be upgraded to a full account, keeping the history
- [x] **Database:** Postgres
- [x] **4th game:** **Quack Quad**, an original sliding/claiming board game. Rules in [docs/games.md](docs/games.md)
- [x] **Typing-race game:** named **Quill Thrill**; the daily twists apply as listed in [docs/games.md](docs/games.md)
- [x] **History:** view-only (date, game, map, the player's result)
- [x] **Timer, players who aren't moving:** forfeit after 3 timeouts in a row
- [x] Update the README's game list (Tic Tac Toe + Ultimate, Connect 4, Quill Thrill, Quack Quad)
- [x] **Wordle-style daily loop** (games stay live 2-player; no share card):
    - **Attempts:** each player gets **5 counted daily games** per day. A loss, draw or forfeit uses one; a **win ends your day** (like solving the Wordle)
    - **Day over** (won, or out of attempts): you can still play, but those games use standard rules and don't count. A room is "daily" only if **both** players still have attempts left on the same puzzle date
    - **Streak:** consecutive puzzle days with a win. A missed day, or running out of attempts, resets it to 0
    - **Stats:** days played, win %, current and best streak, and a "won on attempt" distribution (1–5, or ✗), like Wordle's guess distribution
    - **No sign-up needed:** guests get all of this, saved on the server under their guest id; an account only syncs it across devices
    - Leaderboard metric is unchanged (time to first win, losses before it count)

## Phase 1 — Monorepo setup

- [x] Install pnpm, then add `pnpm-workspace.yaml` and a root `package.json`
- [x] `git mv client apps/web` (keeps history)
- [x] Create `packages/engine` and an empty `apps/server` (leave the old `server/` running until 🏁 parity)
- [x] Shared `tsconfig.base.json`; add TypeScript to each package
- [x] Root ESLint + Prettier config; root scripts: `dev`, `build`, `lint`, `typecheck`, `test`
- [x] Vitest in `packages/engine` and `apps/server`
- [x] `.env.example` for `apps/server` and `apps/web`
- [x] `.nvmrc` pinning the Node version
- [x] Update `.gitignore` (the current `.server/` and `.client/` entries are wrong; fix the paths)

## Phase 2 — Rules engine (`packages/engine`)

No I/O, no sockets, no database: only pure functions and types.

- [x] Types: `Coord`, `Cell`, `Board`, walls as blocked edges between neighbouring cells (diagonals too), `Seat`. Void cells are simply absent from the board; player ids stay on the server
- [x] Game state: board, turn, `result` (`playing | won | draw`, with winner and winning line), move history. "Waiting for players" is a room concern, handled by the server in Phase 3
- [x] Interface every game implements (`GameDefinition`): `createState(config)`, `getValidMoves(state, seat)`, `applyMove(state, move, seat)` → `{ ok, state }` or `{ ok: false, error }`. The result is kept in `state.result` (no separate `getResult`)
- [x] Board helpers: `buildBoard` from a text map (with checks), `neighbours`, `isBlocked`, `setPiece`, `emptyCoords`, `isFull`
- [x] General line checker: `findLineThrough` / `findAnyLine`
- [x] Win-rule config: `{ kind: 'line', length, axes }`, with a standard preset per game
- [x] **Tic Tac Toe** on the engine (standard 3×3 as a map)
- [x] Tests: wins in every direction, draws, invalid moves (occupied, out of bounds, malformed, wrong turn, game over)
- [x] Tests: walls block lines; void cells on non-square maps

## Phase 3 — New server (`apps/server`)

- [x] Express app with `GET /health` (plus `GET /debug/rooms` outside production)
- [x] Socket.IO with **typed events**, in the new `packages/protocol`
- [x] CORS from `ALLOWED_ORIGINS`; env vars checked at startup with a clear error
- [x] Session middleware: guest `userId` + `sessionId` + random nickname, reconnecting as the same identity
- [x] `RoomManager` in memory: create, join, leave, look up (one room per user)
- [x] Short readable room codes (6 characters, no 0/O, 1/I/L)
- [x] Joining: `room_full` refusal; seats assigned; starts automatically with 2 players; room then locked to those two
- [x] Moves: checked by the engine, full room snapshot broadcast (`room:update`); refusals come back in the request's reply
- [x] Reset: both players must agree (rematch, seats swapped)
- [x] **Disconnect handling:** 30s to reconnect (several tabs = one player); otherwise forfeit, or the waiting room closes
- [x] Clean up idle rooms with a periodic sweep (30 min)
- [x] ~~Socket.IO admin UI~~ dropped: it is hosted on a third-party site and needs that site allowed in CORS. `/debug/rooms` + logs cover the same need
- [x] Structured logging (pino) in place of `console.log`
- [x] Integration tests: real clients through create → join → play to a win → rematch, leave, reconnect in time / too late, second tab, bad input

## Phase 4 — Move the web client to the new server

- [x] Convert to TS step by step (rename to `.tsx`, fix types file by file)
- [x] Read the socket URL from `VITE_SERVER_URL`; remove hard-coded `localhost:3001`
- [x] A `useSocketEvent` hook so each listener is registered once and removed correctly
- [x] Hold game state in one place (a context or reducer fed by server events)
- [x] Show the player's seat/symbol, "Your turn" / "Opponent's turn", the opponent's name
- [x] Waiting screen: copy-room-code button; show room full / room not found errors
- [x] Leave mid-game (with confirmation); rematch flow
- [x] Render boards of any size from engine state (void, wall, and special cells)
- [x] Highlight valid moves with `getValidMoves` from the engine
- [x] Delete dead code: `test.jsx`, `Connect4Game.jsx`, `MiniKahootGame.jsx`, `Header.jsx`, `Footer.jsx`, `helper_functions.js`, old auth forms
- [x] Remove unused dependencies: `mongoose`, `dotenv`, `react-scripts`, `stream-chat*`, `react-error-overlay`, `universal-cookie`; remove the `preinstall` script and `resolutions`
- [x] Fix small things: `<text>` → `<span>`, logs in render, the "uide" typo in `NavItems.js`, page title + favicon
- [x] `pnpm lint` and `pnpm typecheck` pass

Notes from doing it: the server now sends `welcome` (session + current room or `null`) on every connect, so a refresh rejoins the game and a room that expired while away is cleared; other tabs of the same player get `room:left`. The settings flag was renamed `darkMode` → `lightMode` (the old name was inverted). Auth forms were removed; Phase 5 rebuilds them. The carousel only shows games the engine has.

🏁 **Milestone: parity.** Two-tab Tic Tac Toe works end to end on the new stack. Then delete the old `server/` folder. ✅ Done: checked in a real browser with two players (win, rematch, refresh, leave/forfeit, bad code); old `server/` deleted.

## Phase 5 — Database & accounts

- [x] Set up the DB: Postgres through Drizzle. Locally Postgres runs inside the server ([PGlite](https://pglite.dev), nothing to install, saved in `apps/server/.data/`); production uses a real Postgres URL (Neon)
- [x] Schema: `users` (guests included: rows with no username/password) and `sessions`. The daily tables (`DailyConfig`, `DailyPowerUp`, `DailyProgress`, `UserStats`) and `GameResult` are added in Phases 7 and 9, next to the code that uses them
- [x] Persist guest sessions in the DB, so guests (and later their streaks) survive server restarts (checked by restarting the server)
- [x] Migrations (`pnpm db:generate`, applied by the server on start-up), plus a seed script (`pnpm db:seed`: alice / bob)
- [x] Auth routes: `POST /auth/session` (your user; starts a guest if needed), `/auth/signup`, `/auth/login`, `/auth/logout`
- [x] Passwords hashed with argon2id; session token in an httpOnly cookie, only its hash in the DB; **no password or session data in the client**
- [x] Socket auth: the handshake reads the session cookie; no valid cookie → refused with `not_signed_in`
- [x] Guest → account: signing up upgrades the guest in place (same user id), so everything they played is kept. Logging in to an existing account doesn't merge the guest's games
- [x] Rate-limit auth routes (failed attempts only) and new sessions; check input with zod; refuse other origins
- [x] Web: sign-up / log-in form on the Profile page (`type="password"`, error messages), log out; other tabs follow sign-in/out

Notes: sign-up, login and logout are refused while you're in a room (your game is tied to who you are). `SESSION_SECRET` was dropped from `.env.example`: sessions are random tokens checked against the DB, so nothing needs signing. Checked in a real browser: 13 account checks (sign up, second tab, logout and login followed by the other tab, wrong password, refresh, cookie hidden from scripts) plus the 16 two-player checks.

## Phase 6 — Remaining games

- [x] **Connect 4** in the engine: gravity drop; walls/void cells act as floors; standard 4-in-a-row rule plus tests
- [x] Connect 4 UI (click anywhere in a column, drop animation)
- [x] **Ultimate Tic Tac Toe** in the engine: the cell played sets the next sub-board; sub-board wins add up to the overall win (line or most boards); tests
- [x] Ultimate TTT UI (nested boards, active sub-board highlighted, decided boards show their winner)
- [x] **Quack Quad** in the engine: glide-until-blocked movement, claiming, flipping, 2×2 quad win, turn cap, passing when stuck; tests
- [x] Quack Quad UI (click a duck, then one of its highlighted landing cells; claimed-cell colours)
- [x] **Quill Thrill** (real-time, not turn-based): shared passage, countdown, progress reports, server speed check (`too_fast`), WPM/accuracy, finish detection, time limit enforced by a server timer; passage list
- [x] Quill Thrill UI (live highlighting, typos block progress, paste blocked, both players on a track, results with WPM/accuracy)
- [x] Quill Thrill twists in the engine: passage kinds (the "maps") and win rules (first / accuracy / fewest mistakes). Obstacle words, special words and power-ups move to Phase 7 with the rest of the daily twists
- [x] Game registry: server and web pick the implementation by `gameType`; one carousel card per real game
- [x] Room snapshots carry `serverTime` so clients correct for clock skew (countdowns)

## Phase 7 — The daily system

- [x] Map definitions per game in TS (`packages/engine/src/daily/maps.ts`): shapes, walls, special-cell slots; 8 Tic Tac Toe, 7 Connect 4, 7 Quack Quad maps. Ultimate uses the standard board with daily win rules; Quill Thrill's "maps" are passage kinds
- [x] Win-rule variants per game (line length, "most cells/boards", Quack Quad quad vs. most cells after N moves, Quill Thrill first/accuracy/fewest mistakes)
- [x] Special cells (`core/specials.ts`): Rubicon (extra turn), Trojan Horse (flip neighbours), Berlin Wall (knock down walls), each with its historical event
- [x] Power-ups (`daily/powerUps.ts`): Forced March (move twice) and Sabotage (remove an opponent's piece). More can be added later as content
- [x] Engine tests for every special cell and power-up, plus a year of seeded random playouts
- [x] `getDailyPuzzle(date)`: deterministic seeded generator (same date → same game/map/rules/cells/power-up). Games rotate in shuffled 5-day blocks with no repeats across blocks. **No DB table or cron job needed**
- [x] `GET /daily?tz=`: today's puzzle, the caller's progress, stats and recent history
- [x] One power-up per player per daily game day; the server checks it against the engine and records its use
- [x] Web: today's puzzle card on the game picker; Details modal shows the real map, rules, special cells with their history text
- [x] Web: power-up button in the game, targeting mode for Sabotage, "used" state
- [x] Daily vs. practice is chosen when the room is created ("Play today's puzzle" vs. "Practise <game>"), not a toggle. Practice rooms can be any game with standard rules and a map of your choice, never counted
- [x] Attempts: a daily room counts only if both players have attempts left and are on the same puzzle date; each finished counted game uses one; a win ends the day
- [x] Streaks: worked out from the stored days (no cron job); kept while today is in progress, reset when a day is missed or all attempts are used without a win
- [x] Web: "Daily #N · Attempt 2 of 5" in the game, "Day done" card with the result and a countdown to the next puzzle

## Phase 8 — Room settings & timer

- [x] Settings live in the **room** (`turnSeconds`, `mapId` for practice), not in browser state. Walls / power-ups are part of the daily puzzle rather than toggles
- [x] The host sets them on the waiting screen; the guest sees them; the server locks them when the game starts (`already_started`, `not_host`)
- [x] Server turn timer: deadline in the room view; on expiry a random valid move is made; forfeit after 3 timeouts in a row; reset by moving. The timer keeps running while a player is disconnected (that's what makes the 3-timeout forfeit work). Quill Thrill keeps its race time limit
- [x] Web: countdown from the server's deadline, corrected for clock skew
- [x] Settings modal keeps only the light/dark theme, saved in `localStorage`

## Phase 9 — Results, leaderboard, profile, guide

- [x] Save a `game_results` row at every game end (players, winner, forfeit, start/end times, daily or practice, counted or not, settings)
- [x] Track first-start and first-win time per user per day (`daily_progress`); only counted daily games count
- [x] `GET /leaderboard?date=&offset=`: ranked by time to solve, then attempt, then finish time; 50 per page; includes the caller's own rank; marked final 36h after the day starts in UTC
- [x] Leaderboard page (today + past days, paginated)
- [x] Stats modal (from the day-done card) and on the profile: days played, win %, current/best streak, "won on attempt" bar chart with a table for screen readers
- [x] Profile page: stats, today's power-up, change display name (`POST /me/nickname`), account. History is on the game picker
- [x] Guide page: each game's rules; how the daily puzzle, maps, walls, special cells, power-ups, attempts, timer and the leaderboard work

## Phase 10 — Polish

- [x] Responsive layout: menu becomes a bottom bar on phones, boards size to the screen; checked at 390px wide with no sideways scrolling
- [x] Loading, empty, and error states (today's puzzle, leaderboard, profile, join); reconnecting banner when the socket drops
- [x] Accessibility: boards are buttons with spoken labels ("Row 2, column 3: ..."), modals are native `<dialog>`s (focus trapped, Escape closes), stats chart has a table for screen readers, animations follow `prefers-reduced-motion`
- [ ] Sound effects (optional, with mute): skipped for now
- [x] Rewrite the README: what the game is, local setup, env vars, scripts, architecture, leaderboard rules, CI

## Phase 11 — Testing & CI

- [x] Engine coverage: every game, maps, win rules, special cells, power-ups, a year of daily puzzles played out
- [x] Server integration tests: rooms, reconnect, timer, power-up use, daily counting, result saving, leaderboard
- [x] End-to-end tests with Playwright (`e2e/`) using two browser contexts: practice game create → join → play → win → rematch → forfeit; today's daily puzzle → progress → leaderboard
- [x] GitHub Actions (`.github/workflows/ci.yml`) on every push and PR: install, format check, lint, typecheck, test, build, then e2e
- [ ] Branch protection on `main`: on GitHub, Settings → Branches → add a rule for `main`, require a pull request and the "Format, lint, typecheck, test, build" and "End-to-end (Playwright)" checks

## Phase 12 — Deployment

Hosting note: the server keeps long-lived WebSocket connections and in-memory rooms, so it needs a **long-running process** (Render, Fly.io, Railway, or a VPS), **not** serverless functions. The web app is static and can go on any static host.

- [ ] Pick hosts: web (Vercel / Netlify / Cloudflare Pages), server (Render / Fly.io / Railway), DB (Neon / Supabase for Postgres, or Atlas for Mongo)
- [ ] Dockerfile for `apps/server` (multi-stage, builds the engine too), or the host's Node build config
- [ ] Production env vars set on each host: `DATABASE_URL`, `ALLOWED_ORIGINS`, `TRUST_PROXY=1` (behind the host's proxy), `NODE_ENV=production`, `VITE_SERVER_URL`
- [ ] Run DB migrations as part of the deploy
- [ ] **Run one server instance** (rooms are in memory). If you ever scale out: Redis adapter + sticky sessions
- [ ] Graceful shutdown: on SIGTERM, tell players, finish saving results, then exit
- [ ] Custom domain + HTTPS for both (WebSockets then run over `wss://` automatically)
- [ ] Cookies: `Secure`, `SameSite` set correctly for the web ↔ server domains (easiest: put both under one domain, e.g. `app.` and `api.`)
- [ ] Health check pointed at `/health`
- [ ] Error tracking (e.g. Sentry) on both web and server
- [ ] Uptime monitor
- [ ] Automatic DB backups enabled; restore tested once
- [ ] Deploy automatically from `main` once CI passes; preview deploys for PRs on the web host
- [ ] Production smoke test: two devices on different networks play a full daily game; leaderboard updates

🏁 **Milestone: launch.**

## Phase 13 — After launch

- [ ] Watch errors and logs for the first week
- [ ] Add maps, special cells, and power-ups over time (only content changes, thanks to the engine)
- [ ] Quill Thrill twists still to do: obstacle words and special words (passage kinds and win rules are done)
- [ ] Clean up guests that never came back (no session left and no games), and expired sessions
- [ ] Anti-cheat for the leaderboard (e.g. flag a first win that seems impossibly fast, one account farming wins against a second account)
- [ ] Ideas: spectators, in-game chat, friends/challenges, matchmaking for players with no friend online
