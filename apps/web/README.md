# @tripla/web

The React client (Vite, Tailwind, framer-motion). It talks to `apps/server` over Socket.IO and
uses `@tripla/engine` to draw boards and work out which cells are playable.

## Running

From the repo root, `pnpm dev` starts this app and the server together. To run only the client:
`pnpm --filter @tripla/web dev` (needs the server on port 3001).

| Variable          | Meaning                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `VITE_SERVER_URL` | Game server URL. Defaults to `http://localhost:3001` in dev; required in production builds. |

## Layout

| Folder            | What's in it                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/`        | The socket, `postApi` for the /auth routes, error messages, game info                                                               |
| `src/context/`    | `RoomProvider` holds who the player is and their room, signs in/out, and sends requests to the server; also navigation and settings |
| `src/hooks/`      | `useSocketEvent` (one listener per event, removed on unmount), `useNow`                                                             |
| `src/pages/`      | Menu pages, plus `room/` for the waiting screen and the game screen                                                                 |
| `src/components/` | Board and cells, carousel, modals, navigation                                                                                       |

The server is the source of truth: after every change it sends a full `room:update` snapshot,
and the client only renders it. On every (re)connect the server sends `welcome` with the
player's session and current room, so a refresh drops the player back into their game.

Identity lives in an httpOnly session cookie set by the server, so page code never handles a
secret. On start-up the app calls `POST /auth/session` (which starts a guest if needed) and then
connects the socket with the cookie. Signing up, logging in or out reconnects the socket, and a
`BroadcastChannel` tells the browser's other tabs to do the same.
