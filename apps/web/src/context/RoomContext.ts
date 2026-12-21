import type { GameType } from '@tripla/engine';
import type { RoomView, UserInfo } from '@tripla/protocol';
import { createContext, useContext } from 'react';
import type { ClientResult } from '../lib/errors';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

/** Everything about "me, the server, and my room", in one place. Provided by RoomProvider. */
export interface RoomContextValue {
    readonly connection: ConnectionStatus;
    /** Who I am: a guest or an account (null until the server has answered). */
    readonly user: UserInfo | null;
    /** The room I'm in, exactly as the server last described it, or null. */
    readonly room: RoomView | null;
    /** A one-off message for the player (e.g. "your room was closed"). */
    readonly notice: string | null;
    dismissNotice(): void;

    createRoom(gameType: GameType): Promise<ClientResult<RoomView>>;
    joinRoom(code: string): Promise<ClientResult<RoomView>>;
    leaveRoom(): Promise<ClientResult>;
    move(move: unknown): Promise<ClientResult>;
    rematch(): Promise<ClientResult>;

    /** Turns this guest into an account (keeping everything they've done). */
    signUp(username: string, password: string): Promise<ClientResult<UserInfo>>;
    /** Switches this browser (every tab) to an existing account. */
    logIn(username: string, password: string): Promise<ClientResult<UserInfo>>;
    /** Signs out; this browser carries on as a new guest. */
    logOut(): Promise<ClientResult>;
}

export const RoomContext = createContext<RoomContextValue | null>(null);

export function useRoom(): RoomContextValue {
    const value = useContext(RoomContext);
    if (!value) throw new Error('useRoom must be used inside <RoomProvider>');
    return value;
}
