import { describe, expect, it } from 'vitest';
import type { GameContext, Seat } from '../../core/game';
import { PASSAGES, type Passage } from './passages';
import {
    type QuillThrillConfig,
    type QuillThrillState,
    accuracyOf,
    quillThrill as qt,
    wpmOf,
} from './quillThrill';

const T0 = 1_000_000;
const at = (ms: number): GameContext => ({ now: T0 + ms, random: () => 0 });
const PASSAGE: Passage = { id: 't', kind: 'story', title: 'Test', text: 'the quick brown fox' }; // 19 characters

/** A race that started (countdown over) at T0 + 3000. */
const race = (config: QuillThrillConfig = {}) =>
    qt.createState({ passage: PASSAGE, ...config }, at(0));

const report = (
    state: QuillThrillState,
    seat: Seat,
    typed: number,
    mistakes: number,
    ms: number,
) => {
    const outcome = qt.applyMove(state, { typed, mistakes }, seat, at(ms));
    if (!outcome.ok) throw new Error(`report refused: ${outcome.error}`);
    return outcome.state;
};

describe('Quill Thrill: starting', () => {
    it('picks a passage and sets a countdown and time limit', () => {
        const state = qt.createState({}, at(0));
        expect(state.passage).toBe(PASSAGES[0]); // random() = 0
        expect(state.startsAt).toBe(T0 + 3_000);
        expect(state.endsAt).toBe(T0 + 123_000);
        expect(qt.realTime).toBe(true);
        expect(qt.getValidMoves(state, 0)).toEqual([]);
    });

    it('refuses typing during the countdown', () => {
        expect(qt.applyMove(race(), { typed: 1, mistakes: 0 }, 0, at(2_000))).toEqual({
            ok: false,
            error: 'not_started',
        });
    });
});

describe('Quill Thrill: progress reports', () => {
    it('records each player separately', () => {
        let state = report(race(), 0, 5, 1, 4_000);
        state = report(state, 1, 3, 0, 4_000);
        expect(state.progress).toEqual({ 0: 5, 1: 3 });
        expect(state.mistakes).toEqual({ 0: 1, 1: 0 });
        expect(state.result.status).toBe('playing');
    });

    it('refuses going backwards, past the end, or malformed reports', () => {
        const state = report(race(), 0, 10, 2, 5_000);
        for (const bad of [
            { typed: 9, mistakes: 2 },
            { typed: 10, mistakes: 1 },
            { typed: 20, mistakes: 2 },
            { typed: 1.5, mistakes: 0 },
            { typed: '12', mistakes: 0 },
        ]) {
            expect(qt.applyMove(state, bad as never, 0, at(6_000))).toEqual({
                ok: false,
                error: 'invalid_move',
            });
        }
    });

    it('refuses impossibly fast typing (and so pasting)', () => {
        // One second in: at most ~21 characters plus a little slack.
        const long = race({ passage: { ...PASSAGE, text: 'x'.repeat(200) } });
        expect(qt.applyMove(long, { typed: 27, mistakes: 0 }, 0, at(4_000)).ok).toBe(true);
        expect(qt.applyMove(long, { typed: 28, mistakes: 0 }, 0, at(4_000))).toEqual({
            ok: false,
            error: 'too_fast',
        });
    });
});

describe('Quill Thrill: winning', () => {
    it('first to finish wins (usual rule)', () => {
        let state = report(race(), 1, 10, 0, 5_000);
        state = report(state, 0, 19, 4, 6_000);
        expect(state.result).toEqual({ status: 'won', winner: 0, line: null });
        expect(state.finishedAt[0]).toBe(T0 + 6_000);
        expect(qt.applyMove(state, { typed: 19, mistakes: 0 }, 1, at(7_000))).toEqual({
            ok: false,
            error: 'game_over',
        });
    });

    it('with an accuracy rule, a sloppy finish does not win', () => {
        let state = race({ winRule: { kind: 'accuracy', min: 0.95 } });
        state = report(state, 0, 19, 5, 6_000); // 19/24 = 79%
        expect(state.result.status).toBe('playing');
        state = report(state, 1, 19, 0, 8_000); // 100%
        expect(state.result).toMatchObject({ status: 'won', winner: 1 });
    });

    it('with the fewest-mistakes rule, waits for both and compares mistakes', () => {
        let state = race({ winRule: { kind: 'fewest-mistakes' } });
        state = report(state, 0, 19, 3, 6_000);
        expect(state.result.status).toBe('playing');
        state = report(state, 1, 19, 1, 9_000);
        expect(state.result).toMatchObject({ status: 'won', winner: 1 });
    });

    it('when time runs out, the furthest typist wins', () => {
        let state = report(race(), 0, 12, 0, 5_000);
        state = report(state, 1, 8, 0, 5_000);
        expect(qt.deadline?.(state)).toBe(T0 + 123_000);
        expect(qt.onDeadline?.(state, at(100_000))).toBe(state); // not yet
        const ended = qt.onDeadline!(state, at(123_000));
        expect(ended.result).toMatchObject({ status: 'won', winner: 0 });
        expect(qt.deadline?.(ended)).toBeNull();
        expect(qt.applyMove(state, { typed: 13, mistakes: 0 }, 0, at(123_000))).toEqual({
            ok: false,
            error: 'game_over',
        });
    });

    it('is a draw when time runs out with nobody ahead', () => {
        expect(qt.onDeadline!(race(), at(200_000)).result).toEqual({ status: 'draw' });
    });
});

describe('Quill Thrill: stats', () => {
    it('works out accuracy and words per minute', () => {
        expect(accuracyOf(0, 0)).toBe(1);
        expect(accuracyOf(95, 5)).toBe(0.95);
        expect(wpmOf(300, 60_000)).toBe(60);
    });
});
