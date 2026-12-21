import { type Board, getCell, isBlocked, setPiece } from './board';
import { type Coord, ORTHOGONAL_DIRECTIONS, step, toKey } from './coords';
import { type Seat, otherSeat } from './game';
import { type LineWinRule, findAnyLine, findLineThrough } from './lines';

/**
 * Special cells: a daily map hides a few, each named after a moment in history. The first piece
 * placed on (or duck landing on) one sets it off; then it is gone.
 */
export type SpecialId = 'rubicon' | 'trojan-horse' | 'berlin-wall';

export interface SpecialInfo {
    readonly id: SpecialId;
    readonly name: string;
    /** The moment in history it's named after. */
    readonly historicalEvent: string;
    /** What it does, in one line. */
    readonly description: string;
}

export const SPECIALS: Readonly<Record<SpecialId, SpecialInfo>> = {
    rubicon: {
        id: 'rubicon',
        name: 'Rubicon',
        historicalEvent:
            'In 49 BC Julius Caesar led his army across the Rubicon river into Italy: a move there was no taking back, and he pressed on at once.',
        description: 'Play here and you move again straight away.',
    },
    'trojan-horse': {
        id: 'trojan-horse',
        name: 'Trojan Horse',
        historicalEvent:
            "In the legend of Troy's fall, Greek soldiers hidden in a wooden horse were wheeled inside the city walls and opened the gates from within.",
        description:
            "Play here and the opponent's pieces right next to it (up, down, left, right) turn into yours.",
    },
    'berlin-wall': {
        id: 'berlin-wall',
        name: 'Berlin Wall',
        historicalEvent:
            'On 9 November 1989 the border between East and West Berlin opened, and crowds began knocking down the wall that had split the city since 1961.',
        description: 'Play here and every wall touching this cell comes down.',
    },
};

export const isSpecialId = (value: unknown): value is SpecialId =>
    typeof value === 'string' && Object.hasOwn(SPECIALS, value);

export interface SpecialOutcome {
    readonly board: Board;
    /** True if the player who set it off moves again. */
    readonly extraTurn: boolean;
    /** Which special went off, if any. */
    readonly fired: SpecialId | null;
}

/**
 * Sets off the special at `at` (where `seat` has just placed a piece), if there is one.
 * Returns the board afterwards, with the special used up.
 */
export const triggerSpecial = (board: Board, at: Coord, seat: Seat): SpecialOutcome => {
    const cell = getCell(board, at);
    const special = cell?.special;
    if (!cell || !isSpecialId(special)) return { board, extraTurn: false, fired: null };

    // Use it up first.
    let next: Board = {
        ...board,
        cells: { ...board.cells, [toKey(at)]: { ...cell, special: null } },
    };

    if (special === 'trojan-horse') {
        for (const d of ORTHOGONAL_DIRECTIONS) {
            const n = step(at, d);
            if (getCell(next, n)?.piece === otherSeat(seat) && !isBlocked(next, at, n))
                next = setPiece(next, n, seat);
        }
    } else if (special === 'berlin-wall') {
        const here = toKey(at);
        const walls = Object.fromEntries(
            Object.entries(next.walls).filter(([edge]) => !edge.split('|').includes(here)),
        ) as Board['walls'];
        next = { ...next, walls };
    }
    return { board: next, extraTurn: special === 'rubicon', fired: special };
};

/**
 * The winning line after a move at `at` by `seat` that may have set off a special.
 * Normally only lines through `at` can be new; but a flip or a fallen wall can complete lines
 * elsewhere (even the opponent's), so then the whole board is searched, the mover first.
 */
export const lineAfterMove = (
    board: Board,
    at: Coord,
    seat: Seat,
    rule: LineWinRule,
    fired: SpecialId | null,
): { winner: Seat; line: Coord[] } | null => {
    if (fired === null || fired === 'rubicon') {
        const line = findLineThrough(board, at, rule);
        return line ? { winner: seat, line } : null;
    }
    for (const s of [seat, otherSeat(seat)]) {
        const line = findAnyLine(board, s, rule);
        if (line) return { winner: s, line };
    }
    return null;
};
