import {
    type GameContext,
    type GameDefinition,
    type GameResult,
    SEATS,
    type Seat,
    defaultContext,
} from '../../core/game';
import { PASSAGES, type Passage } from './passages';

export const QUILL_THRILL = 'quill-thrill';

/**
 * How the race is won:
 * - 'first': first to type the whole passage (the usual rule)
 * - 'accuracy': first to finish with at least `min` accuracy (finishing below it doesn't win)
 * - 'fewest-mistakes': once both have finished (or time is up), fewest mistakes among finishers
 * If time runs out with no winner, whoever typed furthest wins.
 */
export type QuillWinRule =
    | { readonly kind: 'first' }
    | { readonly kind: 'accuracy'; readonly min: number }
    | { readonly kind: 'fewest-mistakes' };

export interface QuillThrillConfig {
    readonly passage?: Passage;
    readonly winRule?: QuillWinRule;
    /** The 3-2-1 before typing starts. */
    readonly countdownMs?: number;
    readonly timeLimitMs?: number;
}

/**
 * A progress report: "I've typed the first `typed` characters correctly, with `mistakes`
 * wrong keystrokes so far". Clients send these a few times a second.
 */
export interface QuillThrillMove {
    readonly typed: number;
    readonly mistakes: number;
}

export interface QuillThrillState {
    readonly gameType: typeof QUILL_THRILL;
    readonly passage: Passage;
    readonly winRule: QuillWinRule;
    /** When typing may start / must stop (ms since epoch). */
    readonly startsAt: number;
    readonly endsAt: number;
    readonly progress: Readonly<Record<Seat, number>>;
    readonly mistakes: Readonly<Record<Seat, number>>;
    /** When each player typed the last character, or null. */
    readonly finishedAt: Readonly<Record<Seat, number | null>>;
    /** Unused: both players type at once. */
    readonly turn: Seat;
    readonly result: GameResult;
}

/** ~250 words per minute (5 characters a word): faster than this is not a human typing. */
export const MAX_CHARS_PER_SECOND = 21;
/** A little slack for reports that arrive in a burst. */
const BURST_CHARS = 6;

const PLAYING: GameResult = { status: 'playing' };

/** Correct characters ÷ all keystrokes, 0–1 (1 before any typing). */
export const accuracyOf = (typed: number, mistakes: number): number =>
    typed + mistakes === 0 ? 1 : typed / (typed + mistakes);

/** Words per minute: (characters ÷ 5) ÷ minutes. */
export const wpmOf = (typed: number, ms: number): number =>
    ms <= 0 ? 0 : typed / 5 / (ms / 60_000);

const finished = (state: QuillThrillState, seat: Seat) => state.finishedAt[seat] !== null;

const won = (winner: Seat): GameResult => ({ status: 'won', winner, line: null });

/** Compares two players; returns the better seat, or null for a tie. */
const better = (
    state: QuillThrillState,
    key: (seat: Seat) => number,
    lowerWins = false,
): Seat | null => {
    const [a, b] = [key(0), key(1)];
    if (a === b) return null;
    return a > b !== lowerWins ? 0 : 1;
};

/** The final result once the race is over (both done, or time up), when no one has won outright. */
const decide = (state: QuillThrillState): GameResult => {
    const done = SEATS.filter((s) => finished(state, s));
    const rule = state.winRule;

    if (rule.kind === 'fewest-mistakes' && done.length > 0) {
        if (done.length === 1) return won(done[0]!);
        const winner =
            better(state, (s) => state.mistakes[s], true) ??
            better(state, (s) => state.finishedAt[s] ?? Infinity, true);
        return winner === null ? { status: 'draw' } : won(winner);
    }

    // Otherwise: furthest typed wins; equal progress → fewer mistakes; still equal → draw.
    const winner =
        better(state, (s) => state.progress[s]) ?? better(state, (s) => state.mistakes[s], true);
    return winner === null ? { status: 'draw' } : won(winner);
};

/** The result after `seat` reports progress (still 'playing' if the race goes on). */
const resultAfter = (state: QuillThrillState, seat: Seat): GameResult => {
    const rule = state.winRule;
    if (!finished(state, seat)) return PLAYING;
    if (rule.kind === 'first') return won(seat);
    if (rule.kind === 'accuracy') {
        if (accuracyOf(state.progress[seat], state.mistakes[seat]) >= rule.min) return won(seat);
    }
    // Wait for the other player, unless they've finished too.
    return SEATS.every((s) => finished(state, s)) ? decide(state) : PLAYING;
};

export const quillThrill: GameDefinition<QuillThrillState, QuillThrillMove, QuillThrillConfig> = {
    type: QUILL_THRILL,
    realTime: true,

    createState(config = {}, ctx = defaultContext()) {
        const passage = config.passage ?? PASSAGES[Math.floor(ctx.random() * PASSAGES.length)]!;
        const startsAt = ctx.now + (config.countdownMs ?? 3_000);
        return {
            gameType: QUILL_THRILL,
            passage,
            winRule: config.winRule ?? { kind: 'first' },
            startsAt,
            endsAt: startsAt + (config.timeLimitMs ?? 120_000),
            progress: { 0: 0, 1: 0 },
            mistakes: { 0: 0, 1: 0 },
            finishedAt: { 0: null, 1: null },
            turn: 0,
            result: PLAYING,
        };
    },

    // There are no discrete moves to list (and no turn timer): players just type.
    getValidMoves: () => [],

    applyMove(state, move, seat, ctx = defaultContext()) {
        if (state.result.status !== 'playing' || ctx.now >= state.endsAt)
            return { ok: false, error: 'game_over' };
        if (ctx.now < state.startsAt) return { ok: false, error: 'not_started' };
        const { typed, mistakes } = move ?? ({} as QuillThrillMove);
        if (!Number.isInteger(typed) || !Number.isInteger(mistakes))
            return { ok: false, error: 'invalid_move' };
        if (finished(state, seat)) return { ok: false, error: 'invalid_move' };

        // Progress and mistakes only go up, and the passage has an end.
        if (
            typed < state.progress[seat] ||
            typed > state.passage.text.length ||
            mistakes < state.mistakes[seat]
        ) {
            return { ok: false, error: 'invalid_move' };
        }
        // Nobody types faster than ~250 WPM (this also stops pasting).
        const allowed =
            Math.floor(((ctx.now - state.startsAt) / 1000) * MAX_CHARS_PER_SECOND) + BURST_CHARS;
        if (typed > allowed) return { ok: false, error: 'too_fast' };

        const next: QuillThrillState = {
            ...state,
            progress: { ...state.progress, [seat]: typed },
            mistakes: { ...state.mistakes, [seat]: mistakes },
            finishedAt:
                typed === state.passage.text.length
                    ? { ...state.finishedAt, [seat]: ctx.now }
                    : state.finishedAt,
        };
        return { ok: true, state: { ...next, result: resultAfter(next, seat) } };
    },

    deadline: (state) => (state.result.status === 'playing' ? state.endsAt : null),

    onDeadline(state, ctx: GameContext) {
        if (state.result.status !== 'playing' || ctx.now < state.endsAt) return state;
        return { ...state, result: decide(state) };
    },
};
