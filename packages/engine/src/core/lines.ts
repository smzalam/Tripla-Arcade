import { type Board, getCell, isBlocked, allCoords } from './board';
import { type Coord, type Direction, DIRECTIONS, opposite, step } from './coords';
import type { Seat } from './game';

/** The 4 axes a line can run along. Each is walked both ways, so these cover all 8 directions. */
export const AXES = {
    horizontal: DIRECTIONS.E,
    vertical: DIRECTIONS.S,
    diagonal: DIRECTIONS.SE, // top-left → bottom-right
    antiDiagonal: DIRECTIONS.NE, // bottom-left → top-right
} as const satisfies Record<string, Direction>;

export type AxisSet = 'all' | 'orthogonal' | 'diagonal';

const AXIS_SETS: Record<AxisSet, readonly Direction[]> = {
    all: [AXES.horizontal, AXES.vertical, AXES.diagonal, AXES.antiDiagonal],
    orthogonal: [AXES.horizontal, AXES.vertical],
    diagonal: [AXES.diagonal, AXES.antiDiagonal],
};

/**
 * "Get `length` of your pieces in a row."
 * Phase 7 adds more kinds of win rule alongside this one.
 */
export interface LineWinRule {
    readonly kind: 'line';
    readonly length: number;
    readonly axes: AxisSet;
}

/** Walks from `from` along `dir`, collecting cells with `seat`'s piece until the run is broken. */
const walk = (board: Board, from: Coord, dir: Direction, seat: Seat): Coord[] => {
    const run: Coord[] = [];
    let prev = from;
    let next = step(from, dir);
    // The run stops at: the edge or a void cell, a wall, or a cell without this seat's piece.
    while (getCell(board, next)?.piece === seat && !isBlocked(board, prev, next)) {
        run.push(next);
        prev = next;
        next = step(next, dir);
    }
    return run;
};

/**
 * Finds a winning line that passes through `from` (normally the cell just played).
 * Returns the whole unbroken run, in order (it may be longer than rule.length), or null.
 */
export const findLineThrough = (board: Board, from: Coord, rule: LineWinRule): Coord[] | null => {
    const seat = getCell(board, from)?.piece;
    if (seat === null || seat === undefined) return null;

    for (const axis of AXIS_SETS[rule.axes]) {
        const backward = walk(board, from, opposite(axis), seat).reverse();
        const forward = walk(board, from, axis, seat);
        const line = [...backward, from, ...forward];
        if (line.length >= rule.length) return line;
    }
    return null;
};

/** Searches the whole board for a winning line of `seat`'s. Slower; use findLineThrough after a move. */
export const findAnyLine = (board: Board, seat: Seat, rule: LineWinRule): Coord[] | null => {
    for (const c of allCoords(board)) {
        if (getCell(board, c)?.piece !== seat) continue;
        const line = findLineThrough(board, c, rule);
        if (line) return line;
    }
    return null;
};
