import type { ServerToClientEvents } from '@tripla/protocol';
import { useEffect, useRef } from 'react';
import { socket } from '../lib/socket';

type Events = ServerToClientEvents & {
    connect: () => void;
    disconnect: () => void;
    connect_error: (err: Error) => void;
};

/**
 * Listens to a socket event for as long as the component is on screen.
 *
 * The listener is registered ONCE and removed on unmount. The latest `handler`
 * is kept in a ref, so it can use fresh state without re-subscribing.
 * (The old code re-registered listeners on every render and never removed
 * them, so each event ran its handler more and more times.)
 */
export function useSocketEvent<E extends keyof Events>(event: E, handler: Events[E]): void {
    const latest = useRef(handler);
    useEffect(() => {
        latest.current = handler;
    });

    useEffect(() => {
        const listener = ((...args: unknown[]) =>
            (latest.current as (...a: unknown[]) => void)(...args)) as Events[E];
        // Socket.IO's typings can't follow a generic event name, hence the casts.
        const s = socket as unknown as {
            on(e: string, l: unknown): void;
            off(e: string, l: unknown): void;
        };
        s.on(event, listener);
        return () => s.off(event, listener);
    }, [event]);
}
