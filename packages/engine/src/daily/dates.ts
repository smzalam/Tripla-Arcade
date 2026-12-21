/**
 * Puzzle dates: plain "YYYY-MM-DD" strings in the player's own time zone, like Wordle.
 * Puzzle #1 was on FIRST_PUZZLE_DATE.
 */
export type PuzzleDate = string;

export const FIRST_PUZZLE_DATE: PuzzleDate = '2026-01-01';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

const toUtcMs = (date: PuzzleDate): number => {
    const m = DATE_PATTERN.exec(date);
    if (!m) return Number.NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};

/** True for a real calendar date written as YYYY-MM-DD. */
export const isPuzzleDate = (value: unknown): value is PuzzleDate => {
    if (typeof value !== 'string') return false;
    const ms = toUtcMs(value);
    return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
};

export const addDays = (date: PuzzleDate, days: number): PuzzleDate =>
    new Date(toUtcMs(date) + days * DAY_MS).toISOString().slice(0, 10);

/** Days from a to b (b − a). */
export const daysBetween = (a: PuzzleDate, b: PuzzleDate): number =>
    Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);

/** The puzzle's number: #1 on FIRST_PUZZLE_DATE, counting up a day at a time. */
export const puzzleNumber = (date: PuzzleDate): number => daysBetween(FIRST_PUZZLE_DATE, date) + 1;

export const isValidTimeZone = (timeZone: unknown): timeZone is string => {
    if (typeof timeZone !== 'string' || timeZone.length === 0 || timeZone.length > 64) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
        return true;
    } catch {
        return false;
    }
};

/** The calendar date at `now` in `timeZone` (an IANA name like "America/Toronto"; falls back to UTC). */
export const dateInTimeZone = (now: number, timeZone: string): PuzzleDate => {
    const zone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
    // en-CA formats dates as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now);
};
