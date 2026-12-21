import {
    type AckResult,
    NOT_SIGNED_IN,
    type RoomCloseReason,
    type RoomView,
    type UserInfo,
} from '@tripla/protocol';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { postApi } from '../lib/api';
import { noteServerTime } from '../lib/clock';
import type { ClientResult } from '../lib/errors';
import { socket } from '../lib/socket';
import { type ConnectionStatus, RoomContext, type RoomContextValue } from './RoomContext';

const REQUEST_TIMEOUT_MS = 5000;
/** How long to wait before trying again when the server can't be reached. */
const RETRY_MS = 3000;
/** Tabs of this browser tell each other on this channel when the player signs in or out. */
const AUTH_CHANNEL = 'tripla-auth';

const CLOSE_NOTICES: Record<RoomCloseReason, string> = {
    idle: 'Your room was closed after 30 minutes without any activity.',
    server_shutdown: 'The server restarted, so your room was closed.',
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const COOKIE_BLOCKED_NOTICE =
    "Your browser didn't keep the game's sign-in cookie, so you can't play. Allow cookies for this site and refresh.";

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
    const [user, setUser] = useState<UserInfo | null>(null);
    const [room, setRoom] = useState<RoomView | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    /** Bumped by each new connect attempt (and on unmount), which cancels any older one. */
    const attempt = useRef(0);
    /** Socket refusals in a row since the last successful connect (to stop a sign-in loop). */
    const refusals = useRef(0);
    const authChannel = useRef<BroadcastChannel | null>(null);

    /**
     * Makes sure this browser has a session (a guest one if needed), then connects the socket,
     * retrying while the server can't be reached. Called on start-up, when the socket is
     * refused, and after signing in or out.
     */
    const connectAsUser = useCallback(async (waitFirst = false) => {
        const mine = ++attempt.current;
        const cancelled = () => attempt.current !== mine;
        if (waitFirst) await delay(RETRY_MS);
        while (!cancelled()) {
            const result = await postApi<UserInfo>('/auth/session');
            if (cancelled()) return;
            if (result.ok) {
                setUser(result.data);
                socket.connect();
                return;
            }
            setConnection('disconnected');
            await delay(RETRY_MS);
        }
    }, []);

    /** Reconnects as whoever the session cookie now says (after sign-up, login or logout). */
    const reconnect = useCallback(async () => {
        socket.disconnect();
        setConnection('connecting');
        await connectAsUser();
    }, [connectAsUser]);

    useEffect(() => {
        // It only sets state after awaiting the server, never synchronously in this effect.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void connectAsUser();

        // Another tab signed in or out: follow it.
        const channel =
            typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(AUTH_CHANNEL);
        if (channel) channel.onmessage = () => void reconnect();
        authChannel.current = channel;

        return () => {
            attempt.current += 1; // cancels a connect attempt still in progress
            channel?.close();
            socket.disconnect();
        };
    }, [connectAsUser, reconnect]);

    useSocketEvent('connect', () => {
        refusals.current = 0;
        setConnection('connected');
    });
    useSocketEvent('disconnect', () => setConnection('disconnected'));
    useSocketEvent('connect_error', (err) => {
        setConnection('disconnected');
        if (socket.active) return; // a network problem: Socket.IO keeps retrying by itself
        // The server refused us. No valid session cookie: get one and try again (but don't loop
        // forever if the browser won't store it). Anything else: try again shortly.
        if (err.message === NOT_SIGNED_IN) {
            refusals.current += 1;
            if (refusals.current > 2) return setNotice(COOKIE_BLOCKED_NOTICE);
            void connectAsUser();
        } else {
            void connectAsUser(true);
        }
    });

    // Keep our idea of the server clock up to date (for real-time games).
    useEffect(() => {
        if (room) noteServerTime(room.serverTime);
    }, [room]);

    // (Handlers always see the latest `room`: useSocketEvent calls the newest version of each one.)

    // On every (re)connect the server says who we are and which room we're in (maybe none any more).
    useSocketEvent('welcome', ({ user: welcomeUser, room: currentRoom }) => {
        setUser(welcomeUser);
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

    /* --------------------------------- Rooms -------------------------------- */

    const createRoom = useCallback<RoomContextValue['createRoom']>(async (createRequest) => {
        const result = await request<RoomView>(() =>
            socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:create', createRequest),
        );
        if (result.ok) setRoom(result.data);
        return result;
    }, []);

    const updateSettings = useCallback<RoomContextValue['updateSettings']>(async (settings) => {
        const result = await request<RoomView>(() =>
            socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:settings', { settings }),
        );
        if (result.ok) setRoom(result.data);
        return result;
    }, []);

    const joinRoom = useCallback<RoomContextValue['joinRoom']>(async (code) => {
        const result = await request<RoomView>(() =>
            socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:join', { code }),
        );
        if (result.ok) setRoom(result.data);
        return result;
    }, []);

    const leaveRoom = useCallback<RoomContextValue['leaveRoom']>(async () => {
        const result = await request(() =>
            socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('room:leave'),
        );
        // Even if the server says we weren't in a room, we aren't in one now.
        if (result.ok || result.error === 'not_in_room') setRoom(null);
        return result;
    }, []);

    const move = useCallback<RoomContextValue['move']>(
        (gameMove) =>
            request(() =>
                socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('game:move', { move: gameMove }),
            ),
        [],
    );

    const rematch = useCallback<RoomContextValue['rematch']>(
        () => request(() => socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('game:rematch')),
        [],
    );

    const activatePowerUp = useCallback<RoomContextValue['activatePowerUp']>(
        (target) =>
            request(() =>
                socket.timeout(REQUEST_TIMEOUT_MS).emitWithAck('game:powerup', { target }),
            ),
        [],
    );

    /* -------------------------------- Account ------------------------------- */

    /** After the server switched who this browser is: reconnect here, and tell the other tabs. */
    const identityChanged = useCallback(async () => {
        authChannel.current?.postMessage('changed');
        await reconnect();
    }, [reconnect]);

    const signUp = useCallback<RoomContextValue['signUp']>(
        async (username, password) => {
            const result = await postApi<UserInfo>('/auth/signup', { username, password });
            if (result.ok) await identityChanged();
            return result;
        },
        [identityChanged],
    );

    const logIn = useCallback<RoomContextValue['logIn']>(
        async (username, password) => {
            const result = await postApi<UserInfo>('/auth/login', { username, password });
            if (result.ok) await identityChanged();
            return result;
        },
        [identityChanged],
    );

    const logOut = useCallback<RoomContextValue['logOut']>(async () => {
        const result = await postApi<null>('/auth/logout');
        if (result.ok) await identityChanged(); // reconnecting starts a fresh guest
        return result;
    }, [identityChanged]);

    const setNickname = useCallback<RoomContextValue['setNickname']>(
        async (nickname) => {
            const result = await postApi<UserInfo>('/me/nickname', { nickname });
            if (result.ok) await identityChanged(); // the socket picks up the new name when it reconnects
            return result;
        },
        [identityChanged],
    );

    const dismissNotice = useCallback(() => setNotice(null), []);

    const value = useMemo<RoomContextValue>(
        () => ({
            connection,
            user,
            room,
            notice,
            dismissNotice,
            createRoom,
            updateSettings,
            joinRoom,
            leaveRoom,
            move,
            rematch,
            activatePowerUp,
            setNickname,
            signUp,
            logIn,
            logOut,
        }),
        [
            connection,
            user,
            room,
            notice,
            dismissNotice,
            createRoom,
            updateSettings,
            joinRoom,
            leaveRoom,
            move,
            rematch,
            activatePowerUp,
            setNickname,
            signUp,
            logIn,
            logOut,
        ],
    );

    return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}
