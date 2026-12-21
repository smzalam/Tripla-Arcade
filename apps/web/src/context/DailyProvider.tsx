import type { DailyResponse } from '@tripla/protocol';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getApi } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { localTimeZone, msUntilLocalMidnight } from '../lib/time';
import { DailyContext, type DailyContextValue } from './DailyContext';
import { useRoom } from './RoomContext';

/**
 * Keeps today's puzzle and the player's progress fresh: loads it once we know who the player is,
 * and again whenever they switch accounts, a game in their room ends, they leave a room, or the
 * local date changes.
 */
export function DailyProvider({ children }: { children: ReactNode }) {
    const { user, room } = useRoom();
    const [daily, setDaily] = useState<DailyResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const latest = useRef(0);

    const refresh = useCallback(() => {
        const mine = ++latest.current;
        void getApi<DailyResponse>(`/daily?tz=${encodeURIComponent(localTimeZone())}`).then(
            (result) => {
                if (mine !== latest.current) return; // a newer request is on its way
                if (result.ok) {
                    setDaily(result.data);
                    setError(null);
                } else {
                    setError(errorMessage(result.error));
                }
            },
        );
    }, []);

    const userId = user?.userId ?? null;
    const roomFinished = room?.status === 'finished';
    const inRoom = room !== null;

    useEffect(() => {
        if (userId) refresh();
    }, [userId, roomFinished, inRoom, refresh]);

    // A new puzzle at local midnight.
    useEffect(() => {
        if (!userId) return;
        const id = setTimeout(refresh, msUntilLocalMidnight() + 1000);
        return () => clearTimeout(id);
    }, [userId, daily?.puzzle.date, refresh]);

    const value = useMemo<DailyContextValue>(
        () => ({ daily, error, refresh }),
        [daily, error, refresh],
    );
    return <DailyContext.Provider value={value}>{children}</DailyContext.Provider>;
}
