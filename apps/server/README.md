# @tripla/server

The game server: Express (HTTP) + Socket.IO (real-time), running the shared rules from `@tripla/engine`.
Live rooms are kept **in memory**: a restart ends every game in progress. Players (guests and accounts)
and their sessions are in **Postgres**, so they survive restarts.

## Run it

```bash
cp .env.example .env          # the defaults work for local development
pnpm dev                      # restarts on every change
pnpm test                     # unit + integration tests (each test file gets its own in-memory database)
pnpm db:seed                  # optional: demo accounts alice / bob, password "password123"
```

`GET /health` answers `{ status: 'ok', ... }`. In development, `GET /debug/rooms` lists every live room.

## The database

Locally there is nothing to install: with `DATABASE_URL` unset, Postgres runs **inside the server**
([PGlite](https://pglite.dev)) and saves to `apps/server/.data/` (git-ignored; delete it to start over).
Only one process can open that folder at a time, so stop the server before running `db:seed`.
In production `DATABASE_URL` must be a real Postgres URL (e.g. Neon); the code is the same either way.

Tables are defined in [`src/db/schema.ts`](src/db/schema.ts) with [Drizzle](https://orm.drizzle.team).
To change them: edit the schema, run `pnpm db:generate` to write a SQL migration into `drizzle/`,
and commit both. The server applies new migrations by itself when it starts.

## Layout

```
drizzle/                   SQL migrations, generated from the schema (never edit by hand)
src/
├── index.ts               entry point: read config, open + migrate the database, listen, shut down cleanly
├── app.ts                 builds the server (HTTP routes, Socket.IO, room manager) without starting it
├── config.ts              reads + checks environment variables; exits with a clear message if one is wrong
├── logger.ts              structured logs (pino): pretty in development, JSON in production
├── db/
│   ├── schema.ts          the tables: users (guests included) and sessions
│   ├── client.ts          opens PGlite or Postgres from DATABASE_URL; runs migrations
│   └── seed.ts            demo accounts for local development
├── http/
│   └── auth.ts            POST /auth/session, /signup, /login, /logout
├── identity/
│   ├── IdentityStore.ts   guests, accounts and sessions in the database
│   ├── passwords.ts       argon2id hashing
│   ├── sessionCookie.ts   the httpOnly session cookie
│   └── nicknames.ts       random names like "Brave Falcon"
├── rooms/
│   ├── RoomManager.ts     all room rules: create, join, leave, move, rematch, reconnect window, idle cleanup
│   ├── roomCodes.ts       6-character codes without look-alike characters (no 0/O, 1/I/L)
│   └── view.ts            the RoomView snapshot sent to clients
├── sockets/
│   └── handlers.ts        signs sockets in from the cookie; turns events into RoomManager calls
└── testing/
    └── database.ts        in-memory database for tests
```

`RoomManager` has no socket code at all. It reports changes through callbacks, and `app.ts` turns those into broadcasts.
That is why it can be unit-tested with fake timers (`RoomManager.test.ts`), separately from the socket tests (`app.test.ts`).

## Who you are: guests, accounts and sessions

- Everyone is a row in `users`. A first visit creates a **guest** with a random nickname; no sign-up needed.
- The browser holds a random session token in an **httpOnly cookie** (page scripts can't read it). The database
  stores only its SHA-256 hash. Sessions last a year from the last visit.
- **Sign up** turns the current guest into an account: same user id, so everything played so far is kept.
  The username (3–20 letters, digits, `_`; unique ignoring case) becomes the display name.
- **Log in** switches this browser to an existing account; the guest it was using stays as it was.
- Signing up, logging in and logging out each start a new token, and are refused while you're in a room.
- Passwords are hashed with argon2id. A wrong password and an unknown username get the same answer, in the same time.
- Failed sign-ups/logins are rate-limited per IP (10 per 15 minutes); so is starting new sessions.
  Behind a proxy (Render etc.) set `TRUST_PROXY=1` so the limit sees each player's real IP.
- `/auth` routes refuse requests from origins not in `ALLOWED_ORIGINS`, so other sites can't use the cookie.

## How a client talks to it

All events, payloads and HTTP routes are typed in [`@tripla/protocol`](../../packages/protocol/src/index.ts).

1. `POST /auth/session` with `credentials: 'include'`. This sets the session cookie (starting a guest if needed)
   and returns your user.
2. Connect the socket with `withCredentials: true`; the cookie goes with the handshake. Without a valid one the
   connection is refused with `connect_error` `not_signed_in`: go back to step 1.
3. The server sends `welcome`: your user ({ userId, nickname, username }) and the room you're in (or `null`).
   After a reconnect, trust `welcome.room`: if it's null, your room is gone.
4. Send requests (`room:create`, `room:join`, `room:leave`, `game:move`, `game:rematch`). Each gets exactly one reply
   through its acknowledgement: `{ ok: true, data }` or `{ ok: false, error }`.
5. Whenever your room changes, the server sends `room:update` with the **full** room snapshot. Just render the latest one.
   If you leave from one tab, your other tabs get `room:left`.
6. After signing up, logging in or out, reconnect the socket so it picks up the new identity.

## Room rules

- One room per user; creating or joining another leaves the first.
- The game starts when the second player joins. From then on the room is locked to those two players.
- Leaving during a game forfeits it. A player who **disconnects** has 30 seconds to come back
  (their `reconnectBy` is in the snapshot) before it counts as leaving.
- Rematch: both players ask; the new game swaps who goes first.
- Rooms untouched for 30 minutes are closed (`room:closed`).
