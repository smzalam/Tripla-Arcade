import type { ClientToServerEvents, HandshakeAuth, ServerToClientEvents } from '@tripla/protocol';
import { type Socket, io } from 'socket.io-client';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SESSION_KEY = 'tripla.sessionId';

const serverUrl = (): string => {
    const url = import.meta.env.VITE_SERVER_URL;
    if (url) return url;
    if (import.meta.env.DEV) return 'http://localhost:3001';
    throw new Error('VITE_SERVER_URL is not set: the app does not know where the game server is.');
};

/**
 * Your session id is kept in localStorage, so the whole browser is one player:
 * refreshing or opening a second tab keeps the same identity.
 * (To test two players on one machine, use a normal window and a private/incognito one.)
 */
export const saveSessionId = (sessionId: string) => localStorage.setItem(SESSION_KEY, sessionId);

/**
 * The one socket the whole app shares. It connects when RoomProvider mounts.
 * `auth` is a function so the latest saved session id is sent on every reconnect.
 */
export const socket: GameSocket = io(serverUrl(), {
    autoConnect: false,
    auth: (send) => {
        const auth: HandshakeAuth = { sessionId: localStorage.getItem(SESSION_KEY) ?? undefined };
        send(auth as Record<string, unknown>);
    },
});
