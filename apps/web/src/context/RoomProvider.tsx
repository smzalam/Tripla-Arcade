import type { AckResult, RoomCloseReason, RoomView, SessionInfo } from '@tripla/protocol';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useSocketEvent } from '../hooks/useSocketEvent';
import type { ClientResult } from '../lib/errors';
import { saveSessionId, socket } from '../lib/socket';
import { type ConnectionStatus, RoomContext, type RoomContextValue } from './RoomContext';

const REQUEST_TIMEOUT_MS = 5000;

const CLOSE_NOTICES: Record<RoomCloseReason, string> = {
    idle: 'Your room was closed after 30 minutes without any activity.',
    server_shutdown: 'The server restarted, so your room was closed.',
};

/**
 * Sends a request and waits for its reply, turning "no reply in time" into a 'timeout' error.
 * (With a timeout attached, Socket.IO's types lose the reply's type, so it is restated as T here.)
 */
async function request<T = null>(send: () => Promise<unknown>): Promise<ClientResult<T>> {
    try {
        return (await send()) as AckResult<T>;
    } catch {
        return { ok: false, error: 'timeout' };
    }
}

export function RoomProvider({ children }: { children: ReactNode }) {
    const [connection, setConnection] = useState<ConnectionStatus>('connecting');
    const [session, setSession] = useState<SessionInfo | null>(null);
    const [room, setRoom] = useState<RoomView | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    useEffect(() => {
        socket.connect();
        return () => {
            socket.disconnect();
        };
    }, []);

    useSocketEvent('connect', () => setConnection('connected'));
    useSocketEvent('disconnect', () => setConnection('disconnected'));

    // (Handlers always see the latest `room`: useSocketEvent calls the newest version of each one.)

    // On every (re)connect the server says who we are and which room we're in (maybe none any more).
    useSocketEvent('welcome', ({ session: welcomeSession, room: currentRoom }) => {
        saveSessionId(welcomeSession.sessionId);
        setSession(welcomeSession);
        if (room && !currentRoom) setNotice('You were away too long, so you left your last game.');
        setRoom(currentRoom);
    });
    useSocketEvent('room:update', setRoom);
    useSocketEvent('room:left', ({ code }) => {
        if (room?.code === code) setRoom(null);
    });
    useSocketEvent('room:closed', ({ code, reason }) => {
        if (room?.code === code) setRoom(null);
        setNotice(CLOSE_NOTICES[reason]);
    });

    const createRoom = useCallback<RoomContextValue['createRoom']>(async (gameType) => {
        const result = await request<RoomView>(() =>
            socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:create', { gameType }),
        );
        if (result.ok) setRoom(result.data);
        return result;
    }, []);

    const joinRoom = useCallback<RoomContextValue['joinRoom']>(async (code) => {
        const result = await request<RoomView>(() => socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:join', { code }));
        if (result.ok) setRoom(result.data);
        return result;
    }, []);

    const leaveRoom = useCallback<RoomContextValue['leaveRoom']>(async () => {
        const result = await request(() => socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:leave'));
        // Even if the server says we weren't in a room, we aren't in one now.
        if (result.ok || result.error === 'not_in_room') setRoom(null);
        return result;
    }, []);

    const move = useCallback<RoomContextValue['move']>(
        (gameMove) => request(() => socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('game:move', { move: gameMove })),
        [],
    );

    const rematch = useCallback<RoomContextValue['rematch']>(
        () => request(() => socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('game:rematch')),
        [],
    );

    const dismissNotice = useCallback(() => setNotice(null), []);

    const value = useMemo<RoomContextValue>(
        () => ({ connection, session, room, notice, dismissNotice, createRoom, joinRoom, leaveRoom, move, rematch }),
        [connection, session, room, notice, dismissNotice, createRoom, joinRoom, leaveRoom, move, rematch],
    );

    return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}
