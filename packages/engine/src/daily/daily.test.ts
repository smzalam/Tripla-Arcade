import { describe, expect, it } from 'vitest';
import { buildBoard } from '../core/board';
import type { Seat } from '../core/game';
import { GAME_TYPES, getGame } from '../registry';
import { createDailyState, dailyGameType, getDailyPuzzle } from './daily';
import {
    addDays,
    dateInTimeZone,
    daysBetween,
    isPuzzleDate,
    isValidTimeZone,
    puzzleNumber,
} from './dates';
import { CONNECT_4_DAILY_MAPS, QUACK_QUAD_DAILY_MAPS, TIC_TAC_TOE_DAILY_MAPS } from './maps';
import { playMove, sabotageTargets, usePowerUp } from './powerUps';
import { seededRandom } from './random';

const YEAR = Array.from({ length: 366 }, (_, i) => addDays('2026-01-01', i));

describe('dates', () => {
    it('checks dates', () => {
        expect(isPuzzleDate('2026-12-21')).toBe(true);
        expect(isPuzzleDate('2026-02-30')).toBe(false);
        expect(isPuzzleDate('2026-1-01')).toBe(false);
        expect(isPuzzleDate(20261221)).toBe(false);
    });

    it('counts puzzles from #1', () => {
        expect(puzzleNumber('2026-01-01')).toBe(1);
        expect(puzzleNumber('2026-12-21')).toBe(355);
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(daysBetween('2026-03-01', '2026-02-27')).toBe(-2);
    });

    it('works out the date in a time zone', () => {
        const now = Date.UTC(2026, 11, 21, 3, 0); // 03:00 UTC on 21 Dec
        expect(dateInTimeZone(now, 'UTC')).toBe('2026-12-21');
        expect(dateInTimeZone(now, 'America/Toronto')).toBe('2026-12-20'); // still 22:00 the day before
        expect(dateInTimeZone(now, 'Asia/Tokyo')).toBe('2026-12-21');
        expect(dateInTimeZone(now, 'Not/A_Zone')).toBe('2026-12-21'); // falls back to UTC
        expect(isValidTimeZone('Europe/London')).toBe(true);
        expect(isValidTimeZone('nope')).toBe(false);
    });
});

describe('getDailyPuzzle', () => {
    it('gives the same puzzle for the same date', () => {
        expect(getDailyPuzzle('2026-12-21')).toEqual(getDailyPuzzle('2026-12-21'));
        expect(getDailyPuzzle('2026-12-21')).not.toEqual(getDailyPuzzle('2026-12-22'));
    });

    it('rejects anything that is not a date', () => {
        expect(() => getDailyPuzzle('tomorrow')).toThrow();
    });

    it('has every game once in each run of 5 days, and never the same game two days running', () => {
        for (let block = 0; block < 60; block++) {
            const days = Array.from({ length: 5 }, (_, i) =>
                dailyGameType(addDays('2026-01-01', block * 5 + i)),
            );
            expect(new Set(days).size).toBe(5);
        }
        for (let i = 1; i < YEAR.length; i++) {
            expect(dailyGameType(YEAR[i] as string), YEAR[i]).not.toBe(
                dailyGameType(YEAR[i - 1] as string),
            );
        }
    });

    it('uses every game and every map over a year', () => {
        const games = new Set(YEAR.map((d) => getDailyPuzzle(d).game.gameType));
        expect([...games].sort()).toEqual([...GAME_TYPES].sort());
        const maps = new Set(
            YEAR.map((d) => getDailyPuzzle(d).game.config).map((c) =>
                'map' in c && c.map ? c.map.id.split('+')[0] : null,
            ),
        );
        for (const m of [
            ...TIC_TAC_TOE_DAILY_MAPS,
            ...CONNECT_4_DAILY_MAPS,
            ...QUACK_QUAD_DAILY_MAPS,
        ]) {
            expect(maps.has(m.map.id), m.map.id).toBe(true);
        }
    });

    it('builds a valid board for every daily map', () => {
        for (const m of [
            ...TIC_TAC_TOE_DAILY_MAPS,
            ...CONNECT_4_DAILY_MAPS,
            ...QUACK_QUAD_DAILY_MAPS,
        ]) {
            expect(() => buildBoard(m.map), m.map.id).not.toThrow();
        }
    });

    it('lists the specials that are on the map, and gives Quill Thrill no power-up', () => {
        for (const date of YEAR) {
            const puzzle = getDailyPuzzle(date);
            const config = puzzle.game.config;
            const onMap = new Set(
                'map' in config && config.map ? (config.map.specials ?? []).map((s) => s.id) : [],
            );
            expect(new Set(puzzle.specials.map((s) => s.id))).toEqual(onMap);
            if (puzzle.game.gameType === 'quill-thrill') expect(puzzle.powerUp).toBeNull();
            else expect(puzzle.powerUp).not.toBeNull();
            expect(puzzle.rules.length).toBeGreaterThan(5);
        }
    });
});

describe('a year of daily games', () => {
    it('can all be played to the end with random moves and power-ups', () => {
        YEAR.forEach((date, i) => {
            const puzzle = getDailyPuzzle(date);
            const game = getGame(puzzle.game.gameType);
            if (game.realTime) return;
            const random = seededRandom(i + 1);
            let state = createDailyState(puzzle, { 0: true, 1: true });
            for (let turn = 0; turn < 600 && state.result.status === 'playing'; turn++) {
                const seat = state.turn as Seat;
                // Sometimes use the power-up first (Sabotage needs a target, so try the first legal one).
                if (random() < 0.1 && state.powerUp?.available[seat]) {
                    const used = usePowerUp(state, seat, sabotageTargets(state, seat)[0] ?? null);
                    if (used.ok) state = used.state;
                }
                const moves = game.getValidMoves(state, seat);
                expect(moves.length, `${date}: no moves offered mid-game`).toBeGreaterThan(0);
                const outcome = playMove(state, moves[Math.floor(random() * moves.length)], seat);
                expect(outcome.ok, `${date}: offered move refused`).toBe(true);
                if (!outcome.ok) return;
                state = outcome.state;
            }
            expect(state.result.status, `${date}: game never ended`).not.toBe('playing');
            expect(JSON.parse(JSON.stringify(state))).toEqual(state);
        });
    });

    it('gives the power-up only to seats that still have it today', () => {
        const date = YEAR.find((d) => getDailyPuzzle(d).powerUp !== null) as string;
        const state = createDailyState(getDailyPuzzle(date), { 0: true, 1: false });
        expect(state.powerUp?.available).toEqual({ 0: true, 1: false });
        expect(state.powerUp?.extraTurnFor).toBeNull();
    });
});
