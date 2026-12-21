/** The browser's IANA time zone (e.g. "America/Toronto"), used to work out your puzzle day. */
export const localTimeZone = (): string => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
};

/** Milliseconds until the next local midnight (when the next puzzle unlocks). */
export const msUntilLocalMidnight = (now = Date.now()): number => {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - now;
};

/** "1h 05m", "4m 12s", "12s". */
export const formatDuration = (ms: number): string => {
    const total = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
    return `${s}s`;
};

/** "Mon 21 Dec" for a YYYY-MM-DD puzzle date. */
export const formatPuzzleDate = (date: string): string =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
    });
