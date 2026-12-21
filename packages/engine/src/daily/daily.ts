import type { MapDefinition } from '../core/board';
import { sameCoord } from '../core/coords';
import type { GameContext, Seat } from '../core/game';
import type { LineWinRule } from '../core/lines';
import { SPECIALS, type SpecialId, type SpecialInfo } from '../core/specials';
import { CONNECT_4 } from '../games/connect4/connect4';
import { QUACK_QUAD, type QuackQuadWinRule, cornerStarts } from '../games/quackQuad/quackQuad';
import { PASSAGES } from '../games/quillThrill/passages';
import { QUILL_THRILL, type QuillWinRule } from '../games/quillThrill/quillThrill';
import { TIC_TAC_TOE } from '../games/ticTacToe/ticTacToe';
import {
    ULTIMATE_TIC_TAC_TOE,
    type UltimateWinRule,
} from '../games/ultimateTicTacToe/ultimateTicTacToe';
import { type AnyGameState, type ConfigOf, GAME_TYPES, type GameType, getGame } from '../registry';
import { type PuzzleDate, isPuzzleDate, puzzleNumber } from './dates';
import {
    CONNECT_4_DAILY_MAPS,
    type DailyMap,
    QUACK_QUAD_DAILY_MAPS,
    SPECIALS_FOR,
    TIC_TAC_TOE_DAILY_MAPS,
} from './maps';
import { POWER_UPS, type PowerUpId, type PowerUpInfo } from './powerUps';
import { hashString, pickOne, seededRandom, shuffled } from './random';

/** The day's game and its settings, in a form each game's createState understands. */
export type DailyGame = {
    [T in GameType]: { readonly gameType: T; readonly config: ConfigOf<T> };
}[GameType];

/** Everything about one day's puzzle. The same date always gives the same puzzle, everywhere. */
export interface DailyPuzzle {
    readonly date: PuzzleDate;
    /** "Tripla #355". */
    readonly number: number;
    readonly game: DailyGame;
    /** The map's name (board games), the passage's title (Quill Thrill) or "Classic". */
    readonly name: string;
    /** How to win today, in one line. */
    readonly rules: string;
    /** The special cells hidden on today's map (each listed once). */
    readonly specials: readonly SpecialInfo[];
    /** Today's power-up, or null (Quill Thrill has none). */
    readonly powerUp: PowerUpInfo | null;
}

/* ------------------------------ Describing rules ----------------------------- */

const AXES_TEXT: Record<LineWinRule['axes'], string> = {
    all: '',
    orthogonal: ' (across or down, no diagonals)',
    diagonal: ' (diagonals only)',
};

export const describeLineRule = (rule: LineWinRule): string =>
    `Get ${rule.length} in a row${AXES_TEXT[rule.axes]}.`;

export const describeQuackQuadRule = (rule: QuackQuadWinRule, movesEach: number): string => {
    if (rule.kind === 'quad')
        return `Claim a 2×2 square. Otherwise most cells after ${movesEach} moves each wins.`;
    if (rule.kind === 'most') return `Claim the most cells in ${movesEach} moves each.`;
    return `Claim ${describeLineRule(rule).slice(4)} Otherwise most cells after ${movesEach} moves each wins.`;
};

export const describeUltimateRule = (rule: UltimateWinRule): string =>
    rule.kind === 'line' ? 'Win three small boards in a row.' : 'Win the most small boards.';

export const describeQuillRule = (rule: QuillWinRule): string => {
    if (rule.kind === 'accuracy')
        return `First to finish with at least ${Math.round(rule.min * 100)}% accuracy wins.`;
    if (rule.kind === 'fewest-mistakes') return 'Finish with the fewest mistakes to win.';
    return 'First to finish wins.';
};

/* ------------------------------- Building a day ------------------------------ */

/** Hides `count` specials on random cells of `map` (never on `avoid` cells). */
const withSpecials = (
    random: () => number,
    map: MapDefinition,
    count: number,
    allowed: readonly SpecialId[],
    avoid: readonly { x: number; y: number }[] = [],
): MapDefinition => {
    const cells: [number, number][] = [];
    map.layout.forEach((row, y) =>
        [...row].forEach((ch, x) => {
            if (ch === '.' && !avoid.some((a) => sameCoord(a, { x, y }))) cells.push([x, y]);
        }),
    );
    // The Berlin Wall needs walls to knock down.
    const kinds = allowed.filter((id) => id !== 'berlin-wall' || (map.walls?.length ?? 0) > 0);
    const spots = shuffled(random, cells).slice(0, count);
    return {
        ...map,
        id: `${map.id}+specials`,
        specials: spots.map((at) => ({ at, id: pickOne(random, kinds) })),
    };
};

const specialsOn = (map: MapDefinition): SpecialInfo[] =>
    [...new Set((map.specials ?? []).map((s) => s.id as SpecialId))].map((id) => SPECIALS[id]);

/**
 * Which game is on which day: every run of 5 days has each game once, in a shuffled order
 * (and a game never repeats across the join of two runs).
 */
export const dailyGameType = (date: PuzzleDate): GameType => {
    const n = puzzleNumber(date) - 1;
    const block = Math.floor(n / GAME_TYPES.length);
    const order = (b: number): GameType[] =>
        shuffled(seededRandom(hashString(`order:${b}`)), GAME_TYPES);
    const current = order(block);
    const previousLast = order(block - 1).at(-1);
    // Swap the first two (never touching the last, which the next run compares against).
    if (current[0] === previousLast)
        [current[0], current[1]] = [current[1] as GameType, current[0] as GameType];
    return current[((n % GAME_TYPES.length) + GAME_TYPES.length) % GAME_TYPES.length] as GameType;
};

const boardDay = <TRule>(random: () => number, maps: readonly DailyMap<TRule>[]) => {
    const choice = pickOne(random, maps);
    return { map: choice.map, rule: pickOne(random, choice.rules), specials: choice.specials };
};

/** Today's puzzle for `date` (YYYY-MM-DD). Deterministic: no database or cron job needed. */
export const getDailyPuzzle = (date: PuzzleDate): DailyPuzzle => {
    if (!isPuzzleDate(date)) throw new Error(`Not a date: ${String(date)}`);
    const random = seededRandom(hashString(`tripla:${date}`));
    const gameType = dailyGameType(date);
    const powerUp = (): PowerUpInfo =>
        POWER_UPS[pickOne<PowerUpId>(random, ['forced-march', 'sabotage'])];
    const base = { date, number: puzzleNumber(date) };

    switch (gameType) {
        case TIC_TAC_TOE: {
            const day = boardDay(random, TIC_TAC_TOE_DAILY_MAPS);
            const map = withSpecials(random, day.map, day.specials, SPECIALS_FOR[TIC_TAC_TOE]);
            return {
                ...base,
                game: { gameType, config: { map, winRule: day.rule } },
                name: day.map.name,
                rules: describeLineRule(day.rule),
                specials: specialsOn(map),
                powerUp: powerUp(),
            };
        }
        case CONNECT_4: {
            const day = boardDay(random, CONNECT_4_DAILY_MAPS);
            const map = withSpecials(random, day.map, day.specials, SPECIALS_FOR[CONNECT_4]);
            return {
                ...base,
                game: { gameType, config: { map, winRule: day.rule } },
                name: day.map.name,
                rules: describeLineRule(day.rule),
                specials: specialsOn(map),
                powerUp: powerUp(),
            };
        }
        case QUACK_QUAD: {
            const day = boardDay(random, QUACK_QUAD_DAILY_MAPS);
            const starts = cornerStarts(day.map);
            const map = withSpecials(random, day.map, day.specials, SPECIALS_FOR[QUACK_QUAD], [
                ...starts[0],
                ...starts[1],
            ]);
            const movesEach = pickOne(random, [20, 25, 30]);
            return {
                ...base,
                game: { gameType, config: { map, starts, winRule: day.rule, movesEach } },
                name: day.map.name,
                rules: describeQuackQuadRule(day.rule, movesEach),
                specials: specialsOn(map),
                powerUp: powerUp(),
            };
        }
        case ULTIMATE_TIC_TAC_TOE: {
            const winRule = pickOne<UltimateWinRule>(random, [
                { kind: 'line' },
                { kind: 'line' },
                { kind: 'most' },
            ]);
            return {
                ...base,
                game: { gameType, config: { winRule } },
                name: 'Classic',
                rules: describeUltimateRule(winRule),
                specials: [],
                powerUp: powerUp(),
            };
        }
        case QUILL_THRILL: {
            const passage = pickOne(random, PASSAGES);
            const winRule = pickOne<QuillWinRule>(random, [
                { kind: 'first' },
                { kind: 'first' },
                { kind: 'accuracy', min: 0.95 },
                { kind: 'fewest-mistakes' },
            ]);
            return {
                ...base,
                game: { gameType, config: { passage, winRule } },
                name: passage.title,
                rules: describeQuillRule(winRule),
                specials: [],
                powerUp: null,
            };
        }
    }
};

/**
 * A new game of the day's puzzle. `powerUpFor` says which seats still have today's power-up
 * (each player gets it once a day, not once a game).
 */
export const createDailyState = (
    puzzle: DailyPuzzle,
    powerUpFor: Readonly<Record<Seat, boolean>>,
    ctx?: GameContext,
): AnyGameState => {
    const game = getGame(puzzle.game.gameType);
    const state = game.createState(puzzle.game.config, ctx) as AnyGameState;
    if (!puzzle.powerUp) return state;
    return {
        ...state,
        powerUp: { id: puzzle.powerUp.id, available: { ...powerUpFor }, extraTurnFor: null },
    };
};
