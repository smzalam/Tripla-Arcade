import type { DailyResponse } from '@tripla/protocol';
import { createContext, useContext } from 'react';

/** Today's puzzle and your progress, stats and history (from GET /daily). Provided by DailyProvider. */
export interface DailyContextValue {
    /** Null until loaded. */
    readonly daily: DailyResponse | null;
    readonly error: string | null;
    /** Fetches it again (done by itself after each game and at local midnight). */
    refresh(): void;
}

export const DailyContext = createContext<DailyContextValue | null>(null);

export function useDaily(): DailyContextValue {
    const value = useContext(DailyContext);
    if (!value) throw new Error('useDaily must be used inside <DailyProvider>');
    return value;
}
