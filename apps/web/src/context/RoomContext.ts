import type { GameType } from '@tripla/engine';
import type { RoomView, SessionInfo } from '@tripla/protocol';
import { createContext, useContext } from 'react';
import type { ClientResult } from '../lib/errors';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

/** Everything about "me, the server, and my room", in one place. Provided by RoomProvider. */
export interface RoomContextValue {
    readonly connection: ConnectionStatus;
    /** Who I am (null until the server's welcome arrives). */
    readonly session: SessionInfo | null;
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
}

export const RoomContext = createContext<RoomContextValue | null>(null);

export function useRoom(): RoomContextValue {
    const value = useContext(RoomContext);
    if (!value) throw new Error('useRoom must be used inside <RoomProvider>');
    return value;
}
