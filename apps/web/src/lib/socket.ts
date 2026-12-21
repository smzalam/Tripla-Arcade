import type { ClientToServerEvents, HandshakeAuth, ServerToClientEvents } from '@tripla/protocol';
import { type Socket, io } from 'socket.io-client';
import { localTimeZone } from './time';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const resolveServerUrl = (): string => {
    const url = import.meta.env.VITE_SERVER_URL;
    if (url) return url;
    if (import.meta.env.DEV) return 'http://localhost:3001';
    throw new Error('VITE_SERVER_URL is not set: the app does not know where the game server is.');
};

export const SERVER_URL = resolveServerUrl();

/**
 * The one socket the whole app shares. RoomProvider connects it once the browser has a
 * session cookie (from POST /auth/session). The cookie, not anything in page storage, says
 * who you are, so every tab in this browser is the same player.
 * (To test two players on one machine, use a normal window and a private/incognito one.)
 */
export const socket: GameSocket = io(SERVER_URL, {
    autoConnect: false,
    withCredentials: true, // send the session cookie to the server (a different port/origin)
    // Your time zone decides your puzzle day (like Wordle: a new puzzle at your local midnight).
    auth: (send) => send({ timeZone: localTimeZone() } satisfies HandshakeAuth),
});
