import {
    type Coord,
    type CoordKey,
    type Direction,
    areNeighbours,
    coord,
    step,
    toKey,
} from './coords';
import type { Seat } from './game';

/* -------------------------------------------------------------------------- */
/*                                Map authoring                               */
/* -------------------------------------------------------------------------- */

type XY = readonly [x: number, y: number];

/**
 * How a map is written by hand. `buildBoard` turns it into a playable Board.
 *
 * Example (a 3×3 board with its centre missing and a wall between two cells):
 *   {
 *     id: 'donut',
 *     name: 'Donut',
 *     layout: ['...', '._.', '...'],
 *     walls: [[[0, 0], [1, 0]]],
 *   }
 */
export interface MapDefinition {
    readonly id: string;
    readonly name: string;
    /**
     * One string per row, top row first; every row the same length.
     * '.' = a playable cell, '_' = no cell here (void), which is how non-square maps are made.
     */
    readonly layout: readonly string[];
    /** Walls, each between two neighbouring cells (diagonal neighbours allowed), as [x, y] pairs. */
    readonly walls?: readonly (readonly [XY, XY])[];
    /** Special cells: where they are and which special they are. Their effects arrive in Phase 7. */
    readonly specials?: readonly { readonly at: XY; readonly id: string }[];
}

export class MapError extends Error {
    constructor(mapId: string, message: string) {
        super(`Map "${mapId}": ${message}`);
        this.name = 'MapError';
    }
}

/* -------------------------------------------------------------------------- */
/*                                 Board state                                */
/* -------------------------------------------------------------------------- */

export interface Cell {
    /** Which seat's piece is here, or null if empty. */
    readonly piece: Seat | null;
    /** Id of the special on this cell, or null. */
    readonly special: string | null;
}

/** Two neighbouring cells as one string, always in the same order, e.g. "0,0|1,0". */
export type EdgeKey = `${CoordKey}|${CoordKey}`;

export const edgeKey = (a: Coord, b: Coord): EdgeKey => {
    const ka = toKey(a);
    const kb = toKey(b);
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
};

/**
 * A playable board. Plain JSON on purpose (see GameDefinition).
 * Only cells that exist are in `cells`; a missing key means void / off the map.
 */
export interface Board {
    readonly mapId: string;
    readonly width: number;
    readonly height: number;
    readonly cells: Readonly<Partial<Record<CoordKey, Cell>>>;
    readonly walls: Readonly<Partial<Record<EdgeKey, true>>>;
}

const CELL_CHAR = '.';
const VOID_CHAR = '_';

/** Turns a hand-written map into a Board, checking it for mistakes (throws MapError). */
export const buildBoard = (map: MapDefinition): Board => {
    const fail = (message: string): never => {
        throw new MapError(map.id, message);
    };

    const height = map.layout.length;
    if (height === 0) fail('layout has no rows');
    const width = map.layout[0]?.length ?? 0;
    if (width === 0) fail('layout rows are empty');

    const cells: Partial<Record<CoordKey, Cell>> = {};
    map.layout.forEach((row, y) => {
        if (row.length !== width) {
            fail(`row ${y} has length ${row.length}, expected ${width}`);
        }
        [...row].forEach((char, x) => {
            if (char === CELL_CHAR) cells[toKey({ x, y })] = { piece: null, special: null };
            else if (char !== VOID_CHAR) fail(`unknown character "${char}" at ${x},${y}`);
        });
    });

    const exists = ([x, y]: XY) => cells[toKey({ x, y })] !== undefined;

    const walls: Partial<Record<EdgeKey, true>> = {};
    for (const [a, b] of map.walls ?? []) {
        if (!exists(a) || !exists(b)) fail(`wall ${a}–${b} touches a cell that does not exist`);
        if (!areNeighbours(coord(...a), coord(...b)))
            fail(`wall ${a}–${b} is not between neighbours`);
        walls[edgeKey(coord(...a), coord(...b))] = true;
    }

    for (const { at, id } of map.specials ?? []) {
        if (!exists(at)) fail(`special "${id}" at ${at} is not on a cell`);
        cells[toKey(coord(...at))] = { piece: null, special: id };
    }

    return { mapId: map.id, width, height, cells, walls };
};

/* -------------------------------------------------------------------------- */
/*                                   Queries                                  */
/* -------------------------------------------------------------------------- */

/** The cell at `c`, or undefined if `c` is void or off the map. */
export const getCell = (board: Board, c: Coord): Cell | undefined => board.cells[toKey(c)];

export const hasCell = (board: Board, c: Coord): boolean => getCell(board, c) !== undefined;

/** True if a wall stands between `a` and `b`. */
export const isBlocked = (board: Board, a: Coord, b: Coord): boolean =>
    board.walls[edgeKey(a, b)] === true;

/** Every existing cell, in reading order (row by row, left to right). */
export const allCoords = (board: Board): Coord[] => {
    const result: Coord[] = [];
    for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) {
            if (hasCell(board, { x, y })) result.push({ x, y });
        }
    }
    return result;
};

export const emptyCoords = (board: Board): Coord[] =>
    allCoords(board).filter((c) => getCell(board, c)?.piece === null);

export const isFull = (board: Board): boolean => emptyCoords(board).length === 0;

/**
 * Cells you can step to from `from` in one move: they exist and no wall is in the way.
 * Pass the directions allowed (e.g. ORTHOGONAL_DIRECTIONS or ALL_DIRECTIONS).
 */
export const neighbours = (board: Board, from: Coord, directions: readonly Direction[]): Coord[] =>
    directions
        .map((d) => step(from, d))
        .filter((to) => hasCell(board, to) && !isBlocked(board, from, to));

/* -------------------------------------------------------------------------- */
/*                                   Updates                                  */
/* -------------------------------------------------------------------------- */

/**
 * Returns a NEW board with `seat`'s piece at `c` (pass null to clear it).
 * The original board is not changed. Throws if `c` is not a cell: callers check first.
 */
export const setPiece = (board: Board, c: Coord, seat: Seat | null): Board => {
    const cell = getCell(board, c);
    if (!cell) throw new Error(`setPiece: no cell at ${toKey(c)}`);
    return { ...board, cells: { ...board.cells, [toKey(c)]: { ...cell, piece: seat } } };
};
