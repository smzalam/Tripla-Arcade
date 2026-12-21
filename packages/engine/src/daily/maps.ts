import type { MapDefinition } from '../core/board';
import type { LineWinRule } from '../core/lines';
import type { SpecialId } from '../core/specials';
import { CONNECT_4_STANDARD_MAP } from '../games/connect4/maps';
import {
    QUACK_QUAD_STANDARD_MAP,
    type QuackQuadWinRule,
    cornerStarts,
} from '../games/quackQuad/quackQuad';
import { TIC_TAC_TOE_STANDARD_MAP } from '../games/ticTacToe/maps';

/**
 * The daily maps. Each comes with the win rules that suit it (one is picked each day) and how many
 * special cells to hide on it. Add maps freely: getDailyPuzzle picks from these lists, and the
 * daily tests play every map through.
 */
export interface DailyMap<TRule> {
    readonly map: MapDefinition;
    readonly rules: readonly TRule[];
    readonly specials: number;
}

const line = (length: number, axes: LineWinRule['axes'] = 'all'): LineWinRule => ({
    kind: 'line',
    length,
    axes,
});

export const TIC_TAC_TOE_DAILY_MAPS: readonly DailyMap<LineWinRule>[] = [
    { map: TIC_TAC_TOE_STANDARD_MAP, rules: [line(3)], specials: 1 },
    {
        map: {
            id: 'ttt-fenced',
            name: 'Fenced',
            layout: ['...', '...', '...'],
            walls: [
                [
                    [0, 0],
                    [1, 0],
                ],
                [
                    [2, 1],
                    [2, 2],
                ],
                [
                    [0, 2],
                    [1, 1],
                ],
            ],
        },
        rules: [line(3)],
        specials: 1,
    },
    {
        map: { id: 'ttt-square', name: 'Big Square', layout: ['....', '....', '....', '....'] },
        rules: [line(3, 'orthogonal'), line(4)],
        specials: 2,
    },
    {
        map: { id: 'ttt-ring', name: 'Ring', layout: ['....', '.__.', '.__.', '....'] },
        rules: [line(3)],
        specials: 2,
    },
    {
        map: {
            id: 'ttt-crossroads',
            name: 'Crossroads',
            layout: ['_..._', '.....', '.....', '.....', '_..._'],
        },
        rules: [line(4)],
        specials: 2,
    },
    {
        map: {
            id: 'ttt-diamond',
            name: 'Diamond',
            layout: ['__.__', '_..._', '.....', '_..._', '__.__'],
        },
        rules: [line(3)],
        specials: 2,
    },
    {
        map: { id: 'ttt-long-table', name: 'Long Table', layout: ['.....', '.....', '.....'] },
        rules: [line(4)],
        specials: 2,
    },
    {
        map: {
            id: 'ttt-great-hall',
            name: 'Great Hall',
            layout: ['.....', '.....', '.....', '.....', '.....'],
            walls: [
                [
                    [1, 1],
                    [2, 1],
                ],
                [
                    [1, 2],
                    [2, 2],
                ],
                [
                    [2, 3],
                    [3, 3],
                ],
                [
                    [3, 1],
                    [3, 2],
                ],
            ],
        },
        rules: [line(4), line(3, 'orthogonal')],
        specials: 2,
    },
];

export const CONNECT_4_DAILY_MAPS: readonly DailyMap<LineWinRule>[] = [
    { map: CONNECT_4_STANDARD_MAP, rules: [line(4), line(4, 'orthogonal')], specials: 2 },
    {
        map: { id: 'c4-wide', name: 'Wide Load', layout: Array<string>(6).fill('........') },
        rules: [line(4)],
        specials: 2,
    },
    {
        map: { id: 'c4-tower', name: 'Tower', layout: Array<string>(7).fill('......') },
        rules: [line(4)],
        specials: 2,
    },
    {
        map: {
            id: 'c4-cup',
            name: 'Cup',
            layout: ['__...__', '_....._', '.......', '.......', '.......', '.......'],
        },
        rules: [line(4)],
        specials: 2,
    },
    {
        map: {
            id: 'c4-split',
            name: 'Split',
            layout: Array<string>(6).fill('.......'),
            // Upright walls between columns 4 and 5 (they block lines, not falling pieces).
            walls: [2, 3, 4, 5].map(
                (y) =>
                    [
                        [3, y],
                        [4, y],
                    ] as const,
            ),
        },
        rules: [line(4)],
        specials: 2,
    },
    {
        map: { id: 'c4-grand', name: 'Grand', layout: Array<string>(7).fill('.........') },
        rules: [line(5)],
        specials: 3,
    },
    {
        map: {
            id: 'c4-pillars',
            name: 'Pillars',
            // Gaps at the bottom act as floors: pieces in those columns stop above them.
            layout: ['.......', '.......', '.......', '.......', '.._._..', '.._._..'],
        },
        rules: [line(4)],
        specials: 2,
    },
];

const quad: QuackQuadWinRule = { kind: 'quad' };
const most: QuackQuadWinRule = { kind: 'most' };

export const QUACK_QUAD_DAILY_MAPS: readonly DailyMap<QuackQuadWinRule>[] = [
    { map: QUACK_QUAD_STANDARD_MAP, rules: [quad, most], specials: 2 },
    {
        map: { id: 'qq-lake', name: 'Lake', layout: Array<string>(7).fill('.......') },
        rules: [quad, line(4, 'orthogonal')],
        specials: 3,
    },
    {
        map: {
            id: 'qq-reeds',
            name: 'Reeds',
            layout: Array<string>(6).fill('......'),
            walls: [
                [
                    [2, 1],
                    [2, 2],
                ],
                [
                    [3, 3],
                    [3, 4],
                ],
                [
                    [1, 4],
                    [2, 4],
                ],
                [
                    [4, 1],
                    [5, 1],
                ],
            ],
        },
        rules: [quad],
        specials: 2,
    },
    {
        map: {
            id: 'qq-island',
            name: 'Island',
            layout: ['.......', '.......', '..___..', '..___..', '..___..', '.......', '.......'],
        },
        rules: [quad, most],
        specials: 2,
    },
    {
        map: { id: 'qq-marsh', name: 'Marsh', layout: Array<string>(6).fill('........') },
        rules: [quad],
        specials: 3,
    },
    {
        map: {
            id: 'qq-lily-pads',
            name: 'Lily Pads',
            layout: ['......', '.._...', '......', '......', '..._..', '......'],
        },
        rules: [quad, most],
        specials: 2,
    },
    {
        map: {
            id: 'qq-canal',
            name: 'Canal',
            layout: Array<string>(6).fill('.......'),
            // A canal across the middle with three bridges (x = 0, 3, 6).
            walls: [1, 2, 4, 5].map(
                (x) =>
                    [
                        [x, 2],
                        [x, 3],
                    ] as const,
            ),
        },
        rules: [quad, line(4, 'orthogonal')],
        specials: 2,
    },
];

/** Which specials can turn up in each game (Connect 4 has no Berlin Wall: pieces resting on a wall would float). */
export const SPECIALS_FOR = {
    'tic-tac-toe': ['rubicon', 'trojan-horse', 'berlin-wall'],
    'connect-4': ['rubicon', 'trojan-horse'],
    'quack-quad': ['rubicon', 'trojan-horse', 'berlin-wall'],
} as const satisfies Record<string, readonly SpecialId[]>;

/** The maps a practice room can pick for a game (board games with daily maps; none for the others). */
export const practiceMaps = (
    gameType: string,
): readonly { readonly id: string; readonly name: string }[] => {
    const pool =
        gameType === 'tic-tac-toe'
            ? TIC_TAC_TOE_DAILY_MAPS
            : gameType === 'connect-4'
              ? CONNECT_4_DAILY_MAPS
              : gameType === 'quack-quad'
                ? QUACK_QUAD_DAILY_MAPS
                : [];
    return pool.map((m) => ({ id: m.map.id, name: m.map.name }));
};

/**
 * A practice game's config: the classic game, or one of the daily maps (with its first rule and
 * no special cells). Unknown map ids give the classic game.
 */
export const practiceConfig = (gameType: string, mapId: string | null): object | undefined => {
    const find = <T>(pool: readonly DailyMap<T>[]) => pool.find((m) => m.map.id === mapId);
    if (gameType === 'tic-tac-toe' || gameType === 'connect-4') {
        const m = find(gameType === 'tic-tac-toe' ? TIC_TAC_TOE_DAILY_MAPS : CONNECT_4_DAILY_MAPS);
        return m ? { map: m.map, winRule: m.rules[0] } : undefined;
    }
    if (gameType === 'quack-quad') {
        const m = find(QUACK_QUAD_DAILY_MAPS);
        return m ? { map: m.map, starts: cornerStarts(m.map), winRule: m.rules[0] } : undefined;
    }
    return undefined;
};
