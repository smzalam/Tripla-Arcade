# @tripla/server

The game server: Express (HTTP) + Socket.IO (real-time), running the shared rules from `@tripla/engine`.
Live rooms are kept **in memory**: a restart ends every game in progress (a database arrives in Phase 5 for accounts and results only).

## Run it

```bash
cp .env.example .env          # then set ALLOWED_ORIGINS at least
pnpm dev                      # restarts on every change
pnpm test                     # unit + integration tests
```

`GET /health` answers `{ status: 'ok', ... }`. In development, `GET /debug/rooms` lists every live room.

## Layout

```
src/
├── index.ts               entry point: read config, start listening, shut down cleanly on Ctrl+C / SIGTERM
├── app.ts                 builds the server (HTTP routes, Socket.IO, room manager) without starting it
├── config.ts              reads + checks environment variables; exits with a clear message if one is wrong
├── logger.ts              structured logs (pino): pretty in development, JSON in production
├── identity/
│   ├── sessions.ts        guest sessions: secret sessionId → public userId + nickname
│   └── nicknames.ts       random names like "Brave Falcon"
├── rooms/
│   ├── RoomManager.ts     all room rules: create, join, leave, move, rematch, reconnect window, idle cleanup
│   ├── roomCodes.ts       6-character codes without look-alike characters (no 0/O, 1/I/L)
│   └── view.ts            the RoomView snapshot sent to clients
└── sockets/
    └── handlers.ts        turns socket events into RoomManager calls; checks every payload
```

`RoomManager` has no socket code at all. It reports changes through callbacks, and `app.ts` turns those into broadcasts.
That is why it can be unit-tested with fake timers (`RoomManager.test.ts`), separately from the socket tests (`app.test.ts`).

## How a client talks to it

All events and payloads are typed in [`@tripla/protocol`](../../packages/protocol/src/index.ts).

1. Connect with `io(url, { auth: { sessionId } })`, sending the `sessionId` saved last time, if any.
2. The server replies with `welcome`: your session ({ sessionId, userId, nickname }) and the room you're in (or `null`).
   Save `sessionId` (localStorage) for next time. After a reconnect, trust `welcome.room`: if it's null, your room is gone.
3. Send requests (`room:create`, `room:join`, `room:leave`, `game:move`, `game:rematch`). Each gets exactly one reply
   through its acknowledgement: `{ ok: true, data }` or `{ ok: false, error }`.
4. Whenever your room changes, the server sends `room:update` with the **full** room snapshot. Just render the latest one.
   If you leave from one tab, your other tabs get `room:left`.

## Room rules

- One room per user; creating or joining another leaves the first.
- The game starts when the second player joins. From then on the room is locked to those two players.
- Leaving during a game forfeits it. A player who **disconnects** has 30 seconds to come back
  (their `reconnectBy` is in the snapshot) before it counts as leaving.
- Rematch: both players ask; the new game swaps who goes first.
- Rooms untouched for 30 minutes are closed (`room:closed`).
