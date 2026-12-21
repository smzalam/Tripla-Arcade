import { useEffect, useState } from 'react';

/** The current time, refreshed every `intervalMs` while `active` (e.g. for a countdown). */
export function useNow(active: boolean, intervalMs = 1000): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) return;
        const id = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(id);
    }, [active, intervalMs]);
    return now;
}
